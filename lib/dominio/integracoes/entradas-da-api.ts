/**
 * Corpos aceitos pela API pública (OpenAPI de 07-integracoes, seção 2.4:
 * `NovoIncidente`, `NovaNota`; spec 0006 RF-I04, RF-I08). Allowlist estrita:
 * campo desconhecido, inclusive `prioridade` (RN-561), é 422. Mensagens em
 * pt-BR por campo. Domínio puro (SD-005).
 */
import { z } from 'zod';
import { IMPACTOS, URGENCIAS } from '@/lib/dominio/registros/prioridade';
import type { ErrosPorCampo } from './erros-da-api';

const texto = (min: number, max: number, mensagem: string) => z.string({ error: mensagem }).trim().min(min, mensagem).max(max, mensagem);

export const EsquemaNovoIncidente = z.strictObject({
  titulo: texto(1, 200, 'Envie um título de 1 a 200 caracteres.'),
  descricao: z.string({ error: 'A descrição precisa ser texto.' }).max(20_000, 'A descrição passa de 20.000 caracteres.').optional(),
  solicitante_email: z.email({ error: 'Envie um e-mail válido.' }).max(254, 'O e-mail passa de 254 caracteres.'),
  impacto: z.enum(IMPACTOS, { error: 'Use alto, medio ou baixo.' }).optional(),
  urgencia: z.enum(URGENCIAS, { error: 'Use alta, media ou baixa.' }).optional(),
  servico_afetado: texto(1, 120, 'O serviço afetado precisa ter de 1 a 120 caracteres.').optional(),
  grupo: texto(1, 120, 'O grupo precisa ter de 1 a 120 caracteres.').optional(),
  referencia_externa: texto(1, 200, 'A referência externa precisa ter de 1 a 200 caracteres.').optional(),
});
export type NovoIncidente = z.infer<typeof EsquemaNovoIncidente>;

export const EsquemaNovaNota = z.strictObject({
  texto: texto(1, 20_000, 'Envie o texto da nota, de 1 a 20.000 caracteres.'),
});

/**
 * Número de INC (`NumeroIncidente`) e de qualquer registro
 * (`/registros/{numero}/status`). O OpenAPI de 07 diz sete dígitos, mas
 * `privado.gerar_numero` usa "no mínimo sete" (INC10000000 depois de
 * INC9999999, bateria.sql): aceitamos de 7 a 12 (desvio 6 da spec).
 */
export const NUMERO_INCIDENTE = /^INC[0-9]{7,12}$/;
export const NUMERO_REGISTRO = /^(REQ|RITM|SCTASK|INC|ITASK|PRB|PTASK|CHG|CTASK)[0-9]{7,12}$/;
/** RN-559. */
export const CHAVE_IDEMPOTENCIA = /^[A-Za-z0-9_-]{1,128}$/;

/** Erros por campo para o 422, a partir do erro do Zod. */
export function errosPorCampo(erro: z.ZodError): ErrosPorCampo {
  const saida: ErrosPorCampo = {};
  const somar = (campo: string, msg: string) => { (saida[campo] ??= []).push(msg); };
  for (const i of erro.issues) {
    if (i.code === 'unrecognized_keys') for (const k of i.keys) somar(k, 'Campo não aceito.');
    else somar(i.path.join('.') || 'corpo', i.path.length ? i.message : 'Envie um objeto JSON.');
  }
  return saida;
}

/**
 * Valida um corpo contra o esquema.
 *
 * @returns Os dados, ou os erros por campo.
 */
export function validarCorpo<T extends z.ZodType>(esquema: T, corpo: unknown):
  { ok: true; dados: z.infer<T> } | { ok: false; erros: ErrosPorCampo } {
  const r = esquema.safeParse(corpo);
  return r.success ? { ok: true, dados: r.data } : { ok: false, erros: errosPorCampo(r.error) };
}
