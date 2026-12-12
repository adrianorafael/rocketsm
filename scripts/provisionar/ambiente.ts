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
 *   2. Auth e Postgres do mesmo projeto: o ref do projeto sai do host da
 *      `NEXT_PUBLIC_SUPABASE_URL` (`<ref>.supabase.co`) e do host da URL do
 *      Postgres (`db.<ref>.supabase.co`) ou do usuário do pooler
 *      (`<papel>.<ref>`). As duas formas estão a verificar num projeto
 *      (PEND-235): fora delas (banco local, domínio próprio), "a verificar",
 *      nunca recusa.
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
 * `--env-file` dizem (o shell venceu o arquivo).
 *
 * @param nomes - As variáveis que o script lê.
 * @param execArgv - `process.execArgv`.
 * @param ambiente - `process.env`.
 * @param ler - Leitura do arquivo (dublê nos testes); null quando não existe.
 * @returns Uma linha por variável divergente, só com o nome.
 */
export function divergenciasDoAmbiente(
  nomes: readonly string[], execArgv: readonly string[], ambiente: Record<string, string | undefined>,
  ler: (caminho: string) => string | null = lerSeExistir,
): string[] {
  const doArquivo: Record<string, string | undefined> = {};
  for (const a of arquivosDeAmbiente(execArgv)) {
    const conteudo = ler(a.caminho);
    // Arquivo que não existe: o Node já recusou (--env-file) ou ignorou (--env-file-if-exists).
    if (conteudo !== null) Object.assign(doArquivo, parseEnv(conteudo));
  }
  return nomes
    .filter((nome) => doArquivo[nome] !== undefined && ambiente[nome] !== undefined && ambiente[nome] !== doArquivo[nome])
    .map((nome) => `${nome}: o valor exportado no shell é diferente do arquivo de --env-file e venceria o arquivo; rode com env -i (docs/provisionamento.md)`);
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

/** Resultado da comparação do projeto do Auth com o do Postgres. */
export type ProjetoDoPostgres = 'mesmo' | 'diferente' | 'a_verificar';

/**
 * Compara o ref do projeto da API do Supabase com o da URL do Postgres.
 *
 * @returns 'a_verificar' quando um dos dois está fora das formas conhecidas.
 */
export function projetoDoPostgres(supabaseUrl: string, postgresUrl: string): ProjetoDoPostgres {
  const a = refDoSupabase(supabaseUrl);
  const b = refDoPostgres(postgresUrl);
  if (!a || !b) return 'a_verificar';
  return a === b ? 'mesmo' : 'diferente';
}

/** A linha do terminal sobre o projeto do Postgres (sem host nem usuário). */
export function linhaDoPostgres(r: ProjetoDoPostgres, variavel: string): string {
  if (r === 'mesmo') return `Postgres (${variavel}): mesmo projeto da NEXT_PUBLIC_SUPABASE_URL (ref conferido).`;
  if (r === 'diferente') return `Postgres (${variavel}): projeto DIFERENTE da NEXT_PUBLIC_SUPABASE_URL.`;
  return `Postgres (${variavel}): a verificar se é o mesmo projeto da NEXT_PUBLIC_SUPABASE_URL (host fora do formato do Supabase).`;
}
