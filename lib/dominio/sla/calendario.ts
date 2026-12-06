/**
 * Horas úteis do relógio de SLA: porta TypeScript de
 * `privado.somar_minutos_uteis` e `privado.minutos_uteis_entre`
 * (migração 20261205120200, filas-jobs-e-sla.md SD-111 e SD-113).
 *
 * O banco é a fonte canônica: o prazo que dispara o escalonamento sai do SQL.
 * Esta porta serve aos testes unitários e à prévia do prazo na tela, e é
 * provada contra o SQL pelas mesmas fixtures (`tests/fixtures/sla-casos.json`,
 * lidas por tests/unit/sla-paridade.test.ts e por qa/banco/sla.sql). Mudar uma
 * exige mudar a outra.
 *
 * Fuso por `Intl.DateTimeFormat` (IANA, sem biblioteca). O Brasil não tem
 * horário de verão desde 2019; num fuso que tenha, um horário de parede
 * inexistente na troca é resolvido pelo deslocamento de depois da troca, como
 * o Postgres (a documentar no teste quando um calendário assim existir).
 *
 * Spec: specs/0005-sla-filas-e-jobs.md (RF-S16).
 */

const MINUTO = 60_000;
const DIA = 86_400_000;
/** Limite do laço do SQL: cerca de 10 anos sem expediente é calendário mal configurado. */
const MAXIMO_DE_DIAS = 3700;

/** Um intervalo de expediente: dia da semana (0 domingo a 6 sábado) e horas de parede `HH:MM`. */
export type Horario = { diaSemana: number; inicio: string; fim: string };

/** O calendário como o banco guarda: `calendarios`, `horarios_expediente` e `feriados`. */
export type Calendario = {
  fuso: string;
  vinteQuatroSete: boolean;
  horarios: readonly Horario[];
  /** Datas `AAAA-MM-DD` de dia inteiro sem expediente (RN-319). */
  feriados: readonly string[];
};

/** Erro de calendário sem nenhum intervalo de expediente (SQLSTATE P0001 no banco). */
export class CalendarioSemExpediente extends Error {
  constructor() {
    super('calendario sem expediente');
    this.name = 'CalendarioSemExpediente';
  }
}

const formatadores = new Map<string, Intl.DateTimeFormat>();

function formatador(fuso: string): Intl.DateTimeFormat {
  let f = formatadores.get(fuso);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: fuso, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatadores.set(fuso, f);
  }
  return f;
}

/**
 * Relógio de parede do instante no fuso, como milissegundos "como se fosse
 * UTC" (o equivalente do `timestamp` sem fuso do Postgres).
 */
export function paraParede(instante: number, fuso: string): number {
  const p = Object.fromEntries(formatador(fuso).formatToParts(new Date(instante)).map((x) => [x.type, x.value]));
  const ms = instante - Math.floor(instante / 1000) * 1000;
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) + ms;
}

/** Instante de um relógio de parede no fuso (inverso de `paraParede`). */
export function deParede(parede: number, fuso: string): number {
  const primeiro = parede - (paraParede(parede, fuso) - parede);
  const segundo = parede - (paraParede(primeiro, fuso) - primeiro);
  return segundo;
}

/** `HH:MM` ou `HH:MM:SS` em milissegundos desde a meia-noite. */
function horaEmMs(hora: string): number {
  // `:00` no fim completa os segundos de `HH:MM`; o excedente é ignorado.
  const [h, m, s] = `${hora}:00`.split(':').map(Number) as [number, number, number];
  return ((h * 60 + m) * 60 + s) * 1000;
}

function dataIso(diaMs: number): string {
  return new Date(diaMs).toISOString().slice(0, 10);
}

/** Intervalos do dia em ordem de início, vazios em feriado. */
function intervalosDoDia(cal: Calendario, diaMs: number): Array<[number, number]> {
  if (cal.feriados.includes(dataIso(diaMs))) return [];
  const dow = new Date(diaMs).getUTCDay();
  return cal.horarios
    .filter((h) => h.diaSemana === dow)
    .map((h): [number, number] => [diaMs + horaEmMs(h.inicio), diaMs + horaEmMs(h.fim)])
    .sort((a, b) => a[0] - b[0]);
}

/**
 * A partir de `inicio`, avança `minutos` contados só dentro do expediente,
 * no fuso do calendário, pulando feriados. 24x7 soma minutos corridos
 * (RN-304). Início fora do expediente começa no próximo minuto útil (RN-311).
 * Minutos negativos valem zero.
 *
 * @throws CalendarioSemExpediente quando o calendário não tem intervalo.
 */
export function somarMinutosUteis(cal: Calendario, inicio: Date, minutos: number): Date {
  let restante = Math.max(minutos, 0);
  if (cal.vinteQuatroSete) return new Date(inicio.getTime() + restante * MINUTO);
  if (cal.horarios.length === 0) throw new CalendarioSemExpediente();
  const local = paraParede(inicio.getTime(), cal.fuso);
  let dia = Math.floor(local / DIA) * DIA;
  for (let n = 1; n <= MAXIMO_DE_DIAS; n++) {
    for (const [ini0, fim] of intervalosDoDia(cal, dia)) {
      const ini = Math.max(ini0, local);
      if (fim > ini) {
        const disponivel = Math.floor((fim - ini) / MINUTO);
        if (restante <= disponivel) return new Date(deParede(ini + restante * MINUTO, cal.fuso));
        restante -= disponivel;
      }
    }
    dia += DIA;
  }
  throw new CalendarioSemExpediente();
}

/** Minutos úteis em `[de, ate)`; 0 quando `ate <= de`. */
export function minutosUteisEntre(cal: Calendario, de: Date, ate: Date): number {
  if (ate.getTime() <= de.getTime()) return 0;
  if (cal.vinteQuatroSete) return Math.floor((ate.getTime() - de.getTime()) / MINUTO);
  const ld = paraParede(de.getTime(), cal.fuso);
  const la = paraParede(ate.getTime(), cal.fuso);
  let total = 0;
  for (let dia = Math.floor(ld / DIA) * DIA; dia <= la; dia += DIA) {
    for (const [ini0, fim0] of intervalosDoDia(cal, dia)) {
      const ini = Math.max(ini0, ld);
      const fim = Math.min(fim0, la);
      if (fim > ini) total += Math.floor((fim - ini) / MINUTO);
    }
  }
  return total;
}

/** Fuso da instalação quando o registro não tem calendário (RN-014). */
export const FUSO_DA_INSTALACAO = 'America/Sao_Paulo';

/**
 * Dias úteis depois do dia de `de` até o dia de `ate`, inclusive, no fuso
 * do calendário (PEND-027, spec 0007 RF-C19): dia útil tem expediente e não
 * é feriado; 24x7 conta todos. Sem calendário (`null`): segunda a sexta, sem
 * feriados, no fuso da instalação. Igual a `privado.dias_uteis_entre`
 * (fixtures `dias_uteis` de tests/fixtures/sla-casos.json).
 *
 * @example diasUteisEntre(padrao, sexta 15h antes do feriado de segunda, sexta seguinte) === 4
 */
export function diasUteisEntre(cal: Calendario | null, de: Date, ate: Date, fuso: string = FUSO_DA_INSTALACAO): number {
  const f = cal?.fuso ?? fuso;
  const primeiro = Math.floor(paraParede(de.getTime(), f) / DIA) * DIA;
  const ultimo = Math.floor(paraParede(ate.getTime(), f) / DIA) * DIA;
  let uteis = 0;
  for (let dia = primeiro + DIA; dia <= ultimo; dia += DIA) {
    const dow = new Date(dia).getUTCDay();
    const util = cal === null
      ? dow !== 0 && dow !== 6
      : cal.vinteQuatroSete || (cal.horarios.some((h) => h.diaSemana === dow) && !cal.feriados.includes(dataIso(dia)));
    if (util) uteis += 1;
  }
  return uteis;
}
