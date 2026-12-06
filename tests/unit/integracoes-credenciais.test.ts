// Credenciais, escopos e erros da API (spec 0006, RF-I01, RF-I03, RF-I10,
// RF-I12, RF-I21, CT-I21 a CT-I30).
import { describe, expect, test } from 'vitest';
import {
  identificadorValido, lerChaveApi, montarChaveApi, montarIdentificador, montarPrefixo, textoDoAlfabeto, tokenValido,
} from '@/lib/dominio/integracoes/credenciais';
import { ESCOPO_DA_OPERACAO, ESCOPOS, podeExecutar, temEscopo } from '@/lib/dominio/integracoes/escopos';
import { ERROS_DA_API, montarProblema } from '@/lib/dominio/integracoes/erros-da-api';

const bytes = (n: number, v = 7) => new Uint8Array(n).fill(v);

describe('credenciais', () => {
  test('CT-I21 chave de API no formato fsm_<ambiente>_<PREFIXO>_<segredo de 40>', () => {
    const r = montarChaveApi('prod', bytes(16), bytes(64));
    expect(r?.chave).toMatch(/^fsm_prod_[A-Z0-9]{8}_[0-9A-Za-z]{40}$/);
    expect(lerChaveApi(r!.chave)).toEqual({ prefixo: r!.prefixo, chave: r!.chave });
    expect(montarChaveApi('PROD', bytes(16), bytes(64))).toBeNull();
    expect(montarChaveApi('prod', bytes(2), bytes(64))).toBeNull();
    expect(montarChaveApi('prod', bytes(16), bytes(3))).toBeNull();
  });

  test('CT-I22 leitura recusa formato errado sem ir ao banco', () => {
    for (const v of [null, undefined, '', 'fsm_prod_ABC_x', 'Bearer x', `fsm_prod_ABCDEFGH_${'a'.repeat(39)}`, `fsm_prod_abcdefgh_${'a'.repeat(40)}`]) {
      expect(lerChaveApi(v)).toBeNull();
    }
  });

  test('CT-I23 alfabeto sem viés: bytes acima do limite são descartados', () => {
    expect(textoDoAlfabeto(new Uint8Array([255, 0, 1]), 'ab', 2)).toBe('ba'); // 256 é múltiplo de 2: nada descartado
    expect(textoDoAlfabeto(new Uint8Array([250, 251, 0]), '0123456789', 1)).toBe('0');
    expect(textoDoAlfabeto(new Uint8Array([250]), '0123456789', 1)).toBeNull();
  });

  test('CT-I24 identificador e token de webhook', () => {
    const id = montarIdentificador(bytes(32));
    expect(id).toMatch(/^whk_[A-Za-z0-9]{16}$/);
    expect(identificadorValido(id!)).toBe(true);
    expect(montarIdentificador(bytes(2))).toBeNull();
    for (const v of ['whk_curto', 'whk_3mF8qL2zT9/../x', 'WHK_3mF8qL2zT9', `whk_${'a'.repeat(33)}`]) expect(identificadorValido(v)).toBe(false);
    expect(montarPrefixo(bytes(16))).toMatch(/^[A-Z0-9]{8}$/);
    expect(tokenValido('a'.repeat(43))).toBe(true);
    expect(tokenValido('a'.repeat(42))).toBe(false);
    expect(tokenValido(null)).toBe(false);
  });
});

describe('escopos', () => {
  test('CT-I25 cada operação exige o seu escopo; comparação exata', () => {
    expect(podeExecutar(['incidentes:ler'], 'consultarIncidente')).toBe(true);
    expect(podeExecutar(['incidentes:ler'], 'adicionarNotaPrivada')).toBe(false);
    expect(podeExecutar(['notas_privadas:ler'], 'adicionarNotaPrivada')).toBe(false);
    expect(temEscopo(['incidentes:escrever '], 'incidentes:escrever')).toBe(false);
    for (const e of Object.values(ESCOPO_DA_OPERACAO)) expect(ESCOPOS).toContain(e);
  });
});

describe('erros da API', () => {
  test('CT-I26 problema no formato de 07 com id de correlação e erros por campo', () => {
    expect(montarProblema('invalido', 'c1', { titulo: ['obrigatório'] })).toEqual({
      type: '/api/v1/erros/invalido', title: 'Há campos inválidos.', status: 422, codigo: 'invalido', id_correlacao: 'c1',
      erros: { titulo: ['obrigatório'] } });
    expect(montarProblema('nao_autenticado', 'c2')).not.toHaveProperty('erros');
    expect(ERROS_DA_API.limite_excedido.status).toBe(429);
  });
});
