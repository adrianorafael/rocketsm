// Cifragem de segredos na aplicação (ADR 0023; spec 0013, CT-W03): ida e
// volta, nonce único, AAD trocado, chave errada, chave anterior na
// rotação e o texto cifrado sem o claro.
import { randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';

vi.mock('server-only', () => ({}));

const ANTERIOR = Buffer.alloc(32, 9);
let c: typeof import('@/lib/cifragem');
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR: ANTERIOR.toString('base64') });
  c = await import('@/lib/cifragem');
});

const URL_DO_TEAMS = 'https://prod-00.westus.logic.azure.com/workflows/abc/triggers/manual/paths/invoke?sig=X9F2A';
const AAD = 'grupos:canal_teams_url_cifrada:4';

describe('cifragem (ADR 0023)', () => {
  test('ida e volta com a chave atual, nonce de 12 bytes e etiqueta de 16', () => {
    const s = c.cifrar(URL_DO_TEAMS, AAD, 'integracoes');
    expect(s.nonce).toHaveLength(12);
    expect(s.cifrado).toHaveLength(Buffer.byteLength(URL_DO_TEAMS) + 16);
    expect(s.versao).toBe(1);
    expect(c.decifrar(s.cifrado, s.nonce, AAD, 'integracoes')).toBe(URL_DO_TEAMS);
  });
  test('nonce novo a cada gravação, e o texto cifrado muda junto', () => {
    const a = c.cifrar(URL_DO_TEAMS, AAD, 'integracoes');
    const b = c.cifrar(URL_DO_TEAMS, AAD, 'integracoes');
    expect(a.nonce.equals(b.nonce)).toBe(false);
    expect(a.cifrado.equals(b.cifrado)).toBe(false);
  });
  test('o texto cifrado não contém o claro', () => {
    const s = c.cifrar(URL_DO_TEAMS, AAD, 'integracoes');
    expect(s.cifrado.includes(Buffer.from('logic.azure.com'))).toBe(false);
    expect(s.cifrado.toString('utf8')).not.toContain('workflows');
  });
  test('AAD de outra linha ou coluna não decifra', () => {
    const s = c.cifrar(URL_DO_TEAMS, AAD, 'integracoes');
    expect(() => c.decifrar(s.cifrado, s.nonce, c.aadDe('grupos', 'canal_teams_url_cifrada', 5), 'integracoes')).toThrow();
    expect(c.decifrarCom([Buffer.alloc(32, 7)], s.cifrado, s.nonce, 'grupos:outra:4')).toBeNull();
  });
  test('chave errada e outra finalidade não decifram', () => {
    const s = c.cifrar(URL_DO_TEAMS, AAD, 'integracoes');
    expect(c.decifrarCom([randomBytes(32)], s.cifrado, s.nonce, AAD)).toBeNull();
    const d = c.cifrar('dado pessoal', 'perfis:telefone:1', 'dados');
    expect(c.decifrar(d.cifrado, d.nonce, 'perfis:telefone:1', 'dados')).toBe('dado pessoal');
  });
  test('na rotação, o que a chave anterior cifrou ainda decifra', () => {
    const velho = c.cifrarCom(ANTERIOR, URL_DO_TEAMS, AAD);
    expect(c.decifrar(velho.cifrado, velho.nonce, AAD, 'integracoes')).toBe(URL_DO_TEAMS);
    expect(() => c.decifrar(velho.cifrado, velho.nonce, AAD, 'dados')).toThrow('segredo cifrado não autenticou com nenhuma chave');
  });
  test('texto adulterado, nonce fora do tamanho e texto curto demais não decifram', () => {
    const s = c.cifrar(URL_DO_TEAMS, AAD, 'integracoes');
    const adulterado = Buffer.from(s.cifrado);
    adulterado[0] = (adulterado[0] as number) ^ 1;
    expect(() => c.decifrar(adulterado, s.nonce, AAD, 'integracoes')).toThrow();
    expect(c.decifrarCom([Buffer.alloc(32, 7)], s.cifrado, s.nonce.subarray(0, 11), AAD)).toBeNull();
    expect(c.decifrarCom([Buffer.alloc(32, 7)], Buffer.alloc(10), s.nonce, AAD)).toBeNull();
  });
});

describe('número da chave (spec 0014, RF-X10)', () => {
  test('integrações grava o número do ambiente; dados fica na 1', async () => {
    vi.resetModules();
    aplicarAmbiente(vi.stubEnv, { FEEDSM_VERSAO_CHAVE_INTEGRACOES: '3' });
    const m = await import('@/lib/cifragem');
    expect(m.versaoAtual('integracoes')).toBe(3);
    expect(m.cifrar('x', AAD, 'integracoes').versao).toBe(3);
    expect(m.cifrar('x', AAD, 'dados').versao).toBe(1);
    expect(c.versaoAtual('integracoes')).toBe(1);
  });

  test('dados grava o número de FEEDSM_VERSAO_CHAVE_DADOS (spec 0016, RF-Y01)', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    aplicarAmbiente(vi.stubEnv, { FEEDSM_VERSAO_CHAVE_DADOS: '4' });
    const m = await import('@/lib/cifragem');
    expect(m.versaoAtual('dados')).toBe(4);
    expect(m.cifrar('x', AAD, 'dados').versao).toBe(4);
    expect(m.versaoAtual('integracoes')).toBe(1);
  });
});
