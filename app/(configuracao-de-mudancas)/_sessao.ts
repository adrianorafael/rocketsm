/**
 * Sessão da configuração de mudanças (spec 0027, RF-PB22), uma vez por
 * requisição: quem atende e o administrador; sem um deles, o 403 de
 * `exigirPapel`. A página chama `sessaoDaConfiguracao()` ANTES de ler
 * `searchParams`, e nenhum `loading.tsx` existe acima daqui.
 */
import 'server-only';
import { cache } from 'react';
import { PAPEIS_DA_CONFIGURACAO } from '@/lib/dominio/mudancas/papeis';
import { exigirPapel, type Sessao } from '@/lib/sessao';

export type SessaoDaConfiguracao = { sessao: Sessao; nomePessoa: string };

export const sessaoDaConfiguracao = cache(async (): Promise<SessaoDaConfiguracao> => {
  const sessao = await exigirPapel(PAPEIS_DA_CONFIGURACAO);
  const nomePessoa = (await sessao.dados.portal.lerNomeDaPessoa(sessao.usuarioId).catch(() => null)) ?? '';
  return { sessao, nomePessoa };
});
