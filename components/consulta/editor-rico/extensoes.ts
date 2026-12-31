/**
 * O esquema do editor rico (spec 0035, RF-BC20): só o que o leitor de
 * artigos sabe desenhar, com os nomes que `lib/dominio/conhecimento/editor.ts`
 * usa no JSON. Nada aqui grava estilo por atributo (CSP), e o nó de imagem só
 * desenha `<img>` para endereço do próprio site: o resto vira texto.
 */
import { Extension, mergeAttributes, Node } from '@tiptap/core';
import Blockquote from '@tiptap/extension-blockquote';
import { BulletList, ListItem, OrderedList, TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { TextSelection } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import type { Editor } from '@tiptap/core';
import { TIPOS_DE_AVISO, type TipoDeAviso } from '@/lib/dominio/conhecimento/editor';

export const ROTULOS_DOS_AVISOS: Record<TipoDeAviso, string> = {
  NOTE: 'Nota', TIP: 'Dica', IMPORTANT: 'Importante', WARNING: 'Atenção', CAUTION: 'Cuidado',
};
const CLASSES_DOS_AVISOS: Record<TipoDeAviso, string> = {
  NOTE: 'nota', TIP: 'dica', IMPORTANT: 'importante', WARNING: 'atencao', CAUTION: 'cuidado',
};

const tipoDoAviso = (valor: unknown): TipoDeAviso =>
  (TIPOS_DE_AVISO as readonly string[]).includes(String(valor)) ? (valor as TipoDeAviso) : 'NOTE';

const Aviso = Node.create({
  name: 'aviso',
  group: 'block',
  content: 'paragraph',
  defining: true,
  addAttributes: () => ({ tipo: { default: 'NOTE', parseHTML: (e) => tipoDoAviso(e.getAttribute('data-aviso')) } }),
  parseHTML: () => [{ tag: 'div[data-aviso]', contentElement: 'div' }],
  renderHTML: ({ node }) => {
    const tipo = tipoDoAviso(node.attrs.tipo);
    return ['div', { class: `aviso aviso--${CLASSES_DOS_AVISOS[tipo]}`, 'data-aviso': tipo },
      ['p', { class: 'aviso-titulo', contenteditable: 'false' }, ROTULOS_DOS_AVISOS[tipo]], ['div', 0]];
  },
});

const Detalhes = Node.create({
  name: 'detalhes',
  group: 'block',
  content: 'block+',
  defining: true,
  addAttributes: () => ({ resumo: { default: 'Detalhes' } }),
  parseHTML: () => [{ tag: 'div[data-detalhes]', contentElement: 'div' }],
  renderHTML: ({ node }) => ['div', { class: 'editor-detalhes', 'data-detalhes': '' },
    ['p', { class: 'editor-detalhes-resumo', contenteditable: 'false' }, String(node.attrs.resumo)], ['div', 0]],
});

/** O trecho que não voltaria igual: aparece como está e só muda no modo Markdown. */
const MarkdownBruto = Node.create({
  name: 'markdownBruto',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes: () => ({ texto: { default: '' } }),
  parseHTML: () => [{ tag: 'pre[data-markdown-bruto]' }],
  renderHTML: ({ node }) => ['pre', { class: 'editor-bruto', 'data-markdown-bruto': '', title: 'Trecho em Markdown: edite no modo Markdown' }, String(node.attrs.texto)],
});

const Imagem = Node.create({
  name: 'image',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes: () => ({ src: { default: '' }, alt: { default: '' } }),
  parseHTML: () => [{ tag: 'img[src]' }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const src = String(node.attrs.src);
    // Só o próprio site: a CSP recusaria o resto, e um endereço de fora não entra no DOM do editor.
    if (src.startsWith('/') && !src.startsWith('//')) return ['img', mergeAttributes(HTMLAttributes, { src, alt: String(node.attrs.alt) })];
    return ['span', { class: 'editor-imagem-externa' }, `Imagem: ${String(node.attrs.alt) || src}`];
  },
});

/** Move o bloco de primeiro nível em que está o cursor (RF-BC21). */
export function moverBloco(editor: Editor, direcao: -1 | 1): boolean {
  const { state } = editor;
  const { $from } = state.selection;
  if ($from.depth < 1) return false;
  const indice = $from.index(0);
  const alvo = indice + direcao;
  if (alvo < 0 || alvo >= state.doc.childCount) return false;
  const no = state.doc.child(indice);
  const inicio = $from.before(1);
  const deslocamento = $from.pos - inicio;
  const vizinho = state.doc.child(alvo);
  const destino = direcao < 0 ? inicio - vizinho.nodeSize : inicio + vizinho.nodeSize;
  const tr = state.tr.delete(inicio, inicio + no.nodeSize).insert(destino, no);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(destino + deslocamento, tr.doc.content.size))));
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}

const MoverBloco = Extension.create({
  name: 'moverBloco',
  addKeyboardShortcuts() {
    return {
      'Alt-Shift-ArrowUp': () => moverBloco(this.editor, -1),
      'Alt-Shift-ArrowDown': () => moverBloco(this.editor, 1),
    };
  },
});

export const EXTENSOES = [
  StarterKit.configure({
    blockquote: false, bulletList: false, orderedList: false, listItem: false, listKeymap: false,
    strike: false, underline: false,
    heading: { levels: [2, 3, 4, 5] },
    link: { openOnClick: false, autolink: false, linkOnPaste: false, HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: null } },
  }),
  Blockquote.extend({ content: 'paragraph' }),
  BulletList, OrderedList, ListItem.extend({ content: 'paragraph' }),
  TaskList, TaskItem.extend({ content: 'paragraph' }).configure({ nested: false }),
  TableKit.configure({ table: { resizable: false } }),
  Aviso, Detalhes, MarkdownBruto, Imagem, MoverBloco,
];
