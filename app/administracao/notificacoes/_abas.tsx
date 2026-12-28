/**
 * As abas de Notificações (spec 0034, entrega C): Regras, Modelos de
 * mensagem e Entregas, nessa ordem (TELA-224, 225 e 244), com o título e as
 * migalhas comuns.
 */
import Link from 'next/link';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';

const ABAS = [
  { chave: 'regras', rotulo: 'Regras', href: rota('administracao.notificacoes.regras') },
  { chave: 'modelos', rotulo: 'Modelos de mensagem', href: rota('administracao.notificacoes.modelos') },
  { chave: 'entregas', rotulo: 'Entregas', href: rota('administracao.notificacoes.entregas') },
] as const;

export type AbaDeNotificacoes = (typeof ABAS)[number]['chave'];

export function CabecalhoDeNotificacoes({ aba }: { aba: AbaDeNotificacoes }) {
  const atual = ABAS.find((a) => a.chave === aba);
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Notificações' }, { rotulo: atual?.rotulo ?? '' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Notificações</h1>
      <nav className="abas" aria-label="Notificações">
        {ABAS.map((a) => (
          <Link key={a.chave} className="aba" href={a.href} aria-current={a.chave === aba ? 'page' : undefined}>{a.rotulo}</Link>
        ))}
      </nav>
    </>
  );
}
