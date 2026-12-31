import { describe, expect, test } from 'vitest';

import { blocoParaMarkdown, editorParaMarkdown, emLinhaParaNos, markdownParaEditor, mudariaNaLeitura, type No, nosParaLinha } from '@/lib/dominio/conhecimento/editor';
import { renderizarMarkdown } from '@/lib/dominio/conhecimento/markdown';
import referencia from '../fixtures/markdown-referencia.json';

// Spec 0035, RF-BC20: a ida e volta pelo editor não muda o que o leitor desenha.
const EXTRAS: Record<string, string> = {
  tudo: '# Título\n\nTexto com **negrito**, *itálico*, `código` e [link](/x).\nSegunda linha.\n\n- a\n- b\n\n1. um\n2. dois\n\n> cita\n> mais\n\n---\n\n```js\nconst a = 1;\n```',
  avisos: '> [!WARNING]\n> Cuidado com **isto**\n\n> [!tip]',
  tarefas: '- [ ] fazer\n- [x] feito',
  recolhivel: '<details>\n<summary>Ver *mais*</summary>\n\nDentro\n\n- item\n</details>',
  'recolhivel aberto': '<details>\n<summary>Sem fim</summary>\ntexto',
  tabela: '| a | b |\n|---|:---:|\n| 1 | **2** |\n| só |',
  artigo: 'Veja [VPN](KB0000001) e ![logo](/anexos/artigos/1).',
  'link inseguro': '[x](javascript:alert(1)) e ![y](javascript:1)',
  'mistura de lista': '- [ ] tarefa\n- comum',
  'ênfase sobre link': '**a [b](/c) d** e *[e](/f)*',
  'código sem fim': '```\nsem fim',
  'link no rótulo com imagem': '[![a](/b)](/c)',
  vazio: '',
  'títulos': '## dois\n### três\n#### quatro\n#    ',
  'colchetes sem par': 'a [b e ![c',
  'link quebrado': '[a](b c) [d](e',
  'código vazio': '```\n```',
  'recolhível vazio': '<details>\n<summary>Nada</summary>\n</details>',
};

const casos = [
  ...(referencia as { casos: { entrada: string }[] }).casos.map((c, i) => [`referência ${i + 1}`, c.entrada] as const),
  ...Object.entries(EXTRAS),
];

describe('ida e volta pelo editor (RF-BC20)', () => {
  test.each(casos)('%s', (_nome, md) => {
    const { documento, fiel } = markdownParaEditor(md);
    expect(fiel).toBe(true);
    expect(renderizarMarkdown(editorParaMarkdown(documento))).toBe(renderizarMarkdown(md));
  });

  test('o que não volta igual fica como Markdown intacto', () => {
    const { documento } = markdownParaEditor('a\uE001b\n\nfim');
    expect(documento.content?.[0]).toEqual({ type: 'markdownBruto', attrs: { texto: 'a\uE001b' } });
    expect(editorParaMarkdown(documento)).toBe('a\uE001b\n\nfim');
  });

  test('marcas e escrita', () => {
    expect(emLinhaParaNos('**a** `b`')).toEqual([
      { type: 'text', text: 'a', marks: [{ type: 'bold' }] }, { type: 'text', text: ' ' }, { type: 'text', text: 'b', marks: [{ type: 'code' }] },
    ]);
    expect(nosParaLinha(emLinhaParaNos('**a [b](/c)** d'))).toBe('**a [b](/c)** d');
    expect(blocoParaMarkdown({ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 't' }] })).toBe('## t');
    expect(blocoParaMarkdown({ type: 'desconhecido', content: [{ type: 'text', text: 'x' }] })).toBe('x');
    expect(editorParaMarkdown({ type: 'doc', content: [{ type: 'paragraph' }] })).toBe('');
  });
});

describe('nós sem atributos e modelos (RF-BC20, RF-BC23)', () => {
  test('cada nó tem um padrão', () => {
    const doc: No = { type: 'doc', content: [
      { type: 'heading', content: [{ type: 'text' }] },
      { type: 'codeBlock', attrs: { language: null }, content: [{ type: 'text' }] },
      { type: 'aviso', content: [{ type: 'paragraph' }] },
      { type: 'blockquote' },
      { type: 'bulletList' },
      { type: 'bulletList', content: [{ type: 'listItem' }] },
      { type: 'taskList' },
      { type: 'taskList', content: [{ type: 'taskItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] }] },
      { type: 'orderedList' },
      { type: 'table' },
      { type: 'table', content: [{ type: 'tableRow' }] },
      { type: 'detalhes' },
      { type: 'markdownBruto' },
      { type: 'paragraph', content: [{ type: 'image' }, { type: 'text', text: 'c', marks: [{ type: 'link', attrs: { href: '/x' } }, { type: 'code' }] }] },
    ] };
    expect(editorParaMarkdown(doc)).toBe([
      '# ', '```\n\n```', '> [!NOTE]', '> ', '- ', '- [ ] a', '', '| |\n| --- |', '|  |\n| --- |', '<details>\n<summary>Detalhes</summary>\n\n</details>', '', '![]()[`c`](/x)',
    ].filter((b) => b !== '').join('\n\n'));
    expect(editorParaMarkdown({ type: 'doc' })).toBe('');
    expect(nosParaLinha([{ type: 'text', text: 'a', marks: [{ type: 'bold' }] }, { type: 'hardBreak' }, { type: 'text', text: 'b', marks: [{ type: 'bold' }] }]))
      .toBe('**a**\n**b**');
  });

  test('cada modelo abre no texto rico e volta igual', async () => {
    const { MODELOS_DE_ARTIGO } = await import('@/lib/dominio/conhecimento/modelos');
    for (const m of MODELOS_DE_ARTIGO) {
      const { documento, fiel } = markdownParaEditor(m.texto);
      expect(fiel).toBe(true);
      expect(documento.content?.some((n) => n.type === 'markdownBruto')).toBe(false);
    }
  });
});

test('alt com colchete ou quebra não fecha a imagem antes', () => {
  const md = editorParaMarkdown({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'image', attrs: { src: '/anexos/artigos/x', alt: 'a]b[c\nd' } }] }] });
  expect(md).toBe('![a b c d](/anexos/artigos/x)');
});

describe('texto digitado com forma de marca (mudariaNaLeitura)', () => {
  const p = (...content: No[]): No => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
  const t = (text: string, marks?: No['marks']): No => ({ type: 'text', text, ...(marks ? { marks } : {}) });
  test.each([
    ['asterisco', p(t('veja *x* aqui'))],
    ['crase', p(t('o `comando` roda'))],
    ['link', p(t('[a](/b)'))],
    ['negrito literal', p(t('**forte**'))],
  ])('%s é avisado', (_nome, doc) => { expect(mudariaNaLeitura(doc)).toBe(true); });
  test('barra numa célula é avisada', () => {
    const celula = (tipo: string, texto: string): No => ({ type: tipo, content: [{ type: 'paragraph', content: [t(texto)] }] });
    const doc: No = { type: 'doc', content: [{ type: 'table', content: [
      { type: 'tableRow', content: [celula('tableHeader', 'a'), celula('tableHeader', 'b')] },
      { type: 'tableRow', content: [celula('tableCell', '1|2'), celula('tableCell', '3')] },
    ] }] };
    expect(mudariaNaLeitura(doc)).toBe(true);
  });
  test.each([
    ['texto comum', p(t('Abra o menu e clique em Salvar.'))],
    ['marcas de verdade', p(t('a '), t('b', [{ type: 'bold' }]), t(' e '), t('c', [{ type: 'code' }]))],
    ['documento com parágrafo vazio', { type: 'doc', content: [{ type: 'paragraph' }, { type: 'paragraph', content: [t('x')] }] } as No],
    ['imagem e quebra', p(t('a'), { type: 'hardBreak' }, { type: 'image', attrs: { src: '/anexos/artigos/x', alt: 'tela' } })],
    ['bloco bruto', markdownParaEditor('a\uE001b').documento],
    ['imagem sem alt, texto sem conteúdo e bloco sem filhos', { type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'image', attrs: { src: '/anexos/artigos/x' } }, { type: 'text' }] },
      { type: 'markdownBruto', attrs: {} }, { type: 'horizontalRule' },
    ] } as No],
  ])('%s não é avisado', (_nome, doc) => { expect(mudariaNaLeitura(doc)).toBe(false); });
  test('todos os casos da fixture do leitor, abertos e não editados, não avisam', () => {
    for (const c of (referencia as { casos: { entrada: string }[] }).casos) expect(mudariaNaLeitura(markdownParaEditor(c.entrada).documento)).toBe(false);
  });
});
