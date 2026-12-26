/**
 * A sessão e a moldura das telas da conta e da central de aprovações (spec
 * 0028, RF-RA01; spec 0030, RF-CP01). Quem atende (os papéis do console) usa
 * a moldura do console; os demais, a do portal de entrada; quem não alcança
 * portal nenhum, um cabeçalho mínimo, sempre com "Sair". O papel vem de
 * `sessao.autorizacao`: `sessaoDoAtendimento()` daria 403 a quem não atende,
 * então nunca é chamada para essa pessoa. Uma leitura por requisição
 * (`React.cache`).
 */
import { cache } from 'react';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { lerMoldura, lerPortalDeEntrada, type Moldura } from '@/lib/casos-de-uso/portal/telas';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { leAConfiguracao } from '@/lib/dominio/mudancas/papeis';
import { exigirSessao } from '@/lib/sessao';

export type MolduraDoConsole = { nomePessoa: string; portal: string | null; administrador: boolean; configuracaoDeMudancas: boolean };

export type SessaoDaConta = {
  contexto: ContextoCatalogo; moldura: Moldura | null; console: MolduraDoConsole | null;
  /** Nome para o menu de conta quando não há portal nem console. */
  nomeDaPessoa: string; atende: boolean; fuso: string | null;
};

export const sessaoDaConta = cache(async (): Promise<SessaoDaConta> => {
  const sessao = await exigirSessao();
  const contexto: ContextoCatalogo = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  const [slug, fuso] = await Promise.all([lerPortalDeEntrada(contexto), contexto.dados.portal.lerFusoDaPessoa(contexto.usuarioId)]);
  const atende = temPapelDeAtendimento(sessao.autorizacao.papeis);
  const lerNome = async () => (await contexto.dados.portal.lerNomeDaPessoa(contexto.usuarioId).catch(() => null)) ?? '';
  if (atende) {
    const nomePessoa = await lerNome();
    const administrador = sessao.autorizacao.papeis.includes('administrador');
    return {
      contexto, fuso, atende, moldura: null, nomeDaPessoa: nomePessoa,
      console: { nomePessoa, portal: slug, administrador, configuracaoDeMudancas: leAConfiguracao(sessao.autorizacao.papeis) },
    };
  }
  const r = slug === null ? null : await lerMoldura(contexto, slug);
  const moldura = r && r.ok && !('redirecionar' in r.valor) ? r.valor : null;
  return { contexto, fuso, atende, console: null, moldura, nomeDaPessoa: moldura ? moldura.nomePessoa : await lerNome() };
});
