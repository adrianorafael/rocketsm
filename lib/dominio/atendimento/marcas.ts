/**
 * Os botões de formatação da nota (spec 0024, RF-IN12): aplicam as marcas ao
 * trecho escolhido da área de texto. Sem Zod: o navegador importa.
 */

export const MARCAS = {
  negrito: { rotulo: 'Negrito', atalho: 'b' },
  italico: { rotulo: 'Itálico', atalho: 'i' },
  lista: { rotulo: 'Lista', atalho: null },
  numerada: { rotulo: 'Numerada', atalho: null },
  link: { rotulo: 'Link', atalho: 'k' },
  codigo: { rotulo: 'Código', atalho: null },
} as const;
export type Marca = keyof typeof MARCAS;

export type Trecho = { texto: string; inicio: number; fim: number };

function cercar(t: Trecho, antes: string, depois: string, padrao: string): Trecho {
  const escolhido = t.texto.slice(t.inicio, t.fim) || padrao;
  const texto = t.texto.slice(0, t.inicio) + antes + escolhido + depois + t.texto.slice(t.fim);
  return { texto, inicio: t.inicio + antes.length, fim: t.inicio + antes.length + escolhido.length };
}

/** Prefixa cada linha do trecho (a linha inteira, mesmo com o cursor no meio). */
function prefixar(t: Trecho, prefixo: (n: number) => string): Trecho {
  const inicio = t.inicio === 0 ? 0 : t.texto.lastIndexOf('\n', t.inicio - 1) + 1;
  const quebra = t.texto.indexOf('\n', Math.max(t.fim, inicio));
  const fim = quebra === -1 ? t.texto.length : quebra;
  const linhas = t.texto.slice(inicio, fim).split('\n').map((l, i) => prefixo(i + 1) + l).join('\n');
  return { texto: t.texto.slice(0, inicio) + linhas + t.texto.slice(fim), inicio: inicio + prefixo(1).length, fim: inicio + linhas.length };
}

export function aplicarMarca(t: Trecho, marca: Marca): Trecho {
  switch (marca) {
    case 'negrito':
      return cercar(t, '**', '**', 'texto');
    case 'italico':
      return cercar(t, '*', '*', 'texto');
    case 'codigo':
      return t.texto.slice(t.inicio, t.fim).includes('\n') ? cercar(t, '```\n', '\n```', 'código') : cercar(t, '`', '`', 'código');
    case 'link':
      return cercar(t, '[', '](https://)', 'texto do link');
    case 'lista':
      return prefixar(t, () => '- ');
    case 'numerada':
      return prefixar(t, (n) => `${n}. `);
  }
}
