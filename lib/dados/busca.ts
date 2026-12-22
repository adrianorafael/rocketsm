/**
 * Busca global (spec 0029, fase B): só a RPC `public.buscar_global`, como a
 * pessoa da sessão, por POST (o padrão do `rpc` do postgrest-js; a função é
 * volátil porque reserva o limite). O esquema é estrito: chave nova na
 * resposta exige o esquema no mesmo commit. O termo nunca vai ao log.
 */
import 'server-only';
import { z } from 'zod';
import { chamarRpc, type ClienteRpc, formato, traducoesPadrao } from './rpc';
import { MENSAGENS_DA_BUSCA, type ResultadoDaBusca } from '@/lib/dominio/busca/busca';
import { type Resultado, sucesso } from '@/lib/dominio/erros';

export type ClienteBusca = ClienteRpc;

export type ParametrosDaBusca = {
  termo: string; grupo: string | null; tipo: string | null; estado: string | null; dias: number | null;
  limite: number; deslocamento: number;
};

export type RespostaDaBusca = { limitado: true } | ({ limitado: false } & ResultadoDaBusca);

const Total = z.number().int().nonnegative();
const Registro = z.strictObject({
  numero: z.string(), titulo: z.string(), tipo: z.string(), estado: z.string(), grupo: z.string().nullable(),
  atualizado_em: z.string(), onde: z.enum(['registro', 'nota_publica', 'nota_privada']), exato: z.boolean(),
});
const Artigo = z.strictObject({ numero: z.string(), titulo: z.string(), atualizado_em: z.string(), exato: z.boolean() });
const Pessoa = z.strictObject({
  id: z.string().nullable(), nome: z.string(), email: z.string(), departamento: z.string().nullable(), cargo: z.string().nullable(),
  inativa: z.boolean(),
});
const grupo = <S extends z.ZodType>(item: S) => z.strictObject({ total: Total, mais: z.boolean(), itens: z.array(item) });
export const RespostaDoBanco = z.union([
  z.strictObject({ limitado: z.literal(true) }),
  z.strictObject({ registros: grupo(Registro), artigos: grupo(Artigo), pessoas: grupo(Pessoa) }),
]);

const PADRAO = traducoesPadrao({
  semPermissao: 'Você não tem permissão para buscar.',
  naoEncontrado: MENSAGENS_DA_BUSCA.falha,
  conflitoDeVersao: MENSAGENS_DA_BUSCA.falha,
  regraViolada: MENSAGENS_DA_BUSCA.falha,
  entradaInvalida: 'Confira o termo e os filtros da busca.',
});

/** Trava da chave ocupada (55P03) ou isolamento (25000): a mesma faixa, sem resultado parcial. */
const OCUPADA = { codigo: 'limite_de_taxa', mensagem: MENSAGENS_DA_BUSCA.falha } as const;

/**
 * Chama `buscar_global` com os filtros já conferidos.
 *
 * @returns A resposta (ou `limitado`), ou o erro de domínio: trava ocupada e isolamento pedem nova tentativa.
 * @throws FalhaDeDependencia quando o banco falha ou o JSON sai do formato.
 */
export async function buscar(cliente: ClienteBusca, p: ParametrosDaBusca): Promise<Resultado<RespostaDaBusca>> {
  const r = await chamarRpc(cliente, 'buscar_global', {
    p_termo: p.termo, p_grupo: p.grupo, p_tipo: p.tipo, p_estado: p.estado, p_dias: p.dias,
    p_limite: p.limite, p_deslocamento: p.deslocamento,
  }, PADRAO, { '55P03': OCUPADA, '25000': OCUPADA });
  if (!r.ok) return r;
  const v = formato(RespostaDoBanco, r.valor);
  return sucesso('limitado' in v ? { limitado: true } : { limitado: false, ...v });
}
