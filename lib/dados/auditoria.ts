/**
 * Leitura da trilha de auditoria pela sessão (spec 0034, entrega B, seção
 * 18): só por `public.ler_trilha_de_auditoria` e `public.ler_evento_de_auditoria`
 * (20270114101000), que aplicam o predicado da `auditoria_select`, a máscara
 * da LGPD e o registro de acesso. Esquemas estritos: chave nova ou faltando é
 * falha de dependência. `criado_em` fica como o texto do banco (o cursor e o
 * detalhe perderiam os microssegundos num `Date`).
 */
import 'server-only';
import { z } from 'zod';
import type { Resultado } from '@/lib/dominio/erros';
import type { CursorDaTrilha, FiltrosDaTrilha } from '@/lib/dominio/auditoria/trilha';
import { chamarRpc, type ClienteRpc, formato, traducoesPadrao } from './rpc';

export type ClienteAuditoria = ClienteRpc;

const PADRAO = traducoesPadrao({
  semPermissao: 'Você não tem acesso à trilha de auditoria.',
  naoEncontrado: 'Evento não encontrado.',
  conflitoDeVersao: 'Atualize a página.',
  regraViolada: 'Filtros inválidos.',
  entradaInvalida: 'Confira os filtros: o período pode ter até 92 dias.',
});

const FORMA_DA_LINHA = {
  id: z.number().int().positive(), criado_em: z.string(), autor: z.string().nullable(),
  ator_tipo: z.string(), tabela: z.string(), operacao: z.string(), acao: z.string().nullable(),
  alvo: z.string().nullable(), canal: z.string().nullable(), ip: z.string().nullable(), demonstracao: z.boolean(),
};
const Linha = z.strictObject(FORMA_DA_LINHA);
const Cursor = z.strictObject({ criado_em: z.string(), id: z.number().int().positive() });
const Pagina = z.strictObject({
  linhas: z.array(Linha), proximo: Cursor.nullable(), total: z.number().int().nonnegative(), total_limitado: z.boolean(),
});
const Carga = z.unknown();
const Evento = z.strictObject({ ...FORMA_DA_LINHA, antes: Carga, depois: Carga, campos: z.array(z.string()) }).nullable();

export type LinhaDaTrilha = z.infer<typeof Linha>;
export type PaginaDaTrilha = z.infer<typeof Pagina>;
export type EventoDaTrilha = NonNullable<z.infer<typeof Evento>>;

/** Uma página da trilha com os filtros e o cursor (`null` na primeira). */
export async function lerTrilha(
  cliente: ClienteAuditoria, filtros: FiltrosDaTrilha, cursor: CursorDaTrilha | null, limite: number,
): Promise<Resultado<PaginaDaTrilha>> {
  const r = await chamarRpc(cliente, 'ler_trilha_de_auditoria', { p_filtros: filtros, p_cursor: cursor, p_limite: limite }, PADRAO);
  return r.ok ? { ok: true, valor: formato(Pagina, r.valor) } : r;
}

/** Um evento com antes e depois já mascarados; `null` para o que não se vê e o que não existe. */
export async function lerEvento(cliente: ClienteAuditoria, id: number, criadoEm: string): Promise<Resultado<EventoDaTrilha | null>> {
  const r = await chamarRpc(cliente, 'ler_evento_de_auditoria', { p_id: id, p_criado_em: criadoEm }, PADRAO);
  return r.ok ? { ok: true, valor: formato(Evento, r.valor) } : r;
}
