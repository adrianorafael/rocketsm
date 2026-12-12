// Ambiente do operador no seed e na conferência (spec 0020, seção 15; R0020-04):
// variável do shell contra o arquivo de --env-file e o ref do projeto.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import {
  arquivosDeAmbiente, divergenciasDoAmbiente, linhaDoPostgres, projetoDoPostgres, refDoPostgres, refDoSupabase,
} from '@/scripts/provisionar/ambiente';

const RAIZ = resolve(__dirname, '..', '..');
const PASTA = mkdtempSync(join(tmpdir(), 'feedsm-ambiente-'));
afterAll(() => rmSync(PASTA, { recursive: true, force: true }));

describe('arquivosDeAmbiente', () => {
  test('lê --env-file e --env-file-if-exists nas duas formas, na ordem', () => {
    expect(arquivosDeAmbiente(['--env-file=a.env', '--conditions=x', '--env-file', 'b.env', '--env-file-if-exists=.env.local', '--env-file-if-exists', 'c.env']))
      .toEqual([
        { caminho: 'a.env', seExistir: false },
        { caminho: 'b.env', seExistir: false },
        { caminho: '.env.local', seExistir: true },
        { caminho: 'c.env', seExistir: true },
      ]);
    expect(arquivosDeAmbiente(['--env-file'])).toEqual([]);
  });
});

describe('divergenciasDoAmbiente', () => {
  const ler = (c: string) => ({ 'a.env': 'X=1\nY=2\n', 'b.env': 'X=3\n' } as Record<string, string>)[c] ?? null;

  test('o último arquivo vence o anterior; o shell diferente do arquivo é apontado só pelo nome', () => {
    expect(divergenciasDoAmbiente(['X', 'Y', 'Z'], ['--env-file=a.env', '--env-file=b.env'], { X: '3', Y: '2', Z: '9' }, ler)).toEqual([]);
    const r = divergenciasDoAmbiente(['X', 'Y'], ['--env-file=a.env', '--env-file=b.env'], { X: '1', Y: '2' }, ler);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/^X: o valor exportado no shell é diferente do arquivo/);
  });

  test('variável fora da lista, ausente no processo ou arquivo que não existe: nada', () => {
    expect(divergenciasDoAmbiente(['Y'], ['--env-file=a.env'], { X: 'outro' }, ler)).toEqual([]);
    expect(divergenciasDoAmbiente(['X'], ['--env-file-if-exists=nada.env'], { X: 'qualquer' }, ler)).toEqual([]);
    expect(divergenciasDoAmbiente(['X'], [], { X: 'qualquer' })).toEqual([]);
  });

  test('leitura de verdade: arquivo que não existe não derruba', () => {
    expect(divergenciasDoAmbiente(['X'], [`--env-file-if-exists=${join(PASTA, 'nao-existe.env')}`], { X: '1' })).toEqual([]);
  });
});

describe('ref do projeto', () => {
  test('API do Supabase, conexão direta e usuário do pooler', () => {
    expect(refDoSupabase('https://abcdef123.supabase.co')).toBe('abcdef123');
    expect(refDoSupabase('https://servicos.empresa.invalid')).toBeNull();
    expect(refDoSupabase('não é url')).toBeNull();
    expect(refDoPostgres('postgresql://postgres:s@db.abcdef123.supabase.co:5432/postgres')).toBe('abcdef123'); // scan-secrets:allow (URL fictícia)
    expect(refDoPostgres('postgresql://postgres.abcdef123:s@aws-0-sa-east-1.pooler.supabase.com:6543/postgres')).toBe('abcdef123'); // scan-secrets:allow (URL fictícia)
    expect(refDoPostgres('postgresql://postgres:s@127.0.0.1:54322/postgres')).toBeNull(); // scan-secrets:allow (URL fictícia)
    expect(refDoPostgres('não é url')).toBeNull();
  });

  test('mesmo, diferente ou a verificar; a linha não traz host nem usuário', () => {
    const api = 'https://abcdef123.supabase.co';
    expect(projetoDoPostgres(api, 'postgresql://postgres.abcdef123:s@pooler.supabase.com:6543/postgres')).toBe('mesmo'); // scan-secrets:allow (URL fictícia)
    expect(projetoDoPostgres(api, 'postgresql://postgres.outro999:s@pooler.supabase.com:6543/postgres')).toBe('diferente'); // scan-secrets:allow (URL fictícia)
    expect(projetoDoPostgres(api, 'postgresql://u:s@localhost:5432/postgres')).toBe('a_verificar'); // scan-secrets:allow (URL fictícia)
    for (const r of ['mesmo', 'diferente', 'a_verificar'] as const) {
      const linha = linhaDoPostgres(r, 'POSTGRES_URL');
      expect(linha).toContain('POSTGRES_URL');
      expect(linha).not.toMatch(/supabase\.co|pooler|localhost/);
    }
  });
});

describe('execução direta com --env-file de verdade (CT-H05, R0020-04)', () => {
  const arquivo = join(PASTA, 'operador.env');
  writeFileSync(arquivo, 'FEEDSM_PERMITE_DEMO=false\n');

  function rodar(script: string, env: Record<string, string>) {
    return spawnSync(process.execPath, [`--env-file=${arquivo}`, script], { env: env as unknown as NodeJS.ProcessEnv, encoding: 'utf8', cwd: tmpdir() });
  }

  for (const [nome, script] of [
    ['seed', join(RAIZ, 'scripts', 'seed.ts')],
    ['conferência', join(RAIZ, 'scripts', 'provisionar', 'conferir-instalacao.ts')],
  ] as const) {
    test(`${nome}: o shell com valor diferente do arquivo é recusado pelo nome; sem ele, nada a apontar`, () => {
      const divergente = rodar(script, { FEEDSM_PERMITE_DEMO: 'true' });
      expect(divergente.status).toBe(1);
      expect(divergente.stderr).toContain('FEEDSM_PERMITE_DEMO: o valor exportado no shell é diferente do arquivo de --env-file');
      const limpo = rodar(script, {});
      expect(limpo.status).toBe(1);
      expect(limpo.stderr).not.toContain('exportado no shell');
      expect(limpo.stderr).not.toContain('FEEDSM_PERMITE_DEMO');
    });
  }
});
