// Matriz de prioridade (spec 0004: RF-N04; CT-N06; RN-300, RN-031; RF-080).
import { describe, expect, test } from 'vitest';
import { IMPACTOS, MATRIZ_PADRAO, PRIORIDADES, prioridadeDaMatriz, URGENCIAS } from '@/lib/dominio/registros/prioridade';

describe('matriz de prioridade (CT-N06)', () => {
  test('RF-080: impacto médio e urgência média dão P3', () => {
    expect(prioridadeDaMatriz('medio', 'media')).toBe('P3');
  });

  test('extremos e monotonia: mais impacto ou mais urgência nunca baixa a prioridade', () => {
    expect(prioridadeDaMatriz('alto', 'alta')).toBe('P1');
    expect(prioridadeDaMatriz('baixo', 'baixa')).toBe('P4');
    const nivel = (i: (typeof IMPACTOS)[number], u: (typeof URGENCIAS)[number]) => PRIORIDADES.indexOf(prioridadeDaMatriz(i, u));
    for (let i = 1; i < IMPACTOS.length; i++)
      for (const u of URGENCIAS) expect(nivel(IMPACTOS[i]!, u)).toBeGreaterThanOrEqual(nivel(IMPACTOS[i - 1]!, u));
    for (let u = 1; u < URGENCIAS.length; u++)
      for (const i of IMPACTOS) expect(nivel(i, URGENCIAS[u]!)).toBeGreaterThanOrEqual(nivel(i, URGENCIAS[u - 1]!));
  });

  test('RN-031: sem impacto vale baixo; sem urgência vale média (como o gatilho do banco)', () => {
    expect(prioridadeDaMatriz(null, null)).toBe('P4');
    expect(prioridadeDaMatriz(undefined, 'alta')).toBe('P3');
    expect(prioridadeDaMatriz('alto', null)).toBe('P2');
  });

  test('aceita a matriz editada pelo administrador', () => {
    const editada = { ...MATRIZ_PADRAO, baixo: { alta: 'P2', media: 'P4', baixa: 'P4' } } as const;
    expect(prioridadeDaMatriz('baixo', 'alta', editada)).toBe('P2');
  });
});
