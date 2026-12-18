/**
 * scripts/seed.ts: `npm run db:seed` (R9, ADR 0019, SD-068; spec 0020,
 * RF-H01 a RF-H07; PEND-210 e PEND-096).
 *
 * O que faz, nesta ordem, contra o projeto das variáveis carregadas:
 *   1. valida a entrada (esquema próprio, sem imprimir valores), inclusive
 *      `--projeto <ref>`, que o operador tira do inventário e precisa ser o
 *      projeto da NEXT_PUBLIC_SUPABASE_URL (0.19.2, R0020-15) e o da URL do
 *      Postgres, ou, fora das formas do Supabase, `--postgres <host:porta>`
 *      igual ao host dela (spec 0020, seção 17, R0020-18); desde a seção 18
 *      (R0204-01), a URL do Postgres completa (host, porta, usuário e banco,
 *      só `sslmode` na query), nenhuma `PG*` no processo nem no arquivo, e o
 *      portão sobre a conexão que o postgres.js montaria; desde a seção 19
 *      (R0205-01 e R0205-02), `sslmode=verify-full` fora do banco local, a
 *      CA de `--ca-postgres` lida e conferida antes de conectar e nenhuma
 *      variável do Node que muda o TLS, carrega código ou muda a rede. A
 *      conexão abre só por `abrirConexaoConferida` (R0205-04), a mesma
 *      função do portão;
 *   1a. confere que a conexão do dono está em READ COMMITTED (0.19.2,
 *      R0020-13): fora dele, o banco recusaria o perfil só depois de o Auth
 *      criar a conta;
 *   2. lê o estado pela conexão do operador (`privado.estado_do_provisionamento`),
 *      ANTES de falar com o Auth;
 *   3. grava o espelho de FEEDSM_PERMITE_DEMO em `instalacao.permite_demo`
 *      (`privado.sincronizar_permite_demo`);
 *   4. decide: criar o primeiro administrador, retomar a conta criada numa
 *      tentativa que falhou, gerar um link novo (`--reenviar-convite`),
 *      "Nada alterado" ou recusar (RN-549);
 *   5. para criar, abre o arquivo do link (`--link-em`, novo, 0600, fora do
 *      repositório), pede ao Auth Admin o `generateLink` de `invite`, grava
 *      na conta a marca que só o servidor grava (`app_metadata.feedsm_origem
 *      = 'seed'`, por `updateUserById`; 0.19.1, R0020-01) e grava o perfil
 *      `seed` e o papel `administrador`
 *      (`privado.provisionar_primeiro_administrador`, que recusa de novo no
 *      banco o que o script recusou aqui);
 *   6. grava no arquivo o link montado com o `hashed_token` para
 *      `/confirmar-acesso` (o mesmo `linkDeAcesso` do tique; nunca o
 *      `action_link`). O link leva à TELA-006 (`/aceitar-convite`).
 *
 * Antes de tudo (0.19.1, R0020-04): recusa variável exportada no shell com
 * valor diferente do arquivo de `--env-file` (e, desde a 0.19.2, variável
 * que só o shell tem quando há arquivo, e `NODE_OPTIONS` com `--env-file`)
 * e Auth e Postgres de projetos
 * diferentes (`scripts/provisionar/ambiente.ts`), e mostra as linhas do
 * projeto antes de qualquer escrita. Só a `POSTGRES_URL_NON_POOLING` (o
 * dono das migrações, P-286), sem recuo para a `POSTGRES_URL`.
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
import {
  abrirConexaoConferida, divergenciasDoAmbiente, execucaoDireta, flagsDoNodeRecusadas, lerCaDoPostgres, lerConfirmacao, linhaDoPostgres, NODE_SEM_SUPORTE,
  portaoDoProjeto, type ProjetoDoPostgres, variaveisDoNodeNoProcesso, variaveisDoPostgresNoProcesso,
} from './provisionar/ambiente.ts';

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
  POSTGRES_URL_NON_POOLING: z.url(POSTGRES),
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
  /** Os certificados de `--ca-postgres`, lidos e conferidos antes de conectar (seção 19), ou null. */
  ca: string[] | null;
  /** Auth e Postgres do mesmo projeto, pelo ref (R0020-04), ou o host confirmado em --postgres (R0020-18). */
  projeto: ProjetoDoPostgres;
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
 * @param execArgv - process.execArgv (os arquivos de --env-file), para
 *   recusar variável do shell que venceu o arquivo e flag do Node fora de
 *   --env-file e --env-file-if-exists (seção 20).
 * @param lerArquivo - Leitura do arquivo de ambiente (dublê nos testes).
 * @param lerCa - Leitura do arquivo de `--ca-postgres` (dublê nos testes).
 * @returns A entrada, ou a lista de problemas (sem valores).
 */
export function conferirEntrada(
  argumentos: string[], fonte: Record<string, string | undefined>, execArgv: readonly string[] = [],
  lerArquivo?: (caminho: string) => string | null, lerCa?: (caminho: string) => string | null,
): { ok: true; entrada: EntradaDoSeed } | { ok: false; problemas: string[] } {
  // R0204-01 (seção 18): nenhuma PG* do postgres.js, venha do shell ou do arquivo.
  // R0205-02 (seção 19): nem as variáveis do Node que mudam o TLS, carregam código ou mudam a rede.
  const problemas: string[] = [
    ...divergenciasDoAmbiente(Object.keys(EsquemaDoSeed.shape), execArgv, fonte, lerArquivo),
    ...variaveisDoPostgresNoProcesso(execArgv, fonte, lerArquivo),
    ...variaveisDoNodeNoProcesso(execArgv, fonte, lerArquivo),
    // R0207-03 (seção 20): só --env-file e --env-file-if-exists na linha de comando do node.
    ...flagsDoNodeRecusadas(execArgv),
  ];
  const lidos = lerConfirmacao(argumentos);
  problemas.push(...lidos.problemas);
  // R0205-01: a CA de --ca-postgres é lida e conferida antes de qualquer conexão.
  let ca: string[] | null = null;
  if (lidos.confirmacao.ca) {
    const lida = lerCaDoPostgres(lidos.confirmacao.ca, lerCa);
    if (lida.ok) ca = lida.certificados;
    else problemas.push(lida.problema);
  }
  const resto = lidos.outros;
  let linkEm: string | null = null;
  for (let i = 0; i < resto.length; i++) {
    const a = resto[i]!;
    if (a === '--link-em') {
      const valor = resto[i + 1];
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
  // R0020-15, R0020-18 e R0204-01: o portão do projeto, antes de qualquer
  // conexão e em todo caminho (o espelho é gravado até no "Nada alterado"):
  // o --projeto amarra a URL do Auth e a conexão que o postgres.js montaria
  // para o Postgres. A recusa não mostra o esperado.
  let projeto: ProjetoDoPostgres | null = null;
  if (r.success) {
    const portao = portaoDoProjeto(lidos.confirmacao, r.data.NEXT_PUBLIC_SUPABASE_URL, r.data.POSTGRES_URL_NON_POOLING, 'POSTGRES_URL_NON_POOLING', 'seed.env', { ca });
    if (portao.ok) projeto = portao.projeto;
    else problemas.push(...portao.problemas);
  } else if (lidos.confirmacao.projeto === null) {
    problemas.push('--projeto <ref> é obrigatório: o ref do projeto do Supabase tirado do inventário da instalação (fora do Supabase hospedado, o host da NEXT_PUBLIC_SUPABASE_URL); docs/provisionamento.md');
  }
  if (problemas.length > 0 || !r.success || projeto === null) return { ok: false, problemas };
  return {
    ok: true,
    entrada: {
      email: r.data.ADMIN_EMAIL.trim().toLowerCase(),
      nome: r.data.ADMIN_NOME ?? 'Administrador',
      site: r.data.NEXT_PUBLIC_SITE_URL,
      supabaseUrl: r.data.NEXT_PUBLIC_SUPABASE_URL,
      secretKey: r.data.SUPABASE_SECRET_KEY,
      postgresUrl: r.data.POSTGRES_URL_NON_POOLING,
      ca,
      projeto,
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

/** As portas do seed: banco, Auth, arquivo e terminal (dublês nos testes). */
export type PortasDoSeed = {
  /** `current_setting('transaction_isolation')` da conexão do dono (R0020-13). */
  isolamento(): Promise<string>;
  estado(email: string): Promise<unknown>;
  sincronizarDemo(valor: boolean): Promise<boolean>;
  provisionar(usuarioId: string, nome: string): Promise<string>;
  gerarLink(p: PedidoDeLink): Promise<{ usuarioId: string | null; hash: string | null }>;
  /** Grava na conta a marca que só o servidor grava (`app_metadata.feedsm_origem`). */
  marcarConta(usuarioId: string): Promise<void>;
  abrirArquivo(caminho: string): Promise<ArquivoDoLink>;
  /** Mostra no terminal, na hora, as linhas do projeto (antes de qualquer escrita). */
  mostrar?(linhas: string[]): void;
};

/** Resultado de uma execução: código de saída e linhas para o terminal (nunca o link). */
export type ResultadoDoSeed = { codigo: 0 | 1 | 2; linhas: string[] };

/** Só o código curto do erro (Postgres `code`, Auth `code`): nunca a mensagem inteira. */
export function codigoDoErro(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string' && erro.code) return erro.code.slice(0, 40);
  if (erro instanceof Error && /^[a-z0-9_]{1,40}$/.test(erro.message)) return erro.message;
  return 'desconhecido';
}

/** Erro de uma etapa do fluxo: a mensagem do terminal depende de onde parou (R0020-08). */
type Etapa = 'auth' | 'marca' | 'link' | 'banco' | 'arquivo';

const ORFA = 'A conta criada agora no Auth ficou órfã: apague a conta de ADMIN_EMAIL no painel do Auth (Authentication, Users) antes de rodar de novo (docs/provisionamento.md).';

/**
 * A linha do terminal para a falha, pela etapa e pelo código (nunca a mensagem).
 *
 * @param etapa - Onde o fluxo parou.
 * @param codigo - O código curto do erro.
 * @param convite - Se a conta foi criada nesta execução (convite novo).
 */
export function mensagemDaFalha(etapa: Etapa, codigo: string, convite: boolean): string {
  if (etapa === 'auth') return `Falhou no Auth (${codigo}). Nada foi gravado no perfil; rode de novo depois de corrigir (RB-14).`;
  if (etapa === 'marca') return `Falhou ao marcar a conta como do seed (${codigo}). ${ORFA}`;
  if (etapa === 'arquivo') return `Falhou ao gravar o arquivo do link (${codigo}) depois de gravar o perfil: o link não foi entregue. Rode de novo com --reenviar-convite e um arquivo novo.`;
  if (codigo === '25000') {
    return `Falhou (25000): a transação do banco não está em READ COMMITTED. Confira o default_transaction_isolation do papel e do banco (docs/provisionamento.md, passo 8) e rode de novo${convite || etapa === 'banco' ? ': a conta marcada como do seed é retomada.' : '.'}`;
  }
  if (codigo === '42501') {
    return `Falhou (42501): o banco recusou o primeiro administrador (outro seed ou outro administrador chegou antes, ou a conta não é a do seed).${convite ? ` ${ORFA}` : ' Veja docs/provisionamento.md.'}`;
  }
  return convite || etapa === 'banco'
    ? `Falhou (${codigo}). Rode de novo: a conta marcada como do seed é retomada.`
    : `Falhou (${codigo}). Nada foi gravado no perfil; rode de novo.`;
}

const AVISO_DO_REENVIO = 'O link anterior pode continuar valendo até o novo ser usado (a verificar, PEND-235): se ele pode ter vazado, siga docs/provisionamento.md, "Link perdido ou vazado".';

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
  const linhas: string[] = [
    `Projeto: ${new URL(e.supabaseUrl).host} · ambiente: ${e.ambiente}`,
    linhaDoPostgres(e.projeto, 'POSTGRES_URL_NON_POOLING'),
  ];
  // As linhas do projeto vão ao terminal antes de qualquer leitura ou escrita (R0020-04).
  p.mostrar?.([...linhas]);
  const sair = (codigo: 0 | 1 | 2, ...mais: string[]): ResultadoDoSeed => ({ codigo, linhas: [...linhas, ...mais] });

  if (e.comExemplos) return sair(2, 'Seed de exemplos ainda não implementado (PEND-237). Nada alterado.');
  if (e.referencia) linhas.push('Dados de referência: já vêm na migração 20261205120700. Nada a fazer.');

  // R0020-13: antes do estado, do espelho e do Auth. Fora de READ COMMITTED
  // a função do banco recusa (25000) só no fim, com a conta já criada no Auth.
  const nivel = await p.isolamento();
  if (nivel !== 'read committed') {
    const mostravel = /^[a-z ]{1,20}$/.test(nivel) ? nivel : 'desconhecido';
    return sair(1, `A conexão do dono (POSTGRES_URL_NON_POOLING) está em ${mostravel}, não em READ COMMITTED: o banco recusaria o primeiro administrador depois de o Auth criar a conta. ` +
      'Confira o default_transaction_isolation do papel e do banco (docs/provisionamento.md, passo 8) e rode de novo. Nada alterado.');
  }

  const lido = EsquemaDoEstado.safeParse(await p.estado(e.email));
  if (!lido.success) return sair(1, 'Estado do banco num formato inesperado: confira se as migrações estão em dia (migration list).');
  const estado = lido.data;
  if (!estado.instalacao) return sair(1, 'O banco não tem a linha da instalação: aplique as migrações antes do seed.');

  const mudou = await p.sincronizarDemo(e.permiteDemo);
  linhas.push(`instalacao.permite_demo = ${e.permiteDemo} (${mudou ? 'gravado agora' : 'já estava igual'}), espelho de FEEDSM_PERMITE_DEMO.`);

  const destino = urlAbsoluta(e.site, rota('confirmar-acesso'));
  const perfil = estado.perfil;

  /**
   * Abre o arquivo, pede o link, marca a conta nova, grava o perfil (se
   * preciso) e entrega o link no arquivo.
   *
   * @param pedido - O link a pedir.
   * @param esperada - A conta que o Auth precisa devolver (retomada e
   *   reenvio: a do estado; convite: null, a conta é nova).
   * @param provisionar - Se o perfil é gravado nesta execução.
   */
  async function entregar(pedido: PedidoDeLink, esperada: string | null, provisionar: boolean): Promise<ResultadoDoSeed> {
    if (!e.linkEm) return sair(1, 'Falta --link-em <arquivo>: o link do primeiro acesso só sai num arquivo novo, fora do repositório.');
    const caminho = conferirCaminhoDoLink(e.linkEm);
    if (!caminho.ok) return sair(1, `--link-em recusado: ${caminho.motivo}. Nada alterado no Auth nem no perfil (o espelho foi alinhado).`);
    let arquivo: ArquivoDoLink;
    try {
      arquivo = await p.abrirArquivo(caminho.caminho);
    } catch {
      return sair(1, '--link-em recusado: o arquivo já existe ou não pode ser criado. Nada alterado no Auth nem no perfil (o espelho foi alinhado).');
    }
    const convite = pedido.tipo === 'invite';
    let etapa: Etapa = 'auth';
    let contaNova = false;
    try {
      const r = await p.gerarLink(pedido);
      let conta: string;
      if (convite) {
        if (!r.usuarioId) throw new Error('sem_usuario');
        conta = r.usuarioId;
        contaNova = true;
        // A marca vem logo depois da conta: com ela, uma falha adiante é retomada.
        etapa = 'marca';
        await p.marcarConta(conta);
      } else {
        // R0020-09: o link precisa ser da conta lida no banco, não de outra com o mesmo e-mail.
        if (!r.usuarioId || r.usuarioId !== esperada) throw new Error('conta_diferente');
        conta = r.usuarioId;
      }
      etapa = 'link';
      const tipo: TipoDoLinkDeAcesso = pedido.tipo;
      const link = linkDeAcesso(destino, r.hash, tipo);
      if (!link) throw new Error('sem_link');
      etapa = 'banco';
      if (provisionar) await p.provisionar(conta, e.nome);
      etapa = provisionar ? 'arquivo' : 'link';
      await arquivo.gravar(
        'Link do primeiro acesso de administrador do FeedSM (uso único).\n' +
        'Entregue por canal seguro à pessoa de ADMIN_EMAIL e apague este arquivo.\n' +
        link + '\n',
      );
      return sair(0,
        convite ? 'Primeiro administrador criado: perfil seed, papel administrador, troca de senha pendente.'
          : provisionar ? 'Conta criada numa tentativa anterior retomada: perfil seed e papel administrador gravados.'
            : 'Link novo gerado para o primeiro administrador.',
        `Link gravado em ${caminho.caminho} (0600).`, ...(convite || provisionar ? [] : [AVISO_DO_REENVIO]), ...LEMBRETES);
    } catch (erro) {
      await arquivo.descartar().catch(() => undefined);
      return sair(1, mensagemDaFalha(etapa === 'link' && contaNova ? 'banco' : etapa, codigoDoErro(erro), contaNova));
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
      return entregar({ tipo: 'recovery', email: e.email, destino }, estado.conta_id, false);
    }
    return sair(0, 'Nada alterado: a conta de ADMIN_EMAIL já existe, e o seed não promove nem altera conta existente.');
  }
  if (estado.outros_administradores > 0) {
    return sair(1, 'Instalação já tem administrador; convide novos administradores pelo painel.');
  }
  if (estado.conta_id) {
    if (!estado.conta_do_seed) {
      return sair(1, 'Recusado: ADMIN_EMAIL tem conta no Auth sem perfil que não foi criada pelo seed (ou ficou sem a marca do seed numa tentativa que falhou). Veja docs/provisionamento.md.');
    }
    return entregar({ tipo: 'recovery', email: e.email, destino }, estado.conta_id, true);
  }
  return entregar({ tipo: 'invite', email: e.email, nome: e.nome, destino }, null, true);
}

// O que fala com o Postgres e o Auth de verdade; o fluxo acima é testado com dublês.
async function principal(): Promise<number> {
  const conferida = conferirEntrada(process.argv.slice(2), process.env, process.execArgv);
  if (!conferida.ok) {
    console.error('Seed recusado:\n' + conferida.problemas.map((p) => `  - ${p}`).join('\n'));
    return 1;
  }
  const e = conferida.entrada;
  const { createClient } = await import('@supabase/supabase-js');
  // Seção 19 (R0205-04): a mesma função do portão monta, confere e abre; o
  // cliente usado é o que foi julgado.
  const conexao = abrirConexaoConferida(e.postgresUrl, 'POSTGRES_URL_NON_POOLING', e.ca, { onnotice: () => undefined, arquivo: 'seed.env' });
  if (!conexao.ok) {
    console.error('Seed recusado:\n' + conexao.problemas.map((p) => `  - ${p}`).join('\n'));
    return 1;
  }
  const sql = conexao.sql;
  const auth = createClient(e.supabaseUrl, e.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth.admin;
  let mostradas = 0;
  const portas: PortasDoSeed = {
    async isolamento() {
      // Comando avulso: roda com o default_transaction_isolation do papel e do banco, como o provisionar.
      const [linha] = await sql`select current_setting('transaction_isolation') as nivel`;
      return String(linha?.nivel ?? '');
    },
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
    async marcarConta(usuarioId) {
      // app_metadata: "Only a service role can modify" (AdminUserAttributes, auth-js 2.120.0).
      // Se o Auth junta a chave às de provider ou substitui: a verificar num projeto (PEND-235).
      const r = await auth.updateUserById(usuarioId, { app_metadata: { feedsm_origem: 'seed' } });
      if (r.error) throw new Error(r.error.code || r.error.name || 'auth');
    },
    mostrar(linhas) {
      for (const l of linhas) console.log(l);
      mostradas = linhas.length;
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
    for (const l of r.linhas.slice(mostradas)) (r.codigo === 0 ? console.log : console.error)(l);
    return r.codigo;
  } catch (erro) {
    console.error(`Seed falhou (${codigoDoErro(erro)}). Nada foi impresso do link nem das credenciais.`);
    return 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// Só executa quando chamado como script, não quando importado por um teste.
// `import.meta.main` (Node 22.18, o piso do engines; experimental no Node 22):
// a comparação antiga com process.argv[1] falhava com espaço, acento ou
// symlink no caminho e saía com 0 sem fazer nada (R0020-03). Sem ele (Node
// anterior), recusa com 1 em vez de sair com 0 (0.19.2, PEND-255).
const execucao = execucaoDireta(import.meta.main);
if (execucao === 'sem_suporte') {
  console.error(NODE_SEM_SUPORTE);
  process.exitCode = 1;
} else if (execucao === 'sim') {
  process.exitCode = await principal();
}
