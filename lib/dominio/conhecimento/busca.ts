/**
 * Termo de busca e de sugestão (spec 0010, RF-K15, RF-K16; RN-760, RN-726)
 * e as referências a artigos numa nota (RF-K13, RN-728). O termo segue
 * `privado.termo_de_busca` (20261210100000), provado pelas fixtures de
 * tests/fixtures/conhecimento-casos.json. Domínio puro.
 */
import { LIMITES_DO_ARTIGO as L } from './tipos';

/**
 * Termo aparado, com os espaços internos reduzidos a um, entre `minimo` e
 * 200 caracteres (contados como o Postgres conta); nulo fora disso. Só os
 * espaços ASCII contam como espaço, como no `\s` do Postgres.
 */
export function termoValido(termo: string | null | undefined, minimo: number): string | null {
  const t = (termo ?? '').replace(/[ \t\n\r\f\v]+/g, ' ').replace(/^ | $/g, '');
  const tamanho = [...t].length;
  return tamanho >= minimo && tamanho <= L.termoMaximo ? t : null;
}

const NUMERO_KB = /\bKB\d{7,12}\b/gi;
const CAMINHO_DO_PORTAL = /\/portais\/[a-z0-9-]+\/artigos\/([a-z0-9]+(?:-[a-z0-9]+)*)/g;

/**
 * Referências a artigos no texto de uma nota: números KB (também em
 * `/conhecimento/KB...`) e slugs de `/portais/<portal>/artigos/<slug>`.
 * Sem repetição, na ordem do texto.
 */
export function referenciasDeArtigo(texto: string): string[] {
  const achadas: { posicao: number; valor: string }[] = [];
  for (const m of texto.matchAll(NUMERO_KB)) achadas.push({ posicao: m.index, valor: m[0].toUpperCase() });
  for (const m of texto.matchAll(CAMINHO_DO_PORTAL)) achadas.push({ posicao: m.index, valor: m[1] as string });
  achadas.sort((a, b) => a.posicao - b.posicao);
  return [...new Set(achadas.map((a) => a.valor))];
}
