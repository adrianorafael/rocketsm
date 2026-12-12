// Ambiente do operador no seed e na conferência (spec 0020, seção 15; R0020-04):
// variável do shell contra o arquivo de --env-file e o ref do projeto. Seção
// 16 (0.19.2): a variável que só o shell tem (R0020-14), NODE_OPTIONS com
// --env-file (PEND-256), o projeto do --projeto (R0020-15) e a guarda de
// import.meta.main (PEND-255).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import {
  arquivosDeAmbiente, divergenciasDoAmbiente, execucaoDireta, linhaDoPostgres, NODE_SEM_SUPORTE, projetoDaUrl, projetoDoPostgres,
  refDoPostgres, refDoSupabase,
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
    expect(divergenciasDoAmbiente(['X', 'Y', 'Z'], ['--env-file=a.env', '--env-file=b.env'], { X: '3', Y: '2' }, ler)).toEqual([]);
    const r = divergenciasDoAmbiente(['X', 'Y'], ['--env-file=a.env', '--env-file=b.env'], { X: '1', Y: '2' }, ler);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/^X: o valor exportado no shell é diferente do arquivo/);
  });

  test('com arquivo lido, a variável que só o shell tem é apontada só pelo nome (R0020-14)', () => {
    const r = divergenciasDoAmbiente(['X', 'Z'], ['--env-file=a.env'], { X: '1', Z: 'do-shell' }, ler);
    expect(r).toEqual(['Z: vem do shell e não está em nenhum arquivo de --env-file; ponha no arquivo e rode com env -i (docs/provisionamento.md)']);
    expect(r.join(' ')).not.toContain('do-shell');
    // Vazia no shell conta como ausente; fora da lista do script, nada.
    expect(divergenciasDoAmbiente(['X', 'Z'], ['--env-file=a.env'], { X: '1', Z: '', W: 'x' }, ler)).toEqual([]);
    // Sem arquivo lido (--env-file-if-exists que não existe, ou nenhum): o shell vale.
    expect(divergenciasDoAmbiente(['Z'], ['--env-file-if-exists=nada.env'], { Z: 'do-shell' }, ler)).toEqual([]);
  });

  test('NODE_OPTIONS com --env-file é recusado (PEND-256)', () => {
    for (const v of ['--env-file=x.env', '--max-old-space-size=100 --env-file-if-exists x.env']) {
      expect(divergenciasDoAmbiente([], [], { NODE_OPTIONS: v })).toEqual([expect.stringMatching(/^NODE_OPTIONS: --env-file fora da linha de comando/)]);
    }
    expect(divergenciasDoAmbiente([], [], { NODE_OPTIONS: '--max-old-space-size=100' })).toEqual([]);
  });

  test('o Node 22.23.5 recusa --env-file em NODE_OPTIONS antes do script (a verificar a cada versão, PEND-256)', () => {
    const r = spawnSync(process.execPath, ['-e', '0'], { env: { NODE_OPTIONS: '--env-file=nada.env' } as unknown as NodeJS.ProcessEnv, encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('is not allowed in NODE_OPTIONS');
  });

  test('variável fora da lista, ausente no processo ou arquivo que não existe: nada', () => {
    expect(divergenciasDoAmbiente(['Y'], ['--env-file=a.env'], { X: '1' }, ler)).toEqual([]);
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

describe('projeto do --projeto (R0020-15)', () => {
  test('o ref de <ref>.supabase.co; fora dessa forma, o host', () => {
    expect(projetoDaUrl('https://abcdef123.supabase.co')).toBe('abcdef123');
    expect(projetoDaUrl('http://127.0.0.1:54321')).toBe('127.0.0.1:54321');
    expect(projetoDaUrl('https://Auth.Empresa.invalid/')).toBe('auth.empresa.invalid');
  });
});

describe('guarda de execução direta (PEND-255)', () => {
  test('import.meta.main que não é booleano recusa; true roda; false (importado, vitest) não roda', () => {
    expect(execucaoDireta(undefined)).toBe('sem_suporte');
    expect(execucaoDireta('true')).toBe('sem_suporte');
    expect(execucaoDireta(true)).toBe('sim');
    expect(execucaoDireta(false)).toBe('nao');
    expect(execucaoDireta(import.meta.main)).toBe('nao');
    expect(NODE_SEM_SUPORTE).toContain('22.18');
  });

  test('o engines pede o Node 22.18 e o .npmrc faz o npm ci recusar Node anterior', () => {
    const pacote = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as { engines: { node: string } };
    expect(pacote.engines.node).toBe('>=22.18.0');
    expect(readFileSync(join(RAIZ, '.npmrc'), 'utf8')).toMatch(/^engine-strict=true$/m);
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
      // R0020-14: o que o arquivo não tem e o shell tem é recusado pelo nome.
      const soShell = rodar(script, { NEXT_PUBLIC_SITE_URL: 'https://feedsm.exemplo.invalid' });
      expect(soShell.status).toBe(1);
      expect(soShell.stderr).toContain('NEXT_PUBLIC_SITE_URL: vem do shell e não está em nenhum arquivo de --env-file');
      expect(soShell.stderr).not.toContain('feedsm.exemplo.invalid');
    });
  }
});
