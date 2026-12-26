/**
 * Cliente do Supabase sem cookies nem persistência, para conferir a senha
 * atual antes de trocá-la (spec 0030, RF-CP20). Usa a chave publishable: não
 * passa da RLS e não toca a sessão de quem pediu. Só o módulo de acesso a
 * dados o monta.
 *
 * Conferido em @supabase/supabase-js@2.120.0 (dist/index.d.mts,
 * `auth.persistSession`, `autoRefreshToken`, `detectSessionInUrl`).
 */
import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import type { ClienteAuth } from '@/lib/dados/autenticacao';

export function criarClienteDescartavel(): ClienteAuth {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }) as unknown as ClienteAuth;
}
