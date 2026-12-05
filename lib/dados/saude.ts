/**
 * Acesso a dados da verificação de saúde (ADR 0025): chama a RPC
 * `public.saude()` com o cliente do usuário (anon na rota pública).
 *
 * A RPC devolve uma linha com três booleanos; para anon só `banco_ok` vem
 * preenchido (REV-027). O retorno é conferido por Zod: dado do banco também é
 * entrada (R6). Sem tipo gerado ainda (types/banco.ts fica para `npm run
 * db:tipos`, spec 0002), por isso a validação em tempo de execução.
 *
 * Conferido em @supabase/postgrest-js (abortSignal(signal: AbortSignal): this,
 * dist/index.d.cts l.1477), 2026-12-05.
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import type { LeituraDeSaude } from '@/lib/dominio/saude';

const LinhaDeSaude = z.object({ banco_ok: z.boolean().nullable() });
const RespostaDeSaude = z.array(LinhaDeSaude).max(1);

/** O mínimo do cliente que esta função usa: facilita o teste sem rede. */
export type ClienteComRpc = {
  rpc: (nome: 'saude') => {
    abortSignal: (sinal: AbortSignal) => PromiseLike<{ data: unknown; error: unknown }>;
  };
};

/**
 * Lê `public.saude()`.
 *
 * @param cliente - Cliente do usuário (lib/supabase/servidor.ts).
 * @param sinal - Sinal que aborta a chamada no tempo limite.
 * @returns Só `banco_ok`; os outros campos da RPC são descartados aqui.
 * @throws FalhaDeDependencia quando o banco não respondeu, respondeu com erro
 *   ou devolveu um formato inesperado. A mensagem do banco não sai daqui.
 */
export async function lerSaude(cliente: ClienteComRpc, sinal: AbortSignal): Promise<LeituraDeSaude> {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.rpc('saude').abortSignal(sinal);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (resposta.error) throw new FalhaDeDependencia('banco', resposta.error);
  const r = RespostaDeSaude.safeParse(resposta.data);
  if (!r.success) throw new FalhaDeDependencia('banco', r.error);
  const linha = r.data[0];
  return linha ? { banco_ok: linha.banco_ok } : null;
}
