/**
 * Sessão da base de conhecimento (spec 0029, RF-CO01), uma vez por
 * requisição: quem atende, o administrador e o auditor. Sem um deles, o 403
 * de `exigirPapel`. Toda página do grupo chama `sessaoDaBase()` ANTES de ler
 * `params` ou `searchParams`, e nenhum `loading.tsx` existe acima daqui.
 */
import 'server-only';
import { cache } from 'react';
import { PAPEIS_DA_BASE } from '@/lib/dominio/conhecimento/telas';
import { lerArtigo } from '@/lib/casos-de-uso/conhecimento/leitura';
import { env } from '@/lib/env';
import type { ContextoConhecimento } from '@/lib/casos-de-uso/conhecimento/artigos';
import { exigirPapel, type Sessao } from '@/lib/sessao';

export type SessaoDaBase = { sessao: Sessao; contexto: ContextoConhecimento; nomePessoa: string };

export const sessaoDaBase = cache(async (): Promise<SessaoDaBase> => {
  const sessao = await exigirPapel(PAPEIS_DA_BASE);
  const contexto: ContextoConhecimento = { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() };
  const nomePessoa = (await sessao.dados.portal.lerNomeDaPessoa(sessao.usuarioId).catch(() => null)) ?? '';
  return { sessao, contexto, nomePessoa };
});

/**
 * O artigo pelo número canônico, uma leitura por requisição
 * (`generateMetadata` e a página), com imagem externa como link (C7). Null
 * quando a pessoa não o vê ou ele não existe: as duas dão o mesmo 404.
 */
export const artigoDaBase = cache(async (numero: string) => {
  const { contexto } = await sessaoDaBase();
  const r = await lerArtigo(contexto, { numero }, { imagensExternas: 'link', origemDeImagens: new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin });
  if (r.ok) return r.valor;
  if (r.erro.codigo === 'nao_encontrado' || r.erro.codigo === 'entrada_invalida') return null;
  throw new Error('falha ao ler o artigo');
});
