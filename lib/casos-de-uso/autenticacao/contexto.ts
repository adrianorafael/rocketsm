/**
 * Contexto dos casos de uso de autenticação (spec 0003): o acesso a dados já
 * ligado ao cliente da sessão, o id de correlação e o IP declarado pela porta
 * (lib/seguranca/ip.ts). O caso de uso nunca lê cabeçalho nem cookie (SD-006).
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';

export type ContextoAutenticacao = Pick<ContextoExecucao, 'dados' | 'idCorrelacao'> & { ip: string | null };

/** Metadados de auditoria a partir do contexto. */
export function metadados(contexto: ContextoAutenticacao) {
  return { ip: contexto.ip, idCorrelacao: contexto.idCorrelacao };
}
