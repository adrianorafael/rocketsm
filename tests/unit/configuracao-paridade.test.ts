// Paridade da configuração com o SQL (spec 0013, CT-W02): as mesmas
// fixtures que qa/banco/configuracao.sql (CFG01) roda contra
// privado.parametro_invalido, privado.matriz_prioridade_valida,
// privado.hierarquia_de_categoria_valida e privado.avaliar_go_live. Mudar
// uma porta exige mudar a outra.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { hierarquiaDeCategoriaValida } from '@/lib/dominio/configuracao/categorias';
import { avaliarChecklist, type FatosDoGoLive } from '@/lib/dominio/configuracao/checklist';
import { matrizDePrioridadeValida } from '@/lib/dominio/configuracao/matriz';
import { motivoDoParametroInvalido } from '@/lib/dominio/configuracao/parametros';

type Fixtures = {
  parametros: { nome: string; chave: string; valor: unknown; motivo: string | null }[];
  matriz: { nome: string; celulas: unknown; valida: boolean }[];
  hierarquia: {
    nome: string; nivelDoPai: number; alturaAbaixo: number; paiMesmoTipo: boolean; paiAtivo: boolean; criaCiclo: boolean;
    motivo: string | null;
  }[];
  checklist: { nome: string; fatos: Partial<FatosDoGoLive>; ok: boolean[]; concluivel: boolean }[];
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/configuracao-casos.json', 'utf8')) as Fixtures;

describe('fixtures da configuração contra o domínio', () => {
  test.each(fixtures.parametros)('parâmetro: $nome', (c) => {
    expect(motivoDoParametroInvalido(c.chave, c.valor)).toBe(c.motivo);
  });
  test.each(fixtures.matriz)('matriz: $nome', (c) => {
    expect(matrizDePrioridadeValida(c.celulas)).toBe(c.valida);
  });
  test.each(fixtures.hierarquia)('hierarquia: $nome', (c) => {
    expect(hierarquiaDeCategoriaValida(c.nivelDoPai, c.alturaAbaixo, c.paiMesmoTipo, c.paiAtivo, c.criaCiclo)).toBe(c.motivo);
  });
  test.each(fixtures.checklist)('checklist: $nome', (c) => {
    const a = avaliarChecklist(c.fatos);
    expect(a.itens.map((i) => i.ok)).toEqual(c.ok);
    expect(a.concluivel).toBe(c.concluivel);
  });
  test('as fixtures cobrem os dois lados de cada regra e todo motivo', () => {
    expect(new Set(fixtures.parametros.map((c) => c.motivo))).toEqual(new Set([null, 'chave', 'inteiro', 'faixa', 'lista', 'ativo']));
    expect(new Set(fixtures.matriz.map((c) => c.valida))).toEqual(new Set([true, false]));
    expect(new Set(fixtures.hierarquia.map((c) => c.motivo))).toEqual(new Set([null, 'ciclo', 'tipo', 'pai_inativo', 'profundidade']));
    expect(new Set(fixtures.checklist.map((c) => c.concluivel))).toEqual(new Set([true, false]));
    for (let i = 0; i < 13; i += 1) expect(fixtures.checklist.some((c) => c.ok[i] === false)).toBe(true);
  });
});
