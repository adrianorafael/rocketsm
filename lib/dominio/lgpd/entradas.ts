/**
 * Esquemas Zod das Server Actions da LGPD (spec 0008, RF-L16; R6, CTRL-010).
 * Só o formato: as regras (tamanhos, campos, prazo) ficam em `titular.ts`,
 * `retencao.ts` e no banco. Os textos vêm do formulário; vazio vira ausente.
 * Domínio puro.
 */
import { z } from 'zod';
import { ESTADOS_DE_ATENDIMENTO } from './titular';

const Opcional = z.string().max(5000).optional().transform((v) => (v === undefined || v.trim() === '' ? undefined : v));
const Texto = z.string().max(5000);
const Id = z.coerce.number().int().positive();
const Uuid = z.guid();

export const EsquemaPedirCorrecao = z.object({
  nome: Opcional, cargo: Opcional, departamento: Opcional, localidade: Opcional, justificativa: Opcional,
});
export const EsquemaPedirEliminacao = z.object({ justificativa: Opcional });
export const EsquemaExportar = z.object({});

export const EsquemaAtenderPedido = z.object({ id: Id, estado: z.enum(ESTADOS_DE_ATENDIMENTO), resposta: Opcional });
export const EsquemaAnonimizarTitular = z.object({
  titularId: Uuid, confirmacao: Texto, motivo: Texto, pedidoId: z.union([z.literal('').transform(() => undefined), Id]).optional(),
});
export const EsquemaAlterarPrazo = z.object({ categoria: z.string().regex(/^[a-z_]{1,60}$/), prazo: Id, motivo: Texto });
export const EsquemaRegistrarBaseLegal = z.object({ codigo: z.string().regex(/^[a-z_]{1,60}$/), baseLegal: Texto, motivo: Texto });
export const EsquemaFila = z.object({});
