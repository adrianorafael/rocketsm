// Paridade da reautenticação com o SQL (spec 0021, CT-D14): as mesmas
// fixtures que qa/banco/administracao-telas.sql (TAD07) roda contra
// privado.reautenticacao_recente_em e privado.motivo_do_fator_em. Mudar uma
// porta exige mudar a outra.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  MARGEM_DA_ACAO_SEGUNDOS,
  motivoDoFator,
  PRAZO_DA_REAUTENTICACAO_SEGUNDOS,
  reautenticacaoRecente,
} from '@/lib/dominio/reautenticacao';

type Fixtures = {
  agora: number;
  amr: { nome: string; amr: unknown; recente: boolean }[];
  fatores: { nome: string; fatores: unknown; relogioHaSegundos: number | null; motivo: string }[];
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/reautenticacao-casos.json', 'utf8')) as Fixtures;

describe('fixtures da reautenticação contra o domínio', () => {
  test.each(fixtures.amr)('amr: $nome', (c) => {
    expect(reautenticacaoRecente(c.amr, fixtures.agora)).toBe(c.recente);
  });
  test.each(fixtures.fatores)('fatores: $nome', (c) => {
    const relogio = c.relogioHaSegundos === null ? null : fixtures.agora - c.relogioHaSegundos;
    expect(motivoDoFator(c.fatores, relogio, fixtures.agora)).toBe(c.motivo);
  });
  test('as fixtures cobrem os dois lados e os quatro motivos', () => {
    expect(new Set(fixtures.amr.map((c) => c.recente))).toEqual(new Set([true, false]));
    expect(new Set(fixtures.fatores.map((c) => c.motivo))).toEqual(
      new Set(['sem_fator', 'mais_de_um', 'recente', 'estabelecido']),
    );
  });
});

describe('a margem da Server Action (R0021-23)', () => {
  const janela = PRAZO_DA_REAUTENTICACAO_SEGUNDOS - MARGEM_DA_ACAO_SEGUNDOS;
  test('540 s passa e 541 s recusa', () => {
    expect(janela).toBe(540);
    expect(reautenticacaoRecente([{ method: 'totp', timestamp: 1000 - 540 }], 1000, janela)).toBe(true);
    expect(reautenticacaoRecente([{ method: 'totp', timestamp: 1000 - 541 }], 1000, janela)).toBe(false);
  });
});
