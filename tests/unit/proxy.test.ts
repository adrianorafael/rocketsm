// proxy.ts e os cabeçalhos de segurança (spec 0001: RF-F05, RF-F07, RF-F08; CT-022 a CT-027).
import { describe, expect, test, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { aplicarAmbiente } from './apoio/ambiente';
import { deveServirManutencao } from '@/lib/seguranca/manutencao';
import { CABECALHO_CSP, CABECALHO_CSP_OBSERVACAO, cabecalhoCspPara, gerarNonce, montarCsp } from '@/lib/seguranca/csp';
import { cabecalhosDeSeguranca } from '@/next.config';

vi.mock('server-only', () => ({}));

/** Renovação simulada: o proxy não fala com o Supabase nos testes. */
const renovacao = vi.hoisted(() => ({
  chamadas: 0,
  resultado: { logado: false, cookies: [] as { name: string; value: string; options: Record<string, unknown> }[], cabecalhos: {} as Record<string, string> },
  /** O que `esconderAdministracao` responde, e os caminhos em que foi chamada (R020B-01). */
  esconder: false,
  escondidos: [] as string[],
}));
vi.mock('@/lib/supabase/proxy', () => ({
  renovarSessaoNoProxy: async () => {
    renovacao.chamadas++;
    return renovacao.resultado;
  },
  esconderAdministracao: async (_sessao: unknown, meta: { idCorrelacao: string }) => {
    renovacao.escondidos.push(meta.idCorrelacao);
    return renovacao.esconder;
  },
}));

async function carregarProxy(manutencao: 'true' | 'false', extras: Record<string, string> = {}) {
  vi.resetModules();
  aplicarAmbiente(vi.stubEnv, { FEEDSM_MANUTENCAO: manutencao, ...extras });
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
    const r = await proxy(new NextRequest('https://seu-dominio.com.br/filas'));
    expect(r.status).toBe(503);
    expect(new URL(r.headers.get('x-middleware-rewrite')!).pathname).toBe('/manutencao');
    expect(r.headers.get('retry-after')).toBe('600');
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  test('ligada: /api/saude continua passando, para o monitor medir (CT-024)', async () => {
    const proxy = await carregarProxy('true');
    const r = await proxy(new NextRequest('https://seu-dominio.com.br/api/saude'));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-middleware-rewrite')).toBeNull();
  });
});

describe('correlação e CSP no proxy (RF-F05, RF-F07)', () => {
  test('id de correlação e CSP com nonce na requisição e na resposta (CT-025)', async () => {
    const proxy = await carregarProxy('false');
    const id = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f';
    const r = await proxy(new NextRequest('https://seu-dominio.com.br/', { headers: { 'x-feedsm-correlacao': id } }));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-feedsm-correlacao')).toBe(id);
    const csp = r.headers.get(CABECALHO_CSP)!;
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    // O Next repassa os cabeçalhos da requisição alterada como x-middleware-request-*.
    expect(r.headers.get(`x-middleware-request-${CABECALHO_CSP}`)).toBe(csp);
    expect(r.headers.get('x-middleware-request-x-feedsm-correlacao')).toBe(id);
  });

  test('CSP bloqueia fora do next dev e só relata em desenvolvimento (spec 0015, CT-T06)', async () => {
    expect(CABECALHO_CSP).toBe('content-security-policy');
    expect(cabecalhoCspPara('production')).toBe(CABECALHO_CSP);
    expect(cabecalhoCspPara('test')).toBe(CABECALHO_CSP);
    expect(cabecalhoCspPara(undefined)).toBe(CABECALHO_CSP);
    expect(cabecalhoCspPara('development')).toBe(CABECALHO_CSP_OBSERVACAO);

    const producao = await (await carregarProxy('false', { NODE_ENV: 'production' }))(new NextRequest('https://seu-dominio.com.br/'));
    expect(producao.headers.get('content-security-policy')).toMatch(/'nonce-/);
    expect(producao.headers.get('content-security-policy-report-only')).toBeNull();

    const dev = await (await carregarProxy('false', { NODE_ENV: 'development' }))(new NextRequest('https://seu-dominio.com.br/'));
    expect(dev.headers.get('content-security-policy-report-only')).toMatch(/'nonce-/);
    expect(dev.headers.get('content-security-policy')).toBeNull();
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

describe('renovação da sessão no proxy (spec 0003: RF-A01; CT-A30)', () => {
  test('cookies renovados e cabeçalhos anti-cache vão para a resposta; nada de redirecionar (CT-A30)', async () => {
    const proxy = await carregarProxy('false');
    renovacao.chamadas = 0;
    renovacao.resultado = {
      logado: false,
      cookies: [{ name: 'sb-seu-projeto-auth-token', value: 'novo', options: { path: '/', httpOnly: true, sameSite: 'lax' } }],
      cabecalhos: { 'cache-control': 'private, no-cache, no-store, must-revalidate, max-age=0', expires: '0', pragma: 'no-cache' },
    };
    const r = await proxy(new NextRequest('https://seu-dominio.com.br/administracao'));
    expect(renovacao.chamadas).toBe(1);
    expect(r.status).toBe(200);
    expect(r.headers.get('location')).toBeNull();
    expect(r.cookies.get('sb-seu-projeto-auth-token')?.value).toBe('novo');
    expect(r.headers.get('cache-control')).toBe('private, no-cache, no-store, must-revalidate, max-age=0');
    expect(r.headers.get('pragma')).toBe('no-cache');
    renovacao.resultado = { logado: false, cookies: [], cabecalhos: {} };
  });

  test('em manutenção o Supabase não é chamado (CT-A30)', async () => {
    const proxy = await carregarProxy('true');
    renovacao.chamadas = 0;
    await proxy(new NextRequest('https://seu-dominio.com.br/filas'));
    expect(renovacao.chamadas).toBe(0);
  });
});

describe('404 da administração (spec 0021, RF-D02; revisão R020B-01)', () => {
  test('quem não administra: reescreve para o caminho que nunca casa, sem mudar o status', async () => {
    renovacao.esconder = true;
    renovacao.escondidos = [];
    const proxy = await carregarProxy('false');
    for (const caminho of ['/administracao/usuarios', '/administracao/usuarios/convidar', '/administracao/rota-que-nao-existe']) {
      const r = await proxy(new NextRequest(`https://seu-dominio.com.br${caminho}`));
      expect(r.status).toBe(200);
      expect(new URL(r.headers.get('x-middleware-rewrite')!).pathname).toBe('/_nao-encontrado');
    }
    expect(renovacao.escondidos).toHaveLength(3);
  });

  test('administrador e caminhos de fora: não reescreve; fora da área, nem pergunta', async () => {
    renovacao.esconder = false;
    renovacao.escondidos = [];
    const proxy = await carregarProxy('false');
    expect((await proxy(new NextRequest('https://seu-dominio.com.br/administracao/usuarios'))).headers.get('x-middleware-rewrite')).toBeNull();
    renovacao.esconder = true;
    for (const caminho of ['/', '/portais/ti', '/administracao-x']) {
      expect((await proxy(new NextRequest(`https://seu-dominio.com.br${caminho}`))).headers.get('x-middleware-rewrite')).toBeNull();
    }
    expect(renovacao.escondidos).toHaveLength(1);
  });

  test('em manutenção, a manutenção vence (sem ler papel)', async () => {
    renovacao.esconder = true;
    renovacao.escondidos = [];
    const proxy = await carregarProxy('true');
    const r = await proxy(new NextRequest('https://seu-dominio.com.br/administracao/usuarios'));
    expect(new URL(r.headers.get('x-middleware-rewrite')!).pathname).toBe('/manutencao');
    expect(renovacao.escondidos).toHaveLength(0);
    renovacao.esconder = false;
  });
});
