/**
 * GET /api/v1/registros/[numero]/status: estado do registro (RF-I09) (spec 0006). Fina: o pedido vai para executarNaApi
 * (lib/casos-de-uso/integracoes/api.ts), que confere credencial, escopo,
 * limite e corpo.
 */
import { atenderApi } from '@/lib/http/api-v1';
import { ROTAS } from '@/lib/rotas';

export async function GET(request: Request, { params }: { params: Promise<{ numero: string }> }): Promise<Response> {
  const { numero } = await params;
  return atenderApi(request, 'consultarStatus', ROTAS['api.v1.registro.status'], numero);
}
