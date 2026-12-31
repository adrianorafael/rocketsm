/**
 * Markdown do artigo para o documento do editor rico (o JSON do ProseMirror)
 * e de volta (spec 0035, RF-BC20). Puro e sem Zod: o editor (Client
 * Component) importa.
 *
 * Os blocos saem do próprio leitor (`fatiarMarkdown`), então a gramática é
 * uma só. Cada bloco convertido é conferido pela ida e volta no leitor de
 * verdade: se `renderizarMarkdown(serializado)` não é igual a
 * `renderizarMarkdown(original)`, o bloco fica como Markdown intacto
 * (`markdownBruto`), que o editor mostra e devolve sem mudar uma letra.
 */
import {
  AVISO, CERCA, CITACAO, celulas, fatiarMarkdown, ITEM_COM_ORDEM, ITEM_SEM_ORDEM, renderizarMarkdown, RESUMO, semMargem,
  TAREFA, TITULO, urlSegura,
} from './markdown';

export type Marca = { type: 'bold' | 'italic' | 'code' } | { type: 'link'; attrs: { href: string } };
export type No = {
  type: string;
  attrs?: Record<string, string | number | boolean | null>;
  content?: No[];
  marks?: Marca[];
  text?: string;
};

export const TIPOS_DE_AVISO = ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'] as const;
export type TipoDeAviso = (typeof TIPOS_DE_AVISO)[number];

const NUMERO_DO_ARTIGO = /^KB\d{7,12}$/i;
// Marcas internas da conversão: área de uso privado, como a do leitor.
const TOKEN = '\uE000';
const [ABRE_NEGRITO, FECHA_NEGRITO, ABRE_ITALICO, FECHA_ITALICO] = ['\uE001', '\uE002', '\uE003', '\uE004'];

type Pedaco = { tipo: 'codigo'; texto: string } | { tipo: 'imagem'; alt: string; src: string } | { tipo: 'link'; rotulo: string; href: string };

/** O mesmo percurso de `trocarEnderecos` do leitor, sem a otimização (o texto é uma linha). */
function trocar(texto: string, abre: '![' | '[', minimo: 0 | 1, f: (rotulo: string, endereco: string) => string): string {
  let saida = '';
  let copiado = 0;
  let inicio = texto.indexOf(abre);
  while (inicio !== -1) {
    const comeco = inicio + abre.length;
    const fecha = texto.indexOf(']', comeco);
    if (fecha === -1) break;
    let proximo = inicio + 1;
    if (fecha - comeco >= minimo && texto[fecha + 1] === '(') {
      const endereco = fecha + 2;
      const fim = /[)\s]/g;
      fim.lastIndex = endereco;
      const achado = fim.exec(texto)?.index ?? texto.length;
      if (achado > endereco && texto[achado] === ')') {
        saida += texto.slice(copiado, inicio) + f(texto.slice(comeco, fecha), texto.slice(endereco, achado));
        copiado = achado + 1;
        proximo = copiado;
      }
    }
    inicio = texto.indexOf(abre, proximo);
  }
  return saida + texto.slice(copiado);
}

/** Uma linha de texto em nós com marcas, pela ordem do leitor: código, imagem, link, ênfase. */
export function emLinhaParaNos(texto: string): No[] {
  const pedacos: Pedaco[] = [];
  const guardar = (p: Pedaco) => `${TOKEN}${pedacos.push(p) - 1}${TOKEN}`;
  let t = texto.replaceAll(TOKEN, '').replace(/`([^`]+)`/g, (_, c: string) => guardar({ tipo: 'codigo', texto: c }));
  t = trocar(t, '![', 0, (alt, url) => (urlSegura(url, true) === null ? alt : guardar({ tipo: 'imagem', alt, src: url })));
  t = trocar(t, '[', 1, (rotulo, url) => {
    if (NUMERO_DO_ARTIGO.test(url) || urlSegura(url, false) !== null) return guardar({ tipo: 'link', rotulo, href: url });
    return rotulo;
  });
  return expandir(enfatizar(t), pedacos, []);
}

function enfatizar(t: string): string {
  return t.replace(/\*\*([^*]+)\*\*/g, `${ABRE_NEGRITO}$1${FECHA_NEGRITO}`)
    .replace(/\*([^*\s][^*]*)\*/g, `${ABRE_ITALICO}$1${FECHA_ITALICO}`);
}

function expandir(t: string, pedacos: Pedaco[], fora: Marca[]): No[] {
  const nos: No[] = [];
  let negrito = 0;
  let italico = 0;
  const marcas = (extra: Marca[] = []): Marca[] => [
    ...fora, ...(negrito > 0 ? [{ type: 'bold' } as const] : []), ...(italico > 0 ? [{ type: 'italic' } as const] : []), ...extra,
  ];
  const texto = (s: string, extra: Marca[] = []) => {
    if (s === '') return;
    const m = marcas(extra);
    nos.push(m.length > 0 ? { type: 'text', text: s, marks: m } : { type: 'text', text: s });
  };
  const partes = t.split(new RegExp(`(${TOKEN}\\d+${TOKEN}|[${ABRE_NEGRITO}${FECHA_NEGRITO}${ABRE_ITALICO}${FECHA_ITALICO}])`));
  for (const parte of partes) {
    if (parte === ABRE_NEGRITO) negrito += 1;
    else if (parte === FECHA_NEGRITO) negrito -= 1;
    else if (parte === ABRE_ITALICO) italico += 1;
    else if (parte === FECHA_ITALICO) italico -= 1;
    else if (parte.startsWith(TOKEN) && parte.length > 2) {
      const p = pedacos[Number(parte.slice(1, -1))] as Pedaco;
      if (p.tipo === 'codigo') texto(p.texto, [{ type: 'code' }]);
      else if (p.tipo === 'imagem') {
        const m = marcas();
        nos.push({ type: 'image', attrs: { src: p.src, alt: p.alt }, ...(m.length > 0 ? { marks: m } : {}) });
      } else {
        const link: Marca = { type: 'link', attrs: { href: p.href } };
        nos.push(...expandir(enfatizar(p.rotulo), pedacos, [...marcas(), link]));
      }
    } else texto(parte);
  }
  return nos;
}

const linhaComQuebras = (linhas: string[]): No[] =>
  linhas.flatMap((l, i) => (i === 0 ? emLinhaParaNos(l) : [{ type: 'hardBreak' }, ...emLinhaParaNos(l)]));

const paragrafo = (conteudo: No[]): No => (conteudo.length > 0 ? { type: 'paragraph', content: conteudo } : { type: 'paragraph' });

function construir(tipo: string, l: string[], dentro: boolean): No | null {
  const primeira = l[0] as string;
  switch (tipo) {
    case 'codigo': {
      const fechado = l.length > 1 && CERCA.test(l[l.length - 1] as string);
      const codigo = l.slice(1, fechado ? -1 : undefined).join('\n');
      const linguagem = primeira.slice(3).trim();
      return { type: 'codeBlock', attrs: { language: linguagem === '' ? null : linguagem }, ...(codigo === '' ? {} : { content: [{ type: 'text', text: codigo }] }) };
    }
    case 'titulo': {
      const m = TITULO.exec(primeira) as RegExpExecArray;
      const bruto = (m[2] as string).replace(/^ +(?=.)/, '');
      return { type: 'heading', attrs: { level: (m[1] as string).length + 1 }, content: emLinhaParaNos(bruto) };
    }
    case 'divisor':
      return { type: 'horizontalRule' };
    case 'detalhes': {
      const resumo = (RESUMO.exec(l[1] as string) as RegExpExecArray)[1] as string;
      const fechado = l.length > 2 && /^<\/details> *$/.test(l[l.length - 1] as string);
      const dentroDele = blocosDoEditor(l.slice(2, fechado ? -1 : undefined), true);
      return { type: 'detalhes', attrs: { resumo }, content: dentroDele.length > 0 ? dentroDele : [paragrafo([])] };
    }
    case 'tabela': {
      const titulos = celulas(primeira);
      const linha = (tipoDaCelula: string, c: string[]) => ({
        type: 'tableRow', content: titulos.map((_, i) => ({ type: tipoDaCelula, content: [paragrafo(emLinhaParaNos(c[i] ?? ''))] })),
      });
      return { type: 'table', content: [linha('tableHeader', titulos), ...l.slice(2).map((r) => linha('tableCell', celulas(r)))] };
    }
    case 'lista': {
      const itens = l.map((x) => semMargem((ITEM_SEM_ORDEM.exec(x) as RegExpExecArray)[1] as string));
      const tarefas = itens.map((x) => TAREFA.exec(x));
      if (tarefas.every((x) => x !== null)) {
        return { type: 'taskList', content: tarefas.map((x) => ({
          type: 'taskItem', attrs: { checked: (x as RegExpExecArray)[1] !== ' ' }, content: [paragrafo(emLinhaParaNos((x as RegExpExecArray)[2] as string))],
        })) };
      }
      return { type: 'bulletList', content: itens.map((x) => ({ type: 'listItem', content: [paragrafo(emLinhaParaNos(x))] })) };
    }
    case 'lista_numerada':
      return { type: 'orderedList', content: l.map((x) => ({
        type: 'listItem', content: [paragrafo(emLinhaParaNos(semMargem((ITEM_COM_ORDEM.exec(x) as RegExpExecArray)[1] as string)))],
      })) };
    case 'citacao': {
      const conteudo = l.map((x) => (CITACAO.exec(x) as RegExpExecArray)[1] as string);
      const aviso = AVISO.exec(conteudo[0] as string);
      if (aviso === null) return { type: 'blockquote', content: [paragrafo(linhaComQuebras(conteudo))] };
      const resto = conteudo.slice(1);
      return { type: 'aviso', attrs: { tipo: (aviso[1] as string).toUpperCase() }, content: [paragrafo(resto.length > 0 ? linhaComQuebras(resto) : [])] };
    }
    case 'paragrafo':
      return paragrafo(linhaComQuebras(l));
    /* v8 ignore next 2 -- 'vazio' não chega aqui: `blocosDoEditor` pula antes */
    default:
      return dentro ? null : null;
  }
}

function blocosDoEditor(linhas: string[], dentro: boolean): No[] {
  const nos: No[] = [];
  for (const f of fatiarMarkdown(linhas, dentro)) {
    if (f.tipo === 'vazio') continue;
    const trecho = linhas.slice(f.de, f.ate);
    const md = trecho.join('\n');
    const no = construir(f.tipo, trecho, dentro) as No;
    // A conferência do bloco: o que não volta igual pelo leitor fica intacto.
    nos.push(renderizarMarkdown(blocoParaMarkdown(no)) === renderizarMarkdown(md) ? no : { type: 'markdownBruto', attrs: { texto: md } });
  }
  return nos;
}

/**
 * O documento do editor para o Markdown. `fiel` é falso quando o documento
 * inteiro não volta igual pelo leitor (a tela abre só no modo Markdown).
 */
export function markdownParaEditor(markdown: string): { documento: No; fiel: boolean } {
  const linhas = markdown.replace(/\r\n?/g, '\n').split('\n');
  const conteudo = blocosDoEditor(linhas, false);
  const documento: No = { type: 'doc', content: conteudo.length > 0 ? conteudo : [paragrafo([])] };
  return { documento, fiel: renderizarMarkdown(editorParaMarkdown(documento)) === renderizarMarkdown(markdown) };
}

type Envolve = { chave: string; abre: string; fecha: string };

function envolventes(no: No): Envolve[] {
  if (no.type === 'hardBreak') return [];
  return (no.marks ?? []).flatMap((m): Envolve[] => {
    if (m.type === 'link') return [{ chave: `link:${m.attrs.href}`, abre: '[', fecha: `](${m.attrs.href})` }];
    if (m.type === 'bold') return [{ chave: 'bold', abre: '**', fecha: '**' }];
    if (m.type === 'italic') return [{ chave: 'italic', abre: '*', fecha: '*' }];
    return [];
  });
}

/**
 * Os nós de uma linha em Markdown. As marcas ficam numa pilha: a que não
 * continua no nó seguinte fecha (com as de cima, que reabrem), e as novas
 * abrem da que dura mais para a que dura menos. O código fica por dentro.
 */
export function nosParaLinha(nos: No[]): string {
  const marcas = nos.map((n) => envolventes(n));
  const pilha: Envolve[] = [];
  let saida = '';
  nos.forEach((no, i) => {
    const agora = marcas[i] as Envolve[];
    const tem = (chave: string) => agora.some((m) => m.chave === chave);
    const primeiraQueSai = pilha.findIndex((m) => !tem(m.chave));
    if (primeiraQueSai !== -1) while (pilha.length > primeiraQueSai) saida += (pilha.pop() as Envolve).fecha;
    const duracao = (chave: string) => {
      let n = i;
      while (n < nos.length && (marcas[n] as Envolve[]).some((m) => m.chave === chave)) n += 1;
      return n - i;
    };
    for (const m of agora.filter((x) => !pilha.some((p) => p.chave === x.chave)).sort((a, b) => duracao(b.chave) - duracao(a.chave))) {
      saida += m.abre;
      pilha.push(m);
    }
    saida += folha(no);
  });
  while (pilha.length > 0) saida += (pilha.pop() as Envolve).fecha;
  return saida;
}

function folha(no: No): string {
  if (no.type === 'hardBreak') return '\n';
  // O alt sem colchete nem quebra: o leitor não tem escape, e `]` fecharia a imagem antes.
  if (no.type === 'image') return `![${String(no.attrs?.alt ?? '').replace(/[[\]\n\r]/g, ' ')}](${String(no.attrs?.src ?? '')})`;
  const texto = no.text ?? '';
  return no.marks?.some((m) => m.type === 'code') ? `\`${texto}\`` : texto;
}

const textoDe = (no: No | undefined): string => nosParaLinha(no?.content ?? []);
const conteudoDosParagrafos = (no: No): string => (no.content ?? []).map(textoDe).join('\n');
const prefixar = (prefixo: string, texto: string) => texto.split('\n').map((l) => `${prefixo}${l}`).join('\n');

/** Um bloco do editor em Markdown. */
export function blocoParaMarkdown(no: No): string {
  switch (no.type) {
    case 'paragraph':
      return textoDe(no);
    case 'heading':
      return `${'#'.repeat(Math.max(1, Math.min(4, Number(no.attrs?.level ?? 2) - 1)))} ${textoDe(no)}`;
    case 'horizontalRule':
      return '---';
    case 'codeBlock':
      return `\`\`\`${no.attrs?.language ?? ''}\n${(no.content ?? []).map((t) => t.text ?? '').join('')}\n\`\`\``;
    case 'blockquote':
      return prefixar('> ', conteudoDosParagrafos(no));
    case 'aviso': {
      const corpo = conteudoDosParagrafos(no);
      return `> [!${String(no.attrs?.tipo ?? 'NOTE')}]${corpo === '' ? '' : `\n${prefixar('> ', corpo)}`}`;
    }
    case 'bulletList':
      return (no.content ?? []).map((i) => `- ${conteudoDosParagrafos(i).replace(/\n/g, ' ')}`).join('\n');
    case 'taskList':
      return (no.content ?? []).map((i) => `- [${i.attrs?.checked === true ? 'x' : ' '}] ${conteudoDosParagrafos(i).replace(/\n/g, ' ')}`).join('\n');
    case 'orderedList':
      return (no.content ?? []).map((i, n) => `${n + 1}. ${conteudoDosParagrafos(i).replace(/\n/g, ' ')}`).join('\n');
    case 'table': {
      const linhas = (no.content ?? []).map((r) => `| ${(r.content ?? []).map((c) => conteudoDosParagrafos(c).replace(/\n/g, ' ')).join(' | ')} |`);
      const colunas = (no.content?.[0]?.content ?? []).length;
      return [linhas[0] ?? '| |', `|${' --- |'.repeat(Math.max(1, colunas))}`, ...linhas.slice(1)].join('\n');
    }
    case 'detalhes':
      return `<details>\n<summary>${String(no.attrs?.resumo ?? 'Detalhes')}</summary>\n${(no.content ?? []).map(blocoParaMarkdown).join('\n\n')}\n</details>`;
    case 'markdownBruto':
      return String(no.attrs?.texto ?? '');
    default:
      return textoDe(no);
  }
}

/** O documento do editor em Markdown: blocos separados por uma linha em branco. */
export function editorParaMarkdown(documento: No): string {
  return (documento.content ?? []).map(blocoParaMarkdown).filter((b, i, todos) => b !== '' || todos.length === 1).join('\n\n');
}

const INLINE = new Set(['text', 'hardBreak', 'image']);

/** O texto que a pessoa vê, com um separador entre blocos (e células), sem os blocos vazios. */
function textoVisivel(no: No): string {
  if (no.type === 'text') return no.text ?? '';
  if (no.type === 'hardBreak') return '\n';
  if (no.type === 'image') return `[${String(no.attrs?.alt ?? '')}]`;
  if (no.type === 'markdownBruto') return String(no.attrs?.texto ?? '');
  const filhos = no.content ?? [];
  const emLinha = filhos.length > 0 && filhos.every((f) => INLINE.has(f.type));
  const partes = filhos.map(textoVisivel);
  return emLinha ? partes.join('') : partes.filter((p) => p.trim() !== '').join('\u0001');
}

/**
 * Verdadeiro quando o Markdown gravado seria lido com outro texto: um trecho
 * digitado no texto rico com a forma de uma marca (`*x*`, crases, `[a](b)`,
 * `|` numa célula). O leitor não tem escape, então a tela avisa em vez de
 * mudar o texto (spec 0035, seção 8, item 10).
 */
export function mudariaNaLeitura(documento: No): boolean {
  const relido = markdownParaEditor(editorParaMarkdown(documento)).documento;
  return textoVisivel(relido) !== textoVisivel(documento);
}
