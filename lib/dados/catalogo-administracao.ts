/**
 * Administração do catálogo, dos modelos de tarefas e dos portais (spec
 * 0032, entrega A). Só RPCs `security definer` de forma fixa (seção 7.1 e
 * emenda do G1): as leituras são conferidas por esquema Zod estrito, e chave
 * nova numa RPC exige a chave aqui no mesmo commit. Os horários de versão
 * (`atualizado_em`) ficam como texto e voltam intactos ao salvar (RF-CA02).
 *
 * A recusa é traduzida pelo SQLSTATE e pelo código do `detail`
 * (`mensagemDaRecusaDoCatalogo`); a mensagem do banco nunca sai (CTRL-045).
 * Conferido em @supabase/postgrest-js: `PostgrestError` traz `code` e
 * `details` (dist/index.d.mts).
 */
import 'server-only';
import { z } from 'zod';
import { mensagemDaRecusaDoCatalogo } from '@/lib/dominio/catalogo/administracao';
import { ErroDeDominio, falha, FalhaDeDependencia, type CodigoDeErro, type Resultado, sucesso } from '@/lib/dominio/erros';
import { formato, type ClienteRpc } from './rpc';

export type ClienteCatalogoAdministracao = ClienteRpc;

/** Erro do catálogo com o código do `detail`, para a tela decidir o que destacar. */
export class ErroDoCatalogo extends ErroDeDominio {
  readonly detalhe: string;
  constructor(codigo: CodigoDeErro, mensagem: string, detalhe: string) {
    super(codigo, mensagem);
    this.name = 'ErroDoCatalogo';
    this.detalhe = detalhe;
  }
}

const CODIGOS: Record<string, CodigoDeErro> = {
  '42501': 'sem_permissao', P0002: 'nao_encontrado', '40001': 'conflito_de_versao', '40P01': 'conflito_de_versao',
  '55P03': 'conflito_de_versao', '23514': 'regra_violada', '23505': 'regra_violada', '22023': 'entrada_invalida',
};

async function chamar<S extends z.ZodType>(
  cliente: ClienteCatalogoAdministracao, nome: string, argumentos: Record<string, unknown>, esquema: S,
): Promise<Resultado<z.infer<S>>> {
  let r: { data: unknown; error: unknown };
  try {
    r = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (!r.error) return sucesso(formato(esquema, r.data));
  const erro = r.error as { code?: unknown; details?: unknown };
  const estado = typeof erro.code === 'string' ? erro.code : '';
  const detalhe = typeof erro.details === 'string' ? erro.details : '';
  const mensagem = mensagemDaRecusaDoCatalogo(estado, detalhe);
  const codigo = CODIGOS[estado];
  if (!mensagem || !codigo) throw new FalhaDeDependencia('banco', r.error);
  return falha(new ErroDoCatalogo(codigo, mensagem, detalhe));
}

const Data = z.string();
const Id = z.number().int().positive();
const Texto = z.string();
const TextoOuNulo = z.string().nullable();

// ---------------------------------------------------------------------
// Leituras
// ---------------------------------------------------------------------
const ItemDaLista = z.strictObject({
  id: Id, nome: Texto, categoria: TextoOuNulo, portal: TextoOuNulo, portal_id: Id.nullable(), publicado: z.boolean(),
  publico_anonimo: z.boolean(), sensivel: z.boolean(), versao: z.number().int().nullable(), tem_rascunho: z.boolean(),
  demonstracao: z.boolean(),
});
const CategoriaDaLista = z.strictObject({
  id: Id, portal_id: Id, nome: Texto, descricao: TextoOuNulo, icone: TextoOuNulo, ordem: z.number().int(), ativo: z.boolean(),
  atualizado_em: Data, itens: z.number().int().min(0),
});
const PortalDaLista = z.strictObject({ id: Id, nome: Texto, slug: Texto, ativo: z.boolean(), publico: z.boolean(), padrao: z.boolean() });
const Catalogo = z.strictObject({
  itens: z.array(ItemDaLista), total: z.number().int().min(0), pagina: z.number().int().positive(),
  categorias: z.array(CategoriaDaLista), portais: z.array(PortalDaLista),
});
export type CatalogoDaAdministracao = z.infer<typeof Catalogo>;
export type FiltroDoCatalogo = { busca: string | null; situacao: 'publicado' | 'rascunho' | null; portalId: number | null; pagina: number };

/** TELA-209: itens da página, total, categorias e portais (`public.ler_catalogo_da_administracao`). */
export function lerCatalogo(cliente: ClienteCatalogoAdministracao, f: FiltroDoCatalogo) {
  return chamar(cliente, 'ler_catalogo_da_administracao', {
    p_busca: f.busca, p_situacao: f.situacao, p_portal_id: f.portalId, p_pagina: f.pagina,
  }, Catalogo);
}

// A definição é dado gravado (também por versões antigas, spec 0007): lida sem
// recusar chave a mais; o editor só regrava as chaves que conhece (C3, item 1).
const Comparacao = z.object({ variavel: Texto, operador: Texto, valor: z.unknown().optional() });
const Variavel = z.object({
  nome_tecnico: Texto, rotulo: Texto, ajuda: Texto.optional(), tipo: Texto, obrigatoria: z.boolean().optional(),
  obrigatoria_quando: z.array(Comparacao).optional(), condicao_visibilidade: z.array(Comparacao).optional(),
  opcoes: z.array(z.object({ valor: Texto, rotulo: Texto, ativa: z.boolean().optional() })).optional(),
  validacao: z.record(z.string(), z.union([z.number(), z.boolean()])).optional(), sensivel: z.boolean().optional(),
});
export type VariavelDoFormulario = z.infer<typeof Variavel>;
const Regra = z.strictObject({
  tipo_aprovador: z.enum(['gestor_beneficiario', 'gestor_solicitante', 'dono_servico', 'grupo', 'pessoa_fixa']),
  grupo_id: Id.nullable(), pessoa_id: z.string().nullable(), pessoa: TextoOuNulo, servico_id: Id.nullable(),
});
const Nivel = z.strictObject({
  id: Id, nivel: z.number().int().min(1), modo: Texto, prazo_horas: z.number().int(), exige_justificativa: z.boolean(),
  regras: z.array(Regra),
});
const ItemCompleto = z.strictObject({
  id: Id, nome: Texto, descricao_curta: TextoOuNulo, descricao: TextoOuNulo, categoria_id: Id.nullable(),
  grupo_padrao_id: Id.nullable(), modelo_tarefas_id: Id.nullable(), por_pessoa: z.boolean(), aceita_outra_pessoa: z.boolean(),
  quantidade_maxima: z.number().int(), sensivel: z.boolean(), grupo_restrito_id: Id.nullable(), publico_anonimo: z.boolean(),
  publicado: z.boolean(), demonstracao: z.boolean(), atualizado_em: Data, portal_id: Id.nullable(),
  acessos: z.array(z.strictObject({ grupo_id: Id, nome: Texto, pode_solicitar: z.boolean() })),
  grupos_sensiveis: z.array(Id), tem_rascunho: z.boolean(), rascunho: z.array(Variavel),
  versao_atual: z.strictObject({ versao: z.number().int(), publicado_em: Data }).nullable(),
  substituto: z.strictObject({ id: z.string(), nome: Texto }).nullable(), niveis: z.array(Nivel),
});
const Opcoes = {
  categorias: z.array(z.strictObject({ id: Id, nome: Texto, portal_id: Id, portal: Texto, ativo: z.boolean() })),
  grupos: z.array(z.strictObject({ id: Id, nome: Texto, finalidade: Texto })),
  modelos: z.array(z.strictObject({ id: Id, nome: Texto })),
  servicos: z.array(z.strictObject({ id: Id, nome: Texto })),
};
const ItemLido = z.strictObject({ item: ItemCompleto.nullable(), ...Opcoes }).nullable();
export type ItemDaAdministracao = z.infer<typeof ItemCompleto>;
export type LeituraDoItem = NonNullable<z.infer<typeof ItemLido>>;

/** TELA-210 a 212: o item (ou só as opções, com `null`); nulo é item inexistente (404). */
export function lerItem(cliente: ClienteCatalogoAdministracao, id: number | null) {
  return chamar(cliente, 'ler_item_da_administracao', { p_item_id: id }, ItemLido);
}

const GrupoDaOpcao = z.strictObject({ id: Id, nome: Texto, finalidade: Texto });
const Etapa = z.strictObject({
  id: Id, ordem: z.number().int(), titulo: Texto, descricao: TextoOuNulo, grupo_id: Id, grupo: TextoOuNulo,
  condicao: z.array(Comparacao).nullable(),
});
const ModeloCompleto = z.strictObject({
  id: Id, nome: Texto, descricao: TextoOuNulo, ativo: z.boolean(), atualizado_em: Data, etapas: z.array(Etapa),
  itens: z.array(z.strictObject({ id: Id, nome: Texto, variaveis: z.array(Texto) })),
});
const Modelos = z.strictObject({
  modelos: z.array(z.strictObject({ id: Id, nome: Texto, ativo: z.boolean(), etapas: z.number().int(), tarefas: z.number().int(), itens: z.number().int() })),
  modelo: ModeloCompleto.nullable(), grupos: z.array(GrupoDaOpcao),
}).nullable();
export type LeituraDosModelos = NonNullable<z.infer<typeof Modelos>>;
export type ModeloDaAdministracao = z.infer<typeof ModeloCompleto>;

/** TELA-213: a lista (`null`) ou um modelo; nulo é modelo inexistente. */
export function lerModelos(cliente: ClienteCatalogoAdministracao, id: number | null) {
  return chamar(cliente, 'ler_modelos_de_tarefas_da_administracao', { p_id: id }, Modelos);
}

const PortalCompleto = z.strictObject({
  id: Id, nome: Texto, slug: Texto, descricao: TextoOuNulo, publico: z.boolean(), ativo: z.boolean(), padrao: z.boolean(),
  demonstracao: z.boolean(), atualizado_em: Data, grupos: z.array(z.strictObject({ id: Id, nome: Texto })),
  itens_publicos: z.array(z.strictObject({ id: Id, nome: Texto })), artigos_publicos: z.array(z.strictObject({ id: Id, titulo: Texto })),
});
const Portais = z.strictObject({
  portais: z.array(z.strictObject({
    id: Id, nome: Texto, slug: Texto, publico: z.boolean().optional(), ativo: z.boolean(), padrao: z.boolean(),
    restrito: z.boolean().optional(), demonstracao: z.boolean().optional(),
  })),
  portal: PortalCompleto.nullable(), grupos: z.array(GrupoDaOpcao),
}).nullable();
export type LeituraDosPortais = NonNullable<z.infer<typeof Portais>>;
export type PortalDaAdministracao = z.infer<typeof PortalCompleto>;

/** TELA-214 e 215: a lista (`null`) ou um portal pelo slug; nulo é slug desconhecido. */
export function lerPortais(cliente: ClienteCatalogoAdministracao, slug: string | null) {
  return chamar(cliente, 'ler_portais_da_administracao', { p_slug: slug }, Portais);
}

// ---------------------------------------------------------------------
// Escritas
// ---------------------------------------------------------------------
const Gravado = z.strictObject({ id: Id, atualizado_em: Data });
const Movido = z.strictObject({ id: Id, atualizado_em: Data, movida: z.boolean() });
const Publicado = z.strictObject({ id: Id, atualizado_em: Data, publicado: z.boolean() });
const FormularioPublicado = z.strictObject({
  id: Id, atualizado_em: Data, versao: z.number().int().positive(), carrinhos: z.number().int().min(0), avisos: z.array(Texto),
});
const AprovacoesGravadas = z.strictObject({ id: Id, atualizado_em: Data, niveis: z.number().int().min(0) });
const PortalGravado = z.strictObject({ id: Id, slug: Texto, atualizado_em: Data });

export type DadosDaCategoria = { portal_id?: number; nome: string; descricao: string | null; icone: string | null; ativo: boolean };

/** RF-CA05: cria (`id` nulo) ou edita a categoria (`public.salvar_categoria_do_catalogo`). */
export function salvarCategoria(
  cliente: ClienteCatalogoAdministracao, id: number | null, atualizadoEm: string | null, dados: DadosDaCategoria, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_categoria_do_catalogo', {
    p_id: id, p_atualizado_em: atualizadoEm, p_dados: dados, p_id_correlacao: idCorrelacao,
  }, Gravado);
}

/** RF-CA04: "Subir" e "Descer" (`public.mover_categoria_do_catalogo`). */
export function moverCategoria(
  cliente: ClienteCatalogoAdministracao, id: number, atualizadoEm: string, direcao: 'subir' | 'descer', idCorrelacao: string,
) {
  return chamar(cliente, 'mover_categoria_do_catalogo', {
    p_id: id, p_atualizado_em: atualizadoEm, p_direcao: direcao, p_id_correlacao: idCorrelacao,
  }, Movido);
}

export type DadosDoItem = {
  nome: string; descricao_curta: string | null; descricao: string | null; categoria_id: number; grupo_padrao_id: number | null;
  modelo_tarefas_id: number | null; por_pessoa: boolean; aceita_outra_pessoa: boolean; quantidade_maxima: number;
  sensivel: boolean; grupo_restrito_id: number | null; grupos_sensiveis: number[]; publico_anonimo: boolean;
  publico: { modo: 'todos' } | { modo: 'grupos'; grupos: { grupo_id: number; pode_solicitar: boolean }[] };
  confirma_publico: boolean; confirma_todos: boolean;
};

/** RF-CA07: dados e "quem vê" (`public.salvar_item_do_catalogo`). */
export function salvarItem(
  cliente: ClienteCatalogoAdministracao, id: number | null, atualizadoEm: string | null, dados: DadosDoItem, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_item_do_catalogo', {
    p_id: id, p_atualizado_em: atualizadoEm, p_dados: dados, p_id_correlacao: idCorrelacao,
  }, Gravado);
}

/** RF-CA09: publicar ou retirar do catálogo (`public.publicar_item_do_catalogo`). */
export function publicarItem(
  cliente: ClienteCatalogoAdministracao, id: number, atualizadoEm: string, publicado: boolean, idCorrelacao: string,
) {
  return chamar(cliente, 'publicar_item_do_catalogo', {
    p_id: id, p_atualizado_em: atualizadoEm, p_publicado: publicado, p_id_correlacao: idCorrelacao,
  }, Publicado);
}

/** RF-CA13: grava o rascunho (`public.salvar_rascunho_do_formulario`). */
export function salvarRascunho(
  cliente: ClienteCatalogoAdministracao, itemId: number, atualizadoEm: string, variaveis: unknown[], idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_rascunho_do_formulario', {
    p_item_id: itemId, p_atualizado_em: atualizadoEm, p_variaveis: variaveis, p_id_correlacao: idCorrelacao,
  }, Gravado);
}

/** RF-CA13: publica o rascunho como a versão seguinte (`public.publicar_formulario_do_item`). */
export function publicarFormulario(cliente: ClienteCatalogoAdministracao, itemId: number, atualizadoEm: string, idCorrelacao: string) {
  return chamar(cliente, 'publicar_formulario_do_item', {
    p_item_id: itemId, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
  }, FormularioPublicado);
}

export type NivelParaGravar = {
  modo: 'todos' | 'qualquer_um'; prazo_horas: number; exige_justificativa: boolean;
  regras: { tipo_aprovador: string; grupo_id?: number; pessoa_id?: string; servico_id?: number }[];
};

/** RF-CA16: níveis, regras e substituto (`public.salvar_aprovacoes_do_item`). */
export function salvarAprovacoes(
  cliente: ClienteCatalogoAdministracao, itemId: number, atualizadoEm: string, niveis: NivelParaGravar[], substitutoId: string | null,
  confirmaSemAprovacao: boolean, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_aprovacoes_do_item', {
    p_item_id: itemId, p_atualizado_em: atualizadoEm, p_niveis: niveis, p_substituto_id: substitutoId,
    p_confirma_sem_aprovacao: confirmaSemAprovacao, p_id_correlacao: idCorrelacao,
  }, AprovacoesGravadas);
}

export type DadosDoModelo = {
  nome: string; descricao: string | null; ativo: boolean;
  etapas: { id?: number; ordem: number; titulo: string; descricao: string | null; grupo_id: number; condicao: unknown[] | null }[];
};

/** RF-CA19: o modelo e as tarefas (`public.salvar_modelo_de_tarefas`). */
export function salvarModelo(
  cliente: ClienteCatalogoAdministracao, id: number | null, atualizadoEm: string | null, dados: DadosDoModelo, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_modelo_de_tarefas', {
    p_id: id, p_atualizado_em: atualizadoEm, p_dados: dados, p_id_correlacao: idCorrelacao,
  }, Gravado);
}

export type DadosDoPortal = {
  nome: string; slug: string; descricao: string | null; publico: boolean; ativo: boolean; padrao: boolean;
  acesso: { modo: 'todos' } | { modo: 'grupos'; grupos: number[] }; confirma_publico: boolean; confirma_todos: boolean;
};

/** RF-CA21 a 23: o portal (`public.salvar_portal`). */
export function salvarPortal(
  cliente: ClienteCatalogoAdministracao, id: number | null, atualizadoEm: string | null, dados: DadosDoPortal, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_portal', {
    p_id: id, p_atualizado_em: atualizadoEm, p_dados: dados, p_id_correlacao: idCorrelacao,
  }, PortalGravado);
}

// ---------------------------------------------------------------------
// Spec 0032, seção 17 (entrega B): a identidade do portal e a marca.
// ---------------------------------------------------------------------
const Cor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const Identidade = z.strictObject({
  cor_primaria: Cor.nullable(), texto_boas_vindas: TextoOuNulo, atualizado_em: Data, cor_da_instalacao: Cor,
}).nullable();
export type IdentidadeDoPortal = NonNullable<z.infer<typeof Identidade>>;
const Marca = z.strictObject({ cor_primaria: Cor, atualizado_em: Data });
export type MarcaDaInstalacao = z.infer<typeof Marca>;
const VersaoGravada = z.strictObject({ atualizado_em: Data });

/** A cor e o texto do portal, com a cor da instalação; `null` para portal desconhecido. */
export function lerIdentidadeDoPortal(cliente: ClienteCatalogoAdministracao, id: number) {
  return chamar(cliente, 'ler_identidade_do_portal', { p_id: id }, Identidade);
}

/** Grava a cor (vazia herda a da instalação) e o texto de boas-vindas do portal. */
export function salvarIdentidadeDoPortal(
  cliente: ClienteCatalogoAdministracao, id: number, atualizadoEm: string, cor: string | null, texto: string | null, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_identidade_do_portal', {
    p_id: id, p_atualizado_em: atualizadoEm, p_cor: cor, p_texto: texto, p_id_correlacao: idCorrelacao,
  }, VersaoGravada);
}

/** A cor primária da instalação. */
export function lerMarcaDaInstalacao(cliente: ClienteCatalogoAdministracao) {
  return chamar(cliente, 'ler_marca_da_instalacao', {}, Marca);
}

/** Grava a cor primária da instalação; vazia volta à de fábrica. */
export function salvarMarcaDaInstalacao(
  cliente: ClienteCatalogoAdministracao, atualizadoEm: string, cor: string | null, idCorrelacao: string,
) {
  return chamar(cliente, 'salvar_marca_da_instalacao', {
    p_atualizado_em: atualizadoEm, p_dados: { cor_primaria: cor ?? '' }, p_id_correlacao: idCorrelacao,
  }, VersaoGravada);
}

