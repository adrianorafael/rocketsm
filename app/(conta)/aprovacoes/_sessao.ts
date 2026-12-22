/**
 * A sessão e a moldura da central de aprovações (spec 0028, RF-RA01). Sem a
 * moldura do console (spec 0023, ainda não integrada), todos usam a do
 * portal de entrada; quem não alcança portal nenhum vê só o conteúdo.
 * Uma leitura por requisição (`React.cache`).
 */
import { cache } from 'react';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { lerMoldura, lerPortalDeEntrada, type Moldura } from '@/lib/casos-de-uso/portal/telas';
import { exigirSessao } from '@/lib/sessao';

export type SessaoDasAprovacoes = { contexto: ContextoCatalogo; moldura: Moldura | null; fuso: string | null };

export const sessaoDasAprovacoes = cache(async (): Promise<SessaoDasAprovacoes> => {
  const sessao = await exigirSessao();
  const contexto: ContextoCatalogo = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  const [slug, fuso] = await Promise.all([lerPortalDeEntrada(contexto), contexto.dados.portal.lerFusoDaPessoa(contexto.usuarioId)]);
  const r = slug === null ? null : await lerMoldura(contexto, slug);
  return { contexto, fuso, moldura: r && r.ok && !('redirecionar' in r.valor) ? r.valor : null };
});
