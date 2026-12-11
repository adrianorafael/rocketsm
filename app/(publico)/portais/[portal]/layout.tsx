/**
 * Moldura do portal do solicitante (spec 0015, RF-T11): "Ir para o
 * conteúdo", cabeçalho, conteúdo e rodapé. `params` é uma Promise no Next 16
 * (dist/docs/app/api-reference/file-conventions/layout.md).
 */
import type { ReactNode } from 'react';
import { CabecalhoPortal, RodapePortal } from '@/components/portal/cabecalho-portal';
import { FocoNoTitulo } from '@/components/portal/foco-no-titulo';
import { sessaoDoPortal } from './_sessao';

export default async function LayoutDoPortal({ children, params }: { children: ReactNode; params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  const { moldura } = await sessaoDoPortal(portal);
  return (
    <div className="min-h-screen flex flex-col">
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      <CabecalhoPortal slug={moldura.slug} nomePortal={moldura.nomePortal} nomePessoa={moldura.nomePessoa} linhasNoCarrinho={moldura.linhasNoCarrinho} />
      <main id="conteudo" className="conteudo-portal flex-1">
        {children}
      </main>
      <RodapePortal nomePortal={moldura.nomePortal} />
      <FocoNoTitulo />
    </div>
  );
}
