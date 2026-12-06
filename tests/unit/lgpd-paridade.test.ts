// Paridade do corte de retenção com o SQL (spec 0008, RF-L04, CT-L07): as
// mesmas fixtures que qa/banco/lgpd.sql (LGP01) roda contra
// privado.corte_por_prazo.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { cortePara, type Unidade } from '@/lib/dominio/lgpd/retencao';

type Fixtures = { cortes: { nome: string; agora: string; unidade: Unidade; prazo: number; esperado: string }[] };
const fixtures = JSON.parse(readFileSync('tests/fixtures/lgpd-casos.json', 'utf8')) as Fixtures;

describe('cortePara contra as fixtures do SQL', () => {
  test('há casos de dias, de anos e de 29/02', () => {
    expect(fixtures.cortes.some((c) => c.unidade === 'dias')).toBe(true);
    expect(fixtures.cortes.some((c) => c.unidade === 'anos' && c.agora.includes('-02-29'))).toBe(true);
  });
  test.each(fixtures.cortes)('$nome', (c) => {
    expect(cortePara(new Date(c.agora), c.unidade, c.prazo).toISOString()).toBe(new Date(c.esperado).toISOString());
  });
});
