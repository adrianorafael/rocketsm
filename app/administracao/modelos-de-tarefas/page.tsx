/**
 * TELA-213 `/administracao/modelos-de-tarefas` (spec 0032, RF-CA18): a lista
 * dos modelos, com etapas, tarefas e itens que usam cada um. Guarda antes de
 * tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { Selo } from '@/components/ui/selo';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerModelosDaTela } from '../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Modelos de tarefas | Administração | FeedSM' };
}

export default async function Modelos() {
  const sessao = await sessaoDaAdministracao();
  const lido = (await lerModelosDaTela(sessao, null))?.lido ?? null;
  const volta = rota('administracao.modelos');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Modelos de tarefas' }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-titulo-2" tabIndex={-1}>Modelos de tarefas</h1>
        <BotaoLink tipo="primario" href={rota('administracao.modelos.novo')}>Novo modelo</BotaoLink>
      </div>
      {!lido ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os modelos"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : lido.modelos.length === 0 ? (
        <EstadoVazio icone="wrench" titulo="Nenhum modelo de tarefas"
          texto="Um modelo diz quais tarefas abrem quando um item é pedido, e em que ordem." />
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="tabela-adm">
            <caption className="visualmente-oculto">Modelos de tarefas</caption>
            <thead><tr><th scope="col">Modelo</th><th scope="col">Situação</th><th scope="col">Etapas</th><th scope="col">Tarefas</th><th scope="col">Itens que usam</th></tr></thead>
            <tbody>
              {lido.modelos.map((m) => (
                <tr key={m.id}>
                  <th scope="row"><Link className="link-acesso" href={rota('administracao.modelo', { modelo: String(m.id) })}>{m.nome}</Link></th>
                  <td>{m.ativo ? <Selo tom="sucesso" icone="circle-check">Ativo</Selo> : <Selo tom="neutro" icone="circle-pause">Inativo</Selo>}</td>
                  <td>{m.etapas}</td><td>{m.tarefas}</td><td>{m.itens}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
