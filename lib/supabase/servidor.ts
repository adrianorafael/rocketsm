/**
 * Cliente do Supabase do usuário, para código de servidor (ADR 0025, item 3).
 *
 * Publishable key e cookies da sessão: o banco aplica a RLS como a pessoa. Sem
 * sessão, o papel é `anon`. Modelo: supabase-server.ts.template da skill, com o
 * nome de arquivo em português (SD-051). O cliente administrativo NÃO mora aqui:
 * vai para lib/supabase/admin.ts, que só jobs e scripts importam.
 *
 * Conferido em @supabase/ssr@0.12.7 (createServerClient com cookies getAll e
 * setAll, dist/main/createServerClient.d.ts) e next@16.5.0 (cookies() de
 * next/headers é assíncrono), 2026-12-05.
 */
import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { env } from '@/lib/env';

/**
 * Cria um cliente novo por requisição; nunca guarde em variável de módulo.
 *
 * @returns O cliente com a sessão dos cookies da requisição.
 */
export async function criarClienteServidor() {
  const loja = await cookies();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return loja.getAll();
      },
      setAll(cookiesParaGravar) {
        try {
          for (const { name, value, options } of cookiesParaGravar) loja.set(name, value, options);
        } catch {
          // Server Component não pode gravar cookie e o Next lança aqui. A
          // renovação da sessão é do proxy.ts (lib/supabase/proxy.ts, spec
          // 0003), que roda antes; Server Actions e Route Handlers gravam.
        }
      },
    },
  });
}

/**
 * Tipo do cliente do usuário, para a camada de dados receber por parâmetro.
 * Satisfaz `ClienteDeDados` de lib/dados (conferido pelo tsc).
 */
export type ClienteDoUsuario = Awaited<ReturnType<typeof criarClienteServidor>>;
