/**
 * Acesso a dados da mudança (spec 0009, RF-P09 a RF-P26). Tudo pelo
 * cliente da pessoa (publishable key e cookies), só por RPC da migração
 * 20261209100000; nenhuma chamada usa a secret key. As ações do gestor são
 * `security definer` e conferem o papel no banco (ADR 0034 proposta).
 */
import 'server-only';
import { z } from 'zod';
import { type Resultado, sucesso } from '@/lib/dominio/erros';
import type { ContextoDeMudanca } from '@/lib/dominio/mudancas/guardas';
import { RESULTADOS_DE_MUDANCA } from '@/lib/dominio/mudancas/guardas';
import { MENSAGENS_DE_MUDANCA as M } from '@/lib/dominio/mudancas/mensagens';
import { RISCOS } from '@/lib/dominio/mudancas/risco';
import { VARIANTES_DE_MUDANCA } from '@/lib/dominio/registros/tipos';
import type { Gravacao } from './registros';
import { chamarRpc, type ClienteRpc, comoGravacao, DataOuNula, formato, Gravado, type Traducoes, traducoesPadrao } from './rpc';

export type ClienteMudancas = ClienteRpc;

const PADRAO = traducoesPadrao({
  semPermissao: M.semPermissao, naoEncontrado: M.naoEncontrada, conflitoDeVersao: M.conflitoDeVersao,
  regraViolada: M.regraViolada, entradaInvalida: M.entradaInvalida,
});
const MODELO: Traducoes = { P0002: { codigo: 'nao_encontrado', mensagem: M.modeloNaoEncontrado } };
/** As recusas próprias da configuração (spec 0027, RF-PB23 e RF-PB25). */
const MODELO_DA_CONFIGURACAO: Traducoes = {
  ...MODELO,
  '40001': { codigo: 'conflito_de_versao', mensagem: M.modeloAlterado },
};
const CONGELAMENTO_DA_TELA: Traducoes = {
  P0002: { codigo: 'nao_encontrado', mensagem: M.congelamentoNaoEncontrado },
  '40001': { codigo: 'conflito_de_versao', mensagem: M.congelamentoAlterado },
  '23514': { codigo: 'regra_violada', mensagem: M.congelamentoEncerrado },
  '22023': { codigo: 'entrada_invalida', mensagem: M.congelamentoPeriodo },
};

const Risco = z.enum(RISCOS);
const Data = z.string().transform((s) => new Date(s));

const Contexto = z.object({
  id: z.number().int(),
  variante: z.enum(VARIANTES_DE_MUDANCA),
  risco: Risco.nullable(),
  pontuacao_risco: z.number().int().nullable(),
  risco_elevado: Risco.nullable(),
  campos_faltando: z.array(z.string()),
  janela_inicio: DataOuNula,
  janela_fim: DataOuNula,
  janela_aprovada: z.boolean(),
  modelo_situacao: z.string().nullable(),
  modelo_janela_maxima_minutos: z.number().int().nullable(),
  conflitos: z.array(z.number().int()),
  justificativa_conflito: z.boolean(),
  congelamento: z.object({ nome: z.string(), inicio: Data, fim: Data }).nullable(),
  excecao_congelamento: z.boolean(),
  dias_uteis_ate_janela: z.number().int().nullable(),
  justificativa_fora_do_prazo: z.boolean(),
  ctask_planejamento_abertas: z.number().int(),
  ctask_implementacao_abertas: z.number().int(),
  ctask_abertas: z.number().int(),
  aprovacoes_pendentes: z.number().int(),
  aprovacao_concluida: z.boolean(),
  resultado: z.enum(RESULTADOS_DE_MUDANCA).nullable(),
  licoes_tamanho: z.number().int(),
  revisao_preenchida: z.boolean(),
  incidentes_causados: z.number().int(),
}).strict();

/** Os sinais das guardas (`public.contexto_de_mudanca`); nulo quando a pessoa não lê o interno ou não é CHG. */
export async function lerContexto(cliente: ClienteMudancas, tarefaId: number): Promise<ContextoDeMudanca | null> {
  const r = await chamarRpc(cliente, 'contexto_de_mudanca', { p_tarefa_id: tarefaId }, PADRAO);
  if (!r.ok || r.valor === null) return null;
  const c = formato(Contexto, r.valor);
  return {
    id: c.id, variante: c.variante, risco: c.risco, pontuacaoRisco: c.pontuacao_risco, riscoElevado: c.risco_elevado,
    camposFaltando: c.campos_faltando, janelaInicio: c.janela_inicio, janelaFim: c.janela_fim, janelaAprovada: c.janela_aprovada,
    modeloSituacao: c.modelo_situacao, modeloJanelaMaximaMinutos: c.modelo_janela_maxima_minutos, conflitos: c.conflitos,
    justificativaConflito: c.justificativa_conflito, congelamento: c.congelamento, excecaoCongelamento: c.excecao_congelamento,
    diasUteisAteJanela: c.dias_uteis_ate_janela, justificativaForaDoPrazo: c.justificativa_fora_do_prazo,
    ctaskPlanejamentoAbertas: c.ctask_planejamento_abertas, ctaskImplementacaoAbertas: c.ctask_implementacao_abertas,
    ctaskAbertas: c.ctask_abertas, aprovacoesPendentes: c.aprovacoes_pendentes, aprovacaoConcluida: c.aprovacao_concluida,
    resultado: c.resultado, licoesTamanho: c.licoes_tamanho, revisaoPreenchida: c.revisao_preenchida, incidentesCausados: c.incidentes_causados,
  };
}

export type NovaMudanca = {
  variante: string; titulo: string; descricao: string | null; grupoId: number; responsavelId: string | null;
  servicoId: number | null; modeloId: number | null;
};

/** Registra a CHG em rascunho (`public.registrar_mudanca`); a padrão copia o modelo. */
export async function registrarMudanca(cliente: ClienteMudancas, m: NovaMudanca, idCorrelacao: string): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'registrar_mudanca', {
    p_variante: m.variante, p_titulo: m.titulo, p_descricao: m.descricao, p_grupo_id: m.grupoId, p_responsavel_id: m.responsavelId,
    p_servico_id: m.servicoId, p_modelo_id: m.modeloId, p_id_correlacao: idCorrelacao,
  }, PADRAO));
}

export type MudancaSalva = Gravacao & { conflitos: number[] };

/** Grava os campos que vieram (`public.salvar_mudanca`) e devolve as CHG em conflito. */
export async function salvarMudanca(
  cliente: ClienteMudancas, tarefaId: number, versao: number, campos: Record<string, unknown>, idCorrelacao: string,
): Promise<Resultado<MudancaSalva>> {
  const r = await chamarRpc(cliente, 'salvar_mudanca', { p_tarefa_id: tarefaId, p_versao: versao, p_campos: campos, p_id_correlacao: idCorrelacao }, PADRAO);
  return r.ok ? sucesso(formato(Gravado.extend({ conflitos: z.array(z.number().int()) }), r.valor)) : r;
}

export type Avanco = {
  tarefaId: number; versao: number; para: string; nota: string | null; justificativaConflito: string | null;
  justificativaForaDoPrazo: string | null; justificativaInicio: string | null;
};

/** Avança a CHG (`public.avancar_mudanca`); 22023 é nível de aprovação sem aprovador. */
export async function avancarMudanca(cliente: ClienteMudancas, a: Avanco, idCorrelacao: string): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'avancar_mudanca', {
    p_tarefa_id: a.tarefaId, p_versao: a.versao, p_para: a.para, p_nota: a.nota, p_justificativa_conflito: a.justificativaConflito,
    p_justificativa_fora_do_prazo: a.justificativaForaDoPrazo, p_justificativa_inicio: a.justificativaInicio, p_id_correlacao: idCorrelacao,
  }, PADRAO, { '22023': { codigo: 'regra_violada', mensagem: M.semAprovadores } }));
}

/** Reprograma a CHG agendada (`public.reprogramar_mudanca`). */
export async function reprogramarMudanca(
  cliente: ClienteMudancas, tarefaId: number, versao: number, inicio: Date, fim: Date, justificativaConflito: string | null, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'reprogramar_mudanca', {
    p_tarefa_id: tarefaId, p_versao: versao, p_inicio: inicio.toISOString(), p_fim: fim.toISOString(),
    p_justificativa_conflito: justificativaConflito, p_id_correlacao: idCorrelacao,
  }, PADRAO, { '22023': { codigo: 'regra_violada', mensagem: M.semAprovadores } }));
}

/** Eleva o risco, só pelo gestor (`public.elevar_risco_mudanca`). */
export async function elevarRisco(
  cliente: ClienteMudancas, tarefaId: number, versao: number, risco: string, justificativa: string, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'elevar_risco_mudanca', {
    p_tarefa_id: tarefaId, p_versao: versao, p_risco: risco, p_justificativa: justificativa, p_id_correlacao: idCorrelacao,
  }, PADRAO, { '22023': { codigo: 'regra_violada', mensagem: M.riscoSoSobe } }));
}

/** Converte a padrão em rascunho para normal (`public.converter_em_normal`). */
export async function converterEmNormal(cliente: ClienteMudancas, tarefaId: number, versao: number, idCorrelacao: string): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'converter_em_normal', { p_tarefa_id: tarefaId, p_versao: versao, p_id_correlacao: idCorrelacao }, PADRAO));
}

/** Concede a exceção ao congelamento, só pelo gestor (`public.conceder_excecao_congelamento`). */
export async function concederExcecao(
  cliente: ClienteMudancas, tarefaId: number, versao: number, justificativa: string, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'conceder_excecao_congelamento', {
    p_tarefa_id: tarefaId, p_versao: versao, p_justificativa: justificativa, p_id_correlacao: idCorrelacao,
  }, PADRAO));
}

/** Reverte a CHG em implementação (`public.reverter_mudanca`). */
export async function reverterMudanca(
  cliente: ClienteMudancas, tarefaId: number, versao: number, motivo: string, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'reverter_mudanca', {
    p_tarefa_id: tarefaId, p_versao: versao, p_motivo: motivo, p_id_correlacao: idCorrelacao,
  }, PADRAO));
}

export type ResultadoAGravar = {
  tarefaId: number; versao: number; resultado: string; licoes: string | null; inicioReal: Date | null; fimReal: Date | null;
};

/** Registra o resultado na revisão (`public.registrar_resultado_mudanca`). */
export async function registrarResultado(cliente: ClienteMudancas, r: ResultadoAGravar, idCorrelacao: string): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'registrar_resultado_mudanca', {
    p_tarefa_id: r.tarefaId, p_versao: r.versao, p_resultado: r.resultado, p_licoes: r.licoes,
    p_inicio_real: r.inicioReal?.toISOString() ?? null, p_fim_real: r.fimReal?.toISOString() ?? null, p_id_correlacao: idCorrelacao,
  }, PADRAO));
}

/** Registra a revisão pós-implementação da emergencial (`public.registrar_revisao_pos_implementacao`). */
export async function registrarRevisao(
  cliente: ClienteMudancas, tarefaId: number, versao: number, texto: string, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'registrar_revisao_pos_implementacao', {
    p_tarefa_id: tarefaId, p_versao: versao, p_texto: texto, p_id_correlacao: idCorrelacao,
  }, PADRAO));
}

export type Congelamento = { nome: string; inicio: Date; fim: Date; servicos: number[]; motivo: string };

/** Cadastra o congelamento (`public.criar_congelamento`); lista vazia é todos os serviços. */
export async function criarCongelamento(cliente: ClienteMudancas, c: Congelamento): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'criar_congelamento', {
    p_nome: c.nome, p_inicio: c.inicio.toISOString(), p_fim: c.fim.toISOString(), p_servicos: c.servicos, p_motivo: c.motivo,
  }, PADRAO));
}

/** Cria ou altera o modelo e, quando vêm, as tarefas dele (`public.salvar_modelo_mudanca`). */
export async function salvarModelo(
  cliente: ClienteMudancas, id: number | null, dados: Record<string, unknown>, tarefas: Record<string, unknown>[] | null,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'salvar_modelo_mudanca', { p_id: id, p_dados: dados, p_tarefas: tarefas }, PADRAO, MODELO));
}

/** Ativa, suspende ou inativa o modelo (`public.definir_situacao_modelo`). */
export async function definirSituacaoModelo(
  cliente: ClienteMudancas, id: number, situacao: string, justificativa: string | null,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'definir_situacao_modelo', { p_id: id, p_situacao: situacao, p_justificativa: justificativa }, PADRAO, MODELO));
}

const MudancaEmConflito = z.object({
  id: z.number().int(), numero: z.string(), titulo: z.string(), estado: z.string(), janela_inicio: Data, janela_fim: Data,
});
export type MudancaEmConflito = { id: number; numero: string; titulo: string; estado: string; janelaInicio: Date; janelaFim: Date };

/** As CHG em conflito (`public.conflitos_da_mudanca`); nulo quando a pessoa não lê o interno. */
export async function conflitos(cliente: ClienteMudancas, tarefaId: number): Promise<MudancaEmConflito[] | null> {
  const r = await chamarRpc(cliente, 'conflitos_da_mudanca', { p_tarefa_id: tarefaId }, PADRAO);
  if (!r.ok || r.valor === null) return null;
  return formato(z.array(MudancaEmConflito), r.valor).map((m) => ({
    id: m.id, numero: m.numero, titulo: m.titulo, estado: m.estado, janelaInicio: m.janela_inicio, janelaFim: m.janela_fim,
  }));
}

const Calendario = z.object({
  mudancas: z.array(z.object({
    id: z.number().int(), numero: z.string(), titulo: z.string(), estado: z.string(), variante: z.enum(VARIANTES_DE_MUDANCA),
    risco: Risco.nullable(), janela_inicio: Data, janela_fim: Data, servicos: z.array(z.number().int()), conflito: z.boolean(),
    congelamento: z.boolean(), excecao_congelamento: z.boolean(),
  })),
  congelamentos: z.array(z.object({ id: z.number().int(), nome: z.string(), inicio: Data, fim: Data, todos_servicos: z.boolean() })),
});
export type Calendario = {
  mudancas: {
    id: number; numero: string; titulo: string; estado: string; variante: string; risco: string | null; janelaInicio: Date; janelaFim: Date;
    servicos: number[]; conflito: boolean; congelamento: boolean; excecaoCongelamento: boolean;
  }[];
  congelamentos: { id: number; nome: string; inicio: Date; fim: Date; todosServicos: boolean }[];
};

/** O calendário do intervalo (`public.calendario_mudancas`); quem não atende recebe o calendário vazio. */
export async function calendario(cliente: ClienteMudancas, de: Date, ate: Date): Promise<Resultado<Calendario>> {
  const r = await chamarRpc(cliente, 'calendario_mudancas', { p_de: de.toISOString(), p_ate: ate.toISOString() }, PADRAO, {
    '22023': { codigo: 'entrada_invalida', mensagem: M.intervaloDoCalendario },
  });
  if (!r.ok) return r;
  if (r.valor === null) return sucesso({ mudancas: [], congelamentos: [] });
  const c = formato(Calendario, r.valor);
  return sucesso({
    mudancas: c.mudancas.map((m) => ({
      id: m.id, numero: m.numero, titulo: m.titulo, estado: m.estado, variante: m.variante, risco: m.risco, janelaInicio: m.janela_inicio,
      janelaFim: m.janela_fim, servicos: m.servicos, conflito: m.conflito, congelamento: m.congelamento, excecaoCongelamento: m.excecao_congelamento,
    })),
    congelamentos: c.congelamentos.map((g) => ({ id: g.id, nome: g.nome, inicio: g.inicio, fim: g.fim, todosServicos: g.todos_servicos })),
  });
}

// ---------------------------------------------------------------------
// Spec 0026 (RF-MU37; Emenda do G1): as leituras e o registro completo das
// telas de mudança do atendimento (migrações 20261228100000 e 100100).
// ---------------------------------------------------------------------

/** 54000 é o limite da conferência no banco; 55P03 e 25000 vêm da função de limite (G0026-14). */
const CONFERENCIA: Traducoes = {
  '54000': { codigo: 'limite_de_taxa', mensagem: M.limiteDaConferencia },
  '55P03': { codigo: 'limite_de_taxa', mensagem: M.conferenciaIndisponivel },
  '25000': { codigo: 'limite_de_taxa', mensagem: M.conferenciaIndisponivel },
};
const COMPLETA: Traducoes = { P0002: { codigo: 'nao_encontrado', mensagem: M.vinculoNaoEncontrado } };

const Texto = z.string();
const TextoOuNulo = z.string().nullable();
const IdOuNulo = z.number().int().nullable();

/**
 * A linha de `public.mudancas` (`to_jsonb(m)` da RPC): só os campos que as
 * telas usam, conferidos; coluna nova da tabela é ignorada aqui (`strip`),
 * para não derrubar a tela a cada `add column` (R10). O resto da resposta é
 * estrito.
 */
const LinhaDaMudanca = z.object({
  tipo_mudanca: z.enum(VARIANTES_DE_MUDANCA),
  risco: Risco,
  pontuacao_risco: z.number().int().nullable(),
  risco_elevado: Risco.nullable(),
  respostas_risco: z.record(z.string(), z.unknown()).nullable(),
  modelo_id: IdOuNulo,
  justificativa: TextoOuNulo,
  justificativa_risco: TextoOuNulo,
  plano_implementacao: TextoOuNulo,
  plano_teste: TextoOuNulo,
  plano_reversao: TextoOuNulo,
  tempo_reversao_minutos: z.number().int().nullable(),
  justificativa_sem_teste: TextoOuNulo,
  justificativa_emergencia: TextoOuNulo,
  justificativa_conflito: TextoOuNulo,
  justificativa_fora_do_prazo: TextoOuNulo,
  justificativa_inicio: TextoOuNulo,
  janela_inicio: DataOuNula,
  janela_fim: DataOuNula,
  janela_aprovada_inicio: DataOuNula,
  janela_aprovada_fim: DataOuNula,
  excecao_congelamento: TextoOuNulo,
  resultado: z.enum(RESULTADOS_DE_MUDANCA).nullable(),
  motivo_reversao: TextoOuNulo,
  licoes: TextoOuNulo,
  inicio_real: DataOuNula,
  fim_real: DataOuNula,
  revisao_pos_implementacao: TextoOuNulo,
});

const ServicoDaMudanca = z.object({ id: z.number().int(), nome: Texto, criticidade: TextoOuNulo, principal: z.boolean() }).strict();

const AprovacaoDaMudanca = z.object({
  id: z.number().int(), numero: Texto, conjunto: z.number().int(), nivel: z.number().int(), modo: Texto, estado: Texto,
  tipo_aprovador: Texto, aprovador_id: z.string(), aprovador_nome: TextoOuNulo, comentario: TextoOuNulo,
  decidido_em: DataOuNula, prazo_em: DataOuNula, exige_justificativa: z.boolean(), pode_decidir: z.boolean(),
}).strict();

const ConflitoVisivel = z.object({
  id: z.number().int(), numero: Texto, titulo: Texto, estado: Texto, janela_inicio: DataOuNula, janela_fim: DataOuNula,
  sobreposicao_minutos: z.number().int().nullable(),
}).strict();

const TarefaDaMudanca = z.object({
  id: z.number().int(), numero: Texto, titulo: Texto, estado: Texto, versao: z.number().int(),
  fase: z.enum(['planejamento', 'implementacao', 'teste', 'revisao']), grupo_id: IdOuNulo, responsavel_id: TextoOuNulo,
  pode_atender: z.boolean(),
}).strict();

const Cabecalho = {
  id: z.number().int(), numero: Texto, titulo: Texto, descricao: TextoOuNulo, estado: Texto, versao: z.number().int(),
  grupo_id: IdOuNulo, responsavel_id: TextoOuNulo, mudanca: LinhaDaMudanca, servicos: z.array(ServicoDaMudanca),
  aprovacoes: z.array(AprovacaoDaMudanca),
};

const LeituraDoAtendimento = z.discriminatedUnion('visao', [
  z.object({ visao: z.literal('resumo'), id: z.number().int(), numero: Texto }).strict(),
  z.object({ visao: z.literal('aprovador'), ...Cabecalho }).strict(),
  z.object({
    visao: z.literal('completa'), ...Cabecalho,
    solicitante_id: TextoOuNulo, criado_em: Data,
    modelo: z.object({ id: z.number().int(), nome: Texto, situacao: Texto }).strict().nullable(),
    tarefas: z.array(TarefaDaMudanca), conflitos: z.array(ConflitoVisivel), conflitos_ocultos: z.number().int().nonnegative(),
  }).strict(),
]);

/** A CHG como a pessoa a vê: resumo, visão do aprovador ou completa (RF-MU14, RF-MU25). */
export type MudancaDoAtendimento = z.infer<typeof LeituraDoAtendimento>;

/** `public.ler_mudanca_do_atendimento`: nulo quando não existe, não é CHG ou a pessoa não atende. */
export async function lerDoAtendimento(cliente: ClienteMudancas, tarefaId: number): Promise<MudancaDoAtendimento | null> {
  const r = await chamarRpc(cliente, 'ler_mudanca_do_atendimento', { p_tarefa_id: tarefaId }, PADRAO);
  if (!r.ok || r.valor === null) return null;
  return formato(LeituraDoAtendimento, r.valor);
}

const Conferencia = z.object({
  conflitos: z.array(ConflitoVisivel.extend({ janela_inicio: Data, janela_fim: Data, sobreposicao_minutos: z.number().int() }).strict()),
  conflitos_ocultos: z.number().int().nonnegative(),
  congelamentos: z.array(z.object({ id: z.number().int(), nome: Texto, inicio: Data, fim: Data }).strict()),
  excecao: z.boolean(),
}).strict();
export type ConferenciaDaJanela = z.infer<typeof Conferencia>;

export type PedidoDeConferencia = { servicos: number[]; inicio: Date; fim: Date; tarefaId: number | null };

/** `public.conferir_janela_de_mudanca`: o limite de taxa é o do banco (G0026-10); aqui só a tradução. */
export async function conferirJanela(cliente: ClienteMudancas, p: PedidoDeConferencia): Promise<Resultado<ConferenciaDaJanela>> {
  const r = await chamarRpc(cliente, 'conferir_janela_de_mudanca', {
    p_servicos: p.servicos, p_inicio: p.inicio.toISOString(), p_fim: p.fim.toISOString(), p_mudanca_id: p.tarefaId,
  }, PADRAO, CONFERENCIA);
  return r.ok ? sucesso(formato(Conferencia, r.valor)) : r;
}

const CalendarioDoAtendimento = z.object({
  mudancas: z.array(z.object({
    id: z.number().int(), numero: Texto, titulo: Texto, estado: Texto, variante: z.enum(VARIANTES_DE_MUDANCA), grupo_id: IdOuNulo,
    janela_inicio: Data, janela_fim: Data, servicos: z.array(z.number().int()), risco: Risco.nullable(),
    conflito: z.boolean().nullable(), conflito_oculto: z.boolean().nullable(),
  }).strict()),
  pares: z.array(z.object({ a: z.number().int(), b: z.number().int() }).strict()),
  congelamentos: z.array(z.object({ id: z.number().int(), nome: Texto, inicio: Data, fim: Data, todos_servicos: z.boolean() }).strict()),
}).strict();
export type CalendarioDoAtendimento = z.infer<typeof CalendarioDoAtendimento>;

/** `public.calendario_de_mudancas_do_atendimento` (RF-MU31): filtros da lista fechada; o banco confere de novo (22023). */
export async function calendarioDoAtendimento(
  cliente: ClienteMudancas, de: Date, ate: Date, filtros: Record<string, readonly (number | string)[]>,
): Promise<Resultado<CalendarioDoAtendimento>> {
  const r = await chamarRpc(cliente, 'calendario_de_mudancas_do_atendimento', {
    p_de: de.toISOString(), p_ate: ate.toISOString(), p_filtros: filtros,
  }, PADRAO, { '22023': { codigo: 'entrada_invalida', mensagem: M.filtroDoCalendario } });
  return r.ok ? sucesso(formato(CalendarioDoAtendimento, r.valor)) : r;
}

const Historico = z.object({
  linhas: z.array(z.object({
    id: z.number().int(), criado_em: Data, ator: TextoOuNulo, tabela: z.enum(['tarefas', 'mudancas', 'aprovacoes', 'vinculos_tarefas']),
    operacao: Texto, acao: TextoOuNulo, registro: TextoOuNulo,
    campos: z.array(z.object({ campo: Texto, antes: z.unknown(), depois: z.unknown() }).strict()),
  }).strict()),
  proximo_cursor: z.number().int().nullable(),
}).strict();
export type HistoricoDeMudanca = z.infer<typeof Historico>;

/** `public.ler_historico_de_mudanca` (C7 da Emenda do G1): trilha projetada, 50 por página. */
export async function historico(cliente: ClienteMudancas, tarefaId: number, cursor: number | null): Promise<Resultado<HistoricoDeMudanca>> {
  const r = await chamarRpc(cliente, 'ler_historico_de_mudanca', { p_tarefa_id: tarefaId, p_cursor: cursor }, PADRAO);
  return r.ok ? sucesso(formato(Historico, r.valor)) : r;
}

/**
 * `public.registrar_mudanca_completa` (RF-MU09, G0026-08): uma transação só;
 * qualquer recusa desfaz tudo e volta com o SQLSTATE da etapa.
 */
export async function registrarCompleta(
  cliente: ClienteMudancas, dados: Record<string, unknown>, enviar: boolean, idCorrelacao: string,
): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'registrar_mudanca_completa', {
    p_dados: dados, p_enviar: enviar, p_id_correlacao: idCorrelacao,
  }, PADRAO, COMPLETA));
}

// ---------------------------------------------------------------------
// Configuração de mudanças (spec 0027, RF-PB22 a RF-PB26, RF-PB32)
// ---------------------------------------------------------------------

const Nomeado = z.strictObject({ id: z.number().int(), nome: z.string() });
const ModeloDaConfiguracao = z.strictObject({
  id: z.number().int(), nome: z.string(), descricao: z.string().nullable(), servico_id: z.number().int().nullable(), servico: z.string().nullable(),
  grupo_id: z.number().int().nullable(), grupo: z.string().nullable(), plano_implementacao: z.string(), plano_teste: z.string(),
  plano_reversao: z.string(), tempo_reversao_minutos: z.number().int(), janela_maxima_minutos: z.number().int(), situacao: z.string(),
  justificativa_situacao: z.string().nullable(), ativado_por: z.string().nullable(), ativado_em: z.string().nullable(),
  // Texto com microssegundos: volta igual na gravação (nunca como Date).
  atualizado_em: z.string(), usos: z.number().int(),
  tarefas: z.array(z.strictObject({ ordem: z.number().int(), titulo: z.string(), fase: z.string(), grupo_id: z.number().int() })),
});
export type ModeloDaConfiguracao = z.infer<typeof ModeloDaConfiguracao>;
const CongelamentoDaConfiguracao = z.strictObject({
  id: z.number().int(), nome: z.string(), inicio: z.string(), fim: z.string(), todos_servicos: z.boolean(), motivo: z.string(),
  versao: z.number().int(), criado_por: z.string().nullable(), servicos: z.array(Nomeado),
});
export type CongelamentoDaConfiguracao = z.infer<typeof CongelamentoDaConfiguracao>;
const Configuracao = z.strictObject({
  pode_editar_modelos: z.boolean(), pode_gerir_congelamentos: z.boolean(), modelos: z.array(ModeloDaConfiguracao),
  congelamentos: z.array(CongelamentoDaConfiguracao), servicos: z.array(Nomeado), grupos: z.array(Nomeado),
});
export type ConfiguracaoDeMudancas = z.infer<typeof Configuracao>;

/** Modelos e congelamentos da TELA-129 (`public.ler_configuracao_de_mudancas`). */
export async function lerConfiguracao(cliente: ClienteMudancas): Promise<Resultado<ConfiguracaoDeMudancas>> {
  const r = await chamarRpc(cliente, 'ler_configuracao_de_mudancas', {}, PADRAO);
  return r.ok ? sucesso(formato(Configuracao, r.valor)) : r;
}

export type ModeloConferido = {
  id: number | null; atualizadoEm: string | null; dados: Record<string, unknown>; tarefas: unknown[] | null; situacao: string | null;
  justificativa: string | null;
};

/** Grava o modelo conferindo `atualizado_em` (`public.salvar_modelo_conferido`). */
export async function salvarModeloConferido(cliente: ClienteMudancas, m: ModeloConferido): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'salvar_modelo_conferido', {
    p_id: m.id, p_atualizado_em: m.atualizadoEm, p_dados: m.dados, p_tarefas: m.tarefas, p_situacao: m.situacao,
    p_justificativa: m.justificativa,
  }, PADRAO, MODELO_DA_CONFIGURACAO));
}

/** Altera o congelamento conferindo a versão (`public.alterar_congelamento`). */
export async function alterarCongelamento(cliente: ClienteMudancas, id: number, versao: number, c: Congelamento): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'alterar_congelamento', {
    p_id: id, p_versao: versao, p_nome: c.nome, p_inicio: c.inicio.toISOString(), p_fim: c.fim.toISOString(), p_servicos: c.servicos,
    p_motivo: c.motivo,
  }, PADRAO, CONGELAMENTO_DA_TELA));
}

/** Remove o congelamento conferindo a versão (`public.remover_congelamento`). */
export async function removerCongelamento(cliente: ClienteMudancas, id: number, versao: number): Promise<Resultado<Gravacao>> {
  return comoGravacao(await chamarRpc(cliente, 'remover_congelamento', { p_id: id, p_versao: versao }, PADRAO, CONGELAMENTO_DA_TELA));
}
