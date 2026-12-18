// TLS da conexão do operador (spec 0020, seção 19; R0205-01, PEND-341): a CA
// de --ca-postgres (CT-H22) e um servidor Postgres falso local, com
// certificados gerados na hora pelo openssl (nenhuma chave entra no
// repositório). Reproduz o cenário da revisão da 0.20.5 (seção 3.2): com
// `require`, o portão recusa antes de abrir socket; com `verify-full` sem a
// CA, o cliente recusa o certificado antes de mandar o StartupMessage e a
// senha, também com NODE_TLS_REJECT_UNAUTHORIZED=0 no processo; com a CA,
// o TLS fecha. Seção 20 (revisão da 0.20.7): a CA e as folhas com
// configuração própria do openssl (R0207-05, CT-H22; o arquivo passa com
// OPENSSL_CONF=/dev/null), o nome errado com a CA certa (R0207-08, CT-H22),
// o cliente julgado congelado (R0207-02, CT-H28) e o arquivo que não é
// regular lido por descritor (R0207-04, CT-H22), com o FIFO num processo
// filho com prazo, para a regressão falhar em vez de travar o vitest.
// Seção 21 (revisão da 0.20.10, R0210-01, CT-H22 emendado): o servidor falso
// guarda o SNI recebido, e o teste exige o nome esperado (pega o postgres.js
// sem `servername`, a S19); e um host por nome que não é `localhost`,
// resolvido só neste arquivo pelo `dns.lookup` trocado (o `net` do Node o
// relê a cada conexão), pega o `servername` fixo em `localhost` (a SA1 da
// revisão). Seção 21 (R0210-02, CT-H28 emendado): o `socket` posto no
// `Object.prototype` antes da chamada não chega ao julgado.
import { spawnSync } from 'node:child_process';
import dns from 'node:dns';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createConnection, createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { TLSSocket } from 'node:tls';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { abrirConexaoConferida, lerCaDoPostgres } from '@/scripts/provisionar/ambiente';
import { gerarCa, gerarFolha, type ParDeCertificado } from './apoio/certificados';

const PASTA = mkdtempSync(join(tmpdir(), 'feedsm-tls-'));
afterAll(() => rmSync(PASTA, { recursive: true, force: true }));

let CA: ParDeCertificado;
let FOLHA: ParDeCertificado;
let NOME_ERRADO: ParDeCertificado;
let FOLHA_DO_NOME: ParDeCertificado;
/** Seção 21 (R0210-01): o host por nome, que só este arquivo resolve (para 127.0.0.1), sem depender do /etc/hosts. */
const NOME = 'db.feedsm-teste.invalid';
beforeAll(() => {
  CA = gerarCa(PASTA, 'ca');
  FOLHA = gerarFolha(PASTA, 'folha', CA, 'localhost');
  // R0207-08: assinada pela CA certa, para outro nome.
  NOME_ERRADO = gerarFolha(PASTA, 'nome-errado', CA, 'outro.invalid');
  FOLHA_DO_NOME = gerarFolha(PASTA, 'folha-do-nome', CA, NOME);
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
      [NOME_ERRADO.certificado, /não é de CA/],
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
type Sessao = { tlsFechado: boolean; recebido: Buffer[]; sni?: string | false };
type Falso = { porta: number; sessoes: Sessao[]; servidor: Server; servido: ParDeCertificado };

function subirFalso(): Promise<Falso> {
  const falso: Falso = { porta: 0, sessoes: [], servidor: createServer(), servido: FOLHA };
  falso.servidor.on('connection', (socket: Socket) => {
    const sessao: Sessao = { tlsFechado: false, recebido: [] };
    falso.sessoes.push(sessao);
    socket.once('data', () => {
      // SSLRequest (8 bytes): aceita o TLS.
      socket.write('S');
      const tls = new TLSSocket(socket, { isServer: true, key: readFileSync(falso.servido.chave), cert: readFileSync(falso.servido.certificado) });
      tls.on('secure', () => {
        sessao.tlsFechado = true;
        // Seção 21 (R0210-01): o nome que o cliente mandou no SNI (false sem SNI).
        sessao.sni = (tls as TLSSocket & { servername?: string | false }).servername ?? false;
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

describe('servidor falso local com certificado de uma CA de teste (CT-H22, cenário da revisão da 0.20.5)', () => {
  let falso: Falso;
  beforeAll(async () => {
    falso = await subirFalso();
  });
  afterAll(() => new Promise<void>((ok) => falso.servidor.close(() => ok())));
  afterEach(() => {
    vi.unstubAllEnvs();
    falso.sessoes = [];
    falso.servido = FOLHA;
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
    // Seção 21 (R0210-01): o SNI é o host da URL (sem servername, o cliente não manda SNI: a S19).
    expect(falso.sessoes[0]!.sni).toBe('localhost');
    // O StartupMessage e, só depois da verificação, a senha (com a CA certa e o nome certo, o servidor é o do inventário).
    expect(Buffer.concat(falso.sessoes[0]!.recebido).toString('latin1')).toContain('senha-do-dono');
  });

  // Seção 21 (R0210-01): um host por nome que não é localhost. Com o servername fixo em localhost (a SA1 da revisão),
  // a folha de localhost seria aceita para este nome e a senha sairia.
  describe(`host por nome (${NOME}, resolvido só neste teste)`, () => {
    const original = dns.lookup;
    let pedidos: string[] = [];
    beforeAll(() => {
      vi.spyOn(dns, 'lookup').mockImplementation(((host: string, opcoes: unknown, cb?: unknown) => {
        const retorno = (typeof opcoes === 'function' ? opcoes : cb) as (erro: Error | null, endereco: unknown, familia?: number) => void;
        if (host !== NOME) return (original as (...a: unknown[]) => void)(host, opcoes, cb);
        pedidos.push(host);
        // O net do Node 22 pede `all: true` (autoSelectFamily) e espera a lista; sem ele, o endereço e a família.
        const todos = typeof opcoes === 'object' && opcoes !== null && (opcoes as { all?: boolean }).all === true;
        process.nextTick(() => (todos ? retorno(null, [{ address: '127.0.0.1', family: 4 }]) : retorno(null, '127.0.0.1', 4)));
      }) as typeof dns.lookup);
    });
    afterAll(() => vi.restoreAllMocks());
    afterEach(() => {
      pedidos = [];
    });

    test('a folha de localhost, assinada pela CA certa, é recusada para o nome: nada chega depois do TLS (CT-H22)', async () => {
      const ca = lerCaDoPostgres(CA.certificado, lerArquivo);
      if (!ca.ok) throw new Error(ca.problema);
      expect(await consultar(url('?sslmode=verify-full', NOME), ca.certificados)).toBe('ERR_TLS_CERT_ALTNAME_INVALID');
      expect(pedidos).toContain(NOME);
      expect(falso.sessoes).toHaveLength(1);
      expect(falso.sessoes[0]!.recebido).toEqual([]);
    });

    test('a folha do próprio nome: o TLS fecha, o SNI é o nome, e só então sai a senha (CT-H22)', async () => {
      falso.servido = FOLHA_DO_NOME;
      const ca = lerCaDoPostgres(CA.certificado, lerArquivo);
      if (!ca.ok) throw new Error(ca.problema);
      expect(await consultar(url('?sslmode=verify-full', NOME), ca.certificados)).toBe('28P01');
      expect(pedidos).toContain(NOME);
      expect(falso.sessoes).toHaveLength(1);
      expect(falso.sessoes[0]!.tlsFechado).toBe(true);
      expect(falso.sessoes[0]!.sni).toBe(NOME);
      expect(Buffer.concat(falso.sessoes[0]!.recebido).toString('latin1')).toContain('senha-do-dono');
    });
  });

  // Seção 21 (R0210-02): o cenário da revisão da 0.20.10 (seção 3.2), com o servidor falso como o destino do desvio.
  test('socket no Object.prototype antes da chamada: o julgado não o herda, e a conexão vai ao host da URL (CT-H28)', async () => {
    const prototipo = Object.prototype as Record<string, unknown>;
    let desviado = 0;
    let r: ReturnType<typeof abrirConexaoConferida>;
    try {
      prototipo.socket = () => {
        desviado++;
        return createConnection(falso.porta, '127.0.0.1');
      };
      // Sem TLS, num host local cuja porta ninguém escuta: só o desvio chegaria ao falso.
      r = abrirConexaoConferida('postgresql://postgres:senha-do-dono@127.0.0.1:1/postgres', 'X', null, { onnotice: () => undefined }); // scan-secrets:allow (URL fictícia)
    } finally {
      delete prototipo.socket;
    }
    if (!r.ok) throw new Error(r.problemas.join(' '));
    try {
      expect((r.sql.options as unknown as { socket?: unknown }).socket).toBeUndefined();
      await expect(r.sql`select 1`).rejects.toMatchObject({ code: 'ECONNREFUSED' });
      expect(desviado).toBe(0);
      expect(falso.sessoes).toEqual([]);
    } finally {
      await r.sql.end({ timeout: 0 });
    }
  });

  test('verify-full com outra CA: recusa o certificado do servidor', async () => {
    const outra = gerarCa(PASTA, 'outra');
    const ca = lerCaDoPostgres(outra.certificado, lerArquivo);
    if (!ca.ok) throw new Error(ca.problema);
    const r = await consultar(url('?sslmode=verify-full'), ca.certificados);
    expect(r).toMatch(/SELF_SIGNED|UNABLE_TO_VERIFY|CERT/);
    expect(falso.sessoes).toEqual([{ tlsFechado: false, recebido: [] }]);
  });

  // R0207-08: com a CA certa, o nome do certificado (outro.invalid) não é o host da URL (localhost).
  test('verify-full com a CA certa e o certificado de outro nome: recusa antes do StartupMessage (CT-H22)', async () => {
    falso.servido = NOME_ERRADO;
    const ca = lerCaDoPostgres(CA.certificado, lerArquivo);
    if (!ca.ok) throw new Error(ca.problema);
    expect(await consultar(url('?sslmode=verify-full'), ca.certificados)).toBe('ERR_TLS_CERT_ALTNAME_INVALID');
    expect(falso.sessoes).toHaveLength(1);
    // O Node confere o nome depois do aperto de mãos: o TLS pode ter fechado do lado do servidor, mas nada chegou por ele.
    expect(falso.sessoes[0]!.recebido).toEqual([]);
  });

  // R0207-02: as duas mutações da revisão da 0.20.7, depois do julgamento.
  test('o ssl julgado está congelado: rejectUnauthorized false depois do julgamento lança, e o certificado continua recusado (CT-H28)', async () => {
    const r = abrirConexaoConferida(url('?sslmode=verify-full'), 'X', null, { onnotice: () => undefined });
    if (!r.ok) throw new Error(r.problemas.join(' '));
    const o = r.sql.options as unknown as { ssl: Record<string, unknown> } & Record<string, unknown>;
    try {
      expect(() => { o.ssl.rejectUnauthorized = false; }).toThrow(TypeError);
      expect(() => { o.ssl.checkServerIdentity = () => undefined; }).toThrow(TypeError);
      expect(() => { o.ssl = { rejectUnauthorized: false } as never; }).toThrow(TypeError);
      expect(o.ssl).toEqual({ rejectUnauthorized: true });
      await expect(r.sql`select 1`).rejects.toMatchObject({ code: expect.stringMatching(/UNABLE_TO_VERIFY|SELF_SIGNED/) });
      expect(falso.sessoes).toEqual([{ tlsFechado: false, recebido: [] }]);
    } finally {
      await r.sql.end({ timeout: 0 });
    }
  });

  test('a CA, o host, a porta e os parâmetros julgados estão congelados: a troca lança, e a conexão vai ao servidor julgado (CT-H28)', async () => {
    const lida = lerCaDoPostgres(CA.certificado, lerArquivo);
    if (!lida.ok) throw new Error(lida.problema);
    const r = abrirConexaoConferida(url('?sslmode=verify-full'), 'X', lida.certificados, { onnotice: () => undefined });
    if (!r.ok) throw new Error(r.problemas.join(' '));
    const o = r.sql.options as unknown as { ssl: { ca: string[] }; host: string[]; port: number[]; connection: Record<string, unknown> } & Record<string, unknown>;
    try {
      expect(() => { o.ssl.ca.push('outra'); }).toThrow(TypeError);
      expect(() => { o.ssl.ca[0] = 'outra'; }).toThrow(TypeError);
      // O cenário da revisão: o host julgado trocado depois.
      expect(() => { o.host[0] = 'db.refb.supabase.co'; }).toThrow(TypeError);
      expect(() => { o.port[0] = 1; }).toThrow(TypeError);
      expect(() => { o.connection.options = '-c search_path=x'; }).toThrow(TypeError);
      expect(() => { o.host = ['db.refb.supabase.co']; }).toThrow(TypeError);
      expect(() => { o.path = '/tmp/.s.PGSQL.5432'; }).toThrow(TypeError);
      expect(o.host).toEqual(['localhost']);
      expect(o.port).toEqual([falso.porta]);
      expect(await (async () => {
        try {
          await r.sql`select 1`;
          return 'conectou';
        } catch (erro) {
          return String((erro as { code?: string }).code);
        }
      })()).toBe('28P01');
      expect(falso.sessoes).toHaveLength(1);
      expect(falso.sessoes[0]!.tlsFechado).toBe(true);
      expect(Buffer.concat(falso.sessoes[0]!.recebido).toString('latin1')).not.toContain('search_path');
    } finally {
      await r.sql.end({ timeout: 0 });
    }
  });
});

// R0207-04: o arquivo de --ca-postgres que não é regular, pela leitura de verdade (por descritor).
describe('lerCaDoPostgres com arquivo que não é regular (CT-H22)', () => {
  const NAO_REGULAR = { ok: false, problema: '--ca-postgres: o arquivo não existe ou não é um arquivo regular' };

  /** Chama lerCaDoPostgres num processo filho com prazo: uma leitura que travasse no FIFO mata o filho, sem travar o vitest. */
  function lerNoFilho(caminho: string): { saida: string; status: number | null; erro?: string } {
    const script = join(PASTA, 'ler-ca.mts');
    const modulo = pathToFileURL(resolve(__dirname, '..', '..', 'scripts', 'provisionar', 'ambiente.ts')).href;
    writeFileSync(script, `import { lerCaDoPostgres } from ${JSON.stringify(modulo)};\nprocess.stdout.write(JSON.stringify(lerCaDoPostgres(process.argv[2])));\n`);
    const r = spawnSync(process.execPath, [script, caminho], { encoding: 'utf8', timeout: 10_000, env: {} as unknown as NodeJS.ProcessEnv });
    return { saida: r.stdout, status: r.status, erro: r.error ? String(r.error) : r.stderr || undefined };
  }

  test('FIFO sem quem escreva e link para FIFO: recusados na hora, sem travar', () => {
    const fifo = join(PASTA, 'ca.fifo');
    const m = spawnSync('mkfifo', [fifo], { encoding: 'utf8' });
    if (m.status !== 0) throw new Error(`mkfifo falhou: ${m.stderr}`);
    const link = join(PASTA, 'link-para-fifo.crt');
    symlinkSync(fifo, link);
    for (const caminho of [fifo, link]) {
      const r = lerNoFilho(caminho);
      expect(r.status, `${caminho}: ${r.erro ?? ''}`).toBe(0);
      expect(JSON.parse(r.saida), caminho).toEqual(NAO_REGULAR);
    }
  });

  // A janela entre o stat e a leitura pelo caminho não se reproduz num teste (as duas chamadas são síncronas):
  // a forma é conferida pela fonte, para a volta ao stat pelo caminho não passar calada.
  test('a leitura é por um descritor só: open, fstat e leitura pelo descritor, nada pelo caminho depois do open', () => {
    const fonte = readFileSync(resolve(__dirname, '..', '..', 'scripts', 'provisionar', 'ambiente.ts'), 'utf8');
    const corpo = /function lerArquivoRegular\([^)]*\)[^{]*\{([\s\S]*?)\n\}/.exec(fonte)?.[1] ?? '';
    // Seção 21: com O_NOCTTY (um terminal aberto pelo caminho não vira o de controle); só a fonte o prova.
    expect(corpo).toMatch(/openSync\(caminho, constants\.O_RDONLY \| \(constants\.O_NONBLOCK \?\? 0\) \| \(constants\.O_NOCTTY \?\? 0\)\)/);
    expect(corpo).toContain('fstatSync(fd).isFile() ? readFileSync(fd,');
    expect(corpo.match(/caminho/g)).toHaveLength(1);
    expect(corpo).not.toMatch(/\bstatSync|lstatSync|existsSync/);
  });

  test('dispositivo e diretório: recusados como não regulares; link para a CA: lido', () => {
    expect(lerCaDoPostgres('/dev/null')).toEqual(NAO_REGULAR);
    expect(lerCaDoPostgres(PASTA)).toEqual(NAO_REGULAR);
    const link = join(PASTA, 'link-para-ca.crt');
    symlinkSync(CA.certificado, link);
    expect(lerCaDoPostgres(link)).toEqual({ ok: true, certificados: [readFileSync(CA.certificado, 'utf8').trim()] });
  });
});
