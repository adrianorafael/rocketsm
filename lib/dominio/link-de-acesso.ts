/**
 * O link do e-mail de convite e de senha montado pelo FeedSM (spec 0019,
 * RF-G01; ADR 0044; spec 0020, RF-H03).
 *
 * O link nunca é o `action_link` do Auth (que passa pelo `/verify` num GET e
 * volta com a sessão no fragmento): é `<destino>?token_hash=<hash>&type=<tipo>`,
 * com o `properties.hashed_token` do `generateLink` (conferido em
 * `GenerateLinkProperties`, @supabase/auth-js 2.120.0, lib/types.d.ts), e o
 * destino é `/confirmar-acesso`, que troca o hash por sessão só no POST.
 *
 * Usado por `lib/supabase/admin.ts` (etapa `contas` do tique) e por
 * `scripts/seed.ts` (primeiro administrador). O seed roda direto no Node:
 * este módulo não importa nada.
 */

/** Os dois tipos de link que `/confirmar-acesso` aceita com `token_hash`. */
export type TipoDoLinkDeAcesso = 'invite' | 'recovery';

/** Formato aceito do `hashed_token` (hexadecimal no Auth; folga para base64url). */
export const FORMATO_DO_HASH = /^[A-Za-z0-9._-]{1,512}$/;

/**
 * Monta o link a partir do `hashed_token`.
 *
 * @param destino - URL absoluta de `/confirmar-acesso` (`urlAbsoluta(site, rota('confirmar-acesso'))`).
 * @param hash - `properties.hashed_token` devolvido pelo `generateLink`.
 * @param tipo - `invite` ou `recovery`.
 * @returns O link, ou null quando o hash falta ou foge do formato (quem chama falha fechado).
 */
export function linkDeAcesso(destino: string, hash: string | null | undefined, tipo: TipoDoLinkDeAcesso): string | null {
  if (!hash || !FORMATO_DO_HASH.test(hash)) return null;
  return `${destino}?token_hash=${hash}&type=${tipo}`;
}
