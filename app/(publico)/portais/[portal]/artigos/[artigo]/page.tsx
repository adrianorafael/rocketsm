/**
 * TELA-021 Artigo no portal (spec 0025, RF-O13, RF-O14): coluna de leitura,
 * o HTML só de `ConteudoDoArtigo`, imagem externa como link (a CSP aceita
 * só o próprio site e o Supabase) e, ao lado, "Não resolveu?" e "Na mesma
 * categoria". Arquivado mostra o aviso (RN-729); interno, rascunho, de outro
 * portal ou inexistente vai ao não encontrado do portal.
 */
import { notFound } from 'next/navigation';
import { lerExtrasDoArtigo } from '@/lib/casos-de-uso/conhecimento/revisoes';
import { lerArtigoNoPortal } from '@/lib/casos-de-uso/portal/busca';
import { dataNoFuso, FUSO_PADRAO } from '@/lib/dominio/portal/apresentacao';
import { env } from '@/lib/env';
import { rota } from '@/lib/rotas';
import { AvaliacaoDoArtigo } from '@/components/consulta/avaliacao-do-artigo';
import { IndiceDoArtigo } from '@/components/consulta/indice-do-artigo';
import { ConteudoDoArtigo } from '@/components/portal/conteudo-do-artigo';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDoPortal } from '../../_sessao';

export default async function ArtigoDoPortal({ params }: { params: Promise<{ portal: string; artigo: string }> }) {
  const { portal, artigo } = await params;
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const origemDeImagens = new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin;
  const r = await lerArtigoNoPortal(contexto, { id: moldura.portalId, slug: moldura.slug }, artigo, origemDeImagens);
  if (!r.ok) {
    if (r.erro.codigo === 'nao_encontrado' || r.erro.codigo === 'entrada_invalida') notFound();
    throw new Error('falha ao ler o artigo do portal');
  }
  const inicio = rota('portal', { portal: moldura.slug });
  const base = rota('portal.artigos', { portal: moldura.slug });
  const relatar = rota('portal.relatar-problema', { portal: moldura.slug });
  const a = r.valor.artigo;

  if (a.situacao !== 'publicado') {
    return (
      <>
        <Migalhas itens={[{ rotulo: moldura.nomePortal, href: inicio }, { rotulo: 'Base de conhecimento', href: base }]} />
        <h1 className="t-titulo-1">Este artigo foi arquivado</h1>
        <EstadoVazio
          icone="book-open"
          titulo="O conteúdo não está mais disponível"
          texto="Procure um artigo atualizado na base de conhecimento ou relate o problema."
          acao={<BotaoLink tipo="secundario" href={base}>Ir para a base de conhecimento</BotaoLink>}
        />
      </>
    );
  }

  const atualizado = dataNoFuso(a.revisadoEm ?? a.publicadoEm, FUSO_PADRAO);
  // Spec 0035, RF-BC06: a falha da leitura extra só esconde a avaliação.
  const extras = await lerExtrasDoArtigo(contexto, a.numero).catch(() => null);
  return (
    <>
      <Migalhas itens={[{ rotulo: moldura.nomePortal, href: inicio }, { rotulo: 'Base de conhecimento', href: base }, { rotulo: a.titulo }]} />
      <div className="flex flex-col lg:flex-row items-start gap-8">
        <article className="coluna-leitura flex flex-col gap-6" aria-labelledby="titulo-do-artigo">
          <div className="flex flex-col gap-2">
            <h1 id="titulo-do-artigo" className="t-titulo-1">{a.titulo}</h1>
            <p className="t-legenda text-texto-secundario">
              {[atualizado ? `Atualizado em ${atualizado}` : null, r.valor.minutos ? `${r.valor.minutos} min de leitura` : null].filter(Boolean).join(' · ')}
            </p>
          </div>
          <ConteudoDoArtigo html={a.corpoHtml} />
          {a.erroConhecido && a.sintomasHtml ? <ConteudoDoArtigo html={a.sintomasHtml} titulo="Sintomas" /> : null}
          {a.erroConhecido && a.causaHtml ? <ConteudoDoArtigo html={a.causaHtml} titulo="Causa" /> : null}
          {a.erroConhecido && a.contornoHtml ? <ConteudoDoArtigo html={a.contornoHtml} titulo="Como contornar" /> : null}
          {extras?.ok && extras.valor ? <AvaliacaoDoArtigo numero={a.numero} inicial={extras.valor.minha} /> : null}
        </article>
        <aside className="flex flex-col gap-4 w-full lg:w-(--layout-coluna-lateral) flex-none">
          <IndiceDoArtigo indice={a.indice} />
          <section className="cartao flex flex-col gap-3 p-4" aria-labelledby="nao-resolveu">
            <h2 id="nao-resolveu" className="t-titulo-4">Não resolveu?</h2>
            <p className="t-corpo-m text-texto-secundario">Conte o que está acontecendo e a equipe de atendimento ajuda.</p>
            <BotaoLink tipo="primario" href={relatar}>Relatar um problema</BotaoLink>
          </section>
          {r.valor.relacionados.length > 0 ? (
            <section className="cartao flex flex-col gap-2 p-4" aria-labelledby="mesma-categoria">
              <h2 id="mesma-categoria" className="t-titulo-4">Na mesma categoria</h2>
              <ul className="flex flex-col">
                {r.valor.relacionados.map((o) => (
                  <li key={o.slug}><a className="link-texto" href={rota('portal.artigo', { portal: moldura.slug, artigo: o.slug })}>{o.titulo}</a></li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </>
  );
}
