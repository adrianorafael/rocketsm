/** Moldura da central de aprovações (spec 0028): a do console para quem atende, a do portal para os demais (`_sessao.ts`). */
import type { ReactNode } from 'react';
import { MolduraDoAtendimento } from '@/components/atendimento/moldura';
import { CabecalhoPortal, RodapePortal } from '@/components/portal/cabecalho-portal';
import { FocoNoTitulo } from '@/components/portal/foco-no-titulo';
import { ContagemDoGrupo } from '../../(atendimento)/_contagem';
import { sessaoDasAprovacoes } from './_sessao';

export default async function LayoutDasAprovacoes({ children }: { children: ReactNode }) {
  const { moldura, console: doConsole } = await sessaoDasAprovacoes();
  if (doConsole) {
    return (
      <MolduraDoAtendimento nomePessoa={doConsole.nomePessoa} portal={doConsole.portal} administrador={doConsole.administrador} configuracaoDeMudancas={doConsole.configuracaoDeMudancas} contagemDoGrupo={<ContagemDoGrupo />}>
        {children}
      </MolduraDoAtendimento>
    );
  }
  return (
    <div className="min-h-screen flex flex-col">
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      {moldura ? (
        <CabecalhoPortal slug={moldura.slug} nomePortal={moldura.nomePortal} nomePessoa={moldura.nomePessoa} linhasNoCarrinho={moldura.linhasNoCarrinho} comAprovacoes />
      ) : null}
      <main id="conteudo" className="conteudo-portal flex-1">
        {children}
      </main>
      {moldura ? <RodapePortal nomePortal={moldura.nomePortal} /> : null}
      <FocoNoTitulo />
    </div>
  );
}
