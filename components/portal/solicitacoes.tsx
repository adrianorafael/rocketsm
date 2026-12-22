/**
 * Peças da TELA-017 (Figma 44:3889): abas de filtro por link, cartão da
 * solicitação e paginação. As abas são links com `aria-current` (filtram a
 * lista pela URL), não `role="tab"`: cada uma é uma página.
 */
import Link from 'next/link';
import type { CartaoDeSolicitacao } from '@/lib/casos-de-uso/portal/telas';
import type { FiltroDeSolicitacoes } from '@/lib/dominio/portal/apresentacao';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Icone } from '@/components/ui/icone';
import { Selo } from '@/components/ui/selo';

/** Título e subtítulo fixos da TELA-017: na lista, no carregando (44:4190) e no erro (44:4465). */
export function TituloDeSolicitacoes() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="t-titulo-1">Minhas solicitações</h1>
      <p className="t-corpo-g text-texto-secundario">Pedidos de serviço e problemas relatados por você ou feitos para você.</p>
    </div>
  );
}

const ABAS: { filtro: FiltroDeSolicitacoes; rotulo: string }[] = [
  { filtro: 'abertas', rotulo: 'Abertas' },
  { filtro: 'concluidas', rotulo: 'Concluídas' },
  { filtro: 'todas', rotulo: 'Todas' },
];

export function AbasDeFiltro({ base, atual, contagem }: { base: string; atual: FiltroDeSolicitacoes; contagem: Record<FiltroDeSolicitacoes, number> }) {
  return (
    <nav aria-label="Filtrar solicitações">
      <ul className="abas">
        {ABAS.map((a) => (
          <li key={a.filtro}>
            <Link className="aba" href={a.filtro === 'abertas' ? base : `${base}?filtro=${a.filtro}`} aria-current={a.filtro === atual ? 'page' : undefined}>
              {a.rotulo}
              <span className="contador">{contagem[a.filtro]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** `demonstracao`: registro de lote de demonstração (spec 0025, RF-O03), com o selo. */
export function CartaoSolicitacao({ c, href, demonstracao = false }: { c: CartaoDeSolicitacao; href: string; demonstracao?: boolean }) {
  return (
    <li className="cartao flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="t-mono-m">{c.numero}</span>
        <h2 className="t-titulo-4 flex-1 min-w-0">{c.titulo}</h2>
        {demonstracao ? <Selo tom="informacao" icone="info">Demonstração</Selo> : null}
        <EtiquetaEstado codigo={c.estado} />
      </div>
      {c.resumo ? <p className="flex items-center gap-2 t-corpo-m text-texto-secundario"><Icone nome="ticket" tamanho={16} />{c.resumo}</p> : null}
      <div>
        <Link className="inline-flex items-center min-h-(--layout-alvo-toque-minimo) t-corpo-m-forte underline" href={href}>{`Abrir ${c.numero}`}</Link>
      </div>
    </li>
  );
}

export function Paginacao({ base, filtro, pagina, paginas, primeiro, ultimo, total }: {
  base: string; filtro: FiltroDeSolicitacoes; pagina: number; paginas: number; primeiro: number; ultimo: number; total: number;
}) {
  const href = (p: number) => {
    const q = new URLSearchParams();
    if (filtro !== 'abertas') q.set('filtro', filtro);
    if (p > 1) q.set('pagina', String(p));
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <nav className="paginacao" aria-label="Paginação">
      <p className="t-corpo-m text-texto-secundario flex-1 min-w-0">{`Mostrando ${primeiro} a ${ultimo} de ${total} ${total === 1 ? 'registro' : 'registros'}`}</p>
      {pagina > 1 ? (
        <Link className="botao botao--secundario" href={href(pagina - 1)}><Icone nome="chevron-left" />Anterior</Link>
      ) : (
        <span className="botao botao--secundario" aria-disabled="true"><Icone nome="chevron-left" />Anterior</span>
      )}
      <span className="pagina" aria-current="page"><span className="visualmente-oculto">Página </span>{pagina}</span>
      {pagina < paginas ? (
        <Link className="botao botao--secundario" href={href(pagina + 1)}>Próxima<Icone nome="chevron-right" /></Link>
      ) : (
        <span className="botao botao--secundario" aria-disabled="true">Próxima<Icone nome="chevron-right" /></span>
      )}
    </nav>
  );
}
