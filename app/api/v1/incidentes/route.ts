/**
 * POST /api/v1/incidentes: cria um incidente (RF-I04) (spec 0006). Fina: o pedido vai para executarNaApi
 * (lib/casos-de-uso/integracoes/api.ts), que confere credencial, escopo,
 * limite e corpo.
 */
import { atenderApi } from '@/lib/http/api-v1';
import { ROTAS } from '@/lib/rotas';

export async function POST(request: Request): Promise<Response> {
  return atenderApi(request, 'criarIncidente', ROTAS['api.v1.incidentes']);
}
