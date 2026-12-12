/**
 * scripts/seed.ts: `npm run db:seed` (R9, ADR 0019, SD-068; spec 0020,
 * RF-H01 a RF-H07; PEND-210 e PEND-096).
 *
 * O que faz, nesta ordem, contra o projeto das variáveis carregadas:
 *   1. valida a entrada (esquema próprio, sem imprimir valores);
 *   2. lê o estado pela conexão do operador (`privado.estado_do_provisionamento`),
 *      ANTES de falar com o Auth;
 *   3. grava o espelho de FEEDSM_PERMITE_DEMO em `instalacao.permite_demo`
 *      (`privado.sincronizar_permite_demo`);
 *   4. decide: criar o primeiro administrador, retomar a conta criada numa
 *      tentativa que falhou, gerar um link novo (`--reenviar-convite`),
 *      "Nada alterado" ou recusar (RN-549);
 *   5. para criar, abre o arquivo do link (`--link-em`, novo, 0600, fora do
 *      repositório), pede ao Auth Admin o `generateLink` de `invite` (com
 *      `feedsm_origem: 'seed'` nos metadados) e grava o perfil `seed` e o
 *      papel `administrador` (`privado.provisionar_primeiro_administrador`,
 *      que recusa de novo no banco o que o script recusou aqui);
 *   6. grava no arquivo o link montado com o `hashed_token` para
 *      `/confirmar-acesso` (o mesmo `linkDeAcesso` do tique; nunca o
 *      `action_link`). O link leva à TELA-006 (`/aceitar-convite`).
 *
 * O link é a chave da conta de administrador: nunca vai ao terminal, ao log
 * nem a mensagem de erro. Só ao arquivo, criado com `wx` e modo 0600, que o
 * operador entrega à pessoa por canal seguro e apaga (docs/provisionamento.md).
 *
 * `--referencia`: nada a fazer (os dados de referência vêm na migração
 * 20261205120700). `--com-exemplos`: não implementado (sai com 2; PEND-237
 * proposta), recusado com VERCEL_ENV=production. `--recuperar-acesso`
 * (RN-549): não implementado (PEND-236 proposta).
 *
 * Roda direto no Node (remoção de tipos): sem o apelido @/, sem lib/env.ts
 * (que importa server-only), imports relativos com a extensão `.ts` e só
 * sintaxe de tipo apagável.
 */
import { constants, realpathSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { linkDeAcesso, type TipoDoLinkDeAcesso } from '../lib/dominio/link-de-acesso.ts';
import { rota, urlAbsoluta } from '../lib/rotas.ts';

const FLAGS_SIMPLES = new Set(['--referencia', '--com-exemplos', '--reenviar-convite']);
/** Raiz do repositório: o arquivo do link nunca fica dentro dela. */
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HTTPS = { protocol: /^https?$/, error: 'precisa ser uma URL http(s)' };
const POSTGRES = { protocol: /^postgres(ql)?$/, error: 'precisa ser uma URL postgres:// ou postgresql://' };

/** Variáveis que o seed lê; segredos: só a secret key e as URLs do Postgres. */
const EsquemaDoSeed = z.object({
  ADMIN_EMAIL: z.email('precisa ser um e-mail válido'),
  ADMIN_NOME: z.string().trim().min(1).max(120).optional(),
  VERCEL_ENV: z.enum(['production', 'preview', 'development']).optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(HTTPS),
  SUPABASE_SECRET_KEY: z.string().regex(/^(sb_secret_|eyJ)/, 'precisa ser a chave secret (sb_secret_...)'),
  NEXT_PUBLIC_SITE_URL: z.url(HTTPS),
  POSTGRES_URL: z.url(POSTGRES).optional(),
  POSTGRES_URL_NON_POOLING: z.url(POSTGRES).optional(),
  FEEDSM_PERMITE_DEMO: z.enum(['true', 'false'], { error: 'precisa ser true ou false' }),
});

/** A entrada aceita. */
export type EntradaDoSeed = {
  email: string;
  nome: string;
  site: string;
  supabaseUrl: string;
  secretKey: string;
  postgresUrl: string;
  permiteDemo: boolean;
  ambiente: string;
  linkEm: string | null;
  reenviar: boolean;
  referencia: boolean;
  comExemplos: boolean;
};

/**
 * Confere argumentos e ambiente.
 *
 * @param argumentos - process.argv sem os dois primeiros.
 * @param fonte - process.env.
 * @returns A entrada, ou a lista de problemas (sem valores).
 */
export function conferirEntrada(
  argumentos: string[], fonte: Record<string, string | undefined>,
): { ok: true; entrada: EntradaDoSeed } | { ok: false; problemas: string[] } {
  const problemas: string[] = [];
  let linkEm: string | null = null;
  for (let i = 0; i < argumentos.length; i++) {
    const a = argumentos[i]!;
    if (a === '--link-em') {
      const valor = argumentos[i + 1];
      if (!valor || valor.startsWith('--')) problemas.push('--link-em precisa do caminho do arquivo');
      else linkEm = valor;
      i++;
    } else if (!FLAGS_SIMPLES.has(a)) {
      problemas.push(`argumento desconhecido: ${a}`);
    }
  }
  const limpa = Object.fromEntries(Object.entries(fonte).filter(([, v]) => v !== undefined && v !== ''));
  const r = EsquemaDoSeed.safeParse(limpa);
  if (!r.success) {
    for (const p of r.error.issues) {
      const nome = String(p.path[0]);
      problemas.push(limpa[nome] !== undefined ? `${nome}: ${p.message}` : `${nome}: não definida`);
    }
  }
  const comExemplos = argumentos.includes('--com-exemplos');
  if (comExemplos && fonte.VERCEL_ENV === 'production') {
    problemas.push('--com-exemplos é recusado com VERCEL_ENV=production: usuário de teste nunca entra no banco real');
  }
  const postgresUrl = r.success ? r.data.POSTGRES_URL_NON_POOLING ?? r.data.POSTGRES_URL : undefined;
  if (r.success && !postgresUrl) problemas.push('POSTGRES_URL_NON_POOLING: não definida (ou POSTGRES_URL)');
  if (problemas.length > 0 || !r.success || !postgresUrl) return { ok: false, problemas };
  return {
    ok: true,
    entrada: {
      email: r.data.ADMIN_EMAIL.trim().toLowerCase(),
      nome: r.data.ADMIN_NOME ?? 'Administrador',
      site: r.data.NEXT_PUBLIC_SITE_URL,
      supabaseUrl: r.data.NEXT_PUBLIC_SUPABASE_URL,
      secretKey: r.data.SUPABASE_SECRET_KEY,
      postgresUrl,
      permiteDemo: r.data.FEEDSM_PERMITE_DEMO === 'true',
      ambiente: r.data.VERCEL_ENV ?? 'não informado',
      linkEm,
      reenviar: argumentos.includes('--reenviar-convite'),
      referencia: argumentos.includes('--referencia'),
      comExemplos,
    },
  };
}

/**
 * Onde o link pode ser gravado: caminho fora do repositório (o arquivo nunca
 * entra num commit), numa pasta que existe.
 *
 * @param caminho - O valor de `--link-em`.
 * @param raiz - A raiz do repositório.
 * @returns O caminho absoluto, ou o motivo da recusa.
 */
export function conferirCaminhoDoLink(caminho: string, raiz: string = RAIZ): { ok: true; caminho: string } | { ok: false; motivo: string } {
  const absoluto = resolve(caminho);
  let pasta: string;
  let raizReal: string;
  try {
    pasta = realpathSync(dirname(absoluto));
    raizReal = realpathSync(raiz);
  } catch {
    return { ok: false, motivo: 'a pasta do arquivo do link não existe' };
  }
  if (pasta === raizReal || pasta.startsWith(raizReal + sep)) {
    return { ok: false, motivo: 'o arquivo do link precisa ficar fora do repositório' };
  }
  return { ok: true, caminho: absoluto };
}

/** O que `privado.estado_do_provisionamento` devolve. */
const EsquemaDoEstado = z.object({
  instalacao: z.boolean(),
  bootstrap_concluido: z.boolean(),
  permite_demo: z.boolean().nullable(),
  conta_id: z.uuid().nullable(),
  conta_do_seed: z.boolean(),
  outros_administradores: z.number().int(),
  perfil: z.object({
    origem: z.string(),
    ativo: z.boolean(),
    pendente: z.boolean(),
    administrador: z.boolean(),
  }).nullable(),
}).strict();
export type EstadoDoProvisionamento = z.infer<typeof EsquemaDoEstado>;

/** Pedido de link ao Auth Admin. */
export type PedidoDeLink =
  | { tipo: 'invite'; email: string; nome: string; destino: string }
  | { tipo: 'recovery'; email: string; destino: string };

/** O arquivo do link já aberto (criado vazio, 0600). */
export type ArquivoDoLink = { gravar(texto: string): Promise<void>; descartar(): Promise<void> };

/** As portas do seed: banco, Auth e arquivo (dublês nos testes). */
export type PortasDoSeed = {
  estado(email: string): Promise<unknown>;
  sincronizarDemo(valor: boolean): Promise<boolean>;
  provisionar(usuarioId: string, nome: string): Promise<string>;
  gerarLink(p: PedidoDeLink): Promise<{ usuarioId: string | null; hash: string | null }>;
  abrirArquivo(caminho: string): Promise<ArquivoDoLink>;
};

/** Resultado de uma execução: código de saída e linhas para o terminal (nunca o link). */
export type ResultadoDoSeed = { codigo: 0 | 1 | 2; linhas: string[] };

/** Só o código curto do erro (Postgres `code`, Auth `code`): nunca a mensagem inteira. */
export function codigoDoErro(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string' && erro.code) return erro.code.slice(0, 40);
  if (erro instanceof Error && /^[a-z0-9_]{1,40}$/.test(erro.message)) return erro.message;
  return 'desconhecido';
}

const LEMBRETES = [
  'Antes do primeiro acesso, confira (docs/provisionamento.md): o hook de token ligado (PV-17),',
  'a Site URL e a Redirect URL <site>/confirmar-acesso, o SMTP próprio e os modelos de e-mail com token_hash.',
  'Entregue o arquivo do link à pessoa por canal seguro e apague-o. O link vale uma vez.',
];

/**
 * O fluxo do seed, sem efeitos próprios: tudo passa pelas portas.
 *
 * @param e - A entrada já conferida.
 * @param p - As portas.
 * @returns O código de saída e as linhas para o terminal.
 */
export async function executarSeed(e: EntradaDoSeed, p: PortasDoSeed): Promise<ResultadoDoSeed> {
  const linhas: string[] = [`Projeto: ${new URL(e.supabaseUrl).host} · ambiente: ${e.ambiente}`];
  const sair = (codigo: 0 | 1 | 2, ...mais: string[]): ResultadoDoSeed => ({ codigo, linhas: [...linhas, ...mais] });

  if (e.comExemplos) return sair(2, 'Seed de exemplos ainda não implementado (PEND-237). Nada alterado.');
  if (e.referencia) linhas.push('Dados de referência: já vêm na migração 20261205120700. Nada a fazer.');

  const lido = EsquemaDoEstado.safeParse(await p.estado(e.email));
  if (!lido.success) return sair(1, 'Estado do banco num formato inesperado: confira se as migrações estão em dia (migration list).');
  const estado = lido.data;
  if (!estado.instalacao) return sair(1, 'O banco não tem a linha da instalação: aplique as migrações antes do seed.');

  const mudou = await p.sincronizarDemo(e.permiteDemo);
  linhas.push(`instalacao.permite_demo = ${e.permiteDemo} (${mudou ? 'gravado agora' : 'já estava igual'}), espelho de FEEDSM_PERMITE_DEMO.`);

  const destino = urlAbsoluta(e.site, rota('confirmar-acesso'));
  const perfil = estado.perfil;

  /** Abre o arquivo, pede o link, grava o perfil (se preciso) e entrega o link no arquivo. */
  async function entregar(pedido: PedidoDeLink, provisionarDepois: string | null): Promise<ResultadoDoSeed> {
    if (!e.linkEm) return sair(1, 'Falta --link-em <arquivo>: o link do primeiro acesso só sai num arquivo novo, fora do repositório.');
    const caminho = conferirCaminhoDoLink(e.linkEm);
    if (!caminho.ok) return sair(1, `--link-em recusado: ${caminho.motivo}.`);
    let arquivo: ArquivoDoLink;
    try {
      arquivo = await p.abrirArquivo(caminho.caminho);
    } catch {
      return sair(1, '--link-em recusado: o arquivo já existe ou não pode ser criado. Nada alterado no Auth.');
    }
    try {
      const r = await p.gerarLink(pedido);
      const tipo: TipoDoLinkDeAcesso = pedido.tipo;
      const link = linkDeAcesso(destino, r.hash, tipo);
      if (!link) throw new Error('sem_link');
      // Convite novo: a conta que o Auth acabou de criar. Retomada: a conta lida no banco.
      const aProvisionar = pedido.tipo === 'invite' ? r.usuarioId : provisionarDepois;
      if (pedido.tipo === 'invite' && !aProvisionar) throw new Error('sem_usuario');
      if (aProvisionar) await p.provisionar(aProvisionar, e.nome);
      await arquivo.gravar(
        'Link do primeiro acesso de administrador do FeedSM (uso único).\n' +
        'Entregue por canal seguro à pessoa de ADMIN_EMAIL e apague este arquivo.\n' +
        link + '\n',
      );
      return sair(0,
        pedido.tipo === 'invite' ? 'Primeiro administrador criado: perfil seed, papel administrador, troca de senha pendente.'
          : provisionarDepois ? 'Conta criada numa tentativa anterior retomada: perfil seed e papel administrador gravados.'
            : 'Link novo gerado para o primeiro administrador.',
        `Link gravado em ${caminho.caminho} (0600).`, ...LEMBRETES);
    } catch (erro) {
      await arquivo.descartar().catch(() => undefined);
      const codigo = codigoDoErro(erro);
      return sair(1, `Falhou (${codigo}). Rode de novo: o seed retoma de onde parou.`);
    }
  }

  if (estado.bootstrap_concluido) {
    if (perfil) return sair(0, 'Nada alterado: a instalação já concluiu o primeiro acesso.');
    return sair(1, 'Instalação já tem administrador; convide novos administradores pelo painel.');
  }
  if (perfil) {
    const doSeed = perfil.origem === 'seed' && perfil.ativo && perfil.administrador;
    if (doSeed && perfil.pendente) {
      if (!e.reenviar) return sair(0, 'Nada alterado: o primeiro administrador já foi criado e ainda não definiu a senha. Para um link novo, use --reenviar-convite.');
      return entregar({ tipo: 'recovery', email: e.email, destino }, null);
    }
    return sair(0, 'Nada alterado: a conta de ADMIN_EMAIL já existe, e o seed não promove nem altera conta existente.');
  }
  if (estado.outros_administradores > 0) {
    return sair(1, 'Instalação já tem administrador; convide novos administradores pelo painel.');
  }
  if (estado.conta_id) {
    if (!estado.conta_do_seed) return sair(1, 'Recusado: ADMIN_EMAIL tem conta no Auth sem perfil que não foi criada pelo seed. Veja docs/provisionamento.md.');
    return entregar({ tipo: 'recovery', email: e.email, destino }, estado.conta_id);
  }
  return entregar({ tipo: 'invite', email: e.email, nome: e.nome, destino }, null);
}

// O que fala com o Postgres e o Auth de verdade; o fluxo acima é testado com dublês.
async function principal(): Promise<number> {
  const conferida = conferirEntrada(process.argv.slice(2), process.env);
  if (!conferida.ok) {
    console.error('Seed recusado:\n' + conferida.problemas.map((p) => `  - ${p}`).join('\n'));
    return 1;
  }
  const e = conferida.entrada;
  const { default: postgres } = await import('postgres');
  const { createClient } = await import('@supabase/supabase-js');
  const sql = postgres(e.postgresUrl, { prepare: false, max: 1, connect_timeout: 10, onnotice: () => undefined });
  const auth = createClient(e.supabaseUrl, e.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth.admin;
  const portas: PortasDoSeed = {
    async estado(email) {
      const [linha] = await sql`select privado.estado_do_provisionamento(${email}) as e`;
      return linha?.e;
    },
    async sincronizarDemo(valor) {
      const [linha] = await sql`select privado.sincronizar_permite_demo(${valor}) as mudou`;
      return Boolean(linha?.mudou);
    },
    async provisionar(usuarioId, nome) {
      const [linha] = await sql`select privado.provisionar_primeiro_administrador(${usuarioId}::uuid, ${nome}) as r`;
      return String(linha?.r);
    },
    async gerarLink(pedido) {
      const r = pedido.tipo === 'invite'
        ? await auth.generateLink({ type: 'invite', email: pedido.email, options: { data: { nome: pedido.nome, feedsm_origem: 'seed' }, redirectTo: pedido.destino } })
        : await auth.generateLink({ type: 'recovery', email: pedido.email, options: { redirectTo: pedido.destino } });
      // Só o código curto do erro: nunca a mensagem, o e-mail ou o link.
      if (r.error) throw new Error(r.error.code || r.error.name || 'auth');
      return { usuarioId: r.data.user?.id ?? null, hash: r.data.properties?.hashed_token ?? null };
    },
    async abrirArquivo(caminho) {
      const f = await open(caminho, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o600);
      return {
        async gravar(texto) { await f.writeFile(texto, 'utf8'); await f.close(); },
        async descartar() { await f.close().catch(() => undefined); const { rm } = await import('node:fs/promises'); await rm(caminho, { force: true }); },
      };
    },
  };
  try {
    const r = await executarSeed(e, portas);
    for (const l of r.linhas) (r.codigo === 0 ? console.log : console.error)(l);
    return r.codigo;
  } catch (erro) {
    console.error(`Seed falhou (${codigoDoErro(erro)}). Nada foi impresso do link nem das credenciais.`);
    return 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// Só executa quando chamado como script, não quando importado por um teste.
if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await principal();
