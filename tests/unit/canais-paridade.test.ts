// Paridade das famílias de variáveis e da renderização com o SQL (spec
// 0016, CT-Y02): as mesmas fixtures que qa/banco/canais.sql (CAN01) roda
// contra privado.modelo_invalido e privado.renderizar_modelo. Mudar uma
// porta exige mudar a outra.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { motivoDoModeloInvalido, renderizar, type ValoresDoModelo } from '@/lib/dominio/notificacoes/modelos';

type Fixtures = {
  modelos: { nome: string; codigo: string; canal: string; assunto: string | null; corpo: string; motivo: string | null }[];
  renderizacoes: { nome: string; texto: string; valores: Record<string, string>; esperado: string }[];
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/canais-casos.json', 'utf8')) as Fixtures;

describe('fixtures dos canais contra o domínio', () => {
  test.each(fixtures.modelos)('modelo: $nome', (c) => {
    expect(motivoDoModeloInvalido({ codigo: c.codigo, canal: c.canal, assunto: c.assunto, corpo: c.corpo })).toBe(c.motivo);
  });
  test.each(fixtures.renderizacoes)('renderização: $nome', (c) => {
    expect(renderizar(c.texto, c.valores as ValoresDoModelo)).toBe(c.esperado);
  });
  test('as fixtures cobrem as três famílias', () => {
    const prefixos = new Set(fixtures.modelos.map((c) => c.codigo.split('_')[0]));
    expect(prefixos).toEqual(new Set(['aviso', 'conta', 'criado']));
  });
});
