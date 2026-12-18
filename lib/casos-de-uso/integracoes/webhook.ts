/**
 * Webhook de entrada por origem (spec 0006, RF-I12 a RF-I19; 07-integracoes,
 * seção 3). Processado na própria requisição, pelo papel de integração
 * (desvio 1 da spec, ADR proposta): a prova da origem vale só dentro da
 * transação que autenticou (REV-008), então não há fila entre o recebimento
 * e o processamento.
 *
 * Antes de tudo, a vaga do IP no bloqueio por falhas de credencial (spec
 * 0022, RF-J06 a RF-J08; `criarBloqueioPorFalhas`): sem vaga, 429; a vaga
 * volta na primeira transação autenticada e fica no 401.
 *
 * Três transações, cada uma autenticando de novo:
 * 1. limite do identificador e gravação da entrega em `entregas_recebidas`
 *    (corpo até 64 KB; acima, só o tamanho), estado `processando`;
 * 2. configuração, mapeamento (regras da origem, a predefinição do tipo ou o
 *    payload genérico) e `integracao_processar_alerta` para cada alerta; no
 *    fim, a entrega vira `processada`. Qualquer falha desfaz a transação
 *    inteira: nada é criado pela metade;
 * 3. só na falha: a entrega vira `erro` com o código.
 *
 * Replay (RN-566): o token no cabeçalho não assina o corpo; a proteção é a
 * deduplicação por `chave_deduplicacao` no banco (a entrega repetida só soma
 * ocorrências).
 */
import { LIMITES } from '@/lib/dominio/autenticacao';
import { identificadorValido, tokenValido } from '@/lib/dominio/integracoes/credenciais';
import { ERRO_MUITOS_ALERTAS, mapearEntrega } from '@/lib/dominio/integracoes/mapeador';
import { MAPEAMENTO_ALERTMANAGER } from '@/lib/dominio/integracoes/predefinicoes';
import { pilhaSemMensagem, type CamposDoEvento } from '@/lib/observabilidade/log';
import {
  cabeNoLimite, criarBloqueioPorFalhas, ehIndisponibilidade, ipSemVaga, limiteExcedido, problema,
  type CorpoLido, type DependenciasDaIntegracao, type RespostaDaIntegracao,
} from './comum';

const EVENTO = 'integracao.webhook';
/** RF-I13: corpo guardado até 64 KB; acima, só o tamanho. */
export const TAMANHO_GUARDADO = 64 * 1024;

export type PedidoDoWebhook = {
  idCorrelacao: string;
  rota: string;
  identificador: string;
  /** `Authorization` e `X-FeedSM-Token` (RF-I12). */
  autorizacao: string | null;
  tokenCabecalho: string | null;
  credencialNaQuery: boolean;
  /** IP validado por lib/seguranca/ip.ts, ou null. */
  ip: string | null;
  corpo: CorpoLido;
};

function tokenDo(p: PedidoDoWebhook): string | null {
  const m = /^Bearer[ ]+(\S+)\s*$/i.exec(p.autorizacao ?? '');
  return m?.[1] ?? p.tokenCabecalho?.trim() ?? null;
}

type Registro =
  | { tipo: 'resposta'; resposta: RespostaDaIntegracao }
  | { tipo: 'gravada'; id: number; id_entrega: string; json: unknown; origemId: number | undefined };

/**
 * Recebe uma entrega.
 *
 * @returns 202 com `id_entrega`, ou o problema; nunca lança.
 */
export async function receberEntrega(dep: DependenciasDaIntegracao, p: PedidoDoWebhook): Promise<RespostaDaIntegracao> {
  const base = { id_correlacao: p.idCorrelacao, rota: p.rota, metodo: 'POST', ator_tipo: 'integracao' as const };
  let origemId: number | undefined;
  const terminar = (r: RespostaDaIntegracao): RespostaDaIntegracao => {
    if (r.status >= 400) dep.log.aviso(EVENTO, { ...base, status: r.status, origem_id: origemId, codigo_erro: (r.corpo as { codigo?: string }).codigo });
    return r;
  };
  if (p.corpo.tipo === 'grande') return terminar(problema('corpo_grande', p.idCorrelacao));
  if (p.corpo.tipo === 'tipo_de_conteudo') return terminar(problema('tipo_de_conteudo', p.idCorrelacao));
  const corpo = p.corpo;

  // Spec 0022 (RF-J06 a RF-J08): uma vaga do IP por requisição, reservada
  // antes da credencial e devolvida na primeira transação autenticada.
  const falhas = criarBloqueioPorFalhas(dep, EVENTO, base, p.ip);
  const semVaga = await falhas.reservar();
  if (semVaga !== null) return terminar(ipSemVaga(semVaga, p.idCorrelacao));
  // RF-J12: a devolução corre fora da transação; a resposta espera o fim dela.
  try {
    return await depoisDaVaga();
  } finally {
    await falhas.aguardar();
  }

  async function depoisDaVaga(): Promise<RespostaDaIntegracao> {
    const token = p.credencialNaQuery ? null : tokenDo(p);
    const recusar = async () => {
      await falhas.registrarFalha();
      return terminar(problema('nao_autenticado', p.idCorrelacao));
    };
    if (!identificadorValido(p.identificador) || !tokenValido(token)) return recusar();

    let gravada: Extract<Registro, { tipo: 'gravada' }>;
    try {
      const r1 = await dep.repo.comTokenWebhook(p.identificador, token, p.ip, async (tx): Promise<Registro> => {
        falhas.liberar();
        const cfg = await tx.configuracao();
        origemId = cfg?.origem_id;
        if (!(await cabeNoLimite(dep, LIMITES.webhook, p.identificador, EVENTO, { ...base, origem_id: origemId }))) {
          return { tipo: 'resposta', resposta: limiteExcedido(LIMITES.webhook, p.idCorrelacao) };
        }
        let json: unknown;
        try {
          json = JSON.parse(corpo.texto);
        } catch {
          return { tipo: 'resposta', resposta: problema('json_invalido', p.idCorrelacao) };
        }
        const guardado = corpo.bytes > TAMANHO_GUARDADO ? { truncado: true, tamanho: corpo.bytes } : json;
        const e = await tx.registrarEntrega(guardado, corpo.bytes, p.ip);
        return { tipo: 'gravada', id: e.id, id_entrega: e.id_entrega, json, origemId };
      });
      if (!r1.autenticado) return recusar();
      if (r1.valor.tipo === 'resposta') return terminar(r1.valor.resposta);
      gravada = r1.valor;
    } catch (erro) {
      falhas.liberar();
      return falhaInterna(dep, base, origemId, erro, p.idCorrelacao);
    }

    // Transação 2: mapear e processar. Erro de mapeamento não grava nada além do estado da entrega.
    let codigoDaFalha: string;
    let resposta: RespostaDaIntegracao;
    try {
      const r2 = await dep.repo.comTokenWebhook(p.identificador, token, p.ip, async (tx) => {
        const cfg = await tx.configuracao();
        const regras = cfg?.mapeamento?.regras ?? (cfg?.tipo === 'alertmanager' ? MAPEAMENTO_ALERTMANAGER : null);
        const m = mapearEntrega(gravada.json, regras);
        if (!m.ok) return { ok: false as const, erros: m.erros };
        for (const alerta of m.alertas) await tx.processarAlerta(alerta, gravada.id);
        await tx.concluirEntrega(gravada.id, 'processada');
        return { ok: true as const };
      });
      if (!r2.autenticado) return recusar();
      if (r2.valor.ok) {
        return { status: 202, corpo: { recebido: true, id_entrega: gravada.id_entrega }, cabecalhos: {} };
      }
      const muitos = r2.valor.erros[0] === ERRO_MUITOS_ALERTAS;
      codigoDaFalha = muitos ? 'muitos_alertas' : `mapeamento_invalido: ${r2.valor.erros.slice(0, 10).join('; ')}`;
      resposta = muitos ? problema('corpo_grande', p.idCorrelacao)
        : problema('invalido', p.idCorrelacao, { erros: { corpo: r2.valor.erros.slice(0, 50) } });
    } catch (erro) {
      codigoDaFalha = 'falha_no_processamento';
      resposta = falhaInterna(dep, base, origemId, erro, p.idCorrelacao);
    }

    // Transação 3: marca a entrega com o código da falha.
    try {
      await dep.repo.comTokenWebhook(p.identificador, token, p.ip, (tx) => tx.concluirEntrega(gravada.id, 'erro', codigoDaFalha));
    } catch (erro) {
      dep.log.erro(EVENTO, { ...base, origem_id: origemId, codigo_erro: 'falha_ao_marcar_entrega', pilha: pilhaSemMensagem(erro) });
    }
    return resposta.status >= 500 ? resposta : terminar(resposta);
  }
}

function falhaInterna(dep: DependenciasDaIntegracao, base: CamposDoEvento, origemId: number | undefined,
  erro: unknown, idCorrelacao: string): RespostaDaIntegracao {
  const codigo = ehIndisponibilidade(erro) ? 'indisponivel' : 'erro_interno';
  dep.log.erro(EVENTO, { ...base, status: codigo === 'indisponivel' ? 503 : 500, origem_id: origemId, codigo_erro: codigo, pilha: pilhaSemMensagem(erro) });
  return problema(codigo, idCorrelacao);
}
