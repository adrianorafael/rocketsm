/**
 * O único arquivo que injeta HTML no portal e no console (spec 0025, RF-O13,
 * CT-O07; spec 0024).
 * Recebe só `HtmlSeguro`, o tipo marcado que `renderizarMarkdown` cria com
 * escape completo; nenhuma página passa `corpo` cru.
 */
import { renderizarNota, type HtmlSeguro } from '@/lib/dominio/conhecimento/markdown';

export function ConteudoDoArtigo({ html, titulo }: { html: HtmlSeguro; titulo?: string }) {
  return (
    <section className="flex flex-col gap-3" aria-label={titulo}>
      {titulo ? <h2 className="t-titulo-3">{titulo}</h2> : null}
      <div className="conteudo-artigo" dangerouslySetInnerHTML={{ __html: html }} />
    </section>
  );
}

/** Nota formatada (spec 0024): converte o texto aqui, pelo mesmo módulo. */
export function NotaFormatada({ texto }: { texto: string }) {
  return <div className="conteudo-artigo" dangerouslySetInnerHTML={{ __html: renderizarNota(texto) }} />;
}
