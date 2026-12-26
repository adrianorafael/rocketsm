/**
 * TELA-218 a TELA-220 (spec 0033, RF-PS03 a RF-PS11): rótulos, o texto da
 * meta, a leitura do CSV de feriados e o exemplo de vencimento. Domínio
 * puro e sem Zod: os componentes cliente importam daqui (o Zod testa
 * `Function("")` ao carregar, e a CSP recusa).
 */
import { CalendarioSemExpediente, somarMinutosUteis, type Calendario } from '@/lib/dominio/sla/calendario';

export const TIPOS_DE_SLA = [
  'incidente', 'item_requisicao', 'tarefa_catalogo', 'tarefa_incidente', 'problema', 'tarefa_problema', 'tarefa_mudanca',
] as const;
export type TipoDeSla = (typeof TIPOS_DE_SLA)[number];

export const ROTULOS_DOS_TIPOS: Record<TipoDeSla, string> = {
  incidente: 'Incidente',
  item_requisicao: 'Item de requisição',
  tarefa_catalogo: 'Tarefa do catálogo',
  tarefa_incidente: 'Tarefa de incidente',
  problema: 'Problema',
  tarefa_problema: 'Tarefa de problema',
  tarefa_mudanca: 'Tarefa de mudança',
};

export const METRICAS_DE_SLA = ['resposta', 'resolucao'] as const;
export type MetricaDeSla = (typeof METRICAS_DE_SLA)[number];
export const ROTULOS_DAS_METRICAS: Record<MetricaDeSla, string> = { resposta: 'Resposta', resolucao: 'Resolução' };

export const PRIORIDADES_DE_SLA = ['P1', 'P2', 'P3', 'P4'] as const;

export const UNIDADES_DA_META = ['minutos', 'horas', 'dias'] as const;
export type UnidadeDaMeta = (typeof UNIDADES_DA_META)[number];
const MINUTOS_DA_UNIDADE: Record<UnidadeDaMeta, number> = { minutos: 1, horas: 60, dias: 1440 };

/** Teto da meta no banco (`salvar_definicao_sla`): um ano em minutos. */
export const META_MAXIMA_MINUTOS = 525_600;
/** Tetos do banco: duas faixas por dia (14 no total) e 500 feriados; o CSV aceita até 200 linhas (RF-PS09). */
export const MAXIMO_DE_FAIXAS = 14;
export const MAXIMO_DE_FERIADOS = 500;
export const MAXIMO_DE_LINHAS_DO_CSV = 200;

export const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;

/** Nível do relógio pelo tipo, como no banco (C7). */
export function nivelDoTipo(tipo: TipoDeSla): 'pedido' | 'tarefa' {
  return tipo === 'incidente' || tipo === 'item_requisicao' || tipo === 'problema' ? 'pedido' : 'tarefa';
}

/** Minutos de uma meta digitada; `null` fora do inteiro positivo ou acima do teto. */
export function minutosDaMeta(numero: number, unidade: UnidadeDaMeta): number | null {
  if (!Number.isInteger(numero) || numero < 1) return null;
  const m = numero * MINUTOS_DA_UNIDADE[unidade];
  return m <= META_MAXIMA_MINUTOS ? m : null;
}

/** A meta como o formulário a mostra: a maior unidade que divide os minutos. */
export function metaNoFormulario(minutos: number): { numero: number; unidade: UnidadeDaMeta } {
  if (minutos % 1440 === 0) return { numero: minutos / 1440, unidade: 'dias' };
  if (minutos % 60 === 0) return { numero: minutos / 60, unidade: 'horas' };
  return { numero: minutos, unidade: 'minutos' };
}

/** CT-PS01: "8 h úteis", "4 h corridas", "15 min corridos", "1 h 30 min úteis". */
export function textoDaMeta(minutos: number, corrido: boolean): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  const partes = [h > 0 ? `${h} h` : '', m > 0 ? `${m} min` : ''].filter(Boolean).join(' ');
  const sufixo = corrido ? (h > 0 ? 'corridas' : 'corridos') : 'úteis';
  return `${partes} ${sufixo}`;
}

export type FeriadoLido = { data: string; nome: string };
export type LeituraDoCsv = { ok: true; feriados: FeriadoLido[] } | { ok: false; linha: number; motivo: string };

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Data `AAAA-MM-DD` que existe no calendário (30 de fevereiro não). */
export function dataValida(texto: string): boolean {
  const m = DATA.exec(texto);
  if (!m) return false;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(a, mes - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === mes - 1 && dt.getUTCDate() === d;
}

/** Caractere de controle ou de direção (o texto é gravado e desenhado). */
function temControle(texto: string): boolean {
  return /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(texto);
}

/**
 * CT-PS02: lê o CSV `AAAA-MM-DD;nome`, uma linha por feriado, no navegador.
 * Linhas vazias são puladas; cabeçalho só se a primeira linha não for data.
 * Data repetida, inválida ou nome fora de 1 a 80 recusa o arquivo inteiro,
 * com a linha. O servidor confere de novo.
 */
export function lerCsvDeFeriados(texto: string): LeituraDoCsv {
  const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/);
  const feriados: FeriadoLido[] = [];
  const vistas = new Set<string>();
  for (const [i, bruta] of linhas.entries()) {
    const linha = bruta.trim();
    if (linha === '') continue;
    const [data = '', ...resto] = linha.split(';');
    const nome = resto.join(';').trim();
    if (i === 0 && !DATA.test(data.trim()) && feriados.length === 0) continue;
    if (!dataValida(data.trim())) return { ok: false, linha: i + 1, motivo: 'data inválida' };
    if (nome.length < 1 || nome.length > 80 || temControle(nome)) return { ok: false, linha: i + 1, motivo: 'nome inválido' };
    if (vistas.has(data.trim())) return { ok: false, linha: i + 1, motivo: 'data repetida' };
    vistas.add(data.trim());
    feriados.push({ data: data.trim(), nome });
    if (feriados.length > MAXIMO_DE_LINHAS_DO_CSV) return { ok: false, linha: i + 1, motivo: `mais de ${MAXIMO_DE_LINHAS_DO_CSV} linhas` };
  }
  return { ok: true, feriados };
}

/** Junta os feriados lidos aos atuais: a data importada substitui o nome. Ordem por data. */
export function juntarFeriados(atuais: readonly FeriadoLido[], novos: readonly FeriadoLido[]): FeriadoLido[] {
  const porData = new Map(atuais.map((f) => [f.data, f]));
  for (const f of novos) porData.set(f.data, f);
  return [...porData.values()].sort((a, b) => a.data.localeCompare(b.data));
}

/** CT-PS04 (RF-PS07): o vencimento de exemplo pela porta TypeScript; `null` se o calendário não tem expediente. */
export function vencimentoDeExemplo(cal: Calendario, inicio: Date, minutos: number): Date | null {
  try {
    return somarMinutosUteis(cal, inicio, minutos);
  } catch (erro) {
    if (erro instanceof CalendarioSemExpediente) return null;
    throw erro;
  }
}

/** C10: fuso que o `Intl` conhece (o banco confere contra `pg_timezone_names`). */
export function fusoConhecido(fuso: string): boolean {
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(fuso) && fuso !== 'UTC') return false;
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: fuso });
    return true;
  } catch {
    return false;
  }
}

/** Faixas de um dia: no máximo duas, sem fim antes do início nem sobreposição (RF-PS10). */
export function faixasValidas(faixas: readonly { diaSemana: number; inicio: string; fim: string }[]): boolean {
  const porDia = new Map<number, { inicio: string; fim: string }[]>();
  for (const f of faixas) {
    if (f.fim <= f.inicio) return false;
    const lista = porDia.get(f.diaSemana) ?? [];
    lista.push(f);
    porDia.set(f.diaSemana, lista);
  }
  for (const lista of porDia.values()) {
    if (lista.length > 2) return false;
    const [a, b] = lista;
    if (a && b && a.inicio < b.fim && b.inicio < a.fim) return false;
  }
  return true;
}

export const MENSAGENS_DO_SLA = {
  padraoCarregado: (definicoes: number, feriados: number) =>
    `Padrão FeedSM carregado: ${definicoes} definições e ${feriados} feriados. Registros abertos antes não ganham relógio.`,
  definicaoSalva: 'Definição salva.',
  novaVersao: (relogios: number) =>
    `Definição salva numa versão nova. ${relogios === 1 ? '1 relógio em curso continua' : `${relogios} relógios em curso continuam`} na versão anterior.`,
  relogiosNaVersao: (n: number) => (n === 1 ? 'Há 1 relógio em curso nesta versão.' : `Há ${n} relógios em curso nesta versão.`),
  calendarioSalvo: 'Calendário salvo.',
  relogiosMarcados: (n: number) => `Calendário salvo. ${n === 1 ? '1 relógio será recalculado' : `${n} relógios serão recalculados`} pelo tique.`,
  confirmarRecalculo: (n: number) =>
    `${n === 1 ? 'Há 1 relógio em curso' : `Há ${n} relógios em curso`} neste calendário. Mudar faixas, feriados, fuso ou 24x7 faz o tique recalcular os vencimentos com a mesma meta: um vencimento pode antecipar e virar violação; o que já violou continua violado.`,
  semPadrao: 'Nenhuma definição de SLA. Sem definição, os registros novos não ganham relógio.',
  avisoDoPadrao: 'Carrega o "Expediente padrão" (segunda a sexta, 8h às 18h), o "24x7", os feriados nacionais e as 28 definições recomendadas. Registros já abertos não ganham relógio.',
  versionamento: 'Esta definição já tem relógios. Mudar meta, calendário, prioridade, pausas, avisos ou reatribuição cria uma versão nova; os relógios existentes ficam na atual.',
  csvInvalido: (linha: number, motivo: string) => `O arquivo não foi importado: linha ${linha}, ${motivo}.`,
  csvLido: (n: number) => `${n === 1 ? '1 feriado lido' : `${n} feriados lidos`}. Salve o calendário para gravar.`,
} as const;
