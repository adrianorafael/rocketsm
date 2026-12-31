/**
 * Corpo do artigo em Markdown para HTML seguro (spec 0010, RF-K19; R6,
 * entrada-e-saida-seguras.md). Todo texto é escapado; nenhum HTML do
 * autor passa, nem mesmo por allowlist: o renderizador só emite as tags
 * que ele mesmo escreve. Vale para o que foi gravado por qualquer caminho
 * (a RPC chamada direto pela Data API não passa pelo domínio), por isso a
 * conversão é feita na leitura, no servidor, a cada exibição.
 *
 * Subconjunto aceito (o editor da TELA-127 escreve este formato):
 *   títulos `#` a `####` (viram h2 a h5: o h1 é o título do artigo),
 *   parágrafos (quebra simples vira <br>), listas `-`, `*` e `1.`,
 *   citação `>`, bloco de código com três crases, linha `---`, tabela com
 *   barra vertical e linha de separação (até 20 colunas e 5 mil células no
 *   documento; acima disso sai como texto), e no texto: `código`, **negrito**,
 *   *itálico*, [link](url) e ![imagem](url).
 * Link: http, https, mailto ou caminho interno. Imagem: https ou caminho
 * interno. Fora disso, sai só o texto. Interno é o que, resolvido contra uma
 * origem fixa (`new URL(url, base)`), tem a origem dela; URL com barra
 * invertida (crua ou `%5C`) ou caractere de controle nunca vale (spec 0025,
 * G0025-05: `/\\host` vira `//host` no navegador). O caminho que o `URL`
 * devolve normalizado também precisa continuar na origem: `/.//host` vira
 * `//host`, que no HTML aponta para outro site, e é recusado (R0220-01).
 *
 * Spec 0035 (RF-BC10): aviso `> [!NOTE]` (e TIP, IMPORTANT, WARNING,
 * CAUTION) na primeira linha da citação, item de lista `- [ ] ` e `- [x] `,
 * e o recolhível na forma exata, uma linha `<details>`, uma
 * `<summary>texto</summary>`, o conteúdo e uma `</details>` (sem a última,
 * fecha no fim; dentro dele, outro `<details>` sai como texto). Nenhum HTML
 * do autor passa: o leitor reconhece a forma e escreve as próprias tags.
 *
 * O HTML sai com o tipo marcado `HtmlSeguro`, que só este módulo cria
 * (spec 0025, RF-O13; o CT-O07 recusa outra criação pela fonte).
 * Domínio puro: a origem das imagens aceitas pela CSP entra como opção.
 */

declare const marcaDoHtml: unique symbol;

/** HTML montado por `renderizarMarkdown`, e só por ele. */
export type HtmlSeguro = string & { readonly [marcaDoHtml]: true };

/**
 * Opções do renderizador (spec 0025, RF-O14). `imagensExternas: 'link'`
 * troca a imagem `https` de outra origem por um link de texto "Imagem:
 * <alt>", para a página não gerar violação de CSP; `origemDeImagens` é a
 * origem aceita pelo `img-src` além do próprio site (o Supabase).
 */
export type OpcoesDoMarkdown = {
  imagensExternas?: 'img' | 'link';
  origemDeImagens?: string | null;
  /**
   * Spec 0035, RF-BC11: o endereço de cada artigo citado como `[rótulo](KB...)`
   * que a pessoa lê, pelo número em maiúsculas. Com o mapa, o número fora
   * dele sai marcado como indisponível (inexistente e ilegível iguais); sem
   * o mapa, como antes (só o rótulo).
   */
  artigos?: ReadonlyMap<string, string>;
  /** Spec 0035, RF-BC13: `id` nos títulos, para o índice. */
  ancoras?: boolean;
};

/** Uma entrada do índice dos títulos (RF-BC13). */
export type TituloDoIndice = { nivel: 2 | 3 | 4; texto: string; id: string };

const ENTIDADES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa para texto e para atributo entre aspas duplas. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ENTIDADES[c] as string);
}

function desescapar(texto: string): string {
  return texto.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e] as string);
}

// A base fixa que decide o que é interno: nenhum endereço real.
const BASE_INTERNA = 'https://interno.feedsm.invalid';
const INSEGURA = /[\\\u0000-\u001f\u007f]|%5c/i;

/**
 * Caminho interno já normalizado, ou nulo se começa por `//`: escrito num
 * atributo, seria um endereço relativo ao protocolo, de outro site. A
 * conferência é na SAÍDA do `URL` (a barra invertida já foi recusada).
 */
function caminhoInterno(u: URL): string | null {
  const caminho = `${u.pathname}${u.search}${u.hash}`;
  return caminho.startsWith('//') ? null : caminho;
}

/**
 * URL aceita no atributo, ou nulo. Interna: a que, resolvida contra a base
 * fixa, tem a origem dela (sai como caminho normalizado). Externa: http,
 * https ou mailto no link; só https na imagem.
 */
export function urlSegura(url: string, imagem: boolean): string | null {
  if (url === '' || INSEGURA.test(url)) return null;
  let u: URL;
  try {
    u = new URL(url, BASE_INTERNA);
  } catch {
    return null;
  }
  if (u.origin === BASE_INTERNA && url.startsWith('/')) return caminhoInterno(u);
  let absoluta: URL;
  try {
    absoluta = new URL(url);
  } catch {
    return null;
  }
  const aceitos = imagem ? ['https:'] : ['http:', 'https:', 'mailto:'];
  return aceitos.includes(absoluta.protocol) ? absoluta.href : null;
}

// Marcador dos pedaços já convertidos (código, link, imagem): caractere de
// uso privado, que a entrada perde antes da conversão. Assim o negrito e o
// itálico nunca entram num atributo nem num código.
const MARCA = '\uE000';

function enfatizar(t: string): string {
  return t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>');
}

function imagem(alt: string, segura: string, opcoes: OpcoesDoMarkdown, guardar: (html: string) => string): string {
  const interna = segura.startsWith('/');
  const daOrigemAceita = !interna && opcoes.origemDeImagens != null && new URL(segura).origin === opcoes.origemDeImagens;
  if (opcoes.imagensExternas === 'link' && !interna && !daOrigemAceita) {
    return guardar(`<a href="${escaparHtml(segura)}" rel="noopener noreferrer nofollow">${alt === '' ? 'Imagem' : `Imagem: ${alt}`}</a>`);
  }
  return guardar(`<img src="${escaparHtml(segura)}" alt="${alt}" loading="lazy">`);
}

const FIM_DO_ENDERECO = /[)\s]/g;

/**
 * Troca cada `abre` + rótulo + `](` + endereço + `)` pelo que `trocar`
 * devolve, numa passada só da esquerda para a direita (PEND-565). O rótulo
 * vai até o primeiro `]` e o endereço até o primeiro `)` ou espaço, que
 * precisa ser `)`. Os dois ponteiros (próximo `]`, próximo fim de endereço)
 * só avançam, então o custo é linear: com expressões regulares, cada `[` sem
 * par relia a linha inteira (100 mil `[` levavam 5 s).
 *
 * @param minimoDoRotulo 0 na imagem (o `alt` pode ser vazio), 1 no link.
 */
function trocarEnderecos(
  texto: string,
  abre: '![' | '[',
  minimoDoRotulo: 0 | 1,
  trocar: (rotulo: string, endereco: string) => string,
): string {
  const partes: string[] = [];
  let copiado = 0;
  let fecha = -1;
  let fim = -1;
  let inicio = texto.indexOf(abre);
  while (inicio !== -1) {
    const comeco = inicio + abre.length;
    if (fecha < comeco) fecha = texto.indexOf(']', comeco);
    if (fecha === -1) break;
    const endereco = fecha + 2;
    let proximo = inicio + 1;
    if (fecha - comeco >= minimoDoRotulo && texto[fecha + 1] === '(') {
      if (fim < endereco) {
        FIM_DO_ENDERECO.lastIndex = endereco;
        fim = FIM_DO_ENDERECO.exec(texto)?.index ?? texto.length;
      }
      if (fim > endereco && texto[fim] === ')') {
        partes.push(texto.slice(copiado, inicio), trocar(texto.slice(comeco, fecha), texto.slice(endereco, fim)));
        copiado = fim + 1;
        proximo = copiado;
      }
    }
    inicio = texto.indexOf(abre, proximo);
  }
  partes.push(texto.slice(copiado));
  return partes.join('');
}

const NUMERO_DO_ARTIGO = /^KB\d{7,12}$/i;
const LINK_PARA_ARTIGO = /\]\((KB\d{7,12})\)/gi;
/** Teto dos artigos citados que uma leitura resolve de uma vez (RF-BC11). */
export const MAXIMO_DE_ARTIGOS_CITADOS = 100;

/**
 * Os números citados como destino de link (`[rótulo](KB...)`), em
 * maiúsculas, sem repetição, na ordem do texto, até
 * `MAXIMO_DE_ARTIGOS_CITADOS`. Os demais saem marcados como indisponíveis.
 */
export function artigosCitados(...textos: (string | null | undefined)[]): string[] {
  const achados = new Set<string>();
  for (const texto of textos) {
    for (const m of (texto ?? '').matchAll(LINK_PARA_ARTIGO)) {
      if (achados.size >= MAXIMO_DE_ARTIGOS_CITADOS) return [...achados];
      achados.add((m[1] as string).toUpperCase());
    }
  }
  return [...achados];
}

/** Converte o texto de uma linha (já sem a marca de bloco). */
function emLinha(texto: string, opcoes: OpcoesDoMarkdown = {}): string {
  const pedacos: string[] = [];
  const guardar = (html: string) => `${MARCA}${pedacos.push(html) - 1}${MARCA}`;
  let t = texto.replaceAll(MARCA, '').replace(/`([^`]+)`/g, (_, c: string) => guardar(`<code>${escaparHtml(c)}</code>`));
  t = escaparHtml(t);
  t = trocarEnderecos(t, '![', 0, (alt, url) => {
    const segura = urlSegura(desescapar(url), true);
    return segura === null ? alt : imagem(alt, segura, opcoes, guardar);
  });
  t = trocarEnderecos(t, '[', 1, (rotulo, url) => {
    if (opcoes.artigos && NUMERO_DO_ARTIGO.test(url)) {
      const href = opcoes.artigos.get(url.toUpperCase());
      return guardar(href === undefined
        ? `<span class="link-indisponivel">${enfatizar(rotulo)}<span class="visualmente-oculto"> (artigo indisponível)</span></span>`
        : `<a href="${escaparHtml(href)}">${enfatizar(rotulo)}</a>`);
    }
    const segura = urlSegura(desescapar(url), false);
    if (segura === null) return rotulo;
    const externo = !segura.startsWith('/');
    return guardar(`<a href="${escaparHtml(segura)}"${externo ? ' rel="noopener noreferrer nofollow"' : ''}>${enfatizar(rotulo)}</a>`);
  });
  return enfatizar(t).replace(new RegExp(`${MARCA}(\\d+)${MARCA}`, 'g'), (_, i: string) => pedacos[Number(i)] as string);
}

// Um espaço só na expressão: os demais saem depois, com `semMargem`. Com
// ` +(.*)$`, uma linha de muitos espaços seguida de U+2028 (que o `.` não
// casa) voltava espaço por espaço, em tempo quadrático (PEND-565).
export const TITULO = /^(#{1,4}) (.+)$/;
export const ITEM_SEM_ORDEM = /^[-*] (.*)$/;
export const ITEM_COM_ORDEM = /^\d{1,9}[.)] (.*)$/;
export const CITACAO = /^> ?(.*)$/;
export const CERCA = /^```/;
const LINHA_HORIZONTAL = /^(?:-{3,}|\*{3,})$/;
const SEPARADOR_DE_TABELA = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

/** Tira os espaços do começo do conteúdo de um item. */
export function semMargem(texto: string): string {
  return texto.replace(/^ +/, '');
}

/** As células de uma linha de tabela, sem as barras das pontas e sem os espaços de borda. */
export function celulas(linha: string): string[] {
  return linha.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
}

// Teto das tabelas (PEND-450 e PEND-508, R0260-01). Sem ele, a saída cresce
// com colunas vezes linhas, além do tamanho da entrada: cada linha curta é
// completada até as colunas do cabeçalho. O de células vale para o documento
// inteiro e conta o cabeçalho.
export const MAXIMO_DE_COLUNAS = 20;
export const MAXIMO_DE_CELULAS = 5_000;

/**
 * Tabela em HTML. A que passa de `MAXIMO_DE_COLUNAS`, ou que não cabe no que
 * resta de `MAXIMO_DE_CELULAS`, sai como bloco de texto escapado, com as
 * linhas como foram escritas: nada some e a saída segue o tamanho da entrada.
 */
function tabela(cabecalho: string, separador: string, linhas: string[], opcoes: OpcoesDoMarkdown, sobra: { celulas: number }): string {
  const titulos = celulas(cabecalho);
  const total = titulos.length * (linhas.length + 1);
  if (titulos.length > MAXIMO_DE_COLUNAS || total > sobra.celulas) {
    return `<pre><code>${escaparHtml([cabecalho, separador, ...linhas].join('\n'))}</code></pre>`;
  }
  sobra.celulas -= total;
  const corpo = linhas.map((l) => {
    const c = celulas(l);
    return `<tr>${titulos.map((_, i) => `<td>${emLinha(c[i] ?? '', opcoes)}</td>`).join('')}</tr>`;
  });
  return `<table><thead><tr>${titulos.map((t) => `<th>${emLinha(t, opcoes)}</th>`).join('')}</tr></thead>`
    + `<tbody>${corpo.join('')}</tbody></table>`;
}

export const AVISO = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\] *$/i;
const ROTULOS_DOS_AVISOS: Record<string, [string, string]> = {
  NOTE: ['nota', 'Nota'], TIP: ['dica', 'Dica'], IMPORTANT: ['importante', 'Importante'],
  WARNING: ['atencao', 'Atenção'], CAUTION: ['cuidado', 'Cuidado'],
};
export const TAREFA = /^\[([ xX])\] (.*)$/;
const ABRE_DETALHES = /^<details> *$/;
const FECHA_DETALHES = /^<\/details> *$/;
export const RESUMO = /^<summary>(.{1,200})<\/summary> *$/;

/** Texto do título sem as marcas de ênfase, código e link, para o índice. */
/** Até onde o título entra no índice e na âncora (PEND-565: o regex do link reescaneia cada `[`). */
const TITULO_DO_INDICE = 200;
/** Teto do índice: títulos além dele saem sem âncora. */
export const MAXIMO_NO_INDICE = 200;

function textoDoTitulo(t: string): string {
  return t.slice(0, TITULO_DO_INDICE).replace(/!?\[([^\]]*)\]\([^)\s]*\)/g, '$1').replace(/[*`]/g, '').replace(/ +/g, ' ').trim();
}

/** Âncora do título: `secao-` e o texto sem acento, minúsculo e com hífens. */
function ancoraDe(texto: string, a: Ancoras): string {
  const base = `secao-${texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'titulo'}`;
  // Um contador por base, que só cresce: a soma dos passos do laço é linear.
  let n = a.contagem.get(base) ?? 1;
  let id = n === 1 ? base : `${base}-${n}`;
  while (a.usadas.has(id)) { n += 1; id = `${base}-${n}`; }
  a.contagem.set(base, n + 1);
  a.usadas.add(id);
  return id;
}

type Ancoras = { usadas: Set<string>; contagem: Map<string, number> };
/** Um bloco de primeiro nível e as linhas dele (`de` até antes de `ate`), para o editor (spec 0035, RF-BC20). */
export type TipoDeBloco = 'vazio' | 'codigo' | 'titulo' | 'divisor' | 'detalhes' | 'tabela' | 'lista' | 'lista_numerada' | 'citacao' | 'paragrafo';
export type FatiaDoMarkdown = { tipo: TipoDeBloco; de: number; ate: number };

type Estado = { sobra: { celulas: number }; indice: TituloDoIndice[]; ancoras: Ancoras; fatias?: FatiaDoMarkdown[] };

function blocos(linhas: string[], opcoes: OpcoesDoMarkdown, estado: Estado, dentroDeDetalhes: boolean): string {
  const linha = (t: string) => emLinha(t, opcoes);
  const saida: string[] = [];
  let i = 0;
  const atual = () => linhas[i] ?? '';
  const restam = () => i < linhas.length;
  const bloco = (teste: RegExp) => {
    const itens: string[] = [];
    for (let m = teste.exec(atual()); restam() && m !== null; m = teste.exec(atual())) {
      itens.push(m[1] as string);
      i += 1;
    }
    return itens;
  };
  const detalhes = (l: string) => !dentroDeDetalhes && ABRE_DETALHES.test(l) && RESUMO.test(linhas[i + 1] ?? '');
  const iniciaOutroBloco = (l: string) =>
    CERCA.test(l) || TITULO.test(l) || ITEM_SEM_ORDEM.test(l) || ITEM_COM_ORDEM.test(l) || CITACAO.test(l) || detalhes(l);
  const itemSemOrdem = (t: string) => {
    const tarefa = TAREFA.exec(semMargem(t));
    if (tarefa === null) return `<li>${linha(semMargem(t))}</li>`;
    const feita = tarefa[1] !== ' ';
    return `<li class="tarefa"><span class="tarefa-marca" aria-hidden="true">${feita ? '\u2611' : '\u2610'}</span>`
      + `<span class="visualmente-oculto">${feita ? 'Feito: ' : 'A fazer: '}</span>${linha(tarefa[2] as string)}</li>`;
  };
  // Cada ramo diz o tipo; o laço anota as linhas que ele consumiu.
  let tipo: TipoDeBloco = 'vazio';
  while (restam()) {
    const texto = atual();
    const titulo = TITULO.exec(texto);
    const de = i;
    if (texto.trim() === '') {
      tipo = 'vazio';
      i += 1;
    } else if (CERCA.test(texto)) {
      tipo = 'codigo';
      const codigo: string[] = [];
      i += 1;
      while (restam() && !CERCA.test(atual())) codigo.push(linhas[i++] as string);
      i += 1;
      saida.push(`<pre><code>${escaparHtml(codigo.join('\n'))}</code></pre>`);
    } else if (titulo !== null) {
      tipo = 'titulo';
      const nivel = (titulo[1] as string).length + 1;
      // O título de só espaços guarda um (`(?=.)`), como antes.
      const bruto = (titulo[2] as string).replace(/^ +(?=.)/, '');
      if (opcoes.ancoras && estado.ancoras.usadas.size < MAXIMO_NO_INDICE) {
        const plano = textoDoTitulo(bruto);
        const id = ancoraDe(plano, estado.ancoras);
        if (nivel <= 4 && plano !== '') estado.indice.push({ nivel: nivel as 2 | 3 | 4, texto: plano, id });
        saida.push(`<h${nivel} id="${id}">${linha(bruto)}</h${nivel}>`);
      } else {
        saida.push(`<h${nivel}>${linha(bruto)}</h${nivel}>`);
      }
      i += 1;
    } else if (LINHA_HORIZONTAL.test(texto.trim())) {
      tipo = 'divisor';
      saida.push('<hr>');
      i += 1;
    } else if (detalhes(texto)) {
      tipo = 'detalhes';
      const resumo = RESUMO.exec(linhas[i + 1] as string)?.[1] as string;
      i += 2;
      const dentro: string[] = [];
      while (restam() && !FECHA_DETALHES.test(atual())) dentro.push(linhas[i++] as string);
      i += 1;
      saida.push(`<details><summary>${linha(resumo)}</summary>${blocos(dentro, opcoes, { ...estado, fatias: undefined }, true)}</details>`);
    } else if (texto.includes('|') && SEPARADOR_DE_TABELA.test((linhas[i + 1] ?? '').trim())) {
      tipo = 'tabela';
      const separador = linhas[i + 1] as string;
      i += 2;
      const corpo: string[] = [];
      while (restam() && atual().includes('|')) corpo.push(linhas[i++] as string);
      saida.push(tabela(texto, separador, corpo, opcoes, estado.sobra));
    } else if (ITEM_SEM_ORDEM.test(texto)) {
      tipo = 'lista';
      saida.push(`<ul>${bloco(ITEM_SEM_ORDEM).map(itemSemOrdem).join('')}</ul>`);
    } else if (ITEM_COM_ORDEM.test(texto)) {
      tipo = 'lista_numerada';
      saida.push(`<ol>${bloco(ITEM_COM_ORDEM).map((t) => `<li>${linha(semMargem(t))}</li>`).join('')}</ol>`);
    } else if (CITACAO.test(texto)) {
      tipo = 'citacao';
      const citacao = bloco(CITACAO);
      const aviso = AVISO.exec(citacao[0] as string);
      if (aviso === null) {
        saida.push(`<blockquote><p>${citacao.map(linha).join('<br>')}</p></blockquote>`);
      } else {
        const [classe, rotulo] = ROTULOS_DOS_AVISOS[(aviso[1] as string).toUpperCase()] as [string, string];
        const resto = citacao.slice(1);
        saida.push(`<div class="aviso aviso--${classe}" role="note"><p class="aviso-titulo">${rotulo}</p>`
          + `${resto.length > 0 ? `<p>${resto.map(linha).join('<br>')}</p>` : ''}</div>`);
      }
    } else {
      tipo = 'paragrafo';
      const paragrafo: string[] = [texto];
      i += 1;
      while (restam() && atual().trim() !== '' && !iniciaOutroBloco(atual())) paragrafo.push(linhas[i++] as string);
      saida.push(`<p>${paragrafo.map(linha).join('<br>')}</p>`);
    }
    estado.fatias?.push({ tipo, de, ate: Math.min(i, linhas.length) });
  }
  return saida.join('\n');
}

/**
 * Markdown do artigo para HTML e o índice dos títulos (spec 0035, RF-BC13).
 * O índice só vem com `ancoras`; sem ela, a lista sai vazia.
 */
export function renderizarComIndice(
  markdown: string | null | undefined, opcoes: OpcoesDoMarkdown = {},
): { html: HtmlSeguro; indice: TituloDoIndice[] } {
  const estado: Estado = { sobra: { celulas: MAXIMO_DE_CELULAS }, indice: [], ancoras: { usadas: new Set(), contagem: new Map() } };
  const html = blocos((markdown ?? '').replace(/\r\n?/g, '\n').split('\n'), opcoes, estado, false) as HtmlSeguro;
  return { html, indice: estado.indice };
}

/**
 * Os blocos de primeiro nível, com as linhas de cada um, pela mesma gramática
 * do leitor (spec 0035, RF-BC20). `dentroDeDetalhes` repete a regra do
 * recolhível (sem outro dentro dele).
 */
export function fatiarMarkdown(linhas: string[], dentroDeDetalhes = false): FatiaDoMarkdown[] {
  const fatias: FatiaDoMarkdown[] = [];
  blocos(linhas, {}, { sobra: { celulas: MAXIMO_DE_CELULAS }, indice: [], ancoras: { usadas: new Set(), contagem: new Map() }, fatias }, dentroDeDetalhes);
  return fatias;
}

/**
 * Markdown do artigo para HTML. Nulo ou vazio vira texto vazio.
 *
 * @param opcoes Sem opções, a imagem externa `https` sai como `<img>` (a
 *   TELA-128 continua assim); o portal passa `imagensExternas: 'link'`.
 * @example renderizarMarkdown('<script>x</script>') === '<p>&lt;script&gt;x&lt;/script&gt;</p>'
 */
export function renderizarMarkdown(markdown: string | null | undefined, opcoes: OpcoesDoMarkdown = {}): HtmlSeguro {
  return renderizarComIndice(markdown, opcoes).html;
}

// Perfil da nota (spec 0024): negrito, itálico, lista com `-` e com número,
// link, código na linha e bloco de código. Título, imagem, tabela, citação e
// linha horizontal saem como texto. Os limites do rótulo e do endereço
// mantêm a varredura linear também com entrada hostil.
const LINK_DA_NOTA = /\[([^[\]\n]{1,300})\]\(([^()\s]{1,2000})\)/y;
const ITEM_DA_NOTA = /^- +(.*)$/;

function linhaDaNota(texto: string, comLink: boolean): string {
  const pedacos: string[] = [];
  const guardar = (html: string) => `${MARCA}${pedacos.push(html) - 1}${MARCA}`;
  const t = texto.replaceAll(MARCA, '');
  let marcado = '';
  let copiado = 0;
  const trocar = (inicio: number, fim: number, html: string) => {
    marcado += escaparHtml(t.slice(copiado, inicio)) + guardar(html);
    copiado = fim;
  };
  for (let i = 0; i < t.length; i += 1) {
    if (t[i] === '`') {
      const fim = t.indexOf('`', i + 1);
      if (fim > i + 1) {
        trocar(i, fim + 1, `<code>${escaparHtml(t.slice(i + 1, fim))}</code>`);
        i = fim;
      }
    } else if (comLink && t[i] === '[' && t[i - 1] !== '!') {
      LINK_DA_NOTA.lastIndex = i;
      const m = LINK_DA_NOTA.exec(t);
      if (m === null) continue;
      const rotulo = linhaDaNota(m[1] as string, false);
      const segura = urlSegura(m[2] as string, false);
      const rel = segura?.startsWith('/') ? '' : ' rel="noopener noreferrer nofollow"';
      trocar(i, i + m[0].length, segura === null ? rotulo : `<a href="${escaparHtml(segura)}"${rel}>${rotulo}</a>`);
      i += m[0].length - 1;
    }
  }
  marcado += escaparHtml(t.slice(copiado));
  return enfatizar(marcado).replace(new RegExp(`${MARCA}(\\d+)${MARCA}`, 'g'), (_, n: string) => pedacos[Number(n)] as string);
}

/**
 * Markdown da nota para HTML seguro, com o mesmo escape e a mesma regra de
 * link do artigo (spec 0024, perfil de nota).
 */
export function renderizarNota(markdown: string | null | undefined): HtmlSeguro {
  const linhas = (markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const saida: string[] = [];
  let i = 0;
  const atual = () => linhas[i] ?? '';
  const restam = () => i < linhas.length;
  const lista = (etiqueta: 'ul' | 'ol', teste: RegExp) => {
    const itens: string[] = [];
    for (let m = teste.exec(atual()); restam() && m !== null; m = teste.exec(atual())) {
      itens.push(`<li>${linhaDaNota(m[1] as string, true)}</li>`);
      i += 1;
    }
    saida.push(`<${etiqueta}>${itens.join('')}</${etiqueta}>`);
  };
  const iniciaOutroBloco = (l: string) => CERCA.test(l) || ITEM_DA_NOTA.test(l) || ITEM_COM_ORDEM.test(l);
  while (restam()) {
    const texto = atual();
    if (texto.trim() === '') {
      i += 1;
    } else if (CERCA.test(texto)) {
      const codigo: string[] = [];
      i += 1;
      while (restam() && !CERCA.test(atual())) codigo.push(linhas[i++] as string);
      i += 1;
      saida.push(`<pre><code>${escaparHtml(codigo.join('\n'))}</code></pre>`);
    } else if (ITEM_DA_NOTA.test(texto)) {
      lista('ul', ITEM_DA_NOTA);
    } else if (ITEM_COM_ORDEM.test(texto)) {
      lista('ol', ITEM_COM_ORDEM);
    } else {
      const paragrafo: string[] = [texto];
      i += 1;
      while (restam() && atual().trim() !== '' && !iniciaOutroBloco(atual())) paragrafo.push(linhas[i++] as string);
      saida.push(`<p>${paragrafo.map((l) => linhaDaNota(l, true)).join('<br>')}</p>`);
    }
  }
  return saida.join('\n') as HtmlSeguro;
}
