/**
 * Requisição, itens e tarefas do modelo (spec 0007: RF-C15 a RF-C18; RN-100
 * a RN-113, RN-118 a RN-122). Domínio puro (SD-005).
 *
 * O banco aplica as mesmas regras por gatilho (`privado.calcular_estado_requisicao`,
 * `privado.avancar_item_requisicao`, `privado.solicitante_cancela_item`);
 * aqui elas decidem antes de chamar e explicam a recusa em pt-BR.
 */
import { DIAS_UTEIS_PARA_REABRIR } from '@/lib/dominio/registros/maquina';

/** Estados do RITM (glossário). */
export const ESTADOS_DO_ITEM = [
  'aguardando_aprovacao', 'aberto', 'em_atendimento', 'em_espera', 'concluido', 'nao_concluido', 'rejeitado', 'cancelado',
] as const;
export type EstadoDoItem = (typeof ESTADOS_DO_ITEM)[number];
const TERMINAIS_DO_ITEM: ReadonlySet<string> = new Set(['concluido', 'nao_concluido', 'rejeitado', 'cancelado']);

/** Estados da SCTASK. */
export type EstadoDaTarefa = 'pendente' | 'aberta' | 'em_atendimento' | 'em_espera' | 'concluida' | 'nao_concluida' | 'cancelada';
const TERMINAIS_DA_TAREFA: ReadonlySet<string> = new Set(['concluida', 'nao_concluida', 'cancelada']);

/** Mensagens das ações do solicitante (R17). */
export const MENSAGENS_DE_REQUISICAO = {
  naoCancelaSozinho: 'O atendimento deste item já começou. Peça o cancelamento por um comentário.',
  requisicaoEncerrada: 'Este pedido já foi encerrado.',
  soConcluido: 'Só dá para informar que não foi atendido depois que o item é concluído.',
  prazoEsgotado: 'O prazo de 5 dias úteis para informar que não foi atendido acabou. Abra um novo pedido.',
  motivoCurto: 'Conte em pelo menos 10 caracteres o que faltou.',
  soQuemPediu: 'Só quem pediu ou quem recebe o item pode fazer isso.',
  pedidoDeCancelamento: 'Pedido de cancelamento',
} as const;

/** Item terminal (RN-100). */
export function itemTerminal(estado: string): boolean {
  return TERMINAIS_DO_ITEM.has(estado);
}

/**
 * Estado derivado da REQ (RN-100 a RN-102), igual a
 * `privado.calcular_estado_requisicao`: algum item não terminal, aberta;
 * todos terminais com algum concluído ou não concluído, concluída; todos
 * rejeitados ou cancelados, cancelada. Sem item, aberta.
 */
export function estadoDaRequisicao(itens: readonly string[]): 'aberta' | 'concluida' | 'cancelada' {
  if (itens.length === 0 || itens.some((e) => !itemTerminal(e))) return 'aberta';
  return itens.some((e) => e === 'concluido' || e === 'nao_concluido') ? 'concluida' : 'cancelada';
}

/** Uma SCTASK como o avanço a vê. */
export type TarefaDoItem = { ordem: number; obrigatoria: boolean; estado: EstadoDaTarefa };

function terminal(t: TarefaDoItem): boolean {
  return TERMINAIS_DA_TAREFA.has(t.estado);
}

/**
 * Etapa que abre agora (RN-109): a menor com tarefa pendente, quando as
 * obrigatórias das etapas anteriores terminaram sem `nao_concluida`. Nula
 * se nada abre.
 */
export function etapaQueAbre(tarefas: readonly TarefaDoItem[]): number | null {
  const pendentes = tarefas.filter((t) => t.estado === 'pendente').map((t) => t.ordem);
  if (pendentes.length === 0) return null;
  const menor = Math.min(...pendentes);
  const bloqueia = tarefas.some((t) => t.ordem < menor && t.obrigatoria && (t.estado === 'nao_concluida' || !terminal(t)));
  return bloqueia ? null : menor;
}

/**
 * Desfecho do RITM (RN-111, RN-113) quando todas as SCTASK terminaram:
 * alguma obrigatória não concluída, `nao_concluido`; alguma concluída,
 * `concluido`; todas canceladas, nada muda (nulo). Nulo também com tarefa aberta.
 */
export function desfechoDoItem(tarefas: readonly TarefaDoItem[]): 'concluido' | 'nao_concluido' | null {
  if (tarefas.length === 0 || tarefas.some((t) => !terminal(t))) return null;
  if (tarefas.some((t) => t.obrigatoria && t.estado === 'nao_concluida')) return 'nao_concluido';
  return tarefas.some((t) => t.estado === 'concluida') ? 'concluido' : null;
}

/**
 * O solicitante cancela o RITM sozinho (RN-118, RN-119): aguardando
 * aprovação, ou aberto sem SCTASK em atendimento ou em espera. Fora disso,
 * pede por nota pública.
 */
export function solicitanteCancelaSozinho(estado: string, tarefas: readonly Pick<TarefaDoItem, 'estado'>[]): boolean {
  if (estado === 'aguardando_aprovacao') return true;
  return estado === 'aberto' && !tarefas.some((t) => t.estado === 'em_atendimento' || t.estado === 'em_espera');
}

/** Dentro do prazo de reabertura pelo calendário (RN-012, RN-122, PEND-027). */
export function dentroDoPrazoDeReabertura(diasUteisDesdeTermino: number | null): boolean {
  return diasUteisDesdeTermino !== null && diasUteisDesdeTermino <= DIAS_UTEIS_PARA_REABRIR;
}

/** Texto da nota de pedido de cancelamento (RN-121). */
export function notaDePedidoDeCancelamento(motivo: string): string {
  return `${MENSAGENS_DE_REQUISICAO.pedidoDeCancelamento}: ${motivo.trim()}`;
}
