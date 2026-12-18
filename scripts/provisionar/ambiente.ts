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
 *      Postgres (`db.<ref>.supabase.co`) ou do usuário do pooler
 *      (`<papel>.<ref>`). As duas formas estão a verificar num projeto
 *      (PEND-235): fora delas (banco local, domínio próprio), o portão do
 *      item 3 pede o host confirmado.
 *
 *   3. O projeto confirmado pelo operador (`--projeto`, 0.19.2, R0020-15,
 *      PEND-260): `projetoDaUrl` dá o ref (ou, fora do Supabase hospedado,
 *      o host) que ele precisa digitar. Desde a seção 17 da spec 0020
 *      (R0020-18, PEND-286), `portaoDoProjeto` amarra também a URL do
 *      Postgres: o ref dela precisa ser o do `--projeto`, e fora das formas
 *      conhecidas o operador confirma o host dela em `--postgres`; sem isso,
 *      recusa (não há mais "a verificar" que deixe seguir).
 *   4. A guarda de execução direta (`execucaoDireta`, 0.19.2, PEND-255):
 *      `import.meta.main` que não é booleano (Node anterior ao 22.18, ou
 *      23 e 24.0 a 24.1) recusa em vez de sair com 0 sem fazer nada.
 *   5. As variáveis `PG*` que o postgres.js usa para completar a URL
 *      (`VARIAVEIS_DO_POSTGRES_JS`, R0020-19, PEND-287) entram na lista de
 *      `divergenciasDoAmbiente` dos dois scripts.
 *
 * Nada aqui devolve valor de variável, host do Postgres, usuário ou senha:
 * só nomes e o resultado da comparação.
 *
 * Roda direto no Node (remoção de tipos), sem o apelido @/ e sem Zod.
 */
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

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
 * Se o script deve rodar (PEND-255): `import.meta.main` existe desde o Node
 * 22.18 (experimental no Node 22); antes dele é `undefined`, e a guarda
 * antiga sairia com 0 sem fazer nada.
 *
 * @param main - `import.meta.main`.
 * @returns 'sim' (chamado como script), 'nao' (importado, por exemplo pelo
 *   vitest, onde vale false) ou 'sem_suporte' (Node sem `import.meta.main`).
 */
export function execucaoDireta(main: unknown): 'sim' | 'nao' | 'sem_suporte' {
  if (typeof main !== 'boolean') return 'sem_suporte';
  return main ? 'sim' : 'nao';
}

/**
 * A linha do terminal quando o Node não tem `import.meta.main` (entrou no
 * v22.18.0 e no v24.2.0: nodejs.org/api/esm.html, conferido em 2026-12-18;
 * no 23 e no 24.0 e 24.1 é `undefined`).
 */
export const NODE_SEM_SUPORTE = 'Node sem import.meta.main: use o Node 22.18 ou mais novo da linha 22, ou o 24.2 ou mais novo (engines do package.json). Nada foi feito.';

/**
 * Variáveis que o postgres.js 3.4.10 lê do ambiente
 * (`node_modules/postgres/src/index.js`, `parseOptions`; conferida por
 * tests/unit/provisionamento-ambiente.test.ts): as que completam a URL
 * (host, porta, usuário, senha, banco), as lidas pelo nome e as das opções
 * padrão (`'PG' + chave.toUpperCase()`, entre elas `PGSSL`, que mudaria o
 * TLS de uma URL sem `sslmode`). Com algum `--env-file` lido, a que vem só
 * do shell é recusada como as demais (R0020-19).
 */
export const VARIAVEIS_DO_POSTGRES_JS = [
  'PGHOST', 'PGPORT', 'PGUSER', 'PGUSERNAME', 'PGPASSWORD', 'PGDATABASE', 'PGAPPNAME', 'PGTARGETSESSIONATTRS', // scan-secrets:allow (nomes de variável, sem valor)
  'PGMAX', 'PGSSL', 'PGSSLNEGOTIATION', 'PGIDLE_TIMEOUT', 'PGCONNECT_TIMEOUT', 'PGMAX_LIFETIME', 'PGMAX_PIPELINE', 'PGBACKOFF',
  'PGKEEP_ALIVE', 'PGPREPARE', 'PGDEBUG', 'PGFETCH_TYPES', 'PGPUBLICATIONS', 'PGTARGET_SESSION_ATTRS',
] as const;

/** O ref do projeto no host da API do Supabase (`<ref>.supabase.co`), ou null. */
export function refDoSupabase(url: string): string | null {
  try {
    return /^([a-z0-9]+)\.supabase\.co$/.exec(new URL(url).hostname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * O ref do projeto numa URL do Postgres: o host da conexão direta
 * (`db.<ref>.supabase.co`) ou o usuário do pooler (`<papel>.<ref>`).
 */
export function refDoPostgres(url: string): string | null {
  try {
    const u = new URL(url);
    const direto = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(u.hostname)?.[1];
    if (direto) return direto;
    return /^[a-z_][a-z0-9_]*\.([a-z0-9]+)$/.exec(decodeURIComponent(u.username))?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Resultado da comparação do projeto do Auth com o do Postgres.
 * 'host_confirmado': fora das formas do Supabase, o host confirmado pelo
 * operador em `--postgres` (seção 17 da spec 0020).
 */
export type ProjetoDoPostgres = 'mesmo' | 'diferente' | 'a_verificar' | 'host_confirmado';

/** A linha do terminal sobre o projeto do Postgres (sem host nem usuário). */
export function linhaDoPostgres(r: ProjetoDoPostgres, variavel: string): string {
  if (r === 'mesmo') return `Postgres (${variavel}): mesmo projeto da NEXT_PUBLIC_SUPABASE_URL (ref conferido).`;
  if (r === 'diferente') return `Postgres (${variavel}): projeto DIFERENTE da NEXT_PUBLIC_SUPABASE_URL.`;
  if (r === 'host_confirmado') return `Postgres (${variavel}): host confirmado por --postgres (fora do formato do Supabase, sem ref para conferir).`;
  return `Postgres (${variavel}): a verificar se é o mesmo projeto da NEXT_PUBLIC_SUPABASE_URL (host fora do formato do Supabase).`;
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

/**
 * O host da URL do Postgres como o operador o confirma em `--postgres`: o
 * `host` do WHATWG URL (com a porta quando a URL tem), em minúsculas.
 */
export function hostDoPostgres(postgresUrl: string): string | null {
  try {
    return new URL(postgresUrl).host.toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * O portão do projeto (R0020-15 e R0020-18): `--projeto` igual ao projeto da
 * `NEXT_PUBLIC_SUPABASE_URL` e a URL do Postgres amarrada a ele, pelo ref
 * quando as duas URLs o trazem (`<ref>.supabase.co`; `db.<ref>.supabase.co`
 * ou usuário `<papel>.<ref>`) ou, com uma delas fora dessas formas, pelo
 * host da URL do Postgres confirmado em `--postgres`. Nenhuma recusa mostra o
 * valor esperado: copiar da mensagem desfaria o portão.
 *
 * @param c - O que o operador confirmou.
 * @param supabaseUrl - NEXT_PUBLIC_SUPABASE_URL (já validada).
 * @param postgresUrl - A URL do Postgres que o script vai usar (já validada).
 * @param variavel - O nome dela, para a mensagem.
 * @param arquivo - O arquivo do operador, para a mensagem (`seed.env`, `conferir.env`).
 */
export function portaoDoProjeto(
  c: ConfirmacaoDoProjeto, supabaseUrl: string, postgresUrl: string, variavel: string, arquivo: string,
): { ok: true; projeto: ProjetoDoPostgres } | { ok: false; problemas: string[] } {
  const problemas: string[] = [];
  if (c.projeto === null) {
    problemas.push(`--projeto <ref> é obrigatório: o ref do projeto do Supabase tirado do inventário da instalação (fora do Supabase hospedado, o host da NEXT_PUBLIC_SUPABASE_URL); docs/provisionamento.md`);
  } else if (c.projeto !== projetoDaUrl(supabaseUrl)) {
    problemas.push(`--projeto não é o projeto da NEXT_PUBLIC_SUPABASE_URL: confira o ${arquivo} contra o inventário da instalação`);
  }
  // O ref só amarra quando as duas URLs o trazem (o --projeto já é o da URL
  // do Auth); com uma delas fora das formas do Supabase (domínio próprio no
  // Auth, banco local), o host da URL do Postgres confirmado em --postgres.
  const refPg = refDoPostgres(postgresUrl);
  const refAuth = refDoSupabase(supabaseUrl);
  if (refPg !== null && refAuth !== null) {
    if (refAuth !== refPg) {
      problemas.push(`NEXT_PUBLIC_SUPABASE_URL e ${variavel} são de projetos diferentes do Supabase (ref diferente)`);
    }
  } else if (c.postgres === null) {
    problemas.push(`${variavel} ou a NEXT_PUBLIC_SUPABASE_URL está fora das formas do Supabase (<ref>.supabase.co; db.<ref>.supabase.co ou usuário <papel>.<ref>), e o ref não amarra o projeto: confirme o host da ${variavel} pelo inventário da instalação com --postgres <host:porta>; docs/provisionamento.md`);
  } else if (c.postgres !== hostDoPostgres(postgresUrl)) {
    problemas.push(`--postgres não é o host da ${variavel}: confira o ${arquivo} contra o inventário da instalação (o host com a porta, como está na URL)`);
  }
  if (problemas.length > 0) return { ok: false, problemas };
  return { ok: true, projeto: refPg !== null && refAuth !== null ? 'mesmo' : 'host_confirmado' };
}
