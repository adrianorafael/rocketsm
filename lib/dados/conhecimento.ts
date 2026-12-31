/**
 * Acesso a dados da base de conhecimento (spec 0010, RF-K01 a RF-K18). Tudo
 * pelo cliente da pessoa (publishable key e cookies; no portal sem sessão,
 * o papel anon), só por RPC das migrações 20261210100000 a 20261210100200;
 * nenhuma chamada usa a secret key. A escrita é `security definer` e
 * confere sessão, MFA, papel e grupo; a leitura do portal e da busca é
 * `security invoker`, sob a RLS da pessoa.
 *
 * O SQLSTATE vira código de domínio com a mensagem do domínio; a do banco
 * nunca sai (CTRL-045). O formato de cada resposta é conferido pelo Zod;
 * resposta fora dele é falha de dependência.
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0):
 * `rpc(nome, argumentos)` devolve `{ data, error }` e `PostgrestError` traz
 * `code` (dist/index.d.mts), como em lib/dados/lgpd.ts.
 *
 * As telas (spec 0029) somam duas leituras por tabela, sob a RLS da pessoa:
 * o número de um registro (`tarefas`) e as categorias ativas do filtro da
 * lista (`categorias_conhecimento`).
 */
import 'server-only';
import { z } from 'zod';
import { type CodigoDeErro, ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ArtigoValidado } from '@/lib/dominio/conhecimento/artigo';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { ESTADOS_DE_ARTIGO, VISIBILIDADES, type Visibilidade } from '@/lib/dominio/conhecimento/tipos';

type Resposta = { data: unknown; error: unknown };

/** O mínimo do cliente que este módulo usa; o cliente real satisfaz, os testes passam um falso. */
export type ClienteConhecimento = {
  rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<Resposta>;
  /** `unknown` pelo mesmo motivo de lib/dados/catalogo.ts (TS2589). */
  from(tabela: string): unknown;
};

type Traducao = { codigo: CodigoDeErro; mensagem: string };
type Traducoes = Partial<Record<string, Traducao>>;

const PADRAO: Record<string, Traducao> = {
  '42501': { codigo: 'sem_permissao', mensagem: M.semPermissao },
  P0002: { codigo: 'nao_encontrado', mensagem: M.naoEncontrado },
  '40001': { codigo: 'conflito_de_versao', mensagem: M.conflitoDeVersao },
  '22023': { codigo: 'entrada_invalida', mensagem: M.entradaInvalida },
  '23514': { codigo: 'regra_violada', mensagem: M.recusadoPeloBanco },
  '23505': { codigo: 'regra_violada', mensagem: M.erroConhecidoJaPublicado },
};

function codigoDe(erro: unknown): string | undefined {
  const c = (erro as { code?: unknown }).code;
  return typeof c === 'string' ? c : undefined;
}

async function chamar(
  cliente: ClienteConhecimento, nome: string, argumentos: Record<string, unknown>, traducoes: Traducoes = {},
): Promise<Resultado<unknown>> {
  let r: Resposta;
  try {
    r = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (!r.error) return sucesso(r.data);
  const codigo = codigoDe(r.error);
  const t = codigo === undefined ? undefined : (traducoes[codigo] ?? PADRAO[codigo]);
  if (!t) throw new FalhaDeDependencia('banco', r.error);
  return falha(new ErroDeDominio(t.codigo, t.mensagem));
}

function formato<S extends z.ZodType>(esquema: S, valor: unknown): z.infer<S> {
  const v = esquema.safeParse(valor);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

async function chamarComFormato<S extends z.ZodType>(
  cliente: ClienteConhecimento, nome: string, argumentos: Record<string, unknown>, esquema: S, traducoes: Traducoes = {},
): Promise<Resultado<z.infer<S>>> {
  const r = await chamar(cliente, nome, argumentos, traducoes);
  return r.ok ? sucesso(formato(esquema, r.valor)) : r;
}

const Data = z.string().nullable();
const Estado = z.enum(ESTADOS_DE_ARTIGO);
const VisibilidadeDoBanco = z.enum(VISIBILIDADES);
const Nomeado = z.object({ id: z.number().int(), nome: z.string() }).nullable();

// ---------------------------------------------------------------------
// Leitura do atendente (ler_artigo)
// ---------------------------------------------------------------------

const ConteudoDaProxima = z.object({
  titulo: z.string(), resumo: z.string().nullable(), corpo: z.string(), palavras_chave: z.array(z.string()),
  sintomas: z.string().nullable(), causa: z.string().nullable(), contorno: z.string().nullable(),
  categoria_id: z.number().int().nullable(), servico_id: z.number().int().nullable(),
});
const ProblemaDoBanco = z.union([
  z.object({ visivel: z.literal(false) }),
  z.object({
    visivel: z.literal(true), id: z.number().int(), numero: z.string(), estado: z.string(), resolvido_em: Data,
    fechado_em: Data, mudanca: z.string().nullable(), erro_conhecido_publicado: z.string().nullable(),
  }),
]);
const ArtigoDoBanco = z.object({
  id: z.number().int(), numero: z.string(), slug: z.string(), titulo: z.string(), resumo: z.string().nullable(),
  corpo: z.string(), palavras_chave: z.array(z.string()), estado: Estado, visibilidade: VisibilidadeDoBanco,
  erro_conhecido: z.boolean(), sintomas: z.string().nullable(), causa: z.string().nullable(), contorno: z.string().nullable(),
  versao: z.number().int(), versao_publicada: z.number().int().nullable(), publicado_em: Data, revisado_em: Data,
  arquivado_em: Data, revisao_pedida_em: Data, categoria: Nomeado, servico: Nomeado, autor: Nomeado,
  duplicado_de: z.string().nullable(),
  portais: z.array(z.object({ id: z.number().int(), nome: z.string(), slug: z.string(), publico: z.boolean() })),
  proxima_versao: z.object({ numero_versao: z.number().int(), atualizado_em: z.string(), conteudo: ConteudoDaProxima.nullable() }).nullable(),
  problema: ProblemaDoBanco.nullable(),
  usos: z.number().int(), usos_na_resolucao: z.number().int(),
  permissoes: z.object({ editar: z.boolean(), publicar: z.boolean(), arquivar: z.boolean(), tornar_publico: z.boolean() }),
});
export type ArtigoDoAtendente = z.infer<typeof ArtigoDoBanco>;

/** O artigo inteiro para quem atende (`public.ler_artigo`); 404 sem acesso (SD-010). */
export function lerArtigo(cliente: ClienteConhecimento, numero: string): Promise<Resultado<ArtigoDoAtendente>> {
  return chamarComFormato(cliente, 'ler_artigo', { p_numero: numero }, ArtigoDoBanco);
}

// ---------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------

function argumentosDoConteudo(a: ArtigoValidado): Record<string, unknown> {
  return {
    p_titulo: a.titulo, p_corpo: a.corpo, p_resumo: a.resumo, p_categoria_id: a.categoriaId, p_servico_id: a.servicoId,
    p_palavras_chave: a.palavrasChave, p_erro_conhecido: a.erroConhecido, p_problema_id: a.problemaId,
    p_sintomas: a.sintomas, p_causa: a.causa, p_contorno: a.contorno,
  };
}

const ArtigoCriado = z.object({ id: z.number().int(), numero: z.string(), versao: z.number().int() });
export type ArtigoCriado = z.infer<typeof ArtigoCriado>;

/** Novo rascunho (`public.criar_artigo`). */
export function criarArtigo(cliente: ClienteConhecimento, a: ArtigoValidado, idCorrelacao: string): Promise<Resultado<ArtigoCriado>> {
  return chamarComFormato(cliente, 'criar_artigo', { ...argumentosDoConteudo(a), p_id_correlacao: idCorrelacao }, ArtigoCriado);
}

const ArtigoSalvo = z.object({ id: z.number().int(), versao: z.number().int(), proxima_versao: z.number().int().nullable() });
export type ArtigoSalvo = z.infer<typeof ArtigoSalvo>;

/** Grava o rascunho, ou a próxima versão de um publicado (`public.salvar_artigo`). */
export function salvarArtigo(
  cliente: ClienteConhecimento, id: number, versao: number, a: ArtigoValidado, idCorrelacao: string,
): Promise<Resultado<ArtigoSalvo>> {
  return chamarComFormato(cliente, 'salvar_artigo',
    { p_artigo_id: id, p_versao: versao, ...argumentosDoConteudo(a), p_id_correlacao: idCorrelacao }, ArtigoSalvo,
    { '22023': { codigo: 'regra_violada', mensagem: M.erroConhecidoFixo } });
}

const Versionado = z.object({ id: z.number().int(), versao: z.number().int() });

/** Visibilidade e portais (`public.definir_visibilidade_artigo`). */
export function definirVisibilidade(
  cliente: ClienteConhecimento, id: number, versao: number, visibilidade: Visibilidade, portais: readonly number[],
  confirmacao: boolean, idCorrelacao: string,
): Promise<Resultado<{ id: number; versao: number }>> {
  return chamarComFormato(cliente, 'definir_visibilidade_artigo', {
    p_artigo_id: id, p_versao: versao, p_visibilidade: visibilidade, p_portais: portais, p_confirmacao: confirmacao,
    p_id_correlacao: idCorrelacao,
  }, Versionado, { '22023': { codigo: 'entrada_invalida', mensagem: M.portalObrigatorio } });
}

const ArtigoPublicado = z.object({
  id: z.number().int(), numero: z.string(), slug: z.string(), versao: z.number().int(), versao_publicada: z.number().int(),
});
export type ArtigoPublicado = z.infer<typeof ArtigoPublicado>;

/** Publica o rascunho ou a próxima versão (`public.publicar_artigo`). */
export function publicarArtigo(cliente: ClienteConhecimento, id: number, versao: number, idCorrelacao: string): Promise<Resultado<ArtigoPublicado>> {
  return chamarComFormato(cliente, 'publicar_artigo', { p_artigo_id: id, p_versao: versao, p_id_correlacao: idCorrelacao }, ArtigoPublicado);
}

/** Arquiva (`public.arquivar_artigo`). */
export function arquivarArtigo(cliente: ClienteConhecimento, id: number, versao: number, idCorrelacao: string): Promise<Resultado<{ id: number; versao: number }>> {
  return chamarComFormato(cliente, 'arquivar_artigo', { p_artigo_id: id, p_versao: versao, p_id_correlacao: idCorrelacao }, Versionado);
}

/** Copia como rascunho interno (`public.duplicar_artigo`). */
export function duplicarArtigo(cliente: ClienteConhecimento, id: number, idCorrelacao: string): Promise<Resultado<ArtigoCriado>> {
  return chamarComFormato(cliente, 'duplicar_artigo', { p_artigo_id: id, p_id_correlacao: idCorrelacao }, ArtigoCriado);
}

const VersaoRestaurada = z.object({
  id: z.number().int(), versao: z.number().int(), versao_publicada: z.number().int(), restaurada_de: z.number().int(),
});
export type VersaoRestaurada = z.infer<typeof VersaoRestaurada>;

/** Publica de novo o conteúdo de uma versão anterior (`public.restaurar_versao_artigo`). */
export function restaurarVersao(
  cliente: ClienteConhecimento, id: number, versao: number, numeroVersao: number, idCorrelacao: string,
): Promise<Resultado<VersaoRestaurada>> {
  return chamarComFormato(cliente, 'restaurar_versao_artigo', {
    p_artigo_id: id, p_versao: versao, p_numero_versao: numeroVersao, p_id_correlacao: idCorrelacao,
  }, VersaoRestaurada, { P0002: { codigo: 'nao_encontrado', mensagem: M.versaoInexistente } });
}

/** Rascunho de erro conhecido a partir do PRB (`public.gerar_erro_conhecido`). */
export function gerarErroConhecido(cliente: ClienteConhecimento, problemaId: number, idCorrelacao: string): Promise<Resultado<ArtigoCriado>> {
  return chamarComFormato(cliente, 'gerar_erro_conhecido', { p_problema_id: problemaId, p_id_correlacao: idCorrelacao }, ArtigoCriado, {
    P0002: { codigo: 'nao_encontrado', mensagem: M.registroNaoEncontrado },
    '23514': { codigo: 'regra_violada', mensagem: M.problemaEncerrado },
  });
}

/** Vínculo com o registro (`public.vincular_artigo`). */
export function vincularArtigo(
  cliente: ClienteConhecimento, id: number, tarefaId: number, usadoNaResolucao: boolean, idCorrelacao: string,
): Promise<Resultado<{ id: number; usos: number }>> {
  return chamarComFormato(cliente, 'vincular_artigo', {
    p_artigo_id: id, p_tarefa_id: tarefaId, p_usado_na_resolucao: usadoNaResolucao, p_id_correlacao: idCorrelacao,
  }, z.object({ id: z.number().int(), usos: z.number().int() }), {
    '22023': { codigo: 'entrada_invalida', mensagem: M.tipoNaoVincula },
    '23514': { codigo: 'regra_violada', mensagem: M.vinculoSoPublicado },
  });
}

/**
 * Das referências citadas numa nota pública, as que o solicitante ou o
 * beneficiário do registro não abriria (`public.artigos_ilegiveis_no_registro`).
 */
export function artigosIlegiveis(cliente: ClienteConhecimento, tarefaId: number, referencias: readonly string[]): Promise<Resultado<string[]>> {
  return chamarComFormato(cliente, 'artigos_ilegiveis_no_registro', { p_tarefa_id: tarefaId, p_referencias: referencias },
    z.array(z.string()).nullable().transform((v) => v ?? []), {
      P0002: { codigo: 'nao_encontrado', mensagem: M.registroNaoEncontrado },
      '22023': { codigo: 'entrada_invalida', mensagem: M.referenciasDemais },
    });
}

export type CategoriaParaGravar = {
  id: number | null; nome: string; paiId: number | null; ordem: number; icone: string | null; grupoId: number | null;
  portais: readonly number[]; ativo: boolean;
};

/** Cria ou altera a categoria (`public.salvar_categoria_conhecimento`). */
export function salvarCategoria(cliente: ClienteConhecimento, c: CategoriaParaGravar, idCorrelacao: string): Promise<Resultado<{ id: number }>> {
  return chamarComFormato(cliente, 'salvar_categoria_conhecimento', {
    p_id: c.id, p_nome: c.nome, p_pai_id: c.paiId, p_ordem: c.ordem, p_icone: c.icone, p_grupo_id: c.grupoId,
    p_portais: c.portais, p_ativo: c.ativo, p_id_correlacao: idCorrelacao,
  }, z.object({ id: z.number().int() }), {
    '42501': { codigo: 'sem_permissao', mensagem: M.semPermissaoNaCategoria },
    '22023': { codigo: 'entrada_invalida', mensagem: M.categoriaDoisNiveis },
  });
}

// ---------------------------------------------------------------------
// Leitura do portal, busca e listas
// ---------------------------------------------------------------------

const ArtigoDoPortalBanco = z.union([
  z.object({
    situacao: z.literal('publicado'), numero: z.string(), slug: z.string(), titulo: z.string(), resumo: z.string().nullable(),
    corpo: z.string(), palavras_chave: z.array(z.string()), erro_conhecido: z.boolean(), sintomas: z.string().nullable(),
    causa: z.string().nullable(), contorno: z.string().nullable(), categoria_id: z.number().int().nullable(),
    publicado_em: Data, revisado_em: Data,
  }),
  z.object({ situacao: z.enum(['arquivado', 'exige_login']) }),
]).nullable();
export type ArtigoDoPortalNoBanco = z.infer<typeof ArtigoDoPortalBanco>;

/** O artigo pelo endereço do portal (`public.ler_artigo_do_portal`); nulo vira 404. */
export function lerArtigoDoPortal(cliente: ClienteConhecimento, portal: string, artigo: string): Promise<Resultado<ArtigoDoPortalNoBanco>> {
  return chamarComFormato(cliente, 'ler_artigo_do_portal', { p_portal_slug: portal, p_artigo_slug: artigo }, ArtigoDoPortalBanco);
}

const Achado = z.object({
  id: z.number().int(), numero: z.string(), slug: z.string(), titulo: z.string(), resumo: z.string().nullable(),
  erro_conhecido: z.boolean(), visibilidade: VisibilidadeDoBanco, categoria_id: z.number().int().nullable(), revisado_em: Data,
});
export type ArtigoAchado = z.infer<typeof Achado>;

export type FiltrosDaBusca = { termo: string | null; portalId: number | null; categoriaId: number | null; limite: number; deslocamento: number };

/** Busca nos publicados legíveis (`public.buscar_artigos`). */
export function buscarArtigos(cliente: ClienteConhecimento, f: FiltrosDaBusca): Promise<Resultado<ArtigoAchado[]>> {
  return chamarComFormato(cliente, 'buscar_artigos', {
    p_termo: f.termo, p_portal_id: f.portalId, p_categoria_id: f.categoriaId, p_limite: f.limite, p_deslocamento: f.deslocamento,
  }, z.array(Achado), { '22023': { codigo: 'entrada_invalida', mensagem: M.termoDeBusca } });
}

const Sugestao = z.object({
  id: z.number().int(), numero: z.string(), slug: z.string(), titulo: z.string(), resumo: z.string().nullable(), erro_conhecido: z.boolean(),
});
export type Sugestao = z.infer<typeof Sugestao>;

/** Até cinco sugestões (`public.sugerir_artigos`). */
export function sugerirArtigos(
  cliente: ClienteConhecimento, termo: string, portalId: number | null, servicoId: number | null,
): Promise<Resultado<Sugestao[]>> {
  return chamarComFormato(cliente, 'sugerir_artigos', { p_termo: termo, p_portal_id: portalId, p_servico_id: servicoId },
    z.array(Sugestao), { '22023': { codigo: 'entrada_invalida', mensagem: M.termoDeSugestao } });
}

const ItemDaLista = z.object({
  id: z.number().int(), numero: z.string(), titulo: z.string(), estado: Estado, visibilidade: VisibilidadeDoBanco,
  erro_conhecido: z.boolean(), categoria_id: z.number().int().nullable(), atualizado_em: z.string(), tem_proxima_versao: z.boolean(),
});
export type ItemDaLista = z.infer<typeof ItemDaLista>;

export type FiltrosDaLista = {
  termo: string | null; estado: string | null; categoriaId: number | null; visibilidade: string | null;
  erroConhecido: boolean | null; limite: number; deslocamento: number;
};

/** A base interna com filtros (`public.listar_artigos`). */
export function listarArtigos(cliente: ClienteConhecimento, f: FiltrosDaLista): Promise<Resultado<ItemDaLista[]>> {
  return chamarComFormato(cliente, 'listar_artigos', {
    p_termo: f.termo, p_estado: f.estado, p_categoria_id: f.categoriaId, p_visibilidade: f.visibilidade,
    p_erro_conhecido: f.erroConhecido, p_limite: f.limite, p_deslocamento: f.deslocamento,
  }, z.array(ItemDaLista), { '22023': { codigo: 'entrada_invalida', mensagem: M.termoDeBusca } });
}

const VersaoNaLista = z.object({
  numero_versao: z.number().int(), titulo: z.string(), autor: z.string().nullable(), publicado_em: z.string(),
  restaurada_de: z.number().int().nullable(),
});
export type VersaoNaLista = z.infer<typeof VersaoNaLista>;

/** Versões publicadas, da mais nova à mais antiga (`public.versoes_do_artigo`). */
export function versoesDoArtigo(cliente: ClienteConhecimento, id: number): Promise<Resultado<VersaoNaLista[]>> {
  return chamarComFormato(cliente, 'versoes_do_artigo', { p_artigo_id: id }, z.array(VersaoNaLista));
}

const VersaoInteira = VersaoNaLista.extend({
  resumo: z.string().nullable(), corpo: z.string(), palavras_chave: z.array(z.string()), sintomas: z.string().nullable(),
  causa: z.string().nullable(), contorno: z.string().nullable(), visibilidade: VisibilidadeDoBanco,
}).nullable();
export type VersaoInteira = z.infer<typeof VersaoInteira>;

/** Uma versão inteira (`public.ler_versao_artigo`); nula se a pessoa não a lê. */
export function lerVersao(cliente: ClienteConhecimento, id: number, numeroVersao: number): Promise<Resultado<VersaoInteira>> {
  return chamarComFormato(cliente, 'ler_versao_artigo', { p_artigo_id: id, p_numero_versao: numeroVersao }, VersaoInteira);
}

const VinculoDoArtigo = z.object({
  tarefa_id: z.number().int(), numero: z.string(), tipo: z.string(), estado: z.string(), titulo: z.string(),
  usado_na_resolucao: z.boolean(), criado_em: z.string(),
});
export type VinculoDoArtigo = z.infer<typeof VinculoDoArtigo>;

/** Registros ligados que a pessoa abre (`public.vinculos_do_artigo`). */
export function vinculosDoArtigo(cliente: ClienteConhecimento, id: number): Promise<Resultado<VinculoDoArtigo[]>> {
  return chamarComFormato(cliente, 'vinculos_do_artigo', { p_artigo_id: id }, z.array(VinculoDoArtigo));
}

const CategoriaDoPortal = z.object({
  id: z.number().int(), nome: z.string(), pai_id: z.number().int().nullable(), ordem: z.number().int(),
  icone: z.string().nullable(), artigos: z.number().int(),
});
export type CategoriaDoPortal = z.infer<typeof CategoriaDoPortal>;

/** Categorias do portal com artigo legível (`public.categorias_do_portal`). */
export function categoriasDoPortal(cliente: ClienteConhecimento, portalId: number): Promise<Resultado<CategoriaDoPortal[]>> {
  return chamarComFormato(cliente, 'categorias_do_portal', { p_portal_id: portalId }, z.array(CategoriaDoPortal));
}

// ---------------------------------------------------------------------
// Telas da base (spec 0029, fase A)
// ---------------------------------------------------------------------

const ItemDaBase = z.strictObject({
  numero: z.string(), titulo: z.string(), estado: Estado, visibilidade: VisibilidadeDoBanco, erro_conhecido: z.boolean(),
  categoria: z.string().nullable(), atualizado_em: z.string(), tem_proxima_versao: z.boolean(), revisao_pedida: z.boolean(),
});
export type ItemDaBase = z.infer<typeof ItemDaBase>;

export type FiltrosDaBase = {
  termo: string | null; estado: string | null; categoriaId: number | null; visibilidade: string | null;
  erroConhecido: boolean | null; revisaoPedida: boolean | null; limite: number; deslocamento: number;
};

/** A lista da TELA-126 com o total (`public.listar_base_de_conhecimento`). */
export function listarBase(cliente: ClienteConhecimento, f: FiltrosDaBase): Promise<Resultado<{ total: number; itens: ItemDaBase[] }>> {
  return chamarComFormato(cliente, 'listar_base_de_conhecimento', {
    p_termo: f.termo, p_estado: f.estado, p_categoria_id: f.categoriaId, p_visibilidade: f.visibilidade,
    p_erro_conhecido: f.erroConhecido, p_revisao_pedida: f.revisaoPedida, p_limite: f.limite, p_deslocamento: f.deslocamento,
  }, z.strictObject({ total: z.number().int().nonnegative(), itens: z.array(ItemDaBase) }),
  { '22023': { codigo: 'entrada_invalida', mensagem: M.termoDeBusca } });
}

const Opcao = z.strictObject({ id: z.number().int(), nome: z.string() });
const OpcoesDoEditor = z.strictObject({
  categorias: z.array(Opcao),
  portais: z.array(Opcao.extend({ publico: z.boolean() })),
  servicos: z.array(Opcao),
});
export type OpcoesDoEditor = z.infer<typeof OpcoesDoEditor>;

/** O que a pessoa pode escolher no editor (`public.opcoes_do_editor_de_artigo`). */
export function opcoesDoEditor(cliente: ClienteConhecimento): Promise<Resultado<OpcoesDoEditor>> {
  return chamarComFormato(cliente, 'opcoes_do_editor_de_artigo', {}, OpcoesDoEditor);
}

type Consulta = PromiseLike<Resposta> & {
  eq(coluna: string, valor: unknown): Consulta;
  order(coluna: string, opcoes: { ascending: boolean }): Consulta;
  limit(n: number): Consulta;
  maybeSingle(): PromiseLike<Resposta>;
};

async function consultar<S extends z.ZodType>(
  cliente: ClienteConhecimento, tabela: 'tarefas' | 'categorias_conhecimento', colunas: string, esquema: S, filtrar: (c: Consulta) => PromiseLike<Resposta>,
): Promise<z.infer<S>> {
  let r: Resposta;
  try {
    r = await filtrar((cliente.from(tabela) as { select(c: string): Consulta }).select(colunas));
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  const lido = esquema.safeParse(r.data);
  if (!lido.success) throw new FalhaDeDependencia('banco', lido.error);
  return lido.data;
}

const RegistroPorNumero = z.object({ id: z.number().int(), numero: z.string(), titulo: z.string(), tipo: z.string() }).nullable();
export type RegistroPorNumero = z.infer<typeof RegistroPorNumero>;

/** O registro pelo número, sob a RLS da pessoa: invisível e inexistente dão null. */
export function acharRegistroPorNumero(cliente: ClienteConhecimento, numero: string): Promise<RegistroPorNumero> {
  return consultar(cliente, 'tarefas', 'id, numero, titulo, tipo', RegistroPorNumero, (c) => c.eq('numero', numero).maybeSingle());
}

/** Categorias ativas, para o filtro da lista. */
export function categoriasAtivas(cliente: ClienteConhecimento): Promise<{ id: number; nome: string }[]> {
  return consultar(cliente, 'categorias_conhecimento', 'id, nome', z.array(z.object({ id: z.number().int(), nome: z.string() })),
    (c) => c.eq('ativo', true).order('nome', { ascending: true }).limit(500));
}

// Spec 0035, entrega A: revisões, rever até e avaliação (migração
// 20270115100000). Toda leitura é `security definer` e devolve nulo quando
// a pessoa não lê o artigo.

/** Grava com o comentário da revisão (`public.salvar_artigo_com_comentario`, que delega a `salvar_artigo`). */
export function salvarArtigoComComentario(
  cliente: ClienteConhecimento, id: number, versao: number, a: ArtigoValidado, comentario: string | null, idCorrelacao: string,
): Promise<Resultado<ArtigoSalvo>> {
  return chamarComFormato(cliente, 'salvar_artigo_com_comentario',
    { p_artigo_id: id, p_versao: versao, ...argumentosDoConteudo(a), p_comentario: comentario, p_id_correlacao: idCorrelacao },
    ArtigoSalvo, { '22023': { codigo: 'regra_violada', mensagem: M.erroConhecidoFixo } });
}

const RevisaoNaLista = z.object({
  numero: z.number().int(), titulo: z.string(), origem: z.enum(['criacao', 'gravacao', 'restauracao', 'herdada']),
  comentario: z.string().nullable(), restaurada_de: z.number().int().nullable(), criado_em: z.string(),
  autor: z.string().nullable(), publicada: z.boolean(), no_ar: z.boolean().nullable(),
}).strict();
const Historico = z.object({
  revisoes: z.array(RevisaoNaLista), pode_restaurar: z.boolean(), pode_conferir: z.boolean(),
}).strict().nullable();
export type RevisaoNaLista = z.infer<typeof RevisaoNaLista>;
export type Historico = z.infer<typeof Historico>;

/** Revisões do artigo, da mais nova à mais antiga (`public.ler_historico_artigo`). */
export function lerHistorico(cliente: ClienteConhecimento, id: number): Promise<Resultado<Historico>> {
  return chamarComFormato(cliente, 'ler_historico_artigo', { p_artigo_id: id }, Historico);
}

const RevisaoInteira = z.object({
  numero: z.number().int(), titulo: z.string(), resumo: z.string().nullable(), corpo: z.string(),
  sintomas: z.string().nullable(), causa: z.string().nullable(), contorno: z.string().nullable(), criado_em: z.string(),
}).strict().nullable();
export type RevisaoInteira = z.infer<typeof RevisaoInteira>;

/** Uma revisão inteira (`public.ler_revisao_artigo`). */
export function lerRevisao(cliente: ClienteConhecimento, id: number, numero: number): Promise<Resultado<RevisaoInteira>> {
  return chamarComFormato(cliente, 'ler_revisao_artigo', { p_artigo_id: id, p_numero: numero }, RevisaoInteira);
}

/** Grava o conteúdo de uma revisão como revisão nova (`public.restaurar_revisao_artigo`). */
export function restaurarRevisao(
  cliente: ClienteConhecimento, id: number, versao: number, numero: number, idCorrelacao: string,
): Promise<Resultado<ArtigoSalvo>> {
  return chamarComFormato(cliente, 'restaurar_revisao_artigo',
    { p_artigo_id: id, p_versao: versao, p_numero: numero, p_id_correlacao: idCorrelacao }, ArtigoSalvo,
    { '22023': { codigo: 'regra_violada', mensagem: M.erroConhecidoFixo } });
}

const Selos = z.object({ revisoes: z.number().int(), quebrada_em: z.number().int().nullable() }).strict();
export type Selos = z.infer<typeof Selos>;

/** Recalcula a corrente de selos (`public.conferir_selos_artigo`, administrador em aal2). */
export function conferirSelos(cliente: ClienteConhecimento, id: number): Promise<Resultado<Selos>> {
  return chamarComFormato(cliente, 'conferir_selos_artigo', { p_artigo_id: id }, Selos);
}

const ReverAte = z.object({ rever_ate: z.string().nullable() }).strict();

/** Data de rever, ou nula (`public.definir_rever_ate_artigo`). */
export function definirReverAte(
  cliente: ClienteConhecimento, id: number, data: string | null, idCorrelacao: string,
): Promise<Resultado<{ rever_ate: string | null }>> {
  return chamarComFormato(cliente, 'definir_rever_ate_artigo', { p_artigo_id: id, p_data: data, p_id_correlacao: idCorrelacao },
    ReverAte, { '22023': { codigo: 'entrada_invalida', mensagem: M.reverAteForaDaFaixa } });
}

/** "Este artigo ajudou?" (`public.avaliar_artigo`). */
export function avaliarArtigo(
  cliente: ClienteConhecimento, numero: string, ajudou: boolean, comentario: string | null,
): Promise<Resultado<{ ajudou: boolean }>> {
  return chamarComFormato(cliente, 'avaliar_artigo', { p_numero: numero, p_ajudou: ajudou, p_comentario: comentario },
    z.object({ ajudou: z.boolean() }).strict(),
    { '54000': { codigo: 'limite_de_taxa', mensagem: M.muitasAvaliacoes } });
}

const Extras = z.object({
  rever_ate: z.string().nullable(),
  minha: z.object({ ajudou: z.boolean(), comentario: z.string().nullable() }).strict().nullable(),
  avaliacoes: z.object({
    sim: z.number().int(), nao: z.number().int(),
    comentarios: z.array(z.object({ comentario: z.string(), em: z.string() }).strict()),
  }).strict().nullable(),
}).strict().nullable();
export type ExtrasDoArtigo = z.infer<typeof Extras>;

/** Rever, minha avaliação e, para quem vê os bastidores, as avaliações (`public.ler_extras_do_artigo`). */
export function lerExtrasDoArtigo(cliente: ClienteConhecimento, numero: string): Promise<Resultado<ExtrasDoArtigo>> {
  return chamarComFormato(cliente, 'ler_extras_do_artigo', { p_numero: numero }, Extras);
}

const MeuTrabalho = z.object({
  rascunhos: z.array(z.object({ numero: z.string(), titulo: z.string(), atualizado_em: z.string() }).strict()),
  a_rever: z.array(z.object({ numero: z.string(), titulo: z.string(), rever_ate: z.string() }).strict()),
}).strict().nullable();
export type MeuTrabalhoNaBase = z.infer<typeof MeuTrabalho>;

/** Meus rascunhos e os publicados a rever (`public.ler_meu_trabalho_na_base`). */
export function lerMeuTrabalhoNaBase(cliente: ClienteConhecimento): Promise<Resultado<MeuTrabalhoNaBase>> {
  return chamarComFormato(cliente, 'ler_meu_trabalho_na_base', {}, MeuTrabalho);
}

// Spec 0035, entrega B (migração 20270115100100): citações entre artigos.

const Citados = z.array(z.object({ numero: z.string(), slug: z.string() }).strict());

/**
 * Os números citados que a pessoa lê, com o slug (`public.resolver_artigos_citados`).
 * Com o portal, só os publicados nele. O que não existe e o que a pessoa não
 * lê ficam de fora do mesmo jeito.
 */
export function resolverArtigosCitados(
  cliente: ClienteConhecimento, numeros: string[], portalId: number | null,
): Promise<Resultado<{ numero: string; slug: string }[]>> {
  return chamarComFormato(cliente, 'resolver_artigos_citados', { p_numeros: numeros, p_portal_id: portalId }, Citados);
}

const CitadoPor = z.array(z.object({ numero: z.string(), titulo: z.string() }).strict()).nullable();
export type CitadoPor = z.infer<typeof CitadoPor>;

/** Os publicados que citam o artigo e que a pessoa lê (`public.ler_citado_por`); nulo para quem não o lê. */
export function lerCitadoPor(cliente: ClienteConhecimento, id: number): Promise<Resultado<CitadoPor>> {
  return chamarComFormato(cliente, 'ler_citado_por', { p_artigo_id: id }, CitadoPor);
}

// Spec 0035, entrega C (migração 20270115100200): imagens do artigo.

const ImagemEnviada = z.object({ id: z.string().uuid(), tipo: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']) }).strict();
const ImagemLida = z.object({ tipo: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']), base64: z.string() }).strict().nullable();
export type ImagemDoArtigo = NonNullable<z.infer<typeof ImagemLida>>;

/** Envia a imagem (base64) ao artigo que a pessoa edita (`public.anexar_imagem_artigo`). */
export async function anexarImagemArtigo(
  cliente: ClienteConhecimento, artigoId: number, base64: string,
): Promise<Resultado<z.infer<typeof ImagemEnviada>>> {
  let r: Resposta;
  try {
    r = await cliente.rpc('anexar_imagem_artigo', { p_artigo_id: artigoId, p_base64: base64 });
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (!r.error) return sucesso(formato(ImagemEnviada, r.data));
  const detalhe = (r.error as { details?: unknown }).details;
  const codigo = codigoDe(r.error);
  if (codigo === '22023' && detalhe === 'tamanho') return falha(new ErroDeDominio('entrada_invalida', M.imagemGrande));
  if (codigo === '22023' && detalhe === 'tipo') return falha(new ErroDeDominio('entrada_invalida', M.imagemInvalida));
  if (codigo === '23514' && detalhe === 'teto') return falha(new ErroDeDominio('entrada_invalida', M.imagensDemais));
  if (codigo === '54000') return falha(new ErroDeDominio('limite_de_taxa', M.muitasImagens));
  const t = codigo === undefined ? undefined : PADRAO[codigo];
  if (!t) throw new FalhaDeDependencia('banco', r.error);
  return falha(new ErroDeDominio(t.codigo, t.mensagem));
}

/** A imagem para quem lê o artigo (`public.ler_imagem_artigo`); nulo para o resto. */
export function lerImagemArtigo(cliente: ClienteConhecimento, id: string): Promise<Resultado<z.infer<typeof ImagemLida>>> {
  return chamarComFormato(cliente, 'ler_imagem_artigo', { p_id: id }, ImagemLida);
}
