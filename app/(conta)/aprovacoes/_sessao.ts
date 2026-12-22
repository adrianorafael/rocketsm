/**
 * A sessão e a moldura da central de aprovações (spec 0028, RF-RA01). Quem
 * atende (os papéis do console) usa a moldura do console; os demais, a do
 * portal de entrada; quem não alcança portal nenhum vê só o conteúdo. O papel
 * vem de `sessao.autorizacao`: `sessaoDoAtendimento()` daria 403 a quem não
 * atende, então nunca é chamada para essa pessoa.
 * Uma leitura por requisição (`React.cache`).
 */
import { cache } from 'react';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { lerMoldura, lerPortalDeEntrada, type Moldura } from '@/lib/casos-de-uso/portal/telas';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { leAConfiguracao } from '@/lib/dominio/mudancas/papeis';
import { exigirSessao } from '@/lib/sessao';

export type MolduraDoConsole = { nomePessoa: string; portal: string | null; administrador: boolean; configuracaoDeMudancas: boolean };

export type SessaoDasAprovacoes = { contexto: ContextoCatalogo; moldura: Moldura | null; console: MolduraDoConsole | null; fuso: string | null };

export const sessaoDasAprovacoes = cache(async (): Promise<SessaoDasAprovacoes> => {
  const sessao = await exigirSessao();
  const contexto: ContextoCatalogo = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  const [slug, fuso] = await Promise.all([lerPortalDeEntrada(contexto), contexto.dados.portal.lerFusoDaPessoa(contexto.usuarioId)]);
  if (temPapelDeAtendimento(sessao.autorizacao.papeis)) {
    const nomePessoa = (await contexto.dados.portal.lerNomeDaPessoa(contexto.usuarioId).catch(() => null)) ?? '';
    const administrador = sessao.autorizacao.papeis.includes('administrador');
    return { contexto, fuso, moldura: null, console: { nomePessoa, portal: slug, administrador, configuracaoDeMudancas: leAConfiguracao(sessao.autorizacao.papeis) } };
  }
  const r = slug === null ? null : await lerMoldura(contexto, slug);
  return { contexto, fuso, console: null, moldura: r && r.ok && !('redirecionar' in r.valor) ? r.valor : null };
});
