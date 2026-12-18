// Conferência do provisionamento e link de acesso (spec 0020: CT-H06 a CT-H09;
// correções da 0.19.1, seção 15: R0020-02, R0020-03, R0020-04 e R0020-10; da
// 0.19.2, seção 16: R0020-14 e R0020-16; seção 17: CT-H12, RLS nas tabelas
// da instalação, e CT-H13, o portão do projeto na conferência; seção 18:
// CT-H16 a CT-H18, os cenários da revisão da 0.20.4, e CT-H19, --papel;
// seção 19: CT-H21 a CT-H24, os da revisão da 0.20.5; seção 20: CT-H21
// emendado e CT-H27, os da revisão da 0.20.7; seção 21: CT-H27 emendado,
// a flag depois de --env-file, da revisão da 0.20.10).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { FORMATO_DO_HASH, linkDeAcesso } from '@/lib/dominio/link-de-acesso';
import {
  EXTENSOES_DESEJADAS, EXTENSOES_EXIGIDAS, FUNCOES_DA_CONEXAO_DIRETA, avaliar, conferirAmbiente, itensManuais, lerFatos, linhaDaRodada,
  ultimaMigracaoDoRepositorio, type ConsultaSql, type ExecutorSql, type FatosDoBanco,
} from '@/scripts/provisionar/conferir-instalacao';

const RAIZ = resolve(__dirname, '..', '..');
const SITE = 'https://feedsm.exemplo.invalid';

describe('linkDeAcesso (CT-H06)', () => {
  test('monta o link de /confirmar-acesso com o hash e o tipo', () => {
    expect(linkDeAcesso(`${SITE}/confirmar-acesso`, 'abc-1_2.Z', 'invite')).toBe(`${SITE}/confirmar-acesso?token_hash=abc-1_2.Z&type=invite`);
    expect(linkDeAcesso(`${SITE}/confirmar-acesso`, 'abc', 'recovery')).toBe(`${SITE}/confirmar-acesso?token_hash=abc&type=recovery`);
  });
  test('hash ausente, vazio ou fora do formato: null', () => {
    for (const h of [undefined, null, '', 'a b', 'a&type=recovery', 'x'.repeat(513)]) expect(linkDeAcesso(SITE, h, 'invite')).toBeNull();
    expect(FORMATO_DO_HASH.test('x'.repeat(512))).toBe(true);
  });
});

describe('lista de funções da conexão direta (CT-H07, PEND-216)', () => {
  test('cobre toda função de privado chamada pelos arquivos de lib/dados que usam POSTGRES_URL', () => {
    const chamadas = new Set<string>();
    for (const f of readdirSync(join(RAIZ, 'lib', 'dados'))) {
      if (!f.endsWith('.ts')) continue;
      const fonte = readFileSync(join(RAIZ, 'lib', 'dados', f), 'utf8');
      if (!fonte.includes('postgres(env.POSTGRES_URL')) continue;
      for (const m of fonte.matchAll(/privado\.([a-z_]+)\(/g)) chamadas.add(m[1]!);
    }
    expect(chamadas.size).toBeGreaterThan(20);
    expect([...FUNCOES_DA_CONEXAO_DIRETA].sort()).toEqual([...chamadas].sort());
  });

  test('as extensões exigidas são criadas sem condição pelas migrações', () => {
    const migracoes = readdirSync(join(RAIZ, 'supabase', 'migrations')).map((f) => readFileSync(join(RAIZ, 'supabase', 'migrations', f), 'utf8')).join('\n');
    for (const x of EXTENSOES_EXIGIDAS) expect(migracoes).toMatch(new RegExp(`^create extension if not exists ${x}\\b`, 'm'));
    for (const x of EXTENSOES_DESEJADAS) expect(migracoes).toMatch(new RegExp(`^ +create extension if not exists ${x}\\b`, 'm'));
  });

  test('última migração do repositório', () => {
    const ultima = readdirSync(join(RAIZ, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql')).sort().at(-1)!.slice(0, 14);
    expect(ultimaMigracaoDoRepositorio()).toBe(ultima);
  });
});

/** Executor falso: guarda as opções do begin e cada consulta; responde pelo texto. */
function executorFalso(respostas: (texto: string) => Record<string, unknown>[]) {
  const registro = { opcoes: [] as string[], consultas: [] as string[] };
  const tx: ConsultaSql = async (partes) => {
    const texto = partes.join('?');
    registro.consultas.push(texto);
    return respostas(texto);
  };
  const sql: ExecutorSql = {
    async begin(opcoes, cb) { registro.opcoes.push(opcoes); return cb(tx); },
  };
  return { sql, registro };
}

function respostasBoas(texto: string): Record<string, unknown>[] {
  if (texto.includes('current_user::text')) return [{ nome: 'postgres' }];
  if (texto.includes('has_schema_privilege')) return [{ privado: true, publico: true, migracoes: true }];
  if (texto.includes('unnest(')) return FUNCOES_DA_CONEXAO_DIRETA.map((nome) => ({ nome, pode: nome !== 'reservar_tentativa_de_limite' }));
  if (texto.includes('eventos_limite')) return [{ sel: true, ins: true, del: false }];
  if (texto.includes('pg_extension')) return [{ nome: 'pgcrypto' }, { nome: 'unaccent' }];
  if (texto.includes('gancho_token_acesso')) return [{ existe: true, auth: true }];
  if (texto.includes('pg_roles where rolname')) return [{ existe: true, login: true, bypass: false }];
  if (texto.includes('relname = \'schema_migrations\'')) return [{ pode: true }];
  if (texto.includes('max(version)')) return [{ versao: '20261219100000' }];
  if (texto.includes('as pode')) return [{ pode: true }];
  if (texto.includes('from public.instalacao')) return [{ permite_demo: false, bootstrap: false, go_live: false }];
  if (texto.includes('origem = \'seed\'')) return [{ total: 1 }];
  return [];
}

describe('lerFatos (CT-H08)', () => {
  test('lê tudo numa transação read only e nunca executa função do FeedSM', async () => {
    const { sql, registro } = executorFalso(respostasBoas);
    const f = await lerFatos(sql);
    expect(registro.opcoes).toEqual(['read only']);
    for (const consulta of registro.consultas) {
      // Sem os literais ('insert' e 'delete' são nomes de privilégio, não comandos).
      const c = consulta.replace(/'[^']*'/g, "''");
      expect(c).not.toMatch(/\b(insert|update|delete from|truncate|alter|grant|create)\b/i);
      expect(c).not.toMatch(/privado\.[a-z_]+\(/);
    }
    expect(f).toEqual({
      papel: 'postgres',
      schemas: { privado: true, public: true },
      funcoesSemExecucao: ['reservar_tentativa_de_limite'],
      eventosLimite: { select: true, insert: true, delete: false },
      extensoes: ['pgcrypto', 'unaccent'],
      integracao: { existe: true, login: true, bypassrls: false },
      gancho: { existe: true, executavelPeloAuth: true },
      ultimaMigracaoAplicada: '20261219100000',
      instalacao: { permiteDemo: false, bootstrapConcluido: false, goLiveConcluido: false },
      leituraDoPerfil: true,
      sujeitoARls: false,
      administradoresDoSeed: 1,
    });
  });

  // CT-H12 (PEND-262): com a RLS valendo para o papel, ler instalacao e perfis
  // daria vazio; a conferência nem lê.
  test('papel sujeito à RLS: as três tabelas não são lidas (CT-H12)', async () => {
    const { sql, registro } = executorFalso((t) => (t.includes('row_security_active') ? [{ pode: true, sujeito: true }] : respostasBoas(t)));
    const f = await lerFatos(sql);
    expect(registro.consultas.some((c) => /from public\.(instalacao|perfis)/.test(c))).toBe(false);
    expect(registro.consultas.find((c) => c.includes('row_security_active'))).toMatch(/row_security_active\(c\.oid\)/);
    expect(f).toMatchObject({ sujeitoARls: true, leituraDoPerfil: false, instalacao: null, administradoresDoSeed: 0 });
  });

  test('sem a tabela de migrações, sem papel do Auth e sem leitura da instalação: fatos ausentes, sem consulta', async () => {
    const { sql } = executorFalso((t) => {
      if (t.includes('relname = \'schema_migrations\'')) return [{ pode: false }];
      if (t.includes('gancho_token_acesso')) return [{ existe: true, auth: null }];
      if (t.includes('as pode')) return [{ pode: false }];
      return respostasBoas(t);
    });
    const f = await lerFatos(sql);
    expect(f.administradoresDoSeed).toBe(0);
    expect(f.ultimaMigracaoAplicada).toBeNull();
    expect(f.gancho.executavelPeloAuth).toBeNull();
    expect(f.instalacao).toBeNull();
    expect(f.leituraDoPerfil).toBe(false);
  });

  test('lê o USAGE do papel nos schemas privado e public (R0020-02)', async () => {
    const { sql } = executorFalso((t) => (t.includes('has_schema_privilege') ? [{ privado: false, publico: true, migracoes: true }] : respostasBoas(t)));
    expect((await lerFatos(sql)).schemas).toEqual({ privado: false, public: true });
  });

  // R0020-16: num banco de verdade, resolver nome num schema sem USAGE levanta
  // 42501 e aborta a transação; o dublê faz o mesmo com qualquer nome
  // qualificado de public ou supabase_migrations.
  test('sem USAGE em public e em supabase_migrations: nenhuma consulta resolve nome neles, e o item reprova em vez de parar (R0020-16)', async () => {
    const { sql, registro } = executorFalso((t) => {
      const semLiterais = t.replace(/'[^']*'/g, "''");
      if (/\b(public|supabase_migrations)\.[a-z_]/.test(semLiterais)) throw Object.assign(new Error('permission denied for schema'), { code: '42501' });
      if (t.includes('has_schema_privilege')) return [{ privado: true, publico: false, migracoes: false }];
      return respostasBoas(t);
    });
    const f = await lerFatos(sql);
    expect(registro.consultas.some((c) => c.includes('from public.'))).toBe(false);
    expect(f.schemas).toEqual({ privado: true, public: false });
    expect(f.ultimaMigracaoAplicada).toBeNull();
    expect(f.instalacao).toBeNull();
    expect(f.leituraDoPerfil).toBe(false);
    const item = avaliar(f, ESPERADO).find((i) => i.item.startsWith('public.eventos_limite'))!;
    expect(item.ok).toBe(false);
    expect(item.detalhe).toContain('sem USAGE no schema public');
  });

  test('os grants, o gancho e as tabelas saem dos catálogos por OID, nunca por nome qualificado (R0020-16)', async () => {
    const { sql, registro } = executorFalso(respostasBoas);
    await lerFatos(sql);
    const porNome = registro.consultas.filter((c) => /to_regclass|to_regprocedure|privilege\(current_user, '/.test(c));
    expect(porNome).toEqual([]);
    // As únicas consultas com nome qualificado leem tabela, depois de conferido o USAGE.
    const qualificadas = registro.consultas.filter((c) => /\b(public|supabase_migrations)\.[a-z_]/.test(c.replace(/'[^']*'/g, "''")));
    expect(qualificadas.every((c) => /^\s*select .* from (public|supabase_migrations)\./s.test(c))).toBe(true);
  });
});

const BOM: FatosDoBanco = {
  papel: 'postgres', schemas: { privado: true, public: true }, funcoesSemExecucao: [], eventosLimite: { select: true, insert: true, delete: true },
  extensoes: ['pgcrypto', 'unaccent', 'pg_cron'], integracao: { existe: true, login: true, bypassrls: false },
  gancho: { existe: true, executavelPeloAuth: true }, ultimaMigracaoAplicada: '20261219100000',
  instalacao: { permiteDemo: false, bootstrapConcluido: false, goLiveConcluido: false }, leituraDoPerfil: true, sujeitoARls: false,
  administradoresDoSeed: 1,
};
const ESPERADO = { permiteDemo: false, ultimaMigracao: '20261219100000' };

describe('avaliar (CT-H09)', () => {
  test('tudo em ordem: nenhum item falha', () => {
    const itens = avaliar(BOM, ESPERADO);
    expect(itens).toHaveLength(9);
    expect(itens.every((i) => i.ok === true)).toBe(true);
  });

  test('cada pré-requisito faltando reprova o seu item', () => {
    const casos: [Partial<FatosDoBanco>, string][] = [
      [{ funcoesSemExecucao: ['reservar_tentativa_de_limite'] }, 'Funções de privado'],
      // R0020-02: EXECUTE em todas, sem USAGE no schema, a chamada real falha.
      [{ schemas: { privado: false, public: true } }, 'Funções de privado'],
      [{ schemas: { privado: true, public: false } }, 'eventos_limite'],
      [{ eventosLimite: { select: true, insert: false, delete: true } }, 'eventos_limite'],
      [{ extensoes: ['unaccent', 'pg_cron'] }, 'Extensões'],
      [{ integracao: { existe: false, login: false, bypassrls: false } }, 'feedsm_integracao'],
      [{ integracao: { existe: true, login: true, bypassrls: true } }, 'feedsm_integracao'],
      [{ gancho: { existe: false, executavelPeloAuth: null } }, 'Gancho'],
      [{ gancho: { existe: true, executavelPeloAuth: false } }, 'Gancho'],
      [{ ultimaMigracaoAplicada: '20261218100800' }, 'Última migração'],
      [{ instalacao: { permiteDemo: true, bootstrapConcluido: false, goLiveConcluido: false } }, 'permite_demo'],
      [{ instalacao: null }, 'permite_demo'],
    ];
    for (const [mudanca, item] of casos) {
      const falhos = avaliar({ ...BOM, ...mudanca }, ESPERADO).filter((i) => i.ok === false);
      expect(falhos.map((i) => i.item).join(' | ')).toContain(item);
    }
  });

  test('o que o banco não prova fica a verificar, não aprovado', () => {
    const itens = avaliar({ ...BOM, extensoes: ['pgcrypto'], ultimaMigracaoAplicada: null, gancho: { existe: true, executavelPeloAuth: null }, administradoresDoSeed: 0 }, ESPERADO);
    expect(itens.filter((i) => i.ok === null).map((i) => i.item)).toEqual([
      'Extensões das migrações',
      'Gancho public.gancho_token_acesso executável por supabase_auth_admin (PV-17)',
      'Última migração aplicada igual à do repositório',
      'Primeiro administrador do seed',
    ]);
    expect(avaliar(BOM, { ...ESPERADO, ultimaMigracao: null }).find((i) => i.item.startsWith('Última'))?.ok).toBeNull();
    const concluido = avaliar({ ...BOM, administradoresDoSeed: 0, instalacao: { ...BOM.instalacao!, bootstrapConcluido: true } }, ESPERADO);
    expect(concluido.at(-1)).toMatchObject({ ok: true, detalhe: 'primeiro acesso concluído' });
  });

  test('sem USAGE no schema privado, o detalhe diz o motivo (R0020-02)', () => {
    const item = avaliar({ ...BOM, schemas: { privado: false, public: true } }, ESPERADO)[0]!;
    expect(item).toMatchObject({ ok: false });
    expect(item.detalhe).toContain('sem USAGE no schema privado');
  });

  test('sujeito à RLS: reprova com o remédio, e o espelho e o administrador saem "não conferido" (CT-H12, PEND-262)', () => {
    const itens = avaliar({ ...BOM, sujeitoARls: true, leituraDoPerfil: false, instalacao: null, administradoresDoSeed: 0 }, ESPERADO);
    const falhos = itens.filter((i) => i.ok === false);
    expect(falhos.map((i) => i.item)).toEqual([
      'Leitura de instalacao, perfis e papeis_usuario sem RLS (dono das tabelas ou BYPASSRLS)',
      'instalacao.permite_demo igual a FEEDSM_PERMITE_DEMO (PEND-096)',
      'Primeiro administrador do seed',
    ]);
    expect(falhos[0]!.detalhe).toContain('está sujeito à RLS');
    expect(falhos[0]!.detalhe).toContain('dono das tabelas');
    for (const i of falhos.slice(1)) expect(i.detalhe).toMatch(/^não conferido/);
    expect(itens.map((i) => i.detalhe).join(' ')).not.toMatch(/ainda não criado|linha da instalação ausente/);
  });

  test('sem leitura de perfis pelo papel: a verificar, nunca "ainda não criado" (R0020-10)', () => {
    const item = avaliar({ ...BOM, leituraDoPerfil: false, instalacao: null, administradoresDoSeed: 0 }, ESPERADO).at(-1)!;
    expect(item).toMatchObject({ ok: null });
    expect(item.detalhe).toContain('sem leitura');
    expect(item.detalhe).not.toContain('ainda não criado');
  });
});

describe('itens manuais e ambiente', () => {
  test('Redirect URL e modelos com token_hash para /confirmar-acesso (PEND-203)', () => {
    const m = itensManuais(`${SITE}/`).join('\n');
    expect(m).toContain(`Site URL = ${SITE}`);
    expect(m).toContain(`Redirect URLs inclui ${SITE}/confirmar-acesso`);
    expect(m).toContain('{{ .SiteURL }}/confirmar-acesso?token_hash={{ .TokenHash }}&type=invite');
    expect(m).toContain('{{ .SiteURL }}/confirmar-acesso?token_hash={{ .TokenHash }}&type=recovery');
  });

  const API = { NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co' };
  const REFA = ['--projeto', 'refa'];

  test('conferirAmbiente exige as quatro variáveis e não ecoa valor', () => {
    const r = conferirAmbiente(REFA, { POSTGRES_URL: 'mysql://x', FEEDSM_PERMITE_DEMO: '' });
    expect(r).toEqual({ ok: false, problemas: ['POSTGRES_URL: precisa ser uma URL postgres:// ou postgresql://', 'NEXT_PUBLIC_SUPABASE_URL: não definida', 'NEXT_PUBLIC_SITE_URL: não definida', 'FEEDSM_PERMITE_DEMO: não definida'] });
    expect(conferirAmbiente(REFA, { ...API, POSTGRES_URL: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full', NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'true' })) // scan-secrets:allow (URL fictícia)
      .toEqual({ ok: true, postgresUrl: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full', ca: null, site: SITE, permiteDemo: true, projeto: 'mesmo', papel: null }); // scan-secrets:allow (URL fictícia)
  });

  test('POSTGRES_URL de outro projeto que a NEXT_PUBLIC_SUPABASE_URL: recusa sem ecoar valor (R0020-04)', () => {
    const base = { ...API, NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false' };
    const r = conferirAmbiente(REFA, { ...base, POSTGRES_URL: 'postgresql://postgres.refb:s@aws-0-x.pooler.supabase.com:6543/postgres?sslmode=verify-full' }); // scan-secrets:allow (URL fictícia)
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problemas).toEqual(['NEXT_PUBLIC_SUPABASE_URL e POSTGRES_URL são de projetos diferentes do Supabase (ref diferente)']);
    const ok = conferirAmbiente(REFA, { ...base, POSTGRES_URL: 'postgresql://postgres.refa:s@aws-0-x.pooler.supabase.com:6543/postgres?sslmode=verify-full' }); // scan-secrets:allow (URL fictícia)
    expect(ok.ok && ok.projeto).toBe('mesmo');
  });

  // CT-H13 (R0020-18): o mesmo portão do seed.
  test('portão do projeto na conferência: --projeto obrigatório, Postgres fora das formas só com --postgres certo (CT-H13)', () => {
    const base = { ...API, NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false', POSTGRES_URL: 'postgresql://u:s@banco.empresa.invalid:5432/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
    const sem = conferirAmbiente([], base);
    expect(sem.ok ? [] : sem.problemas).toEqual([
      expect.stringMatching(/^--projeto <ref> é obrigatório/),
      expect.stringMatching(/^POSTGRES_URL ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase .* --postgres <host:porta>/),
    ]);
    const errado = conferirAmbiente([...REFA, '--postgres', 'outro.empresa.invalid:5432'], base);
    expect(errado.ok ? [] : errado.problemas).toEqual([expect.stringMatching(/^--postgres não é o host da POSTGRES_URL/)]);
    expect((errado.ok ? [] : errado.problemas).join(' ')).not.toContain('banco.empresa.invalid');
    const certo = conferirAmbiente([...REFA, '--postgres', 'Banco.Empresa.invalid:5432'], base);
    expect(certo.ok && certo.projeto).toBe('host_confirmado');
    const estranho = conferirAmbiente([...REFA, '--link-em', 'x'], base);
    expect(estranho.ok ? [] : estranho.problemas).toContain('argumento desconhecido: --link-em');
  });

  test('variável do shell diferente do arquivo de --env-file: recusa só com o nome (R0020-04)', () => {
    const ambiente = { ...API, POSTGRES_URL: 'postgresql://u:s@shell.invalid:5432/db?sslmode=verify-full', NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false' }; // scan-secrets:allow (URL fictícia)
    const arquivo = `NEXT_PUBLIC_SUPABASE_URL=${API.NEXT_PUBLIC_SUPABASE_URL}\nPOSTGRES_URL=postgresql://u:s@arquivo.invalid:5432/db\nNEXT_PUBLIC_SITE_URL=${SITE}\nFEEDSM_PERMITE_DEMO=false\n?sslmode=verify-full`; // scan-secrets:allow (URL fictícia)
    const r = conferirAmbiente([...REFA, '--postgres', 'shell.invalid:5432'], ambiente, ['--env-file=conferir.env'], () => arquivo);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problemas).toHaveLength(1);
    expect(r.problemas[0]).toMatch(/^POSTGRES_URL: o valor exportado no shell é diferente do arquivo/);
    expect(r.problemas.join(' ')).not.toMatch(/shell\.invalid|arquivo\.invalid/);
  });

  // CT-H16 e CT-H18 (R0204-01): um caso por linha da tabela da seção 3.2 da revisão da 0.20.4.
  const POOLER = 'aws-0-sa-east-1.pooler.supabase.com';
  const conferirComArquivo = (args: string[], linhas: Record<string, string>) => {
    const ambiente = { ...API, NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false', ...linhas };
    const arquivo = Object.entries(ambiente).map(([k, v]) => `${k}=${v}`).join('\n');
    const r = conferirAmbiente(args, ambiente, ['--env-file=conferir.env'], () => arquivo);
    return r.ok ? [] : r.problemas;
  };

  test('linha 1: URL do pooler sem usuário e PGUSER e PGPASSWORD no arquivo: recusa (CT-H16, CT-H18)', () => {
    const r = conferirComArquivo([...REFA, '--postgres', `${POOLER}:6543`], { POSTGRES_URL: `postgresql://${POOLER}:6543/postgres?sslmode=verify-full`, PGUSER: 'postgres.refb', PGPASSWORD: 'segredo' }); // scan-secrets:allow (fixture sem segredo real)
    expect(r).toEqual([
      expect.stringMatching(/^PGUSER: o postgres.js a usaria/),
      expect.stringMatching(/^PGPASSWORD: o postgres.js a usaria/),
      expect.stringMatching(/^POSTGRES_URL: a URL precisa trazer host, porta, usuário e banco explícitos \(falta: usuário\)/),
    ]);
    expect(r.join(' ')).not.toMatch(/refb|segredo|pooler\.supabase/);
  });

  test('linha 2: options=reference na query do pooler: recusa (CT-H16)', () => {
    const r = conferirComArquivo([...REFA, '--postgres', `${POOLER}:6543`], { POSTGRES_URL: `postgresql://postgres:s@${POOLER}:6543/postgres?options=reference%3Drefb` }); // scan-secrets:allow (URL fictícia)
    expect(r).toEqual([expect.stringMatching(/^POSTGRES_URL: a URL só aceita o parâmetro sslmode/)]);
    // Mesmo sem a query, --postgres não confirma o pooler compartilhado.
    const semQuery = conferirComArquivo([...REFA, '--postgres', `${POOLER}:6543`], { POSTGRES_URL: `postgresql://postgres:s@${POOLER}:6543/postgres?sslmode=verify-full` }); // scan-secrets:allow (URL fictícia)
    expect(semQuery).toEqual([expect.stringMatching(/^POSTGRES_URL usa o pooler compartilhado do Supabase/)]);
  });

  test('linha 3: URL sem porta e PGPORT no arquivo: recusa (CT-H16, CT-H18)', () => {
    const r = conferirComArquivo(REFA, { POSTGRES_URL: 'postgresql://postgres:s@db.refa.supabase.co/postgres?sslmode=verify-full', PGPORT: '6000' }); // scan-secrets:allow (URL fictícia)
    expect(r).toEqual([expect.stringMatching(/^PGPORT: o postgres.js a usaria/), expect.stringMatching(/\(falta: porta\)/)]);
    expect(r.join(' ')).not.toContain('6000');
  });

  test('linha 4: URL certa e PGSSL=disable no arquivo: recusa (CT-H18)', () => {
    const r = conferirComArquivo(REFA, { POSTGRES_URL: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full', PGSSL: 'disable' }); // scan-secrets:allow (URL fictícia)
    expect(r).toEqual([expect.stringMatching(/^PGSSL: o postgres.js a usaria/)]);
    // Sem arquivo, do shell, também (antes da seção 18, sem arquivo o shell valia).
    const soShell = conferirAmbiente(REFA, { ...API, NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false', POSTGRES_URL: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full', PGSSL: 'disable' }); // scan-secrets:allow (URL fictícia)
    expect(soShell.ok ? [] : soShell.problemas).toEqual([expect.stringMatching(/^PGSSL: /)]);
  });

  // CT-H17 (R0204-02): o ref do usuário com host qualquer e o multi-host.
  test('postgres.refa com host fora do pooler e multi-host: nunca "ref conferido" (CT-H17)', () => {
    const evil = conferirComArquivo(REFA, { POSTGRES_URL: 'postgresql://postgres.refa:s@evil.invalid:5432/postgres?sslmode=verify-full' }); // scan-secrets:allow (URL fictícia)
    expect(evil).toEqual([expect.stringMatching(/^POSTGRES_URL ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase/)]);
    const multi = conferirComArquivo(REFA, { POSTGRES_URL: 'postgresql://postgres.refa:s@db.refb.supabase.co,x.invalid/postgres?sslmode=verify-full' }); // scan-secrets:allow (URL fictícia)
    expect(multi).toContainEqual(expect.stringMatching(/^POSTGRES_URL: mais de um host \(vírgula\)/));
  });
});

// CT-H19 (R0204-04): --papel app e --papel dono.
describe('rodadas --papel app e --papel dono (CT-H19)', () => {
  const API = { NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co' };
  const BASE = { ...API, NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false', POSTGRES_URL: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
  const SOB_RLS: FatosDoBanco = { ...BOM, papel: 'feedsm_app', sujeitoARls: true, leituraDoPerfil: false, instalacao: null, administradoresDoSeed: 0 };
  const falhos = (itens: ReturnType<typeof avaliar>) => itens.filter((i) => i.ok === false).map((i) => i.item);

  test('--papel lido; sem valor ou com outro valor, recusado', () => {
    for (const modo of ['app', 'dono'] as const) {
      const r = conferirAmbiente(['--projeto', 'refa', '--papel', modo], BASE);
      expect(r.ok && r.papel).toBe(modo);
    }
    expect(conferirAmbiente(['--projeto', 'refa'], BASE)).toMatchObject({ ok: true, papel: null });
    for (const args of [['--papel'], ['--papel', 'todos'], ['--papel', '--projeto', 'refa']]) {
      const r = conferirAmbiente(['--projeto', 'refa', ...args], BASE);
      expect(r.ok ? [] : r.problemas, args.join(' ')).toContain('--papel precisa de app ou dono (docs/provisionamento.md, passo 7)');
    }
  });

  // CT-H24 (R0205-03): repetido é recusado, com o mesmo valor ou outro.
  test('--papel repetido: recusado (CT-H24)', () => {
    for (const args of [['--papel', 'app', '--papel', 'dono'], ['--papel', 'app', '--papel', 'app'], ['--papel', 'dono', '--papel']]) {
      const r = conferirAmbiente(['--projeto', 'refa', ...args], BASE);
      expect(r.ok ? [] : r.problemas, args.join(' ')).toContain('--papel repetido: passe uma vez só (docs/provisionamento.md, passo 7)');
    }
  });

  test('app sob RLS: as três tabelas "a verificar" na rodada do dono, os grants julgados; saída 0 com os grants certos', () => {
    const itens = avaliar(SOB_RLS, ESPERADO, 'app');
    expect(falhos(itens)).toEqual([]);
    const tabelas = itens.filter((i) => /sem RLS|permite_demo|Primeiro administrador/.test(i.item));
    expect(tabelas).toHaveLength(3);
    for (const i of tabelas) {
      expect(i.ok).toBeNull();
      expect(i.detalhe).toContain('conferir na rodada do dono (--papel dono)');
    }
    expect(itens[0]).toMatchObject({ ok: true });
    expect(itens[1]).toMatchObject({ ok: true });
    // Grant faltando no app reprova na rodada do app.
    expect(falhos(avaliar({ ...SOB_RLS, funcoesSemExecucao: ['reservar_envios'] }, ESPERADO, 'app'))).toEqual([expect.stringMatching(/^Funções de privado/)]);
    expect(falhos(avaliar({ ...SOB_RLS, eventosLimite: { select: true, insert: false, delete: true } }, ESPERADO, 'app'))).toEqual([expect.stringMatching(/^public\.eventos_limite/)]);
  });

  // CT-H24 (R0205-03): a rodada do app só existe porque o app está sujeito à RLS.
  test('app sem RLS (a URL parece a do dono): o item da leitura reprova com texto próprio, o resto como na rodada única (CT-H24)', () => {
    const itens = avaliar(BOM, ESPERADO, 'app');
    expect(falhos(itens)).toEqual([expect.stringMatching(/^Leitura de instalacao, perfis e papeis_usuario sem RLS/)]);
    const leitura = itens.find((i) => /sem RLS/.test(i.item))!;
    expect(leitura.detalhe).toBe('rodada --papel app: o papel conectado (postgres) lê as tabelas sem RLS: esta não parece a URL do app (é a do dono?); com a URL do app já dona das tabelas, rode sem --papel (docs/provisionamento.md, passo 7)');
    // Saída da rodada: some(ok === false), como em principal().
    expect(itens.some((i) => i.ok === false)).toBe(true);
    const unica = avaliar(BOM, ESPERADO);
    expect(itens.filter((i) => !/sem RLS/.test(i.item))).toEqual(unica.filter((i) => !/sem RLS/.test(i.item)));
    expect(unica.some((i) => i.ok === false)).toBe(false);
  });

  test('dono: as tabelas julgadas, os grants do app "a verificar"; sob RLS reprova', () => {
    const semGrants = { ...BOM, funcoesSemExecucao: ['reservar_envios'], eventosLimite: { select: false, insert: false, delete: false } };
    const itens = avaliar(semGrants, ESPERADO, 'dono');
    expect(falhos(itens)).toEqual([]);
    for (const i of itens.slice(0, 2)) {
      expect(i.ok).toBeNull();
      expect(i.detalhe).toMatch(/^não julgado na rodada do dono: os grants do app valem pela rodada --papel app/);
    }
    expect(itens.find((i) => /sem RLS/.test(i.item))).toMatchObject({ ok: true });
    // O dono precisa ler as tabelas: sujeito à RLS, reprova (a URL não é a do dono).
    const sob = avaliar(SOB_RLS, ESPERADO, 'dono');
    expect(falhos(sob)).toEqual([
      'Leitura de instalacao, perfis e papeis_usuario sem RLS (dono das tabelas ou BYPASSRLS)',
      'instalacao.permite_demo igual a FEEDSM_PERMITE_DEMO (PEND-096)',
      'Primeiro administrador do seed',
    ]);
    expect(sob.find((i) => /sem RLS/.test(i.item))?.detalhe).toContain('A rodada --papel dono precisa da POSTGRES_URL do papel dono das tabelas');
    // Espelho divergente reprova na rodada do dono.
    expect(falhos(avaliar({ ...BOM, instalacao: { ...BOM.instalacao!, permiteDemo: true } }, ESPERADO, 'dono'))).toEqual(['instalacao.permite_demo igual a FEEDSM_PERMITE_DEMO (PEND-096)']);
  });

  test('sem --papel: o comportamento da seção 17 (app sob RLS reprova)', () => {
    expect(falhos(avaliar(SOB_RLS, ESPERADO))).toHaveLength(3);
  });

  test('a linha da rodada mostra o modo e o papel conectado', () => {
    expect(linhaDaRodada('app', 'feedsm_app')).toBe('Rodada --papel app, papel conectado: feedsm_app; confira pelo inventário que é o papel do app.');
    expect(linhaDaRodada('dono', 'postgres')).toContain('papel dono das tabelas');
    expect(linhaDaRodada(null, 'postgres')).toBe('Rodada única (sem --papel), papel conectado: postgres.');
  });
});

describe('execução direta no Node (CT-H05)', () => {
  const PASTA = mkdtempSync(join(tmpdir(), 'feedsm-conferir-'));
  afterAll(() => rmSync(PASTA, { recursive: true, force: true }));

  function rodar(script: string) {
    return spawnSync(process.execPath, [script], { env: {} as unknown as NodeJS.ProcessEnv, encoding: 'utf8', cwd: tmpdir() });
  }

  test('node scripts/provisionar/conferir-instalacao.ts sem ambiente: sai com 1', () => {
    const r = rodar(join(RAIZ, 'scripts', 'provisionar', 'conferir-instalacao.ts'));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Conferência recusada:');
  });

  // R0020-03: pela comparação antiga com process.argv[1], estes caminhos saíam com 0 sem conferir nada.
  test('pelo symlink com espaço e pela pasta com acento: sai com 1, nunca 0 em silêncio', () => {
    const comEspaco = join(PASTA, 'repo com espaço');
    symlinkSync(RAIZ, comEspaco);
    const acento = join(PASTA, 'Área');
    mkdirSync(acento);
    symlinkSync(RAIZ, join(acento, 'repo'));
    for (const base of [comEspaco, join(acento, 'repo')]) {
      const r = rodar(join(base, 'scripts', 'provisionar', 'conferir-instalacao.ts'));
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('Conferência recusada:');
    }
  });
});

// Seção 19 da spec 0020 (revisão da 0.20.5): os cenários na conferência.
describe('cenários da revisão da 0.20.5 na conferência (CT-H21 a CT-H23)', () => {
  const BASE = { NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co', NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false', POSTGRES_URL: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
  const REFA = ['--projeto', 'refa'];
  const comArquivo = (args: string[], linhas: Record<string, string>, lerCa?: (c: string) => string | null) => {
    const ambiente = { ...BASE, ...linhas };
    const arquivo = Object.entries(ambiente).map(([k, v]) => `${k}=${v}`).join('\n');
    const r = conferirAmbiente(args, ambiente, ['--env-file=conferir.env'], () => arquivo, lerCa);
    return r.ok ? [] : r.problemas;
  };

  test('CT-H21: sslmode require, prefer, allow ou ausente recusado; verify-full passa', () => {
    for (const q of ['', '?sslmode=require', '?sslmode=prefer', '?sslmode=allow', '?sslmode=disable']) {
      const r = comArquivo(REFA, { POSTGRES_URL: `postgresql://postgres:s@db.refa.supabase.co:5432/postgres${q}` }); // scan-secrets:allow (URL fictícia)
      expect(r, q).toEqual([expect.stringMatching(/^POSTGRES_URL: a URL precisa de sslmode=verify-full/)]);
    }
    expect(comArquivo(REFA, {})).toEqual([]);
  });

  test('CT-H22: --ca-postgres que não lê ou repetido: recusado antes de conectar', () => {
    expect(comArquivo([...REFA, '--ca-postgres', '/ca/nao.crt'], {}, () => null)).toEqual(['--ca-postgres: o arquivo não existe ou não é um arquivo regular']);
    expect(comArquivo([...REFA, '--ca-postgres', '/a', '--ca-postgres', '/b'], {}, () => null)).toContain('--ca-postgres repetido: passe uma vez só');
  });

  test('CT-H23: as variáveis do Node, no arquivo ou no shell, recusadas pelo nome', () => {
    for (const nome of ['NODE_TLS_REJECT_UNAUTHORIZED', 'NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS', 'OPENSSL_CONF', 'NODE_USE_ENV_PROXY', 'NODE_DEBUG']) {
      expect(comArquivo(REFA, { [nome]: '1' }), nome).toContainEqual(expect.stringMatching(new RegExp(`^${nome}: variável do Node`)));
      const soShell = conferirAmbiente(REFA, { ...BASE, [nome]: '1' });
      expect(soShell.ok ? [] : soShell.problemas, nome).toContainEqual(expect.stringMatching(new RegExp(`^${nome}: variável do Node`)));
    }
    expect(conferirAmbiente(REFA, { ...BASE, NODE: '/usr/bin/node', NODE_ENV: 'production' }).ok).toBe(true);
  });
});

describe('cenários da revisão da 0.20.7 na conferência (CT-H21 emendado, CT-H27)', () => {
  const BASE = { NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co', NEXT_PUBLIC_SITE_URL: SITE, FEEDSM_PERMITE_DEMO: 'false', POSTGRES_URL: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
  const comArquivo = (args: string[], linhas: Record<string, string>, execArgv: string[] = ['--env-file=conferir.env']) => {
    const ambiente = { ...BASE, ...linhas };
    const arquivo = Object.entries(ambiente).map(([k, v]) => `${k}=${v}`).join('\n');
    const r = conferirAmbiente(args, ambiente, execArgv, () => arquivo);
    return r.ok ? [] : r.problemas;
  };

  // R0207-01: o cenário da revisão, a URL com localhost. e --postgres localhost:5432.
  test('CT-H21 (emenda): host local com ponto final sem TLS recusado, mesmo com --postgres sem o ponto', () => {
    const local = { NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321' };
    for (const host of ['localhost.', '127.0.0.1.']) {
      for (const q of ['', '?sslmode=disable']) {
        const r = comArquivo(['--projeto', 'localhost:54321', '--postgres', `${host.slice(0, -1)}:5432`], { ...local, POSTGRES_URL: `postgresql://postgres:s@${host}:5432/postgres${q}` }); // scan-secrets:allow (URL fictícia)
        expect(r, `${host}${q}`).toEqual([expect.stringMatching(/^POSTGRES_URL: host local com ponto final/)]);
      }
    }
    expect(comArquivo(['--projeto', 'localhost:54321', '--postgres', '127.0.0.1:5432'], { ...local, POSTGRES_URL: 'postgresql://postgres:s@127.0.0.1:5432/postgres' })).toEqual([]); // scan-secrets:allow (URL fictícia)
  });

  test('CT-H27: flag do Node fora da lista permitida recusada, só pelo nome', () => {
    for (const flag of ['--use-system-ca', '--use-openssl-ca', '--openssl-config=/tmp/o.cnf', '--tls-keylog=/tmp/chaves.log', '--require=/tmp/x.cjs', '--import=/tmp/x.mjs', '--use-env-proxy', '--inspect', '--experimental-loader=/tmp/x.mjs']) {
      const r = comArquivo(['--projeto', 'refa'], {}, ['--env-file=conferir.env', flag]);
      expect(r, flag).toEqual([expect.stringMatching(new RegExp(`^flags do Node fora da lista permitida: ${flag.split('=')[0]}; só --env-file e --env-file-if-exists`))]);
      expect(r.join(' '), flag).not.toContain('/tmp/');
    }
    expect(comArquivo(['--projeto', 'refa'], {}, ['--env-file-if-exists', 'conferir.env'])).toEqual([]);
    // Seção 21 (R0210-04): o argumento depois de --env-file-if-exists que começa com - é recusado pelo nome, sem o valor.
    const r = comArquivo(['--projeto', 'refa'], {}, ['--env-file=conferir.env', '--env-file-if-exists', '--require=/tmp/x.cjs']);
    expect(r).toEqual([expect.stringMatching(/^flags do Node fora da lista permitida: --env-file-if-exists seguido de --require; só --env-file e --env-file-if-exists/)]);
    expect(r.join(' ')).not.toContain('/tmp/');
  });
});
