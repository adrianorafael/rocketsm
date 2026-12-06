// Relógio de SLA em TypeScript (spec 0005, CT-S11 a CT-S20): calendário com
// feriado, virada de dia, pausa e retomada, reabertura, reclassificação e
// os caminhos de erro. A paridade com o SQL está em sla-paridade.test.ts.
import { describe, expect, test } from 'vitest';
import {
  CalendarioSemExpediente, deParede, minutosUteisEntre, paraParede, somarMinutosUteis, type Calendario,
} from '@/lib/dominio/sla/calendario';
import {
  aplicarEvento, marcosDoRelogio, novoRelogio, proximoMarco, type DefinicaoDoRelogio, type Relogio,
} from '@/lib/dominio/sla/relogio';

const util = (dias: number[], inicio = '08:00', fim = '18:00') => dias.map((diaSemana) => ({ diaSemana, inicio, fim }));
const sp: Calendario = { fuso: 'America/Sao_Paulo', vinteQuatroSete: false, horarios: util([1, 2, 3, 4, 5]), feriados: ['2027-01-25'] };
const plantao: Calendario = { fuso: 'UTC', vinteQuatroSete: true, horarios: [], feriados: [] };
const d = (s: string) => new Date(s);
const iso = (x: Date | null) => x?.toISOString() ?? null;

describe('calendário (CT-S11 a CT-S14)', () => {
  test('CT-S11 virada de dia: o resto passa para o próximo expediente', () => {
    // sexta 17:00 (SP) + 120 min = segunda 09:00
    expect(iso(somarMinutosUteis(sp, d('2027-01-29T20:00:00Z'), 120))).toBe('2027-02-01T12:00:00.000Z');
  });

  test('CT-S12 feriado pula o dia inteiro e começa fora do expediente no próximo minuto útil', () => {
    // domingo 10:00 (SP), segunda é feriado: terça 08:30
    expect(iso(somarMinutosUteis(sp, d('2027-01-24T13:00:00Z'), 30))).toBe('2027-01-26T11:30:00.000Z');
    expect(minutosUteisEntre(sp, d('2027-01-24T13:00:00Z'), d('2027-01-26T11:30:00Z'))).toBe(30);
  });

  test('CT-S13 minutos negativos valem zero, intervalo invertido vale zero e 24x7 é corrido', () => {
    expect(iso(somarMinutosUteis(sp, d('2027-01-26T12:00:00Z'), -5))).toBe('2027-01-26T12:00:00.000Z');
    expect(minutosUteisEntre(sp, d('2027-01-26T12:00:00Z'), d('2027-01-26T11:00:00Z'))).toBe(0);
    expect(iso(somarMinutosUteis(plantao, d('2027-01-23T23:59:00Z'), 2))).toBe('2027-01-24T00:01:00.000Z');
    expect(minutosUteisEntre(sp, d('2027-01-26T22:00:00Z'), d('2027-01-27T12:00:00Z'))).toBe(60); // começa depois do expediente
    expect(minutosUteisEntre(plantao, d('2027-01-23T23:59:00Z'), d('2027-01-24T00:01:30Z'))).toBe(2);
  });

  test('CT-S14 calendário sem expediente falha como o SQL (sem intervalo ou além de 3700 dias)', () => {
    expect(() => somarMinutosUteis({ ...sp, horarios: [] }, d('2027-01-26T12:00:00Z'), 1)).toThrow(CalendarioSemExpediente);
    // Só um intervalo, de um minuto, num dia da semana: 3700 dias não bastam para um milhão de minutos.
    const raro: Calendario = { ...sp, feriados: [], horarios: [{ diaSemana: 1, inicio: '08:00', fim: '08:01' }] };
    expect(() => somarMinutosUteis(raro, d('2027-01-26T12:00:00Z'), 1_000_000)).toThrow('calendario sem expediente');
    expect(new CalendarioSemExpediente().name).toBe('CalendarioSemExpediente');
  });

  test('horário com segundos e ida e volta do relógio de parede', () => {
    const cal: Calendario = { ...sp, horarios: [{ diaSemana: 2, inicio: '08:00:30', fim: '08:10' }] };
    expect(iso(somarMinutosUteis(cal, d('2027-01-26T10:00:00Z'), 1))).toBe('2027-01-26T11:01:30.000Z');
    const t = Date.parse('2027-01-26T15:04:05.678Z');
    expect(deParede(paraParede(t, 'America/Manaus'), 'America/Manaus')).toBe(t);
  });
});

const def: DefinicaoDoRelogio = { meta: 120, calendario: sp, percentuais: [50, 75] };
function iniciado(momento = '2027-01-26T11:00:00Z', meta = 120): Relogio {
  return aplicarEvento(novoRelogio(meta, d(momento)), { ...def, meta }, { tipo: 'iniciar', momento: d(momento) }).relogio;
}

describe('relógio (CT-S15 a CT-S20)', () => {
  test('CT-S15 marcos ordenados, sem repetição e sempre com 100', () => {
    expect(marcosDoRelogio([90, 50, 50])).toEqual([50, 90, 100]);
    expect(marcosDoRelogio([])).toEqual([100]);
  });

  test('CT-S16 iniciar fixa prazo e o primeiro marco', () => {
    const r = iniciado();
    expect(r.estado).toBe('em_curso');
    expect(iso(r.prazoEm)).toBe('2027-01-26T13:00:00.000Z');
    expect(r.proximoMarcoPercentual).toBe(50);
    expect(iso(r.proximoMarcoEm)).toBe('2027-01-26T12:00:00.000Z');
  });

  test('CT-S17 pausa e retomada atravessando a noite: consumo útil e minutos pausados corridos', () => {
    let r = iniciado();
    const p = aplicarEvento(r, def, { tipo: 'pausar', momento: d('2027-01-26T11:30:00Z') });
    expect(p.gravou).toBe(true);
    r = p.relogio;
    expect([r.estado, r.consumido, r.proximoMarcoEm]).toEqual(['pausado', 30, null]);
    expect(aplicarEvento(r, def, { tipo: 'pausar', momento: d('2027-01-26T11:40:00Z') }).gravou).toBe(false);
    r = aplicarEvento(r, def, { tipo: 'retomar', momento: d('2027-01-27T11:30:00Z') }).relogio;
    expect(r.estado).toBe('em_curso');
    expect(r.minutosPausados).toBe(1440);
    expect(iso(r.prazoEm)).toBe('2027-01-27T13:00:00.000Z');
    expect(aplicarEvento(r, def, { tipo: 'retomar', momento: d('2027-01-27T11:40:00Z') }).gravou).toBe(false);
  });

  test('CT-S18 cumprir depois da meta sem o tique marca violação no prazo; cumprir duas vezes não grava', () => {
    const r = iniciado();
    const c = aplicarEvento(r, def, { tipo: 'cumprir', momento: d('2027-01-26T14:00:00Z') });
    expect(c.relogio.estado).toBe('violado');
    expect(iso(c.relogio.violadoEm)).toBe('2027-01-26T13:00:00.000Z');
    expect(aplicarEvento(c.relogio, def, { tipo: 'cumprir', momento: d('2027-01-26T15:00:00Z') }).gravou).toBe(false);
    expect(aplicarEvento(c.relogio, def, { tipo: 'reclassificar', momento: d('2027-01-26T15:00:00Z'), nova: def }).gravou).toBe(false);
    const ok = aplicarEvento(r, def, { tipo: 'cumprir', momento: d('2027-01-26T12:00:00Z') }).relogio;
    expect([ok.estado, ok.consumido, ok.proximoMarcoEm]).toEqual(['cumprido', 60, null]);
  });

  test('CT-S19 cancelar pausado soma a pausa; cancelado não reabre; reabrir violado volta violado', () => {
    let r = aplicarEvento(iniciado(), def, { tipo: 'pausar', momento: d('2027-01-26T11:30:00Z') }).relogio;
    r = aplicarEvento(r, def, { tipo: 'cancelar', momento: d('2027-01-26T12:00:00Z') }).relogio;
    expect([r.estado, r.minutosPausados]).toEqual(['cancelado', 30]);
    expect(aplicarEvento(r, def, { tipo: 'reabrir', momento: d('2027-01-26T12:30:00Z') }).gravou).toBe(false);
    expect(aplicarEvento(iniciado(), def, { tipo: 'reabrir', momento: d('2027-01-26T12:30:00Z') }).gravou).toBe(false);
    expect(aplicarEvento(r, def, { tipo: 'pausar', momento: d('2027-01-26T12:30:00Z') }).gravou).toBe(false);

    const violado = aplicarEvento(iniciado(), def, { tipo: 'cumprir', momento: d('2027-01-26T14:00:00Z') }).relogio;
    const reaberto = aplicarEvento(violado, def, { tipo: 'reabrir', momento: d('2027-01-26T14:30:00Z') }).relogio;
    expect(reaberto.estado).toBe('violado');
    expect(iso(reaberto.prazoEm)).toBe('2027-01-26T13:00:00.000Z'); // sem minutos restantes, o prazo fica
    expect(iso(reaberto.proximoMarcoEm)).toBe('2027-01-26T14:30:00.000Z'); // marco já passado vale agora

    const pausadoViolado = aplicarEvento(reaberto, def, { tipo: 'pausar', momento: d('2027-01-26T15:00:00Z') }).relogio;
    expect(pausadoViolado.estado).toBe('violado');
    const retomadoViolado = aplicarEvento(pausadoViolado, def, { tipo: 'retomar', momento: d('2027-01-26T16:00:00Z') }).relogio;
    expect([retomadoViolado.estado, iso(retomadoViolado.prazoEm), retomadoViolado.minutosPausados]).toEqual(['violado', '2027-01-26T13:00:00.000Z', 60]);

    const cumprido = aplicarEvento(iniciado(), def, { tipo: 'cumprir', momento: d('2027-01-26T11:30:00Z') }).relogio;
    const volta = aplicarEvento(cumprido, def, { tipo: 'reabrir', momento: d('2027-01-27T11:00:00Z') }).relogio;
    expect([volta.estado, iso(volta.prazoEm)]).toEqual(['em_curso', '2027-01-27T12:30:00.000Z']);
  });

  test('CT-S20 reclassificar: viola quando o consumo passa a meta nova, recalcula o prazo ou mantém pausado', () => {
    const r = iniciado();
    const menor = aplicarEvento(r, def, { tipo: 'reclassificar', momento: d('2027-01-26T12:00:00Z'), nova: { ...def, meta: 30 } });
    expect(menor.relogio.violadoPorReclassificacao).toBe(true);
    expect(menor.relogio.estado).toBe('violado');
    expect(menor.definicao.meta).toBe(30);
    const maior = aplicarEvento(r, def, { tipo: 'reclassificar', momento: d('2027-01-26T12:00:00Z'), nova: { ...def, meta: 240 } }).relogio;
    expect(iso(maior.prazoEm)).toBe('2027-01-26T15:00:00.000Z');
    const pausado = aplicarEvento(r, def, { tipo: 'pausar', momento: d('2027-01-26T11:30:00Z') }).relogio;
    const rp = aplicarEvento(pausado, def, { tipo: 'reclassificar', momento: d('2027-01-26T12:00:00Z'), nova: { ...def, meta: 240 } }).relogio;
    expect([rp.ultimoReinicioEm, rp.consumido, rp.proximoMarcoEm]).toEqual([null, 30, null]);
  });

  test('recalcular usa a mesma meta; sem efeito quando pausado ou estourado, e marcos esgotados', () => {
    const r = iniciado();
    const outro = { ...def, calendario: plantao };
    expect(iso(aplicarEvento(r, outro, { tipo: 'recalcular', momento: d('2027-01-26T11:00:00Z') }).relogio.prazoEm)).toBe('2027-01-26T13:00:00.000Z');
    const pausado = aplicarEvento(r, def, { tipo: 'pausar', momento: d('2027-01-26T11:30:00Z') }).relogio;
    const sem = aplicarEvento(pausado, def, { tipo: 'recalcular', momento: d('2027-01-26T12:00:00Z') });
    expect(sem.relogio).toBe(pausado);
    expect(proximoMarco({ ...r, ultimoAlertaPercentual: 100 }, def, d('2027-01-26T12:00:00Z')))
      .toMatchObject({ proximoMarcoPercentual: null, proximoMarcoEm: null });
  });
});
