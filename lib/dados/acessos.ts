/**
 * Registro do acesso (spec 0030, RF-CP26) pela conexão direta do servidor
 * (`POSTGRES_URL`): a função tem execute revogado da sessão, para ninguém
 * escrever o próprio histórico pela Data API. A rede chega truncada; o
 * navegador e o sistema, já como categoria (lib/dominio/conta/acesso.ts).
 *
 * Mesma forma de lib/dados/retencao.ts: `prepare: false` por causa do pooler em
 * modo transação (a verificar no projeto hospedado).
 */
import 'server-only';
import postgres from 'postgres';
import { env } from '@/lib/env';
import type { Navegador, Sistema } from '@/lib/dominio/conta/acesso';
import type { ExecutorSql } from './limite';

export type AcessoDaConta = {
  usuarioId: string;
  sessaoId: string;
  navegador: Navegador;
  sistema: Sistema;
  rede: string | null;
};

export type RepositorioAcessos = { registrar(acesso: AcessoDaConta): Promise<void> };

/** Monta o repositório sobre uma conexão (ou um dublê com a mesma forma). */
export function criarRepositorioAcessos(sql: ExecutorSql): RepositorioAcessos {
  return {
    async registrar(a) {
      await sql`select privado.registrar_acesso(${a.usuarioId}, ${a.sessaoId}, ${a.navegador}, ${a.sistema}, ${a.rede}::cidr)`;
    },
  };
}

let instancia: RepositorioAcessos | undefined;

/** O repositório da aplicação, com a conexão criada na primeira chamada. */
export function repositorioAcessos(): RepositorioAcessos {
  instancia ??= criarRepositorioAcessos(
    postgres(env.POSTGRES_URL, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 3 }) as unknown as ExecutorSql,
  );
  return instancia;
}
