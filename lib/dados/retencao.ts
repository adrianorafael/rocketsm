/**
 * Retenção e pendências externas da LGPD no banco (spec 0008, RF-L05 a
 * RF-L07). Só chama as funções de `privado` da migração 20261208100200;
 * nenhuma regra de negócio aqui.
 *
 * Mesma conexão de servidor dos jobs (`POSTGRES_URL`, pooler em modo
 * transação, sem prepared statements): as funções de `privado` têm execute
 * revogado de anon e authenticated e só são alcançadas a partir de
 * lib/casos-de-uso/jobs. Cada chamada de `executar_retencao` é uma
 * transação só (o lote limita o tamanho dela).
 *
 * Conferido em postgres@3.4.10 (node_modules/postgres/src/types.js, linhas 29 a 31 e 223): a
 * tag parametrizada aceita `Date` (vai como timestamptz) e devolve `jsonb`
 * já como objeto; `bigint` volta como texto, por isso os ids passam por `Number`.
 */
import 'server-only';
import postgres from 'postgres';
import { env } from '@/lib/env';
import type { ExecutorSql } from './limite';

/** Pendência reservada para o adaptador externo (Auth Admin ou Storage). */
export type PendenciaExterna = {
  id: number;
  tipo: 'auth_anonimizar' | 'storage_remover';
  /** Bucket do objeto; nulo quando o bucket ainda não existe (foto do perfil). */
  bucket: string | null;
  /** Id do usuário no Auth, ou caminho do objeto. */
  alvo: string;
  tentativas: number;
};

export type ResultadoDePendencia = 'ok' | 'falha' | 'sem_adaptador';

export type RepositorioRetencao = {
  /** Fuso da instalação (`instalacao.fuso`), para a janela das 03:15. */
  fusoDaInstalacao(): Promise<string>;
  /** Uma chamada de `privado.executar_retencao`: as contagens e `restantes`. */
  executar(agora: Date, lote: number, limiteRegistros: number, limiteTitulares: number): Promise<Record<string, unknown>>;
  /** Reserva por tempo, sem gastar tentativa (`privado.reservar_pendencias_lgpd`). */
  reservarPendencias(lote: number, reservaSeg: number): Promise<PendenciaExterna[]>;
  /** Conclui, conta falha ou devolve a reserva; falso quando a linha já estava concluída. */
  concluirPendencia(id: number, resultado: ResultadoDePendencia, erro?: string): Promise<boolean>;
  /** Apaga até 10.000 acessos com mais de 30 dias (spec 0030, E7) e devolve quantos. */
  limparAcessosVencidos(): Promise<number>;
};

type Linha<T> = T[];

/**
 * Monta o repositório sobre uma conexão.
 *
 * @param sql - Conexão postgres.js (ou dublê com a mesma forma).
 */
export function criarRepositorioRetencao(sql: ExecutorSql): RepositorioRetencao {
  return {
    async fusoDaInstalacao() {
      const [l] = await sql<Linha<{ r: string }>>`select privado.fuso_da_instalacao() as r`;
      return l?.r ?? 'America/Sao_Paulo';
    },
    async executar(agora, lote, limiteRegistros, limiteTitulares) {
      const [l] = await sql<Linha<{ r: Record<string, unknown> }>>`
        select privado.executar_retencao(${agora}, ${lote}, ${limiteRegistros}, ${limiteTitulares}) as r`;
      return l?.r ?? {};
    },
    async reservarPendencias(lote, reservaSeg) {
      const linhas = await sql<Linha<{ id: string | number; tipo: PendenciaExterna['tipo']; bucket: string | null; alvo: string; tentativas: number }>>`
        select id, tipo, bucket, alvo, tentativas from privado.reservar_pendencias_lgpd(${lote}, ${reservaSeg})`;
      return linhas.map((p) => ({ id: Number(p.id), tipo: p.tipo, bucket: p.bucket, alvo: p.alvo, tentativas: Number(p.tentativas) }));
    },
    async concluirPendencia(id, resultado, erro) {
      const [l] = await sql<Linha<{ r: boolean }>>`select privado.concluir_pendencia_lgpd(${id}, ${resultado}, ${erro ?? null}) as r`;
      return l?.r === true;
    },
    async limparAcessosVencidos() {
      const [l] = await sql<Linha<{ r: number }>>`select privado.limpar_acessos_vencidos() as r`;
      return Number(l?.r ?? 0);
    },
  };
}

let instancia: RepositorioRetencao | undefined;

/** O repositório da aplicação, com a conexão criada na primeira chamada. */
export function repositorioRetencao(): RepositorioRetencao {
  instancia ??= criarRepositorioRetencao(
    postgres(env.POSTGRES_URL, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 5 }) as unknown as ExecutorSql,
  );
  return instancia;
}
