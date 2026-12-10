/**
 * Risco da mudança (spec 0009, RF-P11; RN-258, RN-259). Domínio puro.
 *
 * `pontuarRisco` e `faixaDeRisco` são a porta TypeScript de
 * `privado.pontuar_risco` e `privado.faixa_risco`: as duas são provadas pelas
 * mesmas fixtures (`tests/fixtures/mudancas-casos.json`, lidas por
 * tests/unit/mudancas-paridade.test.ts e por qa/banco/problemas-e-mudancas.sql
 * MUD01). Mudar uma exige mudar a outra.
 */

export const RISCOS = ['baixo', 'medio', 'alto'] as const;
export type Risco = (typeof RISCOS)[number];

export const CRITICIDADES = ['baixa', 'media', 'alta'] as const;
export type Criticidade = (typeof CRITICIDADES)[number];

/** As quatro perguntas do questionário; a quinta é a criticidade do serviço principal, do cadastro. */
export const PONTOS_POR_RESPOSTA = {
  usuarios: { menos_de_50: 0, de_50_a_500: 2, mais_de_500: 4 },
  historico: { sucesso: 0, com_problemas: 2, nunca: 3 },
  reversao: { testada: 0, nao_testada: 2, impossivel: 4 },
} as const;
const PONTOS_DA_CRITICIDADE: Record<Criticidade, number> = { baixa: 0, media: 2, alta: 4 };
const PONTOS_DA_INDISPONIBILIDADE = 3;

export type RespostasDeRisco = {
  usuarios: keyof typeof PONTOS_POR_RESPOSTA.usuarios;
  indisponibilidade: boolean;
  historico: keyof typeof PONTOS_POR_RESPOSTA.historico;
  reversao: keyof typeof PONTOS_POR_RESPOSTA.reversao;
};

/** Limites das faixas (RN-259): 0 a 5 baixo, 6 a 11 médio, 12 a 18 alto. */
export const LIMITE_DO_BAIXO = 5;
export const LIMITE_DO_MEDIO = 11;

function pontosDe(tabela: Readonly<Record<string, number>>, valor: unknown): number | null {
  return typeof valor === 'string' && Object.hasOwn(tabela, valor) ? (tabela[valor] as number) : null;
}

/**
 * Soma as cinco perguntas, de 0 a 18.
 *
 * @param respostas - O JSON gravado em `mudancas.respostas_risco` (pode vir incompleto).
 * @param criticidade - A criticidade do serviço principal; nula sem serviço.
 * @returns A pontuação, ou nula com resposta faltando ou fora da lista.
 */
export function pontuarRisco(respostas: Readonly<Record<string, unknown>>, criticidade: string | null): number | null {
  const partes = [
    pontosDe(PONTOS_POR_RESPOSTA.usuarios, respostas.usuarios),
    pontosDe(PONTOS_DA_CRITICIDADE, criticidade),
    typeof respostas.indisponibilidade === 'boolean' ? (respostas.indisponibilidade ? PONTOS_DA_INDISPONIBILIDADE : 0) : null,
    pontosDe(PONTOS_POR_RESPOSTA.historico, respostas.historico),
    pontosDe(PONTOS_POR_RESPOSTA.reversao, respostas.reversao),
  ];
  return partes.some((p) => p === null) ? null : partes.reduce<number>((soma, p) => soma + (p as number), 0);
}

/** A faixa da pontuação; nula sem pontuação. */
export function faixaDeRisco(pontos: number | null): Risco | null {
  if (pontos === null) return null;
  if (pontos <= LIMITE_DO_BAIXO) return 'baixo';
  return pontos <= LIMITE_DO_MEDIO ? 'medio' : 'alto';
}

/** Ordem das faixas, para comparar; desconhecida vale 0 (`privado.ordem_risco`). */
export function ordemDoRisco(risco: string | null): number {
  return risco === null ? 0 : RISCOS.indexOf(risco as Risco) + 1;
}

/** O gestor só eleva o risco para uma faixa acima da gravada (RN-259). */
export function podeElevar(atual: Risco | null, novo: Risco): boolean {
  return ordemDoRisco(novo) > ordemDoRisco(atual);
}

/**
 * O risco gravado, como `privado.conferir_dados_mudanca`: a padrão é sempre
 * baixo; o elevado vale quando passa do calculado; sem cálculo, médio.
 */
export function riscoEfetivo(variante: 'padrao' | 'normal' | 'emergencial', calculado: Risco | null, elevado: Risco | null): Risco {
  if (variante === 'padrao') return 'baixo';
  if (elevado !== null && ordemDoRisco(elevado) > ordemDoRisco(calculado)) return elevado;
  return calculado ?? 'medio';
}
