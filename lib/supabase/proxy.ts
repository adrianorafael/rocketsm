/**
 * Cliente do Supabase do proxy.ts: renova a sessão a cada requisição (spec
 * 0003, SD-017, RN-510). Não decide autorização: só diz se há sessão e
 * entrega os cookies e cabeçalhos que a resposta precisa levar.
 *
 * Padrão da documentação oficial, https://supabase.com/docs/guides/auth/server-side/nextjs
 * (lida em 2026-12-05): o proxy chama getClaims() para renovar, passa os
 * cookies renovados aos Server Components com `request.cookies.set` e ao
 * navegador com `response.cookies.set`; quem devolver outra resposta copia os
 * cookies e os cabeçalhos de cache (`cache-control`, `expires`, `pragma`);
 * nunca confiar em getSession() no proxy; renovar em dois lugares pode
 * deslogar, porque o refresh token é de uso único. O trecho de código da
 * página não veio na leitura: a forma exata do exemplo fica "a verificar", e o
 * que vale aqui é o tipo do pacote e o proxy.ts.template da skill.
 *
 * Conferido em @supabase/ssr@0.12.7 (dist/main/types.d.ts): `setAll(cookies,
 * headers)` recebe também os cabeçalhos anti-cache, entregues só na primeira
 * gravação de cada cliente; e em next@16.5.0: `request.cookies.set` reescreve
 * o cabeçalho `cookie` da requisição (dist/compiled/@edge-runtime/cookies,
 * RequestCookies), 2026-12-05.
 */
import 'server-only';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { env } from '@/lib/env';

/** Um cookie que a resposta precisa gravar no navegador. */
export type CookieParaGravar = { name: string; value: string; options: CookieOptions };

/** O que a renovação produziu, para o proxy aplicar na resposta que escolher. */
export type SessaoRenovada = {
  /** Há sessão com assinatura válida (`sub` no claim). Não diz nada sobre papel. */
  logado: boolean;
  cookies: CookieParaGravar[];
  /** Cache-Control, Expires e Pragma quando houve gravação de cookie. */
  cabecalhos: Record<string, string>;
};

/**
 * Renova a sessão da requisição. Grava os cookies novos na própria
 * requisição, para as páginas e ações desta mesma requisição já lerem o token
 * renovado, e devolve o que a resposta precisa levar.
 *
 * @param request - A requisição recebida pelo proxy.
 * @returns Se há sessão, os cookies e os cabeçalhos a aplicar na resposta.
 */
export async function renovarSessaoNoProxy(request: NextRequest): Promise<SessaoRenovada> {
  const cookies: CookieParaGravar[] = [];
  const cabecalhos: Record<string, string> = {};
  // Um cliente por requisição (o pacote entrega os cabeçalhos de cache só na
  // primeira gravação de cada cliente).
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesParaGravar, cabecalhosDeCache) {
        for (const { name, value } of cookiesParaGravar) request.cookies.set(name, value);
        cookies.push(...cookiesParaGravar);
        Object.assign(cabecalhos, cabecalhosDeCache);
      },
    },
  });
  // Nada entre a criação do cliente e getClaims() (proxy.ts.template).
  let logado = false;
  try {
    const { data } = await supabase.auth.getClaims();
    logado = Boolean(data?.claims?.sub);
  } catch {
    // Falha de rede ou token ilegível: segue sem sessão; a página confere de novo.
    logado = false;
  }
  return { logado, cookies, cabecalhos };
}
