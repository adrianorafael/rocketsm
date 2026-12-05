// Esqueleto do seed (spec 0002: RF-B07; CT-B12).
import { describe, expect, test } from 'vitest';
import { conferirEntrada } from '@/scripts/seed';

describe('scripts/seed.ts', () => {
  test('exige ADMIN_EMAIL válido e recusa flag desconhecida', () => {
    expect(conferirEntrada([], {})).toContain('ADMIN_EMAIL: não definida');
    expect(conferirEntrada([], { ADMIN_EMAIL: 'nao-e-email' })).toContain('ADMIN_EMAIL: precisa ser um e-mail válido');
    expect(conferirEntrada(['--tudo'], { ADMIN_EMAIL: 'usuario@example.com' })).toContain('argumento desconhecido: --tudo');
    expect(conferirEntrada(['--referencia'], { ADMIN_EMAIL: 'usuario@example.com' })).toEqual([]);
  });

  test('--com-exemplos recusado em Production (CT-BOOT-010)', () => {
    const r = conferirEntrada(['--com-exemplos'], { ADMIN_EMAIL: 'usuario@example.com', VERCEL_ENV: 'production' });
    expect(r.some((p) => p.includes('recusado com VERCEL_ENV=production'))).toBe(true);
  });
});
