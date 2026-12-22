/**
 * O pedido do calendário de mudanças da TELA-110 (spec 0026, RF-MU30,
 * G0026-14; CT-MU07). Domínio puro e sem Zod: a página lê a query string por
 * aqui, e o mesmo módulo serve a um Client Component sem levar o Zod (a CSP
 * acusaria o `Function("")` do Zod 4).
 *
 * Os filtros são lista fechada, a mesma de `privado.filtro_de_calendario_invalido`
 * (migração 20261228100000): o que não está na lista é ignorado aqui e,
 * se chegasse ao banco, daria 22023.
 */
import { ESTADOS, VARIANTES_DE_MUDANCA, type VarianteDeMudanca } from '@/lib/dominio/registros/tipos';
import { CALENDARIO_MAXIMO_DIAS } from './janela';
import { RISCOS, type Risco } from './risco';

/** Fuso do calendário quando a instalação não diz outro (o mesmo da administração). */
export const FUSO_DO_CALENDARIO = 'America/Sao_Paulo';
/** Itens por filtro de id, o teto do banco. */
export const FILTRO_MAXIMO = 50;

export const VISOES_DO_CALENDARIO = ['semana', 'lista'] as const;
export type VisaoDoCalendario = (typeof VISOES_DO_CALENDARIO)[number];

export type FiltrosDoCalendario = {
  servicos?: number[];
  grupos?: number[];
  tipos?: VarianteDeMudanca[];
  riscos?: Risco[];
  estados?: string[];
};

export type PedidoDoCalendario = { de: Date; ate: Date; visao: VisaoDoCalendario; filtros: FiltrosDoCalendario };

export type Consulta = Readonly<Record<string, string | readonly string[] | undefined>>;

const DIA = 86_400_000;
const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Diferença, em milissegundos, entre a hora do fuso e a UTC naquele instante. */
function deslocamento(instante: number, fuso: string): number {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(instante));
  const v = (tipo: string) => Number(partes.find((p) => p.type === tipo)?.value);
  return Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'), v('second')) - Math.floor(instante / 1000) * 1000;
}

/** A meia-noite do dia civil no fuso, como instante. */
export function meiaNoiteNoFuso(ano: number, mes: number, dia: number, fuso: string = FUSO_DO_CALENDARIO): Date {
  const suposto = Date.UTC(ano, mes - 1, dia);
  const primeiro = suposto - deslocamento(suposto, fuso);
  // Segunda passada: o deslocamento pode mudar entre o suposto e o real (horário de verão).
  return new Date(suposto - deslocamento(primeiro, fuso));
}

/** O dia civil do instante no fuso. */
function diaCivil(instante: Date, fuso: string): { ano: number; mes: number; dia: number; semana: number } {
  const local = new Date(instante.getTime() + deslocamento(instante.getTime(), fuso));
  return { ano: local.getUTCFullYear(), mes: local.getUTCMonth() + 1, dia: local.getUTCDate(), semana: local.getUTCDay() };
}

/** A segunda-feira 00:00, no fuso, da semana do instante. */
export function inicioDaSemana(agora: Date, fuso: string = FUSO_DO_CALENDARIO): Date {
  const d = diaCivil(agora, fuso);
  const voltar = (d.semana + 6) % 7;
  const segunda = new Date(Date.UTC(d.ano, d.mes - 1, d.dia) - voltar * DIA);
  return meiaNoiteNoFuso(segunda.getUTCFullYear(), segunda.getUTCMonth() + 1, segunda.getUTCDate(), fuso);
}

/** `AAAA-MM-DD` de um dia que existe no calendário; qualquer outra forma é nula. */
export function lerData(texto: string | undefined, fuso: string = FUSO_DO_CALENDARIO): Date | null {
  const m = texto === undefined ? null : DATA.exec(texto);
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const utc = new Date(Date.UTC(ano, mes - 1, dia));
  if (utc.getUTCFullYear() !== ano || utc.getUTCMonth() !== mes - 1 || utc.getUTCDate() !== dia) return null;
  return meiaNoiteNoFuso(ano, mes, dia, fuso);
}

/** O primeiro valor de um parâmetro que pode vir repetido. */
function primeiro(v: string | readonly string[] | undefined): string | undefined {
  return typeof v === 'string' ? v : v?.[0];
}

/** Os valores de um parâmetro, repetido ou separado por vírgula, sem vazios e sem repetição. */
function valores(v: string | readonly string[] | undefined): string[] {
  const lista = v === undefined ? [] : typeof v === 'string' ? [v] : [...v];
  return [...new Set(lista.flatMap((x) => x.split(',')).map((x) => x.trim()).filter((x) => x !== ''))];
}

function ids(v: string | readonly string[] | undefined): number[] | undefined {
  const lista = valores(v).filter((x) => /^[1-9][0-9]{0,14}$/.test(x)).map(Number).slice(0, FILTRO_MAXIMO);
  return lista.length > 0 ? lista : undefined;
}

function daLista<T extends string>(v: string | readonly string[] | undefined, lista: readonly T[]): T[] | undefined {
  const escolhidos = valores(v).filter((x): x is T => (lista as readonly string[]).includes(x)).slice(0, FILTRO_MAXIMO);
  return escolhidos.length > 0 ? escolhidos : undefined;
}

/**
 * O pedido a partir da query string (`?de=2026-12-07&ate=2026-12-14&visao=lista&servico=3,4&risco=alto`).
 * `de` inválido ou ausente cai na semana atual; `ate` inválido, antes de
 * `de` ou além de 92 dias cai em `de` mais 7 dias; parâmetro e valor fora da
 * lista são ignorados.
 */
export function pedidoDoCalendario(consulta: Consulta, agora: Date, fuso: string = FUSO_DO_CALENDARIO): PedidoDoCalendario {
  const de = lerData(primeiro(consulta.de), fuso) ?? inicioDaSemana(agora, fuso);
  const semana = new Date(de.getTime() + 7 * DIA);
  const pedido = lerData(primeiro(consulta.ate), fuso);
  const ate = pedido && pedido > de && pedido.getTime() - de.getTime() <= CALENDARIO_MAXIMO_DIAS * DIA ? pedido : semana;
  const visao = primeiro(consulta.visao) === 'lista' ? 'lista' : 'semana';
  const filtros: FiltrosDoCalendario = {};
  const servicos = ids(consulta.servico);
  const grupos = ids(consulta.grupo);
  const tipos = daLista(consulta.tipo, VARIANTES_DE_MUDANCA);
  const riscos = daLista(consulta.risco, RISCOS);
  const estados = daLista(consulta.estado, ESTADOS.mudanca);
  if (servicos) filtros.servicos = servicos;
  if (grupos) filtros.grupos = grupos;
  if (tipos) filtros.tipos = tipos;
  if (riscos) filtros.riscos = riscos;
  if (estados) filtros.estados = estados;
  return { de, ate, visao, filtros };
}
