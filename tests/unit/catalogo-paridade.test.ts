// Paridade da porta TypeScript do formulário com o banco (spec 0007, RF-C04,
// CT-C13): as mesmas fixtures que qa/banco/catalogo.sql (CAT01) roda contra
// privado.validar_respostas. A porta devolve todos os erros; o banco para no
// primeiro, que tem de ser o primeiro da porta.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { validarRespostas, type Definicao, type Respostas } from '@/lib/dominio/catalogo/formulario';

type Caso = {
  nome: string;
  definicao: Definicao;
  respostas: Respostas;
  esperado: { respostas: Respostas } | { campo: string; codigo: string };
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/formulario-casos.json', 'utf8')) as { hoje: string; casos: Caso[] };

describe('validarRespostas contra as fixtures do SQL', () => {
  test('as fixtures cobrem casos aceitos e recusados', () => {
    expect(fixtures.casos.length).toBeGreaterThanOrEqual(50);
    expect(fixtures.casos.some((c) => 'respostas' in c.esperado)).toBe(true);
    expect(fixtures.casos.some((c) => 'codigo' in c.esperado)).toBe(true);
  });

  test.each(fixtures.casos)('$nome', (c) => {
    const r = validarRespostas(c.definicao, c.respostas, fixtures.hoje);
    if ('respostas' in c.esperado) {
      expect(r).toEqual({ ok: true, respostas: c.esperado.respostas });
    } else {
      expect(r.ok).toBe(false);
      if (!r.ok) expect({ campo: r.erros[0]?.campo, codigo: r.erros[0]?.codigo }).toEqual(c.esperado);
    }
  });
});
