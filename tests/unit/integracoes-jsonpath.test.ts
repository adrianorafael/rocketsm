// Subconjunto de JSONPath do mapeador (spec 0006, RF-I14, CT-I01 a CT-I08;
// ADR 0016, CTRL-011): caminhos válidos, proibidos e maliciosos.
import { describe, expect, test } from 'vitest';
import { avaliar, avaliarLista, ehErroDeCaminho, lerCaminho, type Caminho } from '@/lib/dominio/integracoes/jsonpath';

const ler = (t: string, curinga = false) => {
  const c = lerCaminho(t, curinga);
  if (ehErroDeCaminho(c)) throw new Error(c.erro);
  return c;
};

describe('lerCaminho', () => {
  test('CT-I01 ponto, colchete com aspas, índice e raiz da mensagem', () => {
    expect(ler('$.labels.alertname')).toEqual({ raiz: 'item', segmentos: [{ tipo: 'nome', nome: 'labels' }, { tipo: 'nome', nome: 'alertname' }] });
    expect(ler("$.labels['app.kubernetes.io/name']").segmentos[1]).toEqual({ tipo: 'nome', nome: 'app.kubernetes.io/name' });
    expect(ler('$$.alerts[12].x').segmentos).toEqual([{ tipo: 'nome', nome: 'alerts' }, { tipo: 'indice', indice: 12 }, { tipo: 'nome', nome: 'x' }]);
    expect(ler('$$').raiz).toBe('mensagem');
    expect(ler('$.alerts[*]', true).segmentos[1]).toEqual({ tipo: 'curinga' });
  });

  test('CT-I02 proibidos: filtro, descida recursiva, fatia, função, aspas duplas, negativo, escape', () => {
    const casos = ['$..x', '$.a[?(@.b)]', '$.a[0:2]', '$.a.length()', '$["a"]', '$.a[-1]', "$['a\\'b']", "$['']", "$['a'", '$.a[1', '$.a[*', '$.', '$.1a', '$a', 'x', '', '$.a b', '$.a[1234567]'];
    for (const c of casos) expect(ehErroDeCaminho(lerCaminho(c)), c).toBe(true);
    expect(ehErroDeCaminho(lerCaminho(null as unknown as string))).toBe(true);
  });

  test('CT-I03 curinga só em iterar_em, uma vez, no fim', () => {
    expect(lerCaminho('$.alerts[*]')).toEqual({ erro: 'curinga só é permitido em iterar_em' });
    for (const c of ['$.a[*].b', '$.a[*][*]', '$.a', '$']) expect(ehErroDeCaminho(lerCaminho(c, true)), c).toBe(true);
  });

  test('CT-I04 limites de tamanho e de profundidade', () => {
    expect(lerCaminho('$.' + 'a'.repeat(255))).toEqual({ erro: 'caminho acima de 256 caracteres' });
    expect(ehErroDeCaminho(lerCaminho('$' + '.a'.repeat(16)))).toBe(false);
    expect(lerCaminho('$' + '.a'.repeat(17))).toEqual({ erro: 'caminho com mais de 16 níveis' });
  });
});

describe('avaliar', () => {
  const msg = { groupKey: 'g', alerts: [{ labels: { severity: 'critical', 'a.b': 'x' } }, 2] };

  test('CT-I05 lê item e mensagem, índice e nome com ponto', () => {
    expect(avaliar(ler('$.labels.severity'), msg.alerts[0], msg)).toBe('critical');
    expect(avaliar(ler("$.labels['a.b']"), msg.alerts[0], msg)).toBe('x');
    expect(avaliar(ler('$$.groupKey'), msg.alerts[0], msg)).toBe('g');
    expect(avaliar(ler('$$.alerts[1]'), null, msg)).toBe(2);
    expect(avaliar(ler('$$.alerts[9]'), null, msg)).toBeUndefined();
    expect(avaliar(ler('$.x[0]'), { x: 'texto' }, msg)).toBeUndefined();
    expect(avaliar(ler('$.x.y'), { x: [1] }, msg)).toBeUndefined();
    expect(avaliar(ler('$.x.y'), { x: null }, msg)).toBeUndefined();
  });

  test('CT-I06 nunca alcança o protótipo (__proto__, constructor, toString)', () => {
    const item = JSON.parse('{"__proto__": {"injetado": "sim"}, "a": {}}');
    expect(avaliar(ler("$['__proto__'].injetado"), item, item)).toBe('sim'); // propriedade própria vinda do JSON
    expect(avaliar(ler('$.a.constructor'), item, item)).toBeUndefined();
    expect(avaliar(ler('$.a.toString'), item, item)).toBeUndefined();
    expect(avaliar(ler("$.a['__proto__']"), item, item)).toBeUndefined();
    expect(({} as Record<string, unknown>).injetado).toBeUndefined();
  });

  test('CT-I07 lista do iterar_em; valor que não é lista vira vazio', () => {
    expect(avaliarLista(ler('$.alerts[*]', true), msg)).toHaveLength(2);
    expect(avaliarLista(ler('$.groupKey[*]', true), msg)).toEqual([]);
  });

  test('CT-I08 segmento curinga montado à mão não desce', () => {
    const c: Caminho = { raiz: 'item', segmentos: [{ tipo: 'curinga' }] };
    expect(avaliar(c, [1], null)).toBeUndefined();
  });
});
