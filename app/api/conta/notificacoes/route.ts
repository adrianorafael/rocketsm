/** GET: os avisos mais recentes que a pessoa vê (spec 0030, RF-CP28 e E1). Não marca nada. */
import { listarNotificacoes } from '@/lib/casos-de-uso/conta/notificacoes';
import { rota } from '@/lib/rotas';
import { responderLeitura } from './_comum';

export function GET(request: Request): Promise<Response> {
  return responderLeitura(request, rota('api.conta.notificacoes'), (dados) => listarNotificacoes({ dados }));
}
