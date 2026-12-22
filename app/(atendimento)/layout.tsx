/**
 * Moldura do console do atendimento (spec 0023, RF-Q01 e RF-Q04). Confere o
 * papel por `sessaoDoAtendimento` (a página confere de novo, pela mesma
 * chamada em cache). Sem `loading.tsx` aqui nem acima (CT-Q07).
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { MolduraDoAtendimento } from '@/components/atendimento/moldura';
import { lerPortalDeEntrada } from '@/lib/casos-de-uso/portal/telas';
import { leAConfiguracao } from '@/lib/dominio/mudancas/papeis';
import { ContagemDoGrupo } from './_contagem';
import { sessaoDoAtendimento } from './_sessao';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LayoutDoAtendimento({ children }: { children: ReactNode }) {
  const { sessao, nomePessoa } = await sessaoDoAtendimento();
  const portal = await lerPortalDeEntrada({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId })
    .catch(() => null);
  return (
    <MolduraDoAtendimento
      nomePessoa={nomePessoa}
      portal={portal}
      administrador={sessao.autorizacao.papeis.includes('administrador')}
      contagemDoGrupo={<ContagemDoGrupo />}
      configuracaoDeMudancas={leAConfiguracao(sessao.autorizacao.papeis)}
    >
      {children}
    </MolduraDoAtendimento>
  );
}
