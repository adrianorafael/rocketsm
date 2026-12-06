// Segredo do agendador e registros do pós-commit (spec 0005, CT-S46 a CT-S48).
import { describe, expect, test, vi } from 'vitest';
import { segredoConfere, tokenBearer } from '@/lib/seguranca/segredo';
import { registrosAfetados } from '@/lib/casos-de-uso/jobs/registros-afetados';

vi.mock('server-only', () => ({}));

const SEGREDO = 'segredo-de-teste-com-32-caracteres'; // scan-secrets:allow (fictício)

describe('segredoConfere e tokenBearer (CT-S46, CT-S47)', () => {
  test('CT-S46 confere só o igual; sem segredo configurado nada confere (falha fechada)', () => {
    expect(segredoConfere(SEGREDO, SEGREDO)).toBe(true);
    expect(segredoConfere(`${SEGREDO}x`, SEGREDO)).toBe(false);
    expect(segredoConfere('curto', SEGREDO)).toBe(false);
    expect(segredoConfere(null, SEGREDO)).toBe(false);
    expect(segredoConfere(undefined, SEGREDO)).toBe(false);
    expect(segredoConfere('', '')).toBe(false);
    expect(segredoConfere('qualquer', undefined)).toBe(false);
    expect(segredoConfere(null, null)).toBe(false);
  });

  test('CT-S47 só o esquema Bearer com um token', () => {
    expect(tokenBearer(`Bearer ${SEGREDO}`)).toBe(SEGREDO);
    expect(tokenBearer(`bearer   ${SEGREDO}  `)).toBe(SEGREDO);
    expect(tokenBearer(`Basic ${SEGREDO}`)).toBeNull();
    expect(tokenBearer('Bearer a b')).toBeNull();
    expect(tokenBearer('Bearer ')).toBeNull();
    expect(tokenBearer(null)).toBeNull();
    expect(tokenBearer(undefined)).toBeNull();
  });
});

describe('registrosAfetados (CT-S48)', () => {
  test('entrada com registro, vínculo, tarefa filha, registro novo e lixo', () => {
    expect(registrosAfetados({ tarefaId: 7 }, { id: 99 })).toEqual([7]);
    expect(registrosAfetados({ origemId: 7, destinoId: 8 }, { id: 99 })).toEqual([7, 8]);
    expect(registrosAfetados({ paiId: 7 }, { id: 12 })).toEqual([7, 12]);
    expect(registrosAfetados({ titulo: 'x' }, { id: 12 })).toEqual([12]);
    expect(registrosAfetados(null, { id: 12 })).toEqual([12]);
    expect(registrosAfetados({ tarefaId: '7', origemId: 1.5 }, { id: -1 })).toEqual([]);
  });
});
