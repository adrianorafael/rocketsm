import { describe, expect, it } from 'vitest';

import { escaparHtml, MAXIMO_DE_CELULAS, MAXIMO_DE_COLUNAS, MAXIMO_NO_INDICE, renderizarComIndice, renderizarMarkdown, urlSegura } from '@/lib/dominio/conhecimento/markdown';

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

describe('PEND-565: custo com âncoras (spec 0035)', () => {
  const casos: Record<string, string> = {
    'título de [ com âncoras': '## ' + '['.repeat(N),
    'títulos iguais': '# a\n'.repeat(N / 4),
    'títulos que imitam a repetição': Array.from({ length: N / 8 }, (_, k) => `# a ${k}\n# a`).join('\n'),
  };
  it.each(Object.entries(casos))('%s não trava', (_nome, texto) => {
    const inicio = performance.now();
    const r = renderizarComIndice(texto, { ancoras: true });
    expect(performance.now() - inicio).toBeLessThan(TETO_MS);
    expect(r.indice.length).toBeLessThanOrEqual(MAXIMO_NO_INDICE);
  });
});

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

// PEND-450 e PEND-508 (R0260-01): teto de colunas e de células. A saída é o
// que interessa medir: não depende da máquina. O tempo tem folga larga.
describe('PEND-450: teto das tabelas', () => {
  const tabela = (colunas: number, linhas: number, celula = '') =>
    [`${'a|'.repeat(colunas)}`, `${'---|'.repeat(colunas)}`, ...Array.from({ length: linhas }, () => `${celula}|`)].join('\n');
  const ate = (tamanho: number, colunas: number) => {
    const cabecalho = `${'a|'.repeat(colunas)}\n---|---\n`;
    return `${cabecalho}${'|\n'.repeat(Math.floor((tamanho - cabecalho.length) / 2))}`;
  };

  it.each([
    [30_000, 500],
    [30_000, 2_500],
    [30_000, MAXIMO_DE_COLUNAS],
    [100_000, 2],
    [100_000, MAXIMO_DE_COLUNAS],
    [100_000, 5_000],
  ])('%i caracteres com %i colunas: saída proporcional à entrada', (tamanho, colunas) => {
    const texto = ate(tamanho, colunas);
    const inicio = performance.now();
    const html = renderizarMarkdown(texto);
    expect(performance.now() - inicio).toBeLessThan(TETO_MS);
    expect(html.length).toBeLessThan(2 * texto.length);
  });

  it('muitas tabelas pequenas somam no mesmo teto de células do documento', () => {
    const texto = `${tabela(MAXIMO_DE_COLUNAS, 2)}\n\n`.repeat(400);
    const html = renderizarMarkdown(texto);
    expect(html.match(/<t[dh]>/g)!.length).toBeLessThanOrEqual(MAXIMO_DE_CELULAS);
    expect(html).toContain('<pre><code>');
    expect(html.length).toBeLessThan(10 * texto.length);
  });

  it('no limite de colunas e de células ainda é tabela; um a mais vira texto escapado, sem perder nada', () => {
    expect(renderizarMarkdown(tabela(MAXIMO_DE_COLUNAS, 1))).toMatch(/^<table>/);
    const larga = renderizarMarkdown(tabela(MAXIMO_DE_COLUNAS + 1, 1, '<b>'));
    expect(larga).toMatch(/^<pre><code>a\|a\|/);
    expect(larga).toContain('---|---|');
    expect(larga).toContain('&lt;b&gt;|</code></pre>');
    const linhas = MAXIMO_DE_CELULAS / MAXIMO_DE_COLUNAS - 1;
    expect(renderizarMarkdown(tabela(MAXIMO_DE_COLUNAS, linhas))).toMatch(/^<table>/);
    expect(renderizarMarkdown(tabela(MAXIMO_DE_COLUNAS, linhas + 1))).toMatch(/^<pre>/);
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
