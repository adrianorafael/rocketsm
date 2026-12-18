/**
 * Leituras das telas de pessoas da administração (spec 0021, TELA-202 a
 * TELA-204). Juntam as RPCs de consulta da spec 0011 e as três leituras
 * novas (`contar_pessoas_por_estado`, `ultimos_acessos_de_usuarios`,
 * `ler_acesso_de_usuario`). Falha de dependência sobe como exceção: a página
 * desenha o estado de erro.
 */
import type { AcessoDaPessoa, Estrutura, FichaDaPessoa, GrupoNaLista, ListaDePessoas, UltimosAcessos } from '@/lib/dados/administracao';
import { FUSO_DE_RESERVA, totalDePaginas, type FiltrosDaLista } from '@/lib/dominio/administracao/apresentacao';
import { EsquemaListarUsuarios } from '@/lib/dominio/administracao/entradas';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { listarUsuarios } from './consulta';
import type { ContextoAdministracao } from './pessoas';

/** O fuso da instalação (`ler_parametros`); na falha, o de reserva. */
export async function fusoDaInstalacao(contexto: ContextoAdministracao): Promise<string> {
  const r = await contexto.dados.configuracao.lerParametros().catch(() => null);
  return r?.ok ? r.valor.fuso : FUSO_DE_RESERVA;
}

/** Os grupos da instalação, ou null quando a leitura falha (a tela diz que não carregou, R020B-08). */
export async function lerGruposDaTela(contexto: ContextoAdministracao): Promise<GrupoNaLista[] | null> {
  const r = await contexto.dados.administracao.listarGrupos().catch(() => null);
  return r?.ok ? r.valor : null;
}

/** Os grupos para o filtro e para a coluna; na falha, nenhum (os filtros continuam na tela). */
export async function gruposParaATela(contexto: ContextoAdministracao): Promise<GrupoNaLista[]> {
  return (await lerGruposDaTela(contexto)) ?? [];
}

export type PaginaDaLista =
  | { tipo: 'lista'; lista: ListaDePessoas & { pagina: number }; acessos: UltimosAcessos; fuso: string }
  | { tipo: 'redirecionar'; pagina: number };

/**
 * A lista da TELA-202 (RF-D05 a RF-D08): os filtros já saneados passam pelo
 * esquema; a página além do total pede o redirecionamento para a última. As
 * contagens por estado não entram aqui (R020B-08): a página as lê à parte,
 * e a falha delas só tira a linha de apoio, nunca a lista.
 */
export async function lerPaginaDaLista(contexto: ContextoAdministracao, f: FiltrosDaLista): Promise<Resultado<PaginaDaLista>> {
  const e = EsquemaListarUsuarios.safeParse({
    termo: f.termo ?? undefined, papel: f.papel ?? undefined, grupoId: f.grupoId ?? undefined, estado: f.estado ?? undefined,
    pagina: f.pagina,
  });
  if (!e.success) return falha(new ErroDeDominio('entrada_invalida', M.filtros));
  const lista = await listarUsuarios(contexto, e.data);
  if (!lista.ok) return lista;
  const ultima = totalDePaginas(lista.valor.total);
  if (lista.valor.total > 0 && f.pagina > ultima) return sucesso({ tipo: 'redirecionar', pagina: ultima });
  const usuarios = lista.valor.itens.map((p) => p.id).filter((id): id is string => id !== null);
  const convites = lista.valor.itens.map((p) => (p.id === null ? p.convite_id : null)).filter((id): id is number => id !== null);
  const [acessos, fuso] = await Promise.all([
    contexto.dados.administracao.ultimosAcessosDeUsuarios(usuarios, convites),
    fusoDaInstalacao(contexto),
  ]);
  if (!acessos.ok) return acessos;
  return sucesso({ tipo: 'lista', lista: lista.valor, acessos: acessos.valor, fuso });
}

export type FichaParaATela = {
  ficha: FichaDaPessoa;
  acesso: AcessoDaPessoa;
  estrutura: Estrutura;
  /** null quando a leitura dos grupos falhou: o cartão de grupos diz que não carregou (R020B-08). */
  grupos: GrupoNaLista[] | null;
  fuso: string;
};

/** A ficha da TELA-203 (RF-D10 a RF-D14); `nao_encontrado` vira 404 na página. */
export async function lerFichaParaATela(contexto: ContextoAdministracao, usuarioId: string): Promise<Resultado<FichaParaATela>> {
  const [ficha, acesso] = await Promise.all([
    contexto.dados.administracao.lerUsuario(usuarioId), contexto.dados.administracao.lerAcessoDeUsuario(usuarioId),
  ]);
  if (!ficha.ok) return ficha;
  if (!acesso.ok) return acesso;
  const [estrutura, grupos, fuso] = await Promise.all([
    contexto.dados.administracao.listarEstrutura(), lerGruposDaTela(contexto), fusoDaInstalacao(contexto),
  ]);
  if (!estrutura.ok) return estrutura;
  return sucesso({ ficha: ficha.valor, acesso: acesso.valor, estrutura: estrutura.valor, grupos, fuso });
}
