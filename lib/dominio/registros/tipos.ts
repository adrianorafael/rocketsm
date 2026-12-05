/**
 * Vocabulário canônico dos registros (glossário, seções 1 e 2; ADR 0004):
 * tipos, estados por tipo, terminais e motivos de espera. Fixos no MVP; o
 * administrador muda só os rótulos (P-002). Domínio puro (SD-005).
 */

/** Tipos da tabela base `tarefas`, mais a aprovação, que tem tabela própria. */
export const TIPOS_DE_REGISTRO = [
  'requisicao',
  'item_requisicao',
  'tarefa_catalogo',
  'incidente',
  'tarefa_incidente',
  'problema',
  'tarefa_problema',
  'mudanca',
  'tarefa_mudanca',
  'aprovacao',
] as const;
export type TipoDeRegistro = (typeof TIPOS_DE_REGISTRO)[number];

/** Os quatro tipos de tarefa filha: mesmo workflow (workflows-por-tipo.md, seção 3). */
export const TIPOS_DE_TAREFA = ['tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca'] as const;
export type TipoDeTarefa = (typeof TIPOS_DE_TAREFA)[number];

/** Diz se o tipo é uma tarefa filha (SCTASK, ITASK, PTASK, CTASK). */
export function ehTarefa(tipo: TipoDeRegistro): tipo is TipoDeTarefa {
  return (TIPOS_DE_TAREFA as readonly string[]).includes(tipo);
}

/** Variantes da mudança (RN-250): mesmos estados, caminhos diferentes. */
export const VARIANTES_DE_MUDANCA = ['padrao', 'normal', 'emergencial'] as const;
export type VarianteDeMudanca = (typeof VARIANTES_DE_MUDANCA)[number];

const ESTADOS_DE_TAREFA = ['pendente', 'aberta', 'em_atendimento', 'em_espera', 'concluida', 'nao_concluida', 'cancelada'] as const;

/** Estados de cada tipo, na ordem do glossário (seção 2). */
export const ESTADOS: Readonly<Record<TipoDeRegistro, readonly string[]>> = {
  requisicao: ['aberta', 'concluida', 'cancelada'],
  item_requisicao: ['aguardando_aprovacao', 'aberto', 'em_atendimento', 'em_espera', 'concluido', 'nao_concluido', 'rejeitado', 'cancelado'],
  tarefa_catalogo: ESTADOS_DE_TAREFA,
  incidente: ['novo', 'em_atendimento', 'em_espera', 'resolvido', 'fechado', 'cancelado'],
  tarefa_incidente: ESTADOS_DE_TAREFA,
  problema: ['novo', 'em_analise', 'causa_identificada', 'erro_conhecido', 'resolvido', 'fechado', 'cancelado'],
  tarefa_problema: ESTADOS_DE_TAREFA,
  mudanca: ['rascunho', 'avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao', 'em_revisao', 'fechada', 'cancelada'],
  tarefa_mudanca: ESTADOS_DE_TAREFA,
  aprovacao: ['pendente', 'aprovada', 'rejeitada', 'cancelada'],
};

const TERMINAIS_DE_TAREFA = ['concluida', 'nao_concluida', 'cancelada'] as const;

/** Estados terminais (glossário, seção 2). `resolvido` de INC e PRB não é terminal. */
export const TERMINAIS: Readonly<Record<TipoDeRegistro, readonly string[]>> = {
  requisicao: ['concluida', 'cancelada'],
  item_requisicao: ['concluido', 'nao_concluido', 'rejeitado', 'cancelado'],
  tarefa_catalogo: TERMINAIS_DE_TAREFA,
  incidente: ['fechado', 'cancelado'],
  tarefa_incidente: TERMINAIS_DE_TAREFA,
  problema: ['fechado', 'cancelado'],
  tarefa_problema: TERMINAIS_DE_TAREFA,
  mudanca: ['fechada', 'cancelada'],
  tarefa_mudanca: TERMINAIS_DE_TAREFA,
  aprovacao: ['aprovada', 'rejeitada', 'cancelada'],
};

/** Diz se o estado é terminal no tipo. */
export function ehTerminal(tipo: TipoDeRegistro, estado: string): boolean {
  return TERMINAIS[tipo].includes(estado);
}

/** Motivos de espera canônicos (glossário; RN-110, RN-158). Rótulo e pausa de SLA são configuráveis. */
export const MOTIVOS_DE_ESPERA = ['aguardando_usuario', 'aguardando_fornecedor', 'aguardando_mudanca', 'aguardando_aprovacao', 'outro'] as const;
export type MotivoDeEspera = (typeof MOTIVOS_DE_ESPERA)[number];

/** Tipos de vínculo entre registros (glossário; RN-020). */
export const TIPOS_DE_VINCULO = ['causado_por', 'resolve', 'duplicado_de', 'relacionado', 'pai_filho'] as const;
export type TipoDeVinculo = (typeof TIPOS_DE_VINCULO)[number];

/** Códigos de fechamento que só o sistema usa (RN-163): não aparecem para o agente. */
export const CODIGOS_SO_DO_SISTEMA = ['duplicado', 'resolvido_pela_origem'] as const;

/** Tamanhos de texto (RN-005, RN-162, colunas de `tarefas`, `incidentes` e notas). */
export const LIMITES_DE_TEXTO = {
  tituloMinimo: 5,
  tituloMaximo: 160,
  descricaoMaxima: 20000,
  solucaoMinima: 20,
  solucaoMaxima: 5000,
  notaMaxima: 20000,
  motivoMaximo: 500,
  observacaoCancelamentoMaxima: 1000,
  sistemasAfetadosMaximo: 500,
} as const;
