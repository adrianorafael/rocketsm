/**
 * CabecalhoPortal (protótipo base.mjs, cabecalhoPortal): marca, navegação,
 * carrinho com a contagem de linhas e o avatar. Abaixo de 768 px, a
 * navegação vai para a gaveta de um `<details>` (sem script próprio).
 *
 * Fora desta spec (seção 3): busca (TELA-012), Conhecimento, feed e o menu
 * do perfil. Os logotipos são `<img>` e não `next/image`, porque este grava
 * `style="color:transparent"` e a CSP de estilo recusa atributo de estilo.
 */
import Link from 'next/link';
import { iniciais } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { Icone } from '@/components/ui/icone';
import { NavegacaoPortal } from './navegacao-portal';

export function CabecalhoPortal({ slug, nomePortal, nomePessoa, linhasNoCarrinho }: {
  slug: string; nomePortal: string; nomePessoa: string; linhasNoCarrinho: number;
}) {
  const rotuloCarrinho = linhasNoCarrinho > 0 ? `Carrinho, ${linhasNoCarrinho} ${linhasNoCarrinho === 1 ? 'linha' : 'linhas'}` : 'Carrinho, vazio';
  return (
    <header className="cabecalho-portal">
      <details className="menu-portal">
        <summary className="botao-icone"><Icone nome="menu" tamanho={24} /><span className="visualmente-oculto">Menu</span></summary>
        <nav className="gaveta" aria-label="Principal no celular"><NavegacaoPortal slug={slug} /></nav>
      </details>
      <Link className="marca" href={rota('portal', { portal: slug })}>
        <span className="visualmente-oculto">{`FeedSM, ${nomePortal}: início`}</span>
        <span className="marca-completa" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava style inline, recusado pela CSP */}
          <img src="/marca/logotipo-horizontal.svg" width={101} height={24} alt="" className="logo-claro" />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src="/marca/logotipo-horizontal-negativo.svg" width={101} height={24} alt="" className="logo-escuro" />
        </span>
        <span className="marca-compacta" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src="/marca/simbolo.svg" width={24} height={24} alt="" className="logo-claro" />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src="/marca/simbolo-negativo.svg" width={24} height={24} alt="" className="logo-escuro" />
          <span className="t-rotulo-m">SM</span>
        </span>
        <span className="separador" aria-hidden="true" />
        <span className="t-rotulo-m text-texto-secundario nome-portal" aria-hidden="true">{nomePortal}</span>
      </Link>
      <nav className="nav-portal" aria-label="Principal"><NavegacaoPortal slug={slug} /></nav>
      <div className="busca-area" />
      <div className="acoes">
        <Link className="botao-icone" href={rota('portal.carrinho', { portal: slug })} aria-label={rotuloCarrinho}>
          <Icone nome="shopping-cart" />
          {linhasNoCarrinho > 0 ? <span className="contagem" aria-hidden="true">{linhasNoCarrinho}</span> : null}
        </Link>
        <span className="avatar avatar--m" title={nomePessoa}>
          <span aria-hidden="true">{iniciais(nomePessoa)}</span>
          <span className="visualmente-oculto">{`Conectado como ${nomePessoa}`}</span>
        </span>
      </div>
    </header>
  );
}

/**
 * Rodapé (RF-T11; quadros do portal): o nome do portal e o link da política
 * de privacidade (RNF-046, PEND-162). O quadro mostra também o nome da
 * empresa ("Central de TI, Aurora Alimentos"), que nenhuma leitura de hoje
 * traz (spec 0015, desvio 17).
 */
export function RodapePortal({ nomePortal }: { nomePortal: string }) {
  return (
    <footer className="rodape-portal">
      <p className="t-legenda text-texto-secundario">{nomePortal}</p>
      <Link className="t-legenda link-rodape" href={rota('politica-de-privacidade')}>Política de privacidade</Link>
    </footer>
  );
}
