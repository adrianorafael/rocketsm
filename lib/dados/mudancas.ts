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
