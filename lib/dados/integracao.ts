/**
 * Acesso a dados da API pública e dos webhooks de entrada (spec 0006, ADR
 * 0008, ADR 0025). Conexão própria sobre `FEEDSM_INTEGRACAO_POSTGRES_URL`,
 * o papel `feedsm_integracao` sem BYPASSRLS: nunca a chave secreta do
 * Supabase, nunca `POSTGRES_URL`.
 *
 * Cada operação roda numa transação que começa autenticando a credencial
 * no banco (`integracao_autenticar_api` ou `integracao_autenticar_webhook`),
 * que grava `feedsm.origem_id` e `feedsm.origem_prova` com
 * `set_config(..., true)`: a origem vale só até o commit (REV-008). Sem
 * credencial válida, a transação termina sem fazer nada.
 *
 * Só chama as funções da migração 20261206140000; nenhuma regra aqui.
 * Conferido em postgres@3.4.10 (node_modules/postgres/types/index.d.ts):
 * `sql.begin(cb)` faz rollback se o callback lançar; `bigint` volta como
 * texto. JSON vai como texto com `::text::jsonb` (AGENTS.md, armadilhas).
 * O comportamento de `set_config(..., true)` com o pooler em modo transação
 * fica a verificar no primeiro projeto Supabase (07, seção 8).
 */
import 'server-only';
import postgres from 'postgres';
import { env } from '@/lib/env';
import type { ConexaoSql } from './filas';
import type { ExecutorSql } from './limite';

/** O que `public.integracao_configuracao()` devolve. */
export type ConfiguracaoDaOrigem = {
  origem_id: number;
  tipo: string;
  escopos: string[];
  auto_resolver: boolean;
  exige_idempotencia: boolean;
  mapeamento: { predefinicao: string | null; regras: unknown } | null;
};

export type IncidenteDaApi = Record<string, unknown> & { numero: string };
export type NotaDaApi = { id: string; visibilidade: 'publica' | 'privada'; texto: string; criado_em: string };
export type StatusDaApi = {
  numero: string; tipo: string; estado: string; prioridade: string | null; atualizado_em: string;
};
export type EstadoDeIdempotencia =
  | { estado: 'nova' } | { estado: 'em_andamento' } | { estado: 'conflito' }
  | { estado: 'concluida'; status: number; corpo: unknown };
export type ResultadoDoAlerta = { acao: string; numero?: string | null };

/** As operações dentro da transação já autenticada. */
export type TransacaoIntegracao = {
  configuracao(): Promise<ConfiguracaoDaOrigem | null>;
  criarIncidente(dados: Record<string, unknown>): Promise<IncidenteDaApi | { erro: 'solicitante_desconhecido' }>;
  lerIncidente(numero: string): Promise<IncidenteDaApi | null>;
  listarNotas(numero: string, limite: number): Promise<NotaDaApi[] | null>;
  adicionarNota(numero: string, texto: string, privada: boolean): Promise<NotaDaApi | null>;
  statusRegistro(numero: string): Promise<StatusDaApi | null>;
  iniciarIdempotencia(chave: string, hashCorpo: Buffer): Promise<EstadoDeIdempotencia>;
  concluirIdempotencia(chave: string, status: number, corpo: unknown): Promise<void>;
  registrarEntrega(corpo: unknown, tamanho: number, ip: string | null): Promise<{ id: number; id_entrega: string }>;
  concluirEntrega(id: number, estado: 'processada' | 'erro', erro?: string): Promise<void>;
  processarAlerta(alerta: Record<string, unknown>, entregaId: number | null): Promise<ResultadoDoAlerta>;
};

export type Autenticado<T> = { autenticado: false } | { autenticado: true; valor: T };

/** A porta que os casos de uso usam; os testes passam uma implementação em memória. */
export type RepositorioIntegracao = {
  comChaveApi<T>(prefixo: string, chave: string, ip: string | null, fn: (tx: TransacaoIntegracao) => Promise<T>): Promise<Autenticado<T>>;
  comTokenWebhook<T>(identificador: string, token: string, ip: string | null, fn: (tx: TransacaoIntegracao) => Promise<T>): Promise<Autenticado<T>>;
};

type Linha<T> = T[];
const SEM_CREDENCIAL = Symbol('sem_credencial');

function operacoes(sql: ExecutorSql): TransacaoIntegracao {
  const json = (v: unknown) => JSON.stringify(v);
  return {
    async configuracao() {
      const [l] = await sql<Linha<{ r: ConfiguracaoDaOrigem | null }>>`select public.integracao_configuracao() as r`;
      return l?.r ? { ...l.r, origem_id: Number(l.r.origem_id) } : null;
    },
    async criarIncidente(dados) {
      const [l] = await sql<Linha<{ r: IncidenteDaApi | { erro: 'solicitante_desconhecido' } }>>`
        select public.integracao_criar_incidente(${json(dados)}::text::jsonb) as r`;
      return l!.r;
    },
    async lerIncidente(numero) {
      const [l] = await sql<Linha<{ r: IncidenteDaApi | null }>>`select public.integracao_ler_incidente(${numero}) as r`;
      return l?.r ?? null;
    },
    async listarNotas(numero, limite) {
      const [l] = await sql<Linha<{ r: NotaDaApi[] | null }>>`select public.integracao_listar_notas(${numero}, ${limite}) as r`;
      return l?.r ?? null;
    },
    async adicionarNota(numero, texto, privada) {
      const [l] = await sql<Linha<{ r: NotaDaApi | null }>>`select public.integracao_adicionar_nota(${numero}, ${texto}, ${privada}) as r`;
      return l?.r ?? null;
    },
    async statusRegistro(numero) {
      const [l] = await sql<Linha<Record<string, unknown>>>`
        select numero, tipo, estado, prioridade,
               to_char(atualizado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as atualizado_em
          from public.integracao_status_registro(${numero})`;
      return l ? {
        numero: String(l.numero), tipo: String(l.tipo), estado: String(l.estado),
        prioridade: l.prioridade == null ? null : String(l.prioridade), atualizado_em: String(l.atualizado_em),
      } : null;
    },
    async iniciarIdempotencia(chave, hashCorpo) {
      const [l] = await sql<Linha<{ r: EstadoDeIdempotencia }>>`select public.integracao_idempotencia_iniciar(${chave}, ${hashCorpo}) as r`;
      return l!.r;
    },
    async concluirIdempotencia(chave, status, corpo) {
      await sql`select public.integracao_idempotencia_concluir(${chave}, ${status}, ${json(corpo)}::text::jsonb)`;
    },
    async registrarEntrega(corpo, tamanho, ip) {
      const [l] = await sql<Linha<{ r: { id: number | string; id_entrega: string } }>>`
        select public.integracao_registrar_entrega(${json(corpo)}::text::jsonb, ${tamanho}, ${ip}::inet) as r`;
      return { id: Number(l!.r.id), id_entrega: String(l!.r.id_entrega) };
    },
    async concluirEntrega(id, estado, erro) {
      await sql`select public.integracao_concluir_entrega(${id}, ${estado}, ${erro ?? null})`;
    },
    async processarAlerta(alerta, entregaId) {
      const [l] = await sql<Linha<{ r: ResultadoDoAlerta }>>`
        select public.integracao_processar_alerta(${json(alerta)}::text::jsonb, ${entregaId}) as r`;
      return l!.r;
    },
  };
}

/**
 * Liga o repositório a uma conexão.
 *
 * @param sql - Conexão postgres.js do papel de integração (ou dublê).
 */
export function criarRepositorioIntegracao(sql: ConexaoSql): RepositorioIntegracao {
  async function emTransacao<T>(autenticar: (tx: ExecutorSql) => PromiseLike<Linha<{ id: string | null }>>,
    fn: (tx: TransacaoIntegracao) => Promise<T>): Promise<Autenticado<T>> {
    try {
      const valor = await sql.begin(async (tx) => {
        const [l] = await autenticar(tx);
        if (l?.id == null) throw SEM_CREDENCIAL;
        return fn(operacoes(tx));
      });
      return { autenticado: true, valor };
    } catch (erro) {
      if (erro === SEM_CREDENCIAL) return { autenticado: false };
      throw erro;
    }
  }
  return {
    comChaveApi: (prefixo, chave, ip, fn) => emTransacao(
      (tx) => tx<Linha<{ id: string | null }>>`select public.integracao_autenticar_api(${prefixo}, ${chave}, ${ip}::inet) as id`, fn),
    comTokenWebhook: (identificador, token, ip, fn) => emTransacao(
      (tx) => tx<Linha<{ id: string | null }>>`select public.integracao_autenticar_webhook(${identificador}, ${token}, ${ip}::inet) as id`, fn),
  };
}

let instancia: RepositorioIntegracao | undefined;

/** O repositório da aplicação, com uma conexão por instância da função. */
export function repositorioIntegracao(): RepositorioIntegracao {
  instancia ??= criarRepositorioIntegracao(
    postgres(env.FEEDSM_INTEGRACAO_POSTGRES_URL, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 5 }) as unknown as ConexaoSql,
  );
  return instancia;
}
