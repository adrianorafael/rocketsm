/**
 * TELA-202 `/administracao/usuarios` (spec 0021, RF-D05 a RF-D09; quadros
 * 72:17855, 72:18313, 72:18589, 72:18807 e 72:19063). A página confere o
 * papel por conta própria (`sessaoDaAdministracao`, em cache com o layout),
 * saneia os filtros campo a campo e só então abre o `Suspense` da lista: o
 * carregando é o `Esqueleto` dentro da página, nunca um `loading.tsx` (RF-D02).
 * A página além do total redireciona para a última, com a mesma busca.
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { gruposParaATela, lerPaginaDaLista } from '@/lib/casos-de-uso/administracao/telas';
import type { GrupoNaLista } from '@/lib/dados/administracao';
import {
  apoioDaLista, buscaDosFiltros, sanearFiltros, temFiltro, textoDoVazio, type FiltrosDaLista,
} from '@/lib/dominio/administracao/apresentacao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { AvisoPendente } from '@/components/administracao/aviso-pendente';
import { ProvedorDaMensagemDaLista } from '@/components/administracao/mensagem-da-lista';
import { FiltrosDeUsuarios } from '@/components/administracao/filtros-de-usuarios';
import { Paginacao } from '@/components/administracao/paginacao';
import { TabelaDeUsuarios } from '@/components/administracao/tabela-de-usuarios';
import { BotaoLink } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { Migalhas } from '@/components/ui/migalhas';
import { sessaoDaAdministracao, type SessaoDaAdministracao } from '../_sessao';

/**
 * O título só depois da guarda (revisão R020B-01): sem o papel, o
 * `notFound()` sai daqui e o nome da tela nunca vai no payload. O `cache` de
 * `sessaoDaAdministracao` evita a segunda leitura.
 */
export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Usuários | Administração | FeedSM' };
}

type Busca = Promise<Record<string, string | string[] | undefined>>;

export default async function Usuarios({ searchParams }: { searchParams: Busca }) {
  const sessao = await sessaoDaAdministracao();
  const busca = await searchParams;
  const filtros = sanearFiltros(busca);
  // A volta da TELA-002 em modo reconfirmar (RF-D21; o "Reenviar convite" da lista também reconfirma).
  const reconfirmado = (Array.isArray(busca.reconfirmado) ? busca.reconfirmado[0] : busca.reconfirmado) === '1';
  const grupos = await gruposParaATela(sessao.contexto);
  const base = rota('administracao.usuarios');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Usuários' }]} />
      <div className="adm-topo">
        <div className="flex flex-col gap-2 min-w-0">
          <h1 className="t-titulo-2" tabIndex={-1}>Usuários</h1>
          <Suspense fallback={<div className="esqueleto esqueleto-atrasado h-6 w-80" />}>
            <ApoioDaLista sessao={sessao} />
          </Suspense>
        </div>
        <BotaoLink tipo="primario" icone="send" href={rota('administracao.usuarios.convidar')}>Convidar usuário</BotaoLink>
      </div>
      <AvisoPendente />
      {reconfirmado ? <Faixa tom="sucesso">Código confirmado. Refaça a alteração.</Faixa> : null}
      <FiltrosDeUsuarios filtros={filtros} grupos={grupos} acao={base} />
      <ProvedorDaMensagemDaLista volta={`${base}${buscaDosFiltros(filtros)}`}>
        <Suspense key={buscaDosFiltros(filtros)} fallback={<Esqueleto cartoes={5} rotulo="Carregando usuários" rotuloVisivel cabecalho={<></>} />}>
          <ListaDeUsuarios sessao={sessao} filtros={filtros} grupos={grupos} base={base} />
        </Suspense>
      </ProvedorDaMensagemDaLista>
    </>
  );
}

async function ApoioDaLista({ sessao }: { sessao: SessaoDaAdministracao }) {
  const r = await sessao.contexto.dados.administracao.contarPessoasPorEstado().catch(() => null);
  if (!r?.ok) return null;
  return <p className="t-corpo-g text-texto-secundario">{apoioDaLista(r.valor)}</p>;
}

async function ListaDeUsuarios({ sessao, filtros, grupos, base }: {
  sessao: SessaoDaAdministracao; filtros: FiltrosDaLista; grupos: GrupoNaLista[]; base: string;
}) {
  const volta = `${base}${buscaDosFiltros(filtros)}`;
  let r: Awaited<ReturnType<typeof lerPaginaDaLista>>;
  try {
    r = await lerPaginaDaLista(sessao.contexto, filtros);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('administracao.lista_falhou', { id_correlacao: sessao.sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return <ErroDaLista volta={volta} />;
  }
  if (!r.ok) return <ErroDaLista volta={volta} />;
  if (r.valor.tipo === 'redirecionar') redirect(`${base}${buscaDosFiltros(filtros, r.valor.pagina)}`);
  const { lista, acessos, fuso } = r.valor;
  if (lista.itens.length === 0) {
    const nomeDoGrupo = grupos.find((g) => g.id === filtros.grupoId)?.nome ?? null;
    return (
      <EstadoVazio
        icone="users"
        titulo={temFiltro(filtros) ? 'Nenhum usuário com esses filtros' : 'Nenhum usuário'}
        texto={temFiltro(filtros) ? textoDoVazio(filtros, nomeDoGrupo) : undefined}
        acao={temFiltro(filtros) ? <BotaoLink href={base}>Limpar filtros</BotaoLink> : undefined}
      />
    );
  }
  const nomes = new Map(grupos.map((g) => [g.id, g.nome]));
  return (
    <div className="flex flex-col gap-4">
      <div className="cartao overflow-x-auto">
        <TabelaDeUsuarios itens={lista.itens} acessos={acessos} grupos={nomes} agora={new Date()} fuso={fuso} volta={volta} />
      </div>
      <Paginacao filtros={{ ...filtros, pagina: lista.pagina }} total={lista.total} base={base} />
    </div>
  );
}

function ErroDaLista({ volta }: { volta: string }) {
  return (
    <EstadoVazio
      erro icone="circle-alert" titulo="Não foi possível carregar os usuários"
      texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
      acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>}
    />
  );
}
