/**
 * POST /api/v1/webhooks/entrada/[identificador]: entrega de alerta de uma
 * origem (spec 0006 RF-I12 a RF-I19). Fina: o pedido vai para
 * receberEntrega (lib/casos-de-uso/integracoes/webhook.ts). Token só no
 * cabeçalho (`Authorization: Bearer` ou `X-FeedSM-Token`); na query, 401.
 * Sem cookie, sem CORS (RN-552). Só POST: outro método recebe 405 do Next.
 */
import { dependenciasDaIntegracao } from '@/lib/casos-de-uso/integracoes/dependencias';
import { receberEntrega } from '@/lib/casos-de-uso/integracoes/webhook';
import { credencialNaQuery, lerCorpoJson, respostaHttp, TETO_DO_WEBHOOK } from '@/lib/http/integracao';
import { CABECALHO_CORRELACAO, idCorrelacaoDe } from '@/lib/observabilidade';
import { ROTAS } from '@/lib/rotas';
import { ipDoCliente } from '@/lib/seguranca/ip';

export async function POST(request: Request, { params }: { params: Promise<{ identificador: string }> }): Promise<Response> {
  const { identificador } = await params;
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const r = await receberEntrega(dependenciasDaIntegracao(), {
    idCorrelacao, rota: ROTAS['api.v1.webhook'], identificador,
    autorizacao: request.headers.get('authorization'),
    tokenCabecalho: request.headers.get('x-feedsm-token'),
    credencialNaQuery: credencialNaQuery(request.url),
    ip: ipDoCliente(request.headers),
    corpo: await lerCorpoJson(request, TETO_DO_WEBHOOK),
  });
  return respostaHttp(r, idCorrelacao);
}
