// Seed do primeiro administrador (spec 0002: CT-B12; spec 0020: CT-H01 a CT-H05;
// correções da 0.19.1, seção 15: R0020-01, R0020-03, R0020-04, R0020-05,
// R0020-07, R0020-08 e R0020-09; da 0.19.2, seção 16: R0020-13, R0020-15,
// PEND-255; seção 18: CT-H16 a CT-H19, os cenários da revisão da 0.20.4;
// seção 19: CT-H21 a CT-H23, os da revisão da 0.20.5; seção 20: CT-H21
// emendado e CT-H27, os da revisão da 0.20.7; seção 21: CT-H27 emendado,
// a flag depois de --env-file, da revisão da 0.20.10).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { gerarCa } from './apoio/certificados';
import {
  codigoDoErro, conferirCaminhoDoLink, conferirEntrada, executarSeed, mensagemDaFalha,
  type EntradaDoSeed, type EstadoDoProvisionamento, type PedidoDeLink, type PortasDoSeed,
} from '@/scripts/seed';

const RAIZ = resolve(__dirname, '..', '..');
const PASTA = mkdtempSync(join(tmpdir(), 'feedsm-seed-'));
afterAll(() => rmSync(PASTA, { recursive: true, force: true }));

const AMBIENTE = {
  ADMIN_EMAIL: 'Pessoa@Example.com',
  NEXT_PUBLIC_SUPABASE_URL: 'https://projeto.supabase.invalid',
  SUPABASE_SECRET_KEY: 'sb_secret_FICTICIA', // scan-secrets:allow (valor fictício de teste)
  NEXT_PUBLIC_SITE_URL: 'https://feedsm.exemplo.invalid',
  POSTGRES_URL_NON_POOLING: 'postgresql://u:s@h:5432/postgres?sslmode=verify-full', // scan-secrets:allow (URL fictícia)
  FEEDSM_PERMITE_DEMO: 'false',
};
const SITE = AMBIENTE.NEXT_PUBLIC_SITE_URL;
/** O seed.env com tudo o que o seed lê. */
const ARQUIVO = Object.entries(AMBIENTE).map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
/** O projeto confirmado (R0020-15): fora de <ref>.supabase.co, o host da URL do Auth; e o host do Postgres fora das formas do Supabase (R0020-18). */
const PROJETO = ['--projeto', 'projeto.supabase.invalid', '--postgres', 'h:5432'];
const HASH = 'a1b2c3d4e5f6';
const ACTION_LINK = 'https://projeto.supabase.invalid/auth/v1/verify?token=OUTRO&type=invite';

function entrada(o: Partial<EntradaDoSeed> = {}): EntradaDoSeed {
  const r = conferirEntrada([...PROJETO], AMBIENTE);
  if (!r.ok) throw new Error(r.problemas.join('; '));
  return { ...r.entrada, linkEm: join(PASTA, `link-${Math.random().toString(36).slice(2)}.txt`), ...o };
}

const LIVRE: EstadoDoProvisionamento = {
  instalacao: true, bootstrap_concluido: false, permite_demo: true, conta_id: null,
  conta_do_seed: false, outros_administradores: 0, perfil: null,
};
const CONTA = '11111111-1111-4111-8111-111111111111';
const PERFIL_SEED = { origem: 'seed', ativo: true, pendente: true, administrador: true };

/** Portas falsas que registram cada chamada. */
function portas(estado: unknown, o: {
  hash?: string | null; provisionar?: () => Promise<string>; abrir?: () => Promise<never>;
  marcar?: () => Promise<void>; conta?: string | null; gravar?: () => Promise<void>; isolamento?: string;
} = {}) {
  const chamadas = {
    links: [] as PedidoDeLink[], provisionados: [] as [string, string][], demo: [] as boolean[], gravado: null as string | null,
    descartado: false, abertos: 0, marcadas: [] as string[], ordem: [] as string[], mostradas: [] as string[],
  };
  const p: PortasDoSeed = {
    mostrar: (linhas) => { chamadas.ordem.push('mostrar'); chamadas.mostradas.push(...linhas); },
    isolamento: async () => { chamadas.ordem.push('isolamento'); return o.isolamento ?? 'read committed'; },
    estado: async () => { chamadas.ordem.push('estado'); return estado; },
    sincronizarDemo: async (v) => { chamadas.demo.push(v); return true; },
    provisionar: async (id, nome) => {
      chamadas.ordem.push('provisionar');
      chamadas.provisionados.push([id, nome]);
      return o.provisionar ? o.provisionar() : 'criado';
    },
    gerarLink: async (pedido) => {
      chamadas.ordem.push('gerarLink');
      chamadas.links.push(pedido);
      // O Auth devolve também o action_link: o seed nunca o vê nem o usa.
      void ACTION_LINK;
      return { usuarioId: o.conta === undefined ? CONTA : o.conta, hash: o.hash === undefined ? HASH : o.hash };
    },
    marcarConta: async (id) => {
      chamadas.ordem.push('marcarConta');
      chamadas.marcadas.push(id);
      if (o.marcar) await o.marcar();
    },
    abrirArquivo: async () => {
      if (o.abrir) return o.abrir();
      chamadas.abertos++;
      return {
        gravar: async (t) => { if (o.gravar) await o.gravar(); chamadas.gravado = t; },
        descartar: async () => { chamadas.descartado = true; },
      };
    },
  };
  return { p, chamadas };
}

describe('conferirEntrada', () => {
  test('exige as variáveis do seed e recusa flag desconhecida (CT-B12)', () => {
    const r = conferirEntrada(['--tudo'], { ADMIN_EMAIL: 'nao-e-email' });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problemas).toContain('argumento desconhecido: --tudo');
    expect(r.problemas).toContain('ADMIN_EMAIL: precisa ser um e-mail válido');
    for (const nome of ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'NEXT_PUBLIC_SITE_URL', 'FEEDSM_PERMITE_DEMO']) {
      expect(r.problemas).toContain(`${nome}: não definida`);
    }
    // Nenhuma linha traz o valor recebido.
    expect(r.problemas.join(' ')).not.toContain('nao-e-email');
  });

  test('só a POSTGRES_URL_NON_POOLING, sem recuo para a POSTGRES_URL (P-286, R0020-04)', () => {
    const { POSTGRES_URL_NON_POOLING: _, ...sem } = AMBIENTE;
    void _;
    const r = conferirEntrada([...PROJETO], { ...sem, POSTGRES_URL: 'postgresql://u:s@h:6543/postgres?sslmode=verify-full' }); // scan-secrets:allow (URL fictícia)
    expect(r.ok ? [] : r.problemas).toContain('POSTGRES_URL_NON_POOLING: não definida');
    const d = conferirEntrada([...PROJETO], AMBIENTE);
    expect(d.ok && d.entrada.postgresUrl.endsWith(':5432/postgres?sslmode=verify-full')).toBe(true);
  });

  test('Auth e Postgres de projetos diferentes: recusa antes de tudo; formato desconhecido: só com --postgres (R0020-04, R0020-18)', () => {
    const supabase = { NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co' };
    const refa = ['--projeto', 'refa'];
    const outro = conferirEntrada(refa, { ...AMBIENTE, ...supabase, POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@db.refb.supabase.co:5432/postgres?sslmode=verify-full' }); // scan-secrets:allow (URL fictícia)
    expect(outro.ok ? [] : outro.problemas).toEqual(['NEXT_PUBLIC_SUPABASE_URL e POSTGRES_URL_NON_POOLING são de projetos diferentes do Supabase (ref diferente)']);
    const mesmo = conferirEntrada(refa, { ...AMBIENTE, ...supabase, POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full' }); // scan-secrets:allow (URL fictícia)
    expect(mesmo.ok && mesmo.entrada.projeto).toBe('mesmo');
    const local = conferirEntrada([...PROJETO], AMBIENTE);
    expect(local.ok && local.entrada.projeto).toBe('host_confirmado');
  });

  // CT-H13 (R0020-18): o --projeto amarra também a URL do Postgres.
  test('URL do Postgres fora das formas do Supabase: recusa sem --postgres, ou com outro host, sem ecoar o esperado (CT-H13)', () => {
    const hospedado = { ...AMBIENTE, NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co', POSTGRES_URL_NON_POOLING: 'postgresql://u:s@banco.empresa.invalid:5432/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
    const sem = conferirEntrada(['--projeto', 'refa'], hospedado);
    expect(sem.ok ? [] : sem.problemas).toEqual([
      'POSTGRES_URL_NON_POOLING ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase (<ref>.supabase.co; db.<ref>.supabase.co ou usuário <papel>.<ref> no pooler), e o ref não amarra o projeto: confirme o host da POSTGRES_URL_NON_POOLING pelo inventário da instalação com --postgres <host:porta>; docs/provisionamento.md',
    ]);
    const outro = conferirEntrada(['--projeto', 'refa', '--postgres', 'banco.empresa.invalid'], hospedado);
    expect(outro.ok ? [] : outro.problemas).toEqual([expect.stringMatching(/^--postgres não é o host da POSTGRES_URL_NON_POOLING: confira o seed.env/)]);
    expect(outro.ok ? '' : outro.problemas.join(' ')).not.toContain(':5432');
    const certo = conferirEntrada(['--projeto', 'refa', '--postgres', 'banco.empresa.invalid:5432'], hospedado);
    expect(certo.ok && certo.entrada.projeto).toBe('host_confirmado');
    expect(conferirEntrada(['--projeto', 'refa', '--postgres'], hospedado).ok).toBe(false);
    // URL do Auth fora do formato (domínio próprio) e Postgres no pooler do Supabase: nada amarra o ref, e
    // --postgres não confirma o pooler compartilhado (seção 18, R0204-01); antes da seção 18, passava.
    const propria = { ...AMBIENTE, POSTGRES_URL_NON_POOLING: 'postgresql://postgres.refb:s@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
    expect(conferirEntrada(['--projeto', 'projeto.supabase.invalid'], propria).ok).toBe(false);
    const confirmado = conferirEntrada(['--projeto', 'projeto.supabase.invalid', '--postgres', 'aws-0-sa-east-1.pooler.supabase.com:6543'], propria);
    expect(confirmado.ok ? [] : confirmado.problemas).toEqual([expect.stringMatching(/^POSTGRES_URL_NON_POOLING usa o pooler compartilhado do Supabase/)]);
  });

  // CT-H18 (R0204-01): nenhuma PG*, nem do shell, nem do arquivo, com ou sem arquivo.
  test('PG* do shell ou do arquivo, com ou sem arquivo, recusadas pelo nome (CT-H18)', () => {
    const r = conferirEntrada([...PROJETO], { ...AMBIENTE, PGPORT: '6543', PGDATABASE: 'outro' }, ['--env-file=seed.env'], () => ARQUIVO);
    expect(r.ok ? [] : r.problemas.map((x) => x.split(':')[0])).toEqual(['PGPORT', 'PGDATABASE']);
    expect(r.ok ? '' : r.problemas.join(' ')).not.toMatch(/6543|outro/);
    // Sem arquivo lido também (antes da seção 18, o shell valia).
    const semArquivo = conferirEntrada([...PROJETO], { ...AMBIENTE, PGPORT: '6543' });
    expect(semArquivo.ok ? [] : semArquivo.problemas).toEqual([expect.stringMatching(/^PGPORT: o postgres.js a usaria para montar a conexão por fora da URL/)]);
  });

  // Um caso por linha da tabela da seção 3.2 da revisão da 0.20.4 (CT-H16, CT-H18), e os dois da seção 3.3 (CT-H17).
  describe('cenários da revisão da 0.20.4 no seed', () => {
    const POOLER = 'aws-0-sa-east-1.pooler.supabase.com';
    const HOSPEDADO = { ...AMBIENTE, NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co' };
    const comArquivo = (args: string[], linhas: Record<string, string>) => {
      const ambiente = { ...HOSPEDADO, ...linhas };
      const arquivo = Object.entries(ambiente).map(([k, v]) => `${k}=${v}`).join('\n');
      const r = conferirEntrada(args, ambiente, ['--env-file=seed.env'], () => arquivo);
      return r.ok ? [] : r.problemas;
    };

    test('linha 1: URL do pooler sem usuário, PGUSER e PGPASSWORD no seed.env, --postgres do pooler', () => {
      const r = comArquivo(['--projeto', 'refa', '--postgres', `${POOLER}:6543`], { POSTGRES_URL_NON_POOLING: `postgresql://${POOLER}:6543/postgres?sslmode=verify-full`, PGUSER: 'postgres.refb', PGPASSWORD: 'segredo' }); // scan-secrets:allow (fixture sem segredo real)
      expect(r.map((x) => x.split(':')[0])).toEqual(['PGUSER', 'PGPASSWORD', 'POSTGRES_URL_NON_POOLING']);
      expect(r[2]).toContain('(falta: usuário)');
      expect(r.join(' ')).not.toMatch(/refb|segredo|pooler\.supabase/);
    });

    test('linha 2: options=reference na query', () => {
      const r = comArquivo(['--projeto', 'refa', '--postgres', `${POOLER}:6543`], { POSTGRES_URL_NON_POOLING: `postgresql://postgres:s@${POOLER}:6543/postgres?options=reference%3Drefb` }); // scan-secrets:allow (URL fictícia)
      expect(r).toEqual([expect.stringMatching(/^POSTGRES_URL_NON_POOLING: a URL só aceita o parâmetro sslmode/)]);
    });

    test('linha 3: URL sem porta e PGPORT no seed.env', () => {
      const r = comArquivo(['--projeto', 'refa'], { POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@db.refa.supabase.co/postgres?sslmode=verify-full', PGPORT: '6000' }); // scan-secrets:allow (URL fictícia)
      expect(r).toEqual([expect.stringMatching(/^PGPORT: /), expect.stringMatching(/^POSTGRES_URL_NON_POOLING: .*\(falta: porta\)/)]);
    });

    test('linha 4: URL certa e PGSSL=disable no seed.env', () => {
      const r = comArquivo(['--projeto', 'refa'], { POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full', PGSSL: 'disable' }); // scan-secrets:allow (URL fictícia)
      expect(r).toEqual([expect.stringMatching(/^PGSSL: /)]);
      // Sem a PG*, a mesma URL passa com o ref conferido.
      expect(comArquivo(['--projeto', 'refa'], { POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full' })).toEqual([]); // scan-secrets:allow (URL fictícia)
    });

    test('R0204-02: postgres.refa com host qualquer e o multi-host', () => {
      expect(comArquivo(['--projeto', 'refa'], { POSTGRES_URL_NON_POOLING: 'postgresql://postgres.refa:s@evil.invalid:5432/postgres?sslmode=verify-full' })) // scan-secrets:allow (URL fictícia)
        .toEqual([expect.stringMatching(/^POSTGRES_URL_NON_POOLING ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase/)]);
      expect(comArquivo(['--projeto', 'refa'], { POSTGRES_URL_NON_POOLING: 'postgresql://postgres.refa:s@db.refb.supabase.co,x.invalid/postgres?sslmode=verify-full' })) // scan-secrets:allow (URL fictícia)
        .toContainEqual(expect.stringMatching(/^POSTGRES_URL_NON_POOLING: mais de um host \(vírgula\)/));
    });

    // CT-H19: --papel é só da conferência.
    test('--papel no seed: argumento desconhecido', () => {
      const r = conferirEntrada([...PROJETO, '--papel', 'dono'], AMBIENTE);
      expect(r.ok ? [] : r.problemas).toEqual(['argumento desconhecido: --papel', 'argumento desconhecido: dono']);
    });
  });

  test('variável exportada no shell diferente do arquivo de --env-file: recusa só com o nome (R0020-04)', () => {
    const arquivo = ARQUIVO.replace(/^POSTGRES_URL_NON_POOLING=.*$/m, 'POSTGRES_URL_NON_POOLING=postgresql://u:s@arquivo:5432/postgres?sslmode=verify-full'); // scan-secrets:allow (URL fictícia)
    const r = conferirEntrada([...PROJETO], AMBIENTE, ['--env-file=seed.env'], () => arquivo);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problemas).toHaveLength(1);
    expect(r.problemas[0]).toMatch(/^POSTGRES_URL_NON_POOLING: o valor exportado no shell é diferente do arquivo/);
    expect(r.problemas[0]).not.toContain('arquivo:5432');
    // Igual ao arquivo, ou arquivo que não existe (--env-file-if-exists): segue.
    expect(conferirEntrada([...PROJETO], AMBIENTE, ['--env-file', 'seed.env'], () => ARQUIVO).ok).toBe(true);
    expect(conferirEntrada([...PROJETO], AMBIENTE, ['--env-file-if-exists=.env.local'], () => null).ok).toBe(true);
  });

  test('com arquivo de --env-file, variável que só o shell tem é recusada só com o nome (R0020-14)', () => {
    const semPostgres = ARQUIVO.replace(/^POSTGRES_URL_NON_POOLING=.*\n/m, '');
    const r = conferirEntrada([...PROJETO], AMBIENTE, ['--env-file=seed.env'], () => semPostgres);
    expect(r.ok ? [] : r.problemas).toEqual([
      'POSTGRES_URL_NON_POOLING: vem do shell e não está em nenhum arquivo de --env-file; ponha no arquivo e rode com env -i (docs/provisionamento.md)',
    ]);
    // Opcional também: com arquivo, tudo vem do arquivo.
    const nome = conferirEntrada([...PROJETO], { ...AMBIENTE, ADMIN_NOME: 'Do Shell' }, ['--env-file=seed.env'], () => ARQUIVO);
    expect(nome.ok ? [] : nome.problemas.map((x) => x.split(':')[0])).toEqual(['ADMIN_NOME']);
  });

  test('--projeto obrigatório e igual ao projeto da NEXT_PUBLIC_SUPABASE_URL, sem mostrar o esperado (R0020-15)', () => {
    const sem = conferirEntrada(['--postgres', 'h:5432'], AMBIENTE);
    expect(sem.ok ? [] : sem.problemas).toEqual([expect.stringMatching(/^--projeto <ref> é obrigatório/)]);
    const vazio = conferirEntrada(['--projeto'], AMBIENTE);
    expect(vazio.ok ? [] : vazio.problemas).toContain('--projeto precisa do ref do projeto');
    const outro = conferirEntrada(['--projeto', 'outro.supabase.invalid', '--postgres', 'h:5432'], AMBIENTE);
    expect(outro.ok ? [] : outro.problemas).toEqual(['--projeto não é o projeto da NEXT_PUBLIC_SUPABASE_URL: confira o seed.env contra o inventário da instalação']);
    expect(outro.ok ? '' : outro.problemas.join(' ')).not.toContain('projeto.supabase.invalid');
    // Supabase hospedado: o ref, sem diferença de caixa; o host inteiro não vale.
    const hospedado = { ...AMBIENTE, NEXT_PUBLIC_SUPABASE_URL: 'https://abcd1234.supabase.co', POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@db.abcd1234.supabase.co:5432/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
    expect(conferirEntrada(['--projeto', ' ABCD1234 '], hospedado).ok).toBe(true);
    expect(conferirEntrada(['--projeto', 'abcd1234.supabase.co'], hospedado).ok).toBe(false);
    expect(conferirEntrada(['--projeto', 'efgh5678'], hospedado).ok).toBe(false);
  });

  test('--link-em, --reenviar-convite e o e-mail normalizado; nome padrão', () => {
    const r = conferirEntrada([...PROJETO, '--link-em', '/tmp/x.txt', '--reenviar-convite', '--referencia'], AMBIENTE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.entrada).toMatchObject({ linkEm: '/tmp/x.txt', reenviar: true, referencia: true, email: 'pessoa@example.com', nome: 'Administrador', permiteDemo: false });
    const sem = conferirEntrada([...PROJETO, '--link-em'], AMBIENTE);
    expect(sem.ok ? [] : sem.problemas).toContain('--link-em precisa do caminho do arquivo');
    const flag = conferirEntrada([...PROJETO, '--link-em', '--reenviar-convite'], AMBIENTE);
    expect(flag.ok).toBe(false);
  });

  test('--com-exemplos recusado em Production (CT-BOOT-010)', () => {
    const r = conferirEntrada([...PROJETO, '--com-exemplos'], { ...AMBIENTE, VERCEL_ENV: 'production' });
    expect(r.ok ? [] : r.problemas).toContain('--com-exemplos é recusado com VERCEL_ENV=production: usuário de teste nunca entra no banco real');
  });
});

describe('conferirCaminhoDoLink (CT-H03)', () => {
  test('aceita arquivo fora do repositório', () => {
    expect(conferirCaminhoDoLink(join(PASTA, 'link.txt'))).toEqual({ ok: true, caminho: join(PASTA, 'link.txt') });
  });
  test('recusa dentro do repositório e pasta inexistente', () => {
    expect(conferirCaminhoDoLink(join(RAIZ, 'link.txt'))).toEqual({ ok: false, motivo: 'o arquivo do link precisa ficar fora do repositório' });
    expect(conferirCaminhoDoLink(join(RAIZ, 'scripts', 'link.txt'))).toMatchObject({ ok: false });
    expect(conferirCaminhoDoLink(join(PASTA, 'nao-existe', 'link.txt'))).toEqual({ ok: false, motivo: 'a pasta do arquivo do link não existe' });
  });
});

describe('executarSeed (CT-H01, CT-H02)', () => {
  test('instalação livre: convite pelo Auth, perfil seed, link do hashed_token no arquivo, nunca no terminal', async () => {
    const { p, chamadas } = portas(LIVRE);
    const r = await executarSeed(entrada({ nome: 'Ana Primeira' }), p);
    expect(r.codigo).toBe(0);
    expect(chamadas.demo).toEqual([false]);
    expect(chamadas.links).toEqual([{ tipo: 'invite', email: 'pessoa@example.com', nome: 'Ana Primeira', destino: `${SITE}/confirmar-acesso` }]);
    expect(chamadas.provisionados).toEqual([[CONTA, 'Ana Primeira']]);
    expect(chamadas.gravado).toContain(`${SITE}/confirmar-acesso?token_hash=${HASH}&type=invite`);
    expect(chamadas.gravado).not.toContain('verify');
    const terminal = r.linhas.join('\n');
    expect(terminal).not.toContain(HASH);
    expect(terminal).not.toContain('token_hash=');
    expect(terminal).not.toContain(AMBIENTE.SUPABASE_SECRET_KEY);
    expect(terminal).toContain('Projeto: projeto.supabase.invalid');
  });

  test('as linhas do projeto vão ao terminal antes de qualquer leitura ou escrita (R0020-04)', async () => {
    const { p, chamadas } = portas(LIVRE);
    await executarSeed(entrada(), p);
    expect(chamadas.ordem[0]).toBe('mostrar');
    expect(chamadas.mostradas[0]).toBe('Projeto: projeto.supabase.invalid · ambiente: não informado');
    expect(chamadas.mostradas[1]).toContain('host confirmado por --postgres');
  });

  test('fora de READ COMMITTED: recusa antes do estado, do espelho e do Auth, dizendo o que corrigir (R0020-13)', async () => {
    const { p, chamadas } = portas(LIVRE, { isolamento: 'repeatable read' });
    const r = await executarSeed(entrada(), p);
    expect(r.codigo).toBe(1);
    expect(chamadas.ordem).toEqual(['mostrar', 'isolamento']);
    expect(chamadas.demo).toEqual([]);
    expect(chamadas.abertos).toBe(0);
    expect(r.linhas.at(-1)).toContain('está em repeatable read, não em READ COMMITTED');
    expect(r.linhas.at(-1)).toContain('default_transaction_isolation');
    // Valor fora do formato não vai ao terminal.
    const estranho = portas(LIVRE, { isolamento: 'x; drop' });
    expect((await executarSeed(entrada(), estranho.p)).linhas.at(-1)).toContain('está em desconhecido');
  });

  test('o 25000 que ainda chegue do banco diz o que corrigir (R0020-13)', async () => {
    const { p } = portas(LIVRE, { provisionar: async () => { throw Object.assign(new Error('x'), { code: '25000' }); } });
    const r = await executarSeed(entrada(), p);
    expect(r.codigo).toBe(1);
    expect(r.linhas.at(-1)).toContain('Falhou (25000): a transação do banco não está em READ COMMITTED');
    expect(r.linhas.at(-1)).toContain('a conta marcada como do seed é retomada');
    expect(mensagemDaFalha('link', '25000', false)).toMatch(/default_transaction_isolation .* e rode de novo\.$/);
  });

  test('convite: a marca do servidor logo depois da conta e antes do perfil (R0020-01)', async () => {
    const { p, chamadas } = portas(LIVRE);
    expect((await executarSeed(entrada(), p)).codigo).toBe(0);
    expect(chamadas.marcadas).toEqual([CONTA]);
    expect(chamadas.ordem.filter((o) => o !== 'mostrar' && o !== 'estado' && o !== 'isolamento')).toEqual(['gerarLink', 'marcarConta', 'provisionar']);
  });

  test('a marca falha: nenhum perfil, arquivo descartado, conta órfã no terminal (R0020-01, R0020-08)', async () => {
    const { p, chamadas } = portas(LIVRE, { marcar: async () => { throw Object.assign(new Error('x'), { code: 'unexpected_failure' }); } });
    const r = await executarSeed(entrada(), p);
    expect(r.codigo).toBe(1);
    expect(chamadas.provisionados).toEqual([]);
    expect(chamadas.descartado).toBe(true);
    expect(r.linhas.at(-1)).toContain('(unexpected_failure)');
    expect(r.linhas.at(-1)).toContain('ficou órfã');
  });

  test('retomada e reenvio não marcam a conta: só a que já tem a marca é retomada', async () => {
    const a = portas({ ...LIVRE, conta_id: CONTA, conta_do_seed: true });
    expect((await executarSeed(entrada(), a.p)).codigo).toBe(0);
    const b = portas({ ...LIVRE, conta_id: CONTA, perfil: PERFIL_SEED });
    expect((await executarSeed(entrada({ reenviar: true }), b.p)).codigo).toBe(0);
    expect([...a.chamadas.marcadas, ...b.chamadas.marcadas]).toEqual([]);
  });

  test('retomada e reenvio: a conta do generateLink precisa ser a do estado (R0020-09)', async () => {
    const outra = '22222222-2222-4222-8222-222222222222';
    for (const estado of [{ ...LIVRE, conta_id: CONTA, conta_do_seed: true }, { ...LIVRE, conta_id: CONTA, perfil: PERFIL_SEED }]) {
      for (const conta of [outra, null]) {
        const { p, chamadas } = portas(estado, { conta });
        const r = await executarSeed(entrada({ reenviar: true }), p);
        expect(r.codigo).toBe(1);
        expect(r.linhas.at(-1)).toContain('conta_diferente');
        expect(chamadas.provisionados).toEqual([]);
        expect(chamadas.gravado).toBeNull();
        expect(chamadas.descartado).toBe(true);
      }
    }
  });

  test('o reenvio avisa que o link anterior pode continuar valendo (R0020-05)', async () => {
    const { p } = portas({ ...LIVRE, conta_id: CONTA, perfil: PERFIL_SEED });
    const r = await executarSeed(entrada({ reenviar: true }), p);
    expect(r.linhas.join('\n')).toContain('O link anterior pode continuar valendo');
  });

  test('o arquivo falha depois do perfil: manda usar --reenviar-convite (R0020-08)', async () => {
    const { p, chamadas } = portas(LIVRE, { gravar: async () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }); } });
    const r = await executarSeed(entrada(), p);
    expect(r.codigo).toBe(1);
    expect(chamadas.provisionados).toHaveLength(1);
    expect(r.linhas.at(-1)).toContain('--reenviar-convite');
  });

  test('sem --link-em, fora do repositório ou arquivo existente: nada no Auth nem no banco', async () => {
    for (const [e, abrir] of [
      [entrada({ linkEm: null }), undefined],
      [entrada({ linkEm: join(RAIZ, 'link.txt') }), undefined],
      [entrada(), async () => { throw new Error('EEXIST'); }],
    ] as const) {
      const { p, chamadas } = portas(LIVRE, abrir ? { abrir } : {});
      const r = await executarSeed(e, p);
      expect(r.codigo).toBe(1);
      expect(chamadas.links).toEqual([]);
      expect(chamadas.provisionados).toEqual([]);
      // R0020-07: o espelho é alinhado mesmo assim, e o texto diz isso.
      expect(chamadas.demo).toEqual([false]);
      expect((await executarSeed(e, portas(LIVRE, abrir ? { abrir } : {}).p)).linhas.at(-1)).not.toContain('Nada alterado no Auth.');
    }
  });

  test('hashed_token ausente ou fora do formato: arquivo descartado, nenhum perfil', async () => {
    for (const hash of [null, 'com espaço']) {
      const { p, chamadas } = portas(LIVRE, { hash });
      const r = await executarSeed(entrada(), p);
      expect(r.codigo).toBe(1);
      expect(r.linhas.at(-1)).toContain('sem_link');
      expect(chamadas.descartado).toBe(true);
      expect(chamadas.gravado).toBeNull();
      expect(chamadas.provisionados).toEqual([]);
    }
  });

  test('o banco recusa: arquivo descartado, só o código do erro no terminal', async () => {
    const erro = Object.assign(new Error('conta existente não é a do provisionamento'), { code: '42501' });
    const { p, chamadas } = portas(LIVRE, { provisionar: async () => { throw erro; } });
    const r = await executarSeed(entrada(), p);
    expect(r.codigo).toBe(1);
    // R0020-08: o banco recusou depois do convite; a conta nova ficou órfã, e rodar de novo não retoma.
    expect(r.linhas.at(-1)).toContain('Falhou (42501)');
    expect(r.linhas.at(-1)).toContain('ficou órfã');
    expect(r.linhas.at(-1)).not.toContain('retoma de onde parou');
    expect(chamadas.descartado).toBe(true);
    expect(chamadas.gravado).toBeNull();
  });

  test('bootstrap concluído: nada com a conta existente, recusa com e-mail novo (RN-549)', async () => {
    const com = portas({ ...LIVRE, bootstrap_concluido: true, conta_id: CONTA, perfil: { ...PERFIL_SEED, pendente: false } });
    expect((await executarSeed(entrada(), com.p)).codigo).toBe(0);
    const sem = portas({ ...LIVRE, bootstrap_concluido: true });
    const r = await executarSeed(entrada(), sem.p);
    expect(r.codigo).toBe(1);
    expect(r.linhas.at(-1)).toBe('Instalação já tem administrador; convide novos administradores pelo painel.');
    expect([...com.chamadas.links, ...sem.chamadas.links]).toEqual([]);
  });

  test('perfil do seed pendente: nada sem --reenviar-convite; com ele, link de recovery sem novo perfil', async () => {
    const estado = { ...LIVRE, conta_id: CONTA, perfil: PERFIL_SEED };
    const a = portas(estado);
    const ra = await executarSeed(entrada(), a.p);
    expect(ra.codigo).toBe(0);
    expect(ra.linhas.at(-1)).toContain('--reenviar-convite');
    expect(a.chamadas.abertos).toBe(0);
    const b = portas(estado);
    const rb = await executarSeed(entrada({ reenviar: true }), b.p);
    expect(rb.codigo).toBe(0);
    expect(b.chamadas.links).toEqual([{ tipo: 'recovery', email: 'pessoa@example.com', destino: `${SITE}/confirmar-acesso` }]);
    expect(b.chamadas.provisionados).toEqual([]);
    expect(b.chamadas.gravado).toContain(`token_hash=${HASH}&type=recovery`);
  });

  test('conta existente de outra origem: nada alterado, nunca promovida', async () => {
    for (const perfil of [{ ...PERFIL_SEED, origem: 'manual', administrador: false }, { ...PERFIL_SEED, origem: 'convite' }]) {
      const { p, chamadas } = portas({ ...LIVRE, conta_id: CONTA, perfil });
      const r = await executarSeed(entrada({ reenviar: true }), p);
      expect(r.codigo).toBe(0);
      expect(r.linhas.at(-1)).toContain('não promove');
      expect(chamadas.links).toEqual([]);
      expect(chamadas.provisionados).toEqual([]);
    }
  });

  test('outro administrador ativo: recusa antes do Auth', async () => {
    const { p, chamadas } = portas({ ...LIVRE, outros_administradores: 1 });
    expect((await executarSeed(entrada(), p)).codigo).toBe(1);
    expect(chamadas.links).toEqual([]);
  });

  test('conta do Auth sem perfil: retoma só a criada pelo seed (recovery e perfil); recusa a outra', async () => {
    const a = portas({ ...LIVRE, conta_id: CONTA, conta_do_seed: true });
    const ra = await executarSeed(entrada({ nome: 'Ana' }), a.p);
    expect(ra.codigo).toBe(0);
    expect(a.chamadas.links[0]?.tipo).toBe('recovery');
    expect(a.chamadas.provisionados).toEqual([[CONTA, 'Ana']]);
    expect(a.chamadas.gravado).toContain('type=recovery');
    const b = portas({ ...LIVRE, conta_id: CONTA, conta_do_seed: false });
    expect((await executarSeed(entrada(), b.p)).codigo).toBe(1);
    expect(b.chamadas.links).toEqual([]);
    expect(b.chamadas.provisionados).toEqual([]);
  });

  test('convite sem a conta na resposta do Auth: falha sem perfil', async () => {
    const { p, chamadas } = portas(LIVRE);
    p.gerarLink = async () => ({ usuarioId: null, hash: HASH });
    const r = await executarSeed(entrada(), p);
    expect(r.codigo).toBe(1);
    expect(r.linhas.at(-1)).toContain('sem_usuario');
    expect(chamadas.provisionados).toEqual([]);
  });

  test('estado fora do formato ou sem a instalação: recusa sem tocar em nada', async () => {
    for (const estado of [{ ...LIVRE, extra: 1 }, null, { ...LIVRE, instalacao: false }]) {
      const { p, chamadas } = portas(estado);
      expect((await executarSeed(entrada(), p)).codigo).toBe(1);
      expect(chamadas.demo).toEqual([]);
      expect(chamadas.links).toEqual([]);
    }
  });

  test('--com-exemplos sai com 2; --referencia só avisa', async () => {
    const a = portas(LIVRE);
    expect((await executarSeed(entrada({ comExemplos: true }), a.p)).codigo).toBe(2);
    expect(a.chamadas.demo).toEqual([]);
    const b = portas({ ...LIVRE, conta_id: CONTA, perfil: PERFIL_SEED });
    const r = await executarSeed(entrada({ referencia: true }), b.p);
    expect(r.linhas.join('\n')).toContain('20261205120700');
  });

  test('mensagemDaFalha pela etapa (R0020-08)', () => {
    expect(mensagemDaFalha('auth', 'over_email_send_rate_limit', true)).toContain('Nada foi gravado no perfil');
    expect(mensagemDaFalha('banco', '08006', true)).toContain('retomada');
    expect(mensagemDaFalha('banco', '42501', false)).not.toContain('órfã');
    expect(mensagemDaFalha('arquivo', 'ENOSPC', false)).toContain('--reenviar-convite');
  });

  test('codigoDoErro só devolve código curto', () => {
    expect(codigoDoErro(Object.assign(new Error('x'), { code: '23505' }))).toBe('23505');
    expect(codigoDoErro(new Error('sem_link'))).toBe('sem_link');
    expect(codigoDoErro(new Error('mensagem longa com dado pessoal@exemplo'))).toBe('desconhecido');
    expect(codigoDoErro('texto')).toBe('desconhecido');
    // Seção 19: os códigos do TLS chegam ao terminal, como diz a tabela do runbook.
    for (const c of ['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'ERR_TLS_CERT_ALTNAME_INVALID']) {
      expect(codigoDoErro(Object.assign(new Error('x'), { code: c }))).toBe(c);
    }
  });
});

describe('fonte do seed (CT-H04)', () => {
  const fonte = readFileSync(join(RAIZ, 'scripts', 'seed.ts'), 'utf8');
  const codigo = fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  test('o link sai de linkDeAcesso com o hashed_token, nunca do action_link nem de inviteUserByEmail', () => {
    expect(codigo).toContain('hashed_token');
    expect(codigo).toContain('linkDeAcesso(');
    expect(codigo).not.toContain('action_link');
    expect(codigo).not.toContain('inviteUserByEmail');
  });

  test('o arquivo do link é criado novo (O_EXCL) e com modo 0600', () => {
    expect(codigo).toMatch(/O_CREAT \| constants\.O_EXCL, 0o600/);
  });

  test('a marca do seed vai em app_metadata pelo updateUserById, nunca decidida pelo metadado de usuário (R0020-01)', () => {
    expect(codigo).toMatch(/updateUserById\(usuarioId, \{ app_metadata: \{ feedsm_origem: 'seed' \} \}\)/);
    expect(codigo).not.toMatch(/user_metadata/);
  });

  test('a guarda de execução direta é import.meta.main e recusa sem ele (R0020-03, PEND-255)', () => {
    expect(codigo).toContain('execucaoDireta(import.meta.main)');
    expect(codigo).toMatch(/if \(execucao === 'sem_suporte'\) \{\n  console\.error\(NODE_SEM_SUPORTE\);\n  process\.exitCode = 1;/);
    expect(codigo).not.toContain('process.argv[1]');
  });

  test('o isolamento é lido pela própria conexão, num comando avulso, antes do estado (R0020-13)', () => {
    expect(codigo).toContain("select current_setting('transaction_isolation') as nivel");
  });
});

describe('execução direta no Node (CT-H05)', () => {
  const rodar = (script: string) =>
    spawnSync(process.execPath, [script], { env: {} as unknown as NodeJS.ProcessEnv, encoding: 'utf8', cwd: tmpdir() });

  test('node scripts/seed.ts sem ambiente: sai com 1 e lista o que falta, sem pilha de erro', () => {
    const r = rodar(join(RAIZ, 'scripts', 'seed.ts'));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Seed recusado:');
    expect(r.stderr).toContain('ADMIN_EMAIL: não definida');
  });

  // R0020-03: pela comparação antiga com process.argv[1], estes caminhos saíam com 0 sem fazer nada.
  test('pelo symlink com espaço e pela pasta com acento: sai com 1, nunca 0 em silêncio', () => {
    const comEspaco = join(PASTA, 'repo com espaço');
    symlinkSync(RAIZ, comEspaco);
    const acento = join(PASTA, 'Área de Trabalho');
    mkdirSync(acento);
    symlinkSync(RAIZ, join(acento, 'repo'));
    for (const base of [comEspaco, join(acento, 'repo')]) {
      const r = rodar(join(base, 'scripts', 'seed.ts'));
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('Seed recusado:');
    }
  });
});

// Seção 19 da spec 0020 (revisão da 0.20.5): os cenários no seed.
describe('cenários da revisão da 0.20.5 no seed (CT-H21 a CT-H23)', () => {
  const HOSPEDADO = { ...AMBIENTE, NEXT_PUBLIC_SUPABASE_URL: 'https://refa.supabase.co', POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@db.refa.supabase.co:5432/postgres?sslmode=verify-full' }; // scan-secrets:allow (URL fictícia)
  const REFA = ['--projeto', 'refa'];
  const comArquivo = (args: string[], linhas: Record<string, string>, lerCa?: (c: string) => string | null) => {
    const ambiente = { ...HOSPEDADO, ...linhas };
    const arquivo = Object.entries(ambiente).map(([k, v]) => `${k}=${v}`).join('\n');
    return conferirEntrada(args, ambiente, ['--env-file=seed.env'], () => arquivo, lerCa);
  };
  const problemas = (r: ReturnType<typeof comArquivo>) => (r.ok ? [] : r.problemas);
  let CA_PEM = '';
  beforeAll(() => {
    // Seção 20 (R0207-05): configuração própria do openssl, sem depender do openssl.cnf do sistema.
    CA_PEM = readFileSync(gerarCa(PASTA, 'ca').certificado, 'utf8');
  });

  test('CT-H21: sslmode require, prefer, allow ou ausente recusado; verify-full passa', () => {
    for (const q of ['', '?sslmode=require', '?sslmode=prefer', '?sslmode=allow', '?sslmode=disable']) {
      const r = problemas(comArquivo(REFA, { POSTGRES_URL_NON_POOLING: `postgresql://postgres:s@db.refa.supabase.co:5432/postgres${q}` })); // scan-secrets:allow (URL fictícia)
      expect(r, q).toEqual([expect.stringMatching(/^POSTGRES_URL_NON_POOLING: a URL precisa de sslmode=verify-full/)]);
    }
    expect(comArquivo(REFA, {})).toMatchObject({ ok: true, entrada: { ca: null } });
  });

  test('CT-H22: --ca-postgres lido antes de conectar; inválido, repetido ou sem TLS recusado', () => {
    const lerCa = (c: string) => (c === '/ca/supabase.crt' ? CA_PEM : c === '/ca/lixo.crt' ? 'lixo' : null);
    expect(comArquivo([...REFA, '--ca-postgres', '/ca/supabase.crt'], {}, lerCa)).toMatchObject({ ok: true, entrada: { ca: [CA_PEM.trim()] } });
    expect(problemas(comArquivo([...REFA, '--ca-postgres', '/ca/lixo.crt'], {}, lerCa))).toEqual([expect.stringMatching(/^--ca-postgres: nenhum certificado PEM/)]);
    expect(problemas(comArquivo([...REFA, '--ca-postgres', '/ca/nao.crt'], {}, lerCa))).toEqual(['--ca-postgres: o arquivo não existe ou não é um arquivo regular']);
    expect(problemas(comArquivo([...REFA, '--ca-postgres', '/ca/supabase.crt', '--ca-postgres', '/ca/supabase.crt'], {}, lerCa))).toContain('--ca-postgres repetido: passe uma vez só');
    const local = { NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321', POSTGRES_URL_NON_POOLING: 'postgresql://postgres:s@localhost:54322/postgres' }; // scan-secrets:allow (URL fictícia)
    expect(problemas(comArquivo(['--projeto', 'localhost:54321', '--postgres', 'localhost:54322', '--ca-postgres', '/ca/supabase.crt'], local, lerCa)))
      .toEqual(['--ca-postgres só vale com sslmode=verify-full na POSTGRES_URL_NON_POOLING (docs/provisionamento.md)']);
    expect(comArquivo(['--projeto', 'localhost:54321', '--postgres', 'localhost:54322'], local).ok).toBe(true);
  });

  test('CT-H23: as variáveis do Node, no arquivo ou no shell, recusadas pelo nome', () => {
    for (const nome of ['NODE_TLS_REJECT_UNAUTHORIZED', 'NODE_OPTIONS', 'NODE_EXTRA_CA_CERTS', 'NODE_USE_SYSTEM_CA', 'SSL_CERT_FILE', 'NODE_PATH']) {
      const r = problemas(comArquivo(REFA, { [nome]: '0' }));
      expect(r, nome).toContainEqual(expect.stringMatching(new RegExp(`^${nome}: variável do Node`)));
      const soShell = conferirEntrada(REFA, { ...HOSPEDADO, [nome]: '0' });
      expect(soShell.ok ? [] : soShell.problemas, nome).toContainEqual(expect.stringMatching(new RegExp(`^${nome}: variável do Node`)));
    }
    expect(conferirEntrada(REFA, { ...HOSPEDADO, NODE: '/usr/bin/node', NODE_ENV: 'production' }).ok).toBe(true);
  });
});

describe('cenários da revisão da 0.20.7 no seed (CT-H21 emendado, CT-H27)', () => {
  const comArquivo = (args: string[], linhas: Record<string, string>, execArgv: string[] = ['--env-file=seed.env']) => {
    const ambiente = { ...AMBIENTE, ...linhas };
    const arquivo = Object.entries(ambiente).map(([k, v]) => `${k}=${v}`).join('\n');
    const r = conferirEntrada(args, ambiente, execArgv, () => arquivo);
    return r.ok ? [] : r.problemas;
  };

  // R0207-01: localhost. e 127.0.0.1. iriam ao DNS; sem TLS, só o host exato.
  test('CT-H21 (emenda): host local com ponto final sem TLS recusado, mesmo com --postgres sem o ponto', () => {
    const local = { NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321' };
    for (const host of ['localhost.', '127.0.0.1.']) {
      for (const q of ['', '?sslmode=disable']) {
        const r = comArquivo(['--projeto', 'localhost:54321', '--postgres', `${host.slice(0, -1)}:54322`], { ...local, POSTGRES_URL_NON_POOLING: `postgresql://postgres:s@${host}:54322/postgres${q}` }); // scan-secrets:allow (URL fictícia)
        expect(r, `${host}${q}`).toEqual([expect.stringMatching(/^POSTGRES_URL_NON_POOLING: host local com ponto final/)]);
      }
    }
    for (const host of ['localhost', '127.0.0.1']) {
      expect(comArquivo(['--projeto', 'localhost:54321', '--postgres', `${host}:54322`], { ...local, POSTGRES_URL_NON_POOLING: `postgresql://postgres:s@${host}:54322/postgres` }), host).toEqual([]); // scan-secrets:allow (URL fictícia)
    }
  });

  // R0207-03: só --env-file e --env-file-if-exists na linha de comando do node.
  test('CT-H27: flag do Node fora da lista permitida recusada, só pelo nome', () => {
    for (const flag of ['--use-system-ca', '--use-openssl-ca', '--openssl-config=/tmp/o.cnf', '--tls-keylog=/tmp/chaves.log', '--require=/tmp/x.cjs', '--import=/tmp/x.mjs', '--use-env-proxy', '--inspect', '--experimental-loader=/tmp/x.mjs']) {
      const r = comArquivo([...PROJETO], {}, [flag, '--env-file=seed.env']);
      expect(r, flag).toEqual([expect.stringMatching(new RegExp(`^flags do Node fora da lista permitida: ${flag.split('=')[0]}; só --env-file e --env-file-if-exists`))]);
      expect(r.join(' '), flag).not.toContain('/tmp/');
    }
    expect(comArquivo([...PROJETO], {}, ['--require', '/tmp/x.cjs', '--env-file', 'seed.env'])).toEqual([expect.stringMatching(/^flags do Node fora da lista permitida: --require, \(argumento de outra flag\);/)]);
    expect(comArquivo([...PROJETO], {}, ['--env-file', 'seed.env', '--env-file-if-exists=.env.local'])).toEqual([]);
    // Seção 21 (R0210-04): o argumento depois de --env-file que começa com - é recusado pelo nome, sem o valor.
    const r = comArquivo([...PROJETO], {}, ['--env-file', '--import=/tmp/x.mjs', '--env-file=seed.env']);
    expect(r).toEqual([expect.stringMatching(/^flags do Node fora da lista permitida: --env-file seguido de --import; só --env-file e --env-file-if-exists/)]);
    expect(r.join(' ')).not.toContain('/tmp/');
  });
});
