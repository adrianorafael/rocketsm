/**
 * Filas de saída, SLA e controle de execução no banco (spec 0005, ADR 0020,
 * SD-100 a SD-120). Só chama as funções de `privado` da migração
 * 20261206120000; nenhuma regra de negócio aqui.
 *
 * Conexão própria sobre `POSTGRES_URL` (pooler em modo transação, sem
 * prepared statements, como lib/dados/limite.ts). As funções de `privado`
 * têm execute revogado de anon e authenticated: só esta conexão de servidor
 * as alcança, e só a partir de lib/casos-de-uso/jobs.
 *
 * O despacho roda numa transação: a reserva por `for update skip locked`
 * segura os eventos até o commit, e o commit grava fila, avisos e
 * `despachado_em` juntos (SD-119). A reserva de envios é um comando só,
 * confirmado antes de qualquer chamada HTTP (SD-109).
 *
 * Conferido em postgres@3.4.10 (node_modules/postgres/types/index.d.ts):
 * `sql.begin(cb)` devolve o resultado do callback; `bigint` volta como texto,
 * por isso os ids passam por `Number`. JSON vai como texto com
 * `::text::jsonb`: sem o `::text`, o driver manda o parâmetro como `json` e o
 * banco recebe uma string JSON em vez do objeto (visto no ensaio).
 */
import 'server-only';
import postgres from 'postgres';
import { env } from '@/lib/env';
import type { ExecutorSql } from './limite';

/** Evento reservado para despacho, com o registro e os destinatários já filtrados no banco. */
export type EventoReservado = {
  evento: {
    id: number; id_evento: string; tarefa_id: number; tipo_evento: string; visibilidade: 'publica' | 'interna';
    resumo: string; dados: Record<string, unknown>; ator_id: string | null; criado_em: string;
  };
  registro: { id: number; numero: string; titulo: string; tipo: string; prioridade: string | null; sensivel: boolean; estado: string };
  destinatarios: Array<{ perfil_id: string; nome: string; email: string | null; canais: string[] }>;
  suprimidos: number;
};

/** Uma linha nova de `fila_envios` (o banco agrupa quando couber, RN-599). */
export type LinhaDeDespacho = {
  canal: 'email' | 'slack' | 'teams'; destino: string; destinatario_id: string; assunto: string; corpo: string; imediato: boolean;
};
/** Um aviso em `notificacoes_app`. */
export type AvisoDeApp = { destinatario_id: string; titulo: string; texto: string };
export type ResultadoDeDespacho = { novas: number; agrupadas: number; app: number; ja_despachado: boolean };

/** Linha reservada para envio; `tentativas` já conta esta. */
export type EnvioReservado = {
  id: number; id_evento: string; canal: string; destino: string; destinatario_id: string | null;
  tarefa_id: number | null; assunto: string; corpo: string; tentativas: number;
};
export type ResultadoDeEnvio = 'enviado' | 'falhou' | 'dead_letter' | 'sem_provedor';
export type ResultadoDeExecucao = 'ok' | 'parcial' | 'erro';
export type GatilhoDeExecucao = 'schedule' | 'pos_commit' | 'manual';

/** As operações do despacho que precisam da mesma transação. */
export type TransacaoDeDespacho = {
  reservarEventos(lote: number, tarefaId?: number): Promise<EventoReservado[]>;
  gravarDespacho(eventoId: number, linhas: LinhaDeDespacho[], avisos: AvisoDeApp[]): Promise<ResultadoDeDespacho>;
};

/** A porta que os jobs usam; os testes passam uma implementação em memória. */
export type RepositorioFilas = {
  /** `privado.avaliar_slas`: recálculo, marcos, violações e escalonamento (RF-S01 a RF-S04). */
  avaliarSlas(lote: number): Promise<Record<string, unknown>>;
  despacharEmTransacao<T>(fn: (tx: TransacaoDeDespacho) => Promise<T>): Promise<T>;
  reservarEnvios(lote: number, reservaSeg: number, tarefaId?: number): Promise<EnvioReservado[]>;
  concluirEnvio(id: number, resultado: ResultadoDeEnvio, extra?: { idExterno?: string; erro?: string; proxima?: Date }): Promise<boolean>;
  /** `null` quando a mesma ocorrência (`chave`) já rodou. */
  iniciarExecucao(nome: string, gatilho: GatilhoDeExecucao, chave?: string): Promise<number | null>;
  concluirExecucao(id: number, resultado: ResultadoDeExecucao, itens: number, detalhes: Record<string, unknown>, erro?: string): Promise<void>;
  /** `privado.fechar_execucoes_presas`: fecha como `erro`/`abandonada` as abertas há mais de `idadeSeg` (PEND-029). */
  fecharExecucoesPresas(nome: string, idadeSeg: number): Promise<number>;
  /**
   * `privado.fechar_entregas_presas`: entrega de webhook em `processando` há
   * mais de `idadeSeg` vira `erro` com o motivo; nunca é reprocessada (spec 0006).
   */
  fecharEntregasPresas(idadeSeg: number): Promise<number>;
};

/** O mínimo do driver: a tag parametrizada e `begin`. */
export type ConexaoSql = ExecutorSql & { begin<T>(cb: (tx: ExecutorSql) => Promise<T>): Promise<T> };

type Linha<T> = T[];

function transacao(sql: ExecutorSql): TransacaoDeDespacho {
  return {
    async reservarEventos(lote, tarefaId) {
      const linhas = await sql<Linha<{ r: EventoReservado }>>`
        select r from privado.reservar_eventos(${lote}, ${tarefaId ?? null}) as r`;
      return linhas.map((l) => l.r);
    },
    async gravarDespacho(eventoId, linhas, avisos) {
      const [l] = await sql<Linha<{ r: ResultadoDeDespacho }>>`
        select privado.gravar_despacho(${eventoId}, ${JSON.stringify(linhas)}::text::jsonb, ${JSON.stringify(avisos)}::text::jsonb) as r`;
      return l?.r ?? { novas: 0, agrupadas: 0, app: 0, ja_despachado: true };
    },
  };
}

/**
 * Liga o repositório a uma conexão.
 *
 * @param sql - Conexão postgres.js (ou dublê com a mesma forma).
 */
export function criarRepositorioFilas(sql: ConexaoSql): RepositorioFilas {
  return {
    async avaliarSlas(lote) {
      const [l] = await sql<Linha<{ r: Record<string, unknown> }>>`select privado.avaliar_slas(${lote}) as r`;
      return l?.r ?? {};
    },
    despacharEmTransacao: (fn) => sql.begin((tx) => fn(transacao(tx))),
    async reservarEnvios(lote, reservaSeg, tarefaId) {
      const linhas = await sql<Linha<Record<string, unknown>>>`
        select * from privado.reservar_envios(${lote}, ${reservaSeg}, ${tarefaId ?? null})`;
      return linhas.map((l) => ({
        id: Number(l.id), id_evento: String(l.id_evento), canal: String(l.canal), destino: String(l.destino),
        destinatario_id: l.destinatario_id === null ? null : String(l.destinatario_id),
        tarefa_id: l.tarefa_id === null ? null : Number(l.tarefa_id),
        assunto: String(l.assunto ?? ''), corpo: String(l.corpo ?? ''), tentativas: Number(l.tentativas),
      }));
    },
    async concluirEnvio(id, resultado, extra = {}) {
      const [l] = await sql<Linha<{ r: boolean }>>`
        select privado.concluir_envio(${id}, ${resultado}, ${extra.idExterno ?? null}, ${extra.erro ?? null},
                                      ${extra.proxima?.toISOString() ?? null}::timestamptz) as r`;
      return l?.r === true;
    },
    async iniciarExecucao(nome, gatilho, chave) {
      const [l] = await sql<Linha<{ r: string | null }>>`select privado.iniciar_execucao(${nome}, ${gatilho}, ${chave ?? null}) as r`;
      return l?.r == null ? null : Number(l.r);
    },
    async concluirExecucao(id, resultado, itens, detalhes, erro) {
      await sql`select privado.concluir_execucao(${id}, ${resultado}, ${itens}, ${JSON.stringify(detalhes)}::text::jsonb, ${erro ?? null})`;
    },
    async fecharExecucoesPresas(nome, idadeSeg) {
      const [l] = await sql<Linha<{ r: number }>>`select privado.fechar_execucoes_presas(${nome}, ${idadeSeg}) as r`;
      return Number(l?.r ?? 0);
    },
    async fecharEntregasPresas(idadeSeg) {
      const [l] = await sql<Linha<{ r: number }>>`select privado.fechar_entregas_presas(${idadeSeg}) as r`;
      return Number(l?.r ?? 0);
    },
  };
}

let instancia: RepositorioFilas | undefined;

/**
 * O repositório da aplicação, com uma conexão por instância da função,
 * criada na primeira chamada.
 */
export function repositorioFilas(): RepositorioFilas {
  instancia ??= criarRepositorioFilas(
    postgres(env.POSTGRES_URL, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 5 }) as unknown as ConexaoSql,
  );
  return instancia;
}
