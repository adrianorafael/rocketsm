/**
 * Acesso a dados (ADR 0025, SD-006): a implementação concreta única de
 * lib/dados, ligada ao cliente que a porta de entrada escolheu. Cada módulo
 * entra aqui com as funções que os casos de uso usam.
 */
import 'server-only';
import { lerSaude, type ClienteComRpc } from './saude';

/**
 * Liga as funções de dados a um cliente.
 *
 * @param cliente - Cliente do usuário (ou anon) de lib/supabase/servidor.ts.
 * @returns O objeto `dados` do ContextoExecucao.
 */
export function criarAcessoDados(cliente: ClienteComRpc) {
  return {
    saude: {
      ler: (sinal: AbortSignal) => lerSaude(cliente, sinal),
    },
  };
}

export type AcessoDados = ReturnType<typeof criarAcessoDados>;
