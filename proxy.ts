/**
 * proxy.ts (Next 16, SD-017). Specs 0001 (RF-F05, RF-F07, RF-F08) e 0003
 * (RF-A01). Na ordem:
 *   1. id de correlação: aceita `x-feedsm-correlacao` só se for UUID, senão
 *      gera; vai na requisição e na resposta (SD-081);
 *   2. CSP com nonce por requisição (CTRL-022), que bloqueia fora do
 *      `next dev` (spec 0015, RF-T14);
 *   3. manutenção: com FEEDSM_MANUTENCAO=true, reescreve para /manutencao com
 *      503, sem tocar no Supabase (o banco pode estar em restauração);
 *   4. o caminho pedido em `x-feedsm-caminho`, para `exigirSessao` montar a
 *      volta depois de entrar (spec 0018, RF-E06);
 *   5. fora da manutenção, renova a sessão do Supabase com getClaims()
 *      (lib/supabase/proxy.ts) ANTES de montar os cabeçalhos da requisição, e
 *      copia para a resposta os cookies renovados e os cabeçalhos anti-cache;
 *   6. em `/administracao`, com sessão ativa de quem não administra (também
 *      em aal1 com MFA exigido e com a senha pendente), reescreve para um
 *      caminho que nunca casa, com a trilha do acesso negado (spec 0021,
 *      desvio 23; revisões R020B-01 e R0201-03, lib/seguranca/administracao.ts):
 *      o 404 sai igual ao da rota inexistente, o que o `notFound()` da página
 *      não consegue.
 * O proxy não redireciona para /entrar. Fora do item 6, não lê papel: quem
 * decide é lib/sessao.ts, dentro de cada página e Server Action (spec 0003,
 * seção 6). O item 6 só escolhe a página do 404 e não é barreira; a página,
 * as ações da administração e o banco conferem o papel de novo (ADR 0046).
 * Canonicalização de caixa continua para a primeira rota de negócio.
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
import { cabecalhoCspPara, gerarNonce, montarCsp } from '@/lib/seguranca/csp';
import { deveServirManutencao, ESPERA_SUGERIDA_S } from '@/lib/seguranca/manutencao';
import { CABECALHO_DO_CAMINHO, rota } from '@/lib/rotas';
import { DESTINO_DO_NAO_ENCONTRADO, ehCaminhoDaAdministracao } from '@/lib/seguranca/administracao';
import { ipDoCliente } from '@/lib/seguranca/ip';
import { esconderAdministracao, renovarSessaoNoProxy, type SessaoRenovada } from '@/lib/supabase/proxy';

const SEM_RENOVACAO: SessaoRenovada = { logado: false, cookies: [], cabecalhos: {} };

export async function proxy(request: NextRequest) {
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const nonce = gerarNonce();
  const csp = montarCsp(nonce, env.NEXT_PUBLIC_SUPABASE_URL);
  const cabecalhoCsp = cabecalhoCspPara(env.NODE_ENV);
  const emManutencao = deveServirManutencao(request.nextUrl.pathname, env.FEEDSM_MANUTENCAO);

  // Renova primeiro: request.cookies.set reescreve o cabeçalho `cookie`, e a
  // cópia de cabeçalhos abaixo leva o token novo às páginas desta requisição.
  const sessao = emManutencao ? SEM_RENOVACAO : await renovarSessaoNoProxy(request);

  // Na requisição: páginas, ações e rotas leem o id e o nonce (o Next aplica o
  // nonce sozinho às próprias tags de script ao ler o cabeçalho de CSP).
  const cabecalhos = new Headers(request.headers);
  cabecalhos.set(CABECALHO_CORRELACAO, idCorrelacao);
  cabecalhos.set('x-nonce', nonce);
  // Caminho pedido, para a volta depois de entrar (spec 0018, RF-E06).
  cabecalhos.set(CABECALHO_DO_CAMINHO, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  cabecalhos.set(cabecalhoCsp, csp);

  // Item 6: depois da renovação (o token novo vale para a leitura do papel).
  const esconder = !emManutencao && ehCaminhoDaAdministracao(request.nextUrl.pathname)
    && await esconderAdministracao(sessao, { idCorrelacao, ip: ipDoCliente(request.headers) });

  const resposta = emManutencao
    ? NextResponse.rewrite(new URL(rota('manutencao'), request.url), { status: 503, request: { headers: cabecalhos } })
    : esconder
      ? NextResponse.rewrite(new URL(DESTINO_DO_NAO_ENCONTRADO, request.url), { request: { headers: cabecalhos } })
      : NextResponse.next({ request: { headers: cabecalhos } });

  // Cookies renovados e Cache-Control/Expires/Pragma: uma resposta com o
  // cookie de sessão de uma pessoa nunca pode ser servida a outra pelo CDN.
  for (const { name, value, options } of sessao.cookies) resposta.cookies.set(name, value, options);
  for (const [chave, valor] of Object.entries(sessao.cabecalhos)) resposta.headers.set(chave, valor);
  resposta.headers.set(CABECALHO_CORRELACAO, idCorrelacao);
  resposta.headers.set(cabecalhoCsp, csp);
  if (emManutencao) {
    resposta.headers.set('retry-after', String(ESPERA_SUGERIDA_S));
    resposta.headers.set('cache-control', 'no-store');
  }
  return resposta;
}

/**
 * Onde o proxy roda (revisão R0201-01 e R0201-04; ADR 0046). As entradas se
 * somam (dist/docs/app/api-reference/file-conventions/proxy.md, "matcher").
 *
 * 1. Tudo, menos os arquivos estáticos que existem de fato: os de
 *    `_next/static/` (nome só com letras, dígitos, `_`, `.`, `/` e `-`, como
 *    o build gera), `_next/image`, os arquivos das pastas de `public/`
 *    (`fontes/<nome>.woff2` ou `.txt` e `marca/<nome>.svg`, nome só com
 *    letras, dígitos, `_` e `-`) e os ícones de `app/` (`icon.svg`,
 *    `apple-icon.png`). Os nomes estreitos fazem um caminho cru como
 *    `/fontes/..%2fadministracao/usuarios` ou
 *    `/_next/static/..%2f..%2fadministracao/usuarios` passar pelo proxy (o
 *    Next desenha o 404 neles, que sairia sem a CSP com nonce).
 *    Nenhuma exceção por extensão fora delas:
 *    página dinâmica com `.png` ou `.svg` no caminho (`/portais/x.png`) passa
 *    pelo proxy e sai com a CSP com nonce e a correlação. Pasta nova em
 *    `public/` ou ícone novo em `app/` entra aqui (`tests/unit/proxy-matcher.test.ts`
 *    recusa o que ficar de fora).
 * 2. `/administracao` inteira, sem exceção nenhuma, para o item 6 valer em
 *    toda forma de caminho que casa com uma página da área, mesmo que a
 *    entrada 1 volte a ganhar exceção.
 */
export const config = {
  matcher: [
    '/((?!_next/static/[\\w./-]+$|_next/image$|fontes/[\\w-]+\\.(?:woff2|txt)$|marca/[\\w-]+\\.svg$|icon\\.svg$|apple-icon\\.png$).*)',
    '/administracao/:path*',
  ],
};
