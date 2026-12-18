/**
 * Paginação da TELA-202 (spec 0021, RF-D08): "Mostrando a a b de n
 * usuários", "Anterior" e "Próxima" (sem link nas pontas) e os números com
 * reticências, cada um como link com a busca atual.
 */
import Link from 'next/link';
import { buscaDosFiltros, mostrando, paginasParaMostrar, totalDePaginas, type FiltrosDaLista } from '@/lib/dominio/administracao/apresentacao';
import { Icone } from '@/components/ui/icone';

export function Paginacao({ filtros, total, base }: { filtros: FiltrosDaLista; total: number; base: string }) {
  const ultima = totalDePaginas(total);
  const atual = Math.min(filtros.pagina, ultima);
  const href = (p: number) => `${base}${buscaDosFiltros(filtros, p)}`;
  return (
    <nav className="paginacao justify-between" aria-label="Páginas de usuários">
      <p className="t-corpo-m text-texto-secundario">{mostrando(atual, total)}</p>
      <div className="flex items-center gap-1 flex-wrap">
        {atual > 1 ? (
          <Link className="botao botao--terciario" href={href(atual - 1)}><Icone nome="chevron-left" /><span>Anterior</span></Link>
        ) : (
          <span className="botao botao--terciario" aria-disabled="true"><Icone nome="chevron-left" /><span>Anterior</span></span>
        )}
        {paginasParaMostrar(atual, ultima).map((p, i) => (p === 'reticencias'
          ? <span key={`r${i}`} className="numero" aria-hidden="true">…</span>
          : (
            <Link key={p} className="numero" href={href(p)} aria-current={p === atual ? 'page' : undefined}>
              <span className="visualmente-oculto">Página </span>{p}
            </Link>
          )))}
        {atual < ultima ? (
          <Link className="botao botao--terciario" href={href(atual + 1)}><span>Próxima</span><Icone nome="chevron-right" /></Link>
        ) : (
          <span className="botao botao--terciario" aria-disabled="true"><span>Próxima</span><Icone nome="chevron-right" /></span>
        )}
      </div>
    </nav>
  );
}
