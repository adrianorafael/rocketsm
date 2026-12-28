/**
 * Casos de uso da TELA-235, trilha de auditoria (spec 0034, entrega B). A
 * página já passou pela guarda da administração; o banco confere de novo o
 * papel, aplica o predicado e grava o acesso. Só leitura: nenhuma ação.
 */
import 'server-only';
import type { CursorDaTrilha } from '@/lib/dominio/auditoria/trilha';
import { type BuscaDaTrilha, filtrosDoBanco, LINHAS_DA_TRILHA } from '@/lib/dominio/auditoria/trilha';
import type { ContextoAdministracao } from './pessoas';

/** A página da trilha na posição da pilha (o último cursor; vazia, a primeira página). */
export async function lerPaginaDaTrilha(contexto: Pick<ContextoAdministracao, 'dados'>, busca: BuscaDaTrilha) {
  const cursor: CursorDaTrilha | null = busca.pilha.at(-1) ?? null;
  return contexto.dados.auditoria.lerTrilha(filtrosDoBanco(busca), cursor, LINHAS_DA_TRILHA);
}

/** O evento aberto no detalhe, ou `null` quando não se vê. */
export async function lerEventoDaTrilha(contexto: Pick<ContextoAdministracao, 'dados'>, id: number, criadoEm: string) {
  return contexto.dados.auditoria.lerEvento(id, criadoEm);
}
