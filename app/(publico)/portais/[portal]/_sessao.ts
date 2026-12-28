/**
 * Sessão e moldura do portal, uma vez por requisição (React `cache`,
 * node_modules/next/dist/docs/app/getting-started/fetching-data.md, "Reusing
 * data with React.cache"): o layout e a página chamam e o banco é lido uma
 * vez. Começa por `exigirSessao` (spec 0015, divergência 2: o visitante fica
 * para depois); slug antigo vai para o atual com 308; portal fora do alcance
 * é 404. Desde a spec 0025, lê também se há lote de demonstração ativo.
 */
import 'server-only';
import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { lerMoldura, type Moldura } from '@/lib/casos-de-uso/portal/telas';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { exigirSessao, type Sessao } from '@/lib/sessao';

export type SessaoDoPortal = { sessao: Sessao; contexto: ContextoCatalogo; moldura: Moldura; demonstracao: boolean; comAprovacoes: boolean };

/**
 * Há lote de demonstração ativo (spec 0025, RF-O03, TELA-036). A faixa é só
 * informativa: a leitura que falha não derruba a página, vai ao log.
 */
export async function emDemonstracao(contexto: ContextoCatalogo): Promise<boolean> {
  try {
    return await contexto.dados.portal.modoDemonstracaoAtivo();
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.aviso('portal.demonstracao_indisponivel', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia' });
    return false;
  }
}

/**
 * O link "Aprovações" do cabeçalho (spec 0028, RF-RA11): só com pendência ou
 * decisão passada. Atalho: a leitura que falha o esconde e vai ao log.
 */
async function temAprovacoes(contexto: ContextoCatalogo): Promise<boolean> {
  try {
    // Só a existência (PEND-553): contar percorria o histórico inteiro.
    return await contexto.dados.aprovacoes.tem();
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.aviso('portal.aprovacoes_indisponiveis', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia' });
    return false;
  }
}

export const sessaoDoPortal = cache(async (slug: string): Promise<SessaoDoPortal> => {
  const sessao = await exigirSessao();
  const contexto: ContextoCatalogo = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
  const r = await lerMoldura(contexto, slug);
  if (!r.ok) notFound();
  if ('redirecionar' in r.valor) permanentRedirect(rota('portal', { portal: r.valor.redirecionar }));
  const [demonstracao, comAprovacoes] = await Promise.all([emDemonstracao(contexto), temAprovacoes(contexto)]);
  return { sessao, contexto, moldura: r.valor, demonstracao, comAprovacoes };
});
