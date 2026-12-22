/**
 * Seleção com rótulo e o ícone do chevron (spec 0021, filtros da TELA-201;
 * desde a spec 0025 em components/ui, também na base de conhecimento e no
 * cancelamento do pedido). `<select>` nativo, sem estado próprio:
 * `aoMudar` existe só para quem precisa reagir (o motivo que exige texto).
 */
import type { ChangeEvent } from 'react';
import { Icone } from '@/components/ui/icone';

export function Selecao({ id, rotulo, nome, valor, opcoes, aoMudar, obrigatorio = false }: {
  id: string; rotulo: string; nome: string; valor: string; opcoes: [string, string][];
  aoMudar?: (e: ChangeEvent<HTMLSelectElement>) => void; obrigatorio?: boolean;
}) {
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <div className="controle-com-icone">
        <select id={id} name={nome} className="controle" defaultValue={valor} onChange={aoMudar} required={obrigatorio}>
          {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <Icone nome="chevron-down" tamanho={16} />
      </div>
    </div>
  );
}
