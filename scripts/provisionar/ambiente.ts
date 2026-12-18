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
 *      (o `.options` do cliente de `abrirConexaoConferida`, sem conectar).
 *   4. A guarda de execução direta (`execucaoDireta`, 0.19.2, PEND-255):
 *      `import.meta.main` que não é booleano (Node anterior ao 22.18, ou
 *      23 e 24.0 a 24.1) ou Node fora da faixa (o 24.2.0 dá `false` num
 *      `.ts`; seção 18) recusa em vez de sair com 0 sem fazer nada.
 *   5. As variáveis `PG*` que o postgres.js usa (`VARIAVEIS_DO_POSTGRES_JS`):
 *      desde a seção 18 (R0204-01), recusadas pelo nome quando estão no
 *      processo ou num arquivo de `--env-file`
 *      (`variaveisDoPostgresNoProcesso`), com ou sem arquivo. Desde a seção
 *      19 (R0205-02), também as do Node que mudam o TLS, carregam código ou
 *      mudam a rede (`VARIAVEIS_DO_NODE_RECUSADAS`).
 *   6. O TLS (seção 19, R0205-01): fora do banco local, só
 *      `sslmode=verify-full`, com a CA do `--ca-postgres` lida e conferida
 *      antes de conectar (`lerCaDoPostgres`); e uma função só monta, confere
 *      e abre a conexão (`abrirConexaoConferida`, R0205-04), usada pelo
 *      portão e pelos dois scripts.
 *   7. Seção 20 (revisão da 0.20.7): sem TLS, só o host exato, sem ponto
 *      final (`hostLocal`, R0207-01); o cliente julgado congelado
 *      (`congelarOpcoes`, R0207-02); na linha de comando do `node`, só
 *      `--env-file` e `--env-file-if-exists` (`flagsDoNodeRecusadas`,
 *      R0207-03); a CA lida por descritor (`lerArquivoRegular`, R0207-04).
 *   8. Seção 21 (revisão da 0.20.10): as opções do postgres.js com
 *      protótipo nulo e o julgamento sem `socket` e com `debug` falso
 *      (R0210-02); o argumento depois de `--env-file` que começa com `-`
 *      recusado (R0210-04); `O_NOCTTY` na leitura da CA.
 *
 * Nada aqui devolve valor de variável, host do Postgres, usuário ou senha:
 * só nomes e o resultado da comparação.
 *
 * Roda direto no Node (remoção de tipos), sem o apelido @/ e sem Zod. O
 * postgres.js é chamado só por `abrirConexaoConferida`; ele só conecta na
 * primeira consulta, que nunca sai deste arquivo.
 */
import { X509Certificate } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { parseEnv } from 'node:util';
import postgres, { type Sql } from 'postgres';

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
  // Seção 19 (R0205-07): só a forma exata que o Node oficial produz; Number()
  // aceitaria 0x18, 1e2, espaço, zero à esquerda e um quarto número.
  const partes = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(versao);
  if (partes === null) return false;
  const [maior, menor] = [Number(partes[1]), Number(partes[2])];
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

/**
 * Variáveis do Node recusadas pelo nome (seção 19, R0205-02), tiradas da
 * seção "Environment variables" de nodejs.org/api/cli.html (lida em
 * 2026-12-18). Lista fechada, não prefixo: `NODE_ENV` não é do Node, e o
 * npm 10.9 põe sempre `NODE` (o caminho do binário), nenhuma `NODE_*`; o
 * Node 22.23.5 não põe nenhuma (executado com `env -i`).
 *   - TLS: `NODE_TLS_REJECT_UNAUTHORIZED` (0 desliga a verificação, também a
 *     do `fetch` do supabase-js), `NODE_EXTRA_CA_CERTS`, `NODE_USE_SYSTEM_CA`,
 *     `SSL_CERT_FILE`, `SSL_CERT_DIR` (CAs de fora do `--ca-postgres`) e
 *     `OPENSSL_CONF` (configuração do OpenSSL lida na partida).
 *   - Código: `NODE_OPTIONS` (`--require`, `--import`), `NODE_PATH`,
 *     `NODE_PRESERVE_SYMLINKS` (resolução de módulos),
 *     `NODE_REPL_EXTERNAL_MODULE`, `NODE_COMPILE_CACHE` e
 *     `NODE_COMPILE_CACHE_PORTABLE` (código compilado de outra pasta).
 *   - Rede: `NODE_USE_ENV_PROXY` (manda as requisições pelo proxy do ambiente).
 *   - Terminal: `NODE_DEBUG` e `NODE_DEBUG_NATIVE` (o interno do Node, que
 *     pode trazer cabeçalho ou endereço, sairia no terminal).
 * Ficam fora as que só mexem em cor, aviso, ICU, REPL, cobertura e
 * `UV_THREADPOOL_SIZE`.
 */
export const VARIAVEIS_DO_NODE_RECUSADAS = [
  'NODE_TLS_REJECT_UNAUTHORIZED', 'NODE_EXTRA_CA_CERTS', 'NODE_USE_SYSTEM_CA', 'SSL_CERT_FILE', 'SSL_CERT_DIR', 'OPENSSL_CONF',
  'NODE_OPTIONS', 'NODE_PATH', 'NODE_PRESERVE_SYMLINKS', 'NODE_REPL_EXTERNAL_MODULE', 'NODE_COMPILE_CACHE', 'NODE_COMPILE_CACHE_PORTABLE',
  'NODE_USE_ENV_PROXY', 'NODE_DEBUG', 'NODE_DEBUG_NATIVE',
] as const;

/**
 * As variáveis de `VARIAVEIS_DO_NODE_RECUSADAS` presentes no processo ou em
 * algum arquivo de `--env-file` (R0205-02), com ou sem arquivo, vazias
 * também. O `NODE_OPTIONS` do arquivo o Node já aplicou antes do script: a
 * recusa impede a conexão e avisa, e a defesa é o `env -i` com o arquivo
 * conferido (docs/provisionamento.md).
 *
 * @param execArgv - `process.execArgv`.
 * @param ambiente - `process.env`.
 * @param ler - Leitura do arquivo (dublê nos testes); null quando não existe.
 * @returns Uma linha por variável, só com o nome.
 */
export function variaveisDoNodeNoProcesso(
  execArgv: readonly string[], ambiente: Record<string, string | undefined>,
  ler: (caminho: string) => string | null = lerSeExistir,
): string[] {
  const doArquivo: Record<string, string | undefined> = {};
  for (const a of arquivosDeAmbiente(execArgv)) {
    const conteudo = ler(a.caminho);
    if (conteudo !== null) Object.assign(doArquivo, parseEnv(conteudo));
  }
  return VARIAVEIS_DO_NODE_RECUSADAS
    .filter((nome) => ambiente[nome] !== undefined || doArquivo[nome] !== undefined)
    .map((nome) => `${nome}: variável do Node que muda o TLS, carrega código ou muda a rede; tire do terminal e do arquivo e rode com env -i (docs/provisionamento.md)`);
}

/**
 * As flags de `process.execArgv` fora da lista permitida (seção 20, R0207-03):
 * só `--env-file` e `--env-file-if-exists`, nas formas `--flag=<arquivo>` e
 * `--flag <arquivo>`, as únicas que o runbook e os scripts do `package.json`
 * usam. As flags de linha de comando têm o mesmo efeito das variáveis de
 * `VARIAVEIS_DO_NODE_RECUSADAS` (`--use-system-ca`, `--use-openssl-ca` e
 * `--openssl-config` mudam as CAs; `--tls-keylog` grava as chaves de toda
 * sessão TLS num arquivo; `--require` e `--import` carregam código;
 * `--use-env-proxy` muda a rota da rede) e vêm de um comando copiado de outra
 * instalação ou de um apelido do shell. Lista permitida, não proibida: flag
 * nova do Node também é recusada. O `NODE_OPTIONS` não aparece em `execArgv`:
 * ele é recusado pelo nome (`variaveisDoNodeNoProcesso`). Desde a seção 21
 * (R0210-04), o argumento depois de `--env-file` ou `--env-file-if-exists`
 * na forma separada que começa com `-` é recusado: nenhum arquivo de
 * ambiente do runbook tem esse nome, e a recusa não depende de como cada
 * versão do Node o trata.
 *
 * @param execArgv - `process.execArgv`.
 * @returns Uma linha com as flags recusadas, só pelo nome (sem o valor depois
 *   do `=` nem o argumento seguinte), ou nenhuma.
 */
export function flagsDoNodeRecusadas(execArgv: readonly string[]): string[] {
  const recusadas: string[] = [];
  for (let i = 0; i < execArgv.length; i++) {
    const a = execArgv[i]!;
    if (a === '--env-file' || a === '--env-file-if-exists') {
      // O arquivo vem no argumento seguinte (arquivosDeAmbiente lê igual).
      // Seção 21 (R0210-04): o seguinte que começa com `-` não é tomado como
      // arquivo, seja o que o Node da vez fizer com ele (o 22.23.5 o lê como
      // arquivo, e o 24.22.3 também; o 26, a verificar): recusado pelo nome dele.
      const seguinte = execArgv[i + 1];
      if (seguinte !== undefined && seguinte.startsWith('-')) {
        recusadas.push(`${a} seguido de ${seguinte.split('=')[0]!}`);
      }
      i++;
      continue;
    }
    if (a.startsWith('--env-file=') || a.startsWith('--env-file-if-exists=')) continue;
    // Só o nome: o valor (caminho do --tls-keylog, módulo do --require) não vai ao terminal.
    recusadas.push(a.startsWith('-') ? a.split('=')[0]! : '(argumento de outra flag)');
  }
  if (recusadas.length === 0) return [];
  const lista = [...new Set(recusadas)].join(', ');
  return [`flags do Node fora da lista permitida: ${lista}; só --env-file e --env-file-if-exists são aceitos (outra flag pode mudar o TLS, carregar código ou mudar a rede); rode o comando do runbook (docs/provisionamento.md)`];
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
 * Opções fixas com que o postgres.js é aberto, só por
 * `abrirConexaoConferida` (seção 19, R0205-04), que acrescenta o `ssl` e o
 * `onnotice`.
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

/**
 * Host em minúsculas e sem o ponto final, para comparar com as formas do
 * Supabase. Host com rótulo vazio (dois pontos seguidos) nunca chega aqui:
 * `conferirUrlDoPostgres` o recusa (seção 19, R0205-05).
 */
function normalizarHost(host: string): string {
  return host.toLowerCase().replace(/\.$/, '');
}

/**
 * Hosts do banco local, onde a conexão pode ser sem TLS (seção 19, R0205-01;
 * seção 20, R0207-01). `127.0.0.1` é endereço literal e não passa por
 * resolvedor nenhum; `localhost` depende da linha do `/etc/hosts` (sem ela, o
 * glibc pergunta ao DNS): no túnel SSH, o runbook manda `127.0.0.1`.
 */
export const HOSTS_LOCAIS: readonly string[] = ['localhost', '127.0.0.1'];

/**
 * O host é exatamente um dos `HOSTS_LOCAIS`, SEM normalizar (seção 20,
 * R0207-01): o postgres.js 3.4.10 conecta ao `hostname` do WHATWG URL
 * (`parseUrl` em `node_modules/postgres/src/index.js`), que num esquema não
 * especial (`postgresql://`) mantém as maiúsculas e o ponto final, e é esse
 * texto que vai ao resolvedor. `LocalHost` não é local (a comparação sem
 * diferenciar maiúsculas é do resolvedor, não daqui). `localhost.` e
 * `127.0.0.1.` não são locais: com o ponto final, o glibc não acha o nome no
 * `/etc/hosts`, o
 * `127.0.0.1.` não é endereço literal para o `getaddrinfo`, e os dois vão ao
 * DNS (executado na revisão da 0.20.7: a senha chegou em texto puro ao
 * servidor que o DNS falso indicou).
 *
 * @param host - O `hostname` do WHATWG URL, como o postgres.js o recebe.
 */
export function hostLocal(host: string): boolean {
  return HOSTS_LOCAIS.includes(host);
}

/**
 * Os `sslmode` aceitos (seção 19, R0205-01): fora do banco local, só
 * `verify-full`; no local, também nenhum e `disable`. No postgres.js 3.4.10,
 * `require`, `allow` e `prefer` fecham o TLS sem conferir certificado nem
 * nome (`secure()` em `node_modules/postgres/src/connection.js`), e o
 * cliente manda a senha a quem a pedir em claro.
 */
export function sslmodeAceito(host: string, sslmode: string | null): boolean {
  if (sslmode === 'verify-full') return true;
  return hostLocal(host) && (sslmode === null || sslmode === 'disable');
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
  } else if (/^\.|\.\./.test(u.hostname)) {
    // R0205-05: rótulo vazio tiraria o host das formas do Supabase (o pooler com dois pontos finais).
    problemas.push(`${variavel}: host com rótulo vazio (dois pontos seguidos ou ponto no começo) não é aceito (${remedio})`);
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
  } else if (chaves.length > 1) {
    problemas.push(`${variavel}: sslmode repetido na URL (${remedio})`);
  } else if (problemas.length === 0 && !sslmodeAceito(u.hostname, u.searchParams.get('sslmode'))
    && u.hostname.endsWith('.') && hostLocal(normalizarHost(u.hostname))) {
    // Seção 20 (R0207-01): o host local com ponto final iria ao DNS, e sem TLS a senha sairia a quem respondesse.
    problemas.push(`${variavel}: host local com ponto final (localhost. ou 127.0.0.1.) não é banco local: o nome vai ao DNS. Sem TLS, escreva 127.0.0.1 sem o ponto (no túnel SSH, sempre 127.0.0.1) (${remedio})`);
  } else if (problemas.length === 0 && !sslmodeAceito(u.hostname, u.searchParams.get('sslmode'))) {
    // R0205-01: o valor da lista não é segredo; a mensagem diz o aceito.
    problemas.push(`${variavel}: a URL precisa de sslmode=verify-full (TLS com o certificado e o nome do servidor conferidos); require, prefer, allow, verify-ca ou nenhum mandariam a senha a quem estivesse no meio da rede. Sem TLS, só no banco local (exatamente localhost ou 127.0.0.1, sem ponto final). Com a CA do Supabase, --ca-postgres <arquivo> (${remedio})`);
  } else if (problemas.length === 0 && isIP(u.hostname) !== 0 && !hostLocal(u.hostname)) {
    // Seção 19: com host IP, o postgres.js 3.4.10 não passa servername ao tls.connect, e o Node confere
    // o nome do certificado contra "localhost", não contra o IP (executado com o servidor falso, CT-H22).
    problemas.push(`${variavel}: host IP fora do banco local não é aceito: com ele, o nome do certificado não é conferido contra o servidor; use o nome do host (${remedio})`);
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

/** O que o postgres.js usaria para conectar (`sql.options`), no que o portão confere. */
export type ConexaoDoPostgresJs = {
  host: readonly string[]; port: readonly number[]; user: string; database: string;
  ssl: unknown; sslnegotiation: unknown; path: unknown; connection: Record<string, unknown>;
  socket?: unknown; debug?: unknown;
};

/**
 * O `ssl` com que o postgres.js é aberto (seção 19, R0205-01): `false` sem
 * TLS (só no banco local), ou um objeto só com `rejectUnauthorized: true` e,
 * com `--ca-postgres`, a `ca` lida. O objeto explícito, e não o texto
 * `verify-full`: o postgres.js 3.4.10 faz `Object.assign` dele nas opções do
 * `tls.connect`, e o `servername` é o host da conexão (`socket.host`), que o
 * portão confere igual ao da URL. `rejectUnauthorized` explícito vale também
 * contra um `NODE_TLS_REJECT_UNAUTHORIZED=0` que escapasse da recusa
 * (CT-H22, executado com o servidor falso).
 */
export type TlsDaConexao = false | { rejectUnauthorized: true; ca?: string[] };

/**
 * O TLS que o destino pede, com a CA lida ou sem ela. Congelado, com o vetor
 * `ca` (seção 20, R0207-02): o postgres.js guarda este mesmo objeto e o lê só
 * ao conectar.
 */
export function tlsDaConexao(destino: DestinoDoPostgres, ca: readonly string[] | null): TlsDaConexao {
  if (destino.sslmode !== 'verify-full') return false;
  return Object.freeze(ca === null ? { rejectUnauthorized: true } : { rejectUnauthorized: true, ca: Object.freeze([...ca]) as string[] }) as TlsDaConexao;
}

/**
 * Congela o que o portão julga no `.options` do cliente (seção 20, R0207-02):
 * o próprio `.options` (raso: nenhuma chave trocada nem acrescentada), o `ssl`
 * e o `ca` dele, os vetores `host` e `port` e o `connection` (os parâmetros de
 * inicialização). No postgres.js 3.4.10, `Connection` (connection.js)
 * desestrutura `ssl`, `host` e `port` no construtor, que roda dentro de
 * `postgres()`, mas guarda as REFERÊNCIAS, sem copiar: o `secure()` faz
 * `Object.assign` do objeto `ssl` só na hora de conectar, `connect()` lê
 * `host[i]` e `port[i]` também na hora, e `options.connection`,
 * `options.path`, `options.socket` e `options.pass` são lidos do `.options`
 * vivo (o cancelamento cria outra `Connection(options)`). Sem o congelamento,
 * uma linha no script depois do julgamento desligava a verificação ou trocava
 * o host (executado na revisão da 0.20.7). Ficam vivos os objetos que o
 * postgres.js grava depois de conectar (`shared`, `parameters`, `parsers`,
 * `serializers`). Num módulo ES (os dois scripts), a escrita no congelado
 * lança `TypeError`.
 */
function congelarOpcoes(o: unknown): void {
  if (o === null || typeof o !== 'object') return;
  const r = o as Record<string, unknown>;
  const ssl = r.ssl;
  if (ssl !== null && typeof ssl === 'object') {
    const ca = (ssl as Record<string, unknown>).ca;
    if (ca !== null && typeof ca === 'object') Object.freeze(ca);
    Object.freeze(ssl);
  }
  for (const chave of ['host', 'port', 'connection']) {
    const v = r[chave];
    if (v !== null && typeof v === 'object') Object.freeze(v);
  }
  Object.freeze(o);
}

/** O `ssl` do cliente é exatamente o esperado: nenhuma chave a mais (`checkServerIdentity`, `servername`...). */
function tlsConfere(ssl: unknown, esperado: TlsDaConexao): boolean {
  if (esperado === false) return ssl === false;
  if (ssl === null || typeof ssl !== 'object' || Array.isArray(ssl)) return false;
  const o = ssl as Record<string, unknown>;
  const chaves = Object.keys(o).sort();
  if (esperado.ca === undefined) return chaves.length === 1 && chaves[0] === 'rejectUnauthorized' && o.rejectUnauthorized === true;
  return chaves.length === 2 && chaves[0] === 'ca' && chaves[1] === 'rejectUnauthorized' && o.rejectUnauthorized === true
    && Array.isArray(o.ca) && o.ca.length === esperado.ca.length && o.ca.every((c, i) => c === esperado.ca![i]);
}

/**
 * A conexão que o postgres.js montaria é a da URL (R0204-01): um host só e
 * host, porta, usuário e banco iguais; nenhum parâmetro de inicialização além
 * do `application_name` padrão; nenhum `path` nem `sslnegotiation`; e o TLS
 * exatamente o esperado (seção 19). Pega a `PG*` que só o postgres.js vê, a
 * chave da query que ele mandaria ao servidor e a opção acrescentada depois.
 * Desde a seção 21 (R0210-02), também nenhum `socket` (a função que o
 * postgres.js 3.4.10 chama no lugar do `net.Socket`, sem passar pelo host
 * julgado) e `debug` falso (a função que recebe cada consulta com os
 * parâmetros): os dois vinham herdados de um `Object.prototype` poluído
 * antes da chamada.
 *
 * @param destino - O destino lido da URL.
 * @param o - O `.options` do cliente do postgres.js, ou null.
 * @param tls - O TLS esperado (`tlsDaConexao`).
 */
export function conexaoConfere(destino: DestinoDoPostgres, o: ConexaoDoPostgresJs | null, tls: TlsDaConexao): boolean {
  if (o === null) return false;
  const extras = Object.entries(o.connection ?? {}).filter(([k, v]) => !(k === 'application_name' && v === 'postgres.js'));
  return Array.isArray(o.host) && Array.isArray(o.port) && o.host.length === 1 && o.port.length === 1
    && o.host[0] === destino.host && o.port[0] === destino.porta
    && o.user === destino.usuario && o.database === destino.banco && tlsConfere(o.ssl, tls)
    && (o.sslnegotiation === null || o.sslnegotiation === undefined) && !o.path && extras.length === 0
    && o.socket === undefined && o.debug === false;
}

/** O cliente que `abrirConexaoConferida` devolve: o do postgres.js (ou um dublê nos testes). */
export type ClienteDoPostgres = { options: unknown; end(opcoes?: { timeout?: number }): Promise<void> };

/** Como o cliente é criado: `postgres(url, opcoes)` (dublê nos testes). */
export type FabricaDoPostgres = (url: string, opcoes: Record<string, unknown>) => ClienteDoPostgres;

const fabricaReal: FabricaDoPostgres = (url, opcoes) => postgres(url, opcoes) as unknown as ClienteDoPostgres;

/**
 * Monta, confere e abre a conexão do Postgres (seção 19, R0205-04): a única
 * chamada ao postgres.js dos scripts do operador. Confere a URL
 * (`conferirUrlDoPostgres`), monta as opções (`OPCOES_DA_CONEXAO`, o `ssl`
 * de `tlsDaConexao` e o `onnotice`), cria o cliente UMA vez e julga o
 * `.options` desse mesmo cliente (`conexaoConfere`): o que o script usa é o
 * que foi julgado, e o julgado fica congelado (`congelarOpcoes`, seção 20,
 * R0207-02). O postgres.js 3.4.10 só conecta na primeira consulta
 * (`connection.connect`, chamado pela fila), então o portão usa esta mesma
 * função sem abrir socket. As opções passadas ao postgres.js têm protótipo
 * nulo (seção 21, R0210-02): o `parseOptions` dele lê `o.socket`, `o.pass`,
 * `o.types`, `o.transform` e afins e as chaves de `defaults` (`debug`) pelo
 * operador `in`, e com um objeto comum herdaria o que alguém pusesse no
 * `Object.prototype` antes da chamada. O congelamento e o julgamento valem
 * para o `.options` do cliente, não para o processo: uma linha nova no
 * script pode trocar `tls.checkServerIdentity` ou `dns.lookup` do processo
 * (o CT-H25 recusa pela fonte os imports e as formas mais diretas; a defesa
 * contra a linha deliberada é a revisão do diff).
 *
 * @param url - A URL do Postgres.
 * @param variavel - O nome dela, para a mensagem.
 * @param ca - Os certificados de `--ca-postgres` (`lerCaDoPostgres`), ou null.
 * @param extra - `onnotice`, a fábrica (dublê nos testes) e o arquivo do operador, para a mensagem.
 */
export function abrirConexaoConferida(
  url: string, variavel: string, ca: readonly string[] | null,
  extra: { onnotice?: (aviso: unknown) => void; fabrica?: FabricaDoPostgres; arquivo?: string } = {},
): { ok: true; sql: Sql; destino: DestinoDoPostgres } | { ok: false; problemas: string[] } {
  const lida = conferirUrlDoPostgres(url, variavel);
  if (!lida.ok) return lida;
  const destino = lida.destino;
  const tls = tlsDaConexao(destino, ca);
  if (ca !== null && tls === false) {
    return { ok: false, problemas: [`--ca-postgres só vale com sslmode=verify-full na ${variavel} (docs/provisionamento.md)`] };
  }
  const opcoes = Object.assign(Object.create(null) as Record<string, unknown>, OPCOES_DA_CONEXAO, { ssl: tls });
  if (extra.onnotice) opcoes.onnotice = extra.onnotice;
  let sql: ClienteDoPostgres;
  try {
    sql = (extra.fabrica ?? fabricaReal)(url, opcoes);
  } catch {
    return { ok: false, problemas: [`${variavel}: o postgres.js recusou a URL (docs/provisionamento.md)`] };
  }
  // Seção 20 (R0207-02): congela antes de julgar; o que foi julgado não muda depois.
  congelarOpcoes(sql.options);
  const o = sql.options as ConexaoDoPostgresJs;
  if (!conexaoConfere(destino, o && typeof o === 'object' ? o : null, tls)) {
    // Nada foi conectado (só na primeira consulta); o cliente é descartado.
    void sql.end({ timeout: 0 }).catch(() => undefined);
    return { ok: false, problemas: [`${variavel}: o postgres.js montaria uma conexão diferente da URL (variável PG* no ambiente, parâmetro da URL ou opção a mais); a conexão precisa sair só da URL${extra.arquivo ? ` do ${extra.arquivo}` : ''} (docs/provisionamento.md)`] };
  }
  return { ok: true, sql: sql as unknown as Sql, destino };
}

/**
 * Lê e confere a CA de `--ca-postgres` (seção 19, R0205-01), antes de
 * qualquer conexão: arquivo regular que existe, ao menos um certificado PEM,
 * cada um lido por `X509Certificate`, de CA (`ca === true`) e no prazo.
 * Como o certificado do Supabase é emitido (CA própria do painel ou pública)
 * está a verificar (PEND-235). As mensagens não trazem o caminho nem o
 * conteúdo.
 *
 * @param caminho - O valor de `--ca-postgres`.
 * @param ler - Leitura do arquivo (dublê nos testes); null quando não existe ou não é arquivo.
 * @param agora - O relógio (dublê nos testes).
 */
export function lerCaDoPostgres(
  caminho: string, ler: (caminho: string) => string | null = lerArquivoRegular, agora: Date = new Date(),
): { ok: true; certificados: string[] } | { ok: false; problema: string } {
  const conteudo = ler(caminho);
  if (conteudo === null) return { ok: false, problema: '--ca-postgres: o arquivo não existe ou não é um arquivo regular' };
  const blocos = conteudo.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [];
  if (blocos.length === 0) return { ok: false, problema: '--ca-postgres: nenhum certificado PEM (-----BEGIN CERTIFICATE-----) no arquivo' };
  for (const pem of blocos) {
    let x: X509Certificate;
    try {
      x = new X509Certificate(pem);
    } catch {
      return { ok: false, problema: '--ca-postgres: certificado PEM inválido no arquivo' };
    }
    if (!x.ca) return { ok: false, problema: '--ca-postgres: certificado que não é de CA no arquivo (baixe a CA do painel do Supabase, não o certificado do servidor)' };
    if (agora < new Date(x.validFrom) || agora > new Date(x.validTo)) {
      return { ok: false, problema: '--ca-postgres: certificado fora do prazo de validade no arquivo' };
    }
  }
  return { ok: true, certificados: blocos };
}

/**
 * Lê o arquivo de `--ca-postgres` por um descritor só (seção 20, R0207-04):
 * abre com `O_NONBLOCK` (um FIFO abre na hora, sem esperar quem escreva),
 * confere `fstat` NO DESCRITOR e lê por ele. Antes eram `statSync` e
 * `readFileSync` pelo caminho: um FIFO posto no lugar entre as duas chamadas
 * travava o script na leitura. O link simbólico continua seguido (sem
 * `O_NOFOLLOW`): o operador escolhe o caminho, as CAs do sistema costumam
 * ser links, e o `fstat` julga o arquivo que o descritor abriu, sem janela.
 * Diretório, FIFO, socket e dispositivo dão null. Com `O_NOCTTY` (seção 21,
 * revisão da 0.20.10, seção 3.4), quando o Node expõe a constante: um
 * terminal aberto pelo caminho não vira o terminal de controle do processo.
 */
function lerArquivoRegular(caminho: string): string | null {
  let fd: number;
  try {
    fd = openSync(caminho, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOCTTY ?? 0));
  } catch {
    return null;
  }
  try {
    return fstatSync(fd).isFile() ? readFileSync(fd, 'utf8') : null;
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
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
  if (direto !== null) {
    // Seção 19 (R0205-06): o conflito não depende de maiúsculas (postgres.REFB no host de refa).
    const qualquer = /^[a-z_][a-z0-9_]*\.([a-z0-9]+)$/i.exec(destino.usuario)?.[1]?.toLowerCase() ?? null;
    return { ref: direto, conflito: qualquer !== null && qualquer !== direto };
  }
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

/**
 * O que o operador confirmou na linha de comando (seção 17 da spec 0020) e,
 * desde a seção 19, o caminho da CA do Postgres (`--ca-postgres`, sem
 * normalizar). O caminho é lido por `lerCaDoPostgres` antes do portão.
 */
export type ConfirmacaoDoProjeto = { projeto: string | null; postgres: string | null; ca?: string | null };

/**
 * Lê `--projeto` e `--postgres` dos argumentos, normalizados (sem espaço,
 * em minúsculas), e `--ca-postgres` (o caminho como veio; seção 19). Os
 * três recusados repetidos. Argumento que não é dos três vai para `outros`.
 *
 * @param argumentos - process.argv sem os dois primeiros.
 */
export function lerConfirmacao(argumentos: readonly string[]): { confirmacao: ConfirmacaoDoProjeto; outros: string[]; problemas: string[] } {
  const confirmacao: ConfirmacaoDoProjeto = { projeto: null, postgres: null, ca: null };
  const outros: string[] = [];
  const problemas: string[] = [];
  const vistos = new Set<string>();
  for (let i = 0; i < argumentos.length; i++) {
    const a = argumentos[i]!;
    if (a === '--projeto' || a === '--postgres' || a === '--ca-postgres') {
      if (vistos.has(a)) problemas.push(`${a} repetido: passe uma vez só`);
      vistos.add(a);
    }
    if (a === '--ca-postgres') {
      const valor = argumentos[i + 1];
      if (!valor || valor.startsWith('--')) {
        problemas.push('--ca-postgres precisa do caminho do arquivo da CA');
      } else {
        confirmacao.ca = valor;
        i++;
      }
    } else if (a === '--projeto' || a === '--postgres') {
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
 * @param tls - Os certificados de `--ca-postgres` já lidos (`lerCaDoPostgres`) e a fábrica do
 *   postgres.js (dublê nos testes), passados a `abrirConexaoConferida` (seção 19).
 */
export function portaoDoProjeto(
  c: ConfirmacaoDoProjeto, supabaseUrl: string, postgresUrl: string, variavel: string, arquivo: string,
  tls: { ca?: readonly string[] | null; fabrica?: FabricaDoPostgres } = {},
): { ok: true; projeto: ProjetoDoPostgres } | { ok: false; problemas: string[] } {
  const problemas: string[] = [];
  if (c.projeto === null) {
    problemas.push(`--projeto <ref> é obrigatório: o ref do projeto do Supabase tirado do inventário da instalação (fora do Supabase hospedado, o host da NEXT_PUBLIC_SUPABASE_URL); docs/provisionamento.md`);
  } else if (c.projeto !== projetoDaUrl(supabaseUrl)) {
    problemas.push(`--projeto não é o projeto da NEXT_PUBLIC_SUPABASE_URL: confira o ${arquivo} contra o inventário da instalação`);
  }
  // Seção 19 (R0205-04): a mesma função que os scripts usam para abrir; o
  // postgres.js só conecta na primeira consulta, que o portão nunca faz.
  const conexao = abrirConexaoConferida(postgresUrl, variavel, tls.ca ?? null, { fabrica: tls.fabrica, arquivo });
  if (!conexao.ok) return { ok: false, problemas: [...problemas, ...conexao.problemas] };
  void conexao.sql.end({ timeout: 0 }).catch(() => undefined);
  const destino = conexao.destino;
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
