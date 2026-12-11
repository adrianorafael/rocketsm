/**
 * TELA-010 Início do portal (Figma 38:813; spec 0015, RF-T05). Avisos,
 * busca, itens e artigos em destaque ficam fora (seção 3 da spec).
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
        {/* Sem "Relatar um problema" nem Conhecimento na moldura (desvio 2), o subtítulo fala só do catálogo (achado 12). */}
        <p className="t-corpo-g secundario">Peça um serviço do catálogo.</p>
      </section>
      <ul className="grid grid-cols-1 gap-4" aria-label="Ações rápidas">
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
