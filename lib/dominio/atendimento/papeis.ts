/**
 * Quem usa o console do atendimento (spec 0023, RF-Q01 a RF-Q03; RN-506):
 * os mesmos três papéis das ações do atendente em `app/_acoes/registros.ts`.
 * Domínio puro, sem Zod.
 */
import type { Papel } from '@/lib/dominio/autenticacao';

export const PAPEIS_DO_ATENDIMENTO: readonly Papel[] = ['agente', 'coordenador', 'gestor_de_mudancas'];

/** A pessoa tem algum papel de atendimento (a página inicial leva ao console, RF-Q03). */
export function temPapelDeAtendimento(papeis: readonly string[]): boolean {
  return PAPEIS_DO_ATENDIMENTO.some((p) => papeis.includes(p));
}
