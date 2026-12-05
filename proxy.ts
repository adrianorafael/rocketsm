/**
 * proxy.ts (Next 16, SD-017): o mínimo da fundação (spec 0001, RF-F05, RF-F07
 * e RF-F08). Na ordem:
 *   1. id de correlação: aceita `x-feedsm-correlacao` só se for UUID, senão
 *      gera; vai na requisição e na resposta (SD-081);
 *   2. CSP com nonce por requisição, em Report-Only (CTRL-022);
 *   3. manutenção: com FEEDSM_MANUTENCAO=true, reescreve para /manutencao com 503.
 * Ficam para a spec de autenticação: canonicalização de caixa, renovação da
 * sessão do Supabase (getClaims) e o envio a /entrar.
 *
 * ESTE ARQUIVO NÃO É BARREIRA DE AUTORIZAÇÃO: rota e Server Action conferem
 * permissão no servidor, e o banco confere pela RLS (proxy.ts.template).
 *
 * Conferido em next@16.5.0: função exportada `proxy`, runtime Node.js por
 * padrão, `config.matcher` constante (dist/docs/app/api-reference/file-conventions/proxy.md);
 * NextResponse.rewrite(destino, init) e NextResponse.next(init) com
 * MiddlewareResponseInit, que estende ResponseInit (status) e aceita
 * `request.headers` (dist/server/web/spec-extension/response.d.ts), 2026-12-05.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/lib/env';
import { CABECALHO_CORRELACAO, idCorrelacaoDe } from '@/lib/observabilidade/correlacao';
import { CABECALHO_CSP, gerarNonce, montarCsp } from '@/lib/seguranca/csp';
import { deveServirManutencao, ESPERA_SUGERIDA_S } from '@/lib/seguranca/manutencao';
import { rota } from '@/lib/rotas';

export function proxy(request: NextRequest) {
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const nonce = gerarNonce();
  const csp = montarCsp(nonce, env.NEXT_PUBLIC_SUPABASE_URL);

  // Na requisição: páginas, ações e rotas leem o id e o nonce (o Next aplica o
  // nonce sozinho às próprias tags de script ao ler o cabeçalho de CSP).
  const cabecalhos = new Headers(request.headers);
  cabecalhos.set(CABECALHO_CORRELACAO, idCorrelacao);
  cabecalhos.set('x-nonce', nonce);
  cabecalhos.set(CABECALHO_CSP, csp);

  const emManutencao = deveServirManutencao(request.nextUrl.pathname, env.FEEDSM_MANUTENCAO);
  const resposta = emManutencao
    ? NextResponse.rewrite(new URL(rota('manutencao'), request.url), { status: 503, request: { headers: cabecalhos } })
    : NextResponse.next({ request: { headers: cabecalhos } });

  resposta.headers.set(CABECALHO_CORRELACAO, idCorrelacao);
  resposta.headers.set(CABECALHO_CSP, csp);
  if (emManutencao) {
    resposta.headers.set('retry-after', String(ESPERA_SUGERIDA_S));
    resposta.headers.set('cache-control', 'no-store');
  }
  return resposta;
}

/** Tudo, menos arquivos estáticos do Next e imagens (proxy.ts.template). */
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
