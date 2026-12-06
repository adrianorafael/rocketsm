/**
 * GET /api/v1/incidentes/[numero]: consulta um incidente (RF-I06) (spec 0006). Fina: o pedido vai para executarNaApi
 * (lib/casos-de-uso/integracoes/api.ts), que confere credencial, escopo,
 * limite e corpo.
 */
import { atenderApi } from '@/lib/http/api-v1';
import { ROTAS } from '@/lib/rotas';

export async function GET(request: Request, { params }: { params: Promise<{ numero: string }> }): Promise<Response> {
  const { numero } = await params;
  return atenderApi(request, 'consultarIncidente', ROTAS['api.v1.incidente'], numero);
}
