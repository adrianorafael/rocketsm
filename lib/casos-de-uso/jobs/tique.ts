/**
 * O tique (spec 0005 RF-S10, SD-101, SD-107): uma execução do agendador roda
 * em sequência o SLA, o despacho e o envio, e grava uma linha em
 * `execucoes_job` com as contagens por etapa. A mesma ocorrência entregue
 * duas vezes (mesmo `ce-id` do Vercel Schedules) não roda de novo.
 *
 * Erro numa etapa não impede as seguintes: a execução termina `parcial`.
 * As etapas de outras specs (entrada de e-mail, webhooks de saída e
 * antivírus) ficam registradas como `pendente_de_spec`.
 */
import type { RepositorioFilas, ResultadoDeExecucao } from '@/lib/dados/filas';
import type { CamposDoEvento } from '@/lib/observabilidade/log';
import { despacharEventos, type DependenciasDespacho } from './despachar';
import { enviarPendentes, type DependenciasEnvio } from './enviar';

/** O pedaço do log que os jobs usam (lib/observabilidade satisfaz). */
export type LogDeJob = {
  info(evento: string, campos?: CamposDoEvento): void;
  erro(evento: string, campos?: CamposDoEvento): void;
};

export type DependenciasTique = DependenciasDespacho & DependenciasEnvio & {
  filas: RepositorioFilas;
  /** `FEEDSM_PLANO_VERCEL`: define a cadência registrada (SD-108). */
  plano: 'pro' | 'hobby';
  log: LogDeJob;
};

export type ResultadoDoTique =
  | { status: 'repetido' }
  | { status: ResultadoDeExecucao; execucaoId: number; etapas: Record<string, Record<string, unknown>> };

/** Cadência do agendador por plano: 1 min no Pro, 15 min no Hobby (P-032, D-012). */
export const CADENCIA_SEGUNDOS = { pro: 60, hobby: 900 } as const;
/** Etapas de outras specs, registradas para o painel saber que ainda não rodam. */
export const ETAPAS_PENDENTES = ['entradas', 'webhooks_saida', 'antivirus'] as const;
const LOTES_DE_DESPACHO = 5;
/** Prazo do envio no `after()`, menor que a reserva de 120 s de `reservar_envios`. */
const PRAZO_POS_COMMIT_MS = 60_000;

function codigoDe(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string') return erro.code.slice(0, 40);
  return erro instanceof Error ? erro.name.slice(0, 40) : 'desconhecido';
}

/**
 * Roda um tique.
 *
 * @param opcoes.chaveExecucao - `ce-id` da ocorrência, quando o agendador mandar.
 * @param opcoes.prazoMs - Tempo total disponível; o envio devolve o que não couber.
 */
export async function executarTique(
  dep: DependenciasTique, opcoes: { chaveExecucao?: string; prazoMs?: number } = {},
): Promise<ResultadoDoTique> {
  const agora = dep.agora ?? (() => new Date());
  const inicio = agora().getTime();
  const reservada = await dep.filas.iniciarExecucao('tique', 'schedule', opcoes.chaveExecucao);
  if (reservada === null) {
    dep.log.info('job.tique', { job: 'tique', status: 409 });
    return { status: 'repetido' };
  }
  const execucaoId = reservada;

  const etapas: Record<string, Record<string, unknown>> = {};
  let erros = 0;
  let itens = 0;
  // `itens` de cada etapa: relógios tocados, eventos despachados, linhas reservadas.
  async function etapa(nome: string, fn: () => Promise<{ itens: number; contagem: Record<string, unknown> }>) {
    try {
      const r = await fn();
      etapas[nome] = { resultado: 'ok', ...r.contagem };
      itens += r.itens;
    } catch (erro) {
      erros++;
      etapas[nome] = { resultado: 'erro', codigo: codigoDe(erro) };
      dep.log.erro('job.etapa', { job: `tique.${nome}`, execucao_id: execucaoId, codigo_erro: codigoDe(erro) });
    }
  }

  await etapa('sla', async () => {
    const c = await dep.filas.avaliarSlas(500);
    const n = (k: string) => (typeof c[k] === 'number' ? c[k] : 0);
    return { itens: n('recalculados') + n('alertas') + n('violacoes'), contagem: c };
  });
  await etapa('despacho', async () => {
    const total: Record<string, number> = {};
    for (let i = 0; i < LOTES_DE_DESPACHO; i++) {
      const c = await despacharEventos(dep, { lote: 100 });
      for (const [k, v] of Object.entries(c)) total[k] = (total[k] ?? 0) + v;
      if (c.eventos < 100) break;
    }
    return { itens: total.eventos ?? 0, contagem: total };
  });
  // Reserva o suficiente para o prazo restante; o resto é devolvido sem gastar tentativa.
  const prazo = opcoes.prazoMs === undefined ? undefined : new Date(inicio + opcoes.prazoMs);
  await etapa('envios', async () => {
    const c = await enviarPendentes(dep, { lote: 50, prazo });
    return { itens: c.reservados, contagem: c };
  });
  for (const nome of ETAPAS_PENDENTES) etapas[nome] = { resultado: 'pendente_de_spec' };

  const status: ResultadoDeExecucao = erros === 0 ? 'ok' : erros === 3 ? 'erro' : 'parcial';
  const detalhes = { cadencia_segundos: CADENCIA_SEGUNDOS[dep.plano], etapas };
  await dep.filas.concluirExecucao(execucaoId, status, itens, detalhes, erros ? `${erros} etapa(s) com erro` : undefined);
  dep.log.info('job.tique', { job: 'tique', execucao_id: execucaoId, duracao_ms: agora().getTime() - inicio, status: erros ? 500 : 200 });
  return { status, execucaoId, etapas };
}

/**
 * Despacho e envio de um registro logo após o commit da ação (RF-S12,
 * SD-102), chamado dentro de `after()`. Passa pelas mesmas reservas do tique:
 * nunca envia o que não foi reservado, e o que falhar fica para o tique.
 * O envio para em 60 s, antes de vencer a reserva de 120 s: linha não
 * alcançada volta a `pendente` e não corre o risco de sair duas vezes.
 * Nunca lança: erro vai para o log.
 */
export async function despacharAposCommit(dep: DependenciasTique, tarefaId: number): Promise<void> {
  try {
    const d = await despacharEventos(dep, { lote: 20, tarefaId });
    const agora = dep.agora ?? (() => new Date());
    const e = await enviarPendentes(dep, { lote: 20, tarefaId, prazo: new Date(agora().getTime() + PRAZO_POS_COMMIT_MS) });
    dep.log.info('job.pos_commit', { job: 'pos_commit', tarefa_id: tarefaId, status: d.eventos + e.enviados > 0 ? 200 : 204 });
  } catch (erro) {
    dep.log.erro('job.pos_commit', { job: 'pos_commit', tarefa_id: tarefaId, codigo_erro: codigoDe(erro) });
  }
}
