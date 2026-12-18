/**
 * scripts/provisionar/ambiente.ts: conferências do ambiente do operador que
 * o seed (`scripts/seed.ts`) e a conferência da instalação
 * (`scripts/provisionar/conferir-instalacao.ts`) fazem antes de falar com o
 * banco ou com o Auth (spec 0020, seção 15; R0020-04, PEND-244).
 *
 *   1. `node --env-file` não sobrescreve variável já exportada no shell: um
 *      `POSTGRES_URL_NON_POOLING` de outra instalação no ambiente do
 *      operador venceria o arquivo. `divergenciasDoAmbiente` relê os
 *      arquivos de `--env-file` e `--env-file-if-exists` de
 *      `process.execArgv` (com `util.parseEnv`, a mesma leitura do Node) e
 *      aponta, só pelo nome, a variável cujo valor no processo é diferente
 *      do arquivo.
 *      Com algum arquivo lido, a variável que o script lê e que está no
 *      processo sem estar em nenhum arquivo também é recusada (0.19.2,
 *      R0020-14, PEND-259): com arquivo, tudo vem do arquivo. E
 *      `NODE_OPTIONS` com `--env-file` é recusado (PEND-256): o Node
 *      22.23.5 já recusa, a verificar a cada versão.
 *   2. Auth e Postgres do mesmo projeto: o ref do projeto sai do host da
 *      `NEXT_PUBLIC_SUPABASE_URL` (`<ref>.supabase.co`) e do host da URL do
 *      Postgres (`db.<ref>.supabase.co`) ou do usuário `<papel>.<ref>`, este
 *      só com o host do pooler (`aws-<n>-<região>.pooler.supabase.com`;
 *      seção 18 da spec 0020, R0204-02). As formas estão a verificar num
 *      projeto (PEND-235): fora delas (banco local, domínio próprio), o
 *      portão do item 3 pede o host confirmado.
 *   3. O projeto confirmado pelo operador (`--projeto`, 0.19.2, R0020-15,
 *      PEND-260): `projetoDaUrl` dá o ref (ou, fora do Supabase hospedado,
 *      o host) que ele precisa digitar. `portaoDoProjeto` amarra também o
 *      Postgres (R0020-18): o ref dele precisa ser o do `--projeto`, e fora
 *      das formas conhecidas o operador confirma o host em `--postgres`,
 *      nunca o do pooler compartilhado (R0204-01). Desde a seção 18, o
 *      portão exige a URL completa (`conferirUrlDoPostgres`: host, porta,
 *      usuário e banco, um host só, sem IPv6 literal, só `sslmode` na
 *      query) e confere a conexão que o postgres.js montaria de fato
 *      (`conexaoDoPostgresJs`, `postgres(url).options` sem conectar).
 *   4. A guarda de execução direta (`execucaoDireta`, 0.19.2, PEND-255):
 *      `import.meta.main` que não é booleano (Node anterior ao 22.18, ou
 *      23 e 24.0 a 24.1) ou Node fora da faixa (o 24.2.0 dá `false` num
 *      `.ts`; seção 18) recusa em vez de sair com 0 sem fazer nada.
 *   5. As variáveis `PG*` que o postgres.js usa (`VARIAVEIS_DO_POSTGRES_JS`):
 *      desde a seção 18 (R0204-01), recusadas pelo nome quando estão no
 *      processo ou num arquivo de `--env-file`
 *      (`variaveisDoPostgresNoProcesso`), com ou sem arquivo.
 *
 * Nada aqui devolve valor de variável, host do Postgres, usuário ou senha:
 * só nomes e o resultado da comparação.
 *
 * Roda direto no Node (remoção de tipos), sem o apelido @/ e sem Zod; o
 * postgres.js só monta as opções aqui, nunca conecta.
 */
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import postgres from 'postgres';

/** Um arquivo de ambiente passado ao Node, na ordem em que o Node o lê. */
export type ArquivoDeAmbiente = { caminho: string; seExistir: boolean };

/**
 * Os arquivos de `--env-file` e `--env-file-if-exists` em `execArgv`.
 *
 * @param execArgv - `process.execArgv`.
 */
export function arquivosDeAmbiente(execArgv: readonly string[]): ArquivoDeAmbiente[] {
  const arquivos: ArquivoDeAmbiente[] = [];
  for (let i = 0; i < execArgv.length; i++) {
    const a = execArgv[i]!;
    for (const [flag, seExistir] of [['--env-file', false], ['--env-file-if-exists', true]] as const) {
      if (a.startsWith(`${flag}=`)) arquivos.push({ caminho: a.slice(flag.length + 1), seExistir });
      else if (a === flag && execArgv[i + 1] !== undefined) arquivos.push({ caminho: execArgv[++i]!, seExistir });
    }
  }
  return arquivos;
}

function lerSeExistir(caminho: string): string | null {
  try {
    return readFileSync(caminho, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Variáveis que o processo tem com valor diferente do que os arquivos de
 * `--env-file` dizem (o shell venceu o arquivo) ou, com algum arquivo lido,
 * que só o processo tem (o arquivo esqueceu a linha e o shell completou;
 * R0020-14). Também recusa `NODE_OPTIONS` com `--env-file` (PEND-256).
 *
 * @param nomes - As variáveis que o script lê.
 * @param execArgv - `process.execArgv`.
 * @param ambiente - `process.env`.
 * @param ler - Leitura do arquivo (dublê nos testes); null quando não existe.
 * @returns Uma linha por problema, só com o nome.
 */
export function divergenciasDoAmbiente(
  nomes: readonly string[], execArgv: readonly string[], ambiente: Record<string, string | undefined>,
  ler: (caminho: string) => string | null = lerSeExistir,
): string[] {
  const problemas: string[] = [];
  // O Node 22.23.5 recusa --env-file em NODE_OPTIONS antes de rodar o script;
  // o engines é aberto para cima, então o script recusa também (a verificar a cada versão).
  if (/--env-file/.test(ambiente.NODE_OPTIONS ?? '')) {
    problemas.push('NODE_OPTIONS: --env-file fora da linha de comando do node não é conferido; passe o arquivo como node --env-file=<arquivo> (docs/provisionamento.md)');
  }
  const doArquivo: Record<string, string | undefined> = {};
  let algumLido = false;
  for (const a of arquivosDeAmbiente(execArgv)) {
    const conteudo = ler(a.caminho);
    // Arquivo que não existe: o Node já recusou (--env-file) ou ignorou (--env-file-if-exists).
    if (conteudo !== null) {
      algumLido = true;
      Object.assign(doArquivo, parseEnv(conteudo));
    }
  }
  const temValor = (v: string | undefined) => v !== undefined && v !== '';
  for (const nome of nomes) {
    if (doArquivo[nome] !== undefined && ambiente[nome] !== undefined && ambiente[nome] !== doArquivo[nome]) {
      problemas.push(`${nome}: o valor exportado no shell é diferente do arquivo de --env-file e venceria o arquivo; rode com env -i (docs/provisionamento.md)`);
    } else if (algumLido && doArquivo[nome] === undefined && temValor(ambiente[nome])) {
      problemas.push(`${nome}: vem do shell e não está em nenhum arquivo de --env-file; ponha no arquivo e rode com env -i (docs/provisionamento.md)`);
    }
  }
  return problemas;
}

/**
 * O que o operador confirma em `--projeto` (R0020-15): o ref de
 * `<ref>.supabase.co` ou, fora dessa forma, o host da URL do Auth.
 *
 * @param supabaseUrl - NEXT_PUBLIC_SUPABASE_URL.
 */
export function projetoDaUrl(supabaseUrl: string): string {
  return refDoSupabase(supabaseUrl) ?? new URL(supabaseUrl).host.toLowerCase();
}

/**
 * Se a versão do Node dá `import.meta.main` certo num `.ts` rodado direto
 * (remoção de tipos): 22.18 ou mais novo na linha 22, ou 24.3 ou mais novo.
 * No 24.2.0 ele existe, mas vale `false` num `.ts` chamado como script (só o
 * `.mjs` dá `true`; executado com os binários oficiais em 2026-12-18), e o
 * script sairia com 0 sem fazer nada (spec 0020, seção 18).
 *
 * @param versao - `process.versions.node`.
 */
export function versaoComSuporte(versao: string): boolean {
  const [maior, menor] = versao.split('.').map(Number) as [number, number];
  if (maior === 22) return menor >= 18;
  if (maior === 24) return menor >= 3;
  return maior > 24;
}

/**
 * Se o script deve rodar (PEND-255): `import.meta.main` existe desde o Node
 * 22.18 (experimental no Node 22); antes dele é `undefined`, e a guarda
 * antiga sairia com 0 sem fazer nada. No 24.2.0 ele é `false` num `.ts`
 * (`versaoComSuporte`): a versão também é conferida.
 *
 * @param main - `import.meta.main`.
 * @param versao - `process.versions.node`.
 * @returns 'sim' (chamado como script), 'nao' (importado, por exemplo pelo
 *   vitest, onde vale false) ou 'sem_suporte' (Node sem `import.meta.main`
 *   certo).
 */
export function execucaoDireta(main: unknown, versao: string = process.versions.node): 'sim' | 'nao' | 'sem_suporte' {
  if (typeof main !== 'boolean' || !versaoComSuporte(versao)) return 'sem_suporte';
  return main ? 'sim' : 'nao';
}

/**
 * A linha do terminal quando o Node não tem `import.meta.main` certo (entrou
 * no v22.18.0 e no v24.2.0: nodejs.org/api/esm.html, conferido em
 * 2026-12-18; no 23 e no 24.0 e 24.1 é `undefined`, e no 24.2.0 é `false`
 * num `.ts`).
 */
export const NODE_SEM_SUPORTE = 'Node sem import.meta.main: use o Node 22.18 ou mais novo da linha 22, ou o 24.3 ou mais novo (engines do package.json). Nada foi feito.';

/**
 * Variáveis que o postgres.js 3.4.10 lê do ambiente
 * (`node_modules/postgres/src/index.js`, `parseOptions`; conferida por
 * tests/unit/provisionamento-ambiente.test.ts): as que completam a URL
 * (host, porta, usuário, senha, banco), as lidas pelo nome e as das opções
 * padrão (`'PG' + chave.toUpperCase()`, entre elas `PGSSL`, que mudaria o
 * TLS de uma URL sem `sslmode`). Desde a seção 18 da spec 0020 (R0204-01),
 * nenhuma vale: presente no processo ou num arquivo de `--env-file`, é
 * recusada (`variaveisDoPostgresNoProcesso`).
 */
export const VARIAVEIS_DO_POSTGRES_JS = [
  'PGHOST', 'PGPORT', 'PGUSER', 'PGUSERNAME', 'PGPASSWORD', 'PGDATABASE', 'PGAPPNAME', 'PGTARGETSESSIONATTRS', // scan-secrets:allow (nomes de variável, sem valor)
  'PGMAX', 'PGSSL', 'PGSSLNEGOTIATION', 'PGIDLE_TIMEOUT', 'PGCONNECT_TIMEOUT', 'PGMAX_LIFETIME', 'PGMAX_PIPELINE', 'PGBACKOFF',
  'PGKEEP_ALIVE', 'PGPREPARE', 'PGDEBUG', 'PGFETCH_TYPES', 'PGPUBLICATIONS', 'PGTARGET_SESSION_ATTRS',
] as const;

/**
 * As `PG*` do postgres.js presentes no processo ou em algum arquivo de
 * `--env-file` (R0204-01): com a URL completa, nenhuma é necessária, e
 * qualquer uma mudaria a conexão por fora do portão. Vale com ou sem
 * arquivo, e a variável vazia também conta.
 *
 * @param execArgv - `process.execArgv`.
 * @param ambiente - `process.env`.
 * @param ler - Leitura do arquivo (dublê nos testes); null quando não existe.
 * @returns Uma linha por variável, só com o nome.
 */
export function variaveisDoPostgresNoProcesso(
  execArgv: readonly string[], ambiente: Record<string, string | undefined>,
  ler: (caminho: string) => string | null = lerSeExistir,
): string[] {
  const doArquivo: Record<string, string | undefined> = {};
  for (const a of arquivosDeAmbiente(execArgv)) {
    const conteudo = ler(a.caminho);
    if (conteudo !== null) Object.assign(doArquivo, parseEnv(conteudo));
  }
  return VARIAVEIS_DO_POSTGRES_JS
    .filter((nome) => ambiente[nome] !== undefined || doArquivo[nome] !== undefined)
    .map((nome) => `${nome}: o postgres.js a usaria para montar a conexão por fora da URL; tire do terminal e do arquivo (a URL traz host, porta, usuário e banco; docs/provisionamento.md)`);
}

/** O ref do projeto no host da API do Supabase (`<ref>.supabase.co`), ou null. */
export function refDoSupabase(url: string): string | null {
  try {
    return /^([a-z0-9]+)\.supabase\.co$/.exec(new URL(url).hostname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Opções com que os dois scripts abrem o postgres.js: as mesmas do portão,
 * para ele conferir a conexão que o script vai abrir (R0204-01).
 */
export const OPCOES_DA_CONEXAO = { prepare: false, max: 1, connect_timeout: 10 } as const;

/**
 * Parâmetros aceitos na query da URL do Postgres (R0204-01). O postgres.js
 * 3.4.10 copia toda chave que não é opção dele (`options`, `host`, `user`,
 * `database`...) para os parâmetros de inicialização, que vencem o usuário e
 * o banco da URL (`StartupMessage` em `node_modules/postgres/src/connection.js`).
 * Quais chaves as URLs reais do Supabase trazem: a verificar (PEND-235).
 */
export const PARAMETROS_DA_URL_ACEITOS: readonly string[] = ['sslmode'];

/** O destino da conexão, como a URL o escreve (host normalizado à parte). */
export type DestinoDoPostgres = { host: string; porta: number; usuario: string; banco: string; sslmode: string | null };

/** Host em minúsculas e sem o ponto final, para comparar com as formas do Supabase. */
function normalizarHost(host: string): string {
  return host.toLowerCase().replace(/\.$/, '');
}

/**
 * A URL do Postgres completa (R0204-01, R0204-02, R0204-08): host, porta,
 * usuário e banco explícitos, um host só (sem vírgula, crua ou `%2C`), sem
 * IPv6 literal (o postgres.js 3.4.10 lê `[::1]` como `[`), sem fragmento e
 * só com os parâmetros de `PARAMETROS_DA_URL_ACEITOS`. As mensagens não
 * trazem valor.
 *
 * @param url - A URL do Postgres (já validada como URL postgres://).
 * @param variavel - O nome dela, para a mensagem.
 */
export function conferirUrlDoPostgres(url: string, variavel: string): { ok: true; destino: DestinoDoPostgres } | { ok: false; problemas: string[] } {
  const remedio = 'docs/provisionamento.md';
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, problemas: [`${variavel}: precisa ser uma URL postgres:// ou postgresql://`] };
  }
  const autoridade = url.slice(url.indexOf('://') + 3).split(/[/?#]/)[0] ?? '';
  const hostCru = autoridade.slice(autoridade.lastIndexOf('@') + 1);
  const problemas: string[] = [];
  if (/,|%2c/i.test(hostCru)) {
    problemas.push(`${variavel}: mais de um host (vírgula) não é aceito; o postgres.js e a conferência leriam hosts diferentes (${remedio})`);
  } else if (hostCru.startsWith('[')) {
    problemas.push(`${variavel}: host IPv6 literal ([...]) não é aceito; o postgres.js 3.4.10 não o conecta. No banco local, use localhost ou 127.0.0.1 (${remedio})`);
  }
  const banco = u.pathname.slice(1);
  const faltam = [
    u.hostname === '' ? 'host' : '', u.port === '' ? 'porta' : '', u.username === '' ? 'usuário' : '',
    banco === '' || banco.includes('/') ? 'banco' : '',
  ].filter(Boolean);
  if (faltam.length > 0) {
    problemas.push(`${variavel}: a URL precisa trazer host, porta, usuário e banco explícitos (falta: ${faltam.join(', ')}); o postgres.js completaria o resto pelo ambiente ou pelo sistema (${remedio})`);
  }
  const chaves = [...u.searchParams.keys()];
  if (u.hash !== '' || chaves.some((k) => !PARAMETROS_DA_URL_ACEITOS.includes(k))) {
    problemas.push(`${variavel}: a URL só aceita o parâmetro ${PARAMETROS_DA_URL_ACEITOS.join(', ')} na query e nenhum fragmento (#); options, host, user, database e outros mudariam a conexão por fora do portão (${remedio})`);
  }
  if (problemas.length > 0) return { ok: false, problemas };
  let usuario: string;
  try {
    usuario = decodeURIComponent(u.username);
  } catch {
    return { ok: false, problemas: [`${variavel}: usuário com codificação inválida na URL (${remedio})`] };
  }
  return { ok: true, destino: { host: u.hostname, porta: Number(u.port), usuario, banco, sslmode: u.searchParams.get('sslmode') } };
}

/** O que o postgres.js usaria para conectar (`postgres(url).options`), no que o portão confere. */
export type ConexaoDoPostgresJs = {
  host: readonly string[]; port: readonly number[]; user: string; database: string;
  ssl: unknown; path: unknown; connection: Record<string, unknown>;
};

/**
 * As opções que o postgres.js 3.4.10 monta para a URL, com as mesmas
 * `OPCOES_DA_CONEXAO` dos scripts e o `process.env` de verdade, sem conectar:
 * ele só abre o socket na primeira consulta (`connection.connect`, chamado
 * pela fila; conferido em `node_modules/postgres/src/connection.js`).
 *
 * @param url - A URL do Postgres.
 * @returns As opções, ou null se o postgres.js recusou a URL.
 */
export function conexaoDoPostgresJs(url: string): ConexaoDoPostgresJs | null {
  try {
    const o = postgres(url, OPCOES_DA_CONEXAO).options as unknown as ConexaoDoPostgresJs;
    return { host: o.host, port: o.port, user: o.user, database: o.database, ssl: o.ssl, path: o.path, connection: { ...o.connection } };
  } catch {
    return null;
  }
}

/**
 * A conexão que o postgres.js montaria é a da URL (R0204-01): um host só e
 * host, porta, usuário e banco iguais; nenhum parâmetro de inicialização além
 * do `application_name` padrão; o TLS que o `sslmode` da URL pede (sem ele,
 * nenhum). Pega a `PG*` que só o postgres.js vê e a chave da query que ele
 * mandaria ao servidor.
 */
export function conexaoConfere(destino: DestinoDoPostgres, o: ConexaoDoPostgresJs | null): boolean {
  if (o === null) return false;
  const ssl = destino.sslmode === null ? false : destino.sslmode === 'disable' || destino.sslmode === 'false' ? false : destino.sslmode;
  const extras = Object.entries(o.connection).filter(([k, v]) => !(k === 'application_name' && v === 'postgres.js'));
  return o.host.length === 1 && o.port.length === 1 && o.host[0] === destino.host && o.port[0] === destino.porta
    && o.user === destino.usuario && o.database === destino.banco && o.ssl === ssl && !o.path && extras.length === 0;
}

/** Forma do pooler do Supabase em que o usuário traz o ref (a verificar, PEND-235). */
const POOLER_CONHECIDO = /^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/;

/** Host de pooler compartilhado do Supabase: o host não identifica o projeto (R0204-01). */
export function ehPoolerDoSupabase(host: string): boolean {
  const h = normalizarHost(host);
  return h === 'pooler.supabase.com' || h.endsWith('.pooler.supabase.com');
}

/**
 * O ref do projeto no destino do Postgres (R0204-02): o do host da conexão
 * direta (`db.<ref>.supabase.co`) ou o do usuário `<papel>.<ref>`, este só
 * com o host na forma do pooler. `conflito`: host direto com usuário de outro
 * ref.
 */
export function refDoPostgres(destino: DestinoDoPostgres): { ref: string | null; conflito: boolean } {
  const host = normalizarHost(destino.host);
  const doUsuario = /^[a-z_][a-z0-9_]*\.([a-z0-9]+)$/.exec(destino.usuario)?.[1] ?? null;
  const direto = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(host)?.[1] ?? null;
  if (direto !== null) return { ref: direto, conflito: doUsuario !== null && doUsuario !== direto };
  return { ref: POOLER_CONHECIDO.test(host) ? doUsuario : null, conflito: false };
}

/**
 * Resultado da comparação do projeto do Auth com o do Postgres: o ref
 * conferido ou, fora das formas do Supabase, o host confirmado pelo operador
 * em `--postgres`. Não há "a verificar" nem "diferente": o portão recusa
 * antes (spec 0020, seção 18, R0204-07).
 */
export type ProjetoDoPostgres = 'mesmo' | 'host_confirmado';

/** A linha do terminal sobre o projeto do Postgres (sem host nem usuário). */
export function linhaDoPostgres(r: ProjetoDoPostgres, variavel: string): string {
  if (r === 'mesmo') return `Postgres (${variavel}): mesmo projeto da NEXT_PUBLIC_SUPABASE_URL (ref conferido).`;
  return `Postgres (${variavel}): host confirmado por --postgres (fora do formato do Supabase, sem ref para conferir).`;
}

/** O que o operador confirmou na linha de comando (seção 17 da spec 0020). */
export type ConfirmacaoDoProjeto = { projeto: string | null; postgres: string | null };

/**
 * Lê `--projeto` e `--postgres` dos argumentos, normalizados (sem espaço,
 * em minúsculas). Argumento que não é dos dois vai para `outros`.
 *
 * @param argumentos - process.argv sem os dois primeiros.
 */
export function lerConfirmacao(argumentos: readonly string[]): { confirmacao: ConfirmacaoDoProjeto; outros: string[]; problemas: string[] } {
  const confirmacao: ConfirmacaoDoProjeto = { projeto: null, postgres: null };
  const outros: string[] = [];
  const problemas: string[] = [];
  for (let i = 0; i < argumentos.length; i++) {
    const a = argumentos[i]!;
    if (a === '--projeto' || a === '--postgres') {
      const valor = argumentos[i + 1];
      if (!valor || valor.startsWith('--')) {
        // O argumento seguinte, se for outra opção, não é engolido.
        problemas.push(a === '--projeto' ? '--projeto precisa do ref do projeto' : '--postgres precisa do host da URL do Postgres');
      } else {
        confirmacao[a === '--projeto' ? 'projeto' : 'postgres'] = valor.trim().toLowerCase();
        i++;
      }
    } else {
      outros.push(a);
    }
  }
  return { confirmacao, outros, problemas };
}

/** O host do destino como o operador o confirma em `--postgres`: `host:porta`, em minúsculas e sem o ponto final. */
export function hostDoPostgres(destino: DestinoDoPostgres): string {
  return `${normalizarHost(destino.host)}:${destino.porta}`;
}

/**
 * O portão do projeto (R0020-15, R0020-18; seção 18: R0204-01 e R0204-02):
 * `--projeto` igual ao projeto da `NEXT_PUBLIC_SUPABASE_URL` e a conexão do
 * Postgres amarrada a ele. A URL precisa vir completa
 * (`conferirUrlDoPostgres`) e a conexão que o postgres.js montaria precisa
 * ser a dela (`conexaoConfere`); só então o ref (o do host direto, ou o do
 * usuário com o host do pooler) ou, fora dessas formas, o host confirmado em
 * `--postgres`, que não vale para o pooler compartilhado. Nenhuma recusa
 * mostra o valor esperado: copiar da mensagem desfaria o portão.
 *
 * @param c - O que o operador confirmou.
 * @param supabaseUrl - NEXT_PUBLIC_SUPABASE_URL (já validada).
 * @param postgresUrl - A URL do Postgres que o script vai usar (já validada).
 * @param variavel - O nome dela, para a mensagem.
 * @param arquivo - O arquivo do operador, para a mensagem (`seed.env`, `conferir.env`).
 * @param conexao - O que o postgres.js montaria para a URL (`conexaoDoPostgresJs`; dublê nos testes).
 */
export function portaoDoProjeto(
  c: ConfirmacaoDoProjeto, supabaseUrl: string, postgresUrl: string, variavel: string, arquivo: string,
  conexao: (url: string) => ConexaoDoPostgresJs | null = conexaoDoPostgresJs,
): { ok: true; projeto: ProjetoDoPostgres } | { ok: false; problemas: string[] } {
  const problemas: string[] = [];
  if (c.projeto === null) {
    problemas.push(`--projeto <ref> é obrigatório: o ref do projeto do Supabase tirado do inventário da instalação (fora do Supabase hospedado, o host da NEXT_PUBLIC_SUPABASE_URL); docs/provisionamento.md`);
  } else if (c.projeto !== projetoDaUrl(supabaseUrl)) {
    problemas.push(`--projeto não é o projeto da NEXT_PUBLIC_SUPABASE_URL: confira o ${arquivo} contra o inventário da instalação`);
  }
  const url = conferirUrlDoPostgres(postgresUrl, variavel);
  if (!url.ok) return { ok: false, problemas: [...problemas, ...url.problemas] };
  const destino = url.destino;
  if (!conexaoConfere(destino, conexao(postgresUrl))) {
    return { ok: false, problemas: [...problemas, `${variavel}: o postgres.js montaria uma conexão diferente da URL (variável PG* no ambiente ou parâmetro da URL); a conexão precisa sair só da URL do ${arquivo} (docs/provisionamento.md)`] };
  }
  // O ref só amarra quando as duas URLs o trazem (o --projeto já é o da URL
  // do Auth); com uma delas fora dessas formas (domínio próprio no Auth,
  // banco local), o host confirmado em --postgres, nunca o do pooler
  // compartilhado, que não identifica o projeto.
  const pg = refDoPostgres(destino);
  const refAuth = refDoSupabase(supabaseUrl);
  if (pg.conflito) {
    problemas.push(`${variavel}: o usuário traz o ref de outro projeto que o host da conexão direta; confira o ${arquivo} contra o inventário da instalação`);
  } else if (pg.ref !== null && refAuth !== null) {
    if (refAuth !== pg.ref) {
      problemas.push(`NEXT_PUBLIC_SUPABASE_URL e ${variavel} são de projetos diferentes do Supabase (ref diferente)`);
    }
  } else if (ehPoolerDoSupabase(destino.host)) {
    problemas.push(`${variavel} usa o pooler compartilhado do Supabase, e o host dele não identifica o projeto: só vale com o usuário <papel>.<ref>, o host aws-<n>-<região>.pooler.supabase.com e a NEXT_PUBLIC_SUPABASE_URL em <ref>.supabase.co; --postgres não confirma o pooler (use a conexão direta, db.<ref>.supabase.co); docs/provisionamento.md`);
  } else if (c.postgres === null) {
    problemas.push(`${variavel} ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase (<ref>.supabase.co; db.<ref>.supabase.co ou usuário <papel>.<ref> no pooler), e o ref não amarra o projeto: confirme o host da ${variavel} pelo inventário da instalação com --postgres <host:porta>; docs/provisionamento.md`);
  } else if (c.postgres !== hostDoPostgres(destino)) {
    problemas.push(`--postgres não é o host da ${variavel}: confira o ${arquivo} contra o inventário da instalação (o host com a porta, como está na URL)`);
  }
  if (problemas.length > 0) return { ok: false, problemas };
  return { ok: true, projeto: pg.ref !== null && refAuth !== null ? 'mesmo' : 'host_confirmado' };
}
