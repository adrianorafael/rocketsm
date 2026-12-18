/**
 * Filtros da TELA-202 (spec 0021, RF-D05; divergência 5): um `form` GET com
 * Buscar, Papel, Grupo e Situação e o "Filtrar" secundário à direita. Sem
 * JavaScript, o "Filtrar" é o caminho; trocar a seleção não submete sozinho
 * (WCAG 3.2.2).
 */
import type { GrupoNaLista } from '@/lib/dados/administracao';
import { ROTULO_DO_PAPEL, SITUACOES_DO_FILTRO, type FiltrosDaLista } from '@/lib/dominio/administracao/apresentacao';
import { ESTADOS_DE_PESSOA, PAPEIS_GRAVAVEIS } from '@/lib/dominio/administracao/tipos';
import { Botao } from '@/components/ui/botao';
import { Icone } from '@/components/ui/icone';

function Selecao({ id, rotulo, nome, valor, opcoes }: { id: string; rotulo: string; nome: string; valor: string; opcoes: [string, string][] }) {
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <div className="controle-com-icone">
        <select id={id} name={nome} className="controle" defaultValue={valor}>
          {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <Icone nome="chevron-down" tamanho={16} />
      </div>
    </div>
  );
}

export function FiltrosDeUsuarios({ filtros, grupos, acao }: { filtros: FiltrosDaLista; grupos: GrupoNaLista[]; acao: string }) {
  return (
    <form method="get" action={acao} className="adm-filtros" role="search" aria-label="Filtrar usuários">
      <div className="campo busca-filtro">
        <label className="campo-rotulo" htmlFor="filtro-termo">Buscar</label>
        <div className="controle-com-icone">
          <input id="filtro-termo" name="termo" type="search" className="controle" placeholder="Nome ou e-mail" defaultValue={filtros.termo ?? ''} />
          <Icone nome="search" tamanho={16} />
        </div>
      </div>
      <Selecao id="filtro-papel" rotulo="Papel" nome="papel" valor={filtros.papel ?? ''}
        opcoes={[['', 'Todos'], ...PAPEIS_GRAVAVEIS.map((p): [string, string] => [p, ROTULO_DO_PAPEL[p]])]} />
      <Selecao id="filtro-grupo" rotulo="Grupo" nome="grupo" valor={filtros.grupoId === null ? '' : String(filtros.grupoId)}
        opcoes={[['', 'Todos'], ...grupos.map((g): [string, string] => [String(g.id), g.nome])]} />
      <Selecao id="filtro-situacao" rotulo="Situação" nome="situacao" valor={filtros.estado ?? ''}
        opcoes={[['', 'Todas'], ...ESTADOS_DE_PESSOA.map((e): [string, string] => [e, SITUACOES_DO_FILTRO[e]])]} />
      <Botao type="submit">Filtrar</Botao>
    </form>
  );
}
