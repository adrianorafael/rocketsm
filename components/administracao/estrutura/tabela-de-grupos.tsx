'use client';
/**
 * TELA-206, a tabela dos grupos com a busca por nome no navegador (spec
 * 0031, RF-M04): a lista inteira já veio do servidor; filtrar não chama
 * nada. O subgrupo vai recuado e diz de quem é.
 */
import Link from 'next/link';
import { useId, useState } from 'react';
import { ROTULOS_DAS_FINALIDADES } from '@/lib/dominio/administracao/estrutura-telas';
import type { FinalidadeDeGrupo } from '@/lib/dominio/administracao/tipos';
import { rota } from '@/lib/rotas';
import { Icone } from '@/components/ui/icone';
import { Selo } from '@/components/ui/selo';

export type GrupoNaTabela = {
  id: number; nome: string; finalidade: FinalidadeDeGrupo; pai: string | null; membros: number; coordenadores: number;
  restrito: boolean; ativo: boolean;
};

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

export function TabelaDeGrupos({ grupos }: { grupos: GrupoNaTabela[] }) {
  const id = useId();
  const [termo, setTermo] = useState('');
  const t = normalizar(termo.trim());
  const vistos = t === '' ? grupos : grupos.filter((g) => normalizar(g.nome).includes(t));
  return (
    <div className="flex flex-col gap-3">
      <div className="campo">
        <label className="campo-rotulo" htmlFor={`${id}-busca`}>Buscar grupo pelo nome</label>
        <input id={`${id}-busca`} className="controle" type="search" value={termo} onChange={(e) => setTermo(e.target.value)} />
      </div>
      <p className="visualmente-oculto" role="status">{t === '' ? '' : `${vistos.length} ${vistos.length === 1 ? 'grupo encontrado' : 'grupos encontrados'}`}</p>
      {vistos.length === 0 ? <p className="t-corpo-m">Nenhum grupo com esse nome.</p> : (
        <div className="cartao overflow-x-auto">
          <table className="tabela-adm">
            <caption className="visualmente-oculto">Grupos da instalação</caption>
            <thead>
              <tr>
                <th scope="col">Grupo</th><th scope="col">Finalidade</th><th scope="col">Membros</th><th scope="col">Coordenadores</th>
                <th scope="col">Acesso</th><th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {vistos.map((g) => (
                <tr key={g.id}>
                  <th scope="row" className={g.pai ? 'pl-8' : undefined}>
                    <span className="flex flex-col">
                      <Link className="link-acesso" href={rota('administracao.grupo', { grupo: String(g.id) })}>{g.nome}</Link>
                      {g.pai ? <span className="ajuda">{`subgrupo de ${g.pai}`}</span> : null}
                    </span>
                  </th>
                  <td>{ROTULOS_DAS_FINALIDADES[g.finalidade]}</td>
                  <td>{g.membros}</td>
                  <td>{g.coordenadores}</td>
                  <td>{g.restrito ? <span className="inline-flex items-center gap-1"><Icone nome="lock" tamanho={16} />Restrito</span> : 'Comum'}</td>
                  <td>{g.ativo ? <Selo tom="sucesso" icone="circle-check">Ativo</Selo> : <Selo tom="neutro" icone="circle-pause">Inativo</Selo>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
