/**
 * FaixaAviso: tom em cor, ícone e texto (nunca só cor). Crítico é `alert`,
 * os outros são `status` (componentes.md).
 */
import type { ReactNode } from 'react';
import { Icone, type NomeDoIcone } from './icone';

const ICONE: Record<Tom, NomeDoIcone> = { critico: 'circle-alert', alerta: 'triangle-alert', informacao: 'info', sucesso: 'circle-check' };
type Tom = 'critico' | 'alerta' | 'informacao' | 'sucesso';

export function Faixa({ tom, children, acao, id }: { tom: Tom; children: ReactNode; acao?: ReactNode; id?: string }) {
  return (
    <div id={id} className={`faixa tom-${tom}`} role={tom === 'critico' ? 'alert' : 'status'}>
      <Icone nome={ICONE[tom]} />
      <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
        <p className="t-corpo-m flex-1 min-w-0">{children}</p>
        {acao}
      </div>
    </div>
  );
}
