/**
 * Peças da busca (TELA-012) e da base de conhecimento (TELA-020, TELA-021)
 * do portal (spec 0025). Componentes de servidor: os links levam o estado
 * na URL (`termo`, `tipo`, `categoria`, `pagina`), sem script.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icone } from '@/components/ui/icone';
import { Esqueleto } from '@/components/ui/esqueleto';

/** URL com os parâmetros não vazios, na ordem dada; só a `pagina` 1 é omitida (o assunto de id 1 fica). */
export function comParametros(base: string, parametros: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(parametros)) if (v !== null && v !== undefined && v !== '' && !(k === 'pagina' && v === 1)) q.set(k, String(v));
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

/**
 * Paginação numerada em 1280 e "Carregar mais" abaixo de 768 px (RF-O12):
 * o CSS escolhe uma das duas; sem script, as duas são links com `pagina`.
 */
export function PaginacaoPorLink({ pagina, paginas, href }: { pagina: number; paginas: number; href: (p: number) => string }) {
  if (paginas <= 1) return null;
  const numeros = Array.from({ length: paginas }, (_, i) => i + 1).filter((p) => p === 1 || p === paginas || Math.abs(p - pagina) <= 2);
  return (
    <>
      <nav className="paginacao paginacao-larga" aria-label="Paginação">
        {pagina > 1 ? <Link className="botao botao--secundario" href={href(pagina - 1)}><Icone nome="chevron-left" />Anterior</Link> : null}
        {numeros.map((p, i) => (
          <span key={p} className="contents">
            {i > 0 && p - (numeros[i - 1] as number) > 1 ? <span aria-hidden="true">...</span> : null}
            <Link className="numero" href={href(p)} aria-current={p === pagina ? 'page' : undefined}>
              <span className="visualmente-oculto">Página </span>{p}
            </Link>
          </span>
        ))}
        {pagina < paginas ? <Link className="botao botao--secundario" href={href(pagina + 1)}>Próxima<Icone nome="chevron-right" /></Link> : null}
      </nav>
      {pagina < paginas ? (
        <nav className="paginacao paginacao-estreita" aria-label="Paginação no celular">
          <Link className="botao botao--secundario w-full" href={href(pagina + 1)}>Carregar mais</Link>
        </nav>
      ) : null}
    </>
  );
}

/** Uma linha de resultado: o tipo em texto, o nome como link e a descrição. */
export function LinhaDeResultado({ tipo, href, titulo, texto, extra }: { tipo: string; href: string; titulo: string; texto: string | null; extra?: ReactNode }) {
  return (
    <li className="cartao cartao-p flex flex-col gap-1">
      <span className="t-legenda text-texto-secundario">{tipo}</span>
      <Link className="t-titulo-4 text-texto-link link-resultado" href={href}>{titulo}</Link>
      {texto ? <p className="t-corpo-m text-texto-secundario">{texto}</p> : null}
      {extra}
    </li>
  );
}

/** Título fixo da base, também no carregamento (o foco vai ao `h1` fora do esqueleto). */
export function TituloDaBase() {
  return <h1 className="t-titulo-1">Base de conhecimento</h1>;
}

/** Carregamento da busca e da base: título fixo dentro do esqueleto (RF-O06, RF-O27). */
export function CarregandoComTitulo({ titulo, rotulo }: { titulo: ReactNode; rotulo: string }) {
  return <Esqueleto cabecalho={titulo} rotulo={rotulo} rotuloVisivel />;
}
