/**
 * Moldura do console do atendimento (spec 0023, RF-Q04; divergência 2):
 * "Ir para o conteúdo", a navegação lateral com Atendimento e Filas (com a
 * contagem de "Do meu grupo"), "Portal" e, só para quem tem o papel
 * `administrador`, "Administração"; as iniciais e o nome da pessoa e o
 * "Sair" (POST para a ação `sair`). De 1024 a 1279 px a navegação recolhe
 * para ícones com nome acessível; abaixo de 1024 px vira a folha lateral
 * aberta pelo botão de menu da barra superior, por `<details>`, sem script
 * próprio (como a moldura do portal). A barra superior tem só o título da
 * área e o menu.
 */
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { sair } from '@/app/_acoes/autenticacao';
import { iniciais } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { LinkDaSecao } from '@/components/administracao/link-da-secao';
import { FocoNoTitulo } from '@/components/portal/foco-no-titulo';
import { Icone, type NomeDoIcone } from '@/components/ui/icone';

export type ItemDaMoldura = { href: string; rotulo: string; icone: NomeDoIcone; contagem?: ReactNode };

function Itens({ itens }: { itens: readonly ItemDaMoldura[] }) {
  return (
    <ul>
      {itens.map((i) => (
        <li key={i.href}>
          <LinkDaSecao className="item" href={i.href}>
            <Icone nome={i.icone} />
            <span className="rotulo-nav">{i.rotulo}</span>
            {i.contagem}
          </LinkDaSecao>
        </li>
      ))}
    </ul>
  );
}

function Pe({ nomePessoa }: { nomePessoa: string }) {
  return (
    <div className="pe">
      <span className="avatar avatar--m" aria-hidden="true">{iniciais(nomePessoa)}</span>
      <span className="rotulo-nav t-rotulo-p">{nomePessoa}</span>
      <form action={sair}>
        <button type="submit" className="botao-icone">
          <Icone nome="log-out" />
          <span className="visualmente-oculto">Sair do FeedSM</span>
        </button>
      </form>
    </div>
  );
}

/** A contagem de "Do meu grupo", em `Suspense`: a moldura não espera a leitura. */
export function MolduraDoAtendimento({ nomePessoa, portal, administrador, contagemDoGrupo, children }: {
  nomePessoa: string; portal: string | null; administrador: boolean; contagemDoGrupo: ReactNode; children: ReactNode;
}) {
  const itens: ItemDaMoldura[] = [
    { href: rota('atendimento'), rotulo: 'Atendimento', icone: 'inbox' },
    { href: rota('filas'), rotulo: 'Filas', icone: 'ticket', contagem: <Suspense fallback={null}>{contagemDoGrupo}</Suspense> },
    { href: rota('mudancas.calendario'), rotulo: 'Mudanças', icone: 'clock' },
    ...(portal ? [{ href: rota('portal', { portal }), rotulo: 'Portal', icone: 'folder-open' as const }] : []),
    ...(administrador ? [{ href: rota('administracao.usuarios'), rotulo: 'Administração', icone: 'settings' as const }] : []),
  ];
  return (
    <div className="atd">
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      <nav className="atd-nav" aria-label="Principal">
        <Link className="marca" href={rota('atendimento')}>
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava style inline, recusado pela CSP */}
          <img src="/marca/simbolo.svg" width={24} height={24} alt="" className="logo-claro" />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src="/marca/simbolo-negativo.svg" width={24} height={24} alt="" className="logo-escuro" />
          <span className="rotulo-nav t-titulo-4">FeedSM</span>
          <span className="visualmente-oculto">: atendimento</span>
        </Link>
        <Itens itens={itens} />
        <Pe nomePessoa={nomePessoa} />
      </nav>
      <div className="atd-area">
        <header className="atd-topo">
          <details className="atd-menu">
            <summary className="botao-icone">
              <Icone nome="menu" />
              <span className="visualmente-oculto">Menu</span>
            </summary>
            <nav className="atd-folha" aria-label="Menu">
              <Itens itens={itens} />
              <Pe nomePessoa={nomePessoa} />
            </nav>
          </details>
          <p className="t-titulo-4">Atendimento</p>
        </header>
        <main id="conteudo" className="atd-conteudo">{children}</main>
      </div>
      <FocoNoTitulo />
    </div>
  );
}
