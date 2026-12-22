/** Moldura da central de aprovações (spec 0028): a do portal de entrada (ver `_sessao.ts`). */
import type { ReactNode } from 'react';
import { CabecalhoPortal, RodapePortal } from '@/components/portal/cabecalho-portal';
import { FocoNoTitulo } from '@/components/portal/foco-no-titulo';
import { sessaoDasAprovacoes } from './_sessao';

export default async function LayoutDasAprovacoes({ children }: { children: ReactNode }) {
  const { moldura } = await sessaoDasAprovacoes();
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
