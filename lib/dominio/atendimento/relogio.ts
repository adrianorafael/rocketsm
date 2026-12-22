/**
 * Texto do relógio de SLA no console (spec 0023, RF-Q15, RF-Q28): "Vence em",
 * "Atrasado há", "Em pausa", "Cumprido no prazo", "Violado" e "Sem prazo",
 * com o ícone e o tom, nunca só pela cor. Os minutos são úteis, pelo
 * calendário da definição e pela porta TypeScript (`lib/dominio/sla/`), a
 * mesma provada pelas fixtures de `tests/fixtures/sla-casos.json`. Domínio
 * puro, sem Zod (a tela importa).
 */
import { minutosUteisEntre, type Calendario } from '@/lib/dominio/sla/calendario';

/** O relógio como as leituras do console o devolvem (só o que o texto usa). */
export type RelogioDaTela = {
  estado: string;
  prazo_em: string | null;
  pausado_desde: string | null;
  /** Ausente ou nulo: o relógio ainda corre (o violado continua correndo até o fim do registro). */
  concluido_em?: string | null;
  consumido_minutos: number;
  meta_minutos: number;
  calendario_id: number | null;
};

export type SituacaoDoRelogio = 'em_dia' | 'em_risco' | 'atrasado' | 'pausado' | 'cumprido' | 'violado' | 'sem_prazo';
export type TomDoRelogio = 'informacao' | 'alerta' | 'critico' | 'sucesso' | 'neutro';
export type IconeDoRelogio = 'clock' | 'triangle-alert' | 'circle-alert' | 'circle-pause' | 'circle-check' | 'circle-x' | 'circle';

export type TextoDoRelogio = { situacao: SituacaoDoRelogio; texto: string; tom: TomDoRelogio; icone: IconeDoRelogio };

/** RN-742: "em risco" a partir de 75% da meta consumida. */
export const PERCENTUAL_DE_RISCO = 75;

/** Calendário 24x7 de reserva quando o da definição não veio (minutos corridos). */
const CORRIDO: Calendario = { fuso: 'America/Sao_Paulo', vinteQuatroSete: true, horarios: [], feriados: [] };

const MINUTOS_POR_DIA_UTIL_24X7 = 24 * 60;

/** "42 min", "3 h", "3 h 5 min". */
export function duracaoCurta(minutos: number): string {
  const m = Math.max(0, Math.floor(minutos));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/**
 * Minutos úteis em `duracaoUtil` convertidos em texto: até 24 horas úteis em
 * horas e minutos; acima, em dias úteis (o dia útil vale o expediente médio
 * do calendário; 24x7, 24 horas).
 */
export function duracaoUtil(minutos: number, cal: Calendario): string {
  const porDia = minutosPorDiaUtil(cal);
  if (minutos <= 24 * 60) return duracaoCurta(minutos);
  const dias = Math.floor(minutos / porDia);
  return dias === 1 ? '1 dia útil' : `${dias} dias úteis`;
}

function minutosPorDiaUtil(cal: Calendario): number {
  if (cal.vinteQuatroSete || cal.horarios.length === 0) return MINUTOS_POR_DIA_UTIL_24X7;
  const porDia = new Map<number, number>();
  for (const h of cal.horarios) {
    const [hi, mi] = h.inicio.split(':').map(Number);
    const [hf, mf] = h.fim.split(':').map(Number);
    porDia.set(h.diaSemana, (porDia.get(h.diaSemana) ?? 0) + (hf! * 60 + mf!) - (hi! * 60 + mi!));
  }
  const total = [...porDia.values()].reduce((a, b) => a + b, 0);
  return Math.max(1, Math.round(total / porDia.size));
}

function hora(iso: string, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

/**
 * O texto do relógio agora. `cal` é o calendário da definição (nulo quando
 * não veio: conta minutos corridos). `motivoDaPausa` entra em "Em pausa:".
 *
 * @example textoDoRelogio({ estado: 'em_curso', prazo_em: '...+42min', ... }, cal24x7, agora) // "Vence em 42 min"
 */
export function textoDoRelogio(
  r: RelogioDaTela | null,
  cal: Calendario | null,
  agora: Date,
  motivoDaPausa?: string | null,
): TextoDoRelogio {
  if (r === null) return { situacao: 'sem_prazo', texto: 'Sem prazo', tom: 'neutro', icone: 'circle' };
  const c = cal ?? CORRIDO;
  switch (r.estado) {
    case 'cumprido':
      return { situacao: 'cumprido', texto: 'Cumprido no prazo', tom: 'sucesso', icone: 'circle-check' };
    case 'violado': {
      // Violado e ainda correndo (registro aberto): o atraso, como no em curso (RF-Q15).
      if (!r.concluido_em && r.prazo_em !== null) return atrasado(c, new Date(r.prazo_em), agora);
      return { situacao: 'violado', texto: 'Violado', tom: 'critico', icone: 'circle-x' };
    }
    case 'pausado': {
      const texto = motivoDaPausa
        ? `Em pausa: ${motivoDaPausa}`
        : r.pausado_desde ? `Em pausa desde ${hora(r.pausado_desde, c.fuso)}` : 'Em pausa';
      return { situacao: 'pausado', texto, tom: 'neutro', icone: 'circle-pause' };
    }
    case 'em_curso': {
      if (r.prazo_em === null) return { situacao: 'sem_prazo', texto: 'Sem prazo', tom: 'neutro', icone: 'circle' };
      const prazo = new Date(r.prazo_em);
      if (prazo.getTime() <= agora.getTime()) return atrasado(c, prazo, agora);
      const falta = minutosUteisEntre(c, agora, prazo);
      const texto = `Vence em ${duracaoUtil(falta, c)}`;
      return emRisco(r.meta_minutos, falta)
        ? { situacao: 'em_risco', texto, tom: 'alerta', icone: 'triangle-alert' }
        : { situacao: 'em_dia', texto, tom: 'informacao', icone: 'clock' };
    }
    default:
      return { situacao: 'sem_prazo', texto: 'Sem prazo', tom: 'neutro', icone: 'circle' };
  }
}

function atrasado(c: Calendario, prazo: Date, agora: Date): TextoDoRelogio {
  const atraso = minutosUteisEntre(c, prazo, agora);
  return { situacao: 'atrasado', texto: `Atrasado há ${duracaoUtil(atraso, c)}`, tom: 'critico', icone: 'circle-alert' };
}

/** RN-742: consumido (meta menos o que falta) chegou a 75% da meta. Meta zero não está em risco. */
export function emRisco(metaMinutos: number, faltaMinutos: number): boolean {
  if (metaMinutos <= 0) return false;
  return (metaMinutos - faltaMinutos) * 100 >= metaMinutos * PERCENTUAL_DE_RISCO;
}
