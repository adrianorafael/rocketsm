/**
 * Acesso a dados de registros (spec 0004, ADR 0025): só `rpc`, pelo cliente
 * da pessoa (publishable key e cookies), contra as funções de
 * 20261205150100_cria_rpcs_de_registro.sql. Nenhuma chamada usa a secret key.
 *
 * O SQLSTATE vira código de domínio aqui; a mensagem do banco nunca sai
 * (CTRL-045):
 *   P0002  nao_encontrado (inexistente ou fora do alcance: 404, SD-010)
 *   42501  sem_permissao (RLS ou grant recusou)
 *   40001  conflito_de_versao (RN-018)
 *   23514  regra_violada (o banco recusou: transição, registro encerrado)
 *   22023, 23503  entrada_invalida (ou a mensagem que a operação der)
 *   23505  regra_violada (repetido, com a mensagem da operação)
 *   outro, ou sem resposta  FalhaDeDependencia('banco')
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0):
 * `rpc(nome, argumentos)` devolve `{ data, error }` com `error.code` igual ao
 * SQLSTATE (PostgrestError). 2026-12-05.
 */
import 'server-only';
import { z } from 'zod';
import { type CodigoDeErro, ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ContextoDeAcao } from '@/lib/dominio/registros/contexto';
import { MENSAGENS_DE_REGISTRO as M } from '@/lib/dominio/registros/mensagens';
import { TIPOS_DE_REGISTRO, VARIANTES_DE_MUDANCA, type TipoDeVinculo } from '@/lib/dominio/registros/tipos';

/** O mínimo do cliente que este módulo usa; o cliente real satisfaz, os testes passam um falso. */
export type ClienteRegistros = {
  rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
};

/** Mensagens próprias da operação para os SQLSTATE que dependem dela. */
type Traducoes = Partial<Record<'22023' | '23503' | '23505' | '23514', { codigo: CodigoDeErro; mensagem: string }>>;

const PADRAO: Record<string, { codigo: CodigoDeErro; mensagem: string }> = {
  P0002: { codigo: 'nao_encontrado', mensagem: M.naoEncontrado },
  '42501': { codigo: 'sem_permissao', mensagem: M.naoEncontrado },
  '40001': { codigo: 'conflito_de_versao', mensagem: M.conflitoDeVersao },
  '23514': { codigo: 'regra_violada', mensagem: M.recusadoPeloBanco },
  '22023': { codigo: 'entrada_invalida', mensagem: M.entradaInvalida },
  '23503': { codigo: 'entrada_invalida', mensagem: M.entradaInvalida },
};

async function chamar(cliente: ClienteRegistros, nome: string, argumentos: Record<string, unknown>, traducoes: Traducoes = {}) {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (!resposta.error) return sucesso(resposta.data);
  const codigo = (resposta.error as { code?: unknown }).code;
  const traducao = typeof codigo === 'string' ? (traducoes[codigo as keyof Traducoes] ?? PADRAO[codigo]) : undefined;
  if (!traducao) throw new FalhaDeDependencia('banco', resposta.error);
  return falha(new ErroDeDominio(traducao.codigo, traducao.mensagem));
}

/** O que toda gravação devolve. */
export type Gravacao = { id: number; numero?: string; estado?: string; versao?: number; visivel?: boolean };
const RespostaDeGravacao = z.object({
  id: z.number().int().positive(),
  numero: z.string().optional(),
  estado: z.string().optional(),
  versao: z.number().int().optional(),
  visivel: z.boolean().optional(),
});

function gravacao(r: Resultado<unknown>): Resultado<Gravacao> {
  if (!r.ok) return r;
  const v = RespostaDeGravacao.safeParse(r.valor);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  const { id, numero, estado, versao, visivel } = v.data;
  return sucesso({ id, ...(numero !== undefined && { numero }), ...(estado !== undefined && { estado }), ...(versao !== undefined && { versao }), ...(visivel !== undefined && { visivel }) });
}

const Contexto = z.object({
  id: z.number().int(),
  numero: z.string(),
  tipo: z.enum(TIPOS_DE_REGISTRO),
  estado: z.string(),
  versao: z.number().int(),
  motivo_espera: z.string().nullable(),
  variante: z.enum(VARIANTES_DE_MUDANCA).nullable(),
  pai_id: z.number().int().nullable(),
  pai_terminal: z.boolean().nullable(),
  lote_demo_id: z.string().nullable(),
  categoria_preenchida: z.boolean(),
  termino_em: z.string().nullable(),
  // Spec 0007 (RF-C19): ausente no banco anterior à migração 20261207100200.
  dias_uteis_desde_termino: z.number().int().nullable().optional(),
  eh_solicitante: z.boolean(),
  eh_beneficiario: z.boolean(),
  pode_atender: z.boolean(),
  coordena: z.boolean(),
  gestor_de_mudancas: z.boolean(),
  eh_responsavel: z.boolean(),
  pode_ler_interno: z.boolean(),
  pode_escrever_interno: z.boolean(),
  grupo_atribuido_id: z.number().int().nullable(),
  responsavel_id: z.string().nullable(),
  filhas_abertas: z.number().int().nullable(),
  incidente_grave: z.boolean().nullable(),
  tem_problema_vinculado: z.boolean().nullable(),
  vinculo_pai_id: z.number().int().nullable(),
  tem_filhos_por_vinculo: z.boolean().nullable(),
  duplicado_de_id: z.number().int().nullable(),
});

/**
 * Lê os sinais da decisão em `public.contexto_de_acao`.
 *
 * @returns O contexto, ou null quando a pessoa não vê o registro.
 * @throws FalhaDeDependencia quando o banco falha ou o formato não confere.
 */
export async function lerContexto(cliente: ClienteRegistros, tarefaId: number): Promise<ContextoDeAcao | null> {
  const r = await chamar(cliente, 'contexto_de_acao', { p_tarefa_id: tarefaId });
  if (!r.ok) return null;
  if (r.valor === null) return null;
  const v = Contexto.safeParse(r.valor);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  const c = v.data;
  return {
    id: c.id,
    numero: c.numero,
    tipo: c.tipo,
    estado: c.estado,
    versao: c.versao,
    motivoEspera: c.motivo_espera,
    variante: c.variante,
    paiId: c.pai_id,
    paiTerminal: c.pai_terminal,
    loteDemoId: c.lote_demo_id,
    categoriaPreenchida: c.categoria_preenchida,
    terminoEm: c.termino_em === null ? null : new Date(c.termino_em),
    diasUteisDesdeTermino: c.dias_uteis_desde_termino ?? null,
    ehSolicitante: c.eh_solicitante,
    ehBeneficiario: c.eh_beneficiario,
    podeAtender: c.pode_atender,
    coordena: c.coordena,
    gestorDeMudancas: c.gestor_de_mudancas,
    ehResponsavel: c.eh_responsavel,
    podeLerInterno: c.pode_ler_interno,
    podeEscreverInterno: c.pode_escrever_interno,
    grupoAtribuidoId: c.grupo_atribuido_id,
    responsavelId: c.responsavel_id,
    filhasAbertas: c.filhas_abertas,
    incidenteGrave: c.incidente_grave,
    temProblemaVinculado: c.tem_problema_vinculado,
    vinculoPaiId: c.vinculo_pai_id,
    temFilhosPorVinculo: c.tem_filhos_por_vinculo,
    duplicadoDeId: c.duplicado_de_id,
  };
}

const foraDoGrupo = { codigo: 'regra_violada', mensagem: M.responsavelForaDoGrupo } as const;

export type NovoIncidente = {
  titulo: string;
  descricao: string;
  solicitanteId: string;
  impacto: string;
  urgencia: string;
  grupoId: number;
  categoriaId: number | null;
  servicoId: number | null;
  sistemasAfetados: string | null;
  responsavelId: string | null;
};

/**
 * Registra um incidente pela RPC `registrar_incidente`, como a pessoa da sessão.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param i - Campos do incidente, já validados.
 * @param idCorrelacao - Id da requisição, gravado no evento e no outbox.
 * @returns Gravação com id, número, estado e versão; 22023 vira responsável fora do grupo.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function registrarIncidente(cliente: ClienteRegistros, i: NovoIncidente, idCorrelacao: string) {
  return gravacao(
    await chamar(
      cliente,
      'registrar_incidente',
      {
        p_titulo: i.titulo,
        p_descricao: i.descricao,
        p_solicitante_id: i.solicitanteId,
        p_impacto: i.impacto,
        p_urgencia: i.urgencia,
        p_grupo_id: i.grupoId,
        p_categoria_id: i.categoriaId,
        p_servico_id: i.servicoId,
        p_sistemas_afetados: i.sistemasAfetados,
        p_responsavel_id: i.responsavelId,
        p_id_correlacao: idCorrelacao,
      },
      { '22023': foraDoGrupo },
    ),
  );
}

export type MudancaDeEstado = { tarefaId: number; versao: number; para: string; motivoEspera: string | null; nota: string | null; notaPublica: boolean };

/**
 * Muda o estado pela RPC `mudar_estado_registro`, com trava de versão.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param m - Registro, versão lida, estado de destino, motivo de espera e nota opcional.
 * @param idCorrelacao - Id da requisição.
 * @returns Gravação com o novo estado e a nova versão, ou o erro de domínio do SQLSTATE.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function mudarEstado(cliente: ClienteRegistros, m: MudancaDeEstado, idCorrelacao: string) {
  return gravacao(
    await chamar(cliente, 'mudar_estado_registro', {
      p_tarefa_id: m.tarefaId,
      p_versao: m.versao,
      p_estado: m.para,
      p_motivo_espera: m.motivoEspera,
      p_nota: m.nota,
      p_nota_publica: m.notaPublica,
      p_id_correlacao: idCorrelacao,
    }),
  );
}

export type Atribuicao = { tarefaId: number; versao: number; grupoId: number; responsavelId: string | null; motivo: string | null };

/**
 * Atribui grupo e responsável pela RPC `atribuir_registro`.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param a - Registro, versão, grupo, responsável e motivo (só na troca de grupo).
 * @param idCorrelacao - Id da requisição.
 * @returns Gravação com `visivel` (falso quando a pessoa deixa de ver o registro); 22023 vira responsável fora do grupo.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function atribuir(cliente: ClienteRegistros, a: Atribuicao, idCorrelacao: string) {
  return gravacao(
    await chamar(
      cliente,
      'atribuir_registro',
      {
        p_tarefa_id: a.tarefaId,
        p_versao: a.versao,
        p_grupo_id: a.grupoId,
        p_responsavel_id: a.responsavelId,
        p_motivo: a.motivo,
        p_id_correlacao: idCorrelacao,
      },
      { '22023': foraDoGrupo },
    ),
  );
}

export type NovaTarefaFilha = { paiId: number; titulo: string; descricao: string | null; grupoId: number; responsavelId: string | null; fase: string | null };

/**
 * Cria ITASK, PTASK ou CTASK pela RPC `criar_tarefa_filha`.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param t - Pai, título, descrição, grupo, responsável e fase (só CTASK).
 * @param idCorrelacao - Id da requisição.
 * @returns Gravação da filha; 23514 vira pai que não aceita tarefa.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function criarTarefaFilha(cliente: ClienteRegistros, t: NovaTarefaFilha, idCorrelacao: string) {
  return gravacao(
    await chamar(
      cliente,
      'criar_tarefa_filha',
      {
        p_pai_id: t.paiId,
        p_titulo: t.titulo,
        p_descricao: t.descricao,
        p_grupo_id: t.grupoId,
        p_responsavel_id: t.responsavelId,
        p_fase: t.fase,
        p_id_correlacao: idCorrelacao,
      },
      { '22023': foraDoGrupo, '23514': { codigo: 'regra_violada', mensagem: M.paiNaoAceitaTarefa } },
    ),
  );
}

/**
 * Grava nota pública ou privada pela RPC `adicionar_nota`.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param tarefaId - Registro.
 * @param corpo - Texto da nota.
 * @param privada - Verdadeiro para nota privada (só quem escreve no interno).
 * @param idCorrelacao - Id da requisição.
 * @returns Gravação da nota; 23514 vira nota pública em registro encerrado.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function adicionarNota(cliente: ClienteRegistros, tarefaId: number, corpo: string, privada: boolean, idCorrelacao: string) {
  return gravacao(
    await chamar(
      cliente,
      'adicionar_nota',
      { p_tarefa_id: tarefaId, p_corpo: corpo, p_privada: privada, p_id_correlacao: idCorrelacao },
      { '23514': { codigo: 'regra_violada', mensagem: M.notaPublicaEmEncerrado } },
    ),
  );
}

/**
 * Vincula dois registros pela RPC `vincular_registros`.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param origemId - Registro de origem (a pessoa atende).
 * @param destinoId - Registro de destino (a pessoa vê).
 * @param tipo - Tipo de vínculo.
 * @param idCorrelacao - Id da requisição.
 * @param repetido - Mensagem para o vínculo que já existe (23505).
 * @returns Gravação do vínculo ou o erro de domínio.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function vincular(cliente: ClienteRegistros, origemId: number, destinoId: number, tipo: TipoDeVinculo, idCorrelacao: string, repetido: string) {
  return gravacao(
    await chamar(
      cliente,
      'vincular_registros',
      { p_origem_id: origemId, p_destino_id: destinoId, p_tipo: tipo, p_id_correlacao: idCorrelacao },
      { '23505': { codigo: 'regra_violada', mensagem: repetido } },
    ),
  );
}

/**
 * Resolve um incidente pela RPC `resolver_incidente` (código e solução obrigatórios).
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param tarefaId - Incidente.
 * @param versao - Versão lida.
 * @param codigo - Código de resolução.
 * @param solucao - Texto da solução, publicado ao solicitante.
 * @param idCorrelacao - Id da requisição.
 * @returns Gravação com estado `resolvido` e a nova versão, ou o erro de domínio.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function resolverIncidente(cliente: ClienteRegistros, tarefaId: number, versao: number, codigo: string, solucao: string, idCorrelacao: string) {
  return gravacao(
    await chamar(cliente, 'resolver_incidente', {
      p_tarefa_id: tarefaId,
      p_versao: versao,
      p_codigo: codigo,
      p_solucao: solucao,
      p_id_correlacao: idCorrelacao,
    }),
  );
}

export type Cancelamento = { tarefaId: number; versao: number; motivoId: number; observacao: string | null };

/**
 * Cancela pela RPC `cancelar_registro` (atendente), cancelando as filhas abertas.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param c - Registro, versão, motivo e observação.
 * @param idCorrelacao - Id da requisição.
 * @param motivoInvalido - Mensagem para motivo recusado (22023).
 * @returns Gravação com o estado cancelado, ou o erro de domínio.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function cancelar(cliente: ClienteRegistros, c: Cancelamento, idCorrelacao: string, motivoInvalido: string) {
  return gravacao(
    await chamar(
      cliente,
      'cancelar_registro',
      { p_tarefa_id: c.tarefaId, p_versao: c.versao, p_motivo_id: c.motivoId, p_observacao: c.observacao, p_id_correlacao: idCorrelacao },
      { '22023': { codigo: 'regra_violada', mensagem: motivoInvalido } },
    ),
  );
}

/**
 * Cancela o próprio incidente pela RPC `cancelar_meu_incidente` (solicitante, antes de resolvido).
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param c - Incidente, versão, motivo e observação.
 * @param idCorrelacao - Id da requisição.
 * @param motivoInvalido - Mensagem para motivo recusado (22023).
 * @returns Gravação com estado `cancelado`, ou o erro de domínio.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function cancelarMeuIncidente(cliente: ClienteRegistros, c: Cancelamento, idCorrelacao: string, motivoInvalido: string) {
  return gravacao(
    await chamar(
      cliente,
      'cancelar_meu_incidente',
      { p_tarefa_id: c.tarefaId, p_versao: c.versao, p_motivo_id: c.motivoId, p_observacao: c.observacao, p_id_correlacao: idCorrelacao },
      { '22023': { codigo: 'regra_violada', mensagem: motivoInvalido } },
    ),
  );
}

/**
 * Resposta do solicitante à solução pela RPC `responder_solucao_incidente`: fecha ou reabre.
 *
 * @param cliente - Cliente do usuário (RLS).
 * @param tarefaId - Incidente resolvido.
 * @param versao - Versão lida.
 * @param resolvido - Verdadeiro fecha; falso reabre.
 * @param motivo - Motivo da reabertura (obrigatório quando reabre).
 * @param idCorrelacao - Id da requisição.
 * @returns Gravação com o novo estado; 23514 vira incidente que não está resolvido.
 * @throws FalhaDeDependencia quando o banco falha sem SQLSTATE conhecido.
 */
export async function responderSolucao(cliente: ClienteRegistros, tarefaId: number, versao: number, resolvido: boolean, motivo: string | null, idCorrelacao: string) {
  return gravacao(
    await chamar(
      cliente,
      'responder_solucao_incidente',
      { p_tarefa_id: tarefaId, p_versao: versao, p_resolvido: resolvido, p_motivo: motivo, p_id_correlacao: idCorrelacao },
      { '23514': { codigo: 'regra_violada', mensagem: M.incidenteNaoResolvido } },
    ),
  );
}
