/** Aba Histórico (spec 0026, RF-MU27): a trilha projetada e mascarada pelo banco, 50 por página. */
import Link from 'next/link';
import type { HistoricoDeMudanca } from '@/lib/dados/mudancas';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';

const TABELAS: Record<HistoricoDeMudanca['linhas'][number]['tabela'], string> = {
  tarefas: 'Registro', mudancas: 'Mudança', aprovacoes: 'Aprovação', vinculos_tarefas: 'Vínculo',
};
const OPERACOES: Record<string, string> = { INSERT: 'criado', UPDATE: 'alterado', DELETE: 'removido' };

function valor(v: unknown): string {
  if (v === null || v === undefined || v === '') return 'vazio';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

export function Historico({ pagina, base }: { pagina: HistoricoDeMudanca; base: string }) {
  if (pagina.linhas.length === 0) return <p className="t-corpo-m text-texto-secundario">Nada registrado ainda.</p>;
  return (
    <>
      <ol className="flex flex-col gap-3">
        {pagina.linhas.map((l) => (
          <li key={l.id} className="atd-bloco">
            <p className="t-rotulo-m">{`${TABELAS[l.tabela]} ${l.registro ?? ''} ${l.acao ?? OPERACOES[l.operacao] ?? l.operacao.toLowerCase()}`}</p>
            <p className="t-rotulo-p text-texto-secundario">{`${l.ator ?? 'Sistema'}, ${dataEHora(l.criado_em.toISOString()) ?? ''}`}</p>
            {l.campos.length > 0 ? (
              <ul className="t-corpo-p">
                {l.campos.map((c) => <li key={c.campo} className="break-words">{`${c.campo}: ${valor(c.antes)} para ${valor(c.depois)}`}</li>)}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      {pagina.proximo_cursor !== null ? <p><Link className="atd-link" href={`${base}?aba=historico&cursor=${pagina.proximo_cursor}`}>Mais antigos</Link></p> : null}
    </>
  );
}
