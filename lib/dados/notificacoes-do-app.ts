/**
 * Os avisos do app pelas RPCs de 20270105300000 (spec 0030, fase C) com o
 * cliente da pessoa: a sessão não lê `notificacoes_app` direto. Esquemas
 * estritos: chave nova ou faltando é falha de dependência.
 */
import 'server-only';
import { z } from 'zod';
import type { Contagem, Destino, ListaDeNotificacoes, MotivoSemLink } from '@/lib/dominio/conta/notificacoes';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

export type ClienteNotificacoesDoApp = { rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> };

const Inteiro = z.number().int().nonnegative();
const EsquemaContagem = z.strictObject({ nao_lidas: Inteiro });
const EsquemaLista = z.strictObject({
  nao_lidas: Inteiro,
  ate: z.number().int().nullable(),
  itens: z.array(z.strictObject({ id: z.number().int(), titulo: z.string(), texto: z.string(), criado_em: z.string(), lida: z.boolean() })),
});
const EsquemaDestino = z.strictObject({
  destino: z.strictObject({
    tela: z.enum(['registro', 'aprovacoes', 'solicitacao']), numero: z.string().nullable(), portal: z.string().nullable(),
  }).nullable(),
  motivo: z.enum(['sem_tela', 'portal_inalcancavel']).nullable(),
});

export type AberturaLida =
  | { tipo: 'destino'; destino: Destino }
  | { tipo: 'sem_link'; motivo: MotivoSemLink }
  | { tipo: 'inexistente' }
  | { tipo: 'limitado' };

async function chamar<S extends z.ZodType>(cliente: ClienteNotificacoesDoApp, nome: string, esquema: S, argumentos?: Record<string, unknown>): Promise<z.infer<S>> {
  let r: { data: unknown; error: unknown };
  try {
    r = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (r.error) throw new FalhaDeDependencia('banco', r.error);
  const v = esquema.safeParse(r.data);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

/** SQLSTATE da falha, quando veio do banco. */
export function codigoDaFalha(erro: unknown): unknown {
  return erro instanceof FalhaDeDependencia ? (erro.cause as { code?: unknown } | undefined)?.code : undefined;
}

export async function contarNotificacoes(cliente: ClienteNotificacoesDoApp): Promise<Contagem> {
  return { naoLidas: (await chamar(cliente, 'contar_minhas_notificacoes', EsquemaContagem)).nao_lidas };
}

export async function listarNotificacoes(cliente: ClienteNotificacoesDoApp): Promise<ListaDeNotificacoes> {
  const l = await chamar(cliente, 'listar_minhas_notificacoes', EsquemaLista);
  return {
    naoLidas: l.nao_lidas, ate: l.ate,
    itens: l.itens.map((i) => ({ id: i.id, titulo: i.titulo, texto: i.texto, criadoEm: i.criado_em, lida: i.lida })),
  };
}

/** `public.abrir_notificacao`: marca como lida e diz o destino (E5). */
export async function abrirNotificacao(cliente: ClienteNotificacoesDoApp, id: number): Promise<AberturaLida> {
  let lido: z.infer<typeof EsquemaDestino>;
  try {
    lido = await chamar(cliente, 'abrir_notificacao', EsquemaDestino, { p_id: id });
  } catch (erro) {
    if (codigoDaFalha(erro) === 'P0002') return { tipo: 'inexistente' };
    if (codigoDaFalha(erro) === '54000') return { tipo: 'limitado' };
    throw erro;
  }
  const d = lido.destino;
  if (d === null) return { tipo: 'sem_link', motivo: lido.motivo ?? 'sem_tela' };
  if (d.tela === 'aprovacoes') return { tipo: 'destino', destino: { tela: 'aprovacoes' } };
  if (d.tela === 'registro' && d.numero !== null) return { tipo: 'destino', destino: { tela: 'registro', numero: d.numero } };
  if (d.tela === 'solicitacao' && d.numero !== null && d.portal !== null) {
    return { tipo: 'destino', destino: { tela: 'solicitacao', numero: d.numero, portal: d.portal } };
  }
  throw new FalhaDeDependencia('banco', new Error('destino incompleto'));
}

/** Marca como lidas as que o painel mostrou (até `ate`). `false` no limite de taxa. */
export async function marcarNotificacoesLidas(cliente: ClienteNotificacoesDoApp, ate: number): Promise<boolean> {
  try {
    await chamar(cliente, 'marcar_notificacoes_lidas', z.strictObject({}), { p_ate: ate });
    return true;
  } catch (erro) {
    if (codigoDaFalha(erro) === '54000') return false;
    throw erro;
  }
}
