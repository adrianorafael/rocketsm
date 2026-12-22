import { describe, expect, it } from 'vitest';

import { escaparHtml, renderizarMarkdown, urlSegura } from '@/lib/dominio/conhecimento/markdown';

// PEND-565: `renderizarMarkdown` roda no servidor a cada leitura do artigo,
// então uma entrada patológica não pode custar tempo nem memória quadráticos.

const N = 100_000;
// Folgado de propósito: o custo linear fica na casa dos milissegundos, e o
// quadrático passava de 3 s.
const TETO_MS = 1_500;

const PATOLOGICAS: Record<string, string> = {
  'muitos [': '['.repeat(N),
  'muitos ![': '!['.repeat(N / 2),
  '[a]( sem fechar': '[a]('.repeat(N / 4),
  '![a]( sem fechar': '![a]('.repeat(N / 5),
  'colchetes aninhados': '['.repeat(N / 2) + ']'.repeat(N / 2),
  'aninhados com endereço aberto': '[['.repeat(N / 8) + '](a'.repeat(N / 8),
  'imagem dentro de link sem fim': '[![a](b'.repeat(N / 7),
  'título só de espaços e U+2028': '#' + ' '.repeat(N) + '\u2028',
  'item só de espaços e U+2028': '-' + ' '.repeat(N) + '\u2028',
  'item numerado só de espaços e U+2028': '1.' + ' '.repeat(N) + '\u2028',
  'separador de tabela aberto': 'a|b\n' + '|---'.repeat(N / 4) + 'x',
};

describe('PEND-565: custo do renderizador', () => {
  it.each(Object.entries(PATOLOGICAS))('%s não trava', (_nome, texto) => {
    const inicio = performance.now();
    const html = renderizarMarkdown(texto);
    expect(performance.now() - inicio).toBeLessThan(TETO_MS);
    expect(html.length).toBeGreaterThan(0);
  });

  it('cabeçalho de tabela largo com muitas linhas curtas não multiplica colunas por linhas', () => {
    const texto = `${'a|'.repeat(5_000)}\n---|---\n${'|\n'.repeat(5_000)}`;
    const inicio = performance.now();
    const html = renderizarMarkdown(texto);
    expect(performance.now() - inicio).toBeLessThan(TETO_MS);
    expect(html.length).toBeLessThan(20 * texto.length);
  });

  it('a tabela comum continua completando a linha curta com células vazias', () => {
    expect(renderizarMarkdown('a|b|c\n---|---|---\n1|')).toBe(
      '<table><thead><tr><th>a</th><th>b</th><th>c</th></tr></thead><tbody><tr><td>1</td><td></td><td></td></tr></tbody></table>',
    );
  });

  it('os marcadores de título e de item tiram todos os espaços do começo, como antes', () => {
    expect(renderizarMarkdown('##    Título')).toBe('<h3>Título</h3>');
    expect(renderizarMarkdown('#    ')).toBe('<h2> </h2>');
    expect(renderizarMarkdown('-    um\n-    ')).toBe('<ul><li>um</li><li></li></ul>');
    expect(renderizarMarkdown('1.    um')).toBe('<ol><li>um</li></ol>');
  });
});

// A troca das expressões regulares por uma varredura não pode mudar o HTML:
// este é o texto em linha como era antes, usado de gabarito.
function comExpressoes(texto: string): string {
  const pedacos: string[] = [];
  const guardar = (html: string) => `\uE000${pedacos.push(html) - 1}\uE000`;
  const enfatizar = (t: string) =>
    t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>');
  const desescapar = (t: string) =>
    t.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e] as string);
  let t = texto.replace(/`([^`]+)`/g, (_, c: string) => guardar(`<code>${escaparHtml(c)}</code>`));
  t = escaparHtml(t);
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt: string, url: string) => {
    const segura = urlSegura(desescapar(url), true);
    return segura === null ? alt : guardar(`<img src="${escaparHtml(segura)}" alt="${alt}" loading="lazy">`);
  });
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, rotulo: string, url: string) => {
    const segura = urlSegura(desescapar(url), false);
    if (segura === null) return rotulo;
    const externo = !segura.startsWith('/');
    return guardar(`<a href="${escaparHtml(segura)}"${externo ? ' rel="noopener noreferrer nofollow"' : ''}>${enfatizar(rotulo)}</a>`);
  });
  return enfatizar(t).replace(/\uE000(\d+)\uE000/g, (_, i: string) => pedacos[Number(i)] as string);
}

describe('PEND-565: a varredura dá o mesmo HTML que as expressões regulares', () => {
  it('em 20 mil linhas sorteadas com os caracteres que decidem link e imagem', () => {
    const pecas = ['[a', '](/x', ')', ')', '](https://x.invalid', '[', ']', '(', ')', '!', '![', '](', '*', '`', '&', '<', '"', '/', '//', 'a', ' ', '\t', '\u00a0', 'https://x.invalid', 'javascript:', '.'];
    let semente = 565;
    const sorteio = (teto: number) => {
      semente = (semente * 48_271) % 2_147_483_647;
      return semente % teto;
    };
    let comLink = 0;
    for (let n = 0; n < 20_000; n += 1) {
      // O "x" na frente mantém a linha num parágrafo, sem marca de bloco.
      const linha = `x${Array.from({ length: sorteio(24) }, () => pecas[sorteio(pecas.length)]).join('')}`;
      const esperado = `<p>${comExpressoes(linha)}</p>`;
      expect(renderizarMarkdown(linha), JSON.stringify(linha)).toBe(esperado);
      if (/<(a|img) /.test(esperado)) comLink += 1;
    }
    expect(comLink).toBeGreaterThan(200);
  });
});
