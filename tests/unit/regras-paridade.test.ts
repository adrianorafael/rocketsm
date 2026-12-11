// Paridade da conferência das condições da regra com o SQL (spec 0017,
// CT-Z02): as mesmas fixtures que qa/banco/limites-e-regras.sql (LIM01)
// roda contra privado.condicoes_de_regra_invalidas. Mudar uma porta exige
// mudar a outra.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { motivoDasCondicoes } from '@/lib/dominio/notificacoes/alcance';

type Fixtures = { condicoes: { nome: string; condicoes: unknown; motivo: string | null }[] };
const fixtures = JSON.parse(readFileSync('tests/fixtures/regras-casos.json', 'utf8')) as Fixtures;

describe('fixtures das condições da regra contra o domínio', () => {
  test.each(fixtures.condicoes)('condições: $nome', (c) => {
    expect(motivoDasCondicoes(c.condicoes)).toBe(c.motivo);
  });
  test('as fixtures passam por todos os motivos', () => {
    const motivos = new Set(fixtures.condicoes.map((c) => c.motivo));
    expect(motivos).toEqual(new Set([null, 'formato', 'chave_desconhecida', 'lista_vazia', 'lista_longa', 'valor_invalido']));
  });
});
