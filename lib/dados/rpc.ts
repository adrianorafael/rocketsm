/**
 * Chamada de RPC com tradução do SQLSTATE (spec 0009), comum a
 * lib/dados/problemas.ts e lib/dados/mudancas.ts. O SQLSTATE conhecido vira
 * código de domínio com a mensagem do domínio; a do banco nunca sai
 * (CTRL-045). Erro sem tradução e JSON fora do formato lançam
 * FalhaDeDependencia.
 *
 * Conferido em @supabase/postgrest-js (dentro de supabase-js 2.120.0):
 * `rpc(nome, argumentos)` devolve `{ data, error }` e `PostgrestError` traz
 * `code` (dist/index.d.mts), o mesmo que lib/dados/lgpd.ts usa.
 */
import 'server-only';
import { z } from 'zod';
import { type CodigoDeErro, ErroDeDominio, falha, FalhaDeDependencia, type Resultado, sucesso } from '@/lib/dominio/erros';
import type { Gravacao } from './registros';

type Resposta = { data: unknown; error: unknown };

/** O mínimo do cliente que estes módulos usam; o cliente real satisfaz, os testes passam um falso. */
export type ClienteRpc = { rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<Resposta> };

export type Traducao = { codigo: CodigoDeErro; mensagem: string };
export type Traducoes = Partial<Record<string, Traducao>>;

/** As mensagens de cada SQLSTATE genérico, por módulo. */
export type MensagensPadrao = { semPermissao: string; naoEncontrado: string; conflitoDeVersao: string; regraViolada: string; entradaInvalida: string };

/** As traduções genéricas: 42501, P0002, 40001, 23514 e 22023. */
export function traducoesPadrao(m: MensagensPadrao): Traducoes {
  return {
    '42501': { codigo: 'sem_permissao', mensagem: m.semPermissao },
    P0002: { codigo: 'nao_encontrado', mensagem: m.naoEncontrado },
    '40001': { codigo: 'conflito_de_versao', mensagem: m.conflitoDeVersao },
    '23514': { codigo: 'regra_violada', mensagem: m.regraViolada },
    '22023': { codigo: 'entrada_invalida', mensagem: m.entradaInvalida },
  };
}

function codigoDe(erro: unknown): string | undefined {
  const c = (erro as { code?: unknown }).code;
  return typeof c === 'string' ? c : undefined;
}

function detalheDe(erro: unknown): string | undefined {
  const d = (erro as { details?: unknown }).details;
  return typeof d === 'string' && d !== '' ? d : undefined;
}

/**
 * Chama a RPC e traduz: primeiro as traduções da chamada, depois as padrão.
 * Uma chave `<sqlstate>:<detail>` (a recusa com `detail` próprio, como o
 * `22023:lote` da spec 0031) vence a do SQLSTATE sozinho.
 *
 * @throws FalhaDeDependencia quando o banco falha ou devolve SQLSTATE sem tradução.
 */
export async function chamarRpc(
  cliente: ClienteRpc, nome: string, argumentos: Record<string, unknown>, padrao: Traducoes, traducoes: Traducoes = {},
): Promise<Resultado<unknown>> {
  let r: Resposta;
  try {
    r = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (!r.error) return sucesso(r.data);
  const codigo = codigoDe(r.error);
  const detalhe = detalheDe(r.error);
  const comDetalhe = codigo !== undefined && detalhe !== undefined ? `${codigo}:${detalhe}` : undefined;
  const t = codigo === undefined ? undefined
    : ((comDetalhe === undefined ? undefined : (traducoes[comDetalhe] ?? padrao[comDetalhe])) ?? traducoes[codigo] ?? padrao[codigo]);
  if (!t) throw new FalhaDeDependencia('banco', r.error);
  return falha(new ErroDeDominio(t.codigo, t.mensagem));
}

/** Confere o JSON da RPC; fora do formato é defeito do banco, não da pessoa. */
export function formato<S extends z.ZodType>(esquema: S, valor: unknown): z.infer<S> {
  const v = esquema.safeParse(valor);
  if (!v.success) throw new FalhaDeDependencia('banco', v.error);
  return v.data;
}

/** O `{ id, numero?, estado, versao }` que as RPCs de escrita devolvem. */
export const Gravado = z.object({
  id: z.number().int().positive(),
  numero: z.string().optional(),
  estado: z.string().optional(),
  versao: z.number().int().optional(),
});

/** Resultado da RPC de escrita como Gravacao (a mesma de lib/dados/registros.ts). */
export function comoGravacao(r: Resultado<unknown>): Resultado<Gravacao> {
  return r.ok ? sucesso(formato(Gravado, r.valor)) : r;
}

/** Data ISO do PostgREST para Date; nulo fica nulo. */
export const DataOuNula = z.string().nullable().transform((s) => (s === null ? null : new Date(s)));
