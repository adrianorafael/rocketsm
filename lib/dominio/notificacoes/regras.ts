/**
 * Regras de notificação (spec 0014, RF-X14; RF-255, RN-460, RN-580,
 * RN-035): as listas fechadas do esquema de `regras_notificacao` e as duas
 * restrições que o banco confere (`ck_regras_nota_privada` e
 * `ck_regras_tarefa_filha`), aqui para a mensagem chegar antes do banco.
 * O banco continua a barreira (23514). Domínio puro (SD-005).
 */

export const EVENTOS_DE_REGRA = [
  'criado', 'estado_alterado', 'atribuido', 'nota_publica', 'nota_privada', 'aprovacao_solicitada',
  'aprovacao_decidida', 'sla_alerta', 'sla_violado',
] as const;
export type EventoDeRegra = (typeof EVENTOS_DE_REGRA)[number];

export const TIPOS_DE_REGISTRO_DA_REGRA = [
  'requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente', 'problema',
  'tarefa_problema', 'mudanca', 'tarefa_mudanca', 'aprovacao',
] as const;

export const DESTINATARIOS_DA_REGRA = [
  'solicitante', 'beneficiario', 'responsavel', 'grupo_atribuido', 'coordenador', 'aprovador', 'observador',
] as const;
export type DestinatarioDaRegra = (typeof DESTINATARIOS_DA_REGRA)[number];

export const CANAIS_DA_REGRA = ['email', 'slack', 'teams', 'app'] as const;
export type CanalDaRegra = (typeof CANAIS_DA_REGRA)[number];

/** Por que a regra não serve. */
export type MotivoDaRegra = 'nota_privada_destinatario' | 'nota_privada_email' | 'tarefa_filha_solicitante';

const QUEM_ATENDE: ReadonlySet<string> = new Set(['responsavel', 'grupo_atribuido', 'coordenador']);
const TAREFAS_FILHAS: ReadonlySet<string> = new Set(['tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca']);

/** O motivo da recusa, ou nulo quando a regra cabe nas restrições do esquema. */
export function motivoDaRegraInvalida(r: {
  evento: EventoDeRegra; tipoRegistro: string | null; destinatarios: readonly DestinatarioDaRegra[]; canais: readonly CanalDaRegra[];
}): MotivoDaRegra | null {
  if (r.evento === 'nota_privada') {
    if (r.destinatarios.some((d) => !QUEM_ATENDE.has(d))) return 'nota_privada_destinatario';
    if (r.canais.includes('email')) return 'nota_privada_email';
  }
  if (r.tipoRegistro !== null && TAREFAS_FILHAS.has(r.tipoRegistro)
    && r.destinatarios.some((d) => d === 'solicitante' || d === 'beneficiario')) return 'tarefa_filha_solicitante';
  return null;
}
