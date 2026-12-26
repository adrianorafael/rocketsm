/**
 * As abas do item (spec 0032, TELA-210 a 212): dados, formulário e
 * aprovações. Server Component: só links.
 */
import Link from 'next/link';
import { rota } from '@/lib/rotas';

export function AbasDoItem({ id, atual }: { id: number; atual: 'dados' | 'formulario' | 'aprovacoes' }) {
  const item = String(id);
  const abas = [
    { chave: 'dados', rotulo: 'Dados e acesso', href: rota('administracao.catalogo.item', { item }) },
    { chave: 'formulario', rotulo: 'Formulário', href: rota('administracao.catalogo.formulario', { item }) },
    { chave: 'aprovacoes', rotulo: 'Aprovações', href: rota('administracao.catalogo.aprovacoes', { item }) },
  ] as const;
  return (
    <nav className="abas" aria-label="Seções do item">
      {abas.map((a) => <Link key={a.chave} className="aba" href={a.href} aria-current={a.chave === atual ? 'page' : undefined}>{a.rotulo}</Link>)}
    </nav>
  );
}
