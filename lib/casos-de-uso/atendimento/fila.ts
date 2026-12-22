/**
 * Fila e resumo do console (spec 0023, RF-Q07 a RF-Q13, RF-Q28): a página
 * da fila com o texto do relógio de cada linha calculado na hora pela porta
 * TypeScript, com os calendários lidos uma vez por página (nunca um por
 * linha). Sem leitura interna, a linha sai sem prioridade e sem relógio
 * (G0023-06): a tela mostra "Não disponível" e "SLA não disponível para
 * você".
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import type { CursorDaFila, LinhaDaFila, ResumoDoAtendimento } from '@/lib/dados/atendimento';
import { filtrosParaRpc, LINHAS_POR_PAGINA, type ConsultaDaFila, type Fila } from '@/lib/dominio/atendimento/fila';
import { textoDoRelogio, type TextoDoRelogio } from '@/lib/dominio/atendimento/relogio';
import { sucesso, type Resultado } from '@/lib/dominio/erros';

export type ContextoDoAtendimento = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'>;

/** A linha como a tela recebe: só o que ela desenha, serializável para o cliente. */
export type LinhaApresentada = {
  id: number;
  numero: string;
  tipo: string;
  titulo: string;
  estado: string;
  /** Null sem leitura interna ou sem prioridade. */
  prioridade: string | null;
  podeLerInterno: boolean;
  grupoNome: string | null;
  responsavelNome: string | null;
  incidenteGrave: boolean;
  filhasAbertas: number;
  /** Null sem leitura interna. */
  relogio: TextoDoRelogio | null;
};

export type PaginaApresentada = {
  linhas: LinhaApresentada[];
  total: number;
  totalLimitado: boolean;
  cursor: CursorDaFila | null;
  foraDoGrupo: boolean;
};

async function apresentar(contexto: ContextoDoAtendimento, linhas: readonly LinhaDaFila[]): Promise<LinhaApresentada[]> {
  const ids = linhas.flatMap((l) => (l.relogio?.calendario_id == null ? [] : [l.relogio.calendario_id]));
  const calendarios = await contexto.dados.atendimento.lerCalendarios(ids);
  const agora = contexto.agora();
  return linhas.map((l) => ({
    id: l.id,
    numero: l.numero,
    tipo: l.tipo,
    titulo: l.titulo,
    estado: l.estado,
    prioridade: l.pode_ler_interno ? l.prioridade : null,
    podeLerInterno: l.pode_ler_interno,
    grupoNome: l.grupo_nome,
    responsavelNome: l.responsavel_nome,
    incidenteGrave: l.incidente_grave,
    filhasAbertas: l.filhas_abertas,
    relogio: l.pode_ler_interno
      ? textoDoRelogio(l.relogio, l.relogio?.calendario_id == null ? null : (calendarios.get(l.relogio.calendario_id) ?? null), agora)
      : null,
  }));
}

/**
 * Uma página da fila. `grupoId` só na fila `grupo`.
 *
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerPaginaDaFila(
  contexto: ContextoDoAtendimento,
  fila: Fila,
  grupoId: number | null,
  consulta: ConsultaDaFila,
  cursor: CursorDaFila | null,
  semResponsavel = false,
): Promise<Resultado<PaginaApresentada>> {
  const filaDoBanco: Fila = fila === 'do_meu_grupo' && semResponsavel ? 'sem_responsavel' : fila;
  const r = await contexto.dados.atendimento.lerFila({
    fila: filaDoBanco,
    grupoId,
    filtros: filtrosParaRpc(consulta),
    ordem: consulta.ordem,
    sentido: consulta.sentido,
    cursor,
    limite: LINHAS_POR_PAGINA,
  });
  if (!r.ok) return r;
  return sucesso({
    linhas: await apresentar(contexto, r.valor.linhas),
    total: r.valor.total,
    totalLimitado: r.valor.total_limitado,
    cursor: r.valor.cursor,
    foraDoGrupo: r.valor.fora_do_grupo,
  });
}

/** As contagens do console e da moldura. */
export function lerResumo(contexto: ContextoDoAtendimento): Promise<Resultado<ResumoDoAtendimento>> {
  return contexto.dados.atendimento.lerResumo();
}
