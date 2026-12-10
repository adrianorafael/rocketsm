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
 *   barra vertical e linha de separação, e no texto: `código`, **negrito**,
 *   *itálico*, [link](url) e ![imagem](url).
 * Link: http, https, mailto ou caminho interno começando por uma barra.
 * Imagem: https ou caminho interno. Fora disso, sai só o texto.
 * Domínio puro.
 */

const ENTIDADES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa para texto e para atributo entre aspas duplas. */
export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ENTIDADES[c] as string);
}

function desescapar(texto: string): string {
  return texto.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e] as string);
}

/** URL aceita no atributo, ou nulo. Caminho interno: uma barra só no começo. */
export function urlSegura(url: string, imagem: boolean): string | null {
  if (/^\/(?!\/)/.test(url)) return url;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const aceitos = imagem ? ['https:'] : ['http:', 'https:', 'mailto:'];
  return aceitos.includes(u.protocol) ? u.href : null;
}

// Marcador dos pedaços já convertidos (código, link, imagem): caractere de
// uso privado, que a entrada perde antes da conversão. Assim o negrito e o
// itálico nunca entram num atributo nem num código.
const MARCA = '\uE000';

function enfatizar(t: string): string {
  return t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>');
}

/** Converte o texto de uma linha (já sem a marca de bloco). */
function emLinha(texto: string): string {
  const pedacos: string[] = [];
  const guardar = (html: string) => `${MARCA}${pedacos.push(html) - 1}${MARCA}`;
  let t = texto.replaceAll(MARCA, '').replace(/`([^`]+)`/g, (_, c: string) => guardar(`<code>${escaparHtml(c)}</code>`));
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
  return enfatizar(t).replace(new RegExp(`${MARCA}(\\d+)${MARCA}`, 'g'), (_, i: string) => pedacos[Number(i)] as string);
}

const TITULO = /^(#{1,4}) +(.+)$/;
const ITEM_SEM_ORDEM = /^[-*] +(.*)$/;
const ITEM_COM_ORDEM = /^\d{1,9}[.)] +(.*)$/;
const CITACAO = /^> ?(.*)$/;
const CERCA = /^```/;
const LINHA_HORIZONTAL = /^(?:-{3,}|\*{3,})$/;
const SEPARADOR_DE_TABELA = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

function celulas(linha: string): string[] {
  return linha.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
}

function tabela(cabecalho: string, linhas: string[]): string {
  const titulos = celulas(cabecalho);
  const corpo = linhas.map((l) => {
    const c = celulas(l);
    return `<tr>${titulos.map((_, i) => `<td>${emLinha(c[i] ?? '')}</td>`).join('')}</tr>`;
  });
  return `<table><thead><tr>${titulos.map((t) => `<th>${emLinha(t)}</th>`).join('')}</tr></thead>`
    + `<tbody>${corpo.join('')}</tbody></table>`;
}

/**
 * Markdown do artigo para HTML. Nulo ou vazio vira texto vazio.
 *
 * @example renderizarMarkdown('<script>x</script>') === '<p>&lt;script&gt;x&lt;/script&gt;</p>'
 */
export function renderizarMarkdown(markdown: string | null | undefined): string {
  const linhas = (markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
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
  const iniciaOutroBloco = (l: string) =>
    CERCA.test(l) || TITULO.test(l) || ITEM_SEM_ORDEM.test(l) || ITEM_COM_ORDEM.test(l) || CITACAO.test(l);
  while (restam()) {
    const linha = atual();
    const titulo = TITULO.exec(linha);
    if (linha.trim() === '') {
      i += 1;
    } else if (CERCA.test(linha)) {
      const codigo: string[] = [];
      i += 1;
      while (restam() && !CERCA.test(atual())) codigo.push(linhas[i++] as string);
      i += 1;
      saida.push(`<pre><code>${escaparHtml(codigo.join('\n'))}</code></pre>`);
    } else if (titulo !== null) {
      const nivel = (titulo[1] as string).length + 1;
      saida.push(`<h${nivel}>${emLinha(titulo[2] as string)}</h${nivel}>`);
      i += 1;
    } else if (LINHA_HORIZONTAL.test(linha.trim())) {
      saida.push('<hr>');
      i += 1;
    } else if (linha.includes('|') && SEPARADOR_DE_TABELA.test((linhas[i + 1] ?? '').trim())) {
      i += 2;
      const corpo: string[] = [];
      while (restam() && atual().includes('|')) corpo.push(linhas[i++] as string);
      saida.push(tabela(linha, corpo));
    } else if (ITEM_SEM_ORDEM.test(linha)) {
      saida.push(`<ul>${bloco(ITEM_SEM_ORDEM).map((t) => `<li>${emLinha(t)}</li>`).join('')}</ul>`);
    } else if (ITEM_COM_ORDEM.test(linha)) {
      saida.push(`<ol>${bloco(ITEM_COM_ORDEM).map((t) => `<li>${emLinha(t)}</li>`).join('')}</ol>`);
    } else if (CITACAO.test(linha)) {
      saida.push(`<blockquote><p>${bloco(CITACAO).map(emLinha).join('<br>')}</p></blockquote>`);
    } else {
      const paragrafo: string[] = [linha];
      i += 1;
      while (restam() && atual().trim() !== '' && !iniciaOutroBloco(atual())) paragrafo.push(linhas[i++] as string);
      saida.push(`<p>${paragrafo.map(emLinha).join('<br>')}</p>`);
    }
  }
  return saida.join('\n');
}
