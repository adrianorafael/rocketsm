/**
 * Limite de taxa por chave, com o contador no Postgres (CTRL-009, P15 da
 * linha de base, SD-137, ADR 0025 item 3). Nunca em memória do processo: cada
 * invocação da função pode cair numa instância diferente.
 *
 * Tabela `public.eventos_limite` (migração 20261205120400): RLS ligada e
 * nenhuma política, sem grant para anon e authenticated. Só esta conexão
 * direta (`POSTGRES_URL`, pooler 6543) a alcança. O papel da conexão não passa
 * pela RLS: a única coisa que este módulo faz é contar chaves, e a chave é
 * montada por `chaveDeLimite`, nunca recebida pronta do usuário.
 *
 * Modelo: lib/limite.ts da skill (linha-de-base-de-seguranca.md §7), com duas
 * mudanças: inserção e contagem num comando só (uma ida ao banco, sem estado
 * entre duas consultas no pooler em modo transação), e chave longa trocada por
 * hash, porque a coluna tem check de 200 caracteres.
 *
 * Conferido em postgres@3.4.10 (node_modules/postgres/types/index.d.ts:
 * `postgres(url, options)`, opção `prepare`, tag de template parametrizada)
 * em 2026-12-05. `prepare: false` porque o pooler em modo transação não aceita
 * prepared statements (supabase.com/docs/guides/database/connecting-to-postgres,
 * citado pela skill; a verificar no projeto hospedado).
 */
import 'server-only';
import { createHash } from 'node:crypto';
import postgres from 'postgres';
import { env } from '@/lib/env';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import type { RegraDeLimite } from '@/lib/dominio/autenticacao';

/** Tamanho máximo da coluna `eventos_limite.chave` (check da migração). */
export const TAMANHO_MAXIMO_DA_CHAVE = 200;

/**
 * O mínimo do driver que este módulo usa: a tag de template parametrizada.
 * Os testes passam uma função falsa com a mesma forma.
 */
export type ExecutorSql = <T>(partes: TemplateStringsArray, ...valores: unknown[]) => PromiseLike<T>;

/**
 * Monta a chave `<prefixo>:<valor>`. O valor é aparado e posto em minúsculas
 * (e-mail com caixa diferente conta como o mesmo). Se a chave passar de 200
 * caracteres, o valor vira `h:<sha256>` para caber no check sem truncar e sem
 * misturar duas pessoas.
 *
 * @param prefixo - Prefixo da regra (`login`, `recuperar_ip`...).
 * @param valor - E-mail, IP ou outro identificador.
 * @returns A chave pronta, sempre com até 200 caracteres.
 */
export function chaveDeLimite(prefixo: string, valor: string): string {
  const normalizado = valor.trim().toLowerCase();
  const chave = `${prefixo}:${normalizado}`;
  if (chave.length <= TAMANHO_MAXIMO_DA_CHAVE) return chave;
  return `${prefixo}:h:${createHash('sha256').update(normalizado).digest('hex')}`;
}

/** As duas operações do limitador, ligadas a um executor SQL. */
export type Limitador = {
  /**
   * Registra uma tentativa e diz se ela ainda cabe no limite. Conta TODA
   * tentativa, inclusive a que estourou: quem insiste durante o bloqueio
   * continua bloqueado.
   *
   * @throws FalhaDeDependencia quando o banco não responde. Quem chama decide
   *   se falha aberto ou fechado (spec 0003, seção 7).
   */
  permitir: (regra: RegraDeLimite, valor: string) => Promise<boolean>;
  /**
   * Apaga as tentativas de uma chave. Chamado depois do login que deu certo.
   *
   * @throws FalhaDeDependencia quando o banco não responde.
   */
  zerar: (regra: RegraDeLimite, valor: string) => Promise<void>;
  /**
   * Diz se a chave já passou do limite na janela, sem registrar tentativa.
   * Usado pelo bloqueio por falhas (spec 0006 RF-I11): só a falha conta
   * (`permitir`), e a consulta antes da autenticação só lê.
   *
   * @throws FalhaDeDependencia quando o banco não responde.
   */
  bloqueado: (regra: RegraDeLimite, valor: string) => Promise<boolean>;
};

/**
 * Cria um limitador sobre um executor SQL. Exportado para os testes; o código
 * de servidor usa `limitador()`.
 *
 * @param sql - Tag de template do driver `postgres` (ou falsa, no teste).
 * @returns `permitir` e `zerar`.
 */
export function criarLimitador(sql: ExecutorSql): Limitador {
  return {
    async permitir(regra, valor) {
      const chave = chaveDeLimite(regra.prefixo, valor);
      try {
        // Um comando: a CTE insere e o select conta as anteriores na janela
        // mais a recém-inserida (que a CTE ainda não deixa ver na tabela).
        const linhas = await sql<{ total: number }[]>`
          with nova as (insert into public.eventos_limite (chave) values (${chave}) returning 1)
          select (select count(*)::int from public.eventos_limite
                   where chave = ${chave}
                     and criado_em > now() - make_interval(secs => ${regra.janelaSegundos}))
               + (select count(*)::int from nova) as total
        `;
        const total = Number(linhas[0]?.total);
        if (!Number.isFinite(total)) throw new Error('contagem sem resultado');
        return total <= regra.maximo;
      } catch (causa) {
        throw new FalhaDeDependencia('banco', causa);
      }
    },
    async bloqueado(regra, valor) {
      const chave = chaveDeLimite(regra.prefixo, valor);
      try {
        const linhas = await sql<{ total: number }[]>`
          select count(*)::int as total from public.eventos_limite
           where chave = ${chave}
             and criado_em > now() - make_interval(secs => ${regra.janelaSegundos})
        `;
        const total = Number(linhas[0]?.total);
        if (!Number.isFinite(total)) throw new Error('contagem sem resultado');
        return total >= regra.maximo;
      } catch (causa) {
        throw new FalhaDeDependencia('banco', causa);
      }
    },
    async zerar(regra, valor) {
      const chave = chaveDeLimite(regra.prefixo, valor);
      try {
        await sql`delete from public.eventos_limite where chave = ${chave}`;
      } catch (causa) {
        throw new FalhaDeDependencia('banco', causa);
      }
    },
  };
}

let instancia: Limitador | undefined;

/**
 * O limitador da aplicação, com uma conexão por instância da função, criada
 * na primeira chamada (importar o módulo não abre conexão).
 *
 * @returns O limitador sobre `POSTGRES_URL`.
 */
export function limitador(): Limitador {
  instancia ??= criarLimitador(
    postgres(env.POSTGRES_URL, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 5 }) as unknown as ExecutorSql,
  );
  return instancia;
}
