/**
 * Entradas das Server Actions dos webhooks de saída e do registro de
 * chamadas (spec 0014, RF-X21; R6, CTRL-010): allowlist com Zod e
 * mensagens em pt-BR. O Zod confere forma e teto; a URL é de
 * `conferirUrlDeSaida` e da resolução conferida, e o banco confere de
 * novo. Domínio puro (SD-005).
 */
import { z } from 'zod';
import { MENSAGENS_DE_SAIDA as M } from './mensagens-de-saida';
import { TAMANHO_MAXIMO_DA_URL } from './saida';
import { EVENTOS_DE_WEBHOOK, TIPOS_DE_REGISTRO_DO_WEBHOOK } from './webhooks-saida';

export const MENSAGENS_DE_ENTRADA_DE_SAIDA = {
  id: 'Cadastro inválido.',
  versao: 'Atualize a página e tente de novo.',
  filtro: 'Escolha um filtro da lista.',
} as const;
const E = MENSAGENS_DE_ENTRADA_DE_SAIDA;

/** Intervalo máximo do reenvio em lote (RN-598). */
export const DIAS_DO_REENVIO_EM_LOTE = 30;

const Id = z.coerce.number({ error: E.id }).int(E.id).positive(E.id).max(Number.MAX_SAFE_INTEGER, E.id);
const Versao = z.string({ error: E.versao }).trim().min(1, E.versao).max(40, E.versao);
const vazioNulo = (v: unknown) => (v === '' || v === undefined ? null : v);
/** Caixa de seleção: só `true` e `on` ligam. */
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());
const lista = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter((s) => s !== '') : v ?? []);
const semRepetir = (v: string[]) => [...new Set(v)];

/** A URL passa pelo teto aqui; a conferência é de `conferirUrlDeSaida`. */
const CamposDaAssinatura = {
  nome: z.string({ error: M.nome }).trim().min(1, M.nome).max(120, M.nome),
  url: z.string({ error: M.urlDeSaida }).max(TAMANHO_MAXIMO_DA_URL + 100, M.urlDeSaida),
  eventos: z.preprocess(lista, z.array(z.enum(EVENTOS_DE_WEBHOOK, { error: M.eventos }), { error: M.eventos })
    .min(1, M.eventos).max(EVENTOS_DE_WEBHOOK.length * 2, M.eventos).transform(semRepetir)),
  tiposRegistro: z.preprocess(lista, z.array(z.enum(TIPOS_DE_REGISTRO_DO_WEBHOOK, { error: M.tiposDeRegistro }), { error: M.tiposDeRegistro })
    .max(TIPOS_DE_REGISTRO_DO_WEBHOOK.length * 2, M.tiposDeRegistro).transform(semRepetir)),
};

export const EsquemaNada = z.object({});

export const EsquemaCriarWebhook = z.object(CamposDaAssinatura);
export type EntradaCriarWebhook = z.infer<typeof EsquemaCriarWebhook>;

export const EsquemaSalvarWebhook = z.object({ id: Id, atualizadoEm: Versao, ...CamposDaAssinatura });
export type EntradaSalvarWebhook = z.infer<typeof EsquemaSalvarWebhook>;

export const EsquemaSituacaoWebhook = z.object({ id: Id, atualizadoEm: Versao, ativa: Booleano });

export const EsquemaTrocarSegredoWebhook = z.object({ id: Id, atualizadoEm: Versao });

export const EsquemaLerEntregasWebhook = z.object({
  webhookId: Id,
  estado: z.preprocess(vazioNulo, z.enum(['pendente', 'enviando', 'entregue', 'falhou', 'dead_letter'], { error: E.filtro }).nullable()),
});

export const EsquemaReenviarEntrega = z.object({ entregaId: Id });

const Data = z.coerce.date({ error: M.intervalo }).refine((d) => !Number.isNaN(d.getTime()), M.intervalo);

/** Reenvio em lote do dead-letter (RN-598): de `desde` a `ate`, até 30 dias. */
export const EsquemaReenviarDeadLetter = z.object({ webhookId: Id, desde: Data, ate: Data }).refine(
  (r) => r.desde < r.ate && r.ate.getTime() - r.desde.getTime() <= DIAS_DO_REENVIO_EM_LOTE * 86_400_000,
  { message: M.intervalo, path: ['ate'] });

export const EsquemaLerChamadasDeOrigem = z.object({ origemId: Id, soFalhas: Booleano });
