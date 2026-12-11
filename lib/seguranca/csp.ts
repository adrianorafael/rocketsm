/**
 * Content-Security-Policy com nonce por requisição (CTRL-022, SD-017 passo 3).
 *
 * Publicada primeiro como Content-Security-Policy-Report-Only (spec 0001,
 * seção 13). Com as primeiras telas (spec 0015, RF-T14, ADR 0040 proposta) a
 * política passa a BLOQUEAR fora do `next dev`: as telas não usam atributo
 * `style`, script inline nem next/image (que injeta `style`), e o e2e
 * (tests/e2e/portal.e2e.mjs) confere zero violações. No `next dev` continua
 * Report-Only, porque o Next em desenvolvimento precisa de 'unsafe-eval'.
 *
 * Padrão conferido em node_modules/next/dist/docs/app/guides/content-security-policy.md
 * (next@16.5.0): o nonce exige renderização dinâmica, e o Next lê o nonce do
 * cabeçalho da requisição, Content-Security-Policy ou a versão Report-Only
 * (dist/server/app-render/get-script-nonce-from-header.js), 2026-12-05.
 * Ao trocar para a chave que bloqueia, o desenvolvimento local precisa de
 * 'unsafe-eval' em script-src (mesma página da documentação).
 */

/** Cabeçalho que bloqueia: produção, preview e `next start` local. */
export const CABECALHO_CSP = 'content-security-policy';

/** Cabeçalho que só relata: `next dev`. */
export const CABECALHO_CSP_OBSERVACAO = 'content-security-policy-report-only';

/**
 * Escolhe a chave da política pelo ambiente.
 *
 * @param nodeEnv - `env.NODE_ENV`, definido pelo próprio Next.
 * @returns A chave Report-Only só em desenvolvimento; a que bloqueia no resto,
 *   inclusive quando o valor falta (falha fechada).
 */
export function cabecalhoCspPara(nodeEnv: string | undefined): string {
  return nodeEnv === 'development' ? CABECALHO_CSP_OBSERVACAO : CABECALHO_CSP;
}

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
