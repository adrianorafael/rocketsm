// O `matcher` do proxy (revisões R0201-01 e R0201-04; ADR 0046).
//
// Usa o compilador do próprio Next, `getMiddlewareMatchers`
// (next/dist/build/analysis/get-page-static-info.js), que é interno e não tem
// tipo público: conferido em next@16.5.0 em 2026-12-18, a verificar a cada
// versão. A prova de comportamento é a do e2e (`sondaDoMatcher` e
// `sondaDoAdministracao404`); este teste pega a mudança do `matcher` antes do
// build.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/proxy', () => ({ renovarSessaoNoProxy: async () => ({}), esconderAdministracao: async () => false }));
vi.mock('@/lib/env', () => ({ env: {} }));

type Compilado = { regexp: string };
const exigir = createRequire(import.meta.url);
const { getMiddlewareMatchers } = exigir('next/dist/build/analysis/get-page-static-info.js') as {
  getMiddlewareMatchers(matcher: unknown, nextConfig: Record<string, unknown>): Compilado[];
};

async function entradas(): Promise<string[]> {
  const { config } = await import('@/proxy');
  return [...config.matcher];
}

/** Se a entrada (ou a lista toda) do `matcher` faz o proxy rodar no caminho. */
function casa(matcher: string | string[], caminho: string): boolean {
  return getMiddlewareMatchers(matcher, {}).some((m) => new RegExp(m.regexp).test(caminho));
}

const RAIZ = process.cwd();

describe('a área de administração (R0201-01)', () => {
  test('a entrada própria da área casa com toda forma de caminho, com ou sem extensão', async () => {
    const area = (await entradas()).find((e) => e.startsWith('/administracao'));
    expect(area).toBeDefined();
    for (const caminho of [
      '/administracao', '/administracao/usuarios', '/administracao/usuarios/convidar',
      '/administracao/usuarios/x.png', '/administracao/usuarios/x.svg', '/administracao/usuarios/convidar.png',
      '/administracao/usuarios/e2e00000-0000-4000-8000-000000000201.svg', '/administracao/nao/x.png',
      '/administracao/usuarios/x.webp', '/administracao/usuarios/x.ico', '/administracao/usuarios/x.woff2',
    ]) {
      expect(casa(area!, caminho), caminho).toBe(true);
    }
  });
});

describe('a exclusão só dos arquivos que existem (R0201-04)', () => {
  test('página dinâmica com extensão de imagem passa pelo proxy', async () => {
    const todas = await entradas();
    for (const caminho of [
      '/portais/x.png', '/portais/ti/x.svg', '/rota-que-nao-existe.png', '/x.jpg', '/favicon.ico', '/', '/entrar', '/fontesx', '/marcas/x', '/icon.svg.png',
      // Caminhos crus que começam por uma pasta de public/ e não são um arquivo dela (medido no e2e).
      '/fontes/..%2fadministracao/usuarios', '/marca/..%2fadministracao%2fusuarios.svg', '/fontes/x/y.woff2', '/fontes/nao-existe.png',
      '/_next/static/..%2f..%2fadministracao/usuarios', '/_next/image%2f..%2fadministracao/usuarios', '/_next/imagex',
    ]) {
      expect(casa(todas, caminho), caminho).toBe(true);
    }
  });

  test('os arquivos estáticos do Next não passam pelo proxy', async () => {
    const todas = await entradas();
    for (const caminho of ['/_next/static/chunks/app.js', '/_next/static/media/x.woff2', '/_next/static/chunks/19pkf2z5h5pf-.js', '/_next/static/media/icon.0yl-gco9wsx15.svg', '/_next/image']) {
      expect(casa(todas, caminho), caminho).toBe(false);
    }
  });

  test('cada arquivo de public/ e cada ícone de app/ fica fora do proxy (pasta ou ícone novo entra no matcher)', async () => {
    const todas = await entradas();
    const publicos: string[] = [];
    for (const item of readdirSync(join(RAIZ, 'public'), { withFileTypes: true })) {
      if (item.isDirectory()) {
        for (const arquivo of readdirSync(join(RAIZ, 'public', item.name))) publicos.push(`/${item.name}/${arquivo}`);
      } else {
        publicos.push(`/${item.name}`);
      }
    }
    expect(publicos.length).toBeGreaterThan(0);
    const icones = readdirSync(join(RAIZ, 'app')).filter((n) => /^(icon|apple-icon|favicon)[^/]*\.(svg|png|ico|jpg|jpeg)$/.test(n)).map((n) => `/${n}`);
    expect(icones.length).toBeGreaterThan(0);
    for (const caminho of [...publicos, ...icones]) expect(casa(todas, caminho), caminho).toBe(false);
  });
});
