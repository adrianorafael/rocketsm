/**
 * Moldura do console do atendimento (spec 0023, RF-Q01 e RF-Q04). Confere o
 * papel por `sessaoDoAtendimento` (a página confere de novo, pela mesma
 * chamada em cache). Sem `loading.tsx` aqui nem acima (CT-Q07).
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { MolduraDoAtendimento } from '@/components/atendimento/moldura';
import { lerPortalDeEntrada } from '@/lib/casos-de-uso/portal/telas';
import { resumoDoAtendimento, sessaoDoAtendimento } from './_sessao';

export const metadata: Metadata = { robots: { index: false, follow: false } };

async function ContagemDoGrupo() {
  const resumo = await resumoDoAtendimento();
  if (!resumo || resumo.do_meu_grupo === 0) return null;
  const n = resumo.do_meu_grupo > 1000 ? '1000+' : String(resumo.do_meu_grupo);
  return (
    <span className="contagem">
      {n}
      <span className="visualmente-oculto"> registros do meu grupo</span>
    </span>
  );
}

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
    >
      {children}
    </MolduraDoAtendimento>
  );
}
