/**
 * Entradas das Server Actions de modelos e regras de notificação (spec
 * 0014, RF-X20; R6, CTRL-010): allowlist com Zod e mensagens em pt-BR. O
 * Zod confere forma e teto; o conteúdo do modelo é de
 * `motivoDoModeloInvalido` e as restrições da regra de
 * `motivoDaRegraInvalida`, e o banco confere de novo. Domínio puro (SD-005).
 */
import { z } from 'zod';
import { LIMITES_DO_MODELO } from './modelos';
import { CANAIS_DA_REGRA, DESTINATARIOS_DA_REGRA, EVENTOS_DE_REGRA, TIPOS_DE_REGISTRO_DA_REGRA } from './regras';

export const MENSAGENS_DE_ENTRADA_DE_NOTIFICACOES = {
  id: 'Cadastro inválido.',
  versao: 'Atualize a página e tente de novo.',
  texto: 'O texto passou do limite.',
  nome: 'Dê um nome de 1 a 120 caracteres.',
  evento: 'Escolha um evento da lista.',
  tipo: 'Escolha um tipo de registro da lista.',
  destinatarios: 'Escolha ao menos um destinatário da lista.',
  canais: 'Escolha ao menos um canal da lista.',
  filtro: 'Escolha um filtro da lista.',
} as const;
const E = MENSAGENS_DE_ENTRADA_DE_NOTIFICACOES;

const Id = z.coerce.number({ error: E.id }).int(E.id).positive(E.id).max(Number.MAX_SAFE_INTEGER, E.id);
/** O `atualizado_em` lido pela tela (trava otimista, RN-533 a). */
const Versao = z.string({ error: E.versao }).trim().min(1, E.versao).max(40, E.versao);
const vazioNulo = (v: unknown) => (v === '' || v === undefined ? null : v);
/** Caixa de seleção: só `true` e `on` ligam. */
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());
/** Lista "a, b" (ou array), sem vazios e sem repetição. */
const lista = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter((s) => s !== '') : v ?? []);
const ListaDe = <T extends readonly [string, ...string[]]>(valores: T, mensagem: string) => z.preprocess(
  lista, z.array(z.enum(valores, { error: mensagem }), { error: mensagem }).min(1, mensagem).max(valores.length * 2, mensagem)
    .transform((v) => [...new Set(v)]));

/** Assunto e corpo vão como escritos (o espaço do texto é do modelo); só o teto é conferido aqui. */
const CamposDoTexto = {
  assunto: z.preprocess(vazioNulo, z.string({ error: E.texto }).max(LIMITES_DO_MODELO.assunto, E.texto).nullable()),
  corpo: z.string({ error: E.texto }).max(LIMITES_DO_MODELO.corpo, E.texto),
};

export const EsquemaSalvarModelo = z.object({ id: Id, atualizadoEm: Versao, ...CamposDoTexto, ativo: Booleano });
export type EntradaSalvarModelo = z.infer<typeof EsquemaSalvarModelo>;

export const EsquemaRestaurarModelo = z.object({ id: Id, atualizadoEm: Versao });

/** Spec 0016: o código opcional escolhe os valores de exemplo da família (conta, aviso ou evento). */
export const EsquemaPreviaModelo = z.object({
  codigo: z.preprocess(vazioNulo, z.string({ error: E.id }).regex(/^[a-z][a-z0-9_]{0,59}$/, E.id).nullable().optional()),
  ...CamposDoTexto,
});

/** Criar (sem `id`) ou editar uma regra. */
export const EsquemaSalvarRegra = z.object({
  id: z.preprocess(vazioNulo, Id.nullable()),
  atualizadoEm: z.preprocess(vazioNulo, Versao.nullable()),
  nome: z.string({ error: E.nome }).trim().min(1, E.nome).max(120, E.nome),
  tipoRegistro: z.preprocess(vazioNulo, z.enum(TIPOS_DE_REGISTRO_DA_REGRA, { error: E.tipo }).nullable()),
  evento: z.enum(EVENTOS_DE_REGRA, { error: E.evento }),
  destinatarios: ListaDe(DESTINATARIOS_DA_REGRA, E.destinatarios),
  canais: ListaDe(CANAIS_DA_REGRA, E.canais),
  ativo: Booleano,
}).refine((r) => r.id === null || r.atualizadoEm !== null, { message: E.versao, path: ['atualizadoEm'] });
export type EntradaSalvarRegra = z.infer<typeof EsquemaSalvarRegra>;

/** Estados de `fila_envios`. */
export const ESTADOS_DE_ENVIO = [
  'pendente', 'enviando', 'enviado', 'falhou', 'dead_letter', 'suprimida', 'descartado', 'bloqueada_nota_privada',
  // Spec 0017: o limite de e-mails por hora (a TELA-244 filtra por eles).
  'retida', 'resumida',
] as const;

/** Filtros do registro de entregas (RF-X18). */
export const EsquemaLerRegistroDeEntregas = z.object({
  canal: z.preprocess(vazioNulo, z.enum(['email', 'slack', 'teams'], { error: E.filtro }).nullable()),
  estado: z.preprocess(vazioNulo, z.enum(ESTADOS_DE_ENVIO, { error: E.filtro }).nullable()),
});
