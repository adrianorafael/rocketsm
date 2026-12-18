/**
 * Sessão da administração, uma vez por requisição (spec 0021, RF-D01): o
 * layout e a página chamam, e a conferência, a leitura de
 * `minha_autorizacao()` e a trilha do acesso negado acontecem uma vez
 * (React `cache`, node_modules/next/dist/docs/app/getting-started/fetching-data.md,
 * "Reusing data with React.cache"). Sem o papel `administrador`, o 404 de
 * `app/not-found.tsx` (RN-532); o auditor também (divergência 3). Nenhum
 * `loading.tsx` existe acima daqui (CT-D12): o 404 sai antes do primeiro byte.
 */
import 'server-only';
import { cache } from 'react';
import type { ContextoAdministracao } from '@/lib/casos-de-uso/administracao/pessoas';
import { exigirAdministracao, type Sessao } from '@/lib/sessao';

/** `nomePessoa`: as iniciais do pé da moldura. */
export type SessaoDaAdministracao = { sessao: Sessao; contexto: ContextoAdministracao; nomePessoa: string };

export const sessaoDaAdministracao = cache(async (): Promise<SessaoDaAdministracao> => {
  const sessao = await exigirAdministracao(['administrador']);
  const contexto: ContextoAdministracao = {
    dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId,
    papeis: sessao.autorizacao.papeis, segundoFatorEm: sessao.segundoFatorEm,
  };
  const nomePessoa = (await sessao.dados.portal.lerNomeDaPessoa(sessao.usuarioId).catch(() => null)) ?? '';
  return { sessao, contexto, nomePessoa };
});
