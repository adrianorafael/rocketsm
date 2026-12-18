/**
 * Fila de contas no banco (spec 0011, RF-U12; spec 0012, RF-V04): pedidos
 * de conta (`convites_usuario`) e os pedidos `banir`, `desbanir`,
 * `trocar_email` e `remover_fatores` (`pendencias_contas`), e, desde a
 * spec 0021, a etapa `fatores` do tique. Só chama as funções de `privado`
 * das migrações 20261211100100, 20261212100000 e 20261220100100; nenhuma
 * regra de negócio aqui.
 *
 * Mesma conexão de servidor dos jobs (`POSTGRES_URL`, pooler em modo
 * transação, sem prepared statements), como lib/dados/retencao.ts: as
 * funções de `privado` têm execute revogado de anon e authenticated e só
 * são alcançadas a partir de lib/casos-de-uso/jobs. `bigint` volta como
 * texto (postgres@3.4.10), por isso os ids passam por `Number`.
 */
import 'server-only';
import postgres from 'postgres';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { env } from '@/lib/env';
import type { ExecutorSql } from './limite';

/** Pedido de conta reservado para a porta do Auth. */
export type ConviteReservado = {
  id: number;
  email: string;
  nome: string;
  /** `convite`: e-mail de convite; `cadastro`: conta criada e link de definição de senha (D-004). */
  modo: 'convite' | 'cadastro';
  /** Já preenchido quando a conta foi criada numa tentativa anterior. */
  usuarioId: string | null;
  tentativas: number;
};

/** Tipos de pedido (spec 0012 acrescentou a troca de e-mail e a remoção dos fatores). */
export const TIPOS_DE_PEDIDO = ['banir', 'desbanir', 'trocar_email', 'remover_fatores'] as const;
export type TipoDePedido = (typeof TIPOS_DE_PEDIDO)[number];

export type PedidoDeConta = {
  id: number;
  tipo: TipoDePedido;
  usuarioId: string;
  /** E-mail do perfil (a troca gera o link a partir dele); nulo se o perfil sumiu. */
  emailAtual: string | null;
  /** Só na troca de e-mail. */
  novoEmail: string | null;
  tentativas: number;
};

export type RepositorioContas = {
  /** Reserva por tempo, sem gastar tentativa (`privado.reservar_convites`). */
  reservarConvites(lote: number, reservaSeg: number): Promise<ConviteReservado[]>;
  /** Cria o perfil, os papéis e os grupos e marca como enviado (`privado.concluir_convite`). */
  concluirConvite(id: number, usuarioId: string): Promise<void>;
  /** Conta a falha; na quinta, `falhou` (`privado.falhar_convite`). */
  falharConvite(id: number, erro: string): Promise<void>;
  /** Os quatro tipos (`privado.reservar_pedidos_de_conta`, spec 0012). */
  reservarPedidos(lote: number, reservaSeg: number): Promise<PedidoDeConta[]>;
  /** Conta do Auth com o e-mail, criada numa tentativa anterior (`privado.conta_auth_por_email`). */
  contaPorEmail(email: string): Promise<string | null>;
  /** Conclui ou conta a falha; falso quando a linha já não estava pendente. */
  concluirPedido(id: number, ok: boolean, erro?: string): Promise<boolean>;
};

type Linha<T> = T[];

/**
 * Monta o repositório sobre uma conexão.
 *
 * @param sql - Conexão postgres.js (ou dublê com a mesma forma).
 */
export function criarRepositorioContas(sql: ExecutorSql): RepositorioContas {
  return {
    async reservarConvites(lote, reservaSeg) {
      const linhas = await sql<Linha<{ id: string | number; email: string; nome: string; modo: ConviteReservado['modo']; usuario_id: string | null; tentativas: number }>>`
        select id, email, nome, modo, usuario_id, tentativas from privado.reservar_convites(${lote}, ${reservaSeg})`;
      return linhas.map((c) => ({ id: Number(c.id), email: c.email, nome: c.nome, modo: c.modo, usuarioId: c.usuario_id, tentativas: Number(c.tentativas) }));
    },
    async concluirConvite(id, usuarioId) {
      await sql`select privado.concluir_convite(${id}, ${usuarioId}::uuid)`;
    },
    async falharConvite(id, erro) {
      await sql`select privado.falhar_convite(${id}, ${erro})`;
    },
    async reservarPedidos(lote, reservaSeg) {
      const linhas = await sql<Linha<{ id: string | number; tipo: TipoDePedido; usuario_id: string; email_atual: string | null; novo_email: string | null; tentativas: number }>>`
        select id, tipo, usuario_id, email_atual, novo_email, tentativas from privado.reservar_pedidos_de_conta(${lote}, ${reservaSeg})`;
      return linhas.map((p) => ({
        id: Number(p.id), tipo: p.tipo, usuarioId: p.usuario_id, emailAtual: p.email_atual, novoEmail: p.novo_email, tentativas: Number(p.tentativas),
      }));
    },
    async contaPorEmail(email) {
      const [l] = await sql<Linha<{ id: string | null }>>`select privado.conta_auth_por_email(${email}) as id`;
      return l?.id ?? null;
    },
    async concluirPedido(id, ok, erro) {
      const [l] = await sql<Linha<{ r: boolean | null }>>`select privado.concluir_pendencia_conta(${id}, ${ok}, ${erro ?? null}) as r`;
      return l?.r === true;
    },
  };
}

/** Contagens da etapa `fatores` (spec 0021, RF-D25), conferidas por esquema estrito. */
export type ContagemDosFatores = { regravadas: number; avisadas: number; adiadas: number };
export type ContagemDasSenhas = { consolidadas: number; avisadas: number; adiadas: number };

/**
 * O relógio do conjunto de fatores e a marca da troca de senha (spec 0021,
 * RF-D25), pela mesma conexão: as duas funções tomam a trava da pessoa sem
 * espera antes de travar linha e avisam pela janela de 10 minutos.
 */
export type RepositorioFatores = {
  /** Regrava a impressão divergente e avisa (`conferir_fatores_conhecidos`). */
  conferirFatoresConhecidos(lote: number): Promise<ContagemDosFatores>;
  /** Consolida as marcas pendentes e avisa (`avisar_trocas_de_senha`). */
  avisarTrocasDeSenha(lote: number): Promise<ContagemDasSenhas>;
};

const quantidade = z.number().int().nonnegative();
const EsquemaDosFatores = z.object({ regravadas: quantidade, avisadas: quantidade, adiadas: quantidade }).strict();
const EsquemaDasSenhas = z.object({ consolidadas: quantidade, avisadas: quantidade, adiadas: quantidade }).strict();

/**
 * O jsonb da função pelo esquema estrito (revisão R020B-09): uma forma
 * inesperada é falha de dependência, nunca "nada a fazer" com zeros.
 */
function contagem<T>(esquema: z.ZodType<T>, valor: unknown): T {
  const r = esquema.safeParse(valor);
  if (!r.success) throw new FalhaDeDependencia('banco', r.error);
  return r.data;
}

/**
 * Monta o repositório dos fatores sobre uma conexão.
 *
 * @param sql - Conexão postgres.js (ou dublê com a mesma forma).
 */
export function criarRepositorioFatores(sql: ExecutorSql): RepositorioFatores {
  return {
    async conferirFatoresConhecidos(lote) {
      const [l] = await sql<Linha<{ r: unknown }>>`select privado.conferir_fatores_conhecidos(${lote}) as r`;
      return contagem(EsquemaDosFatores, l?.r);
    },
    async avisarTrocasDeSenha(lote) {
      const [l] = await sql<Linha<{ r: unknown }>>`select privado.avisar_trocas_de_senha(${lote}) as r`;
      return contagem(EsquemaDasSenhas, l?.r);
    },
  };
}

let conexao: ExecutorSql | undefined;
let instancia: RepositorioContas | undefined;
let fatores: RepositorioFatores | undefined;

function conexaoDasContas(): ExecutorSql {
  conexao ??= postgres(env.POSTGRES_URL, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 5 }) as unknown as ExecutorSql;
  return conexao;
}

/** O repositório da aplicação, com a conexão criada na primeira chamada. */
export function repositorioContas(): RepositorioContas {
  instancia ??= criarRepositorioContas(conexaoDasContas());
  return instancia;
}

/** O repositório dos fatores, na mesma conexão das contas. */
export function repositorioFatores(): RepositorioFatores {
  fatores ??= criarRepositorioFatores(conexaoDasContas());
  return fatores;
}
