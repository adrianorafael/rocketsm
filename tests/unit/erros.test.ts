// Erros de domínio (spec 0001: RF-F06; CT-012).
import { describe, expect, test } from 'vitest';
import { CODIGOS_DE_ERRO, ErroDeDominio, FalhaDeDependencia, falha, statusHttpDe, sucesso } from '@/lib/dominio/erros';

describe('erros (SD-011)', () => {
  test('cada código tem status HTTP da tabela da SD-011 (CT-012)', () => {
    expect(statusHttpDe('entrada_invalida')).toBe(422);
    expect(statusHttpDe('nao_encontrado')).toBe(404);
    expect(statusHttpDe('limite_de_taxa')).toBe(429);
    expect(statusHttpDe('conflito_de_versao')).toBe(409);
    expect(statusHttpDe('sem_permissao')).toBe(403);
    expect(statusHttpDe('regra_violada')).toBe(422);
    for (const c of CODIGOS_DE_ERRO) expect([403, 404, 409, 422, 429]).toContain(statusHttpDe(c));
  });

  test('ErroDeDominio guarda o código; FalhaDeDependencia não expõe a causa na mensagem', () => {
    const e = new ErroDeDominio('transicao_invalida');
    expect(e.codigo).toBe('transicao_invalida');
    expect(e).toBeInstanceOf(Error);
    const f = new FalhaDeDependencia('banco', new Error('senha errada para o usuário postgres'));
    expect(f.message).toBe('dependência indisponível: banco');
  });

  test('Resultado', () => {
    expect(sucesso(1)).toEqual({ ok: true, valor: 1 });
    expect(falha('x')).toEqual({ ok: false, erro: 'x' });
  });
});
