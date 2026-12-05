// proxy.ts e os cabeçalhos de segurança (spec 0001: RF-F05, RF-F07, RF-F08; CT-022 a CT-027).
import { describe, expect, test, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { aplicarAmbiente } from './apoio/ambiente';
import { deveServirManutencao } from '@/lib/seguranca/manutencao';
import { CABECALHO_CSP, gerarNonce, montarCsp } from '@/lib/seguranca/csp';
import { cabecalhosDeSeguranca } from '@/next.config';

vi.mock('server-only', () => ({}));

async function carregarProxy(manutencao: 'true' | 'false') {
  vi.resetModules();
  aplicarAmbiente(vi.stubEnv, { FEEDSM_MANUTENCAO: manutencao });
  return (await import('@/proxy')).proxy;
}

describe('manutenção (RF-F08)', () => {
  test('liberados: a própria página, a saúde, arquivos do Next e arquivos com extensão (CT-022)', () => {
    expect(deveServirManutencao('/filas', false)).toBe(false);
    expect(deveServirManutencao('/filas', true)).toBe(true);
    expect(deveServirManutencao('/', true)).toBe(true);
    expect(deveServirManutencao('/api/v1/incidentes', true)).toBe(true);
    for (const c of ['/manutencao', '/api/saude', '/_next/static/x.js', '/robots.txt']) expect(deveServirManutencao(c, true)).toBe(false);
  });

  test('ligada: reescreve para /manutencao com 503, Retry-After e sem cache (CT-023)', async () => {
    const proxy = await carregarProxy('true');
    const r = proxy(new NextRequest('https://seu-dominio.com.br/filas'));
    expect(r.status).toBe(503);
    expect(new URL(r.headers.get('x-middleware-rewrite')!).pathname).toBe('/manutencao');
    expect(r.headers.get('retry-after')).toBe('600');
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  test('ligada: /api/saude continua passando, para o monitor medir (CT-024)', async () => {
    const proxy = await carregarProxy('true');
    const r = proxy(new NextRequest('https://seu-dominio.com.br/api/saude'));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-middleware-rewrite')).toBeNull();
  });
});

describe('correlação e CSP no proxy (RF-F05, RF-F07)', () => {
  test('id de correlação e CSP com nonce na requisição e na resposta (CT-025)', async () => {
    const proxy = await carregarProxy('false');
    const id = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f';
    const r = proxy(new NextRequest('https://seu-dominio.com.br/', { headers: { 'x-feedsm-correlacao': id } }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-feedsm-correlacao')).toBe(id);
    const csp = r.headers.get(CABECALHO_CSP)!;
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    // O Next repassa os cabeçalhos da requisição alterada como x-middleware-request-*.
    expect(r.headers.get(`x-middleware-request-${CABECALHO_CSP}`)).toBe(csp);
    expect(r.headers.get('x-middleware-request-x-feedsm-correlacao')).toBe(id);
  });

  test('nonce diferente a cada chamada e política sem unsafe-inline nem unsafe-eval (CT-026)', () => {
    expect(gerarNonce()).not.toBe(gerarNonce());
    const csp = montarCsp('abc', 'https://SEU-PROJETO.supabase.co/');
    expect(csp).not.toMatch(/unsafe-(inline|eval)/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain('connect-src \'self\' https://seu-projeto.supabase.co wss://seu-projeto.supabase.co');
  });

  test('next.config.ts manda os cabeçalhos da linha de base (CT-027)', () => {
    const nomes = cabecalhosDeSeguranca.map((c) => c.key);
    for (const n of ['X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'Strict-Transport-Security', 'Content-Security-Policy', 'X-Frame-Options']) {
      expect(nomes).toContain(n);
    }
  });
});
