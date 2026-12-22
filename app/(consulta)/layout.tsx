/**
 * Moldura da base de conhecimento (spec 0029, RF-CO01 e RF-CO02): a moldura
 * do console, com a marca levando à base para quem não atende. Só quem tem
 * papel de atendimento vê "Atendimento", "Filas" e a contagem (a contagem
 * lê a sessão do atendimento, que os outros não têm). Sem `loading.tsx`
 * aqui nem acima: o 403 e o 404 saem antes do primeiro byte.
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ContagemDoGrupo } from '@/app/(atendimento)/_contagem';
import { itensDoConsole, MolduraDoConsole } from '@/components/atendimento/moldura';
import { lerPortalDeEntrada } from '@/lib/casos-de-uso/portal/telas';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { leAConfiguracao } from '@/lib/dominio/mudancas/papeis';
import { rota } from '@/lib/rotas';
import { sessaoDaBase } from './_sessao';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LayoutDaBase({ children }: { children: ReactNode }) {
  const { sessao, nomePessoa } = await sessaoDaBase();
  const atendimento = temPapelDeAtendimento(sessao.autorizacao.papeis);
  const portal = await lerPortalDeEntrada({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId })
    .catch(() => null);
  return (
    <MolduraDoConsole
      nomePessoa={nomePessoa}
      area={atendimento ? 'atendimento' : 'base de conhecimento'}
      titulo="Conhecimento"
      marca={atendimento ? rota('atendimento') : rota('conhecimento')}
      busca={{ atendimento, administrador: sessao.autorizacao.papeis.includes('administrador') }}
      itens={itensDoConsole({
        atendimento, portal, administrador: sessao.autorizacao.papeis.includes('administrador'),
        configuracaoDeMudancas: leAConfiguracao(sessao.autorizacao.papeis),
        contagemDoGrupo: atendimento ? <ContagemDoGrupo /> : null,
      })}
    >
      {children}
    </MolduraDoConsole>
  );
}
