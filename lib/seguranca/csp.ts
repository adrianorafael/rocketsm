/**
 * Content-Security-Policy com nonce por requisição (CTRL-022, SD-017 passo 3).
 *
 * Publicada primeiro como Content-Security-Policy-Report-Only, como manda a
 * skill (next.config.ts.template: "CSP quebra as coisas antes de proteger").
 * A troca para a chave que bloqueia fica para depois da primeira tela
 * navegada no preview (spec 0001, seção 13). O frame-ancestors que bloqueia já
 * vale hoje, pelo next.config.ts.
 *
 * Padrão conferido em node_modules/next/dist/docs/app/guides/content-security-policy.md
 * (next@16.5.0): o nonce exige renderização dinâmica, e o Next lê o nonce do
 * cabeçalho da requisição, Content-Security-Policy ou a versão Report-Only
 * (dist/server/app-render/get-script-nonce-from-header.js), 2026-12-05.
 * Ao trocar para a chave que bloqueia, o desenvolvimento local precisa de
 * 'unsafe-eval' em script-src (mesma página da documentação).
 */

/** Cabeçalho usado enquanto a política está em observação. */
export const CABECALHO_CSP = 'content-security-policy-report-only';

/**
 * Gera um nonce imprevisível, um por requisição.
 *
 * @returns 128 bits aleatórios em base64.
 */
export function gerarNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Monta a política.
 *
 * @param nonce - Nonce desta requisição.
 * @param supabaseUrl - NEXT_PUBLIC_SUPABASE_URL: API, Auth, Storage e Realtime.
 * @returns A política numa linha, diretivas separadas por `; `.
 */
export function montarCsp(nonce: string, supabaseUrl: string): string {
  const supabase = new URL(supabaseUrl).origin;
  const supabaseWs = supabase.replace(/^http/, 'ws');
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    `img-src 'self' blob: data: ${supabase}`,
    "font-src 'self'",
    `connect-src 'self' ${supabase} ${supabaseWs}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}
