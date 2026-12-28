/**
 * Sessão do console do atendimento, uma vez por requisição (spec 0023,
 * RF-Q01): o layout e a página chamam, e a conferência do papel e a leitura
 * de `minha_autorizacao()` acontecem uma vez (React `cache`,
 * node_modules/next/dist/docs/app/getting-started/fetching-data.md, "Reusing
 * data with React.cache"). Sem um dos três papéis de atendimento, o 403 de
 * `exigirPapel` (`forbidden()`, RF-Q02). Nenhum `loading.tsx` existe acima
 * daqui (CT-Q07): o 403 e o 404 saem antes do primeiro byte.
 *
 * Toda página do grupo chama `sessaoDoAtendimento()` ANTES de ler `params`
 * ou `searchParams`.
 */
import 'server-only';
import { cache } from 'react';
import { lerResumo, type ContextoDoAtendimento } from '@/lib/casos-de-uso/atendimento/fila';
import { lerRegistroDoAtendimento } from '@/lib/casos-de-uso/atendimento/registro';
import { PAPEIS_DO_ATENDIMENTO } from '@/lib/dominio/atendimento/papeis';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { PAPEIS_DO_PEDIDO_EM_NOME } from '@/lib/dominio/requisicoes/em-nome';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirPapel, type Sessao } from '@/lib/sessao';

/** `nomePessoa`: o título da TELA-100 e as iniciais da moldura. */
export type SessaoDoAtendimento = { sessao: Sessao; contexto: ContextoDoAtendimento; nomePessoa: string };

export const sessaoDoAtendimento = cache(async (): Promise<SessaoDoAtendimento> => {
  const sessao = await exigirPapel(PAPEIS_DO_ATENDIMENTO);
  const contexto: ContextoDoAtendimento = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() };
  const nomePessoa = (await sessao.dados.portal.lerNomeDaPessoa(sessao.usuarioId).catch(() => null)) ?? '';
  return { sessao, contexto, nomePessoa };
});

/** "Registrar pedido" na fila (PEND-622): só os papéis da TELA-118; o 403 dela continua para os demais. */
export function registraPedido(sessao: Sessao): boolean {
  return sessao.autorizacao.papeis.some((p) => PAPEIS_DO_PEDIDO_EM_NOME.includes(p));
}

/**
 * As contagens do console, uma leitura por requisição (a moldura e a
 * TELA-100). Null quando a leitura falha: cada lugar mostra o seu erro.
 */
export const resumoDoAtendimento = cache(async () => {
  const { contexto } = await sessaoDoAtendimento();
  try {
    const r = await lerResumo(contexto);
    return r.ok ? r.valor : null;
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.resumo_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return null;
  }
});

/**
 * O registro pelo número canônico, uma leitura por requisição
 * (`generateMetadata` e a página). Null quando a pessoa não o vê (404).
 * A falha do banco sobe para o `error.tsx` do segmento.
 */
export const registroDoAtendimento = cache(async (numero: string) => {
  const { contexto } = await sessaoDoAtendimento();
  return lerRegistroDoAtendimento(contexto, numero);
});

/** A parte do RITM (spec 0028), uma leitura por requisição. Null quando a pessoa não o atende (404). */
export const ritmDoAtendimento = cache(async (numero: string) => {
  const { sessao } = await sessaoDoAtendimento();
  return sessao.dados.atendimento.lerRitm(numero);
});
