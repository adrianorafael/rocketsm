// Agenda na Vercel (spec 0005, CT-S54 e CT-S55; P-032, D-012): formato
// vigente do Vercel Schedules, sem `crons` legado, alvo na rota do tique.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ROTAS } from '@/lib/rotas';

const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as Record<string, unknown>;

describe('vercel.json', () => {
  test('CT-S54 um schedule `tique` no Pro: a cada minuto, jitter 1, POST na rota do tique', () => {
    expect(config.crons).toBeUndefined();
    expect(config.schedules).toEqual({
      tique: { schedule: '* * * * *', jitter: 1, path: ROTAS['api.interno.tique'], requestMethod: 'POST' },
    });
  });

  test('CT-S55 nome estável e cron só com os caracteres aceitos', () => {
    const schedules = config.schedules as Record<string, { schedule: string }>;
    for (const [nome, s] of Object.entries(schedules)) {
      expect(nome).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]{0,255}$/);
      expect(s.schedule.split(' ')).toHaveLength(5);
      expect(s.schedule).toMatch(/^[0-9*,\-/ ]+$/);
    }
  });
});
