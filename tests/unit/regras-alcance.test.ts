// Alcance das regras de notificação (spec 0017, CT-Z01; RF-Z04, RF-Z05, RN-471).
import { describe, expect, test } from 'vitest';
import { CHAVES_DAS_CONDICOES, montarCondicoes, motivoDasCondicoes } from '@/lib/dominio/notificacoes/alcance';

describe('RF-Z04 montarCondicoes', () => {
  test('lista vazia não filtra e some do objeto', () => {
    expect(montarCondicoes({ prioridades: [], grupos: [], servicos: [], itensCatalogo: [] })).toEqual({});
  });
  test('as quatro chaves, sem repetição, com o nome do banco', () => {
    expect(montarCondicoes({ prioridades: ['P1', 'P1'], grupos: [2, 2, 3], servicos: [4], itensCatalogo: [5, 5] }))
      .toEqual({ prioridades: ['P1'], grupos: [2, 3], servicos: [4], itens_catalogo: [5] });
  });
  test('o resultado montado passa pela conferência', () => {
    expect(motivoDasCondicoes(montarCondicoes({ prioridades: ['P2'], grupos: [], servicos: [9], itensCatalogo: [] }))).toBeNull();
  });
  test('as chaves aceitas são as do banco', () => {
    expect([...CHAVES_DAS_CONDICOES]).toEqual(['prioridades', 'grupos', 'servicos', 'itens_catalogo']);
  });
  test('número não seguro é recusado', () => {
    expect(motivoDasCondicoes({ grupos: [Number.MAX_SAFE_INTEGER + 2] })).toBe('valor_invalido');
    expect(motivoDasCondicoes({ grupos: [Number.NaN] })).toBe('valor_invalido');
  });
});
