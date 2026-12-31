import { describe, expect, test } from 'vitest';

import { ID_DE_IMAGEM, markdownDaImagem, tipoDaImagem } from '@/lib/dominio/conhecimento/imagens';
import casos from '../fixtures/imagens-casos.json';

const bytes = (hex: string) => Uint8Array.from((hex.match(/../g) ?? []).map((h) => parseInt(h, 16)));

describe('tipo da imagem pelos bytes (RF-BC22)', () => {
  test.each(casos.casos)('$hex', ({ hex, tipo }) => {
    expect(tipoDaImagem(bytes(hex))).toBe(tipo);
  });
  test('Markdown e id', () => {
    expect(markdownDaImagem('a', ' tela [1]\nnova ')).toBe('![tela 1 nova](/anexos/artigos/a)');
    expect(ID_DE_IMAGEM.test('0b5e8a3c-1d2f-4a5b-8c9d-0e1f2a3b4c5d')).toBe(true);
    expect(ID_DE_IMAGEM.test('../x')).toBe(false);
  });
});
