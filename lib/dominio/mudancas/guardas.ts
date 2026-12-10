/**
 * Guardas de avanço da mudança (spec 0009, RF-P12 a RF-P21). Domínio puro.
 *
 * A porta TypeScript de `privado.conferir_avanco_mudanca` (migração
 * 20261209100100): mesmas regras, na mesma ordem, sobre os sinais que
 * `public.contexto_de_mudanca` devolve (lib/dados/mudancas.ts valida o
 * formato). O domínio responde com a mensagem; o banco confere de novo e
 * recusa com 23514 quem passar direto pela Data API.
 *
 * Quem pode cada aresta é de `decidirTransicao` (lib/dominio/registros/maquina.ts),
 * chamada antes; aqui ficam só as condições de dados.
 */
import type { VarianteDeMudanca } from '@/lib/dominio/registros/tipos';
import { duracaoEmMinutos, momentoDeInicio } from './janela';
import { MENSAGENS_DE_MUDANCA as M } from './mensagens';
import type { Risco } from './risco';

/** Tamanho mínimo das justificativas de avanço (conflito, fora do prazo, início antecipado). */
export const JUSTIFICATIVA_MINIMA = 10;
/** Tamanho mínimo do "o que aconteceu e o que aprendemos" (RN-278). */
export const LICOES_MINIMAS = 30;

export const RESULTADOS_DE_MUDANCA = ['sucesso', 'sucesso_com_ressalvas', 'falha', 'revertida'] as const;
export type ResultadoDeMudanca = (typeof RESULTADOS_DE_MUDANCA)[number];

/** Sinais de `public.contexto_de_mudanca`, já com datas. */
export type ContextoDeMudanca = {
  id: number;
  variante: VarianteDeMudanca;
  risco: Risco | null;
  pontuacaoRisco: number | null;
  riscoElevado: Risco | null;
  camposFaltando: string[];
  janelaInicio: Date | null;
  janelaFim: Date | null;
  janelaAprovada: boolean;
  modeloSituacao: string | null;
  modeloJanelaMaximaMinutos: number | null;
  conflitos: number[];
  justificativaConflito: boolean;
  congelamento: { nome: string; inicio: Date; fim: Date } | null;
  excecaoCongelamento: boolean;
  diasUteisAteJanela: number | null;
  justificativaForaDoPrazo: boolean;
  ctaskPlanejamentoAbertas: number;
  ctaskImplementacaoAbertas: number;
  ctaskAbertas: number;
  aprovacoesPendentes: number;
  aprovacaoConcluida: boolean;
  resultado: ResultadoDeMudanca | null;
  licoesTamanho: number;
  revisaoPreenchida: boolean;
  incidentesCausados: number;
};

/** O pedido de avanço: estados, quem pede e as justificativas que vieram junto. */
export type PedidoDeAvanco = {
  contexto: ContextoDeMudanca;
  de: string;
  para: string;
  gestor: boolean;
  justificativaConflito?: string | null;
  justificativaForaDoPrazo?: string | null;
  justificativaInicio?: string | null;
  agora: Date;
};

function justificou(gravada: boolean, enviada: string | null | undefined): boolean {
  return gravada || (enviada ?? '').trim().length >= JUSTIFICATIVA_MINIMA;
}

function modeloRecusa(c: ContextoDeMudanca): boolean {
  const minutos = duracaoEmMinutos({ inicio: c.janelaInicio, fim: c.janelaFim });
  return c.modeloSituacao !== 'ativo' || minutos === null || c.modeloJanelaMaximaMinutos === null || minutos > c.modeloJanelaMaximaMinutos;
}

type Guarda = (p: PedidoDeAvanco) => string | null;

/** As guardas na ordem do gatilho; a primeira que recusa dá a mensagem. */
const GUARDAS: readonly Guarda[] = [
  // RN-251, RN-268: tudo preenchido para sair do rascunho.
  ({ contexto: c, de, para }) =>
    de === 'rascunho' && ['avaliacao', 'aguardando_aprovacao', 'agendada'].includes(para) && c.camposFaltando.length > 0
      ? M.camposFaltando(c.camposFaltando)
      : null,
  // RN-262: conflito pede "ciente do conflito".
  ({ contexto: c, para, justificativaConflito }) =>
    (para === 'avaliacao' || para === 'aguardando_aprovacao' || (para === 'agendada' && c.variante === 'padrao')) &&
    c.conflitos.length > 0 &&
    !justificou(c.justificativaConflito, justificativaConflito)
      ? M.conflito
      : null,
  // RN-263, RN-264: congelamento barra a padrão e a normal sem exceção.
  ({ contexto: c, para }) =>
    (para === 'aguardando_aprovacao' || para === 'agendada') &&
    c.congelamento !== null &&
    (c.variante === 'padrao' || (c.variante === 'normal' && !c.excecaoCongelamento))
      ? M.congelamento(c.congelamento.nome)
      : null,
  // RN-256: 3 dias úteis de antecedência ou o aceite fora do prazo.
  ({ contexto: c, de, para, justificativaForaDoPrazo }) =>
    de === 'avaliacao' && para === 'aguardando_aprovacao' && (c.diasUteisAteJanela ?? 0) < 3 &&
    !justificou(c.justificativaForaDoPrazo, justificativaForaDoPrazo)
      ? M.foraDoPrazo
      : null,
  // RN-277: planejamento terminado.
  ({ contexto: c, de, para }) =>
    ((para === 'aguardando_aprovacao' && de !== 'agendada') || (para === 'agendada' && c.variante === 'padrao')) &&
    c.ctaskPlanejamentoAbertas > 0
      ? M.planejamentoAberto
      : null,
  // RN-252, RN-253, RN-270: a padrão pelo modelo; as outras com o conjunto aprovado.
  ({ contexto: c, para }) => {
    if (para !== 'agendada') return null;
    if (c.variante === 'padrao') return modeloRecusa(c) ? M.modeloInvalido : null;
    return c.aprovacaoConcluida ? null : M.semAprovacao;
  },
  // RN-273, RN-274: a janela de início; normal e emergencial com a janela aprovada.
  ({ contexto: c, de, para, gestor, justificativaInicio, agora }) => {
    if (de !== 'agendada' || para !== 'em_implementacao') return null;
    const antecipa = gestor && (justificativaInicio ?? '').trim().length >= JUSTIFICATIVA_MINIMA;
    const momento = momentoDeInicio({ inicio: c.janelaInicio, fim: c.janelaFim }, agora, antecipa);
    if (momento === 'expirada') return M.janelaExpirada;
    if (momento === 'cedo') return M.inicioCedo;
    if (c.variante !== 'padrao') return c.janelaAprovada ? null : M.janelaNaoAprovada;
    return modeloRecusa(c) || c.congelamento !== null ? M.modeloOuCongelamento : null;
  },
  // RN-277: implementação e teste terminados.
  ({ contexto: c, de, para }) =>
    de === 'em_implementacao' && para === 'em_revisao' && c.ctaskImplementacaoAbertas > 0 ? M.implementacaoAberta : null,
  // RN-278, RN-279, RN-269: fechar.
  ({ contexto: c, para }) => {
    if (para !== 'fechada') return null;
    if (c.resultado === null) return M.semResultado;
    if (c.resultado !== 'sucesso' && c.licoesTamanho < LICOES_MINIMAS) return M.semLicoes;
    if (c.ctaskAbertas > 0) return M.tarefasAbertas;
    return c.variante === 'emergencial' && !c.revisaoPreenchida ? M.semRevisao : null;
  },
];

/**
 * Confere as condições de dados do avanço.
 *
 * @returns A mensagem da primeira guarda que recusa, ou nula quando pode avançar.
 */
export function conferirAvancoDeMudanca(p: PedidoDeAvanco): string | null {
  for (const guarda of GUARDAS) {
    const mensagem = guarda(p);
    if (mensagem) return mensagem;
  }
  return null;
}
