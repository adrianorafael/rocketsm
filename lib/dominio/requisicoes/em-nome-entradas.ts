/** Entradas do pedido em nome (spec 0028, entrega C; R6): allowlist com Zod. */
import { z } from 'zod';
import { MAXIMO_DO_COMENTARIO } from '@/lib/dominio/catalogo/entradas';
import { MENSAGENS_DO_PEDIDO_EM_NOME as M } from './em-nome';

const Id = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const Uuid = z.guid();

/** Respostas do formulário em texto JSON; JSON ruim é recusado. */
const Respostas = z.string().max(100_000).transform((s, ctx) => {
  try {
    const v: unknown = JSON.parse(s);
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    // cai na recusa abaixo
  }
  ctx.addIssue({ code: 'custom', message: M.entradaInvalida });
  return z.NEVER;
});

export const EsquemaPedidoEmNome = z.object({
  solicitanteId: Uuid,
  beneficiarioId: z.preprocess((v) => (v === '' || v === undefined ? null : v), Uuid.nullable()),
  portalId: Id,
  itemId: Id,
  respostas: Respostas,
  comentario: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? null : v ?? null), z.string().trim().max(MAXIMO_DO_COMENTARIO).nullable()),
  chave: Uuid,
});
export type EntradaPedidoEmNome = z.infer<typeof EsquemaPedidoEmNome>;

export const EsquemaDoSolicitante = Uuid;
export const EsquemaDoId = Id;
