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
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import type { ModeloAtivo } from '@/lib/dominio/notificacoes/modelos';
import type { DestinoDeCanal } from '@/lib/dominio/notificacoes/canal-teams';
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
  canal: 'email' | 'slack' | 'teams'; destino: string;
  /** `null` na linha do canal de grupo (spec 0016, destino `grupo:<id>`). */
  destinatario_id: string | null;
  assunto: string; corpo: string; imediato: boolean;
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
  /** Spec 0014: `privado.modelos_ativos`, os modelos de evento ativos (sem os de conta). */
  modelosAtivos(): Promise<ModeloAtivo[]>;
  /** Spec 0014: `privado.enfileirar_webhooks`, uma entrega por assinatura que assina o evento (RF-X06). */
  enfileirarWebhooks(eventoId: number): Promise<number>;
  /** Spec 0016 (RF-Y06): `privado.destinos_de_canal`, os grupos cujo canal do Teams recebe o evento. */
  destinosDeCanal(eventoId: number): Promise<DestinoDeCanal[]>;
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
    async modelosAtivos() {
      const [l] = await sql<Linha<{ r: ModeloAtivo[] }>>`select privado.modelos_ativos() as r`;
      return l?.r ?? [];
    },
    async enfileirarWebhooks(eventoId) {
      const [l] = await sql<Linha<{ r: number }>>`select privado.enfileirar_webhooks(${eventoId}) as r`;
      return Number(l?.r ?? 0);
    },
    async destinosDeCanal(eventoId) {
      const [l] = await sql<Linha<{ r: Array<{ grupo_id: unknown; eventos: unknown }> }>>`
        select privado.destinos_de_canal(${eventoId}) as r`;
      // `bigint` dentro do jsonb volta como número; `Number` por garantia.
      return (l?.r ?? []).map((d) => ({ grupo_id: Number(d.grupo_id), eventos: Array.isArray(d.eventos) ? d.eventos.map(String) : [] }));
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

// ---------------------------------------------------------------------
// Spec 0014: webhooks de saída, recifragem e modelo de conta. Repositório
// à parte do de filas, sobre a mesma conexão, para os testes antigos dos
// jobs continuarem valendo sem conhecer as etapas novas.
// ---------------------------------------------------------------------

/** Texto cifrado e nonce como o banco guarda (`bytea`). */
export type BytesCifrados = { cifrado: Buffer; nonce: Buffer };

/** Entrega reservada (`privado.reservar_entregas_webhook`); `tentativas` já conta esta. */
export type EntregaWebhookReservada = {
  id: number; idEvento: string; evento: string; carga: Record<string, unknown>; tentativas: number; ocorridoEm: string;
  webhookId: number; url: string; identificador: string; segredo: BytesCifrados;
  /** O segredo anterior, só enquanto vale (24 h depois da troca, CTRL-019). */
  anterior: BytesCifrados | null;
};

export type ResultadoDeEntregaWebhook = 'entregue' | 'falhou' | 'dead_letter' | 'devolvida';

/** Um segredo com número de chave abaixo do atual (`privado.segredos_a_recifrar`). */
export type SegredoARecifrar = {
  tabela: string; coluna: string; chave: string; cifrado: Buffer; nonce: Buffer; versao: number;
};

/** As operações das etapas `webhooks_saida` e `segredos`, do e-mail de conta e do canal do Teams no envio (spec 0016). */
export type RepositorioSaida = {
  reservarEntregasWebhook(lote: number, reservaSeg: number): Promise<EntregaWebhookReservada[]>;
  concluirEntregaWebhook(
    id: number, resultado: ResultadoDeEntregaWebhook, extra?: { statusHttp?: number; erro?: string; proxima?: Date },
  ): Promise<{ concluiu: boolean; desativou: boolean }>;
  segredosARecifrar(versao: number, lote: number): Promise<SegredoARecifrar[]>;
  /** Grava só se o nonce antigo ainda é o da linha (troca sem corrida). */
  regravarSegredo(s: SegredoARecifrar, novo: BytesCifrados & { versao: number }): Promise<boolean>;
  /** `privado.modelo_de_conta`: o modelo ativo de e-mail de conta, se houver (PEND-073). */
  modeloDeConta(codigo: string): Promise<ModeloAtivo | undefined>;
  /** Spec 0016 (RF-Y03): `privado.dados_a_recifrar`, o que foi cifrado com a chave de dados antiga. */
  dadosARecifrar(versao: number, lote: number): Promise<SegredoARecifrar[]>;
  /** Spec 0016 (RF-Y03): `privado.regravar_dado_cifrado`, só se o nonce antigo ainda é o da linha. */
  regravarDadoCifrado(s: SegredoARecifrar, novo: BytesCifrados & { versao: number }): Promise<boolean>;
  /** Spec 0016 (RF-Y07): `privado.canal_teams_para_envio`, a URL cifrada do grupo que ainda tem o canal ligado. */
  canalTeamsParaEnvio(grupoId: number): Promise<BytesCifrados | null>;
};

/** `bytea` vai como texto `\x<hex>`, como o canal do Teams (spec 0013). */
function emBytea(b: Buffer): string {
  return '\\x' + b.toString('hex');
}

/** `bytea` volta como `Buffer` no postgres.js; texto `\x<hex>` também é aceito. */
function deBytea(v: unknown): Buffer {
  return Buffer.isBuffer(v) ? v : Buffer.from(String(v).replace(/^\\x/, ''), 'hex');
}

/** Uma linha de `segredos_a_recifrar` ou `dados_a_recifrar` (bytes em hex). */
function aRecifrar(s: Record<string, unknown>): SegredoARecifrar {
  return {
    tabela: String(s.tabela), coluna: String(s.coluna), chave: String(s.chave),
    cifrado: Buffer.from(String(s.cifrado), 'hex'), nonce: Buffer.from(String(s.nonce), 'hex'), versao: Number(s.versao),
  };
}

/** Liga o repositório da spec 0014 a uma conexão. */
export function criarRepositorioSaida(sql: ExecutorSql): RepositorioSaida {
  return {
    async reservarEntregasWebhook(lote, reservaSeg) {
      const linhas = await sql<Linha<Record<string, unknown>>>`
        select * from privado.reservar_entregas_webhook(${lote}, ${reservaSeg})`;
      return linhas.map((l) => ({
        id: Number(l.id), idEvento: String(l.id_evento), evento: String(l.evento), carga: (l.carga ?? {}) as Record<string, unknown>,
        tentativas: Number(l.tentativas), ocorridoEm: new Date(l.ocorrido_em as string | Date).toISOString(),
        webhookId: Number(l.webhook_id), url: String(l.url), identificador: String(l.identificador),
        segredo: { cifrado: deBytea(l.segredo_cifrado), nonce: deBytea(l.segredo_nonce) },
        anterior: l.anterior_cifrado == null || l.anterior_nonce == null
          ? null : { cifrado: deBytea(l.anterior_cifrado), nonce: deBytea(l.anterior_nonce) },
      }));
    },
    async concluirEntregaWebhook(id, resultado, extra = {}) {
      const [l] = await sql<Linha<{ r: { concluiu: boolean; desativou: boolean } }>>`
        select privado.concluir_entrega_webhook(${id}, ${resultado}, ${extra.statusHttp ?? null}, ${extra.erro ?? null},
                                                ${extra.proxima?.toISOString() ?? null}::timestamptz) as r`;
      return { concluiu: l?.r.concluiu === true, desativou: l?.r.desativou === true };
    },
    async segredosARecifrar(versao, lote) {
      const linhas = await sql<Linha<{ s: Record<string, unknown> }>>`select s from privado.segredos_a_recifrar(${versao}, ${lote}) as s`;
      return linhas.map(({ s }) => aRecifrar(s));
    },
    async dadosARecifrar(versao, lote) {
      const linhas = await sql<Linha<{ s: Record<string, unknown> }>>`select s from privado.dados_a_recifrar(${versao}, ${lote}) as s`;
      return linhas.map(({ s }) => aRecifrar(s));
    },
    async regravarDadoCifrado(s, novo) {
      const [l] = await sql<Linha<{ r: boolean }>>`
        select privado.regravar_dado_cifrado(${s.tabela}, ${s.coluna}, ${s.chave}, ${emBytea(s.nonce)}::bytea,
                                             ${emBytea(novo.cifrado)}::bytea, ${emBytea(novo.nonce)}::bytea, ${novo.versao}) as r`;
      return l?.r === true;
    },
    async regravarSegredo(s, novo) {
      const [l] = await sql<Linha<{ r: boolean }>>`
        select privado.regravar_segredo(${s.tabela}, ${s.coluna}, ${s.chave}, ${emBytea(s.nonce)}::bytea,
                                        ${emBytea(novo.cifrado)}::bytea, ${emBytea(novo.nonce)}::bytea, ${novo.versao}) as r`;
      return l?.r === true;
    },
    async canalTeamsParaEnvio(grupoId) {
      const [l] = await sql<Linha<{ r: { cifrado: string; nonce: string } | null }>>`
        select privado.canal_teams_para_envio(${grupoId}) as r`;
      return l?.r ? { cifrado: Buffer.from(l.r.cifrado, 'hex'), nonce: Buffer.from(l.r.nonce, 'hex') } : null;
    },
    async modeloDeConta(codigo) {
      const [l] = await sql<Linha<{ r: ModeloAtivo | null }>>`select privado.modelo_de_conta(${codigo}) as r`;
      return l?.r ?? undefined;
    },
  };
}

/** O que a etapa `resumos_email` fez (`privado.gerar_resumos_email`, spec 0017). */
export type ContagemDeResumos = { resumos: number; resumidas: number; suprimidas: number };

/** As operações da spec 0017 no tique: o resumo por hora e o canal com problema. */
export type RepositorioResumos = {
  /** RF-Z03: junta as linhas `retida` das horas já fechadas num resumo por endereço e hora. */
  gerarResumosEmail(agora: Date): Promise<ContagemDeResumos>;
  /** RF-Z12: marca o e-mail do destinatário da linha em `dead_letter`; `false` se a linha não cabe. */
  marcarCanalComProblema(envioId: number, codigo: string): Promise<boolean>;
};

/** Liga o repositório da spec 0017 a uma conexão. */
export function criarRepositorioResumos(sql: ExecutorSql): RepositorioResumos {
  return {
    async gerarResumosEmail(agora) {
      const [l] = await sql<Linha<{ r: Record<string, unknown> | null }>>`
        select privado.gerar_resumos_email(${agora.toISOString()}::timestamptz) as r`;
      const n = (k: string) => Number(l?.r?.[k] ?? 0);
      return { resumos: n('resumos'), resumidas: n('resumidas'), suprimidas: n('suprimidas') };
    },
    async marcarCanalComProblema(envioId, codigo) {
      const [l] = await sql<Linha<{ r: boolean }>>`select privado.marcar_canal_com_problema(${envioId}, ${codigo.slice(0, 60)}) as r`;
      return l?.r === true;
    },
  };
}

/** Spec 0024, leva A1: o fechamento automático dos incidentes. */
export type RepositorioIncidentes = {
  /** `privado.fechar_incidentes_confirmados`: resposta lida por esquema estrito. */
  fecharConfirmados(lote: number): Promise<{ fechados: number; falhas: number }>;
};

const Fechamento = z.strictObject({ fechados: z.number().int().nonnegative(), falhas: z.number().int().nonnegative() });

/**
 * Repositório dos incidentes para o tique (etapa `fechamento`), pela conexão
 * direta dos jobs: chama `privado.fechar_incidentes_confirmados` e lê a
 * resposta por esquema Zod estrito.
 * @param sql executor da conexão dos jobs (`conexaoDosJobs()`).
 * @returns o repositório com a operação de fechamento.
 */
export function criarRepositorioIncidentes(sql: ExecutorSql): RepositorioIncidentes {
  return {
    async fecharConfirmados(lote) {
      const [l] = await sql<Linha<{ r: unknown }>>`select privado.fechar_incidentes_confirmados(${lote}) as r`;
      const r = Fechamento.safeParse(l?.r);
      if (!r.success) throw new FalhaDeDependencia('banco', r.error);
      return r.data;
    },
  };
}

let conexao: ConexaoSql | undefined;
function conexaoDosJobs(): ConexaoSql {
  conexao ??= postgres(env.POSTGRES_URL, { prepare: false, max: 1, idle_timeout: 20, connect_timeout: 5 }) as unknown as ConexaoSql;
  return conexao;
}

let instancia: RepositorioFilas | undefined;

/**
 * O repositório da aplicação, com uma conexão por instância da função,
 * criada na primeira chamada.
 */
export function repositorioFilas(): RepositorioFilas {
  instancia ??= criarRepositorioFilas(conexaoDosJobs());
  return instancia;
}

let saida: RepositorioSaida | undefined;

/** O repositório da spec 0014, sobre a mesma conexão dos jobs. */
export function repositorioSaida(): RepositorioSaida {
  saida ??= criarRepositorioSaida(conexaoDosJobs());
  return saida;
}

let incidentes: RepositorioIncidentes | undefined;

/** O repositório da spec 0024, sobre a mesma conexão dos jobs. */
export function repositorioIncidentes(): RepositorioIncidentes {
  incidentes ??= criarRepositorioIncidentes(conexaoDosJobs());
  return incidentes;
}

let resumos: RepositorioResumos | undefined;

/** O repositório da spec 0017, sobre a mesma conexão dos jobs. */
export function repositorioResumos(): RepositorioResumos {
  resumos ??= criarRepositorioResumos(conexaoDosJobs());
  return resumos;
}
