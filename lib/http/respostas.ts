/**
 * Respostas HTTP das rotas da aplicação (SD-011, SD-081). Sem detalhe técnico
 * no corpo: mensagem do Postgres, nome de tabela e pilha ficam só no log.
 */
import { CABECALHO_CORRELACAO } from '@/lib/observabilidade/correlacao';

/**
 * Resposta JSON sem cache, com o id de correlação no cabeçalho.
 *
 * @param corpo - Objeto serializável; nunca dado vindo de exceção.
 * @param status - Código HTTP.
 * @param idCorrelacao - Id da requisição (SD-081).
 * @returns A Response pronta.
 */
export function respostaJson(corpo: unknown, status: number, idCorrelacao: string): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      [CABECALHO_CORRELACAO]: idCorrelacao,
    },
  });
}
