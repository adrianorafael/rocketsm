// Paridade da porta TypeScript do relógio com o SQL (SD-111, spec 0005
// RF-S16, CT-S01 a CT-S10): as mesmas fixtures que qa/banco/sla.sql roda
// contra privado.somar_minutos_uteis, minutos_uteis_entre e
// aplicar_evento_relogio.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { diasUteisEntre, minutosUteisEntre, somarMinutosUteis, type Calendario } from '@/lib/dominio/sla/calendario';
import { aplicarEvento, novoRelogio, type DefinicaoDoRelogio, type EventoRelogio } from '@/lib/dominio/sla/relogio';

type CalendarioBruto = { fuso: string; vinte_quatro_sete: boolean; feriados: string[]; horarios: [number, string, string][] };
type Fixtures = {
  calendarios: Record<string, CalendarioBruto>;
  somar: { nome: string; calendario: string; inicio: string; minutos: number; esperado: string }[];
  entre: { nome: string; calendario: string; de: string; ate: string; esperado: number }[];
  /** Spec 0007, RF-C19 (CT-C26): dias úteis pelo calendário; `null` é segunda a sexta. */
  dias_uteis: { nome: string; calendario: string | null; de: string; ate: string; esperado: number }[];
  relogios: {
    nome: string; calendario: string; meta: number; marcos: number[];
    eventos: [string, string, number?][];
    esperado: { estado: string; consumido: number; meta: number; prazo: string; minutos_pausados: number;
      proximo_marco_percentual: number | null; proximo_marco_em: string | null; violado_por_reclassificacao?: boolean };
  }[];
};

const fixtures = JSON.parse(readFileSync('tests/fixtures/sla-casos.json', 'utf8')) as Fixtures;

function calendario(chave: string): Calendario {
  const c = fixtures.calendarios[chave];
  if (!c) throw new Error(`calendário ${chave} ausente das fixtures`);
  return {
    fuso: c.fuso, vinteQuatroSete: c.vinte_quatro_sete, feriados: c.feriados,
    horarios: c.horarios.map(([diaSemana, inicio, fim]) => ({ diaSemana, inicio, fim })),
  };
}

describe('somarMinutosUteis contra as fixtures do SQL', () => {
  test.each(fixtures.somar)('$nome', (c) => {
    expect(somarMinutosUteis(calendario(c.calendario), new Date(c.inicio), c.minutos).toISOString())
      .toBe(new Date(c.esperado).toISOString());
  });
});

describe('minutosUteisEntre contra as fixtures do SQL', () => {
  test.each(fixtures.entre)('$nome', (c) => {
    expect(minutosUteisEntre(calendario(c.calendario), new Date(c.de), new Date(c.ate))).toBe(c.esperado);
  });
});

describe('diasUteisEntre contra as fixtures do SQL (spec 0007, CT-C26)', () => {
  test.each(fixtures.dias_uteis)('$nome', (c) => {
    const cal = c.calendario === null ? null : calendario(c.calendario);
    expect(diasUteisEntre(cal, new Date(c.de), new Date(c.ate))).toBe(c.esperado);
  });
});

describe('aplicarEvento contra as fixtures do SQL', () => {
  test.each(fixtures.relogios)('$nome', (c) => {
    const cal = calendario(c.calendario);
    let def: DefinicaoDoRelogio = { meta: c.meta, calendario: cal, percentuais: c.marcos.filter((m) => m < 100) };
    let r = novoRelogio(c.meta, new Date(c.eventos[0]?.[1] ?? ''));
    for (const [tipo, momento, metaNova] of c.eventos) {
      const evento: EventoRelogio = tipo === 'reclassificar'
        ? { tipo, momento: new Date(momento), nova: { ...def, meta: metaNova as number } }
        : { tipo: tipo as Exclude<EventoRelogio['tipo'], 'reclassificar'>, momento: new Date(momento) };
      const res = aplicarEvento(r, def, evento);
      r = res.relogio;
      def = res.definicao;
    }
    const e = c.esperado;
    expect({
      estado: r.estado, consumido: r.consumido, meta: r.meta, prazo: r.prazoEm.toISOString(),
      minutos_pausados: r.minutosPausados, proximo_marco_percentual: r.proximoMarcoPercentual,
      proximo_marco_em: r.proximoMarcoEm?.toISOString() ?? null, violado_por_reclassificacao: r.violadoPorReclassificacao,
    }).toEqual({
      estado: e.estado, consumido: e.consumido, meta: e.meta, prazo: new Date(e.prazo).toISOString(),
      minutos_pausados: e.minutos_pausados, proximo_marco_percentual: e.proximo_marco_percentual,
      proximo_marco_em: e.proximo_marco_em === null ? null : new Date(e.proximo_marco_em).toISOString(),
      violado_por_reclassificacao: e.violado_por_reclassificacao ?? false,
    });
  });
});
