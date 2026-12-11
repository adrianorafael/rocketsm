/**
 * Moldura das telas de entrada (spec 0018, RF-E01; quadros 33:120 e 33:164):
 * em 1280, o painel da marca à esquerda com a política de privacidade no pé;
 * abaixo de 768 px, a marca vira a faixa do topo e a política vai para o fim.
 * Sem sessão exigida aqui: cada página decide (as de senha e de segundo
 * fator exigem a sessão que lhes cabe).
 *
 * O painel do quadro traz o nome do portal e da empresa; sem sessão não há
 * portal, e `nome_empresa` não está no grant de `anon` (spec 0018,
 * divergência 4). O logotipo é `<img>` e não `next/image`, que grava estilo
 * inline (recusado pela CSP).
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { rota } from '@/lib/rotas';

export default function LayoutDeAcesso({ children }: { children: ReactNode }) {
  return (
    <div className="acesso">
      <a className="ir-para-conteudo t-rotulo-m" href="#conteudo">Ir para o conteúdo</a>
      <header className="acesso-marca">
        {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava style inline, recusado pela CSP */}
        <img src="/marca/logotipo-horizontal-negativo.svg" width={135} height={32} alt="FeedSM" />
      </header>
      <main id="conteudo" className="acesso-conteudo">
        <div className="acesso-formulario">{children}</div>
      </main>
      <footer className="acesso-rodape">
        <Link className="t-legenda link-rodape" href={rota('politica-de-privacidade')}>Política de privacidade</Link>
      </footer>
    </div>
  );
}
