/**
 * CabecalhoPortal (protótipo base.mjs, cabecalhoPortal): marca, navegação,
 * carrinho com a contagem de linhas e o avatar. Abaixo de 768 px, a
 * navegação vai para a gaveta de um `<details>` (sem script próprio).
 *
 * Desde a spec 0025 (RF-O01): o campo "Buscar no portal" (GET para a
 * TELA-012), que vai para a gaveta abaixo de 768 px, e "Conhecimento" na
 * navegação. Feed e o menu do perfil continuam fora. Os logotipos são `<img>` e não `next/image`, porque este grava
 * `style="color:transparent"` e a CSP de estilo recusa atributo de estilo.
 */
import Link from 'next/link';
import { iniciais } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { Sino } from '@/components/conta/sino';
import { Icone } from '@/components/ui/icone';
import { NavegacaoPortal } from './navegacao-portal';

/** Campo "Buscar no portal" (RF-O01): formulário GET, sem script; o rótulo só para o leitor de tela. */
function BuscaDoPortal({ slug, id }: { slug: string; id: string }) {
  return (
    <form method="get" action={rota('portal.buscar', { portal: slug })} role="search" className="busca busca-portal" aria-label="Buscar no portal">
      <label className="visualmente-oculto" htmlFor={id}>Buscar no portal</label>
      <input id={id} name="termo" type="search" className="controle" placeholder="Buscar no portal" maxLength={200} data-busca-do-portal />
      <button type="submit" className="botao-icone"><Icone nome="search" /><span className="visualmente-oculto">Buscar</span></button>
    </form>
  );
}

export function CabecalhoPortal({ slug, nomePortal, nomePessoa, linhasNoCarrinho, comAprovacoes = false }: {
  slug: string; nomePortal: string; nomePessoa: string; linhasNoCarrinho: number;
  /** Há aprovação esperando ou já decidida pela pessoa (spec 0028, RF-RA11). */
  comAprovacoes?: boolean;
}) {
  const rotuloCarrinho = linhasNoCarrinho > 0 ? `Carrinho, ${linhasNoCarrinho} ${linhasNoCarrinho === 1 ? 'linha' : 'linhas'}` : 'Carrinho, vazio';
  return (
    <header className="cabecalho-portal">
      <details className="menu-portal">
        <summary className="botao-icone"><Icone nome="menu" tamanho={24} /><span className="visualmente-oculto">Menu</span></summary>
        <div className="gaveta">
          <BuscaDoPortal slug={slug} id="busca-portal-gaveta" />
          <nav aria-label="Principal no celular"><NavegacaoPortal slug={slug} comAprovacoes={comAprovacoes} /></nav>
        </div>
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
      <nav className="nav-portal" aria-label="Principal"><NavegacaoPortal slug={slug} comAprovacoes={comAprovacoes} /></nav>
      <div className="busca-area"><BuscaDoPortal slug={slug} id="busca-portal" /></div>
      <div className="acoes">
        <Sino />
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
