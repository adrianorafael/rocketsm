/**
 * Moldura reduzida da administração (spec 0021, RF-D03; divergência 1): a
 * `NavLateral` recolhida com a marca, o único item "Administração", as
 * iniciais e o "Sair" (POST para a ação `sair`); a subnavegação só com o
 * que existe (a lista de `secoes.ts`). Abaixo de 768 px, a
 * subnavegação vira a seleção "Seção da administração" no topo do conteúdo
 * (`SecaoEstreita`). Sem barra superior (parecer da Designer).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { sair } from '@/app/_acoes/autenticacao';
import { iniciais } from '@/lib/dominio/administracao/apresentacao';
import { rota } from '@/lib/rotas';
import { FocoNoTitulo } from '@/components/portal/foco-no-titulo';
import { Icone } from '@/components/ui/icone';
import { LinkDaSecao } from './link-da-secao';
import { ProvedorDeReautenticacao } from './reautenticacao';
import { SecaoEstreita } from './secao-estreita';
import { SECOES_DA_ADMINISTRACAO } from './secoes';

export function MolduraDaAdministracao({ nomePessoa, children }: { nomePessoa: string; children: ReactNode }) {
  const inicio = rota('administracao');
  return (
    <div className="adm">
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      <nav className="adm-nav" aria-label="Principal">
        <Link className="item" href={inicio}>
          <span className="visualmente-oculto">FeedSM: administração</span>
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava style inline, recusado pela CSP */}
          <img src="/marca/simbolo.svg" width={24} height={24} alt="" className="logo-claro" />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src="/marca/simbolo-negativo.svg" width={24} height={24} alt="" className="logo-escuro" />
        </Link>
        <ul>
          <li>
            <LinkDaSecao className="item" href={inicio}>
              <Icone nome="settings" />
              <span className="visualmente-oculto">Administração</span>
            </LinkDaSecao>
          </li>
        </ul>
        <div className="pe">
          <Link className="pe-conta" href={rota('perfil')}>
            <span className="avatar avatar--m" aria-hidden="true">{iniciais(nomePessoa)}</span>
            <span className="visualmente-oculto">Meu perfil</span>
          </Link>
          <form action={sair}>
            <button type="submit" className="botao-icone">
              <Icone nome="log-out" />
              <span className="visualmente-oculto">Sair do FeedSM</span>
            </button>
          </form>
        </div>
      </nav>
      <nav className="adm-sub" aria-label="Administração">
        <p className="t-titulo-4">Administração</p>
        {SECOES_DA_ADMINISTRACAO.map((secao) => (
          <div className="grupo-sub" key={secao.titulo}>
            <p className="t-rotulo-p text-texto-secundario">{secao.titulo}</p>
            {secao.itens.map((i) => (
              <LinkDaSecao key={i.rota} className="item-sub" href={rota(i.rota)} exato={i.exato}>
                <Icone nome={i.icone} tamanho={16} />
                {i.rotulo}
              </LinkDaSecao>
            ))}
          </div>
        ))}
      </nav>
      <main id="conteudo" className="adm-conteudo">
        <SecaoEstreita />
        {/* Um diálogo "Confirme que é você" só, para a tela inteira (R020B-02). */}
        <ProvedorDeReautenticacao>{children}</ProvedorDeReautenticacao>
      </main>
      <FocoNoTitulo />
    </div>
  );
}
