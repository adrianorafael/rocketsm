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
 *
 * Desde a spec 0029 (RF-CO02) a base de conhecimento usa a mesma moldura:
 * "Conhecimento" entra na navegação, e a área de consulta passa a marca,
 * os itens e o título dela (`MolduraDoConsole`).
 */
import Link from 'next/link';
import { Sino } from '@/components/conta/sino';
import { Suspense, type ReactNode } from 'react';
import { sair } from '@/app/_acoes/autenticacao';
import { BuscaGlobal } from '@/components/consulta/busca-global';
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
      <Link className="pe-conta" href={rota('perfil')}>
        <span className="avatar avatar--m" aria-hidden="true">{iniciais(nomePessoa)}</span>
        <span className="rotulo-nav t-rotulo-p">{nomePessoa}</span>
        <span className="visualmente-oculto">Meu perfil</span>
      </Link>
      <form action={sair}>
        <button type="submit" className="botao-icone">
          <Icone nome="log-out" />
          <span className="visualmente-oculto">Sair do FeedSM</span>
        </button>
      </form>
    </div>
  );
}

/**
 * Os itens da navegação. Só quem tem papel de atendimento vê "Atendimento",
 * "Filas" e a contagem; a contagem, em `Suspense`, não faz a moldura esperar
 * a leitura.
 */
export function itensDoConsole({ atendimento, portal, administrador, contagemDoGrupo, configuracaoDeMudancas = false }: {
  atendimento: boolean; portal: string | null; administrador: boolean; contagemDoGrupo?: ReactNode;
  /** Gestor de mudanças e administrador (spec 0027). */
  configuracaoDeMudancas?: boolean;
}): ItemDaMoldura[] {
  return [
    ...(atendimento
      ? [
        { href: rota('atendimento'), rotulo: 'Atendimento', icone: 'inbox' as const },
        { href: rota('filas'), rotulo: 'Filas', icone: 'ticket' as const, contagem: <Suspense fallback={null}>{contagemDoGrupo}</Suspense> },
        { href: rota('mudancas.calendario'), rotulo: 'Mudanças', icone: 'clock' as const },
      ]
      : []),
    ...(configuracaoDeMudancas
      ? [{ href: rota('mudancas.configuracao'), rotulo: 'Configuração de mudanças', icone: 'settings' as const }]
      : []),
    { href: rota('conhecimento'), rotulo: 'Conhecimento', icone: 'book-open' },
    ...(portal ? [{ href: rota('portal', { portal }), rotulo: 'Portal', icone: 'folder-open' as const }] : []),
    ...(administrador ? [{ href: rota('administracao.usuarios'), rotulo: 'Administração', icone: 'settings' as const }] : []),
  ];
}

export function MolduraDoConsole({ nomePessoa, itens, marca, area, titulo, busca, children }: {
  nomePessoa: string; itens: readonly ItemDaMoldura[]; marca: string; area: string; titulo: string;
  /** Quem vê a busca global (spec 0029): abrir registro e abrir ficha mudam com o papel. */
  busca: { atendimento: boolean; administrador: boolean }; children: ReactNode;
}) {
  return (
    <div className="atd">
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      <nav className="atd-nav" aria-label="Principal">
        <Link className="marca" href={marca}>
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava style inline, recusado pela CSP */}
          <img src="/marca/simbolo.svg" width={24} height={24} alt="" className="logo-claro" />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src="/marca/simbolo-negativo.svg" width={24} height={24} alt="" className="logo-escuro" />
          <span className="rotulo-nav t-titulo-4">FeedSM</span>
          <span className="visualmente-oculto">: {area}</span>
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
          <p className="t-titulo-4">{titulo}</p>
          <BuscaGlobal {...busca} />
          <Sino />
        </header>
        <main id="conteudo" className="atd-conteudo">{children}</main>
      </div>
      <FocoNoTitulo />
    </div>
  );
}

export function MolduraDoAtendimento({ nomePessoa, portal, administrador, contagemDoGrupo, configuracaoDeMudancas, children }: {
  nomePessoa: string; portal: string | null; administrador: boolean; contagemDoGrupo: ReactNode; configuracaoDeMudancas: boolean; children: ReactNode;
}) {
  return (
    <MolduraDoConsole
      nomePessoa={nomePessoa} area="atendimento" titulo="Atendimento" marca={rota('atendimento')}
      itens={itensDoConsole({ atendimento: true, portal, administrador, contagemDoGrupo, configuracaoDeMudancas })}
      busca={{ atendimento: true, administrador }}
    >
      {children}
    </MolduraDoConsole>
  );
}
