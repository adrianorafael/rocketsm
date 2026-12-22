import { describe, expect, it } from 'vitest';
import { renderizarNota } from '@/lib/dominio/conhecimento/markdown';

describe('perfil de nota do Markdown (spec 0024)', () => {
  it('formata negrito, itálico, listas, link e código', () => {
    expect(renderizarNota('**a** e *b*\n- um\n- dois\n1. x')).toBe(
      '<p><strong>a</strong> e <em>b</em></p>\n<ul><li>um</li><li>dois</li></ul>\n<ol><li>x</li></ol>');
    expect(renderizarNota('[ver `x`](https://a.example/p)')).toBe(
      '<p><a href="https://a.example/p" rel="noopener noreferrer nofollow">ver <code>x</code></a></p>');
    expect(renderizarNota('```\n<b>**a**\n```')).toBe('<pre><code>&lt;b&gt;**a**</code></pre>');
    expect(renderizarNota('`[a](https://a.example)`')).toBe('<p><code>[a](https://a.example)</code></p>');
  });

  it('nota vazia, cerca sem fechamento e lista no fim do texto', () => {
    expect(renderizarNota(null)).toBe('');
    expect(renderizarNota(undefined)).toBe('');
    expect(renderizarNota('```\nsem fim')).toBe('<pre><code>sem fim</code></pre>');
    expect(renderizarNota('```')).toBe('<pre><code></code></pre>');
    expect(renderizarNota('a\n1. b')).toBe('<p>a</p>\n<ol><li>b</li></ol>');
  });

  it('crase sozinha fica como texto, e o link interno não leva rel', () => {
    expect(renderizarNota('``')).toBe('<p>``</p>');
    expect(renderizarNota('[a](/portais/ti)')).toBe('<p><a href="/portais/ti">a</a></p>');
  });

  it('título, imagem, citação, tabela e linha saem como texto', () => {
    const html = renderizarNota('# t\n![i](https://a.example/i.png)\n> c\n|a|\n|---|\n---');
    expect(html).not.toMatch(/<(h\d|img|a |blockquote|table|hr)/);
    expect(html).toContain('![i](https://a.example/i.png)');
  });

  it('não deixa passar HTML nem endereço perigoso', () => {
    expect(renderizarNota('<img src=x onerror=alert(1)>')).not.toContain('<img');
    for (const url of ['javascript:alert`1`', 'data:text/html,x', '//fora.example', '/.//fora.example', '/\\fora']) {
      expect(renderizarNota(`[a](${url})`), url).toBe('<p>a</p>');
    }
    expect(renderizarNota('[a](https://a.example/"onmouseover="x)')).not.toContain('"onmouseover="');
    expect(renderizarNota('\uE0000\uE000 `x`')).toBe('<p>0 <code>x</code></p>');
  });

  it('entrada hostil de 20 mil caracteres termina depressa e não cresce sem limite', () => {
    const hostis = ['[', '*', '**', '`', '[a](', '](', '!['].map((p) => p.repeat(20000 / p.length));
    hostis.push(`[${'a'.repeat(300)}](${'b'.repeat(2000)}`.repeat(8), '"'.repeat(20000), '- a\n'.repeat(5000));
    const inicio = performance.now();
    for (const entrada of hostis) expect(renderizarNota(entrada).length).toBeLessThan(entrada.length * 10);
    expect(performance.now() - inicio).toBeLessThan(2000);
  });
});
