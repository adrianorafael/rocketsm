/**
 * O `[[` do editor (spec 0035, RF-BC11): o termo digitado depois de `[[` até
 * o cursor, e a troca pelo link `[título](KB...)`. Puro e sem Zod: o editor
 * (Client Component) importa.
 */

/** Até 60 caracteres depois do `[[`, sem colchete nem quebra de linha. */
const ABERTO = /\[\[([^[\]\n]{0,60})$/;

/** O `[[` aberto antes do cursor: onde começa e o termo, ou nulo. */
export function termoDaLigacao(texto: string, cursor: number): { inicio: number; termo: string } | null {
  const antes = texto.slice(Math.max(0, cursor - 64), cursor);
  const m = ABERTO.exec(antes);
  if (m === null) return null;
  return { inicio: cursor - m[0].length, termo: (m[1] as string).trim() };
}

/** O rótulo do link: o título sem colchetes, que fechariam o rótulo antes. */
export function rotuloDoLink(titulo: string): string {
  return titulo.replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim() || 'artigo';
}

/** Troca `[[termo` (de `inicio` ao cursor) pelo link e devolve o texto e o cursor novo. */
export function inserirLigacao(
  texto: string, inicio: number, cursor: number, artigo: { numero: string; titulo: string },
): { texto: string; cursor: number } {
  const link = `[${rotuloDoLink(artigo.titulo)}](${artigo.numero})`;
  return { texto: `${texto.slice(0, inicio)}${link}${texto.slice(cursor)}`, cursor: inicio + link.length };
}
