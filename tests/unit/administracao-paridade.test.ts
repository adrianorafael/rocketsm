// Paridade da administração de pessoas e grupos com o SQL (spec 0011,
// CT-U08): as mesmas fixtures que qa/banco/administracao.sql (ADM01) roda
// contra privado.papeis_validos, privado.gestor_cria_ciclo e
// privado.hierarquia_de_grupo_valida. Mudar uma porta exige mudar a outra.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { hierarquiaDeGrupoValida } from '@/lib/dominio/administracao/grupos';
import { papeisValidos } from '@/lib/dominio/administracao/papeis';
import { criaCicloDeGestor } from '@/lib/dominio/administracao/pessoas';

type Fixtures = {
  papeis: { nome: string; entrada: string[]; esperado: string[] | null }[];
  ciclos: { nome: string; pessoa: string; cadeia: string[]; ciclo: boolean }[];
  hierarquia: { nome: string; temPai: boolean; paiTemPai: boolean; paiAtivo: boolean; temFilhos: boolean; valida: boolean }[];
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/administracao-casos.json', 'utf8')) as Fixtures;

describe('fixtures da administração contra o domínio', () => {
  test.each(fixtures.papeis)('papéis: $nome', (c) => {
    expect(papeisValidos(c.entrada)).toEqual(c.esperado);
  });
  test.each(fixtures.ciclos)('ciclo: $nome', (c) => {
    expect(criaCicloDeGestor(c.pessoa, c.cadeia)).toBe(c.ciclo);
  });
  test.each(fixtures.hierarquia)('hierarquia: $nome', (c) => {
    expect(hierarquiaDeGrupoValida(c.temPai, c.paiTemPai, c.paiAtivo, c.temFilhos)).toBe(c.valida);
  });
  test('as fixtures cobrem os dois lados de cada regra', () => {
    expect(fixtures.papeis.some((c) => c.esperado === null) && fixtures.papeis.some((c) => c.esperado !== null)).toBe(true);
    expect(new Set(fixtures.ciclos.map((c) => c.ciclo))).toEqual(new Set([true, false]));
    expect(new Set(fixtures.hierarquia.map((c) => c.valida))).toEqual(new Set([true, false]));
  });
});
