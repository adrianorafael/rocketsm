/**
 * Quais registros uma Server Action de registro pode ter tocado, para o
 * despacho pós-commit (spec 0005 RF-S12). Fica fora de app/_acoes porque um
 * módulo 'use server' só exporta funções assíncronas.
 */
import type { Gravacao } from '@/lib/dados/registros';

/**
 * Registros cujos eventos a ação pode ter criado: o da entrada (`tarefaId`,
 * `origemId` e `destinoId`, `paiId`) e, quando a entrada não aponta um
 * registro existente, o que a gravação criou.
 */
export function registrosAfetados(entrada: unknown, gravacao: Gravacao): number[] {
  const e = (entrada ?? {}) as Partial<Record<'tarefaId' | 'origemId' | 'destinoId' | 'paiId', unknown>>;
  const ids = [e.tarefaId, e.origemId, e.destinoId, e.paiId];
  if (e.tarefaId === undefined && e.origemId === undefined) ids.push(gravacao.id);
  return [...new Set(ids.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0))];
}
