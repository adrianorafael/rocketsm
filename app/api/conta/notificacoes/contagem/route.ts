/** GET: quantos avisos não lidos a pessoa da sessão tem (spec 0030, RF-CP27 e E1). */
import { contarNotificacoes } from '@/lib/casos-de-uso/conta/notificacoes';
import { rota } from '@/lib/rotas';
import { responderLeitura } from '../_comum';

export function GET(request: Request): Promise<Response> {
  return responderLeitura(request, rota('api.conta.notificacoes-contagem'), (dados) => contarNotificacoes({ dados }));
}
