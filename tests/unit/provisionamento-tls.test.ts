// TLS da conexão do operador (spec 0020, seção 19; R0205-01, PEND-341): a CA
// de --ca-postgres (CT-H22) e um servidor Postgres falso local, com
// certificado gerado na hora pelo openssl (nenhuma chave entra no
// repositório). Reproduz o cenário da revisão da 0.20.5 (seção 3.2): com
// `require`, o portão recusa antes de abrir socket; com `verify-full` sem a
// CA, o cliente recusa o certificado antes de mandar o StartupMessage e a
// senha, também com NODE_TLS_REJECT_UNAUTHORIZED=0 no processo; com a CA,
// o TLS fecha.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TLSSocket } from 'node:tls';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { abrirConexaoConferida, lerCaDoPostgres } from '@/scripts/provisionar/ambiente';

const PASTA = mkdtempSync(join(tmpdir(), 'feedsm-tls-'));
afterAll(() => rmSync(PASTA, { recursive: true, force: true }));

/** Gera um certificado autoassinado (CA ou não) para localhost; devolve os caminhos. */
function gerar(nome: string, ca: boolean): { chave: string; certificado: string } {
  const chave = join(PASTA, `${nome}.key`);
  const certificado = join(PASTA, `${nome}.crt`);
  const extras = ca ? [] : ['-addext', 'basicConstraints=critical,CA:FALSE'];
  const r = spawnSync('openssl', [
    'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-keyout', chave, '-out', certificado,
    '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', ...extras,
  ], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`openssl falhou: ${r.stderr}`);
  return { chave, certificado };
}

let CA: { chave: string; certificado: string };
let FOLHA: { chave: string; certificado: string };
beforeAll(() => {
  CA = gerar('ca', true);
  FOLHA = gerar('folha', false);
});

const lerArquivo = (c: string) => {
  try {
    return readFileSync(c, 'utf8');
  } catch {
    return null;
  }
};

describe('lerCaDoPostgres (CT-H22)', () => {
  test('a CA válida é lida; o conteúdo vai inteiro, um PEM por certificado', () => {
    const r = lerCaDoPostgres(CA.certificado, lerArquivo);
    expect(r).toEqual({ ok: true, certificados: [readFileSync(CA.certificado, 'utf8').trim()] });
    const dupla = join(PASTA, 'dupla.crt');
    writeFileSync(dupla, readFileSync(CA.certificado, 'utf8') + '\n' + readFileSync(CA.certificado, 'utf8'));
    expect(lerCaDoPostgres(dupla, lerArquivo)).toMatchObject({ ok: true, certificados: [expect.any(String), expect.any(String)] });
  });

  test('inexistente, vazio, sem certificado, PEM inválido, não CA e fora do prazo: recusados sem o caminho', () => {
    const vazio = join(PASTA, 'vazio.crt');
    writeFileSync(vazio, '');
    const invalido = join(PASTA, 'invalido.crt');
    writeFileSync(invalido, '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n');
    const casos: [string, RegExp, Date?][] = [
      [join(PASTA, 'nao-existe.crt'), /não existe ou não é um arquivo regular/],
      [PASTA, /não existe ou não é um arquivo regular/],
      [vazio, /nenhum certificado PEM/],
      [CA.chave, /nenhum certificado PEM/],
      [invalido, /certificado PEM inválido/],
      [FOLHA.certificado, /não é de CA/],
      [CA.certificado, /fora do prazo de validade/, new Date(Date.now() + 10 * 86_400_000)],
      [CA.certificado, /fora do prazo de validade/, new Date(Date.now() - 10 * 86_400_000)],
    ];
    for (const [caminho, motivo, agora] of casos) {
      const r = lerCaDoPostgres(caminho, undefined, agora);
      expect(r.ok, caminho).toBe(false);
      const problema = r.ok ? '' : r.problema;
      expect(problema, caminho).toMatch(motivo);
      expect(problema).not.toContain(PASTA);
    }
  });
});

/** ErrorResponse FATAL 28P01: o cliente desiste sem tentar de novo. */
function erroFatal(): Buffer {
  const campos = Buffer.from('SFATAL\0C28P01\0Mfalso\0\0', 'latin1');
  const cabeca = Buffer.alloc(5);
  cabeca.write('E', 0, 'latin1');
  cabeca.writeUInt32BE(campos.length + 4, 1);
  return Buffer.concat([cabeca, campos]);
}

/**
 * Servidor Postgres falso: responde 'S' ao SSLRequest, fecha o TLS e guarda,
 * por conexão, o que recebe depois. Cada teste olha só as conexões abertas
 * nele (o Terminate de uma conexão antiga chega à lista dela, não à nova).
 */
type Sessao = { tlsFechado: boolean; recebido: Buffer[] };
type Falso = { porta: number; sessoes: Sessao[]; servidor: Server };

function subirFalso(): Promise<Falso> {
  const falso: Falso = { porta: 0, sessoes: [], servidor: createServer() };
  falso.servidor.on('connection', (socket: Socket) => {
    const sessao: Sessao = { tlsFechado: false, recebido: [] };
    falso.sessoes.push(sessao);
    socket.once('data', () => {
      // SSLRequest (8 bytes): aceita o TLS.
      socket.write('S');
      const tls = new TLSSocket(socket, { isServer: true, key: readFileSync(CA.chave), cert: readFileSync(CA.certificado) });
      tls.on('secure', () => {
        sessao.tlsFechado = true;
      });
      tls.on('data', (x: Buffer) => {
        sessao.recebido.push(x);
        // Ao StartupMessage, pede a senha em claro (AuthenticationCleartextPassword), como o atacante da revisão.
        if (sessao.recebido.length === 1) tls.write(Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 3]));
        else tls.end(erroFatal());
      });
      tls.on('error', () => undefined);
    });
    socket.on('error', () => undefined);
  });
  return new Promise((ok) => {
    falso.servidor.listen(0, '127.0.0.1', () => {
      falso.porta = (falso.servidor.address() as { port: number }).port;
      ok(falso);
    });
  });
}

async function consultar(url: string, ca: string[] | null): Promise<string> {
  const r = abrirConexaoConferida(url, 'X', ca, { onnotice: () => undefined });
  if (!r.ok) return `recusado: ${r.problemas.join(' ')}`;
  try {
    await r.sql`select 1`;
    return 'conectou';
  } catch (erro) {
    return String((erro as { code?: string }).code ?? (erro as Error).message);
  } finally {
    await r.sql.end({ timeout: 0 });
  }
}

describe('servidor falso local com certificado autoassinado (CT-H22, cenário da revisão da 0.20.5)', () => {
  let falso: Falso;
  beforeAll(async () => {
    falso = await subirFalso();
  });
  afterAll(() => new Promise<void>((ok) => falso.servidor.close(() => ok())));
  afterEach(() => {
    vi.unstubAllEnvs();
    falso.sessoes = [];
  });

  const url = (q: string, host = 'localhost') => `postgresql://postgres:senha-do-dono@${host}:${falso.porta}/postgres${q}`; // scan-secrets:allow (URL fictícia)

  test('require, prefer e allow: recusados antes de abrir qualquer socket, no local e fora dele', async () => {
    for (const q of ['?sslmode=require', '?sslmode=prefer', '?sslmode=allow', '?sslmode=verify-ca']) {
      for (const host of ['localhost', 'db.refa.supabase.co']) {
        const r = await consultar(url(q, host), null);
        expect(r, `${host}${q}`).toMatch(/^recusado: X: a URL precisa de sslmode=verify-full/);
        expect(r).not.toContain('senha-do-dono');
      }
    }
    expect(falso.sessoes).toEqual([]);
  });

  test('verify-full sem a CA: o certificado autoassinado é recusado, e o servidor não recebe nem o StartupMessage', async () => {
    const r = await consultar(url('?sslmode=verify-full'), null);
    expect(r).toMatch(/SELF_SIGNED|UNABLE_TO_VERIFY/);
    expect(falso.sessoes).toEqual([{ tlsFechado: false, recebido: [] }]);
  });

  test('verify-full com NODE_TLS_REJECT_UNAUTHORIZED=0 no processo: o rejectUnauthorized explícito vence, recusa igual', async () => {
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    const r = await consultar(url('?sslmode=verify-full'), null);
    expect(r).toMatch(/SELF_SIGNED|UNABLE_TO_VERIFY/);
    expect(falso.sessoes).toEqual([{ tlsFechado: false, recebido: [] }]);
  });

  test('verify-full com a CA de --ca-postgres: o TLS fecha e só então o StartupMessage sai', async () => {
    const ca = lerCaDoPostgres(CA.certificado, lerArquivo);
    if (!ca.ok) throw new Error(ca.problema);
    expect(await consultar(url('?sslmode=verify-full'), ca.certificados)).toBe('28P01');
    expect(falso.sessoes).toHaveLength(1);
    expect(falso.sessoes[0]!.tlsFechado).toBe(true);
    // O StartupMessage e, só depois da verificação, a senha (com a CA certa, o servidor é o do inventário).
    expect(Buffer.concat(falso.sessoes[0]!.recebido).toString('latin1')).toContain('senha-do-dono');
  });

  test('verify-full com outra CA: recusa o certificado do servidor', async () => {
    const outra = gerar('outra', true);
    const ca = lerCaDoPostgres(outra.certificado, lerArquivo);
    if (!ca.ok) throw new Error(ca.problema);
    const r = await consultar(url('?sslmode=verify-full'), ca.certificados);
    expect(r).toMatch(/SELF_SIGNED|UNABLE_TO_VERIFY|CERT/);
    expect(falso.sessoes).toEqual([{ tlsFechado: false, recebido: [] }]);
  });
});
