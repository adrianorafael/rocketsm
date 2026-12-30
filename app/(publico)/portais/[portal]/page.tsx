/**
 * TELA-010 Início do portal (Figma 38:813; spec 0015, RF-T05). Desde a spec
 * 0025, a ação rápida "Relatar um problema" (RF-O02). Avisos, itens e
 * artigos em destaque ficam fora.
 */
import Link from 'next/link';
import { lerInicio } from '@/lib/casos-de-uso/portal/telas';
import { primeiroNome } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { CartaoCategoria } from '@/components/portal/cartoes';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Icone } from '@/components/ui/icone';
import { sessaoDoPortal } from './_sessao';

export default async function InicioDoPortal({ params }: { params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const categorias = await lerInicio(contexto, moldura.portalId);
  const nome = primeiroNome(moldura.nomePessoa);
  return (
    <>
      <section className="boas-vindas" aria-labelledby="ola">
        <h1 id="ola" className="t-titulo-1">{nome ? `Olá, ${nome}. Como podemos ajudar?` : 'Olá. Como podemos ajudar?'}</h1>
        {/* Spec 0032, seção 17: o texto de boas-vindas do portal, como texto puro. */}
        <p className="t-corpo-g secundario whitespace-pre-line">{moldura.textoBoasVindas ?? 'Peça um serviço do catálogo ou relate um problema.'}</p>
      </section>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-label="Ações rápidas">
        <li>
          <Link href="#categorias" className="cartao cartao-p flex items-center gap-4 no-underline text-texto-primario hover:bg-superficie-hover">
            <Icone nome="shopping-cart" tamanho={24} />
            <span className="flex flex-col gap-0.5 flex-1 min-w-0">
              <span className="t-titulo-4">Pedir um serviço</span>
              <span className="t-corpo-m text-texto-secundario">Acessos, equipamentos, programas e outros pedidos do catálogo.</span>
            </span>
            <Icone nome="chevron-right" />
          </Link>
        </li>
        <li>
          {/* Spec 0025, RF-O02: a ação rápida volta com a TELA-019. */}
          <Link href={rota('portal.relatar-problema', { portal: moldura.slug })} className="cartao cartao-p flex items-center gap-4 no-underline text-texto-primario hover:bg-superficie-hover">
            <Icone nome="triangle-alert" tamanho={24} />
            <span className="flex flex-col gap-0.5 flex-1 min-w-0">
              <span className="t-titulo-4">Relatar um problema</span>
              <span className="t-corpo-m text-texto-secundario">Algo parou de funcionar? Conte o que está acontecendo.</span>
            </span>
            <Icone nome="chevron-right" />
          </Link>
        </li>
      </ul>
      <section className="flex flex-col gap-4" aria-labelledby="categorias">
        <h2 id="categorias" className="t-titulo-2 scroll-mt-4">Categorias</h2>
        {categorias.length === 0 ? (
          <EstadoVazio icone="folder-open" titulo="Nenhum serviço disponível neste portal" texto="Quando o catálogo tiver serviços para você, eles aparecem aqui." />
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {categorias.map((c) => (
              <CartaoCategoria key={c.id} href={rota('portal.categoria', { portal: moldura.slug, categoria: String(c.id) })} nome={c.nome} quantidade={c.quantidade} icone={c.icone} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
