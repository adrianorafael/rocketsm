/**
 * Entradas das Server Actions da configuração (spec 0013, RF-W17; R6,
 * CTRL-010): allowlist com Zod e mensagens em pt-BR. O Zod confere forma e
 * teto; as regras (valor do parâmetro, matriz, hierarquia, URL do Teams)
 * ficam nos outros módulos daqui, e o banco confere de novo. Domínio puro
 * (SD-005).
 */
import { PAPEIS_DE_MFA } from './autenticacao';
import { z } from 'zod';
import {
  dataValida, faixasValidas, fusoConhecido, MAXIMO_DE_FAIXAS, MAXIMO_DE_FERIADOS, METRICAS_DE_SLA, minutosDaMeta, PRIORIDADES_DE_SLA,
  TIPOS_DE_SLA, UNIDADES_DA_META,
} from './sla';
import { EVENTOS_DO_CANAL } from '@/lib/dominio/notificacoes/canal-teams';
import { MENSAGENS_DA_CONFIGURACAO as M } from './mensagens';
import {
  CHAVE_TIPOS_DE_ANEXO, CHAVES_DE_PARAMETRO, CRITICIDADES, FORMATO_DE_CODIGO, ITENS_MANUAIS, LIMITES_DA_CONFIGURACAO as L,
  TIPOS_DE_CANCELAMENTO, TIPOS_DE_CATEGORIA, TIPOS_DE_CODIGO, USOS_DE_MOTIVO,
} from './tipos';

export const MENSAGENS_DE_ENTRADA_DA_CONFIGURACAO = {
  id: 'Cadastro inválido.',
  pessoa: 'Pessoa inválida.',
  versao: 'Atualize a página e tente de novo.',
  chave: 'Parâmetro desconhecido.',
  valor: 'Informe o valor.',
  tipo: 'Escolha um tipo da lista.',
  estado: 'Estado inválido.',
  codigo: 'Código inválido.',
  uso: 'Escolha solicitante, agente ou ambos.',
  criticidade: 'Escolha alta, média ou baixa.',
  item: 'Item do checklist desconhecido.',
  matriz: M.matrizIncompleta,
  hash: 'Atualize a página e tente de novo.',
} as const;
const E = MENSAGENS_DE_ENTRADA_DA_CONFIGURACAO;

const Id = z.coerce.number({ error: E.id }).int(E.id).positive(E.id).max(Number.MAX_SAFE_INTEGER, E.id);
const Pessoa = z.guid({ error: E.pessoa });
/** O `atualizado_em` lido pela tela (trava otimista, RN-533 a). */
const Versao = z.string({ error: E.versao }).trim().min(1, E.versao).max(40, E.versao);
const vazioNulo = (v: unknown) => (v === '' || v === undefined ? null : v);
const opcional = <T extends z.ZodType>(esquema: T) => z.preprocess(vazioNulo, esquema.nullable());
/** Caixa de seleção: só `true` e `on` ligam. */
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());
const Texto = (maximo: number, mensagem: string) => z.string({ error: mensagem }).trim().max(maximo, mensagem);
const Rotulo = (maximo: number) => Texto(maximo, M.rotulo(maximo)).min(1, M.rotulo(maximo));
const TextoOpcional = (maximo: number, mensagem: string) => z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : vazioNulo(v)), Texto(maximo, mensagem).nullable());
const Ordem = z.preprocess((v) => (v === '' || v === undefined ? 0 : v),
  z.coerce.number({ error: M.ordem }).int(M.ordem).min(0, M.ordem).max(L.ordemMaxima, M.ordem));

/**
 * O valor do parâmetro como a tela manda: número para as chaves inteiras;
 * a lista de tipos separada por vírgula, espaço ou quebra de linha. O
 * texto que não vira número segue como texto e o domínio recusa.
 */
export function interpretarValor(chave: string, bruto: unknown): unknown {
  if (typeof bruto !== 'string') return bruto;
  if (chave === CHAVE_TIPOS_DE_ANEXO) return bruto.split(/[\s,]+/).filter((s) => s !== '');
  const texto = bruto.trim();
  return /^-?\d+(\.\d+)?$/.test(texto) ? Number(texto) : texto;
}

export const EsquemaNada = z.object({});

/** Spec 0034: o formato em si é conferido por `conferirIdentificacao`. */
export const EsquemaIdentificacao = z.object({
  nomeEmpresa: z.string().max(5000, E.valor), dpoNome: z.string().max(5000, E.valor), dpoEmail: z.string().max(5000, E.valor),
  atualizadoEm: z.string({ error: E.versao }).min(1, E.versao).max(40, E.versao),
});
export type EntradaIdentificacao = z.infer<typeof EsquemaIdentificacao>;

export const EsquemaSalvarParametro = z.object({
  chave: z.enum(CHAVES_DE_PARAMETRO, { error: E.chave }),
  valor: z.union([z.string().max(L.tiposDeAnexo * 110), z.number(), z.array(z.string().max(110)).max(L.tiposDeAnexo * 2)], { error: E.valor }),
  atualizadoEm: Versao,
});
export type EntradaSalvarParametro = z.infer<typeof EsquemaSalvarParametro>;

/** Spec 0033, emenda 2: a lista fechada de papéis, sem repetição. */
export const EsquemaDefinirMfa = z.object({
  papeis: z.array(z.enum(PAPEIS_DE_MFA, { error: E.valor }), { error: E.valor }).max(PAPEIS_DE_MFA.length, E.valor)
    .refine((p) => new Set(p).size === p.length, E.valor),
  atualizadoEm: Versao,
});
export type EntradaDefinirMfa = z.infer<typeof EsquemaDefinirMfa>;

export const EsquemaSalvarFuso = z.object({ fuso: Texto(64, M.fuso).min(1, M.fuso), atualizadoEm: Versao });

/** A matriz chega como JSON (texto do formulário) ou lista; cada célula é conferida por `matrizDePrioridadeValida`. */
export const EsquemaDefinirMatriz = z.object({
  celulas: z.preprocess((v) => {
    if (typeof v !== 'string') return v;
    try {
      return JSON.parse(v) as unknown;
    } catch {
      return null;
    }
  }, z.array(z.unknown(), { error: E.matriz }).max(9, E.matriz)),
  hash: z.string({ error: E.hash }).regex(/^[0-9a-f]{32}$/, E.hash),
});

export const EsquemaSalvarRotuloEstado = z.object({
  tipo: z.string({ error: E.tipo }).trim().min(1, E.tipo).max(40, E.tipo),
  estado: z.string({ error: E.estado }).trim().min(1, E.estado).max(40, E.estado),
  rotulo: Rotulo(L.rotuloDeEstado),
  atualizadoEm: Versao,
});
export type EntradaSalvarRotuloEstado = z.infer<typeof EsquemaSalvarRotuloEstado>;

export const EsquemaSalvarMotivoEspera = z.object({
  codigo: z.string({ error: E.codigo }).trim().min(1, E.codigo).max(60, E.codigo),
  rotulo: Rotulo(L.rotuloDeEstado),
  pausaSla: Booleano,
  ativo: Booleano,
  atualizadoEm: Versao,
});
export type EntradaSalvarMotivoEspera = z.infer<typeof EsquemaSalvarMotivoEspera>;

export const EsquemaSalvarCodigoResolucao = z.object({
  codigo: z.string({ error: M.codigo }).trim().regex(FORMATO_DE_CODIGO, M.codigo),
  atualizadoEm: opcional(Versao),
  tipo: z.enum(TIPOS_DE_CODIGO, { error: E.tipo }),
  rotulo: Rotulo(L.rotuloDeCodigo),
  ativo: Booleano,
  ordem: Ordem,
});
export type EntradaSalvarCodigoResolucao = z.infer<typeof EsquemaSalvarCodigoResolucao>;

export const EsquemaSalvarMotivoCancelamento = z.object({
  id: opcional(Id),
  atualizadoEm: opcional(Versao),
  tipo: z.enum(TIPOS_DE_CANCELAMENTO, { error: E.tipo }),
  rotulo: Rotulo(L.rotuloDeCodigo),
  uso: z.enum(USOS_DE_MOTIVO, { error: E.uso }),
  exigeTexto: Booleano,
  ativo: Booleano,
  ordem: Ordem,
});
export type EntradaSalvarMotivoCancelamento = z.infer<typeof EsquemaSalvarMotivoCancelamento>;

export const EsquemaSalvarCategoria = z.object({
  id: opcional(Id),
  atualizadoEm: opcional(Versao),
  tipo: z.enum(TIPOS_DE_CATEGORIA, { error: E.tipo }),
  nome: Rotulo(L.nomeDeCategoria),
  paiId: opcional(Id),
  sensivel: Booleano,
  grupoRestritoId: opcional(Id),
  ativo: Booleano,
});
export type EntradaSalvarCategoria = z.infer<typeof EsquemaSalvarCategoria>;

/** Lista "a, b" ou uma por linha (ou array), aparada e sem vazios; a repetição é do domínio. */
const Sistemas = z.preprocess(
  (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\n,]/).map((s) => s.trim()).filter((s) => s !== '') : v ?? []),
  z.array(Texto(L.sistema, M.sistemas).min(1, M.sistemas), { error: M.sistemas }).max(L.sistemas, M.sistemas)
    .refine((s) => new Set(s.map((x) => x.toLowerCase())).size === s.length, M.sistemas),
);

export const EsquemaSalvarServico = z.object({
  id: opcional(Id),
  atualizadoEm: opcional(Versao),
  nome: Rotulo(L.nomeDeServico),
  descricao: TextoOpcional(L.descricaoDeServico, M.textoAte(L.descricaoDeServico)),
  criticidade: z.enum(CRITICIDADES, { error: E.criticidade }),
  grupoSuporteId: opcional(Id),
  donoId: opcional(Pessoa),
  janelaManutencao: TextoOpcional(L.janelaDeManutencao, M.textoAte(L.janelaDeManutencao)),
  sistemas: Sistemas,
  ativo: Booleano,
});
export type EntradaSalvarServico = z.infer<typeof EsquemaSalvarServico>;

export const EsquemaConfirmarItem = z.object({
  item: z.enum(ITENS_MANUAIS, { error: E.item }),
  confirmado: Booleano,
  observacao: TextoOpcional(L.observacao, M.textoAte(L.observacao)),
});
export type EntradaConfirmarItem = z.infer<typeof EsquemaConfirmarItem>;

export const EsquemaGrupo = z.object({ grupoId: Id });

/** A URL passa pelo teto aqui; a conferência é de `conferirUrlDoTeams`. Nunca vai para log nem para a trilha. */
export const EsquemaDefinirCanalTeams = z.object({
  grupoId: Id,
  atualizadoEm: Versao,
  url: z.string({ error: M.urlDoTeams }).max(L.urlDoTeams + 100, M.urlDoTeams),
});
export type EntradaDefinirCanalTeams = z.infer<typeof EsquemaDefinirCanalTeams>;

export const EsquemaRemoverCanalTeams = z.object({ grupoId: Id, atualizadoEm: Versao });

/**
 * Spec 0016 (RF-Y04, RF-Y14): os eventos do canal do grupo. Vem como lista
 * "a, b", uma por linha ou array; vazio desliga tudo. Sem repetição (o
 * banco também tira).
 */
export const EsquemaDefinirEventosCanal = z.object({
  grupoId: Id,
  atualizadoEm: Versao,
  eventos: z.preprocess(
    (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\n,]/).map((s) => s.trim()).filter((s) => s !== '') : v ?? []),
    z.array(z.enum(EVENTOS_DO_CANAL, { error: M.eventosDoCanal }), { error: M.eventosDoCanal }).max(EVENTOS_DO_CANAL.length * 2, M.eventosDoCanal)
      .transform((e) => [...new Set(e)].sort()),
  ),
});
export type EntradaDefinirEventosCanal = z.infer<typeof EsquemaDefinirEventosCanal>;

// ---------------------------------------------------------------------
// SLA e calendários (spec 0033, RF-PS06 a RF-PS10). O banco confere tudo
// de novo; aqui sai a mensagem do campo.
// ---------------------------------------------------------------------
export const MENSAGENS_DO_SLA_NA_ENTRADA = {
  nome: 'Informe um nome de 1 a 120 caracteres.',
  nomeCalendario: 'Informe um nome de 1 a 80 caracteres.',
  meta: `Informe uma meta inteira de 1 minuto a 1 ano.`,
  alertas: 'Informe percentuais de 1 a 99, sem repetir, separados por vírgula (até 10).',
  calendario: 'Escolha um calendário.',
  fuso: 'Escolha um fuso da lista.',
  faixas: 'Confira as faixas: no máximo duas por dia, fim depois do início e sem sobreposição.',
  semExpediente: 'Informe ao menos uma faixa de expediente ou marque 24x7.',
  feriados: 'Confira os feriados: data AAAA-MM-DD válida, sem repetir, e nome de 1 a 80 caracteres.',
} as const;
const S = MENSAGENS_DO_SLA_NA_ENTRADA;

const Alertas = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter((x) => x !== '') : v),
  z.array(z.coerce.number({ error: S.alertas }).int(S.alertas).min(1, S.alertas).max(99, S.alertas), { error: S.alertas })
    .max(10, S.alertas).refine((a) => new Set(a).size === a.length, S.alertas),
);

export const EsquemaSalvarDefinicaoSla = z.object({
  id: opcional(Id),
  atualizadoEm: opcional(Versao),
  nome: Texto(120, S.nome).min(1, S.nome),
  tipo: z.enum(TIPOS_DE_SLA, { error: E.tipo }),
  metrica: z.enum(METRICAS_DE_SLA, { error: E.tipo }),
  prioridade: opcional(z.enum(PRIORIDADES_DE_SLA, { error: E.tipo })),
  numero: z.coerce.number({ error: S.meta }).int(S.meta).min(1, S.meta),
  unidade: z.enum(UNIDADES_DA_META, { error: S.meta }),
  calendarioId: z.coerce.number({ error: S.calendario }).int(S.calendario).positive(S.calendario),
  pausaEmEspera: Booleano,
  alertas: Alertas,
  reatribuir: Booleano,
  ativo: Booleano,
}).transform((e, ctx) => {
  const minutos = minutosDaMeta(e.numero, e.unidade);
  if (minutos === null) {
    ctx.addIssue({ code: 'custom', message: S.meta, path: ['numero'] });
    return z.NEVER;
  }
  return { ...e, minutos };
}).refine((e) => e.id === null || e.atualizadoEm !== null, { message: E.versao, path: ['atualizadoEm'] });
export type EntradaSalvarDefinicaoSla = z.infer<typeof EsquemaSalvarDefinicaoSla>;

const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Faixas = z.preprocess(
  (v) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } },
  z.array(z.strictObject({ diaSemana: z.number().int().min(0).max(6), inicio: Hora, fim: Hora }), { error: S.faixas })
    .max(MAXIMO_DE_FAIXAS, S.faixas).refine(faixasValidas, S.faixas),
);
const Feriados = z.preprocess(
  (v) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } },
  z.array(z.strictObject({ data: z.string().refine(dataValida, S.feriados), nome: z.string().trim().min(1, S.feriados).max(80, S.feriados) }),
    { error: S.feriados }).max(MAXIMO_DE_FERIADOS, S.feriados)
    .refine((f) => new Set(f.map((x) => x.data)).size === f.length, S.feriados),
);

export const EsquemaSalvarCalendario = z.object({
  id: opcional(Id),
  atualizadoEm: opcional(Versao),
  nome: Texto(80, S.nomeCalendario).min(1, S.nomeCalendario),
  fuso: Texto(64, S.fuso).min(1, S.fuso).refine(fusoConhecido, S.fuso),
  vinteQuatroSete: Booleano,
  ativo: Booleano,
  horarios: Faixas,
  feriados: Feriados,
}).refine((e) => e.vinteQuatroSete || e.horarios.length > 0, { message: S.semExpediente, path: ['horarios'] })
  .refine((e) => e.id === null || e.atualizadoEm !== null, { message: E.versao, path: ['atualizadoEm'] });
export type EntradaSalvarCalendario = z.infer<typeof EsquemaSalvarCalendario>;
