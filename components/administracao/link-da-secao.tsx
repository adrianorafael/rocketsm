'use client';
/**
 * Link da moldura da administração com o `aria-current` certo (revisão
 * R020B-10): `page` só na própria página do link; nas páginas abaixo dela
 * (a ficha e o convite, dentro de "Usuários"), `true`, que marca a seção
 * atual sem dizer que o link leva à página aberta.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export function LinkDaSecao({ href, className, children, exato = false }: { href: string; className: string; children: ReactNode; exato?: boolean }) {
  const caminho = usePathname();
  const atual = caminho === href ? 'page' : !exato && caminho.startsWith(`${href}/`) ? 'true' : undefined;
  return <Link className={className} href={href} aria-current={atual}>{children}</Link>;
}
