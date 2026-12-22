// Caminhos dos módulos de segurança que os testes das specs não percorriam:
// o gerador de credenciais, a exigência de segundo fator e a carga do
// ambiente inválido.
import { describe, expect, test, vi } from 'vitest';
import { AMBIENTE_VALIDO, aplicarAmbiente } from './apoio/ambiente';
import { geradorDeCredenciais } from '@/lib/seguranca/credenciais';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: (destino: string) => {
    throw new Error(`redirect ${destino}`);
  },
}));

describe('lib/seguranca/credenciais.ts', () => {
  test('bytes aleatórios no tamanho pedido e resumo SHA-256 em hexadecimal', () => {
    const a = geradorDeCredenciais.bytes(32);
    expect(a).toHaveLength(32);
    expect(geradorDeCredenciais.bytes(32)).not.toEqual(a);
    expect(geradorDeCredenciais.resumo('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('lib/sessao.ts: exigirNivelMfa (RN-504)', () => {
  const sessaoCom = (mfaExigido: boolean, aal: 'aal1' | 'aal2', temFator = false) => ({
    autorizacao: { mfaExigido }, aal, dados: { autenticacao: { temFatorVerificado: async () => temFator } },
  }) as unknown as import('@/lib/sessao').Sessao;

  test('sem exigência ou já em aal2 segue; senão, confirma o fator que há ou configura um', async () => {
    aplicarAmbiente(vi.stubEnv);
    const { exigirNivelMfa } = await import('@/lib/sessao');
    await expect(exigirNivelMfa(sessaoCom(false, 'aal1'))).resolves.toBeUndefined();
    await expect(exigirNivelMfa(sessaoCom(true, 'aal2'))).resolves.toBeUndefined();
    await expect(exigirNivelMfa(sessaoCom(true, 'aal1', true))).rejects.toThrow(/confirmar-segundo-fator/);
    await expect(exigirNivelMfa(sessaoCom(true, 'aal1'))).rejects.toThrow(/configurar-segundo-fator/);
  });
});

describe('lib/env.ts: a carga do módulo', () => {
  test('ambiente inválido derruba a importação com o nome da variável e sem o valor', async () => {
    vi.resetModules();
    aplicarAmbiente(vi.stubEnv);
    vi.stubEnv('FEEDSM_INSTALACAO_SLUG', '');
    vi.stubEnv('FEEDSM_PLANO_VERCEL', 'valor-que-nao-aparece');
    const erro = await import('@/lib/env').then(() => null, (e: Error) => e);
    expect(erro?.message).toContain('FEEDSM_INSTALACAO_SLUG: não definida');
    expect(erro?.message).not.toContain('valor-que-nao-aparece');
    expect(AMBIENTE_VALIDO.FEEDSM_PLANO_VERCEL).not.toBe('valor-que-nao-aparece');
    vi.unstubAllEnvs();
  });
});
