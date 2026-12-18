'use client';
/**
 * Grupos do convite (spec 0021, RF-D17): a seleção dos grupos ativos e
 * "Adicionar"; cada grupo escolhido vira uma linha com "Remover", até o
 * teto do pedido. O valor vai num campo só, separado por vírgula (o
 * esquema aceita a lista assim).
 */
import { useId, useState } from 'react';
import { LIMITES_DA_ADMINISTRACAO as L } from '@/lib/dominio/administracao/tipos';
import { Botao } from '@/components/ui/botao';
import { Icone } from '@/components/ui/icone';

export function SeletorDeGrupos({ grupos, nome }: { grupos: { id: number; nome: string }[]; nome: string }) {
  const id = useId();
  const [escolhidos, setEscolhidos] = useState<number[]>([]);
  const [atual, setAtual] = useState('');
  const disponiveis = grupos.filter((g) => !escolhidos.includes(g.id));
  const nomeDe = new Map(grupos.map((g) => [g.id, g.nome]));
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="campo-rotulo">Grupos</legend>
      <div className="flex items-end gap-3 flex-wrap">
        <div className="campo flex-1 min-w-0">
          <label className="visualmente-oculto" htmlFor={`${id}-grupo`}>Grupo para adicionar</label>
          <div className="controle-com-icone">
            <select id={`${id}-grupo`} className="controle" value={atual} onChange={(e) => setAtual(e.target.value)}>
              <option value="">Escolha um grupo</option>
              {disponiveis.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
            </select>
            <Icone nome="chevron-down" tamanho={16} />
          </div>
        </div>
        <Botao
          desabilitado={atual === '' || escolhidos.length >= L.gruposPorPedido}
          onClick={() => { if (atual !== '' && escolhidos.length < L.gruposPorPedido) { setEscolhidos([...escolhidos, Number(atual)]); setAtual(''); } }}
        >
          Adicionar
        </Botao>
      </div>
      {escolhidos.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {escolhidos.map((g) => (
            <li key={g} className="flex items-center justify-between gap-3">
              <span className="t-corpo-m">{nomeDe.get(g)}</span>
              <Botao tipo="terciario" onClick={() => setEscolhidos(escolhidos.filter((x) => x !== g))}>
                {`Remover ${nomeDe.get(g) ?? ''}`.trim()}
              </Botao>
            </li>
          ))}
        </ul>
      ) : null}
      <input type="hidden" name={nome} value={escolhidos.join(',')} />
    </fieldset>
  );
}
