/**
 * As abas do portal (spec 0032, TELA-215 e TELA-216): configuração e
 * identidade visual. Server Component: só links.
 */
import Link from 'next/link';
import { rota } from '@/lib/rotas';

export function AbasDoPortal({ slug, atual }: { slug: string; atual: 'configuracao' | 'identidade' }) {
  const abas = [
    { chave: 'configuracao', rotulo: 'Configuração', href: rota('administracao.portal', { portal: slug }) },
    { chave: 'identidade', rotulo: 'Identidade visual', href: rota('administracao.portal.identidade', { portal: slug }) },
  ] as const;
  return (
    <nav className="abas" aria-label="Seções do portal">
      {abas.map((a) => <Link key={a.chave} className="aba" href={a.href} aria-current={a.chave === atual ? 'page' : undefined}>{a.rotulo}</Link>)}
    </nav>
  );
}
