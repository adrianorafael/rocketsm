/**
 * POST /api/interno/tique: o tique dos jobs (spec 0005 RF-S10 e RF-S11,
 * SD-101). Chamado pelo Vercel Schedules (alvo `path`, vercel.json) a cada
 * minuto no Pro e a cada 15 no Hobby.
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
