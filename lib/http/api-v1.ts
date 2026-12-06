/**
 * O miolo comum das rotas da API v1 (spec 0006): monta o pedido a partir da
 * requisição, chama o caso de uso e devolve a `Response`. As rotas só dizem
 * a operação e o número.
 */
import 'server-only';
import { executarNaApi } from '@/lib/casos-de-uso/integracoes/api';
import { dependenciasDaIntegracao } from '@/lib/casos-de-uso/integracoes/dependencias';
import type { OperacaoDaApi } from '@/lib/dominio/integracoes/escopos';
import { CABECALHO_CORRELACAO, idCorrelacaoDe } from '@/lib/observabilidade';
import { ipDoCliente } from '@/lib/seguranca/ip';
import { credencialNaQuery, lerCorpoJson, respostaHttp, TETO_DA_API } from './integracao';

/**
 * Atende uma operação da API.
 *
 * @param rotaDoLog - Caminho modelo da rota, de `ROTAS` (sem o número).
 */
export async function atenderApi(request: Request, operacao: OperacaoDaApi, rotaDoLog: string, numero?: string): Promise<Response> {
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const escrita = request.method === 'POST';
  const r = await executarNaApi(dependenciasDaIntegracao(), {
    operacao, idCorrelacao, rota: rotaDoLog, metodo: request.method,
    autorizacao: request.headers.get('authorization'),
    credencialNaQuery: credencialNaQuery(request.url),
    ip: ipDoCliente(request.headers),
    numero,
    corpo: escrita ? await lerCorpoJson(request, TETO_DA_API) : undefined,
    chaveIdempotencia: request.headers.get('idempotency-key'),
  });
  return respostaHttp(r, idCorrelacao);
}
