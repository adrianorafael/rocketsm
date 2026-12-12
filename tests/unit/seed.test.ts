// Seed do primeiro administrador (spec 0002: CT-B12; spec 0020: CT-H01 a CT-H05).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import {
  codigoDoErro, conferirCaminhoDoLink, conferirEntrada, executarSeed,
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
  POSTGRES_URL: 'postgresql://u:s@h:6543/postgres', // scan-secrets:allow (URL fictícia)
  FEEDSM_PERMITE_DEMO: 'false',
};
const SITE = AMBIENTE.NEXT_PUBLIC_SITE_URL;
const HASH = 'a1b2c3d4e5f6';
const ACTION_LINK = 'https://projeto.supabase.invalid/auth/v1/verify?token=OUTRO&type=invite';

function entrada(o: Partial<EntradaDoSeed> = {}): EntradaDoSeed {
  const r = conferirEntrada([], AMBIENTE);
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
function portas(estado: unknown, o: { hash?: string | null; provisionar?: () => Promise<string>; abrir?: () => Promise<never> } = {}) {
  const chamadas = { links: [] as PedidoDeLink[], provisionados: [] as [string, string][], demo: [] as boolean[], gravado: null as string | null, descartado: false, abertos: 0 };
  const p: PortasDoSeed = {
    estado: async () => estado,
    sincronizarDemo: async (v) => { chamadas.demo.push(v); return true; },
    provisionar: async (id, nome) => { chamadas.provisionados.push([id, nome]); return o.provisionar ? o.provisionar() : 'criado'; },
    gerarLink: async (pedido) => {
      chamadas.links.push(pedido);
      // O Auth devolve também o action_link: o seed nunca o vê nem o usa.
      void ACTION_LINK;
      return { usuarioId: pedido.tipo === 'invite' ? CONTA : null, hash: o.hash === undefined ? HASH : o.hash };
    },
    abrirArquivo: async () => {
      if (o.abrir) return o.abrir();
      chamadas.abertos++;
      return { gravar: async (t) => { chamadas.gravado = t; }, descartar: async () => { chamadas.descartado = true; } };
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

  test('sem POSTGRES_URL nem POSTGRES_URL_NON_POOLING: recusa; a sem pooler tem preferência', () => {
    const { POSTGRES_URL: _, ...sem } = AMBIENTE;
    void _;
    const r = conferirEntrada([], sem);
    expect(r.ok ? [] : r.problemas).toContain('POSTGRES_URL_NON_POOLING: não definida (ou POSTGRES_URL)');
    const d = conferirEntrada([], { ...AMBIENTE, POSTGRES_URL_NON_POOLING: 'postgresql://u:s@h:5432/postgres' }); // scan-secrets:allow (URL fictícia)
    expect(d.ok && d.entrada.postgresUrl.endsWith(':5432/postgres')).toBe(true);
  });

  test('--link-em, --reenviar-convite e o e-mail normalizado; nome padrão', () => {
    const r = conferirEntrada(['--link-em', '/tmp/x.txt', '--reenviar-convite', '--referencia'], AMBIENTE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.entrada).toMatchObject({ linkEm: '/tmp/x.txt', reenviar: true, referencia: true, email: 'pessoa@example.com', nome: 'Administrador', permiteDemo: false });
    const sem = conferirEntrada(['--link-em'], AMBIENTE);
    expect(sem.ok ? [] : sem.problemas).toContain('--link-em precisa do caminho do arquivo');
    const flag = conferirEntrada(['--link-em', '--reenviar-convite'], AMBIENTE);
    expect(flag.ok).toBe(false);
  });

  test('--com-exemplos recusado em Production (CT-BOOT-010)', () => {
    const r = conferirEntrada(['--com-exemplos'], { ...AMBIENTE, VERCEL_ENV: 'production' });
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
    expect(r.linhas.at(-1)).toBe('Falhou (42501). Rode de novo: o seed retoma de onde parou.');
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

  test('codigoDoErro só devolve código curto', () => {
    expect(codigoDoErro(Object.assign(new Error('x'), { code: '23505' }))).toBe('23505');
    expect(codigoDoErro(new Error('sem_link'))).toBe('sem_link');
    expect(codigoDoErro(new Error('mensagem longa com dado pessoal@exemplo'))).toBe('desconhecido');
    expect(codigoDoErro('texto')).toBe('desconhecido');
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
});

describe('execução direta no Node (CT-H05)', () => {
  test('node scripts/seed.ts sem ambiente: sai com 1 e lista o que falta, sem pilha de erro', () => {
    const r = spawnSync(process.execPath, [join(RAIZ, 'scripts', 'seed.ts')], { env: {} as unknown as NodeJS.ProcessEnv, encoding: 'utf8', cwd: tmpdir() });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Seed recusado:');
    expect(r.stderr).toContain('ADMIN_EMAIL: não definida');
  });
});
