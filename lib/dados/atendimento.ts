/**
 * Acesso a dados do console do atendimento (spec 0023, RF-Q24 a RF-Q27):
 * as quatro leituras e as duas gravações novas, por RPC `security invoker`
 * (a RLS da pessoa decide as linhas), e as tabelas de referência das telas
 * pela Data API (calendários, motivos, códigos, categorias, serviços,
 * grupos e membros), todas já legíveis pela sessão
 * (20261205120900_cria_politicas_rls.sql).
 *
 * Toda resposta passa por esquema Zod estrito: chave a mais ou faltando é
 * defeito do banco (`FalhaDeDependencia`), nunca dado mostrado pela metade.
 * O SQLSTATE vira código de domínio; a mensagem do banco nunca sai
 * (CTRL-045):
 *   P0002  nao_encontrado (404, SD-010)
 *   42501  sem_permissao
 *   40001  conflito_de_versao (RN-018)
 *   23514  regra_violada (registro encerrado)
 *   22023  entrada_invalida (ou a mensagem que a operação der)
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0,
 * dist/index.d.mts): `rpc(nome, argumentos)` com `{ data, error }` e
 * `error.code`; `from(t).select(c).eq().in().order().limit()`. 2026-12-19.
 */
import 'server-only';
import { z } from 'zod';
import { type CodigoDeErro, ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';
import type { Calendario } from '@/lib/dominio/sla/calendario';
import { FILAS, ORDENS, SENTIDOS, type Fila, type Ordem, type Sentido } from '@/lib/dominio/atendimento/fila';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import type { DefinicaoDeSla } from '@/lib/dominio/atendimento/registrar';
import { IMPACTOS, MATRIZ_PADRAO, URGENCIAS, type Impacto, type MatrizDePrioridade, type Prioridade as PrioridadeDaMatriz, type Urgencia } from '@/lib/dominio/registros/prioridade';

type Resposta = { data: unknown; error: unknown };

/** O mínimo do construtor de consulta que este módulo usa. */
type Consulta = PromiseLike<Resposta> & {
  eq(coluna: string, valor: unknown): Consulta;
  in(coluna: string, valores: readonly unknown[]): Consulta;
  order(coluna: string, opcoes: { ascending: boolean }): Consulta;
  limit(n: number): Consulta;
  ilike(coluna: string, padrao: string): Consulta;
};

/** O cliente visto por este módulo; `from` devolve `unknown` (TS2589, como lib/dados/catalogo.ts). */
export type ClienteAtendimento = {
  rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<Resposta>;
  from(tabela: string): unknown;
};

type Tabela = 'tarefas' | 'calendarios' | 'horarios_expediente' | 'feriados' | 'motivos_espera' | 'codigos_resolucao'
  | 'motivos_cancelamento' | 'categorias_registro' | 'servicos' | 'grupos' | 'membros_grupo' | 'perfis' | 'acessos_grupo_tipo' | 'matriz_prioridade' | 'definicoes_sla'
  | 'incidentes' | 'eventos_atividade' | 'escalonamentos';

function consulta(cliente: ClienteAtendimento, nome: Tabela, colunas: string): Consulta {
  return (cliente.from(nome) as { select(c: string): Consulta }).select(colunas);
}

/** Teto das listas de referência (motivos, categorias, serviços, grupos, membros). */
export const TETO_DAS_LISTAS = 500;

async function ler<S extends z.ZodType>(esquema: S, p: () => PromiseLike<Resposta>): Promise<z.infer<S>> {
  let r: Resposta;
  try {
    r = await p();
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  const v = esquema.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

type Traducao = { codigo: CodigoDeErro; mensagem: string };
const PADRAO: Record<string, Traducao> = {
  P0002: { codigo: 'nao_encontrado', mensagem: R.naoEncontrado },
  '42501': { codigo: 'sem_permissao', mensagem: R.naoEncontrado },
  '40001': { codigo: 'conflito_de_versao', mensagem: R.conflitoDeVersao },
  '23514': { codigo: 'regra_violada', mensagem: R.recusadoPeloBanco },
  '22023': { codigo: 'entrada_invalida', mensagem: R.entradaInvalida },
};

async function chamar<S extends z.ZodType>(
  cliente: ClienteAtendimento, nome: string, argumentos: Record<string, unknown>, esquema: S,
  traducoes: Partial<Record<string, Traducao>> = {},
): Promise<Resultado<z.infer<S>>> {
  let r: Resposta;
  try {
    r = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) {
    const codigo = (r.error as { code?: unknown }).code;
    const t = typeof codigo === 'string' ? (traducoes[codigo] ?? PADRAO[codigo]) : undefined;
    if (!t) throw new FalhaDeDependencia('banco', r.error);
    return falha(new ErroDeDominio(t.codigo, t.mensagem));
  }
  const v = esquema.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return sucesso(v.data);
}

const Instante = z.string().min(1);
const Prioridade = z.enum(['P1', 'P2', 'P3', 'P4']);

// ---------------------------------------------------------------------
// Fila (RF-Q08 a RF-Q12)
// ---------------------------------------------------------------------

const RelogioDaFila = z.strictObject({
  estado: z.string(),
  prazo_em: Instante.nullable(),
  pausado_desde: Instante.nullable(),
  iniciado_em: Instante.nullable(),
  concluido_em: Instante.nullable(),
  consumido_minutos: z.number().int(),
  meta_minutos: z.number().int(),
  ultimo_alerta_percentual: z.number().int().nullable(),
  calendario_id: z.number().int().nullable(),
  metrica: z.string(),
});

const LinhaDaFila = z.strictObject({
  id: z.number().int().positive(),
  numero: z.string(),
  tipo: z.string(),
  titulo: z.string(),
  estado: z.string(),
  prioridade: Prioridade.nullable(),
  pode_ler_interno: z.boolean(),
  grupo_id: z.number().int().nullable(),
  grupo_nome: z.string().nullable(),
  responsavel_id: z.string().nullable(),
  responsavel_nome: z.string().nullable(),
  incidente_grave: z.boolean(),
  filhas_abertas: z.number().int().nonnegative(),
  criado_em: Instante,
  atualizado_em: Instante,
  relogio: RelogioDaFila.nullable(),
});
export type LinhaDaFila = z.infer<typeof LinhaDaFila>;

/** A chave da última linha: quatro textos, completados com vazio (G0023-12). */
const Cursor = z.array(z.string()).length(4);
export type CursorDaFila = z.infer<typeof Cursor>;

const PaginaDaFila = z.strictObject({
  linhas: z.array(LinhaDaFila),
  total: z.number().int().nonnegative(),
  total_limitado: z.boolean(),
  cursor: Cursor.nullable(),
  fora_do_grupo: z.boolean(),
});
export type PaginaDaFila = z.infer<typeof PaginaDaFila>;

export type PedidoDaFila = {
  fila: Fila;
  grupoId: number | null;
  filtros: Record<string, unknown>;
  ordem: Ordem;
  sentido: Sentido;
  cursor: CursorDaFila | null;
  limite: number;
};

/** Uma página da fila (`public.ler_fila_do_atendimento`). */
export function lerFila(cliente: ClienteAtendimento, p: PedidoDaFila): Promise<Resultado<PaginaDaFila>> {
  // A lista fechada também aqui: nada fora dela chega ao banco (RF-Q11).
  if (!FILAS.includes(p.fila) || !ORDENS.includes(p.ordem) || !SENTIDOS.includes(p.sentido)) {
    return Promise.resolve(falha(new ErroDeDominio('entrada_invalida', R.entradaInvalida)));
  }
  return chamar(cliente, 'ler_fila_do_atendimento', {
    p_fila: p.fila, p_grupo_id: p.grupoId, p_filtros: p.filtros, p_ordem: p.ordem, p_sentido: p.sentido,
    p_cursor: p.cursor, p_limite: p.limite,
  }, PaginaDaFila);
}

// ---------------------------------------------------------------------
// Resumo (TELA-100 e a moldura)
// ---------------------------------------------------------------------

const Contagem = z.number().int().nonnegative();
const Resumo = z.strictObject({
  do_meu_grupo: Contagem,
  sem_responsavel: Contagem,
  atribuidos_a_mim: Contagem,
  minhas_tarefas: Contagem,
  vencem_na_proxima_hora: Contagem,
  sla_violado: Contagem,
});
export type ResumoDoAtendimento = z.infer<typeof Resumo>;

/** As contagens do console (`public.resumo_do_atendimento`), cada uma até 1.001. */
export function lerResumo(cliente: ClienteAtendimento): Promise<Resultado<ResumoDoAtendimento>> {
  return chamar(cliente, 'resumo_do_atendimento', {}, Resumo);
}

// ---------------------------------------------------------------------
// Registro (TELA-106)
// ---------------------------------------------------------------------

const RelogioDoRegistro = z.strictObject({
  id: z.number().int(),
  estado: z.string(),
  iniciado_em: Instante.nullable(),
  prazo_em: Instante.nullable(),
  pausado_desde: Instante.nullable(),
  minutos_pausados: z.number().int(),
  concluido_em: Instante.nullable(),
  violado_em: Instante.nullable(),
  consumido_minutos: z.number().int(),
  meta_minutos: z.number().int(),
  ultimo_alerta_percentual: z.number().int().nullable(),
  definicao_nome: z.string(),
  metrica: z.string(),
  nivel: z.string(),
  definicao_prioridade: z.string().nullable(),
  definicao_tipo: z.string(),
  definicao_item: z.boolean(),
  calendario_id: z.number().int().nullable(),
});
export type RelogioDoRegistro = z.infer<typeof RelogioDoRegistro>;

const RegistroSemInterno = z.strictObject({
  pode_ler_interno: z.literal(false),
  id: z.number().int().positive(),
  numero: z.string(),
  tipo: z.string(),
  titulo: z.string(),
  estado: z.string(),
  eh_solicitante: z.boolean(),
});

const RegistroCompleto = z.strictObject({
  pode_ler_interno: z.literal(true),
  id: z.number().int().positive(),
  numero: z.string(),
  tipo: z.string(),
  titulo: z.string(),
  descricao: z.string().nullable(),
  estado: z.string(),
  motivo_espera: z.string().nullable(),
  versao: z.number().int(),
  terminal: z.boolean(),
  impacto: z.string().nullable(),
  urgencia: z.string().nullable(),
  prioridade: Prioridade.nullable(),
  prioridade_ajustada: z.boolean(),
  motivo_ajuste_prioridade: z.string().nullable(),
  solicitante_id: z.string().nullable(),
  solicitante_nome: z.string().nullable(),
  aberto_por_nome: z.string().nullable(),
  grupo_id: z.number().int().nullable(),
  grupo_nome: z.string().nullable(),
  responsavel_id: z.string().nullable(),
  responsavel_nome: z.string().nullable(),
  categoria_id: z.number().int().nullable(),
  categoria_nome: z.string().nullable(),
  servico_id: z.number().int().nullable(),
  servico_nome: z.string().nullable(),
  sistemas_afetados: z.string().nullable(),
  canal_abertura: z.string().nullable(),
  pai_numero: z.string().nullable(),
  criado_em: Instante,
  atualizado_em: Instante,
  resolvido_em: Instante.nullable(),
  fechado_em: Instante.nullable(),
  incidente_grave: z.boolean(),
  codigo_resolucao: z.string().nullable(),
  eh_solicitante: z.boolean(),
  pode_atender: z.boolean(),
  pode_assumir: z.boolean(),
  em_copia: z.array(z.strictObject({ id: z.string(), nome: z.string() })),
  relogios: z.array(RelogioDoRegistro),
  filhas: z.array(z.strictObject({
    id: z.number().int(), numero: z.string(), tipo: z.string(), titulo: z.string(), estado: z.string(),
    grupo_nome: z.string().nullable(), terminal: z.boolean(),
  })),
  vinculos: z.array(z.strictObject({
    id: z.number().int(), tipo: z.string(), sentido: z.enum(['saida', 'entrada']), numero: z.string(), titulo: z.string(), estado: z.string(),
  })),
  ultimo_evento: z.strictObject({ criado_em: Instante, ator_nome: z.string().nullable() }).nullable(),
});

const Registro = z.discriminatedUnion('pode_ler_interno', [RegistroSemInterno, RegistroCompleto]).nullable();
export type RegistroDoAtendimento = NonNullable<z.infer<typeof Registro>>;
export type RegistroCompleto = z.infer<typeof RegistroCompleto>;

/** O registro pelo número (`public.ler_registro_do_atendimento`); null quando a pessoa não o vê. */
export async function lerRegistro(cliente: ClienteAtendimento, numero: string): Promise<RegistroDoAtendimento | null> {
  const r = await chamar(cliente, 'ler_registro_do_atendimento', { p_numero: numero }, Registro);
  if (!r.ok) throw new FalhaDeDependencia('banco', r.erro);
  return r.valor;
}

// ---------------------------------------------------------------------
// Linha do tempo (RF-Q18)
// ---------------------------------------------------------------------

const ItemDaAtividade = z.strictObject({
  tipo: z.enum(['nota_publica', 'nota_privada', 'evento']),
  id: z.number().int(),
  criado_em: Instante,
  ator_id: z.string().nullable(),
  ator_nome: z.string().nullable(),
  corpo: z.string().nullable(),
  editada_em: Instante.nullable(),
  excluida_em: Instante.nullable(),
  oculta_em: Instante.nullable(),
  resumo: z.string().nullable(),
  tipo_evento: z.string().nullable(),
});
export type ItemDaAtividade = z.infer<typeof ItemDaAtividade>;

/** A chave `(criado_em, tipo, id)` do último item, como textos. */
const CursorDaAtividade = z.array(z.string()).length(3);
export type CursorDaAtividade = z.infer<typeof CursorDaAtividade>;

/** Null quando o registro não existe. */
const PaginaDaAtividade = z.strictObject({ itens: z.array(ItemDaAtividade), cursor: CursorDaAtividade.nullable() }).nullable();
export type PaginaDaAtividade = z.infer<typeof PaginaDaAtividade>;

export const FILTROS_DA_ATIVIDADE = ['tudo', 'notas', 'mudancas'] as const;
export type FiltroDaAtividade = (typeof FILTROS_DA_ATIVIDADE)[number];

/** Uma página da linha do tempo (`public.ler_atividade_do_registro`). */
export function lerAtividade(
  cliente: ClienteAtendimento, tarefaId: number, filtro: FiltroDaAtividade, antes: CursorDaAtividade | null, limite: number,
): Promise<Resultado<PaginaDaAtividade>> {
  return chamar(cliente, 'ler_atividade_do_registro', { p_tarefa_id: tarefaId, p_filtro: filtro, p_antes: antes, p_limite: limite }, PaginaDaAtividade);
}

// ---------------------------------------------------------------------
// Gravações (RF-Q24, RF-Q25)
// ---------------------------------------------------------------------

const Assumido = z.discriminatedUnion('resultado', [
  z.strictObject({ resultado: z.literal('assumido'), id: z.number().int(), numero: z.string(), versao: z.number().int(), estado: z.string() }),
  z.strictObject({ resultado: z.literal('ja_responsavel'), id: z.number().int(), numero: z.string(), versao: z.number().int() }),
  z.strictObject({
    resultado: z.literal('ja_assumido'), id: z.number().int(), numero: z.string(), versao: z.number().int(),
    responsavel_id: z.string(), responsavel_nome: z.string().nullable(),
  }),
]);
export type ResultadoDoAssumir = z.infer<typeof Assumido>;

/**
 * Assume o registro (`public.assumir_registro`). `22023` é o registro sem
 * grupo (G0023-07); `42501`, quem não é do grupo (G0023-03).
 */
export function assumir(cliente: ClienteAtendimento, tarefaId: number, idCorrelacao: string): Promise<Resultado<ResultadoDoAssumir>> {
  return chamar(cliente, 'assumir_registro', { p_tarefa_id: tarefaId, p_id_correlacao: idCorrelacao }, Assumido, {
    '22023': { codigo: 'entrada_invalida', mensagem: A.assumirSemGrupo },
    '42501': { codigo: 'sem_permissao', mensagem: R.naoEncontrado },
  });
}

export type Classificacao = {
  tarefaId: number;
  versao: number;
  titulo: string;
  descricao: string | null;
  categoriaId: number | null;
  servicoId: number | null;
  sistemasAfetados: string | null;
};

const Classificado = z.strictObject({ id: z.number().int().positive(), versao: z.number().int() });

/** Grava título, descrição, categoria, serviço e sistema afetado (`public.classificar_registro`). */
export function classificar(cliente: ClienteAtendimento, c: Classificacao, idCorrelacao: string): Promise<Resultado<{ id: number; versao: number }>> {
  return chamar(cliente, 'classificar_registro', {
    p_tarefa_id: c.tarefaId, p_versao: c.versao, p_titulo: c.titulo, p_descricao: c.descricao,
    p_categoria_id: c.categoriaId, p_servico_id: c.servicoId, p_sistemas_afetados: c.sistemasAfetados,
    p_id_correlacao: idCorrelacao,
  }, Classificado);
}

// ---------------------------------------------------------------------
// Vínculos e duplicado (spec 0024, leva A1)
// ---------------------------------------------------------------------

/** Corrida entre o fechamento e outro vínculo do mesmo par: a pessoa tenta de novo. */
const CONCORRENCIA: Traducao = { codigo: 'regra_violada', mensagem: A.tenteDeNovo };

const Duplicado = z.strictObject({
  id: z.number().int().positive(),
  numero: z.string(),
  estado: z.string(),
  versao: z.number().int(),
  original: z.strictObject({ numero: z.string() }),
  tarefas_canceladas: z.number().int().nonnegative(),
});
export type ResultadoDoDuplicado = z.infer<typeof Duplicado>;

/**
 * Fecha o incidente como duplicado do original (`public.marcar_duplicado`):
 * o vínculo, o estado e os efeitos numa transação.
 *
 * @returns 404 para o original que a pessoa não vê, 422 quando o banco recusa o par.
 */
export function marcarDuplicado(
  cliente: ClienteAtendimento, tarefaId: number, versao: number, originalNumero: string, idCorrelacao: string,
): Promise<Resultado<ResultadoDoDuplicado>> {
  return chamar(cliente, 'marcar_duplicado', {
    p_tarefa_id: tarefaId, p_versao: versao, p_original_numero: originalNumero, p_id_correlacao: idCorrelacao,
  }, Duplicado, {
    P0002: { codigo: 'nao_encontrado', mensagem: A.originalNaoEncontrado },
    '23514': { codigo: 'regra_violada', mensagem: A.duplicadoRecusado },
    '42501': { codigo: 'sem_permissao', mensagem: A.duplicadoSemPermissao },
    '40P01': CONCORRENCIA,
    '55P03': CONCORRENCIA,
  });
}

const Desfeito = z.strictObject({ id: z.number().int().positive(), tipo: z.string() });

/** Desfaz um vínculo de que o incidente é a origem (`public.desfazer_vinculo`). */
export function desfazerVinculo(cliente: ClienteAtendimento, vinculoId: number, idCorrelacao: string): Promise<Resultado<{ id: number; tipo: string }>> {
  return chamar(cliente, 'desfazer_vinculo', { p_vinculo_id: vinculoId, p_id_correlacao: idCorrelacao }, Desfeito, {
    P0002: { codigo: 'nao_encontrado', mensagem: A.vinculoNaoEncontrado },
    '23514': { codigo: 'regra_violada', mensagem: A.vinculoNaoSeDesfaz },
    '40P01': CONCORRENCIA,
    '55P03': CONCORRENCIA,
  });
}

const Reaberturas = z.array(z.object({ reaberturas: z.number().int().nonnegative() }));

/** Quantas vezes o incidente foi reaberto (RF-IN09); 0 quando a pessoa não o lê. */
export async function lerReaberturas(cliente: ClienteAtendimento, tarefaId: number): Promise<number> {
  const linhas = await ler(Reaberturas, () => consulta(cliente, 'tarefas', 'reaberturas').eq('id', tarefaId));
  return linhas[0]?.reaberturas ?? 0;
}

// ---------------------------------------------------------------------
// Spec 0024, entrega B2: prioridade, impacto e urgência, escalonamento e
// incidente grave. As respostas são de forma fixa (esquema estrito).
// ---------------------------------------------------------------------

const RespostaDaPrioridade = z.strictObject({
  id: z.number().int().positive(), versao: z.number().int().positive(), prioridade: Prioridade, calculada: Prioridade,
});
export type RespostaDaPrioridade = z.infer<typeof RespostaDaPrioridade>;
const ESPERA: Partial<Record<string, Traducao>> = { '40P01': CONCORRENCIA, '55P03': CONCORRENCIA, '25000': CONCORRENCIA };

/** Ajuste do coordenador fora da matriz (`public.ajustar_prioridade`, TELA-119). */
export function ajustarPrioridade(
  cliente: ClienteAtendimento, tarefaId: number, versao: number, prioridade: string, motivo: string, idCorrelacao: string,
): Promise<Resultado<RespostaDaPrioridade>> {
  return chamar(cliente, 'ajustar_prioridade', {
    p_tarefa_id: tarefaId, p_versao: versao, p_prioridade: prioridade, p_motivo: motivo, p_id_correlacao: idCorrelacao,
  }, RespostaDaPrioridade, {
    '42501': { codigo: 'sem_permissao', mensagem: A.ajusteSemPermissao },
    '22023': { codigo: 'entrada_invalida', mensagem: A.ajusteIgualACalculada },
    '23514': { codigo: 'regra_violada', mensagem: A.acaoEmEncerrado },
    ...ESPERA,
  });
}

/** Volta à prioridade da matriz (`public.voltar_prioridade_calculada`). */
export function voltarPrioridadeCalculada(
  cliente: ClienteAtendimento, tarefaId: number, versao: number, idCorrelacao: string,
): Promise<Resultado<RespostaDaPrioridade>> {
  return chamar(cliente, 'voltar_prioridade_calculada', { p_tarefa_id: tarefaId, p_versao: versao, p_id_correlacao: idCorrelacao }, RespostaDaPrioridade, {
    '42501': { codigo: 'sem_permissao', mensagem: A.ajusteSemPermissao },
    '22023': { codigo: 'entrada_invalida', mensagem: A.nadaMudou },
    '23514': { codigo: 'regra_violada', mensagem: A.acaoEmEncerrado },
    ...ESPERA,
  });
}

/** Impacto e urgência pela matriz, sem descer do piso (`public.alterar_impacto_e_urgencia`). */
export function alterarImpactoEUrgencia(
  cliente: ClienteAtendimento, tarefaId: number, versao: number, impacto: string, urgencia: string, idCorrelacao: string,
): Promise<Resultado<RespostaDaPrioridade>> {
  return chamar(cliente, 'alterar_impacto_e_urgencia', {
    p_tarefa_id: tarefaId, p_versao: versao, p_impacto: impacto, p_urgencia: urgencia, p_id_correlacao: idCorrelacao,
  }, RespostaDaPrioridade, {
    '22023': { codigo: 'entrada_invalida', mensagem: A.nadaMudou },
    '23514': { codigo: 'regra_violada', mensagem: A.acaoEmEncerrado },
    ...ESPERA,
  });
}

const Escalado = z.strictObject({
  id: z.number().int().positive(), versao: z.number().int().positive(), escalonamento_id: z.number().int().positive(),
  avisados: z.number().int().nonnegative(), visivel: z.boolean(),
});
export type Escalado = z.infer<typeof Escalado>;
export type Escalonamento =
  | { tipo: 'funcional'; tarefaId: number; versao: number; grupoId: number; nivel: 'N2' | 'N3'; motivo: string }
  | { tipo: 'hierarquico'; tarefaId: number; versao: number; motivo: string };

/** Escalonamento funcional ou hierárquico (`public.escalar_registro`, TELA-120). */
export function escalarRegistro(cliente: ClienteAtendimento, e: Escalonamento, idCorrelacao: string): Promise<Resultado<Escalado>> {
  return chamar(cliente, 'escalar_registro', {
    p_tarefa_id: e.tarefaId, p_versao: e.versao, p_tipo: e.tipo, p_motivo: e.motivo,
    p_grupo_destino_id: e.tipo === 'funcional' ? e.grupoId : null, p_nivel: e.tipo === 'funcional' ? e.nivel : null,
    p_id_correlacao: idCorrelacao,
  }, Escalado, {
    '42501': { codigo: 'sem_permissao', mensagem: A.escalarSemPermissao },
    '22023': { codigo: 'entrada_invalida', mensagem: A.destinoInvalido },
    '23514': { codigo: 'regra_violada', mensagem: A.escalarRecusado },
    '54000': { codigo: 'limite_de_taxa', mensagem: A.muitosEscalonamentos },
    ...ESPERA,
  });
}

const Grave = z.strictObject({ id: z.number().int().positive(), versao: z.number().int().positive(), incidente_grave: z.boolean() });

/** Declara ou retira o incidente grave (`public.definir_incidente_grave`, TELA-122). */
export function definirIncidenteGrave(
  cliente: ClienteAtendimento, tarefaId: number, versao: number, grave: boolean, motivo: string, idCorrelacao: string,
): Promise<Resultado<z.infer<typeof Grave>>> {
  return chamar(cliente, 'definir_incidente_grave', {
    p_tarefa_id: tarefaId, p_versao: versao, p_grave: grave, p_motivo: motivo, p_id_correlacao: idCorrelacao,
  }, Grave, {
    '42501': { codigo: 'sem_permissao', mensagem: A.graveSemPermissao },
    '22023': { codigo: 'entrada_invalida', mensagem: A.nadaMudou },
    '23514': { codigo: 'regra_violada', mensagem: A.graveForaDaFaixa },
    ...ESPERA,
  });
}

const Justificado = z.strictObject({ id: z.number().int().positive(), versao: z.number().int().positive() });

/** Encerramento do grave sem análise de causa (`public.justificar_sem_analise_de_causa`). */
export function justificarSemAnaliseDeCausa(
  cliente: ClienteAtendimento, tarefaId: number, versao: number, justificativa: string, idCorrelacao: string,
): Promise<Resultado<z.infer<typeof Justificado>>> {
  return chamar(cliente, 'justificar_sem_analise_de_causa', {
    p_tarefa_id: tarefaId, p_versao: versao, p_justificativa: justificativa, p_id_correlacao: idCorrelacao,
  }, Justificado, {
    '42501': { codigo: 'sem_permissao', mensagem: A.graveSemPermissao },
    '22023': { codigo: 'entrada_invalida', mensagem: A.nadaMudou },
    '23514': { codigo: 'regra_violada', mensagem: A.acaoEmEncerrado },
    ...ESPERA,
  });
}

/** O que a B2 acrescenta à tela do incidente, lido pela Data API (sem chave nova nos esquemas estritos). */
export type EstadoDaB2 = {
  semAnaliseDeCausa: boolean;
  /** Registro sensível: o escalonamento funcional não vale (segue pela reatribuição). */
  sensivel: boolean;
  /** Nome de quem fez o último ajuste, quando a prioridade está ajustada e o evento é legível. */
  ajustadaPor: string | null;
  /** O último escalonamento legível. */
  escalonamento: { tipo: 'funcional' | 'hierarquico'; nivel: 'N2' | 'N3' | null } | null;
};

const SemAnalise = z.array(z.object({ sem_analise_de_causa: z.boolean() }));
const Sensivel = z.array(z.object({ sensivel: z.boolean() }));
const UltimoAjuste = z.array(z.object({ ator_id: z.string().nullable(), dados: z.unknown() }));
const UltimoEscalonamento = z.array(z.object({ tipo: z.enum(['funcional', 'hierarquico']), nivel: z.enum(['N2', 'N3']).nullable() }));
const NomeDaPessoa = z.array(z.object({ nome: z.string() }));

/** Leituras da B2 para a TELA-106; o que a pessoa não lê volta vazio. */
/**
 * A justificativa do grave sem problema (RF-IN25), pela Data API e sob a RLS
 * da pessoa: completa o contexto da resolução, que `contexto_de_acao` não traz.
 * Sem linha, `false` (a porta TypeScript continua pedindo o problema).
 *
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerSemAnaliseDeCausa(cliente: ClienteAtendimento, tarefaId: number): Promise<boolean> {
  const linhas = await ler(SemAnalise, () => consulta(cliente, 'incidentes', 'sem_analise_de_causa').eq('id', tarefaId));
  return linhas[0]?.sem_analise_de_causa ?? false;
}

/**
 * O estado da B2 que a página do incidente mostra, pela Data API e sob a RLS
 * da pessoa: a justificativa, a marca de sensível, quem fez o último ajuste
 * (só quando `ajustada`) e o último escalonamento.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param tarefaId - O incidente.
 * @param ajustada - Se a prioridade está ajustada (lê o autor só então).
 * @returns O estado; sem linha, os valores neutros.
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerEstadoDaB2(cliente: ClienteAtendimento, tarefaId: number, ajustada: boolean): Promise<EstadoDaB2> {
  const [sem, sensivel, ajustes, escalonamentos] = await Promise.all([
    ler(SemAnalise, () => consulta(cliente, 'incidentes', 'sem_analise_de_causa').eq('id', tarefaId)),
    ler(Sensivel, () => consulta(cliente, 'tarefas', 'sensivel').eq('id', tarefaId)),
    ajustada
      ? ler(UltimoAjuste, () => consulta(cliente, 'eventos_atividade', 'ator_id, dados').eq('tarefa_id', tarefaId)
        .eq('tipo_evento', 'prioridade_alterada').order('criado_em', { ascending: false }).limit(1))
      : Promise.resolve([]),
    ler(UltimoEscalonamento, () => consulta(cliente, 'escalonamentos', 'tipo, nivel').eq('tarefa_id', tarefaId)
      .order('criado_em', { ascending: false }).limit(1)),
  ]);
  const ajuste = ajustes[0];
  const fezAjuste = ajuste && typeof ajuste.dados === 'object' && ajuste.dados !== null && (ajuste.dados as { ajuste?: unknown }).ajuste === true;
  let ajustadaPor: string | null = null;
  if (fezAjuste && ajuste.ator_id) {
    const nomes = await ler(NomeDaPessoa, () => consulta(cliente, 'perfis', 'nome').eq('id', ajuste.ator_id as string));
    ajustadaPor = nomes[0]?.nome ?? null;
  }
  return { semAnaliseDeCausa: sem[0]?.sem_analise_de_causa ?? false, sensivel: sensivel[0]?.sensivel ?? false, ajustadaPor, escalonamento: escalonamentos[0] ?? null };
}

// ---------------------------------------------------------------------
// Referências das telas (Data API)
// ---------------------------------------------------------------------

const Calendarios = z.array(z.object({ id: z.number().int(), fuso: z.string(), vinte_quatro_sete: z.boolean() }));
const Horarios = z.array(z.object({ calendario_id: z.number().int(), dia_semana: z.number().int(), inicio: z.string(), fim: z.string() }));
const Feriados = z.array(z.object({ calendario_id: z.number().int(), data: z.string() }));

/**
 * Os calendários de uma página, uma leitura por tabela (RF-Q28): nunca um
 * por linha da fila.
 */
export async function lerCalendarios(cliente: ClienteAtendimento, ids: readonly number[]): Promise<Map<number, Calendario>> {
  const unicos = [...new Set(ids)];
  const mapa = new Map<number, Calendario>();
  if (unicos.length === 0) return mapa;
  const [cals, horarios, feriados] = await Promise.all([
    ler(Calendarios, () => consulta(cliente, 'calendarios', 'id, fuso, vinte_quatro_sete').in('id', unicos)),
    ler(Horarios, () => consulta(cliente, 'horarios_expediente', 'calendario_id, dia_semana, inicio, fim').in('calendario_id', unicos)),
    ler(Feriados, () => consulta(cliente, 'feriados', 'calendario_id, data').in('calendario_id', unicos)),
  ]);
  for (const c of cals) {
    mapa.set(c.id, {
      fuso: c.fuso,
      vinteQuatroSete: c.vinte_quatro_sete,
      horarios: horarios.filter((h) => h.calendario_id === c.id)
        .map((h) => ({ diaSemana: h.dia_semana, inicio: h.inicio.slice(0, 5), fim: h.fim.slice(0, 5) })),
      feriados: feriados.filter((f) => f.calendario_id === c.id).map((f) => f.data),
    });
  }
  return mapa;
}

const Opcao = z.object({ id: z.number().int(), nome: z.string() });
export type Opcao = z.infer<typeof Opcao>;

const MotivosDeEspera = z.array(z.object({ codigo: z.string(), rotulo: z.string(), pausa_sla: z.boolean() }));
const Codigos = z.array(z.object({ codigo: z.string(), rotulo: z.string(), de_sistema: z.boolean() }));
const MotivosDeCancelamento = z.array(z.object({ id: z.number().int(), rotulo: z.string(), uso: z.string(), exige_texto: z.boolean() }));

export type ReferenciasDoIncidente = {
  motivosDeEspera: { codigo: string; rotulo: string; pausaSla: boolean }[];
  codigosDeResolucao: { codigo: string; rotulo: string }[];
  motivosDeCancelamento: { id: number; rotulo: string; exigeTexto: boolean }[];
  /** Ativas, do tipo do registro e sem `sensivel` (G0023-01). */
  categorias: Opcao[];
  servicos: Opcao[];
  grupos: Opcao[];
};

const CODIGOS_SO_DO_SISTEMA = new Set(['duplicado', 'resolvido_pela_origem']);

/**
 * As listas dos diálogos e da edição do incidente, só as ativas e na ordem de
 * exibição. `tipo` escolhe os motivos de cancelamento (o RITM da spec 0028
 * usa os de `item_requisicao`; a ITASK,
 * os de `tarefa_incidente`).
 */
export async function lerReferenciasDoIncidente(
  cliente: ClienteAtendimento, tipo: 'incidente' | 'item_requisicao' | 'tarefa_incidente' = 'incidente',
): Promise<ReferenciasDoIncidente> {
  const [esperas, codigos, cancelamentos, categorias, servicos, grupos] = await Promise.all([
    ler(MotivosDeEspera, () => consulta(cliente, 'motivos_espera', 'codigo, rotulo, pausa_sla').eq('ativo', true).order('rotulo', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(Codigos, () => consulta(cliente, 'codigos_resolucao', 'codigo, rotulo, de_sistema').eq('ativo', true).eq('tipo', 'incidente')
      .order('ordem', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(MotivosDeCancelamento, () => consulta(cliente, 'motivos_cancelamento', 'id, rotulo, uso, exige_texto').eq('ativo', true).eq('tipo', tipo)
      .in('uso', ['agente', 'ambos']).order('ordem', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(z.array(Opcao), () => consulta(cliente, 'categorias_registro', 'id, nome').eq('ativo', true).eq('tipo', 'incidente').eq('sensivel', false)
      .order('nome', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(z.array(Opcao), () => consulta(cliente, 'servicos', 'id, nome').eq('ativo', true).order('nome', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(z.array(Opcao), () => consulta(cliente, 'grupos', 'id, nome').eq('ativo', true).order('nome', { ascending: true }).limit(TETO_DAS_LISTAS)),
  ]);
  return {
    motivosDeEspera: esperas.map((m) => ({ codigo: m.codigo, rotulo: m.rotulo, pausaSla: m.pausa_sla })),
    codigosDeResolucao: codigos.filter((c) => !c.de_sistema && !CODIGOS_SO_DO_SISTEMA.has(c.codigo)).map((c) => ({ codigo: c.codigo, rotulo: c.rotulo })),
    motivosDeCancelamento: cancelamentos.map((m) => ({ id: m.id, rotulo: m.rotulo, exigeTexto: m.exige_texto })),
    categorias,
    servicos,
    grupos,
  };
}

const Membros = z.array(z.object({ usuario_id: z.string() }));
const Pessoas = z.array(z.object({ id: z.string(), nome: z.string(), ativo: z.boolean() }));

/** Membros ativos de um grupo, por nome, para o responsável do diálogo de atribuição. */
export async function lerMembrosDoGrupo(cliente: ClienteAtendimento, grupoId: number): Promise<{ id: string; nome: string }[]> {
  const membros = await ler(Membros, () => consulta(cliente, 'membros_grupo', 'usuario_id').eq('grupo_id', grupoId).limit(TETO_DAS_LISTAS));
  if (membros.length === 0) return [];
  const pessoas = await ler(Pessoas, () => consulta(cliente, 'perfis', 'id, nome, ativo').in('id', membros.map((m) => m.usuario_id)).limit(TETO_DAS_LISTAS));
  return pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

const GrupoAtivo = z.array(z.object({ id: z.number().int(), nome: z.string(), ativo: z.boolean() }));

/** O grupo da rota `/filas/grupos/[grupo]`: null quando não existe ou está inativo (404). */
export async function lerGrupo(cliente: ClienteAtendimento, grupoId: number): Promise<Opcao | null> {
  const linhas = await ler(GrupoAtivo, () => consulta(cliente, 'grupos', 'id, nome, ativo').eq('id', grupoId).limit(1));
  const g = linhas[0];
  return g && g.ativo ? { id: g.id, nome: g.nome } : null;
}

// ---------------------------------------------------------------------
// Notas, linha do tempo completa, histórico e tarefa (spec 0024, leva A2)
// ---------------------------------------------------------------------

export const FORMATOS_DE_NOTA = ['texto', 'markdown_nota'] as const;

const ItemDaLinha = z.strictObject({
  id: z.number().int(),
  tipo: z.enum(['nota_publica', 'nota_privada', 'evento']),
  em: Instante,
  autor: z.string().nullable(),
  texto: z.string().nullable(),
  formato: z.enum(FORMATOS_DE_NOTA),
  privada: z.boolean(),
  editada_em: Instante.nullable(),
  excluida_em: Instante.nullable(),
  oculta_em: Instante.nullable(),
  tarefa_numero: z.string().nullable(),
  nota_id: z.number().int().nullable(),
  alteravel: z.boolean(),
});
export type ItemDaLinha = z.infer<typeof ItemDaLinha>;

/** Null quando o registro não existe ou a pessoa não lê o interno dele. */
const PaginaDaLinha = z.strictObject({ itens: z.array(ItemDaLinha), proximo: CursorDaAtividade.nullable() }).nullable();

/** Uma página da linha do tempo, com as notas das ITASK quando pedidas (`public.ler_linha_do_tempo`). */
export function lerLinhaCompleta(
  cliente: ClienteAtendimento, tarefaId: number, filtro: FiltroDaAtividade, notasDasTarefas: boolean,
  antes: CursorDaAtividade | null, limite: number,
): Promise<Resultado<z.infer<typeof PaginaDaLinha>>> {
  return chamar(cliente, 'ler_linha_do_tempo', {
    p_tarefa_id: tarefaId, p_filtro: filtro, p_notas_das_tarefas: notasDasTarefas, p_antes: antes, p_limite: limite,
  }, PaginaDaLinha);
}

const ItemDoHistorico = z.strictObject({
  id: z.number().int(),
  em: Instante,
  quem: z.string().nullable(),
  tipo_de_ator: z.string(),
  operacao: z.enum(['inclusao', 'alteracao', 'exclusao']),
  objeto: z.enum(['registro', 'vinculo', 'nota_publica', 'nota_privada']),
  mudancas: z.array(z.strictObject({ campo: z.string(), de: z.string().nullable(), para: z.string().nullable() })),
});
export type ItemDoHistorico = z.infer<typeof ItemDoHistorico>;

const PaginaDoHistorico = z.strictObject({ itens: z.array(ItemDoHistorico), proximo: z.number().int().nullable() });
export type PaginaDoHistorico = z.infer<typeof PaginaDoHistorico>;

/** O histórico de campos (`public.ler_historico_do_registro`). */
export function lerHistorico(cliente: ClienteAtendimento, tarefaId: number, antes: number | null, limite: number): Promise<Resultado<PaginaDoHistorico>> {
  return chamar(cliente, 'ler_historico_do_registro', { p_tarefa_id: tarefaId, p_antes: antes, p_limite: limite }, PaginaDoHistorico);
}

const TarefaDeIncidente = z.strictObject({
  id: z.number().int().positive(),
  numero: z.string(),
  versao: z.number().int(),
  estado: z.string(),
  titulo: z.string(),
  descricao: z.string().nullable(),
  motivo_espera: z.string().nullable(),
  terminal: z.boolean(),
  grupo: z.string().nullable(),
  grupo_id: z.number().int().nullable(),
  responsavel: z.string().nullable(),
  responsavel_id: z.string().nullable(),
  pode_atender: z.boolean(),
  pode_assumir: z.boolean(),
  pai: z.strictObject({ numero: z.string(), titulo: z.string(), estado: z.string() }).nullable(),
}).nullable();
export type TarefaDeIncidente = NonNullable<z.infer<typeof TarefaDeIncidente>>;

/** A ITASK pelo número; null quando não é tarefa de incidente que a pessoa lê. */
export async function lerTarefaDeIncidente(cliente: ClienteAtendimento, numero: string): Promise<TarefaDeIncidente | null> {
  const r = await chamar(cliente, 'ler_tarefa_de_incidente', { p_numero: numero }, TarefaDeIncidente);
  if (!r.ok) throw new FalhaDeDependencia('banco', r.erro);
  return r.valor;
}

// ---------------------------------------------------------------------
// RITM no console e cancelamento do pedido (spec 0028, entrega B)
// ---------------------------------------------------------------------

const RespostaDoFormulario = z.strictObject({ rotulo: z.string(), tipo: z.string(), valor: z.string().nullable() });

const TarefaDoRitm = z.discriminatedUnion('completa', [
  z.strictObject({
    completa: z.literal(true), numero: z.string(), titulo: z.string(), estado: z.string(), etapa: z.number().int(),
    grupo_nome: z.string().nullable(), aguarda: z.string().nullable(), responsavel_nome: z.string().nullable(), prazo_em: Instante.nullable(),
  }),
  z.strictObject({
    completa: z.literal(false), numero: z.string(), titulo: z.string(), estado: z.string(), etapa: z.number().int(),
    grupo_nome: z.string().nullable(), aguarda: z.string().nullable(),
  }),
]);
export type TarefaDoRitm = z.infer<typeof TarefaDoRitm>;

export const Ritm = z.strictObject({
  id: z.number().int().positive(),
  numero: z.string(),
  versao: z.number().int(),
  item: z.strictObject({ nome: z.string(), quantidade: z.number().int() }).nullable(),
  solicitante: z.string().nullable(),
  beneficiario: z.string().nullable(),
  requisicao: z.strictObject({ numero: z.string(), criado_em: Instante }).nullable(),
  respostas: z.array(RespostaDoFormulario),
  itens_irmaos: z.array(z.strictObject({ numero: z.string(), titulo: z.string(), estado: z.string() })),
  tarefas: z.array(TarefaDoRitm),
  aprovacoes: z.array(z.strictObject({
    numero: z.string(), nivel: z.number().int(), estado: z.string(), aprovador: z.string().nullable(),
    delegado_de: z.string().nullable(), decidido_em: Instante.nullable(), canal: z.string().nullable(),
  })),
  pode: z.strictObject({
    atender: z.boolean(), assumir: z.boolean(), concluir: z.boolean(), cancelar: z.boolean(), nota: z.boolean(),
  }),
});
export type Ritm = z.infer<typeof Ritm>;

/** A parte do RITM (`public.ler_ritm_do_atendimento`); null quando a pessoa não o atende (404). */
export async function lerRitm(cliente: ClienteAtendimento, numero: string): Promise<Ritm | null> {
  const r = await chamar(cliente, 'ler_ritm_do_atendimento', { p_numero: numero }, Ritm.nullable());
  if (!r.ok) throw new FalhaDeDependencia('banco', r.erro);
  return r.valor;
}

// ---------------------------------------------------------------------
// Leva C1 da spec 0024 (seção 18.2): aprovações e erro conhecido do registro.
// ---------------------------------------------------------------------

export const AprovacaoDoRegistro = z.strictObject({
  numero: z.string(), nivel: z.number().int(), conjunto: z.number().int(), estado: z.string(), aprovador: z.string().nullable(),
  delegado_de: z.string().nullable(), decidido_em: Instante.nullable(), canal: z.string().nullable(),
});
export type AprovacaoDoRegistro = z.infer<typeof AprovacaoDoRegistro>;

/** Aprovações do registro (`public.ler_aprovacoes_do_registro`); null quando a pessoa não o vê. */
export async function lerAprovacoesDoRegistro(cliente: ClienteAtendimento, tarefaId: number): Promise<AprovacaoDoRegistro[] | null> {
  return ler(z.array(AprovacaoDoRegistro).nullable(), () => cliente.rpc('ler_aprovacoes_do_registro', { p_tarefa_id: tarefaId }));
}

export const ErroConhecidoDoRegistro = z.strictObject({
  id: z.number().int().positive(), numero: z.string(), titulo: z.string(), contorno: z.string().nullable(),
  legivel_pelo_solicitante: z.boolean(),
});
export type ErroConhecidoDoRegistro = z.infer<typeof ErroConhecidoDoRegistro>;

/** Até 3 erros conhecidos do serviço do registro (`public.erros_conhecidos_do_registro`); null quando a pessoa não o vê. */
export async function lerErrosConhecidosDoRegistro(cliente: ClienteAtendimento, tarefaId: number): Promise<ErroConhecidoDoRegistro[] | null> {
  return ler(z.array(ErroConhecidoDoRegistro).max(3).nullable(), () => cliente.rpc('erros_conhecidos_do_registro', { p_tarefa_id: tarefaId }));
}

const CopiaIncluida = z.strictObject({ incluido: z.boolean(), em_copia: z.number().int().nonnegative() });
const CopiaRetirada = z.strictObject({ retirado: z.literal(true) });

/** A recusa da cópia pelo código e pelo `detail` (seção 18.3 da spec 0024). */
function recusaDaCopia(erro: unknown): ErroDeDominio | null {
  const e = erro as { code?: unknown; details?: unknown };
  const detalhe = typeof e.details === 'string' ? e.details : '';
  switch (e.code) {
    case '42501': return new ErroDeDominio('sem_permissao', A.copiaSemPermissao);
    case 'P0002': return new ErroDeDominio('nao_encontrado', A.copiaNaoEncontrada);
    case '22023': return new ErroDeDominio('entrada_invalida', detalhe === 'lote' ? A.copiaOutroLote : A.copiaPessoaInvalida);
    case '23514': return new ErroDeDominio('regra_violada', detalhe === 'teto' ? A.copiaTeto : A.copiaRecusada);
    default: return null;
  }
}

function chamarCopia<S extends z.ZodType>(cliente: ClienteAtendimento, nome: string, argumentos: Record<string, unknown>, esquema: S): Promise<Resultado<z.infer<S>>> {
  return chamarComRecusa(cliente, nome, argumentos, esquema, recusaDaCopia);
}

async function chamarComRecusa<S extends z.ZodType>(cliente: ClienteAtendimento, nome: string, argumentos: Record<string, unknown>, esquema: S,
  recusa: (erro: unknown) => ErroDeDominio | null): Promise<Resultado<z.infer<S>>> {
  let r: Resposta;
  try {
    r = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) {
    const e = recusa(r.error);
    if (!e) throw new FalhaDeDependencia('banco', r.error);
    return falha(e);
  }
  const v = esquema.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return sucesso(v.data);
}

const FilhosAbertos = z.strictObject({ abertos: z.number().int().nonnegative(), restritos: z.number().int().nonnegative() });
export type FilhosAbertos = z.infer<typeof FilhosAbertos>;
const FilhosRespondidos = z.strictObject({ respondidos: z.number().int().nonnegative(), recusados: z.number().int().nonnegative() });
const FilhosResolvidos = z.strictObject({ resolvidos: z.number().int().nonnegative(), recusados: z.number().int().nonnegative() });

/** A recusa da ação nos filhos (spec 0024, leva C2b). */
function recusaNosFilhos(erro: unknown): ErroDeDominio | null {
  const e = erro as { code?: unknown; details?: unknown };
  const detalhe = typeof e.details === 'string' ? e.details : '';
  switch (e.code) {
    case '42501': return new ErroDeDominio('sem_permissao', A.filhosSemPermissao);
    case 'P0002': return new ErroDeDominio('nao_encontrado', A.copiaNaoEncontrada);
    case '40001': return new ErroDeDominio('conflito_de_versao', A.filhosVersao);
    case '22023': return new ErroDeDominio('entrada_invalida', A.filhosRespostaInvalida);
    case '23514': return new ErroDeDominio('regra_violada', detalhe === 'pai' ? A.filhosPaiAberto : A.filhosRecusados);
    case '54000': return new ErroDeDominio(detalhe === 'teto' ? 'regra_violada' : 'limite_de_taxa', detalhe === 'teto' ? A.filhosDemais : A.escritasDemais);
    default: return null;
  }
}

/** Quantos filhos abertos o pai tem; null para quem não atende o pai (`public.contar_filhos_abertos`). */
export function lerFilhosAbertos(cliente: ClienteAtendimento, paiId: number): Promise<FilhosAbertos | null> {
  return ler(FilhosAbertos.nullable(), () => cliente.rpc('contar_filhos_abertos', { p_pai_id: paiId }));
}

/** A resposta pública do pai aos filhos abertos (`public.responder_aos_filhos`). */
export function responderAosFilhos(cliente: ClienteAtendimento, paiId: number, corpo: string, idCorrelacao: string) {
  return chamarComRecusa(cliente, 'responder_aos_filhos', { p_pai_id: paiId, p_corpo: corpo, p_id_correlacao: idCorrelacao }, FilhosRespondidos, recusaNosFilhos);
}

/** Resolve os filhos abertos com a solução do pai já resolvido (`public.resolver_com_filhos`). */
export function resolverComFilhos(cliente: ClienteAtendimento, paiId: number, versao: number, idCorrelacao: string) {
  return chamarComRecusa(cliente, 'resolver_com_filhos', { p_pai_id: paiId, p_versao: versao, p_id_correlacao: idCorrelacao }, FilhosResolvidos, recusaNosFilhos);
}

/** Inclui a pessoa em cópia no incidente (`public.incluir_em_copia`). */
export function incluirEmCopia(cliente: ClienteAtendimento, tarefaId: number, usuarioId: string, idCorrelacao: string) {
  return chamarCopia(cliente, 'incluir_em_copia', { p_tarefa_id: tarefaId, p_usuario_id: usuarioId, p_id_correlacao: idCorrelacao }, CopiaIncluida);
}

/** Retira a pessoa da cópia (`public.retirar_de_copia`). */
export function retirarDeCopia(cliente: ClienteAtendimento, tarefaId: number, usuarioId: string, idCorrelacao: string) {
  return chamarCopia(cliente, 'retirar_de_copia', { p_tarefa_id: tarefaId, p_usuario_id: usuarioId, p_id_correlacao: idCorrelacao }, CopiaRetirada);
}

const NotaGravada = z.strictObject({ id: z.number().int(), tarefa_id: z.number().int(), privada: z.boolean() });

/** Nota de quem atende, com formatação (`public.adicionar_nota_formatada`). */
export async function adicionarNotaFormatada(
  cliente: ClienteAtendimento, tarefaId: number, corpo: string, privada: boolean, idCorrelacao: string,
): Promise<Resultado<{ id: number }>> {
  const r = await chamar(cliente, 'adicionar_nota_formatada', {
    p_tarefa_id: tarefaId, p_corpo: corpo, p_privada: privada, p_id_correlacao: idCorrelacao,
  }, NotaGravada);
  return r.ok ? sucesso({ id: r.valor.id }) : r;
}

const DA_NOTA: Partial<Record<string, Traducao>> = {
  '23514': { codigo: 'regra_violada', mensagem: A.notaNaoSeAltera },
  P0002: { codigo: 'nao_encontrado', mensagem: A.notaNaoEncontrada },
};

/** Edição da própria nota (`public.editar_nota`). */
export function editarNota(cliente: ClienteAtendimento, notaId: number, privada: boolean, corpo: string, idCorrelacao: string): Promise<Resultado<unknown>> {
  return chamar(cliente, 'editar_nota', { p_nota_id: notaId, p_privada: privada, p_corpo: corpo, p_id_correlacao: idCorrelacao },
    z.strictObject({ id: z.number().int(), editada_em: Instante }), DA_NOTA);
}

/** Exclusão lógica da própria nota (`public.excluir_nota`). */
export function excluirNota(cliente: ClienteAtendimento, notaId: number, privada: boolean, idCorrelacao: string): Promise<Resultado<unknown>> {
  return chamar(cliente, 'excluir_nota', { p_nota_id: notaId, p_privada: privada, p_id_correlacao: idCorrelacao },
    z.strictObject({ id: z.number().int(), excluida_em: Instante }), DA_NOTA);
}

export const PreviaDoCancelamento = z.strictObject({
  requisicao: z.string().nullable(),
  itens: z.array(z.strictObject({ numero: z.string(), estado: z.string(), versao: z.number().int(), beneficiario: z.string().nullable() })),
});
export type PreviaDoCancelamento = z.infer<typeof PreviaDoCancelamento>;

/** Os itens que o cancelamento pegaria (`public.previa_do_cancelamento_pelo_agente`); null quando a pessoa não atende o RITM. */
export function lerPreviaDoCancelamento(cliente: ClienteAtendimento, numero: string): Promise<Resultado<PreviaDoCancelamento | null>> {
  return chamar(cliente, 'previa_do_cancelamento_pelo_agente', { p_numero: numero }, PreviaDoCancelamento.nullable());
}

export const PedidoCancelado = z.strictObject({ requisicao: z.string().nullable(), cancelados: z.array(z.string()) });
export type PedidoCancelado = z.infer<typeof PedidoCancelado>;

export type CancelamentoDoPedido = {
  numero: string;
  itens: readonly { numero: string; versao: number }[];
  motivoId: number;
  resposta: string;
};

/**
 * Cancela o pedido pelo agente (`public.cancelar_pedido_pelo_agente`, RF-RA26).
 * `40001` é o conjunto que mudou; `40P01`, o cruzamento com uma decisão de
 * aprovação (E2), que pede tentar de novo.
 */
export function cancelarPedido(cliente: ClienteAtendimento, c: CancelamentoDoPedido, idCorrelacao: string): Promise<Resultado<PedidoCancelado>> {
  return chamar(cliente, 'cancelar_pedido_pelo_agente', {
    p_numero: c.numero, p_itens: c.itens, p_motivo_id: c.motivoId, p_resposta: c.resposta, p_id_correlacao: idCorrelacao,
  }, PedidoCancelado, {
    '40001': { codigo: 'conflito_de_versao', mensagem: A.pedidoMudou },
    '40P01': { codigo: 'conflito_de_versao', mensagem: A.pedidoOcupado },
  });
}

// ---------------------------------------------------------------------
// Registro no console e tomada de outra pessoa (spec 0024, leva B1)
// ---------------------------------------------------------------------

const Registrado = z.strictObject({
  id: z.number().int().positive(),
  numero: z.string(),
  estado: z.string(),
  versao: z.number().int(),
  prioridade: Prioridade.nullable(),
  incidente_grave: z.boolean(),
  causa: z.enum(['vinculada', 'falhou']).nullable(),
});
export type IncidenteRegistrado = z.infer<typeof Registrado>;

/** As chaves de `p_dados`, a lista fechada de `registrar_incidente_atendimento`. */
export type DadosDoRegistro = {
  solicitante_id: string;
  canal: string;
  titulo: string;
  descricao: string;
  impacto: string;
  urgencia: string;
  grupo_id: number;
  servico_id: number | null;
  categoria_id: number | null;
  responsavel_id: string | null;
  sistemas_afetados: string | null;
  mudanca_id: number | null;
};

/** Registra o incidente numa transação (`public.registrar_incidente_atendimento`). */
export function registrarNoAtendimento(cliente: ClienteAtendimento, dados: DadosDoRegistro, idCorrelacao: string): Promise<Resultado<IncidenteRegistrado>> {
  return chamar(cliente, 'registrar_incidente_atendimento', { p_dados: dados, p_id_correlacao: idCorrelacao }, Registrado, {
    '42501': { codigo: 'sem_permissao', mensagem: A.registroSemPermissao },
    '23503': { codigo: 'entrada_invalida', mensagem: R.entradaInvalida },
  });
}

const MudancasRecentes = z.strictObject({
  mudancas: z.array(z.strictObject({
    id: z.number().int().positive(), numero: z.string(), titulo: z.string(), estado: z.string(), fechada_em: Instante.nullable(),
  })),
});
export type MudancaRecente = z.infer<typeof MudancasRecentes>['mudancas'][number];

/** As mudanças recentes do serviço que a pessoa lê (`public.ler_mudancas_recentes_do_servico`). */
export function lerMudancasRecentes(cliente: ClienteAtendimento, servicoId: number): Promise<Resultado<{ mudancas: MudancaRecente[] }>> {
  return chamar(cliente, 'ler_mudancas_recentes_do_servico', { p_servico_id: servicoId }, MudancasRecentes);
}

const Tomado = z.discriminatedUnion('resultado', [
  z.strictObject({ resultado: z.literal('assumido'), id: z.number().int(), numero: z.string(), versao: z.number().int(), estado: z.string() }),
  z.strictObject({ resultado: z.literal('ja_responsavel'), id: z.number().int(), numero: z.string(), versao: z.number().int() }),
  z.strictObject({
    resultado: z.literal('ja_assumido'), id: z.number().int(), numero: z.string(), versao: z.number().int(),
    responsavel_id: z.string().nullable(), responsavel_nome: z.string().nullable(),
  }),
]);
export type ResultadoDaTomada = z.infer<typeof Tomado>;

/** Assume o que está com a pessoa esperada (`public.tomar_registro`). */
export function tomarRegistro(cliente: ClienteAtendimento, tarefaId: number, esperado: string, idCorrelacao: string): Promise<Resultado<ResultadoDaTomada>> {
  return chamar(cliente, 'tomar_registro', { p_tarefa_id: tarefaId, p_responsavel_esperado: esperado, p_id_correlacao: idCorrelacao }, Tomado, {
    '22023': { codigo: 'entrada_invalida', mensagem: A.assumirSemGrupo },
  });
}

const PessoasDaBusca = z.array(z.object({ id: z.string(), nome: z.string(), email: z.string().nullable() }));
export type PessoaDaBusca = z.infer<typeof PessoasDaBusca>[number];

/** Pessoas ativas pelo nome, só as que a RLS deixa ler (perfil isolado vê o lote). */
export function buscarSolicitantes(cliente: ClienteAtendimento, padrao: string): Promise<PessoaDaBusca[]> {
  return ler(PessoasDaBusca, () => consulta(cliente, 'perfis', 'id, nome, email').ilike('nome', padrao).eq('ativo', true)
    .order('nome', { ascending: true }).limit(20));
}

const Servicos = z.array(z.object({ id: z.number().int(), nome: z.string(), grupo_suporte_id: z.number().int().nullable() }));
const Matriz = z.array(z.object({ impacto: z.enum(IMPACTOS), urgencia: z.enum(URGENCIAS), prioridade: Prioridade }));
const Definicoes = z.array(z.object({
  id: z.number().int(), nome: z.string(), metrica: z.enum(['resposta', 'resolucao']), prioridade: Prioridade.nullable(),
  duracao_minutos: z.number().int(), item_catalogo_id: z.number().int().nullable(),
}));
const MeusGrupos = z.array(z.object({ grupo_id: z.number().int() }));
const Acessos = z.array(z.object({ grupo_id: z.number().int(), nivel: z.string() }));

export type ReferenciasDoRegistro = {
  categorias: Opcao[];
  servicos: { id: number; nome: string; grupoSuporteId: number | null }[];
  /** Os grupos em que a pessoa atende incidente. */
  grupos: Opcao[];
  matriz: MatrizDePrioridade;
  definicoes: DefinicaoDeSla[];
};

const GruposComPai = z.array(z.object({
  id: z.number().int(), nome: z.string(), pai_id: z.number().int().nullable(), visivel_para_grupo_pai: z.boolean(),
}));

/** As listas e a base da prévia da TELA-112. */
export async function lerReferenciasDoRegistro(cliente: ClienteAtendimento, usuarioId: string): Promise<ReferenciasDoRegistro> {
  const [categorias, servicos, grupos, membros, celulas, definicoes] = await Promise.all([
    ler(z.array(Opcao), () => consulta(cliente, 'categorias_registro', 'id, nome').eq('ativo', true).eq('tipo', 'incidente').eq('sensivel', false)
      .order('nome', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(Servicos, () => consulta(cliente, 'servicos', 'id, nome, grupo_suporte_id').eq('ativo', true).order('nome', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(GruposComPai, () => consulta(cliente, 'grupos', 'id, nome, pai_id, visivel_para_grupo_pai').eq('ativo', true)
      .order('nome', { ascending: true }).limit(TETO_DAS_LISTAS)),
    ler(MeusGrupos, () => consulta(cliente, 'membros_grupo', 'grupo_id').eq('usuario_id', usuarioId).limit(TETO_DAS_LISTAS)),
    ler(Matriz, () => consulta(cliente, 'matriz_prioridade', 'impacto, urgencia, prioridade').limit(20)),
    ler(Definicoes, () => consulta(cliente, 'definicoes_sla', 'id, nome, metrica, prioridade, duracao_minutos, item_catalogo_id')
      .eq('ativo', true).eq('tipo_registro', 'incidente').limit(TETO_DAS_LISTAS)),
  ]);
  // A regra de privado.meus_grupos: os grupos em que a pessoa está e os filhos visíveis para o pai.
  const diretos = membros.map((m) => m.grupo_id);
  const meus = grupos.filter((g) => diretos.includes(g.id) || (g.visivel_para_grupo_pai && g.pai_id !== null && diretos.includes(g.pai_id)))
    .map((g) => g.id);
  const acessos = meus.length === 0 ? [] : await ler(Acessos,
    () => consulta(cliente, 'acessos_grupo_tipo', 'grupo_id, nivel').eq('tipo', 'incidente').in('grupo_id', meus).limit(TETO_DAS_LISTAS));
  const semAtender = new Set(acessos.filter((a) => a.nivel === 'nenhum' || a.nivel === 'ler_atribuidos').map((a) => a.grupo_id));
  const matriz = structuredClone(MATRIZ_PADRAO) as Record<Impacto, Record<Urgencia, PrioridadeDaMatriz>>;
  for (const c of celulas) matriz[c.impacto][c.urgencia] = c.prioridade;
  return {
    categorias,
    servicos: servicos.map((s) => ({ id: s.id, nome: s.nome, grupoSuporteId: s.grupo_suporte_id })),
    grupos: grupos.filter((g) => meus.includes(g.id) && !semAtender.has(g.id)).map((g) => ({ id: g.id, nome: g.nome })),
    matriz,
    definicoes: definicoes.filter((d) => d.item_catalogo_id === null)
      .map((d) => ({ id: d.id, nome: d.nome, metrica: d.metrica, prioridade: d.prioridade, duracaoMinutos: d.duracao_minutos })),
  };
}
