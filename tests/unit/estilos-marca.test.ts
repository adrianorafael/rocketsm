/**
 * Spec 0032, seção 17 (C8): `/estilos/marca` devolve `text/css` só para a
 * cor válida e aceita, com cache longo e `nosniff`; o resto sai vazio.
 */
import { describe, expect, test } from 'vitest';
import { GET } from '@/app/estilos/marca/route';

const pedir = (q: string) => GET(new Request(`http://localhost/estilos/marca${q}`));

describe('/estilos/marca', () => {
  test('cor aceita: a folha com os cabeçalhos', async () => {
    const r = pedir('?cor=14603A');
    expect(r.headers.get('content-type')).toBe('text/css; charset=utf-8');
    expect(r.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await r.text()).toContain('[data-marca]');
  });
  test.each(['', '?cor=777777', '?cor=%2314603A', '?cor=14603A%3B%7D', '?cor=xyz'])('%s sai vazio', async (q) => {
    expect(await pedir(q).text()).toBe('');
  });
});
