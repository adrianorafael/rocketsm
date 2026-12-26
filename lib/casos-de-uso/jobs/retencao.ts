/**
 * Etapa `retencao` do tique (spec 0008, RF-L06, RF-L07; ADR 0030).
 *
 * A retenção roda uma vez por dia, depois das 03:15 no fuso da instalação:
 * a chave do dia (`AAAA-MM-DD`) em `execucoes_job` impede a segunda vez
 * (índice `uq_execucoes_job_chave`), e o índice de exclusão mútua
 * `uq_execucoes_job_em_execucao` impede duas ao mesmo tempo (23505 vira
 * `em_andamento`). Antes, fecha a execução presa há mais de 15 minutos. O
 * lote se repete enquanto houver `restantes`, a chamada anterior tiver
 * andado e couber nos 30 s; o que sobrar fica para o dia seguinte e
 * aparece em `detalhes.restantes`.
 *
 * As pendências externas (conta no Auth, objeto no Storage) andam a cada
 * tique, quando há adaptador: a conta anonimizada já não entra (perfil
 * inativo), mas o e-mail original segue no Auth até o adaptador concluir.
 */
import type { RepositorioFilas } from '@/lib/dados/filas';
import type { PendenciaExterna, RepositorioRetencao } from '@/lib/dados/retencao';
import { itensDe, janelaDeRetencao, LIMITES_DA_RETENCAO, NOME_DO_JOB, restantesDe, somarContagens } from '@/lib/dominio/lgpd/retencao';

/**
 * Porta para o que fica fora do banco. A implementação real
 * (`lib/supabase/admin.ts`, com a secret key) ainda não existe: os métodos
 * do Auth Admin e o `remove` do Storage ficam a verificar no primeiro
 * projeto (spec 0008, questão 4).
 */
export type PortaLgpdExterna = {
  /** Troca o e-mail, bane, remove fatores e encerra as sessões da conta. */
  anonimizarConta(usuarioId: string): Promise<void>;
  /** Remove o objeto; `null` quando o bucket não é tratado por este adaptador. */
  removerObjeto(bucket: string, caminho: string): Promise<void> | null;
};

export type DependenciasRetencao = {
  filas: Pick<RepositorioFilas, 'iniciarExecucao' | 'concluirExecucao' | 'fecharExecucoesPresas'>;
  retencao: RepositorioRetencao;
  /** Ausente: as pendências esperam na fila. */
  porta?: PortaLgpdExterna | null;
  agora?: () => Date;
};

export type ResultadoDaRetencao = { itens: number; contagem: Record<string, unknown> };

function codigoDe(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string') return erro.code.slice(0, 40);
  return erro instanceof Error ? erro.name.slice(0, 40) : 'desconhecido';
}

async function entregar(porta: PortaLgpdExterna, p: PendenciaExterna): Promise<'ok' | 'sem_adaptador'> {
  if (p.tipo === 'auth_anonimizar') {
    await porta.anonimizarConta(p.alvo);
    return 'ok';
  }
  const remocao = p.bucket === null ? null : porta.removerObjeto(p.bucket, p.alvo);
  if (remocao === null) return 'sem_adaptador';
  await remocao;
  return 'ok';
}

/**
 * Entrega as pendências reservadas à porta (RF-L07).
 *
 * @returns Contagem por resultado; nada é reservado sem porta.
 */
export async function processarPendencias(dep: DependenciasRetencao): Promise<Record<string, number | string>> {
  if (!dep.porta) return { pendencias: 'sem_adaptador' };
  const reservadas = await dep.retencao.reservarPendencias(LIMITES_DA_RETENCAO.pendencias, LIMITES_DA_RETENCAO.reservaSeg);
  const c = { pendencias_ok: 0, pendencias_falha: 0, pendencias_sem_adaptador: 0 };
  for (const p of reservadas) {
    try {
      const r = await entregar(dep.porta, p);
      await dep.retencao.concluirPendencia(p.id, r);
      if (r === 'ok') c.pendencias_ok++;
      else c.pendencias_sem_adaptador++;
    } catch (erro) {
      await dep.retencao.concluirPendencia(p.id, 'falha', codigoDe(erro));
      c.pendencias_falha++;
    }
  }
  return c;
}

/**
 * Apaga os acessos com mais de 30 dias (spec 0030, E7), em lotes. Fica fora
 * da contagem de itens da retenção, e a falha não derruba a retenção já
 * feita: a leitura já filtra os 30 dias, e o dia seguinte tenta de novo.
 */
async function limparAcessos(dep: DependenciasRetencao, agora: () => Date, limite: number): Promise<{ acessos_apagados: number } | { acessos: string }> {
  try {
    let total = 0;
    let lote: number;
    do {
      lote = await dep.retencao.limparAcessosVencidos();
      total += lote;
    } while (lote === LOTE_DOS_ACESSOS && agora().getTime() < limite);
    return { acessos_apagados: total };
  } catch (erro) {
    return { acessos: codigoDe(erro) };
  }
}

/** O lote de `privado.limpar_acessos_vencidos` (migração 20270105200000). */
const LOTE_DOS_ACESSOS = 10_000;

/**
 * Roda a retenção do dia, se for a hora e ainda não tiver rodado (RF-L06).
 *
 * @param dep - Repositórios e relógio.
 * @param prazo - Instante até o qual a etapa pode repetir o lote; o padrão são 30 s a partir de agora.
 * @returns `itens` (linhas apagadas e anonimizadas) e a contagem para `detalhes.etapas.retencao`.
 * @throws O erro do banco, depois de fechar a execução como `erro`.
 */
export async function executarRetencaoDoDia(dep: DependenciasRetencao, prazo?: Date): Promise<ResultadoDaRetencao> {
  const agora = dep.agora ?? (() => new Date());
  const inicio = agora();
  const pendencias = await processarPendencias(dep);
  const janela = janelaDeRetencao(inicio, await dep.retencao.fusoDaInstalacao());
  if (!janela.liberada) return { itens: 0, contagem: { situacao: 'fora_da_janela', ...pendencias } };

  const abandonadas = await dep.filas.fecharExecucoesPresas(NOME_DO_JOB, LIMITES_DA_RETENCAO.idadePresaSeg);
  let execucao: number | null;
  try {
    execucao = await dep.filas.iniciarExecucao(NOME_DO_JOB, 'schedule', janela.chave);
  } catch (erro) {
    if (codigoDe(erro) === '23505') return { itens: 0, contagem: { situacao: 'em_andamento', ...pendencias } };
    throw erro;
  }
  if (execucao === null) return { itens: 0, contagem: { situacao: 'ja_executada', chave: janela.chave, ...pendencias } };

  const limite = Math.min(prazo?.getTime() ?? Infinity, inicio.getTime() + LIMITES_DA_RETENCAO.orcamentoMs);
  const total: Record<string, unknown> = {};
  let chamadas = 0;
  try {
    // Para também quando a chamada não andou: o que sobra está adiado
    // (registro ligado a aberto, perfil com registro aberto) e repetir só
    // gravaria outra linha de auditoria igual.
    let restantes: number;
    let andou: boolean;
    do {
      const c = await dep.retencao.executar(agora(), LIMITES_DA_RETENCAO.lote, LIMITES_DA_RETENCAO.registros, LIMITES_DA_RETENCAO.titulares);
      somarContagens(total, c);
      chamadas++;
      restantes = restantesDe(c);
      andou = itensDe(c) > 0;
    } while (restantes > 0 && andou && agora().getTime() < limite);
  } catch (erro) {
    await dep.filas.concluirExecucao(execucao, 'erro', 0, { chave: janela.chave, chamadas, ...total }, codigoDe(erro));
    throw erro;
  }
  const itens = itensDe(total);
  const detalhes = { chave: janela.chave, chamadas, abandonadas_fechadas: abandonadas, ...total, ...await limparAcessos(dep, agora, limite) };
  await dep.filas.concluirExecucao(execucao, restantesDe(total) > 0 ? 'parcial' : 'ok', itens, detalhes);
  return { itens, contagem: { situacao: 'executada', execucao_id: execucao, ...detalhes, ...pendencias } };
}
