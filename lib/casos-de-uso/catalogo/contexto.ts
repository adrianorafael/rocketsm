/**
 * Contexto dos casos de uso de catálogo, carrinho, requisições e aprovações
 * (spec 0007, SD-006): o acesso a dados ligado ao cliente da sessão, o id de
 * correlação, o relógio e quem age. O caso de uso nunca lê sessão.
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';

export type ContextoCatalogo = Pick<ContextoExecucao, 'dados' | 'idCorrelacao' | 'agora'> & {
  /** A pessoa da sessão (`exigirSessao`), que pede, decide ou cancela. */
  usuarioId: string;
};
