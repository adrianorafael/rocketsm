/**
 * Tipos e limites da base de conhecimento (spec 0010). Os mesmos valores
 * estão nos checks e nas RPCs de 20261210100000 e 20261210100200.
 * Domínio puro (SD-005).
 */

/** Estados do artigo (glossário; workflows-por-tipo.md, seção 8). */
export const ESTADOS_DE_ARTIGO = ['rascunho', 'publicado', 'arquivado'] as const;
export type EstadoDeArtigo = (typeof ESTADOS_DE_ARTIGO)[number];

/** Visibilidade (RN-722): `interno` é o padrão. */
export const VISIBILIDADES = ['interno', 'portal', 'publico'] as const;
export type Visibilidade = (typeof VISIBILIDADES)[number];

/** Registros que recebem vínculo com artigo (RN-728). */
export const TIPOS_VINCULAVEIS = ['incidente', 'item_requisicao', 'problema'] as const;
export type TipoVinculavel = (typeof TIPOS_VINCULAVEIS)[number];

export const LIMITES_DO_ARTIGO = {
  tituloMinimo: 5,
  tituloMaximo: 200,
  resumoMaximo: 500,
  corpoMaximo: 100_000,
  campoDeErroMaximo: 10_000,
  palavrasMaximo: 20,
  palavraMaxima: 40,
  portaisMaximo: 20,
  termoMaximo: 200,
  /** RN-760. */
  termoDeBuscaMinimo: 2,
  /** RN-726. */
  termoDeSugestaoMinimo: 3,
  referenciasMaximo: 20,
  categoriaNomeMaximo: 80,
} as const;
