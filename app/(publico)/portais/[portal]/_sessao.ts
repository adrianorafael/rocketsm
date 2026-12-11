/**
 * Sessão e moldura do portal, uma vez por requisição (React `cache`,
 * node_modules/next/dist/docs/app/getting-started/fetching-data.md, "Reusing
 * data with React.cache"): o layout e a página chamam e o banco é lido uma
 * vez. Começa por `exigirSessao` (spec 0015, divergência 2: o visitante fica
 * para depois); slug antigo vai para o atual com 308; portal fora do alcance
 * é 404.
 */
import 'server-only';
import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { lerMoldura, type Moldura } from '@/lib/casos-de-uso/portal/telas';
import { rota } from '@/lib/rotas';
import { exigirSessao, type Sessao } from '@/lib/sessao';

export type SessaoDoPortal = { sessao: Sessao; contexto: ContextoCatalogo; moldura: Moldura };

export const sessaoDoPortal = cache(async (slug: string): Promise<SessaoDoPortal> => {
  const sessao = await exigirSessao();
  const contexto: ContextoCatalogo = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  const r = await lerMoldura(contexto, slug);
  if (!r.ok) notFound();
  if ('redirecionar' in r.valor) permanentRedirect(rota('portal', { portal: r.valor.redirecionar }));
  return { sessao, contexto, moldura: r.valor };
});
