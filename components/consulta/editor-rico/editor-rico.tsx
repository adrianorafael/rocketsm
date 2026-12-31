'use client';
/**
 * O modo de texto rico do editor de artigo (spec 0035, RF-BC20 e RF-BC21),
 * baixado só na página de edição (`next/dynamic`, RF-BC24). O documento entra
 * pela conversão de `lib/dominio/conhecimento/editor.ts` e sai por ela a cada
 * mudança da pessoa: abrir e fechar sem editar não muda o texto (nenhuma
 * revisão sem mudança).
 */
import { type Editor, EditorContent, useEditor } from '@tiptap/react';
import { type KeyboardEvent as EventoDeTecla, useEffect, useMemo, useRef, useState } from 'react';
import { editorParaMarkdown, markdownParaEditor, mudariaNaLeitura, type No, TIPOS_DE_AVISO, type TipoDeAviso } from '@/lib/dominio/conhecimento/editor';
import { caminhoDaImagem } from '@/lib/dominio/conhecimento/imagens';
import { enviarImagem, pedirTextoAlternativo } from './enviar-imagem';
import { EXTENSOES, moverBloco, ROTULOS_DOS_AVISOS } from './extensoes';

type Comando = { id: string; rotulo: string; aplicar: (e: Editor) => void };

const COMANDOS: Comando[] = [
  { id: 'texto', rotulo: 'Texto', aplicar: (e) => e.chain().focus().setParagraph().run() },
  { id: 'titulo1', rotulo: 'Título 1', aplicar: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
  { id: 'titulo2', rotulo: 'Título 2', aplicar: (e) => e.chain().focus().setHeading({ level: 3 }).run() },
  { id: 'titulo3', rotulo: 'Título 3', aplicar: (e) => e.chain().focus().setHeading({ level: 4 }).run() },
  { id: 'lista', rotulo: 'Lista', aplicar: (e) => e.chain().focus().toggleBulletList().run() },
  { id: 'numerada', rotulo: 'Lista numerada', aplicar: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: 'tarefas', rotulo: 'Tarefas', aplicar: (e) => e.chain().focus().toggleTaskList().run() },
  { id: 'citacao', rotulo: 'Citação', aplicar: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: 'aviso', rotulo: 'Aviso', aplicar: (e) => e.chain().focus().insertContent({ type: 'aviso', attrs: { tipo: 'NOTE' }, content: [{ type: 'paragraph' }] }).run() },
  { id: 'recolhivel', rotulo: 'Recolhível', aplicar: (e) => e.chain().focus().insertContent({ type: 'detalhes', attrs: { resumo: 'Detalhes' }, content: [{ type: 'paragraph' }] }).run() },
  { id: 'codigo', rotulo: 'Código', aplicar: (e) => e.chain().focus().toggleCodeBlock().run() },
  { id: 'tabela', rotulo: 'Tabela', aplicar: (e) => e.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run() },
  { id: 'divisor', rotulo: 'Divisor', aplicar: (e) => e.chain().focus().setHorizontalRule().run() },
];

/** O endereço do link: número de artigo, caminho do site ou `https://`. */
export function enderecoDoLink(valor: string): string | null {
  const v = valor.trim();
  if (/^KB\d{7,12}$/i.test(v)) return v.toUpperCase();
  if (/^\/(?!\/)\S*$/.test(v) || /^https:\/\/\S+$/i.test(v) || /^mailto:\S+$/i.test(v)) return v;
  return null;
}

/** O "/" no começo de um parágrafo vazio de primeiro nível abre o menu de blocos. */
function filtroDaBarra(editor: Editor): { de: number; filtro: string } | null {
  const { $from, empty } = editor.state.selection;
  if (!empty || $from.depth !== 1 || $from.parent.type.name !== 'paragraph') return null;
  const texto = $from.parent.textContent;
  if (!texto.startsWith('/') || $from.parentOffset !== texto.length || texto.length > 20) return null;
  return { de: $from.start(), filtro: texto.slice(1).toLowerCase() };
}

/**
 * O modo de texto rico (spec 0035, entrega C). Lê o Markdown só ao montar e
 * devolve Markdown a cada edição por `aoMudar`; sem edição, nada muda.
 */
export function EditorRico({ markdown, aoMudar, rotuloId, numero }: {
  markdown: string; aoMudar: (md: string) => void; rotuloId: string;
  /** O artigo já salvo, que recebe imagens; nulo no artigo novo. */
  numero: string | null;
}) {
  // O documento só na montagem: a partir daí, o editor é a fonte e o texto segue ele.
  const [inicial] = useState<No>(() => markdownParaEditor(markdown).documento);
  const [menu, setMenu] = useState<{ de: number; filtro: string } | null>(null);
  const [ativo, setAtivo] = useState(0);
  const [avisoDaImagem, setAvisoDaImagem] = useState('');
  const [mudaNaLeitura, setMudaNaLeitura] = useState(false);
  const conferencia = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(conferencia.current), []);
  const arquivo = useRef<HTMLInputElement>(null);
  const receber = useRef<(dados: DataTransfer | null | undefined) => boolean>(() => false);
  useEffect(() => { receber.current = receberArquivos; });

  const editor = useEditor({
    extensions: EXTENSOES,
    content: inicial,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    injectCSS: false,
    editorProps: {
      // O editor guarda estas funções na criação: a vez atual vem pelo ref.
      handlePaste: (_v, evento) => receber.current(evento.clipboardData),
      handleDrop: (_v, evento) => receber.current((evento as DragEvent).dataTransfer),
      attributes: {
        class: 'conteudo-artigo editor-rico-area', role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': rotuloId,
      },
    },
    onUpdate: ({ editor: e }) => {
      const doc = e.getJSON() as No;
      aoMudar(editorParaMarkdown(doc));
      // A conferência relê o documento inteiro (cerca de 20 ms num artigo de 11 KB): só depois da pausa.
      clearTimeout(conferencia.current);
      conferencia.current = setTimeout(() => setMudaNaLeitura(mudariaNaLeitura(doc)), 400);
      setMenu(filtroDaBarra(e));
    },
    onSelectionUpdate: ({ editor: e }) => setMenu(filtroDaBarra(e)),
  });

  /**
   * Colar ou arrastar imagem: envia cada uma e insere onde está o cursor. Com
   * texto junto (o Office e alguns navegadores mandam o texto e a imagem), vale
   * o texto: a cola segue normal.
   */
  function receberArquivos(dados: DataTransfer | null | undefined): boolean {
    if (!dados || dados.types.includes('text/plain') || dados.types.includes('text/html')) return false;
    const imagens = [...dados.files].filter((f) => f.type.startsWith('image/'));
    if (imagens.length === 0) return false;
    void inserirImagens(imagens);
    return true;
  }

  async function inserirImagens(imagens: Blob[]) {
    if (numero === null) { setAvisoDaImagem('Salve o rascunho para enviar imagens.'); return; }
    for (const img of imagens) {
      const alt = pedirTextoAlternativo();
      if (alt === null) continue;
      setAvisoDaImagem('Enviando a imagem…');
      const r = await enviarImagem(numero, img, alt);
      if (!r.ok) { setAvisoDaImagem(r.erro); continue; }
      editor?.chain().focus().insertContent({ type: 'image', attrs: { src: caminhoDaImagem(r.id), alt } }).run();
      setAvisoDaImagem('Imagem inserida.');
    }
  }

  const opcoes = useMemo(() => (menu === null ? [] : COMANDOS.filter((c) => c.rotulo.toLowerCase().includes(menu.filtro))), [menu]);

  function aplicarDoMenu(c: Comando) {
    if (!editor || menu === null) return;
    editor.chain().focus().deleteRange({ from: menu.de, to: editor.state.selection.from }).run();
    c.aplicar(editor);
    setMenu(null);
  }

  function teclar(e: EventoDeTecla<HTMLDivElement>) {
    if (menu === null || opcoes.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((i) => (i + 1) % opcoes.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((i) => (i - 1 + opcoes.length) % opcoes.length); }
    else if (e.key === 'Enter') { e.preventDefault(); aplicarDoMenu(opcoes[Math.min(ativo, opcoes.length - 1)] as Comando); }
    else if (e.key === 'Escape') { e.preventDefault(); setMenu(null); }
  }

  if (!editor) return <p className="ajuda">Carregando o editor…</p>;

  const marca = (nome: 'bold' | 'italic' | 'code', rotulo: string, acao: () => void) => (
    <button type="button" className="botao botao--terciario" aria-pressed={editor.isActive(nome)} onClick={acao}><span>{rotulo}</span></button>
  );
  const ligar = () => {
    const atual = String(editor.getAttributes('link').href ?? '');
    const valor = window.prompt('Endereço do link (número KB..., /caminho ou https://). Vazio tira o link.', atual);
    if (valor === null) return;
    if (valor.trim() === '') { editor.chain().focus().unsetLink().run(); return; }
    const href = enderecoDoLink(valor);
    if (href === null) { window.alert('Use um número de artigo (KB...), um caminho do site ou um endereço https://.'); return; }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
  };
  const noAviso = editor.isActive('aviso');
  const noRecolhivel = editor.isActive('detalhes');

  return (
    <div className="editor-rico flex flex-col gap-2" onKeyDownCapture={teclar}>
      <div className="base-barra" role="toolbar" aria-label="Formatação do texto rico">
        {marca('bold', 'Negrito', () => editor.chain().focus().toggleBold().run())}
        {marca('italic', 'Itálico', () => editor.chain().focus().toggleItalic().run())}
        {marca('code', 'Código', () => editor.chain().focus().toggleCode().run())}
        <button type="button" className="botao botao--terciario" aria-pressed={editor.isActive('link')} onClick={ligar}><span>Link</span></button>
        <select className="controle" aria-label="Tipo de bloco" value="" onChange={(e) => { COMANDOS.find((c) => c.id === e.target.value)?.aplicar(editor); }}>
          <option value="">Inserir bloco…</option>
          {COMANDOS.map((c) => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
        </select>
        <button type="button" className="botao botao--terciario" onClick={() => arquivo.current?.click()}><span>Imagem</span></button>
        <input ref={arquivo} type="file" hidden aria-label="Imagem para o texto rico" accept="image/png,image/jpeg,image/gif,image/webp"
          onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void inserirImagens(f); }} />
        <button type="button" className="botao botao--terciario" onClick={() => { moverBloco(editor, -1); editor.commands.focus(); }}><span>Subir bloco</span></button>
        <button type="button" className="botao botao--terciario" onClick={() => { moverBloco(editor, 1); editor.commands.focus(); }}><span>Descer bloco</span></button>
        {noAviso ? (
          <select className="controle" aria-label="Tipo do aviso" value={String(editor.getAttributes('aviso').tipo ?? 'NOTE')}
            onChange={(e) => editor.chain().focus().updateAttributes('aviso', { tipo: e.target.value as TipoDeAviso }).run()}>
            {TIPOS_DE_AVISO.map((t) => <option key={t} value={t}>{ROTULOS_DOS_AVISOS[t]}</option>)}
          </select>
        ) : null}
        {noRecolhivel ? (
          <button type="button" className="botao botao--terciario" onClick={() => {
            const resumo = window.prompt('Título do recolhível (até 200 caracteres):', String(editor.getAttributes('detalhes').resumo ?? ''));
            if (resumo !== null && resumo.trim() !== '' && !/\n/.test(resumo)) {
              editor.chain().focus().updateAttributes('detalhes', { resumo: resumo.trim().slice(0, 200) }).run();
            }
          }}><span>Título do recolhível</span></button>
        ) : null}
      </div>
      <EditorContent editor={editor} className="controle editor-rico-moldura" />
      <span className="ajuda" role="status">{avisoDaImagem}</span>
      <span className="ajuda" role="status">
        {mudaNaLeitura ? 'Um trecho tem a forma de uma marca do Markdown (como *x*, crases ou [a](b)) e será lido como marca. Use os botões de formatação ou reescreva o trecho.' : ''}
      </span>
      {menu !== null && opcoes.length > 0 ? (
        <ul role="listbox" aria-label="Blocos" className="cartao flex flex-col p-1">
          {opcoes.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === Math.min(ativo, opcoes.length - 1)}
              className={`px-3 py-2 cursor-pointer ${i === Math.min(ativo, opcoes.length - 1) ? 'bg-superficie-rebaixada' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); aplicarDoMenu(c); }}>{c.rotulo}</li>
          ))}
        </ul>
      ) : null}
      <span className="ajuda">Digite / numa linha vazia para escolher o bloco. Alt+Shift+setas movem o bloco. Trechos em cinza só mudam no modo Markdown.</span>
    </div>
  );
}
