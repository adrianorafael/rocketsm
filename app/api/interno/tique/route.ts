/**
 * POST /api/interno/tique: o tique dos jobs (spec 0005 RF-S10 e RF-S11,
 * SD-101). Chamado pelo Vercel Schedules (alvo `path`, vercel.json) a cada
 * minuto no Pro e a cada 15 no Hobby.
 *
 * Limite de taxa por IP (PEND-029, CTRL-009): `LIMITES.tique`, 30 em 5
 * minutos, contado ANTES da comparação do segredo, para que tentativa errada
 * também gaste o balde. Acima do limite, 429 com Retry-After e o mesmo corpo
 * neutro, sem dizer se o segredo estava certo. Se o contador não responder, a
 * rota segue para o segredo (falha aberta): o segredo continua sendo a trava,
 * e o banco fora do ar já impede o tique de fazer qualquer coisa. A chave é
 * `chaveDoIp` (IPv6 pelo /64); sem IP conhecido, o limite não se aplica e o
 * fato vai ao log (`codigo_erro: 'ip_desconhecido'`), sem o balde comum
 * `desconhecido` (spec 0022, RF-J04; PEND-220).
 *
 * Autenticação: `Authorization: Bearer <CRON_SECRET>`, comparado em tempo
 * constante (lib/seguranca/segredo.ts). Sem `CRON_SECRET` configurado, tudo
 * recebe 401 (falha fechada). O corpo nunca diz o motivo da recusa. Só POST:
 * outro método recebe 405 do próprio Next (rota sem o handler).
 *
 * A ocorrência vem no cabeçalho `ce-id` do Schedules (o mesmo nas
 * reentregas): o tique não roda duas vezes para o mesmo `ce-id`. Sem
 * cabeçalho (chamada manual do operador), roda sempre.
 *
 * Conferido em https://vercel.com/docs/schedules/handle-runs (2026-12-06):
 * o alvo `path` recebe `Authorization: Bearer <CRON_SECRET>` e o método padrão
 * é POST. A verificar no primeiro deploy de preview: a chegada de `ce-id`.
 */
import { executarTique } from '@/lib/casos-de-uso/jobs/tique';
import { limitador } from '@/lib/dados/limite';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { chaveDoIp, ipDoCliente } from '@/lib/seguranca/ip';
import { dependenciasDosJobs } from '@/lib/casos-de-uso/jobs/dependencias';
import { env } from '@/lib/env';
import { respostaJson } from '@/lib/http/respostas';
import { CABECALHO_CORRELACAO, idCorrelacaoDe, log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { segredoConfere, tokenBearer } from '@/lib/seguranca/segredo';

/** Teto do tique; o envio para de chamar o provedor 30 s antes (prazoMs). */
export const maxDuration = 120;
const PRAZO_DO_TRABALHO_MS = 90_000;

export async function POST(request: Request): Promise<Response> {
  const idCorrelacao = idCorrelacaoDe(request.headers.get(CABECALHO_CORRELACAO));
  const ROTA = rota('api.interno.tique');
  const ip = ipDoCliente(request.headers);
  let cabe = true;
  try {
    if (ip === null) log.aviso('job.tique', { id_correlacao: idCorrelacao, rota: ROTA, codigo_erro: 'ip_desconhecido' });
    else cabe = await limitador().permitir(LIMITES.tique, chaveDoIp(ip));
  } catch {
    log.aviso('job.tique', { id_correlacao: idCorrelacao, rota: ROTA, codigo_erro: 'limite_indisponivel' });
  }
  if (!cabe) {
    log.aviso('job.tique', { id_correlacao: idCorrelacao, rota: ROTA, metodo: 'POST', status: 429, ator_tipo: 'anonimo', codigo_erro: 'limite_excedido' });
    const recusa = respostaJson({ estado: 'nao_autorizado' }, 429, idCorrelacao);
    recusa.headers.set('retry-after', String(LIMITES.tique.janelaSegundos));
    return recusa;
  }
  if (!segredoConfere(tokenBearer(request.headers.get('authorization')), env.CRON_SECRET)) {
    log.aviso('job.tique', { id_correlacao: idCorrelacao, rota: ROTA, metodo: 'POST', status: 401, ator_tipo: 'anonimo', codigo_erro: 'nao_autorizado' });
    return respostaJson({ estado: 'nao_autorizado' }, 401, idCorrelacao);
  }
  try {
    const r = await executarTique(dependenciasDosJobs(), {
      chaveExecucao: request.headers.get('ce-id') ?? undefined,
      prazoMs: PRAZO_DO_TRABALHO_MS,
    });
    return respostaJson({ estado: r.status }, r.status === 'erro' ? 500 : 200, idCorrelacao);
  } catch (erro) {
    log.erro('job.tique', { id_correlacao: idCorrelacao, rota: ROTA, status: 500, ator_tipo: 'sistema', codigo_erro: 'falha_do_tique', pilha: pilhaSemMensagem(erro) });
    return respostaJson({ estado: 'erro' }, 500, idCorrelacao);
  }
}
