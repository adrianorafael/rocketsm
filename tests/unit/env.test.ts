// lib/env.ts (spec 0001: RF-F01 a RF-F03; CT-001 a CT-006; CT-BOOT-002 a CT-BOOT-004).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { AMBIENTE_VALIDO, EXTRAS_DE_PRODUCAO, aplicarAmbiente } from './apoio/ambiente';

vi.mock('server-only', () => ({}));

let modulo: typeof import('@/lib/env');
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  modulo = await import('@/lib/env');
});

describe('lib/env.ts', () => {
  test('.env.example e lib/env.ts listam as mesmas chaves (CT-BOOT-004, CT-001)', () => {
    const exemplo = readFileSync('.env.example', 'utf8')
      .split('\n')
      .map((l) => l.match(/^([A-Z0-9_]+)=/)?.[1])
      .filter(Boolean);
    expect(new Set(exemplo)).toEqual(new Set(modulo.CHAVES_DO_AMBIENTE));
    expect(exemplo.length).toBe(new Set(exemplo).size);
  });

  test('ambiente válido é aceito e converte os booleanos (CT-002)', () => {
    const r = modulo.validarAmbiente(AMBIENTE_VALIDO);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.env.FEEDSM_PERMITE_DEMO).toBe(false);
      expect(r.env.FEEDSM_MANUTENCAO).toBe(false);
      expect(r.env.FEEDSM_LOG_NIVEL).toBe('info');
    }
  });

  test('variável ausente ou vazia: diz o nome e "não definida" (CT-BOOT-002, CT-003)', () => {
    const r = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, FEEDSM_INTEGRACAO_POSTGRES_URL: undefined, FEEDSM_INSTALACAO_SLUG: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.linhas).toContain('  - FEEDSM_INTEGRACAO_POSTGRES_URL: não definida');
      expect(r.linhas).toContain('  - FEEDSM_INSTALACAO_SLUG: não definida');
    }
  });

  test('formato inválido: mensagem sem o valor recebido (CT-BOOT-003, CT-004)', () => {
    const valorSecreto = 'chave-vazada-que-nao-pode-aparecer';
    const r = modulo.validarAmbiente({
      ...AMBIENTE_VALIDO,
      SUPABASE_SECRET_KEY: valorSecreto,
      NEXT_PUBLIC_SUPABASE_URL: 'ftp://SEU-PROJETO.supabase.co',
      FEEDSM_CHAVE_DADOS: Buffer.alloc(16).toString('base64'),
      FEEDSM_PLANO_VERCEL: 'enterprise',
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const texto = r.linhas.join('\n');
      expect(texto).not.toContain(valorSecreto);
      expect(texto).toMatch(/SUPABASE_SECRET_KEY: precisa ser a chave secret/);
      expect(texto).toMatch(/NEXT_PUBLIC_SUPABASE_URL:/);
      expect(texto).toMatch(/FEEDSM_CHAVE_DADOS: precisa ter 32 bytes/);
      expect(texto).toMatch(/FEEDSM_PLANO_VERCEL: precisa ser pro ou hobby/);
    }
  });

  test('número da chave de integrações: inteiro de 1 a 32767, opcional (spec 0014, RF-X10)', () => {
    const ok = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, FEEDSM_VERSAO_CHAVE_INTEGRACOES: '2' });
    expect(ok.ok && ok.env.FEEDSM_VERSAO_CHAVE_INTEGRACOES).toBe(2);
    expect(modulo.validarAmbiente({ ...AMBIENTE_VALIDO, FEEDSM_VERSAO_CHAVE_INTEGRACOES: undefined }).ok).toBe(true);
    for (const ruim of ['0', '32768', '1.5', 'dois']) {
      const r = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, FEEDSM_VERSAO_CHAVE_INTEGRACOES: ruim });
      expect(!r.ok && r.linhas.join('\n')).toMatch(/FEEDSM_VERSAO_CHAVE_INTEGRACOES: precisa ser um inteiro de 1 a 32767/);
    }
  });

  test('Production exige as variáveis "Sim em P" (SD-067, CT-005)', () => {
    const r = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, VERCEL_ENV: 'production' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      for (const nome of ['EMAIL_PROVEDOR_CHAVE_API', 'EMAIL_REMETENTE_PADRAO', 'FEEDSM_ALERTA_OPERADOR_URL', 'ANTIVIRUS_CHAVE_API', 'CRON_SECRET']) {
        expect(r.linhas.some((l) => l.startsWith(`  - ${nome}: não definida`))).toBe(true);
      }
    }
    expect(modulo.validarAmbiente({ ...AMBIENTE_VALIDO, ...EXTRAS_DE_PRODUCAO }).ok).toBe(true);
  });

  test('porta 5432 recusada em Production e Preview, aceita em desenvolvimento (SD-067, CT-006)', () => {
    const direta = 'postgresql://SEU-USUARIO:SUA-SENHA@SEU-HOST:5432/postgres';
    const r = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, ...EXTRAS_DE_PRODUCAO, POSTGRES_URL: direta });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.linhas).toContain('  - POSTGRES_URL: POSTGRES_URL precisa usar o pooler na porta 6543');
    const semPorta = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, VERCEL_ENV: 'preview', FEEDSM_INTEGRACAO_POSTGRES_URL: 'postgresql://SEU-HOST/postgres' });
    expect(semPorta.ok).toBe(false);
    expect(modulo.validarAmbiente({ ...AMBIENTE_VALIDO, POSTGRES_URL: direta }).ok).toBe(true);
  });

  test('antivírus desligado só na demonstração; modo de teste recusado em Production (SD-066)', () => {
    const fora = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, FEEDSM_ANTIVIRUS: 'desligado' });
    expect(fora.ok).toBe(false);
    const demo = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, ...EXTRAS_DE_PRODUCAO, ANTIVIRUS_CHAVE_API: undefined, FEEDSM_PERMITE_DEMO: 'true', FEEDSM_ANTIVIRUS: 'desligado' });
    expect(demo.ok).toBe(true);
    const teste = modulo.validarAmbiente({ ...AMBIENTE_VALIDO, ...EXTRAS_DE_PRODUCAO, FEEDSM_MODO_TESTE: 'true' });
    expect(teste.ok).toBe(false);
  });

  test('NEXT_PUBLIC_ só nas três variáveis públicas (SD-067)', () => {
    const publicas = modulo.CHAVES_DO_AMBIENTE.filter((c) => c.startsWith('NEXT_PUBLIC_'));
    expect(new Set(publicas)).toEqual(new Set(['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SITE_URL']));
  });
});
