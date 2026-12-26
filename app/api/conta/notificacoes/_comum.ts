/**
 * O que as duas leituras do sino têm em comum (spec 0030, E1): só GET, sem
 * marcar nada e sem redirecionar. 401 sem sessão válida, 403 nas outras
 * recusas do banco e 503 quando ele falha, sempre com o corpo vazio, e
 * `Cache-Control: private, no-store`.
 */
import { criarAcessoDados } from '@/lib/dados';
import { codigoDaFalha } from '@/lib/dados/notificacoes-do-app';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { respostaJson } from '@/lib/http/respostas';
import { CABECALHO_CORRELACAO, idCorrelacaoDe, log, pilhaSemMensagem } from '@/lib/observabilidade';
import { criarClienteServidor } from '@/lib/supabase/servidor';

function semCorpo(status: number, idCorrelacao: string): Response {
  return new Response(null, { status, headers: { 'cache-control': 'private, no-store', [CABECALHO_CORRELACAO]: idCorrelacao } });
}

export async function responderLeitura(
  request: Request,
  rota: string,
  ler: (dados: ReturnType<typeof criarAcessoDados>) => Promise<unknown>,
): Promise<Response> {
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const dados = criarAcessoDados(await criarClienteServidor());
  if ((await dados.autenticacao.lerIdentidade()) === null) return semCorpo(401, idCorrelacao);
  try {
    const resposta = respostaJson(await ler(dados), 200, idCorrelacao);
    resposta.headers.set('cache-control', 'private, no-store');
    return resposta;
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    if (codigoDaFalha(erro) === '42501') return semCorpo(403, idCorrelacao);
    log.erro('conta.notificacoes_falhou', { id_correlacao: idCorrelacao, rota, metodo: 'GET', status: 503, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return semCorpo(503, idCorrelacao);
  }
}
