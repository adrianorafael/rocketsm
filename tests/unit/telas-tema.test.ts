// Tema e estilo das telas (spec 0015): CT-T01 (o bloco de tema é o do handoff)
// e CT-T02 (nenhum estilo solto, nada que a CSP de estilo recuse).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const CSS = readFileSync('app/globals.css', 'utf8');
const HANDOFF = readFileSync('docs/11-design/handoff.md', 'utf8');

/** Conteúdo entre dois marcadores de linha inteira, sem os marcadores. */
function entre(texto: string, inicio: RegExp, fim: RegExp): string {
  const linhas = texto.split('\n');
  const a = linhas.findIndex((l) => inicio.test(l));
  const b = linhas.findIndex((l, i) => i > a && fim.test(l));
  if (a < 0 || b < 0) throw new Error(`marcadores não encontrados: ${inicio} ${fim}`);
  return linhas.slice(a + 1, b).join('\n');
}

/** Pares variável e valor de um bloco CSS, sem espaço sobrando. */
function variaveis(bloco: string): Map<string, string> {
  return new Map([...bloco.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

/** Primeiro bloco `{ ... }` depois do seletor dado, sem chaves aninhadas. */
function blocoDoSeletor(texto: string, seletor: string): string {
  const i = texto.indexOf(seletor);
  if (i < 0) throw new Error(`seletor ausente: ${seletor}`);
  const a = texto.indexOf('{', i);
  return texto.slice(a + 1, texto.indexOf('}', a));
}

describe('bloco de tema (CT-T01)', () => {
  const doHandoff = entre(HANDOFF, /^```css$/, /^```$/);
  const daSecaoA = entre(CSS, /^\/\* ===== A\. Bloco de tema do handoff/, /^\/\* ===== fim do bloco do handoff/);

  test('a seção A de app/globals.css é o bloco do handoff, sem mudança', () => {
    expect(daSecaoA.trim()).toBe(doHandoff.trim());
  });

  test('o escuro pelo sistema repete exatamente as variáveis de [data-tema="escuro"]', () => {
    const escuro = variaveis(blocoDoSeletor(doHandoff, '[data-tema="escuro"]'));
    const sistema = variaveis(blocoDoSeletor(CSS, ':root:not([data-tema="claro"])'));
    expect(escuro.size).toBeGreaterThan(40);
    expect(sistema).toEqual(escuro);
  });

  test('toda var(--x) usada fora do bloco do handoff existe no tema', () => {
    const definidas = new Set([...CSS.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
    const secaoC = CSS.slice(CSS.indexOf('/* ===== C.'));
    const usadas = new Set([...secaoC.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!));
    const ausentes = [...usadas].filter((v) => !definidas.has(v));
    expect(ausentes).toEqual([]);
  });

  test('a seção de componentes não traz cor solta', () => {
    const secaoC = CSS.slice(CSS.indexOf('/* ===== C.')).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(secaoC.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g)).toBeNull();
  });
});

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : /\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

/** O código sem comentários de bloco nem de linha. */
function semComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('nada de estilo solto nas telas (CT-T02)', () => {
  const telas = [...arquivos('app'), ...arquivos('components')].map((f) => ({ f, codigo: semComentarios(readFileSync(f, 'utf8')) }));

  test('existem telas para conferir', () => {
    expect(telas.length).toBeGreaterThan(20);
  });

  test.each([
    ['atributo style (a CSP de estilo recusa)', /\bstyle=/],
    ['next/image (grava style inline)', /from ['"]next\/image['"]/],
    ['HTML cru', /dangerouslySetInnerHTML/],
    ['cor hexadecimal solta', /#[0-9a-fA-F]{3,8}\b(?![\w-])/],
    ['valor arbitrário em px ou rem', /\[[\d.]+(px|rem)\]/],
    ['script inline', /<script\b/],
    // Reconferência da 0019 (PEND-227): `--breakpoint-sm: initial` (seção A) apaga a quebra `sm`.
    ['variante `sm:`, que o tema não tem (classe morta)', /(?<![\w-])sm:[\w[]/],
  ])('nenhum arquivo de app/ e components/ usa %s', (nome, padrao) => {
    // A única exceção: o HTML do artigo, que só entra por `ConteudoDoArtigo` com o
    // tipo marcado do renderizador (spec 0025, RF-O13; o CT-O07 confere a fonte).
    const excecoes = nome === 'HTML cru' ? ['components/portal/conteudo-do-artigo.tsx'] : [];
    expect(telas.filter((t) => padrao.test(t.codigo) && !excecoes.includes(t.f)).map((t) => t.f)).toEqual([]);
  });
});
