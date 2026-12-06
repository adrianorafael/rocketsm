// Escada de novas tentativas (spec 0005, CT-S21 a CT-S25).
import { describe, expect, test } from 'vitest';
import {
  ESCADA_SEGUNDOS, RETRY_AFTER_MAXIMO_SEG, falhaTransitoria, lerRetryAfter, proximaTentativa,
} from '@/lib/dominio/filas/atraso';

const agora = new Date('2027-01-26T12:00:00Z');
const meio = () => 0.5;

describe('proximaTentativa', () => {
  test('CT-S21 a escada sem variação: 1 min, 5 min, 30 min, 2 h, 6 h e depois dead_letter', () => {
    const esperas = [1, 2, 3, 4, 5].map((n) => {
      const d = proximaTentativa(n, agora, { aleatorio: meio });
      return d.tipo === 'repetir' ? d.esperaSeg : null;
    });
    expect(esperas).toEqual([...ESCADA_SEGUNDOS]);
    expect(proximaTentativa(6, agora, { aleatorio: meio })).toEqual({ tipo: 'dead_letter' });
  });

  test('CT-S22 a variação fica em 20% para cada lado', () => {
    expect(proximaTentativa(1, agora, { aleatorio: () => 0 })).toMatchObject({ esperaSeg: 48 });
    expect(proximaTentativa(1, agora, { aleatorio: () => 0.999999 })).toMatchObject({ esperaSeg: 72 });
    const d = proximaTentativa(2, agora, { aleatorio: meio });
    expect(d.tipo === 'repetir' && d.em.toISOString()).toBe('2027-01-26T12:05:00.000Z');
  });

  test('CT-S23 Retry-After alonga a espera até 24 h e nunca encurta', () => {
    expect(proximaTentativa(1, agora, { aleatorio: meio, retryAfterSeg: 600 })).toMatchObject({ esperaSeg: 600 });
    expect(proximaTentativa(1, agora, { aleatorio: meio, retryAfterSeg: 5 })).toMatchObject({ esperaSeg: 60 });
    expect(proximaTentativa(1, agora, { aleatorio: meio, retryAfterSeg: 10 ** 9 })).toMatchObject({ esperaSeg: RETRY_AFTER_MAXIMO_SEG });
    expect(proximaTentativa(1, agora, { aleatorio: meio, retryAfterSeg: -3 })).toMatchObject({ esperaSeg: 60 });
  });

  test('tentativa zero conta como a primeira, escada própria e sorteio padrão dentro da faixa', () => {
    expect(proximaTentativa(0, agora, { aleatorio: meio })).toMatchObject({ esperaSeg: 60 });
    expect(proximaTentativa(2, agora, { escada: [10] })).toEqual({ tipo: 'dead_letter' });
    const d = proximaTentativa(1, agora);
    expect(d.tipo === 'repetir' && d.esperaSeg >= 48 && d.esperaSeg <= 72).toBe(true);
  });
});

describe('lerRetryAfter e falhaTransitoria', () => {
  test('CT-S24 segundos, data HTTP, vazio, inválido e passado', () => {
    expect(lerRetryAfter(' 120 ', agora)).toBe(120);
    expect(lerRetryAfter('Tue, 26 Jan 2027 12:01:30 GMT', agora)).toBe(90);
    expect(lerRetryAfter('Tue, 26 Jan 2027 11:00:00 GMT', agora)).toBeUndefined();
    expect(lerRetryAfter('amanhã', agora)).toBeUndefined();
    expect(lerRetryAfter(null, agora)).toBeUndefined();
    expect(lerRetryAfter(undefined, agora)).toBeUndefined();
  });

  test('CT-S25 408, 429 e 5xx são transitórias; 4xx de validação e chave são definitivas', () => {
    expect([408, 429, 500, 503].map(falhaTransitoria)).toEqual([true, true, true, true]);
    expect([400, 401, 403, 409, 422].map(falhaTransitoria)).toEqual([false, false, false, false, false]);
  });
});
