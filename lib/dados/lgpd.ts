/**
 * Acesso a dados dos direitos do titular e da administração da LGPD (spec
 * 0008, RF-L02, RF-L03, RF-L09, RF-L12 a RF-L15). Tudo pelo cliente da
 * pessoa (publishable key e cookies), só por RPC das migrações
 * 20261208100200 e 20261208100300; nenhuma chamada usa a secret key.
 *
 * O SQLSTATE vira código de domínio com a mensagem do domínio; a do banco
 * nunca sai (CTRL-045). O bloqueio da anonimização traz os números em
 * `error.details` (JSON).
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0):
 * `rpc(nome, argumentos)` devolve `{ data, error }` e `PostgrestError` traz
 * `code` e `details: string` (dist/index.d.mts). 2026-12-06. O PostgREST
 * real (o 54000 e o `details` da RPC) fica a verificar no primeiro projeto
 * (CT-L19).
 */
import 'server-only';
import { z } from 'zod';
import { TRADUCOES_DA_REAUTENTICACAO } from './administracao';
import { type CodigoDeErro, ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import {
  ErroDeBloqueio, EsquemaDaExportacao, type EstadoDeAtendimento, type Exportacao, MENSAGENS_DO_TITULAR as M,
  type PedidoValidado, registrosDoBloqueio,
} from '@/lib/dominio/lgpd/titular';
import { ACOES, MENSAGENS_DE_RETENCAO, UNIDADES } from '@/lib/dominio/lgpd/retencao';

type Resposta = { data: unknown; error: unknown };

/** O mínimo do cliente que este módulo usa; o cliente real satisfaz, os testes passam um falso. */
export type ClienteLgpd = {
  rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<Resposta>;
  from(tabela: string): unknown;
};

/** Leitura de uma tabela pela sessão: o cliente tipado não cabe num tipo estrutural (TS2589). */
type Leitura = { select(colunas: string): { order(coluna: string, opcoes: { ascending: boolean }): PromiseLike<Resposta> } };

type Traducao = { codigo: CodigoDeErro; mensagem: string };
type Traducoes = Partial<Record<string, Traducao>>;

const PADRAO: Record<string, Traducao> = {
  '42501': { codigo: 'sem_permissao', mensagem: M.semPermissao },
  P0002: { codigo: 'nao_encontrado', mensagem: M.naoEncontrado },
  '22023': { codigo: 'entrada_invalida', mensagem: M.entradaInvalida },
  '23514': { codigo: 'regra_violada', mensagem: M.entradaInvalida },
  '54000': { codigo: 'limite_de_taxa', mensagem: M.limiteDeExportacoes },
};

function codigoDe(erro: unknown): string | undefined {
  const c = (erro as { code?: unknown }).code;
  return typeof c === 'string' ? c : undefined;
}

async function aguardar(p: () => PromiseLike<Resposta>): Promise<Resposta> {
  try {
    return await p();
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
}

/** Resposta do PostgREST para Resultado: SQLSTATE conhecido vira erro de domínio, o resto lança. */
function responder(r: Resposta, traducoes: Traducoes): Resultado<unknown> {
  if (!r.error) return sucesso(r.data);
  const codigo = codigoDe(r.error);
  const t = codigo === undefined ? undefined : (traducoes[codigo] ?? PADRAO[codigo]);
  if (!t) throw new FalhaDeDependencia('banco', r.error);
  return falha(new ErroDeDominio(t.codigo, t.mensagem));
}

async function chamar(cliente: ClienteLgpd, nome: string, argumentos: Record<string, unknown>, traducoes: Traducoes = {}): Promise<Resultado<unknown>> {
  return responder(await aguardar(() => cliente.rpc(nome, argumentos)), traducoes);
}

function formato<S extends z.ZodType>(esquema: S, valor: unknown): z.infer<S> {
  const v = esquema.safeParse(valor);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

/**
 * Exporta os dados da pessoa da sessão (`public.exportar_meus_dados`).
 *
 * @returns O JSON conferido pelo esquema estrito, ou `limite_de_taxa` acima de 3 em 24 horas.
 * @throws FalhaDeDependencia quando o banco falha ou o JSON traz chave fora do esquema.
 */
export async function exportarMeusDados(cliente: ClienteLgpd, idCorrelacao: string): Promise<Resultado<Exportacao>> {
  const r = await chamar(cliente, 'exportar_meus_dados', { p_id_correlacao: idCorrelacao });
  return r.ok ? sucesso(formato(EsquemaDaExportacao, r.valor)) : r;
}

const PedidoGravado = z.object({ id: z.number().int(), prazo_em: z.string(), ja_existia: z.boolean() });
export type PedidoGravado = { id: number; prazoEm: Date; jaExistia: boolean };

/** Grava o pedido do titular (`public.pedir_direito_titular`); titular e prazo vêm do banco. */
export async function pedirDireito(cliente: ClienteLgpd, pedido: PedidoValidado, idCorrelacao: string): Promise<Resultado<PedidoGravado>> {
  const r = await chamar(cliente, 'pedir_direito_titular', {
    p_tipo: pedido.tipo, p_campos: pedido.campos, p_justificativa: pedido.justificativa, p_id_correlacao: idCorrelacao,
  });
  if (!r.ok) return r;
  const p = formato(PedidoGravado, r.valor);
  return sucesso({ id: p.id, prazoEm: new Date(p.prazo_em), jaExistia: p.ja_existia });
}

const PedidoNaFila = z.object({
  id: z.number().int(), titular_id: z.string().nullable(), titular: z.string().nullable(), tipo: z.string(), estado: z.string(),
  campos: z.record(z.string(), z.string()).nullable(), justificativa: z.string().nullable(), prazo_em: z.string(), criado_em: z.string(),
  atrasado: z.boolean(),
});
export type PedidoNaFila = {
  id: number; titularId: string | null; titular: string | null; tipo: string; estado: string;
  campos: Record<string, string> | null; justificativa: string | null; prazoEm: Date; criadoEm: Date; atrasado: boolean;
};

/** A fila aberta (`public.fila_pedidos_titular`), para administrador e auditor. */
export async function filaDePedidos(cliente: ClienteLgpd): Promise<Resultado<PedidoNaFila[]>> {
  const r = await chamar(cliente, 'fila_pedidos_titular', {});
  if (!r.ok) return r;
  return sucesso(formato(z.array(PedidoNaFila), r.valor).map((p) => ({
    id: p.id, titularId: p.titular_id, titular: p.titular, tipo: p.tipo, estado: p.estado, campos: p.campos,
    justificativa: p.justificativa, prazoEm: new Date(p.prazo_em), criadoEm: new Date(p.criado_em), atrasado: p.atrasado,
  })));
}

/** Responde o pedido (`public.atender_pedido_titular`). */
export async function atenderPedido(
  cliente: ClienteLgpd, id: number, estado: EstadoDeAtendimento, resposta: string | null, idCorrelacao: string,
): Promise<Resultado<{ id: number; estado: EstadoDeAtendimento }>> {
  const r = await chamar(cliente, 'atender_pedido_titular', { p_id: id, p_estado: estado, p_resposta: resposta, p_id_correlacao: idCorrelacao }, {
    '22023': { codigo: 'entrada_invalida', mensagem: M.respostaObrigatoria },
    '23514': { codigo: 'regra_violada', mensagem: M.pedidoFechado },
  });
  return r.ok ? sucesso({ id, estado }) : r;
}

export type Anonimizacao = { titularId: string; confirmacao: string; pedidoId: number | null; motivo: string };

/**
 * Anonimiza o titular (`public.anonimizar_titular`). Irreversível.
 *
 * @returns O pseudônimo; `ErroDeBloqueio` com os números quando há registro aberto.
 */
export async function anonimizarTitular(cliente: ClienteLgpd, a: Anonimizacao, idCorrelacao: string): Promise<Resultado<{ pseudonimo: string }>> {
  const r = await aguardar(() => cliente.rpc('anonimizar_titular', {
    p_titular: a.titularId, p_confirmacao: a.confirmacao, p_pedido_id: a.pedidoId, p_motivo: a.motivo, p_id_correlacao: idCorrelacao,
  }));
  // 23514: bloqueio (com os números no detalhe) ou pessoa já anonimizada.
  const registros = codigoDe(r.error ?? {}) === '23514' ? registrosDoBloqueio((r.error as { details?: unknown }).details) : [];
  if (registros.length) return falha(new ErroDeBloqueio(registros));
  const t = responder(r, {
    '22023': { codigo: 'entrada_invalida', mensagem: M.confirmacaoNaoConfere },
    '23514': { codigo: 'regra_violada', mensagem: M.jaAnonimizado },
    // Spec 0021 (RF-D20, RF-D23): titular com papel privilegiado pede a reautenticação no banco.
    ...TRADUCOES_DA_REAUTENTICACAO,
  });
  if (!t.ok) return t;
  return sucesso({ pseudonimo: formato(z.object({ pseudonimo: z.string() }), t.valor).pseudonimo });
}

/** Muda o prazo da categoria (`public.alterar_politica_retencao`). */
export async function alterarPolitica(
  cliente: ClienteLgpd, categoria: string, prazo: number, motivo: string, idCorrelacao: string,
): Promise<Resultado<{ categoria: string; prazo: number }>> {
  const r = await chamar(cliente, 'alterar_politica_retencao', { p_categoria: categoria, p_prazo: prazo, p_motivo: motivo, p_id_correlacao: idCorrelacao }, {
    '22023': { codigo: 'entrada_invalida', mensagem: MENSAGENS_DE_RETENCAO.prazoForaDosLimites },
  });
  return r.ok ? sucesso({ categoria, prazo }) : r;
}

/** Registra a base legal escolhida pelo controlador (`public.registrar_base_legal`). */
export async function registrarBaseLegal(
  cliente: ClienteLgpd, codigo: string, baseLegal: string, motivo: string, idCorrelacao: string,
): Promise<Resultado<{ codigo: string }>> {
  const r = await chamar(cliente, 'registrar_base_legal', { p_codigo: codigo, p_base_legal: baseLegal, p_motivo: motivo, p_id_correlacao: idCorrelacao });
  return r.ok ? sucesso({ codigo }) : r;
}

const Politica = z.strictObject({
  categoria: z.string(), descricao: z.string(), acao: z.enum(ACOES), unidade: z.enum(UNIDADES),
  prazo: z.number().int(), minimo: z.number().int(), maximo: z.number().int(), ativo: z.boolean(),
});
export type PoliticaLida = z.infer<typeof Politica>;

/** As categorias de retenção com prazo e faixa (RLS: administrador e auditor). */
export async function lerPoliticas(cliente: ClienteLgpd): Promise<Resultado<PoliticaLida[]>> {
  const r = await chamarTabela(cliente, 'politicas_retencao', 'categoria, descricao, acao, unidade, prazo, minimo, maximo, ativo', 'categoria');
  return r.ok ? sucesso(formato(z.array(Politica), r.valor)) : r;
}

const Finalidade = z.strictObject({
  codigo: z.string(), finalidade: z.string(), base_legal_proposta: z.string(), base_legal: z.string().nullable(),
  confirmada_em: z.string().nullable(),
});
export type FinalidadeLida = z.infer<typeof Finalidade>;

/** As finalidades com a base proposta e a confirmada; quem confirmou não é lido (condição C3). */
export async function lerFinalidades(cliente: ClienteLgpd): Promise<Resultado<FinalidadeLida[]>> {
  const r = await chamarTabela(cliente, 'finalidades_tratamento', 'codigo, finalidade, base_legal_proposta, base_legal, confirmada_em', 'codigo');
  return r.ok ? sucesso(formato(z.array(Finalidade), r.valor)) : r;
}

async function chamarTabela(cliente: ClienteLgpd, tabela: string, colunas: string, ordem: string): Promise<Resultado<unknown>> {
  return responder(await aguardar(() => (cliente.from(tabela) as Leitura).select(colunas).order(ordem, { ascending: true })), {});
}
