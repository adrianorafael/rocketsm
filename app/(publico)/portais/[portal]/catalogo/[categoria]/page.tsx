/**
 * TELA-013 Catálogo por categoria (Figma 38:2397; spec 0015, RF-T06). O
 * segmento é o id da categoria (divergência 1). Carregando e erro vêm do
 * segmento do portal (loading.tsx); erro no error.tsx deste segmento
 * (quadro 56:9322); vazio aqui (quadro 56:9174).
 */
import { notFound } from 'next/navigation';
import { lerCategoria } from '@/lib/casos-de-uso/portal/telas';
import { textoDeServicos } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { CartaoItem } from '@/components/portal/cartoes';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { BotaoLink } from '@/components/ui/botao';
import { sessaoDoPortal } from '../../_sessao';

export default async function CatalogoPorCategoria({ params }: { params: Promise<{ portal: string; categoria: string }> }) {
  const { portal, categoria } = await params;
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const r = await lerCategoria(contexto, moldura.portalId, categoria);
  if (!r.ok) notFound();
  const { categoria: c, itens } = r.valor;
  const inicio = rota('portal', { portal: moldura.slug });
  return (
    <>
      <Migalhas itens={[{ rotulo: moldura.nomePortal, href: inicio }, { rotulo: 'Catálogo', href: `${inicio}#categorias` }, { rotulo: c.nome }]} />
      <div className="flex flex-col gap-2">
        <h1 className="t-titulo-1">{c.nome}</h1>
        <p className="t-corpo-g text-texto-secundario">{[c.descricao, `${textoDeServicos(c.quantidade)}.`].filter(Boolean).join(' ')}</p>
      </div>
      <h2 id="servicos-categoria" className="visualmente-oculto">Serviços da categoria</h2>
      {itens.length === 0 ? (
        <EstadoVazio
          icone="inbox"
          titulo="Nenhum serviço desta categoria está disponível para você"
          texto={`Os serviços de ${c.nome} dependem da sua área. Veja as outras categorias ou relate o que você precisa.`}
          acao={(
            <div className="flex flex-wrap justify-center gap-3 pilha-estreita">
              <BotaoLink tipo="secundario" href={`${inicio}#categorias`}>Ver todas as categorias</BotaoLink>
              {/* Spec 0025, RF-O02: o vazio aponta para o relato. */}
              <BotaoLink tipo="terciario" href={rota('portal.relatar-problema', { portal: moldura.slug })}>Relatar um problema</BotaoLink>
            </div>
          )}
        />
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" aria-labelledby="servicos-categoria">
          {itens.map((i) => (
            <CartaoItem key={i.id} href={rota('portal.item', { portal: moldura.slug, item: String(i.id) })} nome={i.nome} descricao={i.descricaoCurta} />
          ))}
        </ul>
      )}
    </>
  );
}
