// Conferências pela fonte das telas do portal (spec 0025, CT-O07; G0025-13):
// o HTML do artigo só entra por um componente e o tipo marcado só nasce no
// renderizador.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

function arquivos(pasta: string): string[] {
  const achados: string[] = [];
  for (const nome of readdirSync(pasta)) {
    const completo = join(pasta, nome);
    if (statSync(completo).isDirectory()) achados.push(...arquivos(completo));
    else if (/\.(ts|tsx)$/.test(nome)) achados.push(completo);
  }
  return achados;
}

const PORTAL = [...arquivos('app/(publico)/portais'), ...arquivos('components/portal')];
// A base de quem atende (spec 0029, C6) usa o mesmo componente.
const BASE = [...arquivos('app/(consulta)'), ...arquivos('components/consulta')];
// O console mostra a nota formatada pelo mesmo arquivo (spec 0024).
const CONSOLE = [...arquivos('app/(atendimento)'), ...arquivos('components/atendimento')];
const CODIGO = [...arquivos('app'), ...arquivos('components'), ...arquivos('lib')];
const fonte = (arquivo: string) => readFileSync(arquivo, 'utf8');
/** A fonte sem comentários de bloco e de linha (o comentário pode citar o que o código não faz). */
const codigo = (arquivo: string) => fonte(arquivo).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('HTML do artigo no portal (CT-O07)', () => {
  test('dangerouslySetInnerHTML só em ConteudoDoArtigo', () => {
    const com = [...PORTAL, ...BASE, ...CONSOLE].filter((a) => fonte(a).includes('dangerouslySetInnerHTML'));
    expect(com).toEqual([join('components', 'portal', 'conteudo-do-artigo.tsx')]);
  });

  test('ConteudoDoArtigo recebe só HtmlSeguro', () => {
    const c = fonte(join('components', 'portal', 'conteudo-do-artigo.tsx'));
    expect(c).toMatch(/\{ html, titulo \}: \{ html: HtmlSeguro; titulo\?: string \}/);
  });

  test('nenhum `corpo` cru nas páginas e componentes do artigo', () => {
    for (const a of [join('app', '(publico)', 'portais', '[portal]', 'artigos', '[artigo]', 'page.tsx'), join('components', 'portal', 'conteudo-do-artigo.tsx')]) {
      expect(codigo(a), a).not.toMatch(/[.{,\s]corpo\b(?![-A-Z])/);
    }
  });

  test('HtmlSeguro só é criado em lib/dominio/conhecimento/markdown.ts', () => {
    const criam = CODIGO.filter((a) => /as\s+HtmlSeguro\b|<HtmlSeguro>/.test(fonte(a)));
    expect(criam).toEqual([join('lib', 'dominio', 'conhecimento', 'markdown.ts')]);
  });

  test('nada de style, next/image nem next/font nas telas do portal e da base', () => {
    for (const a of [...PORTAL, ...BASE]) {
      const f = codigo(a);
      expect(f, a).not.toMatch(/\bstyle=\{|\bstyle="/);
      expect(f, a).not.toMatch(/from 'next\/(image|font)/);
    }
  });
});
