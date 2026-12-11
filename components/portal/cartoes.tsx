/** Cartões de categoria e de item (TELA-010, TELA-013; protótipo portal.mjs). */
import Link from 'next/link';
import { textoDeServicos } from '@/lib/dominio/portal/apresentacao';
import { Icone, iconeConhecido } from '@/components/ui/icone';

export function CartaoCategoria({ href, nome, quantidade, icone }: { href: string; nome: string; quantidade: number; icone: string | null }) {
  return (
    <li className="min-w-0">
      <Link href={href} className="cartao cartao-p flex items-center gap-3 no-underline text-texto-primario min-h-(--layout-alvo-toque-minimo) hover:bg-superficie-hover">
        <Icone nome={iconeConhecido(icone)} tamanho={24} />
        <span className="flex flex-col gap-0.5 flex-1 min-w-0">
          <span className="t-corpo-g-forte">{nome}</span>
          <span className="t-legenda text-texto-secundario">{textoDeServicos(quantidade)}</span>
        </span>
        <Icone nome="chevron-right" />
      </Link>
    </li>
  );
}

export function CartaoItem({ href, nome, descricao }: { href: string; nome: string; descricao: string | null }) {
  return (
    <li className="cartao cartao-p flex flex-col gap-3 min-w-0">
      <h3 className="t-titulo-4"><Link className="no-underline hover:underline inline-flex items-center min-h-(--layout-alvo-toque-minimo)" href={href}>{nome}</Link></h3>
      {descricao ? <p className="t-corpo-m text-texto-secundario">{descricao}</p> : null}
    </li>
  );
}
