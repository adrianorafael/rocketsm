/**
 * TELA-206 `/administracao/grupos` (spec 0031, RF-M04): a tabela de
 * `listar_grupos` na ordem do banco, com o subgrupo recuado e a busca por
 * nome no navegador. Guarda antes de tudo (C5); sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { TabelaDeGrupos } from '@/components/administracao/estrutura/tabela-de-grupos';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { listarGrupos } from '@/lib/casos-de-uso/administracao/consulta';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Grupos | Administração | FeedSM' };
}

export default async function Grupos() {
  const sessao = await sessaoDaAdministracao();
  const grupos = await lerComFalha(sessao, 'administracao.grupos_falhou', () => listarGrupos(sessao.contexto));
  const volta = rota('administracao.grupos');
  const nomes = new Map((grupos ?? []).map((g) => [g.id, g.nome]));
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Grupos' }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-titulo-2" tabIndex={-1}>Grupos</h1>
        <BotaoLink tipo="primario" href={rota('administracao.grupos.novo')}>Novo grupo</BotaoLink>
      </div>
      {!grupos ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os grupos"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : grupos.length === 0 ? (
        <EstadoVazio icone="users" titulo="Nenhum grupo"
          texto="Um grupo reúne quem atende, aprova ou avalia mudanças. Os registros são atribuídos a grupos, e o grupo diz o que os membros veem." />
      ) : (
        <TabelaDeGrupos grupos={grupos.map((g) => ({
          id: g.id, nome: g.nome, finalidade: g.finalidade, pai: g.pai_id === null ? null : (nomes.get(g.pai_id) ?? null),
          membros: g.membros, coordenadores: g.coordenadores, restrito: g.restrito, ativo: g.ativo,
        }))} />
      )}
    </>
  );
}
