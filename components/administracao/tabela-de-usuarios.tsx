/**
 * Tabela da TELA-202 (spec 0021, RF-D06; quadro 72:17855): Pessoa, Papéis,
 * Grupos, Situação, Último acesso e as ações. Abaixo de 768 px, cada linha
 * vira um cartão com o rótulo de cada célula (quadro 72:18313). As setas não
 * percorrem linhas (divergência 6): Tab vai de link em link.
 */
import Link from 'next/link';
import type { ListaDePessoas, UltimosAcessos } from '@/lib/dados/administracao';
import {
  gruposEmTexto, iniciais, papeisEmTexto, SITUACAO, ultimoAcessoEmTexto,
} from '@/lib/dominio/administracao/apresentacao';
import { rota } from '@/lib/rotas';
import { Selo } from '@/components/ui/selo';
import { MenuDaLinha } from './menu-da-linha';

export function TabelaDeUsuarios({ itens, acessos, grupos, agora, fuso, volta }: {
  itens: ListaDePessoas['itens']; acessos: UltimosAcessos; grupos: ReadonlyMap<number, string>; agora: Date; fuso: string; volta: string;
}) {
  const porPessoa = new Map(acessos.pessoas.map((p) => [p.id, p]));
  const porConvite = new Map(acessos.convites.map((c) => [c.convite_id, c.estado]));
  return (
    <table className="tabela-adm">
      <caption className="visualmente-oculto">Usuários</caption>
      <thead>
        <tr>
          <th scope="col">Pessoa</th>
          <th scope="col">Papéis</th>
          <th scope="col">Grupos</th>
          <th scope="col">Situação</th>
          <th scope="col">Último acesso</th>
          <th scope="col"><span className="visualmente-oculto">Ações</span></th>
        </tr>
      </thead>
      <tbody>
        {itens.map((p) => {
          const s = SITUACAO[p.estado];
          const ficha = p.id ? rota('administracao.usuario', { usuario: p.id }) : null;
          const chave = p.id ?? `convite-${p.convite_id}`;
          return (
            <tr key={chave}>
              <td>
                <div className="pessoa">
                  <span className="avatar avatar--m" aria-hidden="true">{iniciais(p.nome)}</span>
                  <div className="flex flex-col min-w-0">
                    {ficha ? <Link href={ficha}>{p.nome}</Link> : <span className="t-corpo-m-forte">{p.nome}</span>}
                    {p.email ? <span className="t-legenda text-texto-secundario break-all">{p.email}</span> : null}
                  </div>
                </div>
              </td>
              <td><span className="rotulo-celula">Papéis:</span>{papeisEmTexto(p.papeis)}</td>
              <td><span className="rotulo-celula">Grupos:</span>{gruposEmTexto(p.grupos, grupos)}</td>
              <td><Selo tom={s.tom} icone={s.icone}>{s.rotulo}</Selo></td>
              <td>
                <span className="rotulo-celula">Último acesso:</span>
                {ultimoAcessoEmTexto(p, p.id ? porPessoa.get(p.id) : undefined, p.convite_id !== null ? porConvite.get(p.convite_id) : undefined, agora, fuso)}
              </td>
              <td>
                {p.estado === 'anonimizado' ? null : (
                  <MenuDaLinha nome={p.nome} ficha={ficha} conviteId={p.id === null ? p.convite_id : null} volta={volta} />
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
