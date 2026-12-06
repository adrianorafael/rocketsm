// Corpos aceitos pela API pública (spec 0006, RF-I04, RF-I05, RF-I08,
// RF-I09, CT-I27 a CT-I29).
import { describe, expect, test } from 'vitest';
import {
  CHAVE_IDEMPOTENCIA, EsquemaNovaNota, EsquemaNovoIncidente, NUMERO_INCIDENTE, NUMERO_REGISTRO, validarCorpo,
} from '@/lib/dominio/integracoes/entradas-da-api';

const valido = { titulo: 'Fila parada', solicitante_email: 'ana@exemplo.com.br' };

describe('entradas da API', () => {
  test('CT-I27 NovoIncidente estrito: prioridade e campo desconhecido são 422 por campo', () => {
    const ok = validarCorpo(EsquemaNovoIncidente, { ...valido, impacto: 'medio', urgencia: 'alta', titulo: '  Fila parada  ' });
    expect(ok).toEqual({ ok: true, dados: { titulo: 'Fila parada', solicitante_email: 'ana@exemplo.com.br', impacto: 'medio', urgencia: 'alta' } });
    const r = validarCorpo(EsquemaNovoIncidente, { ...valido, prioridade: 'P1', extra: 1 });
    expect(r).toEqual({ ok: false, erros: { prioridade: ['Campo não aceito.'], extra: ['Campo não aceito.'] } });
  });

  test('CT-I28 mensagens em pt-BR por campo; corpo que não é objeto', () => {
    const r = validarCorpo(EsquemaNovoIncidente, { titulo: '', solicitante_email: 'x', impacto: 'critico' });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erros.titulo).toEqual(['Envie um título de 1 a 200 caracteres.']);
    expect(r.erros.solicitante_email).toEqual(['Envie um e-mail válido.']);
    expect(r.erros.impacto).toEqual(['Use alto, medio ou baixo.']);
    expect(validarCorpo(EsquemaNovoIncidente, [1])).toEqual({ ok: false, erros: { corpo: ['Envie um objeto JSON.'] } });
    expect(validarCorpo(EsquemaNovaNota, { texto: 'x'.repeat(20_001) }).ok).toBe(false);
    expect(validarCorpo(EsquemaNovaNota, { texto: 'Visto.' })).toEqual({ ok: true, dados: { texto: 'Visto.' } });
  });

  test('CT-I29 número de INC, de registro e chave de idempotência', () => {
    expect(NUMERO_INCIDENTE.test('INC0000123')).toBe(true);
    expect(NUMERO_INCIDENTE.test('INC10000000')).toBe(true); // depois de INC9999999 (gerar_numero)
    expect(NUMERO_INCIDENTE.test('INC000012')).toBe(false);
    expect(NUMERO_INCIDENTE.test(`INC${'1'.repeat(13)}`)).toBe(false);
    expect(NUMERO_INCIDENTE.test('inc0000123')).toBe(false);
    expect(NUMERO_INCIDENTE.test('REQ0000123')).toBe(false);
    expect(NUMERO_REGISTRO.test('SCTASK0000001')).toBe(true);
    expect(NUMERO_REGISTRO.test('ABC0000001')).toBe(false);
    expect(CHAVE_IDEMPOTENCIA.test('pedido-42_a')).toBe(true);
    expect(CHAVE_IDEMPOTENCIA.test('a'.repeat(129))).toBe(false);
    expect(CHAVE_IDEMPOTENCIA.test('com espaço')).toBe(false);
  });
});
