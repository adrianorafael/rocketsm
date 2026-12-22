// R0220-04 (spec 0025, RF-O12): o endereço da paginação só omite o 1 da página.
import { describe, expect, test } from 'vitest';
import { comParametros } from '@/components/portal/busca-e-base';

describe('comParametros', () => {
  test('o assunto de id 1 fica no endereço de outra página', () => {
    expect(comParametros('/b', { termo: undefined, categoria: 1, pagina: 2 })).toBe('/b?categoria=1&pagina=2');
  });
  test('a página 1 é omitida, e o assunto de id 1 não', () => {
    expect(comParametros('/b', { categoria: 1, pagina: 1 })).toBe('/b?categoria=1');
    expect(comParametros('/b', { termo: '1', pagina: 1 })).toBe('/b?termo=1');
  });
  test('vazios ficam de fora', () => {
    expect(comParametros('/b', { termo: '', categoria: null, pagina: 1 })).toBe('/b');
  });
});
