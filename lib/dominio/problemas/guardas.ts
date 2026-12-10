/**
 * Guardas de avanço do problema e escolha dos incidentes a resolver (spec
 * 0009, RF-P04, RF-P07; RN-202, RN-205, RN-207, RN-212, RN-213, RN-215,
 * RN-217). Domínio puro.
 *
 * A porta TypeScript de `privado.conferir_avanco_problema` (migração
 * 20261209100100) sobre os sinais de `public.contexto_de_problema`
 * (lib/dados/problemas.ts valida o formato). Quem pode cada aresta é de
 * `decidirTransicao` (lib/dominio/registros/maquina.ts), chamada antes.
 */
import { MENSAGENS_DE_PROBLEMA as M } from './mensagens';

/** Tamanho mínimo da causa raiz (RN-205) e da solução definitiva (RN-213). */
export const TEXTO_MINIMO = 30;
/** Tamanho mínimo das justificativas "corrigido sem mudança" e de fechamento antecipado. */
export const JUSTIFICATIVA_MINIMA = 10;
/** Período de observação depois da resolução, em dias úteis (RN-217). */
export const DIAS_DE_OBSERVACAO = 10;

export const MOTIVOS_PENDENTES = ['nao_vinculado', 'estado', 'sem_permissao', 'sem_categoria', 'tarefas_abertas', 'falhou'] as const;
export type MotivoPendente = (typeof MOTIVOS_PENDENTES)[number];

export type IncidenteDoProblema = { id: number; numero: string; estado: string; motivoPendente: MotivoPendente | null };

/** Sinais de `public.contexto_de_problema`. */
export type ContextoDeProblema = {
  id: number;
  servicoPreenchido: boolean;
  causaRaizTamanho: number;
  contornoPreenchido: boolean;
  solucaoDefinitivaTamanho: number;
  justificativaSemMudanca: boolean;
  artigoId: number | null;
  artigoEstado: string | null;
  mudancaResolveu: boolean;
  ptaskAbertas: number;
  diasUteisDesdeResolucao: number | null;
  incidentes: IncidenteDoProblema[];
};

/** O que o pedido traz além do contexto: textos que a mesma chamada grava antes de mudar o estado. */
export type PedidoDeAvancoDeProblema = {
  contexto: ContextoDeProblema;
  de: string;
  para: string;
  solucao?: string | null;
  justificativaSemMudanca?: string | null;
  justificativaFechamento?: string | null;
};

function tamanho(texto: string | null | undefined): number {
  return (texto ?? '').trim().length;
}

/**
 * Confere as condições de dados do avanço do PRB.
 *
 * @returns A mensagem da primeira condição que falta, ou nula quando pode avançar.
 */
export function conferirAvancoDeProblema(p: PedidoDeAvancoDeProblema): string | null {
  const { contexto: c, de, para } = p;
  if (de === 'novo' && para === 'em_analise' && !c.servicoPreenchido) return M.semServico;
  if ((para === 'causa_identificada' || para === 'erro_conhecido') && c.causaRaizTamanho < TEXTO_MINIMO) return M.semCausaRaiz;
  if (para === 'erro_conhecido' && !c.contornoPreenchido) return M.semContorno;
  if (para === 'erro_conhecido' && c.artigoEstado !== 'publicado') return M.semArtigo;
  if (para === 'resolvido') {
    if (Math.max(c.solucaoDefinitivaTamanho, tamanho(p.solucao)) < TEXTO_MINIMO) return M.semSolucao;
    const semMudanca = c.justificativaSemMudanca || tamanho(p.justificativaSemMudanca) >= JUSTIFICATIVA_MINIMA;
    if (!c.mudancaResolveu && !semMudanca) return M.semEvidencia;
    if (c.ptaskAbertas > 0) return M.tarefasAbertas;
  }
  if (de === 'resolvido' && para === 'fechado' && (c.diasUteisDesdeResolucao ?? 0) < DIAS_DE_OBSERVACAO &&
      tamanho(p.justificativaFechamento) < JUSTIFICATIVA_MINIMA) {
    return M.emObservacao;
  }
  return null;
}

export type PreviaDaResolucao = { aResolver: number[]; pendentes: { id: number; motivo: MotivoPendente }[] };

/**
 * Quais incidentes a resolução do PRB resolve (RN-215), como
 * `public.resolver_problema`: sem escolha, todos os vinculados; o que não é
 * vinculado fica pendente; o que já não está aberto (`estado`) não é tocado
 * nem listado; os outros motivos ficam pendentes.
 */
export function previaDaResolucao(incidentes: readonly IncidenteDoProblema[], escolhidos: readonly number[] | null): PreviaDaResolucao {
  const porId = new Map(incidentes.map((i) => [i.id, i]));
  const previa: PreviaDaResolucao = { aResolver: [], pendentes: [] };
  for (const id of escolhidos ?? incidentes.map((i) => i.id)) {
    const i = porId.get(id);
    if (!i) previa.pendentes.push({ id, motivo: 'nao_vinculado' });
    else if (i.motivoPendente === null) previa.aResolver.push(id);
    else if (i.motivoPendente !== 'estado') previa.pendentes.push({ id, motivo: i.motivoPendente });
  }
  return previa;
}
