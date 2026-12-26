/**
 * Moldura reduzida da administração (spec 0021, RF-D03; divergência 1): a
 * `NavLateral` recolhida com a marca, o único item "Administração", as
 * iniciais e o "Sair" (POST para a ação `sair`); a subnavegação só com o
 * que existe ("Pessoas e acessos", "Operação" e "Controle"). Abaixo de 768 px, a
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

export function MolduraDaAdministracao({ nomePessoa, children }: { nomePessoa: string; children: ReactNode }) {
  const usuarios = rota('administracao.usuarios');
  const goLive = rota('administracao.go-live');
  const privacidade = rota('administracao.privacidade');
  return (
    <div className="adm">
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      <nav className="adm-nav" aria-label="Principal">
        <Link className="item" href={usuarios}>
          <span className="visualmente-oculto">FeedSM: administração</span>
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava style inline, recusado pela CSP */}
          <img src="/marca/simbolo.svg" width={24} height={24} alt="" className="logo-claro" />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src="/marca/simbolo-negativo.svg" width={24} height={24} alt="" className="logo-escuro" />
        </Link>
        <ul>
          <li>
            <LinkDaSecao className="item" href={usuarios}>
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
        <div className="grupo-sub">
          <p className="t-rotulo-p text-texto-secundario">Pessoas e acessos</p>
          <LinkDaSecao className="item-sub" href={usuarios}>
            <Icone nome="users" tamanho={16} />
            Usuários
          </LinkDaSecao>
        </div>
        <div className="grupo-sub">
          <p className="t-rotulo-p text-texto-secundario">Operação</p>
          <LinkDaSecao className="item-sub" href={goLive}>
            <Icone nome="circle-check" tamanho={16} />
            Checklist de go-live
          </LinkDaSecao>
        </div>
        <div className="grupo-sub">
          <p className="t-rotulo-p text-texto-secundario">Controle</p>
          <LinkDaSecao className="item-sub" href={privacidade}>
            <Icone nome="shield-check" tamanho={16} />
            Privacidade e retenção
          </LinkDaSecao>
        </div>
      </nav>
      <main id="conteudo" className="adm-conteudo">
        <SecaoEstreita
          secoes={[
            { destino: usuarios, rotulo: 'Usuários' },
            { destino: goLive, rotulo: 'Checklist de go-live' },
            { destino: privacidade, rotulo: 'Privacidade e retenção' },
          ]}
        />
        {/* Um diálogo "Confirme que é você" só, para a tela inteira (R020B-02). */}
        <ProvedorDeReautenticacao>{children}</ProvedorDeReautenticacao>
      </main>
      <FocoNoTitulo />
    </div>
  );
}
