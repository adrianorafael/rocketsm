/** A moldura das telas da conta e da central de aprovações (`_sessao.ts`). */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MolduraDoAtendimento } from '@/components/atendimento/moldura';
import { Sino } from '@/components/conta/sino';
import { MenuDaConta } from '@/components/conta/menu-da-conta';
import { CabecalhoPortal, RodapePortal } from '@/components/portal/cabecalho-portal';
import { FocoNoTitulo } from '@/components/portal/foco-no-titulo';
import { rota } from '@/lib/rotas';
import { ContagemDoGrupo } from '../(atendimento)/_contagem';
import { sessaoDaConta } from './_sessao';

export async function MolduraDaConta({ children }: { children: ReactNode }) {
  const { moldura, console: doConsole, nomeDaPessoa } = await sessaoDaConta();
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
      ) : (
        <header className="cabecalho-portal">
          <Link className="marca" href={rota('perfil')}>
            {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava style inline, recusado pela CSP */}
            <img src="/marca/simbolo.svg" width={24} height={24} alt="" className="logo-claro" />
            {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
            <img src="/marca/simbolo-negativo.svg" width={24} height={24} alt="" className="logo-escuro" />
            <span className="visualmente-oculto">FeedSM</span>
          </Link>
          <div className="acoes"><Sino /><MenuDaConta nomePessoa={nomeDaPessoa} /></div>
        </header>
      )}
      <main id="conteudo" className="conteudo-portal flex-1">
        {children}
      </main>
      {moldura ? <RodapePortal nomePortal={moldura.nomePortal} /> : null}
      <FocoNoTitulo />
    </div>
  );
}
