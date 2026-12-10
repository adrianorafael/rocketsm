// Paridade das regras da mudança com o SQL (spec 0009, RF-P11, RF-P12,
// RF-P15, RF-P16; CT-P15): as mesmas fixtures que qa/banco/problemas-e-mudancas.sql
// (MUD01) roda contra privado.pontuar_risco, faixa_risco, janelas_sobrepoem,
// plano_aprovacao_mudanca e resultado_nivel_mudanca.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { type ModoDeNivel, planoDeAprovacao, resultadoDoNivel } from '@/lib/dominio/mudancas/aprovacao';
import { janelasSobrepoem } from '@/lib/dominio/mudancas/janela';
import { faixaDeRisco, pontuarRisco, type Risco } from '@/lib/dominio/mudancas/risco';
import type { VarianteDeMudanca } from '@/lib/dominio/registros/tipos';

type Fixtures = {
  risco: { nome: string; respostas: Record<string, unknown>; criticidade: string | null; pontos: number | null; faixa: string | null }[];
  nivel: { modo: ModoDeNivel; aprovadas: number; rejeitadas: number; total: number; resultado: string | null }[];
  sobreposicao: { a: [string, string]; b: [string | null, string]; sobrepoe: boolean }[];
  plano: { variante: VarianteDeMudanca; risco: Risco; reprogramacao: boolean; niveis: unknown[] }[];
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/mudancas-casos.json', 'utf8')) as Fixtures;
const data = (t: string | null) => (t === null ? null : new Date(t));

describe('risco contra as fixtures do SQL', () => {
  test('há os limites de cada faixa e as respostas inválidas', () => {
    expect(fixtures.risco.map((c) => c.pontos)).toEqual(expect.arrayContaining([0, 5, 6, 11, 12, 18, null]));
  });
  test.each(fixtures.risco)('$nome', (c) => {
    const pontos = pontuarRisco(c.respostas, c.criticidade);
    expect(pontos).toBe(c.pontos);
    expect(faixaDeRisco(pontos)).toBe(c.faixa);
  });
});

describe('resultado do nível contra as fixtures do SQL', () => {
  test.each(fixtures.nivel)('$modo $aprovadas/$rejeitadas de $total', (c) => {
    expect(resultadoDoNivel(c.modo, c.aprovadas, c.rejeitadas, c.total)).toBe(c.resultado);
  });
});

describe('sobreposição de janelas contra as fixtures do SQL', () => {
  test.each(fixtures.sobreposicao)('$a x $b', (c) => {
    expect(janelasSobrepoem({ inicio: data(c.a[0]), fim: data(c.a[1]) }, { inicio: data(c.b[0]), fim: data(c.b[1]) })).toBe(c.sobrepoe);
  });
});

describe('plano de aprovação contra as fixtures do SQL', () => {
  test.each(fixtures.plano)('$variante $risco reprogramação $reprogramacao', (c) => {
    expect(planoDeAprovacao(c.variante, c.risco, c.reprogramacao)).toEqual(c.niveis);
  });
});
