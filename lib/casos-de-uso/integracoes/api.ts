/**
 * A API pública v1 (spec 0006, RF-I01 a RF-I11; OpenAPI de 07-integracoes,
 * seção 2.4). Um caso de uso para as seis operações, com a ordem da seção 8
 * da spec:
 *
 * 1. corpo dentro do limite (sem ir ao banco);
 * 2. vaga do IP no bloqueio por falhas de credencial, reservada antes da
 *    credencial (spec 0022, RF-J06; IPv6 pelo /64): sem vaga, 429;
 * 3. credencial no formato e autenticação no banco, na mesma transação do
 *    efeito (REV-008): 401, e a vaga fica como a falha contada; autenticada,
 *    a vaga é devolvida antes de qualquer outra coisa (RF-J07);
 * 4. escopo, lido de `integracao_configuracao()`: 403 antes de qualquer 404;
 * 5. limite da origem (leitura 120, escrita 60 por minuto): 429;
 * 6. JSON e Zod: 400 e 422;
 * 7. idempotência (RN-559, RN-560);
 * 8. efeito, pelas funções invoker sob a RLS do papel `feedsm_integracao`.
 *
 * Toda recusa de credencial é o mesmo 401, sem motivo. Nada aqui lê o hash
 * guardado: a igualdade é no banco (desvio 2 da spec).
 */
import { createHash } from 'node:crypto';
import type { TransacaoIntegracao } from '@/lib/dados/integracao';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { lerChaveApi } from '@/lib/dominio/integracoes/credenciais';
import {
  CHAVE_IDEMPOTENCIA, EsquemaNovaNota, EsquemaNovoIncidente, NUMERO_INCIDENTE, NUMERO_REGISTRO, validarCorpo,
} from '@/lib/dominio/integracoes/entradas-da-api';
import { podeExecutar, type OperacaoDaApi } from '@/lib/dominio/integracoes/escopos';
import { rota } from '@/lib/rotas';
import { pilhaSemMensagem } from '@/lib/observabilidade/log';
import {
  cabeNoLimite, criarBloqueioPorFalhas, ehIndisponibilidade, ehRecusaDoBanco, ipSemVaga, limiteExcedido, problema,
  type CorpoLido, type DependenciasDaIntegracao, type RespostaDaIntegracao,
} from './comum';

const EVENTO = 'integracao.api';
/** RF-I07: até 100 notas, mais recentes primeiro. */
export const LIMITE_DE_NOTAS = 100;
const ESCRITAS: ReadonlySet<OperacaoDaApi> = new Set(['criarIncidente', 'adicionarNotaPublica', 'adicionarNotaPrivada']);

export type PedidoDaApi = {
  operacao: OperacaoDaApi;
  idCorrelacao: string;
  rota: string;
  metodo: string;
  /** Valor do cabeçalho `Authorization`. */
  autorizacao: string | null;
  /** RN-554: a query string trouxe parâmetro com cara de credencial. */
  credencialNaQuery: boolean;
  /** IP validado por lib/seguranca/ip.ts, ou null. */
  ip: string | null;
  numero?: string;
  corpo?: CorpoLido;
  chaveIdempotencia?: string | null;
};

/** Extrai o token de `Authorization: Bearer <token>`. */
function bearer(cabecalho: string | null): string | null {
  const m = /^Bearer[ ]+(\S+)\s*$/i.exec(cabecalho ?? '');
  return m?.[1] ?? null;
}

type Efeito = (tx: TransacaoIntegracao, dados: unknown) => Promise<RespostaDaIntegracao>;

function efeitoDa(p: PedidoDaApi): Efeito {
  const id = p.idCorrelacao;
  const numero = p.numero ?? '';
  const ok = (status: number, corpo: unknown, cabecalhos: Record<string, string> = {}): RespostaDaIntegracao => ({ status, corpo, cabecalhos });
  switch (p.operacao) {
    case 'criarIncidente':
      return async (tx, dados) => {
        const r = await tx.criarIncidente(dados as Record<string, unknown>);
        if ('erro' in r) return problema('invalido', id, { erros: { solicitante_email: ['Nenhuma pessoa ativa com este e-mail.'] } });
        return ok(201, r, { location: rota('api.v1.incidente', { numero: r.numero }) });
      };
    case 'consultarIncidente':
      return async (tx) => {
        const r = await tx.lerIncidente(numero);
        return r ? ok(200, r) : problema('nao_encontrado', id);
      };
    case 'listarNotas':
      return async (tx) => {
        const r = await tx.listarNotas(numero, LIMITE_DE_NOTAS);
        return r ? ok(200, { itens: r, proximo_cursor: null }) : problema('nao_encontrado', id);
      };
    case 'adicionarNotaPublica':
    case 'adicionarNotaPrivada':
      return async (tx, dados) => {
        const r = await tx.adicionarNota(numero, (dados as { texto: string }).texto, p.operacao === 'adicionarNotaPrivada');
        return r ? ok(201, r) : problema('nao_encontrado', id);
      };
    case 'consultarStatus':
      return async (tx) => {
        const r = await tx.statusRegistro(numero);
        return r ? ok(200, r) : problema('nao_encontrado', id);
      };
  }
}

/** Valida o número do caminho pelo padrão do OpenAPI; fora dele, o 404 de sempre. */
function numeroValido(p: PedidoDaApi): boolean {
  if (p.operacao === 'criarIncidente') return true;
  return (p.operacao === 'consultarStatus' ? NUMERO_REGISTRO : NUMERO_INCIDENTE).test(p.numero ?? '');
}

/** Corpo JSON validado, ou a resposta de erro. */
function lerDados(p: PedidoDaApi): { dados: unknown } | { resposta: RespostaDaIntegracao } {
  if (!ESCRITAS.has(p.operacao)) return { dados: undefined };
  const corpo = p.corpo;
  if (corpo?.tipo !== 'texto') return { resposta: problema('json_invalido', p.idCorrelacao) };
  let json: unknown;
  try {
    json = JSON.parse(corpo.texto);
  } catch {
    return { resposta: problema('json_invalido', p.idCorrelacao) };
  }
  const v = validarCorpo(p.operacao === 'criarIncidente' ? EsquemaNovoIncidente : EsquemaNovaNota, json);
  return v.ok ? { dados: v.dados } : { resposta: problema('invalido', p.idCorrelacao, { erros: v.erros }) };
}

/**
 * Executa uma operação da API.
 *
 * @returns A resposta pronta para a rota; nunca lança.
 */
export async function executarNaApi(dep: DependenciasDaIntegracao, p: PedidoDaApi): Promise<RespostaDaIntegracao> {
  const base = { id_correlacao: p.idCorrelacao, rota: p.rota, metodo: p.metodo, ator_tipo: 'integracao' as const };
  const terminar = (r: RespostaDaIntegracao, origemId?: number): RespostaDaIntegracao => {
    if (r.status >= 400) {
      const codigo = (r.corpo as { codigo?: string }).codigo;
      dep.log.aviso(EVENTO, { ...base, status: r.status, origem_id: origemId, codigo_erro: codigo });
    }
    return r;
  };
  if (p.corpo?.tipo === 'grande') return terminar(problema('corpo_grande', p.idCorrelacao));
  if (p.corpo?.tipo === 'tipo_de_conteudo') return terminar(problema('tipo_de_conteudo', p.idCorrelacao));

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
    const credencial = p.credencialNaQuery ? null : lerChaveApi(bearer(p.autorizacao));
    if (!credencial) {
      await falhas.registrarFalha();
      return terminar(problema('nao_autenticado', p.idCorrelacao));
    }

    let origemId: number | undefined;
    try {
      const r = await dep.repo.comChaveApi(credencial.prefixo, credencial.chave, p.ip, async (tx) => {
        // O banco autenticou: a vaga do IP volta antes do limite da origem e do efeito.
        falhas.liberar();
        const cfg = await tx.configuracao();
        if (!cfg) return problema('nao_autenticado', p.idCorrelacao);
        origemId = cfg.origem_id;
        if (!podeExecutar(cfg.escopos, p.operacao)) return problema('sem_escopo', p.idCorrelacao);
        const regra = ESCRITAS.has(p.operacao) ? LIMITES.apiEscrita : LIMITES.apiLeitura;
        if (!(await cabeNoLimite(dep, regra, String(cfg.origem_id), EVENTO, { ...base, origem_id: cfg.origem_id }))) {
          return limiteExcedido(regra, p.idCorrelacao);
        }
        const lidos = lerDados(p);
        if ('resposta' in lidos) return lidos.resposta;
        if (!numeroValido(p)) return problema('nao_encontrado', p.idCorrelacao);
        // RF-I07: as notas privadas saem só com `notas_privadas:ler`; quem filtra é a função, sob a RLS.
        const efeito = efeitoDa(p);
        const chave = p.chaveIdempotencia ?? null;
        if (!ESCRITAS.has(p.operacao)) return efeito(tx, lidos.dados);
        if (chave === null) {
          if (p.operacao === 'criarIncidente' && cfg.exige_idempotencia) {
            return problema('invalido', p.idCorrelacao, { erros: { 'Idempotency-Key': ['Envie o cabeçalho Idempotency-Key.'] } });
          }
          return efeito(tx, lidos.dados);
        }
        if (!CHAVE_IDEMPOTENCIA.test(chave)) {
          return problema('invalido', p.idCorrelacao, { erros: { 'Idempotency-Key': ['Use de 1 a 128 caracteres entre letras, números, _ e -.'] } });
        }
        const hash = createHash('sha256').update(`${p.operacao}\n${p.numero ?? ''}\n`).update(p.corpo?.tipo === 'texto' ? p.corpo.texto : '').digest();
        const estado = await tx.iniciarIdempotencia(chave, hash);
        if (estado.estado === 'em_andamento') return problema('idempotencia_em_andamento', p.idCorrelacao);
        if (estado.estado === 'conflito') return problema('idempotencia_conflito', p.idCorrelacao);
        if (estado.estado === 'concluida') {
          const corpo = estado.corpo as { numero?: unknown; codigo?: unknown } | null;
          const cabecalhos: Record<string, string> = { 'idempotent-replayed': 'true' };
          if (estado.status === 201 && p.operacao === 'criarIncidente' && typeof corpo?.numero === 'string') {
            cabecalhos.location = rota('api.v1.incidente', { numero: corpo.numero });
          }
          return { status: estado.status, corpo, cabecalhos, ...(typeof corpo?.codigo === 'string' ? { problema: true as const } : {}) };
        }
        const resposta = await efeito(tx, lidos.dados);
        await tx.concluirIdempotencia(chave, resposta.status, resposta.corpo);
        return resposta;
      });
      if (!r.autenticado) {
        await falhas.registrarFalha();
        return terminar(problema('nao_autenticado', p.idCorrelacao));
      }
      return terminar(r.valor, origemId);
    } catch (erro) {
      // Banco fora ou erro do efeito: não é falha de credencial.
      falhas.liberar();
      if (ehRecusaDoBanco(erro)) return terminar(problema('sem_escopo', p.idCorrelacao), origemId);
      const codigo = ehIndisponibilidade(erro) ? 'indisponivel' : 'erro_interno';
      dep.log.erro(EVENTO, { ...base, status: codigo === 'indisponivel' ? 503 : 500, origem_id: origemId, codigo_erro: codigo, pilha: pilhaSemMensagem(erro) });
      return problema(codigo, p.idCorrelacao);
    }
  }
}
