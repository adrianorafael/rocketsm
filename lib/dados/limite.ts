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
 * Desde a 0.18.1 (revisão da spec 0019, achado 2), o comando é a chamada de
 * `privado.reservar_tentativa_de_limite` (migração 20261218100300), que pega
 * a trava consultiva da chave antes de contar: duas conexões (duas instâncias
 * da Vercel) com a mesma chave ficam em série, e a segunda conta a primeira.
 * Antes, cada comando contava sem ver o insert ainda não confirmado do outro.
 * A espera tem teto de 2 s (erro 55P03, que vira FalhaDeDependencia e falha
 * fechado). `reservar` grava só a tentativa que cabe e devolve o id, que
 * `devolver` apaga: o login reserva a falha por IP ANTES do Auth e devolve a
 * reserva quando a senha confere (lib/casos-de-uso/autenticacao/entrar.ts);
 * desde a spec 0022 (RF-J06, RF-J07), a API e o webhook fazem o mesmo com a
 * vaga de `integracao_falha_ip`, devolvida quando o banco autentica
 * (lib/casos-de-uso/integracoes/comum.ts).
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
   * Reserva uma tentativa só se ela cabe (a barrada não grava nada) e diz se
   * coube, com o id da linha gravada. Conta e grava em série com as outras
   * conexões, como `permitir`.
   *
   * @returns `cabe` e, quando coube, `reserva` (o id para `devolver`).
   * @throws FalhaDeDependencia quando o banco não responde ou a espera passa de 2 s.
   */
  reservar: (regra: RegraDeLimite, valor: string) => Promise<{ cabe: boolean; reserva: string | null }>;
  /**
   * Apaga uma reserva da chave (a tentativa não contou: o login deu certo).
   *
   * @throws FalhaDeDependencia quando o banco não responde.
   */
  devolver: (regra: RegraDeLimite, valor: string, reserva: string) => Promise<void>;
  /**
   * Apaga as tentativas de uma chave. Chamado depois do login que deu certo.
   *
   * @throws FalhaDeDependencia quando o banco não responde.
   */
  zerar: (regra: RegraDeLimite, valor: string) => Promise<void>;
  /**
   * Diz se a chave já passou do limite na janela, sem registrar tentativa.
   * Usado pelo limite do canal do Teams (lib/casos-de-uso/jobs/canal-teams.ts).
   * Não serve para bloqueio por falhas: ler e depois contar deixa a rajada
   * paralela passar (spec 0022, PEND-222; a API e o webhook usam `reservar`).
   *
   * @throws FalhaDeDependencia quando o banco não responde.
   */
  bloqueado: (regra: RegraDeLimite, valor: string) => Promise<boolean>;
  /**
   * Conta, sem gravar, as tentativas da chave na janela gravadas há mais de
   * `idadeSegundos`. Usado pela integração para dizer, na reserva barrada,
   * se o teto está cheio de falhas assentadas ou de vagas de requisições
   * ainda em voo (spec 0022, RF-J13; PEND-355). Só orienta o `Retry-After`:
   * não decide se a tentativa cabe.
   *
   * @throws FalhaDeDependencia quando o banco não responde.
   */
  assentadas: (regra: RegraDeLimite, valor: string, idadeSegundos: number) => Promise<number>;
};

/**
 * Cria um limitador sobre um executor SQL. Exportado para os testes; o código
 * de servidor usa `limitador()`.
 *
 * @param sql - Tag de template do driver `postgres` (ou falsa, no teste).
 * @returns `permitir`, `reservar`, `devolver`, `bloqueado`, `assentadas` e `zerar`.
 */
export function criarLimitador(sql: ExecutorSql): Limitador {
  /** Um comando: a função conta e grava em série pela trava da chave. */
  async function reservarNoBanco(regra: RegraDeLimite, valor: string, contaExcedente: boolean) {
    const chave = chaveDeLimite(regra.prefixo, valor);
    try {
      const linhas = await sql<{ reserva: string | number | null; total: number; cabe: boolean }[]>`
        select reserva, total, cabe
          from privado.reservar_tentativa_de_limite(${chave}, ${regra.janelaSegundos}, ${regra.maximo}, ${contaExcedente})
      `;
      const linha = linhas[0];
      const total = Number(linha?.total);
      if (!linha || !Number.isFinite(total) || typeof linha.cabe !== 'boolean') throw new Error('contagem sem resultado');
      // bigint volta como texto no postgres.js; o valor só volta para o banco.
      return { cabe: linha.cabe && total <= regra.maximo, reserva: linha.reserva === null ? null : String(linha.reserva) };
    } catch (causa) {
      throw new FalhaDeDependencia('banco', causa);
    }
  }

  return {
    async permitir(regra, valor) {
      return (await reservarNoBanco(regra, valor, true)).cabe;
    },
    async reservar(regra, valor) {
      const r = await reservarNoBanco(regra, valor, false);
      return { cabe: r.cabe, reserva: r.cabe ? r.reserva : null };
    },
    async devolver(regra, valor, reserva) {
      const chave = chaveDeLimite(regra.prefixo, valor);
      try {
        await sql`delete from public.eventos_limite where id = ${reserva} and chave = ${chave}`;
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
    async assentadas(regra, valor, idadeSegundos) {
      const chave = chaveDeLimite(regra.prefixo, valor);
      try {
        const linhas = await sql<{ total: number }[]>`
          select count(*)::int as total from public.eventos_limite
           where chave = ${chave}
             and criado_em > now() - make_interval(secs => ${regra.janelaSegundos})
             and criado_em <= now() - make_interval(secs => ${idadeSegundos})
        `;
        const total = Number(linhas[0]?.total);
        if (!Number.isFinite(total)) throw new Error('contagem sem resultado');
        return total;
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
