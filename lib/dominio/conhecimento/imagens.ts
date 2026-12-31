/**
 * Imagens do artigo (spec 0035, RF-BC22). Puro e sem Zod: o editor importa.
 * O tipo vem dos primeiros bytes, nunca do nome nem do `content-type`; a
 * outra porta é `privado.tipo_da_imagem`, provada pelas mesmas fixtures
 * (`tests/fixtures/imagens-casos.json`).
 */
export const TAMANHO_MAXIMO_DA_IMAGEM = 3 * 1024 * 1024;
export type TipoDeImagem = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

const comeca = (b: Uint8Array, prefixo: number[], desde = 0) => prefixo.every((x, i) => b[desde + i] === x);

/** O tipo pelos primeiros bytes; nulo para o resto (SVG incluído). */
export function tipoDaImagem(b: Uint8Array): TipoDeImagem | null {
  if (comeca(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (comeca(b, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (comeca(b, [0x47, 0x49, 0x46, 0x38]) && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'image/gif';
  if (b.length >= 12 && comeca(b, [0x52, 0x49, 0x46, 0x46]) && comeca(b, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}

/** O endereço da imagem, que o leitor desenha como `<img>` (caminho do próprio site). */
export const caminhoDaImagem = (id: string) => `/anexos/artigos/${id}`;

/** O id de imagem no endereço: só UUID (o resto é 404 sem ir ao banco). */
export const ID_DE_IMAGEM = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** O Markdown da imagem: o texto alternativo sem colchetes nem quebra. */
export function markdownDaImagem(id: string, alt: string): string {
  return `![${alt.replace(/[[\]\n\r]/g, ' ').replace(/\s+/g, ' ').trim()}](${caminhoDaImagem(id)})`;
}
