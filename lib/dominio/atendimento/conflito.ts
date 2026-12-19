/**
 * Faixa do conflito de versão (spec 0023, RF-Q23 e G0023-08): com o autor e
 * a hora quando o último evento da atividade explica a versão nova; só com a
 * hora de `atualizado_em` quando a versão mudou sem evento (a classificação
 * não grava evento nesta leva). Domínio puro, sem Zod.
 */
import { FUSO_DA_INSTALACAO } from '@/lib/dominio/sla/calendario';
import { MENSAGENS_DO_ATENDIMENTO } from './mensagens';

/** Tolerância entre o `criado_em` do evento e o `atualizado_em` da mesma transação. */
const TOLERANCIA_MS = 1000;

export type UltimoEvento = { criado_em: string; ator_nome: string | null } | null;

/**
 * O texto da faixa do conflito.
 *
 * @example textoDoConflito('INC0004512', '2026-12-19T13:42:00Z', { criado_em: '2026-12-19T13:42:00Z', ator_nome: 'Juliana Prado' })
 * // "INC0004512 foi alterado por Juliana Prado às 10:42. Confira e tente de novo."
 */
export function textoDoConflito(numero: string, atualizadoEm: string, ultimo: UltimoEvento, fuso: string = FUSO_DA_INSTALACAO): string {
  const atualizado = new Date(atualizadoEm);
  if (ultimo && ultimo.ator_nome && new Date(ultimo.criado_em).getTime() >= atualizado.getTime() - TOLERANCIA_MS) {
    return MENSAGENS_DO_ATENDIMENTO.conflito(numero, new Date(ultimo.criado_em), ultimo.ator_nome, fuso);
  }
  return MENSAGENS_DO_ATENDIMENTO.conflito(numero, atualizado, null, fuso);
}
