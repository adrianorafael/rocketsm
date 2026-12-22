import { describe, expect, it } from 'vitest';
import { aplicarMarca } from '@/lib/dominio/atendimento/marcas';

const em = (texto: string, inicio: number, fim = inicio) => ({ texto, inicio, fim });

describe('botões de formatação da nota (spec 0024)', () => {
  it('cerca o trecho escolhido, ou um texto de exemplo', () => {
    expect(aplicarMarca(em('a bc d', 2, 4), 'negrito')).toEqual(em('a **bc** d', 4, 6));
    expect(aplicarMarca(em('', 0), 'italico')).toEqual(em('*texto*', 1, 6));
    expect(aplicarMarca(em('x', 0, 1), 'link').texto).toBe('[x](https://)');
    expect(aplicarMarca(em('a\nb', 0, 3), 'codigo').texto).toBe('```\na\nb\n```');
    expect(aplicarMarca(em('ab', 0, 2), 'codigo').texto).toBe('`ab`');
  });

  it('a lista pega a linha inteira de cada linha do trecho', () => {
    expect(aplicarMarca(em('um\ndois\ntrês', 4, 9), 'lista').texto).toBe('um\n- dois\n- três');
    expect(aplicarMarca(em('um\ndois', 0, 7), 'numerada').texto).toBe('1. um\n2. dois');
    expect(aplicarMarca(em('', 0), 'lista')).toEqual(em('- ', 2, 2));
  });

  it('o cursor no meio de uma linha do começo ou do meio prefixa só ela', () => {
    expect(aplicarMarca(em('um\ndois\ntrês', 1), 'lista').texto).toBe('- um\ndois\ntrês');
    expect(aplicarMarca(em('um\ndois\ntrês', 5), 'lista').texto).toBe('um\n- dois\ntrês');
    expect(aplicarMarca(em('\nx', 0), 'lista').texto).toBe('- \nx');
  });
});
