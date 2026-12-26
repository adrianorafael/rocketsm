/**
 * TELA-214 `/administracao/portais` (spec 0032, RF-CA20): a lista dos
 * portais com o padrão, a navegação sem login e quem acessa. Guarda antes de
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
import { lerPortaisDaTela } from '../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Portais | Administração | FeedSM' };
}

export default async function Portais() {
  const sessao = await sessaoDaAdministracao();
  const lido = (await lerPortaisDaTela(sessao, null))?.lido ?? null;
  const volta = rota('administracao.portais');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Portais' }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-titulo-2" tabIndex={-1}>Portais</h1>
        <BotaoLink tipo="primario" href={rota('administracao.portais.novo')}>Novo portal</BotaoLink>
      </div>
      {!lido ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os portais"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : lido.portais.length === 0 ? (
        <EstadoVazio icone="monitor" titulo="Nenhum portal" texto="Crie o primeiro portal para o catálogo aparecer para as pessoas." />
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="tabela-adm">
            <caption className="visualmente-oculto">Portais da instalação</caption>
            <thead><tr><th scope="col">Portal</th><th scope="col">Endereço</th><th scope="col">Situação</th><th scope="col">Quem acessa</th></tr></thead>
            <tbody>
              {lido.portais.map((p) => (
                <tr key={p.id}>
                  <th scope="row"><Link className="link-acesso" href={rota('administracao.portal', { portal: p.slug })}>{p.nome}</Link></th>
                  <td className="font-mono">{`/portais/${p.slug}`}</td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {p.ativo ? <Selo tom="sucesso" icone="circle-check">Ativo</Selo> : <Selo tom="neutro" icone="circle-pause">Inativo</Selo>}
                      {p.padrao ? <Selo tom="informacao" icone="circle-dot">Padrão</Selo> : null}
                      {p.publico ? <Selo tom="alerta" icone="lock-open">Sem login</Selo> : null}
                      {p.demonstracao ? <Selo tom="neutro" icone="info">Demonstração</Selo> : null}
                    </span>
                  </td>
                  <td>{p.restrito ? 'Grupos escolhidos' : 'Todas as pessoas autenticadas'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
