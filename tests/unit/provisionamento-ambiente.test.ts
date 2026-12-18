// Ambiente do operador no seed e na conferência (spec 0020, seção 15; R0020-04):
// variável do shell contra o arquivo de --env-file e o ref do projeto. Seção
// 16 (0.19.2): a variável que só o shell tem (R0020-14), NODE_OPTIONS com
// --env-file (PEND-256), o projeto do --projeto (R0020-15) e a guarda de
// import.meta.main (PEND-255). Seção 17: as PG* do postgres.js (CT-H14,
// R0020-19), o portão do projeto (CT-H13, R0020-18) e o engines com as duas
// faixas do import.meta.main (CT-H15, R0020-20).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import {
  arquivosDeAmbiente, divergenciasDoAmbiente, execucaoDireta, hostDoPostgres, lerConfirmacao, linhaDoPostgres, NODE_SEM_SUPORTE,
  portaoDoProjeto, projetoDaUrl, refDoPostgres, refDoSupabase, VARIAVEIS_DO_POSTGRES_JS,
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

  test('a linha do Postgres não traz host nem usuário', () => {
    for (const r of ['mesmo', 'diferente', 'a_verificar', 'host_confirmado'] as const) {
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

describe('portão do projeto (CT-H13, R0020-18)', () => {
  const API = 'https://refa.supabase.co';
  const DIRETA = 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres'; // scan-secrets:allow (URL fictícia)
  const PROPRIO = 'postgresql://u:s@Banco.Empresa.invalid:6000/postgres'; // scan-secrets:allow (URL fictícia)

  test('lerConfirmacao: --projeto e --postgres normalizados; o resto passa adiante', () => {
    expect(lerConfirmacao(['--projeto', ' RefA ', '--link-em', 'x', '--postgres', 'H:1'])).toEqual({
      confirmacao: { projeto: 'refa', postgres: 'h:1' }, outros: ['--link-em', 'x'], problemas: [],
    });
    expect(lerConfirmacao(['--postgres', '--projeto']).problemas).toEqual(['--postgres precisa do host da URL do Postgres', '--projeto precisa do ref do projeto']);
    expect(hostDoPostgres(PROPRIO)).toBe('banco.empresa.invalid:6000');
    expect(hostDoPostgres('não é url')).toBeNull();
  });

  test('domínio próprio no Auth com o Postgres do Supabase: passa só com o host confirmado (R0020-18)', () => {
    const propria = 'https://auth.empresa.invalid';
    const sem = portaoDoProjeto({ projeto: 'auth.empresa.invalid', postgres: null }, propria, DIRETA, 'X', 'a.env');
    expect(sem.ok ? [] : sem.problemas).toEqual([expect.stringMatching(/fora das formas do Supabase .*--postgres <host:porta>/)]);
    expect(portaoDoProjeto({ projeto: 'auth.empresa.invalid', postgres: 'db.refa.supabase.co:5432' }, propria, DIRETA, 'X', 'a.env'))
      .toEqual({ ok: true, projeto: 'host_confirmado' });
  });

  test('ref na URL do Postgres: precisa ser o do --projeto; fora das formas: só com o host confirmado', () => {
    expect(portaoDoProjeto({ projeto: 'refa', postgres: null }, API, DIRETA, 'X', 'a.env')).toEqual({ ok: true, projeto: 'mesmo' });
    expect(portaoDoProjeto({ projeto: 'refa', postgres: 'banco.empresa.invalid:6000' }, API, PROPRIO, 'X', 'a.env')).toEqual({ ok: true, projeto: 'host_confirmado' });
    const sem = portaoDoProjeto({ projeto: 'refa', postgres: null }, API, PROPRIO, 'X', 'a.env');
    expect(sem.ok ? [] : sem.problemas).toEqual([expect.stringMatching(/^X ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase .*--postgres <host:porta>/)]);
    // Sem a porta, não é o host da URL; a mensagem não mostra o esperado.
    const semPorta = portaoDoProjeto({ projeto: 'refa', postgres: 'banco.empresa.invalid' }, API, PROPRIO, 'X', 'a.env');
    expect(semPorta.ok ? [] : semPorta.problemas).toEqual([expect.stringMatching(/^--postgres não é o host da X: confira o a.env/)]);
    expect(semPorta.ok ? '' : semPorta.problemas.join(' ')).not.toContain('6000');
    const errado = portaoDoProjeto({ projeto: 'refb', postgres: null }, API, DIRETA, 'X', 'a.env');
    expect(errado.ok ? [] : errado.problemas).toEqual([
      '--projeto não é o projeto da NEXT_PUBLIC_SUPABASE_URL: confira o a.env contra o inventário da instalação',
    ]);
    const nada = portaoDoProjeto({ projeto: null, postgres: null }, API, DIRETA, 'X', 'a.env');
    expect(nada.ok ? [] : nada.problemas).toEqual([expect.stringMatching(/^--projeto <ref> é obrigatório/)]);
  });
});

describe('PG* do postgres.js (CT-H14, R0020-19)', () => {
  test('a lista é a que o postgres.js instalado lê do ambiente: pelo nome e pelas opções padrão', () => {
    const fonte = readFileSync(join(RAIZ, 'node_modules', 'postgres', 'src', 'index.js'), 'utf8');
    const peloNome = [...fonte.matchAll(/env\.(PG[A-Z_]+)/g)].map((m) => m[1]!);
    // env['PG' + k.toUpperCase()] para cada chave de `defaults`.
    expect(fonte).toContain("env['PG' + k.toUpperCase()]");
    const bloco = /const defaults = \{([\s\S]*?)\n\s*\}/.exec(fonte)?.[1] ?? '';
    const padrao = [...bloco.matchAll(/^\s*([a-z_]+)\s*:/gm)].map((m) => `PG${m[1]!.toUpperCase()}`);
    expect(padrao.length).toBeGreaterThan(5);
    expect([...VARIAVEIS_DO_POSTGRES_JS].sort()).toEqual([...new Set([...peloNome, ...padrao])].sort());
  });

  test('com arquivo lido, PG* só do shell é apontada só pelo nome; no arquivo, vale', () => {
    const ler = (c: string) => (c === 'a.env' ? 'X=1\nPGDATABASE=t\n' : null);
    const r = divergenciasDoAmbiente(['X', ...VARIAVEIS_DO_POSTGRES_JS], ['--env-file=a.env'], { X: '1', PGPORT: '6543', PGDATABASE: 't' }, ler);
    expect(r).toEqual([expect.stringMatching(/^PGPORT: vem do shell e não está em nenhum arquivo de --env-file/)]);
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
    expect(NODE_SEM_SUPORTE).toContain('24.2');
  });

  // CT-H15 (R0020-20): import.meta.main entrou no v22.18.0 e no v24.2.0; o 23 e o 24.0 e 24.1 ficam de fora.
  test('o engines pede o Node 22.18 na linha 22 ou o 24.2 e o .npmrc faz o npm ci recusar o resto (CT-H15)', () => {
    const pacote = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as { engines: { node: string } };
    expect(pacote.engines.node).toBe('^22.18.0 || >=24.2.0');
    const trava = JSON.parse(readFileSync(join(RAIZ, 'package-lock.json'), 'utf8')) as { packages: Record<string, { engines?: { node: string } }> };
    expect(trava.packages['']?.engines?.node).toBe(pacote.engines.node);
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
      // R0020-19: a PG* do shell que completaria a URL também.
      const pg = rodar(script, { PGPORT: '6543' });
      expect(pg.status).toBe(1);
      expect(pg.stderr).toContain('PGPORT: vem do shell e não está em nenhum arquivo de --env-file');
      expect(pg.stderr).not.toContain('6543');
    });
  }
});
