/**
 * next.config.ts: cabeçalhos de segurança e redirecionamentos (R7, R15).
 * Modelo: next.config.ts.template da skill. Spec 0001, RF-F07.
 *
 * Conferido no tipo NextConfig de next@16.5.0 (dist/server/config-shared.d.ts):
 * headers, redirects, poweredByHeader, productionBrowserSourceMaps e
 * experimental.authInterrupts, 2026-12-05.
 * Nada de ignoreBuildErrors (R16).
 *
 * A CSP completa, com nonce, é escrita pelo proxy.ts (lib/seguranca/csp.ts),
 * que bloqueia fora do `next dev` (spec 0015, RF-T14). Aqui fica só o
 * frame-ancestors, que vale também nas respostas fora do matcher do proxy.
 *
 * Confira o resultado no preview e em produção:
 *   curl -sI https://seu-dominio.com.br | grep -iE 'content-security|strict-transport|x-content|referrer|permissions|x-powered-by'
 */
import type { NextConfig } from 'next';

/** Cabeçalhos de toda resposta; cada linha diz o que impede. */
export const cabecalhosDeSeguranca = [
  // O navegador não adivinha o tipo: um .txt enviado não vira script.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Envia só a origem para outros sites, nunca o caminho com número de registro.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Desliga APIs que o app não usa.
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
  // HTTPS por dois anos. includeSubDomains só porque cada instalação tem domínio
  // próprio servido em HTTPS (CTRL-034); sem "preload" (decisão a tomar à parte).
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  // Anti-clickjacking: ninguém emoldura o FeedSM num iframe.
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Source map do navegador em produção entrega o código legível a qualquer visitante.
  productionBrowserSourceMaps: false,

  // forbidden() de next/navigation (403 na própria rota, P-035; lib/sessao.ts)
  // exige esta opção experimental (dist/docs/app/api-reference/config/
  // next-config-js/authInterrupts.md; chave em dist/server/config-shared.d.ts).
  // Desvio proposto na spec 0003: sem ela, só restaria notFound(), que
  // contraria P-035. A tela de 403 (forbidden.tsx) espera o design (P-050).
  experimental: {
    authInterrupts: true,
  },

  async headers() {
    return [{ source: '/:path*', headers: cabecalhosDeSeguranca }];
  },

  // SD-064: nomes antigos com 301 para os canônicos (rotas-e-urls.md §3).
  // /confirmar-acesso trocou o Route Handler por página com Server Action na
  // 0.17.2 (spec 0018, item 4 da revisão), na mesma URL: não pede 301.
  async redirects() {
    return [
      { source: '/portal/:slug*', destination: '/portais/:slug*', statusCode: 301 },
      { source: '/portais/:portal/minhas-requisicoes/:resto*', destination: '/portais/:portal/minhas-solicitacoes/:resto*', statusCode: 301 },
      { source: '/fila', destination: '/filas', statusCode: 301 },
      { source: '/busca', destination: '/buscar', statusCode: 301 },
      { source: '/perfil/:resto*', destination: '/meu-perfil/:resto*', statusCode: 301 },
      { source: '/minha-conta/:resto*', destination: '/meu-perfil/:resto*', statusCode: 301 },
      { source: '/meus-dados', destination: '/meu-perfil/meus-dados', statusCode: 301 },
    ];
  },
};

export default nextConfig;
