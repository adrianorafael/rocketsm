/**
 * Moldura da TELA-129 (spec 0027, RF-PB22): a do console; quem não atende (o
 * administrador) não lê a fila. O layout não se redesenha na navegação do
 * cliente, então a página faz a própria guarda.
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ContagemDoGrupo } from '@/app/(atendimento)/_contagem';
import { itensDoConsole, MolduraDoConsole } from '@/components/atendimento/moldura';
import { lerPortalDeEntrada } from '@/lib/casos-de-uso/portal/telas';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { leAConfiguracao } from '@/lib/dominio/mudancas/papeis';
import { rota } from '@/lib/rotas';
import { sessaoDaConfiguracao } from './_sessao';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LayoutDaConfiguracao({ children }: { children: ReactNode }) {
  const { sessao, nomePessoa } = await sessaoDaConfiguracao();
  const papeis = sessao.autorizacao.papeis;
  const atendimento = temPapelDeAtendimento(papeis);
  const administrador = papeis.includes('administrador');
  const portal = await lerPortalDeEntrada({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId })
    .catch(() => null);
  return (
    <MolduraDoConsole
      nomePessoa={nomePessoa} area={atendimento ? 'atendimento' : 'mudanças'} titulo="Mudanças"
      marca={atendimento ? rota('atendimento') : rota('mudancas.configuracao')} busca={{ atendimento, administrador }}
      itens={itensDoConsole({
        atendimento, portal, administrador, configuracaoDeMudancas: leAConfiguracao(papeis),
        contagemDoGrupo: atendimento ? <ContagemDoGrupo /> : null,
      })}
    >
      {children}
    </MolduraDoConsole>
  );
}
