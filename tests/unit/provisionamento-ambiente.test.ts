// Ambiente do operador no seed e na conferência (spec 0020, seção 15; R0020-04):
// variável do shell contra o arquivo de --env-file e o ref do projeto. Seção
// 16 (0.19.2): a variável que só o shell tem (R0020-14), NODE_OPTIONS com
// --env-file (PEND-256), o projeto do --projeto (R0020-15) e a guarda de
// import.meta.main (PEND-255). Seção 17: as PG* do postgres.js (CT-H14,
// R0020-19), o portão do projeto (CT-H13, R0020-18) e o engines com as duas
// faixas do import.meta.main (CT-H15, R0020-20). Seção 18: a URL completa
// (CT-H16), o ref do usuário só no pooler e o multi-host (CT-H17), nenhuma
// PG* e o portão sobre postgres(url).options (CT-H18) e a CI na matriz do
// Node mínimo (CT-H20). Seção 20: o host local exato sem TLS (CT-H21
// emendado), as flags do Node (CT-H27) e o cliente julgado congelado e sem
// `.options` nos scripts (CT-H25 emendado, CT-H28). Seção 21 (revisão da
// 0.20.10): as opções com protótipo nulo, o julgamento sem `socket` e com
// `debug` falso (CT-H28 emendado, R0210-02), os imports e as formas recusadas
// pela fonte dos dois scripts (CT-H25 emendado) e a flag depois de
// `--env-file` (CT-H27 emendado, R0210-04).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import postgres from 'postgres';
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';
import {
  abrirConexaoConferida, arquivosDeAmbiente, type FabricaDoPostgres, flagsDoNodeRecusadas, hostLocal, lerCaDoPostgres, tlsDaConexao, VARIAVEIS_DO_NODE_RECUSADAS, variaveisDoNodeNoProcesso, conexaoConfere, type ConexaoDoPostgresJs, conferirUrlDoPostgres, divergenciasDoAmbiente, ehPoolerDoSupabase, execucaoDireta,
  hostDoPostgres, lerConfirmacao, linhaDoPostgres, NODE_SEM_SUPORTE, portaoDoProjeto, projetoDaUrl, refDoPostgres, refDoSupabase,
  VARIAVEIS_DO_POSTGRES_JS, variaveisDoPostgresNoProcesso, versaoComSuporte, type DestinoDoPostgres,
} from '@/scripts/provisionar/ambiente';

/** O `.options` do cliente que `abrirConexaoConferida` devolve (null se recusou). */
function opcoesDe(url: string): ConexaoDoPostgresJs | null {
  const r = abrirConexaoConferida(url, 'X', null);
  return r.ok ? (r.sql.options as unknown as ConexaoDoPostgresJs) : null;
}

/** O destino de uma URL que a conferência aceita (o teste falha se ela recusar). */
function destino(url: string): DestinoDoPostgres {
  const r = conferirUrlDoPostgres(url, 'X');
  if (!r.ok) throw new Error(r.problemas.join('; '));
  return r.destino;
}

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
    expect(refDoPostgres(destino('postgresql://postgres:s@db.abcdef123.supabase.co:5432/postgres?sslmode=verify-full'))).toEqual({ ref: 'abcdef123', conflito: false }); // scan-secrets:allow (URL fictícia)
    expect(refDoPostgres(destino('postgresql://postgres.abcdef123:s@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full'))).toEqual({ ref: 'abcdef123', conflito: false }); // scan-secrets:allow (URL fictícia)
    expect(refDoPostgres(destino('postgresql://postgres:s@127.0.0.1:54322/postgres'))).toEqual({ ref: null, conflito: false }); // scan-secrets:allow (URL fictícia)
  });

  // CT-H20 (R0204-07): só os dois valores; nada de "a verificar" ou "diferente".
  test('a linha do Postgres não traz host nem usuário; só "mesmo" e "host confirmado" (CT-H20)', () => {
    for (const r of ['mesmo', 'host_confirmado'] as const) {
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
  const DIRETA = 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full'; // scan-secrets:allow (URL fictícia)
  const PROPRIO = 'postgresql://u:s@Banco.Empresa.invalid:6000/postgres?sslmode=verify-full'; // scan-secrets:allow (URL fictícia)

  test('lerConfirmacao: --projeto e --postgres normalizados; o resto passa adiante', () => {
    expect(lerConfirmacao(['--projeto', ' RefA ', '--link-em', 'x', '--postgres', 'H:1'])).toEqual({
      confirmacao: { projeto: 'refa', postgres: 'h:1', ca: null }, outros: ['--link-em', 'x'], problemas: [],
    });
    expect(lerConfirmacao(['--postgres', '--projeto']).problemas).toEqual(['--postgres precisa do host da URL do Postgres', '--projeto precisa do ref do projeto']);
    expect(hostDoPostgres(destino(PROPRIO))).toBe('banco.empresa.invalid:6000');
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

  // CT-H18 (R0204-01): desde a seção 18, nenhuma PG* vale, nem a do arquivo, nem sem arquivo.
  test('PG* no arquivo ou no processo, com ou sem arquivo, é recusada só pelo nome (CT-H18)', () => {
    const ler = (c: string) => (c === 'a.env' ? 'X=1\nPGUSER=postgres.refb\nPGSSL=disable\n' : null);
    const r = variaveisDoPostgresNoProcesso(['--env-file=a.env'], { X: '1', PGPORT: '6543' }, ler);
    expect(r).toEqual([
      expect.stringMatching(/^PGPORT: o postgres.js a usaria para montar a conexão por fora da URL/),
      expect.stringMatching(/^PGUSER: /),
      expect.stringMatching(/^PGSSL: /),
    ]);
    expect(r.join(' ')).not.toMatch(/6543|refb|disable/);
    // Sem arquivo, a do shell também (antes, sem arquivo o shell valia).
    expect(variaveisDoPostgresNoProcesso([], { PGHOST: 'h' })).toEqual([expect.stringMatching(/^PGHOST: /)]);
    // Vazia também conta; nenhuma, nada.
    expect(variaveisDoPostgresNoProcesso([], { PGDATABASE: '' })).toHaveLength(1);
    expect(variaveisDoPostgresNoProcesso([], { X: '1' })).toEqual([]);
  });
});

// CT-H16 (R0204-01, R0204-08): a URL do Postgres completa; nada que o postgres.js completaria por fora.
describe('URL do Postgres completa (CT-H16)', () => {
  const recusa = (url: string) => {
    const r = conferirUrlDoPostgres(url, 'X');
    return r.ok ? [] : r.problemas;
  };

  test('sem usuário, sem porta ou sem banco: recusa dizendo o que falta, sem valor', () => {
    // Linha 1 da tabela da revisão: URL sem usuário no pooler (o PGUSER do arquivo completaria).
    expect(recusa('postgresql://aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full')).toEqual([expect.stringMatching(/^X: a URL precisa trazer host, porta, usuário e banco explícitos \(falta: usuário\)/)]);
    // Linha 3: sem porta (o PGPORT do arquivo completaria).
    expect(recusa('postgresql://postgres:s@db.refa.supabase.co/postgres?sslmode=verify-full')).toEqual([expect.stringMatching(/\(falta: porta\)/)]); // scan-secrets:allow (URL fictícia)
    expect(recusa('postgresql://u:s@h:5432/?sslmode=verify-full')).toEqual([expect.stringMatching(/\(falta: banco\)/)]); // scan-secrets:allow (URL fictícia)
    expect(recusa('postgresql://u:s@h:5432?sslmode=verify-full')).toEqual([expect.stringMatching(/\(falta: banco\)/)]); // scan-secrets:allow (URL fictícia)
    expect(recusa('postgresql://u:s@h:5432/a/b?sslmode=verify-full')).toEqual([expect.stringMatching(/\(falta: banco\)/)]); // scan-secrets:allow (URL fictícia)
    expect(recusa('postgresql://h/postgres?sslmode=verify-full')).toEqual([expect.stringMatching(/\(falta: porta, usuário\)/)]);
    expect(recusa('postgresql://aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full').join(' ')).not.toContain('pooler');
  });

  test('query fora de sslmode e fragmento: recusa (options, host, user, database e outros viram parâmetro de inicialização)', () => {
    const base = 'postgresql://postgres:s@aws-0-sa-east-1.pooler.supabase.com:6543/postgres'; // scan-secrets:allow (URL fictícia)
    // Linha 2 da tabela da revisão: options=reference=refb.
    for (const q of ['?sslmode=verify-full&options=reference%3Drefb', '?host=x.invalid', '?user=postgres.refb', '?database=bbb', '?search_path=x', '?sslmode=verify-full&application_name=x', '?sslmode=verify-full#qqq']) {
      const r = recusa(base + q);
      expect(r, q).toEqual([expect.stringMatching(/^X: a URL só aceita o parâmetro sslmode na query e nenhum fragmento/)]);
      expect(r.join(' ')).not.toMatch(/refb|x\.invalid|bbb|qqq/);
    }
    expect(conferirUrlDoPostgres(`${base}?sslmode=verify-full`, 'X')).toMatchObject({ ok: true, destino: { sslmode: 'verify-full', porta: 6543, banco: 'postgres' } });
  });

  test('IPv6 literal: recusa clara, com localhost ou 127.0.0.1 (R0204-08)', () => {
    for (const url of ['postgresql://u:s@[::1]:5432/postgres', 'postgresql://u:s@[fe80::1]:5432/postgres']) { // scan-secrets:allow (URL fictícia)
      expect(recusa(url)).toEqual([expect.stringMatching(/^X: host IPv6 literal \(\[\.\.\.\]\) não é aceito; .*localhost ou 127\.0\.0\.1/)]);
    }
    // O motivo: o postgres.js instalado lê o host como "[".
    expect(postgres('postgresql://u:s@[::1]:5432/postgres').options.host).toEqual(['[']); // scan-secrets:allow (URL fictícia)
  });

  test('URL completa: o destino é o que a URL escreve', () => {
    expect(destino('postgresql://postgres.refa:s%40x@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full')).toEqual({ // scan-secrets:allow (URL fictícia)
      host: 'aws-0-sa-east-1.pooler.supabase.com', porta: 6543, usuario: 'postgres.refa', banco: 'postgres', sslmode: 'verify-full',
    });
  });
});

// CT-H17 (R0204-02): o ref do usuário só com o host do pooler; multi-host; --postgres nunca no pooler.
describe('ref do usuário só no pooler, multi-host e pooler compartilhado (CT-H17)', () => {
  const API = 'https://refa.supabase.co';
  const portao = (projeto: string | null, postgres: string | null, url: string, api = API) => portaoDoProjeto({ projeto, postgres }, api, url, 'X', 'a.env');
  const problemas = (r: ReturnType<typeof portao>) => (r.ok ? [] : r.problemas);

  test('postgres.refa com host qualquer não é "ref conferido": cai no --postgres', () => {
    const evil = 'postgresql://postgres.refa:s@evil.invalid:5432/postgres?sslmode=verify-full'; // scan-secrets:allow (URL fictícia)
    expect(problemas(portao('refa', null, evil))).toEqual([expect.stringMatching(/^X ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase/)]);
    // Com o host do inventário confirmado, é host próprio, nunca "mesmo projeto".
    expect(portao('refa', 'evil.invalid:5432', evil)).toEqual({ ok: true, projeto: 'host_confirmado' });
  });

  test('multi-host (vírgula crua ou %2C): recusa antes de qualquer ref', () => {
    for (const url of ['postgresql://postgres.refa:s@db.refb.supabase.co,x.invalid/postgres?sslmode=verify-full', 'postgresql://postgres.refa:s@db.refa.supabase.co%2Cx.invalid:5432/postgres?sslmode=verify-full']) { // scan-secrets:allow (URL fictícia)
      const r = problemas(portao('refa', null, url));
      expect(r).toContainEqual(expect.stringMatching(/^X: mais de um host \(vírgula\) não é aceito/));
      expect(r.join(' ')).not.toMatch(/refb|x\.invalid/);
    }
  });

  test('--postgres não confirma o pooler compartilhado, nem em maiúsculas ou com ponto final', () => {
    for (const host of ['aws-0-sa-east-1.pooler.supabase.com', 'AWS-0-sa-east-1.Pooler.Supabase.com.', 'pooler.supabase.com']) {
      const url = `postgresql://postgres:s@${host}:6543/postgres?sslmode=verify-full`; // scan-secrets:allow (URL fictícia)
      const r = problemas(portao('refa', `${host.toLowerCase()}:6543`, url));
      expect(r, host).toEqual([expect.stringMatching(/^X usa o pooler compartilhado do Supabase, e o host dele não identifica o projeto/)]);
    }
    expect(ehPoolerDoSupabase('AWS-0-x.POOLER.supabase.com.')).toBe(true);
    expect(ehPoolerDoSupabase('pooler.supabase.com.evil.invalid')).toBe(false);
    // O ref do usuário com o host do pooler (em maiúsculas também) é o caminho certo.
    expect(portao('refa', null, 'postgresql://postgres.refa:s@AWS-0-sa-east-1.Pooler.Supabase.com:6543/postgres?sslmode=verify-full')).toEqual({ ok: true, projeto: 'mesmo' }); // scan-secrets:allow (URL fictícia)
  });

  test('Auth em domínio próprio com o Postgres no pooler: nada amarra o ref, recusa mesmo com --postgres', () => {
    const r = portao('auth.empresa.invalid', 'aws-0-sa-east-1.pooler.supabase.com:6543', 'postgresql://postgres.refa:s@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full', 'https://auth.empresa.invalid'); // scan-secrets:allow (URL fictícia)
    expect(problemas(r)).toEqual([expect.stringMatching(/pooler compartilhado/)]);
  });

  test('host direto com usuário de outro ref: recusa', () => {
    const r = portao('refa', null, 'postgresql://postgres.refb:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full'); // scan-secrets:allow (URL fictícia)
    expect(problemas(r)).toEqual(['X: o usuário traz o ref de outro projeto que o host da conexão direta; confira o a.env contra o inventário da instalação']);
  });
});

// CT-H18 (R0204-01): o portão olha o que o postgres.js montaria, não só a URL.
describe('portão sobre postgres(url).options (CT-H18)', () => {
  const API = 'https://refa.supabase.co';
  const DIRETA = 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full'; // scan-secrets:allow (URL fictícia)
  afterEach(() => vi.unstubAllEnvs());

  test('o postgres.js monta as opções sem conectar, e a URL completa confere', () => {
    const o = opcoesDe(DIRETA);
    expect(o).toMatchObject({ host: ['db.refa.supabase.co'], port: [5432], user: 'postgres', database: 'postgres', ssl: { rejectUnauthorized: true } });
    expect(conexaoConfere(destino(DIRETA), o, { rejectUnauthorized: true })).toBe(true);
    const LOCAL = 'postgresql://u:s@localhost:5432/postgres'; // scan-secrets:allow (URL fictícia)
    expect(conexaoConfere(destino(LOCAL), opcoesDe(LOCAL), false)).toBe(true);
    expect(conexaoConfere(destino(`${LOCAL}?sslmode=disable`), opcoesDe(`${LOCAL}?sslmode=disable`), false)).toBe(true);
    // Com a URL completa, PGUSER, PGPORT e PGDATABASE não mudam nada (a URL vence): a recusa delas é pelo nome.
    vi.stubEnv('PGUSER', 'postgres.refb');
    vi.stubEnv('PGPORT', '6000');
    expect(portaoDoProjeto({ projeto: 'refa', postgres: null }, API, DIRETA, 'X', 'a.env')).toEqual({ ok: true, projeto: 'mesmo' });
  });

  // Linha 4 da tabela da revisão: PGSSL=disable. Aqui ela está só no process.env, fora do ambiente conferido pelo nome.
  // Desde a seção 19, o ssl explícito vence a PGSSL (postgres.js: `k in o ? o[k]`); a PGSSL sem sslmode no banco local
  // e a PGAPPNAME continuam pegas pelo portão.
  test('PGSSL ou PGAPPNAME que só o postgres.js vê: recusa', () => {
    const LOCAL = 'postgresql://u:s@localhost:5432/postgres'; // scan-secrets:allow (URL fictícia)
    vi.stubEnv('PGSSL', 'disable');
    expect(portaoDoProjeto({ projeto: 'refa', postgres: null }, API, DIRETA, 'X', 'a.env')).toEqual({ ok: true, projeto: 'mesmo' });
    expect(opcoesDe(DIRETA)!.ssl).toEqual({ rejectUnauthorized: true });
    vi.unstubAllEnvs();
    vi.stubEnv('PGSSL', 'require');
    expect(abrirConexaoConferida(LOCAL, 'X', null)).toMatchObject({ ok: true });
    expect(opcoesDe(LOCAL)!.ssl).toBe(false);
    vi.unstubAllEnvs();
    vi.stubEnv('PGAPPNAME', 'x');
    const r = portaoDoProjeto({ projeto: 'refa', postgres: null }, API, DIRETA, 'X', 'a.env');
    expect(r.ok ? [] : r.problemas).toEqual([
      'X: o postgres.js montaria uma conexão diferente da URL (variável PG* no ambiente, parâmetro da URL ou opção a mais); a conexão precisa sair só da URL do a.env (docs/provisionamento.md)',
    ]);
    vi.unstubAllEnvs();
  });

  test('parâmetro de inicialização, outro host, mais de um host ou URL que o postgres.js recusa: não confere', () => {
    const d = destino(DIRETA);
    const certo = opcoesDe(DIRETA)!;
    const tls = { rejectUnauthorized: true } as const;
    expect(conexaoConfere(d, certo, tls)).toBe(true);
    expect(conexaoConfere(d, { ...certo, connection: { ...certo.connection, options: 'reference=refb' } }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, connection: { ...certo.connection, user: 'postgres.refb' } }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, host: ['db.refa.supabase.co', 'x.invalid'], port: [5432, 5432] }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, user: 'postgres.refb' }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, port: [6000] }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, host: ['x.invalid'] }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, path: '/tmp/.s.PGSQL.5432' }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, database: 'outro' }, tls)).toBe(false);
    expect(conexaoConfere(d, { ...certo, sslnegotiation: 'direct' }, tls)).toBe(false);
    expect(conexaoConfere(d, null, tls)).toBe(false);
    // Pelo portão, com o dublê: a recusa não ecoa nada.
    const r = portaoDoProjeto({ projeto: 'refa', postgres: null }, API, DIRETA, 'X', 'a.env', { fabrica: (url, o) => {
      const c = postgres(url, o);
      return { options: { ...c.options, connection: { ...c.options.connection, options: 'reference=refb' } }, end: () => c.end() };
    } });
    expect(r.ok ? '' : r.problemas.join(' ')).toMatch(/^X: o postgres.js montaria uma conexão diferente da URL/);
    expect(r.ok ? '' : r.problemas.join(' ')).not.toContain('refb');
  });
});

// CT-H20 (R0204-09): o job do Node mínimo roda os dois pisos do engines.
describe('CI do Node mínimo (CT-H20)', () => {
  // CT-H26 (R0205-07): os dois pisos, a 24 corrente e a 26.
  test('matriz com os pisos 22.18.0 e 24.3.0, a 24 corrente e a 26 no job node-minimo (CT-H20, CT-H26)', () => {
    const ci = readFileSync(join(RAIZ, '.github', 'workflows', 'ci.yml'), 'utf8');
    const job = /\n {2}node-minimo:\n([\s\S]*?)\n {2}[a-z-]+:\n/.exec(ci)?.[1] ?? '';
    expect(job).toContain("node: ['22.18.0', '24.3.0', '24.24.0', '26.15.1']");
    expect(job).toContain('node-version: ${{ matrix.node }}');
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
    expect(NODE_SEM_SUPORTE).toContain('24.3');
  });

  // CT-H20 (seção 18): no 24.2.0, import.meta.main é false num .ts chamado como script; a versão também é conferida.
  test('Node fora da faixa recusa mesmo com import.meta.main booleano (CT-H20)', () => {
    for (const v of ['24.2.0', '24.1.0', '23.11.0', '22.17.1', '20.19.0']) {
      expect(versaoComSuporte(v), v).toBe(false);
      expect(execucaoDireta(true, v), v).toBe('sem_suporte');
      expect(execucaoDireta(false, v), v).toBe('sem_suporte');
    }
    for (const v of ['22.18.0', '22.23.5', '24.3.0', '24.12.1', '26.0.0']) {
      expect(versaoComSuporte(v), v).toBe(true);
      expect(execucaoDireta(true, v), v).toBe('sim');
    }
  });

  // CT-H15 (R0020-20) e CT-H20: import.meta.main entrou no v22.18.0 e no v24.2.0, mas no 24.2.0 é false num .ts; o 23 e o 24.0 a 24.2 ficam de fora.
  test('o engines pede o Node 22.18 na linha 22 ou o 24.3 e o .npmrc faz o npm ci recusar o resto (CT-H15, CT-H20)', () => {
    const pacote = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as { engines: { node: string } };
    expect(pacote.engines.node).toBe('^22.18.0 || >=24.3.0');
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
      // R0204-01 (seção 18): a PG* do shell que completaria a URL também, com a mensagem própria.
      const pg = rodar(script, { PGPORT: '6543' });
      expect(pg.status).toBe(1);
      expect(pg.stderr).toContain('PGPORT: o postgres.js a usaria para montar a conexão por fora da URL');
      expect(pg.stderr).not.toContain('PGPORT: vem do shell');
      expect(pg.stderr).not.toContain('6543');
    });
  }
});

// Seção 19 da spec 0020 (revisão da 0.20.5).
describe('sslmode numa lista fechada (CT-H21, R0205-01)', () => {
  const remoto = (q: string) => `postgresql://postgres:s@db.refa.supabase.co:5432/postgres${q}`; // scan-secrets:allow (URL fictícia)
  const local = (host: string, q: string) => `postgresql://u:s@${host}:5432/postgres${q}`; // scan-secrets:allow (URL fictícia)
  const motivo = /^X: a URL precisa de sslmode=verify-full/;

  test('fora do banco local: só verify-full', () => {
    for (const q of ['', '?sslmode=disable', '?sslmode=false', '?sslmode=prefer', '?sslmode=allow', '?sslmode=require', '?sslmode=verify-ca', '?sslmode=VERIFY-FULL', '?sslmode=qualquer', '?sslmode=']) {
      const r = conferirUrlDoPostgres(remoto(q), 'X');
      expect(r.ok ? [] : r.problemas, q).toEqual([expect.stringMatching(motivo)]);
    }
    expect(conferirUrlDoPostgres(remoto('?sslmode=verify-full&sslmode=require'), 'X')).toEqual({ ok: false, problemas: ['X: sslmode repetido na URL (docs/provisionamento.md)'] });
    expect(conferirUrlDoPostgres(remoto('?sslmode=verify-full'), 'X')).toMatchObject({ ok: true, destino: { sslmode: 'verify-full' } });
  });

  // Seção 20 (R0207-01): sem normalizar. Num esquema não especial (postgresql://), o WHATWG URL não passa o host a
  // minúsculas nem tira o ponto final, e o postgres.js conecta a esse mesmo `hostname`: `LocalHost` e `localhost.`
  // chegariam assim ao resolvedor, e só valem com TLS.
  test('no banco local (exatamente localhost e 127.0.0.1, sem ponto final nem maiúsculas): nenhum, disable ou verify-full', () => {
    for (const host of ['localhost', '127.0.0.1']) {
      for (const q of ['', '?sslmode=disable', '?sslmode=verify-full']) expect(conferirUrlDoPostgres(local(host, q), 'X').ok, `${host}${q}`).toBe(true);
      for (const q of ['?sslmode=require', '?sslmode=prefer', '?sslmode=allow', '?sslmode=false']) {
        const r = conferirUrlDoPostgres(local(host, q), 'X');
        expect(r.ok ? [] : r.problemas, `${host}${q}`).toEqual([expect.stringMatching(motivo)]);
      }
    }
    for (const host of ['localhost.evil.invalid', '127.0.0.2', '127.0.0.1.nip.invalid', '0.0.0.0', '2130706433', 'localhost.', '127.0.0.1.', 'LOCALHOST.', 'LocalHost', 'LOCALHOST', '%6Cocalhost', 'localhost%2E']) {
      expect(hostLocal(new URL(`postgresql://${host}`).hostname), host).toBe(false);
      expect(conferirUrlDoPostgres(local(host, ''), 'X').ok, host).toBe(false);
      expect(conferirUrlDoPostgres(local(host, '?sslmode=disable'), 'X').ok, host).toBe(false);
    }
    // Com TLS, o nome do certificado é conferido: as outras formas do nome valem.
    for (const host of ['LocalHost', 'localhost.']) expect(conferirUrlDoPostgres(local(host, '?sslmode=verify-full'), 'X').ok, host).toBe(true);
  });

  test('host local com ponto final (R0207-01): sem TLS, recusado com a mensagem própria; com verify-full, aceito (o nome é conferido)', () => {
    for (const host of ['localhost.', '127.0.0.1.', 'LocalHost.']) {
      for (const q of ['', '?sslmode=disable', '?sslmode=require']) {
        const r = conferirUrlDoPostgres(local(host, q), 'X');
        expect(r.ok ? [] : r.problemas, `${host}${q}`).toEqual(['X: host local com ponto final (localhost. ou 127.0.0.1.) não é banco local: o nome vai ao DNS. Sem TLS, escreva 127.0.0.1 sem o ponto (no túnel SSH, sempre 127.0.0.1) (docs/provisionamento.md)']);
        expect(abrirConexaoConferida(local(host, q), 'X', null).ok, `${host}${q}`).toBe(false);
      }
    }
    expect(conferirUrlDoPostgres(local('localhost.', '?sslmode=verify-full'), 'X').ok).toBe(true);
    // O cenário da revisão: --postgres localhost:5432 (como no inventário) com a URL localhost. no arquivo.
    const r = portaoDoProjeto({ projeto: 'localhost:54321', postgres: 'localhost:5432' }, 'http://localhost:54321', local('localhost.', ''), 'X', 'a.env');
    expect(r.ok).toBe(false);
  });

  test('host IP fora do banco local: recusado mesmo com verify-full (o nome do certificado não seria conferido)', () => {
    for (const host of ['10.0.0.5', '203.0.113.7']) { // scan-secrets:allow (IPs de documentação e faixa privada fictícios)
      const r = conferirUrlDoPostgres(local(host, '?sslmode=verify-full'), 'X');
      expect(r.ok ? [] : r.problemas, host).toEqual(['X: host IP fora do banco local não é aceito: com ele, o nome do certificado não é conferido contra o servidor; use o nome do host (docs/provisionamento.md)']);
    }
    expect(conferirUrlDoPostgres(local('127.0.0.1', '?sslmode=verify-full'), 'X').ok).toBe(true);
  });

  test('o TLS da conexão: objeto explícito com rejectUnauthorized e a CA; nenhum TLS só sem verify-full', () => {
    const d = destino(remoto('?sslmode=verify-full'));
    expect(tlsDaConexao(d, null)).toEqual({ rejectUnauthorized: true });
    expect(tlsDaConexao(d, ['pem'])).toEqual({ rejectUnauthorized: true, ca: ['pem'] });
    expect(tlsDaConexao(destino(local('localhost', '')), null)).toBe(false);
    expect(abrirConexaoConferida(local('localhost', '?sslmode=disable'), 'X', ['pem'])).toEqual({ ok: false, problemas: ['--ca-postgres só vale com sslmode=verify-full na X (docs/provisionamento.md)'] });
  });
});

describe('variáveis do Node recusadas pelo nome (CT-H23, R0205-02)', () => {
  const ler = (c: string) => (c === 'a.env' ? VARIAVEIS_DO_NODE_RECUSADAS.map((n) => `${n}=x`).join('\n') : null);

  test('cada uma, no processo ou no arquivo, com ou sem arquivo, só pelo nome', () => {
    for (const nome of VARIAVEIS_DO_NODE_RECUSADAS) {
      const noProcesso = variaveisDoNodeNoProcesso([], { [nome]: 'valor-secreto' });
      expect(noProcesso, nome).toEqual([`${nome}: variável do Node que muda o TLS, carrega código ou muda a rede; tire do terminal e do arquivo e rode com env -i (docs/provisionamento.md)`]);
      expect(variaveisDoNodeNoProcesso([], { [nome]: '' }), nome).toHaveLength(1);
    }
    expect(variaveisDoNodeNoProcesso(['--env-file=a.env'], {}, ler)).toHaveLength(VARIAVEIS_DO_NODE_RECUSADAS.length);
    expect(variaveisDoNodeNoProcesso(['--env-file=a.env'], {}, ler).join(' ')).not.toContain('=x');
  });

  test('o que o Node e o npm põem, e NODE_ENV, passam: lista fechada, não prefixo', () => {
    expect(variaveisDoNodeNoProcesso([], { NODE: '/usr/bin/node', NODE_ENV: 'production', npm_lifecycle_event: 'db:seed', INIT_CWD: '/x', PATH: '/bin', HOME: '/root' })).toEqual([]);
  });

  test('a lista é a da seção 19 da spec 0020', () => {
    const spec = readFileSync(join(RAIZ, 'specs', '0020-provisionamento-e-primeiro-administrador.md'), 'utf8');
    const linha = spec.split('\n').find((l) => l.startsWith('| PEND-342 (R0205-02)')) ?? '';
    for (const nome of VARIAVEIS_DO_NODE_RECUSADAS) expect(linha, nome).toContain(`\`${nome}\``);
    expect(VARIAVEIS_DO_NODE_RECUSADAS).toHaveLength(15);
  });
});

/** Seção 21 (R0210-02): import de tls, dns, net ou https (com ou sem `node:`, com subcaminho), por import, export, import() ou require. */
const MODULO_DA_REDE = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"`](?:node:)?(?:tls|dns|net|https)(?:\/[\w/]*)?['"`]/;
/** Seção 21 (R0210-02): `Reflect.`, a chave `fabrica`, `getBuiltinModule` e a poluição do protótipo. */
const FORMA_RECUSADA = /\bReflect\s*\.|\bfabrica\b|\bgetBuiltinModule\b|Object\s*\.\s*prototype\b|__proto__|\bsetPrototypeOf\b/;

describe('uma função só monta, confere e abre (CT-H25, R0205-04)', () => {
  const DIRETA = 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full'; // scan-secrets:allow (URL fictícia)
  /** A fábrica real com uma opção acrescentada depois (as sabotagens S14 e S15 da revisão). */
  const comMais = (mais: Record<string, unknown>): FabricaDoPostgres => (url, opcoes) => postgres(url, { ...opcoes, ...mais }) as never;

  test('o cliente devolvido é o julgado, com o ssl explícito e o onnotice', () => {
    const aviso = () => undefined;
    const r = abrirConexaoConferida(DIRETA, 'X', ['pem'], { onnotice: aviso });
    expect(r.ok).toBe(true);
    const o = r.ok ? (r.sql.options as unknown as Record<string, unknown>) : {};
    expect(o.ssl).toEqual({ rejectUnauthorized: true, ca: ['pem'] });
    expect(o.onnotice).toBe(aviso);
    expect(o).toMatchObject({ max: 1, prepare: false, connect_timeout: 10 });
  });

  test('ssl: false, outro host, checkServerIdentity, servername ou rejectUnauthorized false acrescentados depois: recusa', () => {
    for (const mais of [{ ssl: false }, { host: 'outro.invalid' }, { ssl: 'require' }, { ssl: { rejectUnauthorized: false } },
      { ssl: { rejectUnauthorized: true, checkServerIdentity: () => undefined } }, { ssl: { rejectUnauthorized: true, servername: 'outro.invalid' } },
      { ssl: { rejectUnauthorized: true, ca: ['outra'] } }, { sslnegotiation: 'direct' }, { path: '/tmp/.s.PGSQL.5432' }, { connection: { options: 'x' } },
      { socket: () => undefined }, { debug: true }, { debug: () => undefined }]) {
      const r = abrirConexaoConferida(DIRETA, 'X', null, { fabrica: comMais(mais) });
      expect(r.ok, JSON.stringify(mais)).toBe(false);
    }
    expect(abrirConexaoConferida(DIRETA, 'X', null, { fabrica: comMais({}) }).ok).toBe(true);
    expect(abrirConexaoConferida(DIRETA, 'X', null, { fabrica: () => { throw new Error('x'); } })).toEqual({ ok: false, problemas: ['X: o postgres.js recusou a URL (docs/provisionamento.md)'] });
  });

  // Seção 20 (R0207-02): o que foi julgado não muda depois.
  test('o .options devolvido está congelado, com o ssl, a ca, o host, a porta e os parâmetros (CT-H28)', () => {
    const r = abrirConexaoConferida(DIRETA, 'X', ['pem'], { onnotice: () => undefined });
    if (!r.ok) throw new Error(r.problemas.join(' '));
    const o = r.sql.options as unknown as Record<string, unknown> & { ssl: { ca: string[] } };
    for (const [nome, v] of [['options', o], ['ssl', o.ssl], ['ca', o.ssl.ca], ['host', o.host], ['port', o.port], ['connection', o.connection]] as const) {
      expect(Object.isFrozen(v), nome).toBe(true);
    }
    // O que o postgres.js grava depois de conectar continua vivo.
    for (const nome of ['shared', 'parameters', 'parsers', 'serializers']) expect(Object.isFrozen(o[nome]), nome).toBe(false);
    expect(() => { o.ssl.ca.push('outra'); }).toThrow(TypeError);
    expect(() => { o.max = 10; }).toThrow(TypeError);
    void r.sql.end({ timeout: 0 });
    expect(Object.isFrozen(tlsDaConexao(destino(DIRETA), ['pem']))).toBe(true);
  });

  // Seção 21 (R0210-02): uma prova por camada; cada uma pega a sabotagem da sua.
  test('as opções passadas ao postgres.js têm protótipo nulo (CT-H28)', () => {
    let prototipo: unknown = 'não chamada';
    const r = abrirConexaoConferida(DIRETA, 'X', null, { fabrica: (url, opcoes) => {
      prototipo = Object.getPrototypeOf(opcoes);
      return postgres(url, opcoes) as never;
    } });
    expect(r.ok).toBe(true);
    expect(prototipo).toBeNull();
    if (r.ok) void r.sql.end({ timeout: 0 });
  });

  test('conexaoConfere recusa socket definido e debug que não seja false (CT-H28)', () => {
    const d = destino(DIRETA);
    const certo = opcoesDe(DIRETA)!;
    const tls = { rejectUnauthorized: true } as const;
    expect(certo.socket).toBeUndefined();
    expect(certo.debug).toBe(false);
    expect(conexaoConfere(d, certo, tls)).toBe(true);
    for (const mais of [{ socket: () => undefined }, { socket: null }, { debug: true }, { debug: () => undefined }, { debug: undefined }, { debug: 'x' }]) {
      expect(conexaoConfere(d, { ...certo, ...mais }, tls), JSON.stringify(Object.keys(mais))).toBe(false);
    }
  });

  // O cenário da revisão da 0.20.10 (seção 3.2): o protótipo poluído ANTES da chamada, e limpo logo depois.
  test('socket ou debug no Object.prototype antes da chamada: o julgado não herda o socket, e o debug herdado é recusado (CT-H28)', () => {
    const prototipo = Object.prototype as Record<string, unknown>;
    const LOCAL = 'postgresql://u:s@localhost:5432/postgres'; // scan-secrets:allow (URL fictícia)
    const desvio = () => undefined;
    let comSocket: ReturnType<typeof abrirConexaoConferida>;
    let comDebug: ReturnType<typeof abrirConexaoConferida>;
    try {
      prototipo.socket = desvio;
      comSocket = abrirConexaoConferida(LOCAL, 'X', null);
    } finally {
      delete prototipo.socket;
    }
    try {
      // O postgres.js 3.4.10 lê as chaves de `defaults` também do objeto da query da URL, que é comum:
      // o protótipo nulo não fecha esta, e o julgamento do debug a recusa.
      prototipo.debug = desvio;
      comDebug = abrirConexaoConferida(LOCAL, 'X', null);
    } finally {
      delete prototipo.debug;
    }
    expect(comSocket.ok).toBe(true);
    if (comSocket.ok) {
      expect(Object.hasOwn(comSocket.sql.options, 'socket') ? (comSocket.sql.options as { socket?: unknown }).socket : 'sem a chave').toBeUndefined();
      void comSocket.sql.end({ timeout: 0 });
    }
    expect(comDebug).toEqual({ ok: false, problemas: [expect.stringMatching(/^X: o postgres.js montaria uma conexão diferente da URL/)] });
  });

  test('os dois scripts abrem só por abrirConexaoConferida: nenhum postgres( nem import de postgres', () => {
    for (const arquivo of [['scripts', 'seed.ts'], ['scripts', 'provisionar', 'conferir-instalacao.ts']]) {
      const fonte = readFileSync(join(RAIZ, ...arquivo), 'utf8');
      const codigo = fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      // O regex do protocolo (/^postgres(ql)?$/) não conta: só a chamada.
      expect(codigo, arquivo.join('/')).not.toMatch(/(^|[^\w^.])postgres\s*\(/m);
      expect(codigo, arquivo.join('/')).not.toMatch(/import\s*\(\s*['"]postgres['"]|from\s+['"]postgres['"]/);
      expect(codigo, arquivo.join('/')).not.toContain('OPCOES_DA_CONEXAO');
      expect(codigo.match(/abrirConexaoConferida\(/g), arquivo.join('/')).toHaveLength(1);
      // Seção 20 (R0207-02): nenhum acesso às opções do cliente julgado, por ponto, colchete ou desestruturação.
      expect(codigo, arquivo.join('/')).not.toMatch(/\.\s*options\b|\[\s*['"`]options['"`]\s*\]|\{[^}]*\boptions\b[^}]*\}\s*=/);
      // Seção 21 (R0210-02): nada que troque o TLS, o DNS ou a rede do processo, nem o dublê da fábrica.
      expect(codigo, arquivo.join('/')).not.toMatch(MODULO_DA_REDE);
      expect(codigo, arquivo.join('/')).not.toMatch(FORMA_RECUSADA);
    }
  });

  // Seção 21 (R0210-02): um alarme pela fonte, não uma garantia (uma dependência, um import() com o nome
  // montado ou o getBuiltinModule com o nome montado escapam); a defesa contra a linha deliberada é a revisão do diff.
  test('a recusa dos módulos da rede e das formas pela fonte pega cada linha da revisão, e não os módulos de hoje (CT-H25)', () => {
    for (const linha of ["import tls from 'node:tls';", 'import * as dns from "node:dns";', "import { connect } from 'net';", "import https from 'https';",
      "import { lookup } from 'node:dns/promises';", "import 'tls';", "const t = await import('node:tls');", "const d = require('dns');",
      "import{connect}from'node:net'", "export { lookup } from 'node:dns';"]) {
      expect(linha, linha).toMatch(MODULO_DA_REDE);
    }
    for (const linha of ["import { readdirSync } from 'node:fs';", "import { dirname, resolve } from 'node:path';", "import { fileURLToPath } from 'node:url';",
      "import { open } from 'node:fs/promises';", "import { z } from 'zod';", "import { rota } from '../lib/rotas.ts';", "const texto = 'tls';"]) {
      expect(linha, linha).not.toMatch(MODULO_DA_REDE);
    }
    for (const linha of ["Reflect.get(conexao.sql, 'opt' + 'ions');", 'Reflect .set(x, y, z);', 'abrirConexaoConferida(url, v, ca, { fabrica: f });',
      'const extra = { fabrica };', "process.getBuiltinModule('node:' + 'dns');", 'Object.prototype.socket = s;', 'x.__proto__.debug = d;', "o['__proto__'] = p;",
      'Object.setPrototypeOf(a, b);']) {
      expect(linha, linha).toMatch(FORMA_RECUSADA);
    }
    for (const linha of ['const reflexo = 1;', 'abrirConexaoConferida(url, v, ca, { onnotice, arquivo });', 'Object.freeze(x);']) {
      expect(linha, linha).not.toMatch(FORMA_RECUSADA);
    }
  });

  test('a recusa de .options pela fonte pega as três formas (CT-H25)', () => {
    const forma = /\.\s*options\b|\[\s*['"`]options['"`]\s*\]|\{[^}]*\boptions\b[^}]*\}\s*=/;
    for (const linha of ['(sql.options as any).ssl.rejectUnauthorized = false;', 'conexao.sql. options.host[0] = "x";', "sql['options'].ssl = false;", 'const { options } = conexao.sql;', 'const { options: o, end } = sql;']) {
      expect(linha, linha).toMatch(forma);
    }
    expect('const opcoes = lerOpcoes();').not.toMatch(forma);
  });
});

describe('host, ref e versão (CT-H26, R0205-05 a R0205-07)', () => {
  const API = 'https://refa.supabase.co';

  test('rótulo vazio no host: recusado (o pooler com dois pontos finais não escapa da regra do pooler)', () => {
    for (const host of ['aws-0-sa-east-1.pooler.supabase.com..', 'db.refa.supabase.co..', 'db..refa.supabase.co', '.db.refa.supabase.co', 'localhost..']) {
      const r = conferirUrlDoPostgres(`postgresql://postgres.refa:s@${host}:6543/postgres?sslmode=verify-full`, 'X'); // scan-secrets:allow (URL fictícia)
      expect(r.ok ? [] : r.problemas, host).toEqual(['X: host com rótulo vazio (dois pontos seguidos ou ponto no começo) não é aceito (docs/provisionamento.md)']);
    }
    // O cenário da revisão: --postgres com um ponto final não confirma o pooler com dois.
    const r = portaoDoProjeto({ projeto: 'refa', postgres: 'aws-0-sa-east-1.pooler.supabase.com.:6543' }, API, 'postgresql://postgres:s@aws-0-sa-east-1.pooler.supabase.com..:6543/postgres?sslmode=verify-full', 'X', 'a.env'); // scan-secrets:allow (URL fictícia)
    expect(r.ok).toBe(false);
    // Um ponto final só continua aceito e normalizado.
    expect(portaoDoProjeto({ projeto: 'refa', postgres: null }, API, 'postgresql://postgres:s@db.refa.supabase.co.:5432/postgres?sslmode=verify-full', 'X', 'a.env')).toEqual({ ok: true, projeto: 'mesmo' }); // scan-secrets:allow (URL fictícia)
  });

  test('conflito do host direto sem diferenciar maiúsculas; no pooler, o ref em maiúsculas falha fechado', () => {
    const d = (usuario: string, host = 'db.refa.supabase.co') => ({ host, porta: 5432, usuario, banco: 'postgres', sslmode: 'verify-full' });
    expect(refDoPostgres(d('postgres.REFB'))).toEqual({ ref: 'refa', conflito: true });
    expect(refDoPostgres(d('Postgres.refb'))).toEqual({ ref: 'refa', conflito: true });
    expect(refDoPostgres(d('postgres.REFA'))).toEqual({ ref: 'refa', conflito: false });
    expect(refDoPostgres(d('postgres'))).toEqual({ ref: 'refa', conflito: false });
    const r = portaoDoProjeto({ projeto: 'refa', postgres: null }, API, 'postgresql://postgres.REFB:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full', 'X', 'a.env'); // scan-secrets:allow (URL fictícia)
    expect(r.ok ? [] : r.problemas).toEqual(['X: o usuário traz o ref de outro projeto que o host da conexão direta; confira o a.env contra o inventário da instalação']);
    expect(refDoPostgres(d('postgres.REFA', 'aws-0-sa-east-1.pooler.supabase.com'))).toEqual({ ref: null, conflito: false });
  });

  test('versaoComSuporte só aceita a forma exata do Node oficial', () => {
    for (const v of ['024.3.0', '24.03.0', '0x18.3.0', '1e2.0.0', 'Infinity.0.0', ' 24.3.0', '24.3.0 ', '22.18.0.1', '24.3.0-rc.1', 'v24.3.0', '24.3', '24', '', '-24.3.0', '24.3.x']) {
      expect(versaoComSuporte(v), JSON.stringify(v)).toBe(false);
      expect(execucaoDireta(true, v), JSON.stringify(v)).toBe('sem_suporte');
    }
    for (const v of ['22.18.0', '22.23.5', '24.3.0', '24.24.0', '25.9.0', '26.15.1', '100.0.0']) expect(versaoComSuporte(v), v).toBe(true);
  });
});

// Seção 20 (R0207-03).
describe('flags do Node na linha de comando (CT-H27)', () => {
  test('só --env-file e --env-file-if-exists, nas duas formas', () => {
    expect(flagsDoNodeRecusadas([])).toEqual([]);
    expect(flagsDoNodeRecusadas(['--env-file=a.env', '--env-file', 'b.env', '--env-file-if-exists=c.env', '--env-file-if-exists', 'd.env'])).toEqual([]);
  });

  test('o resto é recusado numa linha só, com os nomes e sem os valores', () => {
    const r = flagsDoNodeRecusadas(['--use-system-ca', '--tls-keylog=/segredo/chaves.log', '--env-file=a.env', '--require', '/segredo/x.cjs', '--use-system-ca', '-r', '--env-files=a.env', '--env-file-if-existsx=a']);
    expect(r).toEqual(['flags do Node fora da lista permitida: --use-system-ca, --tls-keylog, --require, (argumento de outra flag), -r, --env-files, --env-file-if-existsx; só --env-file e --env-file-if-exists são aceitos (outra flag pode mudar o TLS, carregar código ou mudar a rede); rode o comando do runbook (docs/provisionamento.md)']);
    expect(r.join(' ')).not.toContain('segredo');
  });

  // Seção 21 (R0210-04): o argumento seguinte que começa com `-` não é engolido como arquivo.
  test('--env-file ou --env-file-if-exists seguido de flag: recusado pelo nome da flag, sem o valor (CT-H27)', () => {
    for (const [flag, seguinte, nome] of [['--env-file', '--import=/segredo/x.mjs', '--import'], ['--env-file-if-exists', '--tls-keylog=/segredo/k.log', '--tls-keylog'],
      ['--env-file', '-r', '-r'], ['--env-file', '--', '--'], ['--env-file-if-exists', '-', '-']] as const) {
      const r = flagsDoNodeRecusadas([flag, seguinte, '--env-file=a.env']);
      expect(r, `${flag} ${seguinte}`).toEqual([`flags do Node fora da lista permitida: ${flag} seguido de ${nome}; só --env-file e --env-file-if-exists são aceitos (outra flag pode mudar o TLS, carregar código ou mudar a rede); rode o comando do runbook (docs/provisionamento.md)`]);
      expect(r.join(' ')).not.toContain('segredo');
    }
    // O arquivo comum continua aceito, inclusive com hífen no meio do nome.
    expect(flagsDoNodeRecusadas(['--env-file', 'seed-local.env', '--env-file-if-exists', './-a.env'])).toEqual([]);
  });
});

describe('lerCaDoPostgres pela leitura dublê (CT-H22)', () => {
  test('o caminho nunca aparece na recusa', () => {
    const r = lerCaDoPostgres('/caminho/secreto.crt', () => null);
    expect(r).toEqual({ ok: false, problema: '--ca-postgres: o arquivo não existe ou não é um arquivo regular' });
  });

  test('lerConfirmacao: --ca-postgres sem normalizar; repetido ou sem valor, recusado (os três)', () => {
    expect(lerConfirmacao(['--ca-postgres', '/Pasta/CA.crt']).confirmacao.ca).toBe('/Pasta/CA.crt');
    expect(lerConfirmacao(['--ca-postgres']).problemas).toEqual(['--ca-postgres precisa do caminho do arquivo da CA']);
    expect(lerConfirmacao(['--ca-postgres', '--projeto', 'refa']).problemas).toEqual(['--ca-postgres precisa do caminho do arquivo da CA']);
    for (const a of ['--ca-postgres', '--projeto', '--postgres']) {
      expect(lerConfirmacao([a, 'x', a, 'y']).problemas, a).toEqual([`${a} repetido: passe uma vez só`]);
    }
  });
});
