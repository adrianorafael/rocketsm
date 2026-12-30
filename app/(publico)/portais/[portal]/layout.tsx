/**
 * Moldura do portal do solicitante (spec 0015, RF-T11): "Ir para o
 * conteúdo", a faixa de demonstração (spec 0025), cabeçalho, conteúdo e
 * rodapé. `params` é uma Promise no Next 16
 * (dist/docs/app/api-reference/file-conventions/layout.md).
 */
import type { ReactNode } from 'react';
import { CabecalhoPortal, RodapePortal } from '@/components/portal/cabecalho-portal';
import { FocoNoTitulo } from '@/components/portal/foco-no-titulo';
import { AtalhoDaBusca } from '@/components/portal/atalho-da-busca';
import { Icone } from '@/components/ui/icone';
import { rota } from '@/lib/rotas';
import { sessaoDoPortal } from './_sessao';

export default async function LayoutDoPortal({ children, params }: { children: ReactNode; params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  const { moldura, demonstracao, comAprovacoes } = await sessaoDoPortal(portal);
  return (
    <div className="min-h-screen flex flex-col" data-marca={moldura.corDaMarca ? '' : undefined}>
      {/* Spec 0032, seção 17 (C8): a cor da marca por folha da mesma origem, só no tema claro e só sob [data-marca]. */}
      {moldura.corDaMarca ? <link rel="stylesheet" href={`${rota('estilos.marca')}?cor=${moldura.corDaMarca.slice(1)}`} precedence="marca" /> : null}
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      {/* TELA-036 (spec 0025, RF-O03): fixa, sem fechar, empurra o conteúdo em vez de cobrir o foco. */}
      {demonstracao ? <div role="region" aria-label="Aviso da instalação"><p className="faixa-demo"><Icone nome="info" tamanho={16} />Instalação com dados de demonstração</p></div> : null}
      <CabecalhoPortal slug={moldura.slug} nomePortal={moldura.nomePortal} nomePessoa={moldura.nomePessoa} linhasNoCarrinho={moldura.linhasNoCarrinho} comAprovacoes={comAprovacoes} />
      <main id="conteudo" className="conteudo-portal flex-1">
        {children}
      </main>
      <RodapePortal nomePortal={moldura.nomePortal} />
      <FocoNoTitulo />
      <AtalhoDaBusca />
    </div>
  );
}
