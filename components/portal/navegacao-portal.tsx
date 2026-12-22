'use client';
/**
 * Itens da navegação do portal com `aria-current` pela rota atual (a
 * moldura fica no layout, que não sabe qual página está aberta).
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { rota } from '@/lib/rotas';

export function NavegacaoPortal({ slug, comAprovacoes = false }: { slug: string; comAprovacoes?: boolean }) {
  const caminho = usePathname();
  const solicitacoes = rota('portal.solicitacoes', { portal: slug });
  const naSolicitacao = caminho === solicitacoes || caminho.startsWith(`${solicitacoes}/`);
  const artigos = rota('portal.artigos', { portal: slug });
  const naBase = caminho === artigos || caminho.startsWith(`${artigos}/`);
  const noCatalogo = caminho.startsWith(`${rota('portal', { portal: slug })}/catalogo/`) || caminho.startsWith(`${rota('portal', { portal: slug })}/itens/`);
  return (
    <ul>
      <li><Link href={`${rota('portal', { portal: slug })}#categorias`} aria-current={noCatalogo ? 'page' : undefined}>Catálogo</Link></li>
      <li><Link href={solicitacoes} aria-current={naSolicitacao ? 'page' : undefined}>Minhas solicitações</Link></li>
      <li><Link href={artigos} aria-current={naBase ? 'page' : undefined}>Conhecimento</Link></li>
      {comAprovacoes ? <li><Link href={rota('aprovacoes')} aria-current={caminho.startsWith(rota('aprovacoes')) ? 'page' : undefined}>Aprovações</Link></li> : null}
    </ul>
  );
}
