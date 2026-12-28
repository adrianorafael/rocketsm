/**
 * Leituras da central de aprovações (spec 0028), pelas RPCs de
 * 20261231100100 com o cliente da pessoa. Esquemas estritos: chave nova ou
 * faltando é falha de dependência. A decisão continua em `./catalogo`.
 */
import 'server-only';
import { z } from 'zod';
import type { AbaDeAprovacao, AprovacaoLida, Contagem, Delegacoes, ResumoDaAprovacao } from '@/lib/dominio/aprovacoes/central';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

export type ClienteAprovacoes = { rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> };

const Numero = z.number().int();
const Texto = z.string();
const Quando = Texto.nullable();
const Estado = z.enum(['pendente', 'aprovada', 'rejeitada', 'cancelada']);
const Resposta = z.strictObject({ rotulo: Texto, tipo: Texto, valor: Texto.nullable() });
const FORMA_DO_RESUMO = {
  id: Numero, numero: Texto, estado: Estado, registro: Texto, tipo: Texto, titulo: Texto, nivel: Numero,
  niveis_total: Numero.nullable(), prazo_em: Quando, criado_em: Texto, decidido_em: Quando,
  exige_justificativa: z.boolean(), delegada_por: Quando, solicitante: Quando, beneficiario: Quando,
  risco: Quando, janela_inicio: Quando, janela_fim: Quando, respostas: z.array(Resposta),
};
const Resumo = z.strictObject(FORMA_DO_RESUMO);
const EsquemaContagem = z.strictObject({ pendentes: Numero, decididas: Numero, delegadas: Numero });
const Pagina = z.strictObject({ itens: z.array(Resumo), proximo: Texto.nullable(), contagem: EsquemaContagem });
const Lida = z.strictObject({
  ...FORMA_DO_RESUMO,
  pode_decidir: z.boolean(),
  motivo_do_cancelamento: z.enum(['nivel_decidido', 'registro_encerrado', 'outro']).nullable(),
  decisao: z.strictObject({ por: Quando, minha: z.boolean(), comentario: Quando }).nullable(),
  notas: z.array(z.strictObject({ autor: Quando, em: Texto, corpo: Texto })),
  historico: z.array(z.strictObject({
    numero: Texto, nivel: Numero, estado: Estado, aprovador: Quando, delegado_de: Quando, decidido_em: Quando, comentario: Quando,
  })),
  mudanca: z.strictObject({
    tipo_mudanca: Texto, descricao: Quando, justificativa: Quando, plano_implementacao: Quando, plano_teste: Quando, plano_reversao: Quando,
  }).nullable(),
});
const NotasComFormato = z.array(z.strictObject({
  autor: Quando, em: Texto, corpo: Texto, formato: z.enum(['texto', 'markdown_nota']),
})).nullable();
const Vigente = z.strictObject({ pessoa: Texto, fim_em: Texto });
const EsquemaDelegacoes = z.strictObject({ concedida: z.array(Vigente), recebida: z.array(Vigente) });

async function chamar<S extends z.ZodType>(cliente: ClienteAprovacoes, nome: string, esquema: S, argumentos: Record<string, unknown> = {}): Promise<z.infer<S>> {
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

function resumo(a: z.infer<typeof Resumo>): ResumoDaAprovacao {
  return {
    numero: a.numero, estado: a.estado, registro: a.registro, tipo: a.tipo, titulo: a.titulo, nivel: a.nivel,
    niveisTotal: a.niveis_total, prazoEm: a.prazo_em, criadoEm: a.criado_em, decididoEm: a.decidido_em,
    exigeJustificativa: a.exige_justificativa, delegadaPor: a.delegada_por, solicitante: a.solicitante,
    beneficiario: a.beneficiario, risco: a.risco, janelaInicio: a.janela_inicio, janelaFim: a.janela_fim, respostas: a.respostas,
  };
}

/**
 * Conta as aprovações da pessoa da sessão por `public.contar_minhas_aprovacoes`
 * (pendentes, decididas e delegadas a ela), lida por esquema Zod estrito.
 * @param cliente cliente do Supabase com a sessão da pessoa.
 * @returns a contagem por aba.
 * @throws FalhaDeDependencia quando a RPC falha ou a resposta foge do esquema.
 */
export async function contarAprovacoes(cliente: ClienteAprovacoes): Promise<Contagem> {
  return chamar(cliente, 'contar_minhas_aprovacoes', EsquemaContagem);
}

/**
 * Diz se a pessoa da sessão tem alguma aprovação, pendente ou decidida, por
 * `public.tenho_aprovacoes` (20270114100900, PEND-553): o link do cabeçalho do
 * portal. Para na primeira que encontra, em vez de contar o histórico.
 * @param cliente cliente do Supabase com a sessão da pessoa.
 * @returns verdadeiro quando há ao menos uma.
 * @throws FalhaDeDependencia quando a RPC falha ou a resposta não é booleana.
 */
export async function temAprovacoes(cliente: ClienteAprovacoes): Promise<boolean> {
  return chamar(cliente, 'tenho_aprovacoes', z.boolean());
}

/**
 * Uma página da aba. O cursor que já não vale (a aprovação saiu do alcance)
 * volta à primeira página em vez de falhar.
 */
export async function listarAprovacoes(cliente: ClienteAprovacoes, aba: AbaDeAprovacao, cursor: string | null): Promise<{ itens: ResumoDaAprovacao[]; proximo: string | null; contagem: Contagem }> {
  let p: z.infer<typeof Pagina>;
  try {
    p = await chamar(cliente, 'listar_minhas_aprovacoes', Pagina, { p_aba: aba, p_cursor: cursor });
  } catch (erro) {
    const codigo = erro instanceof FalhaDeDependencia ? (erro.cause as { code?: unknown } | undefined)?.code : undefined;
    if (cursor === null || codigo !== '22023') throw erro;
    p = await chamar(cliente, 'listar_minhas_aprovacoes', Pagina, { p_aba: aba, p_cursor: null });
  }
  return { itens: p.itens.map(resumo), proximo: p.proximo, contagem: p.contagem };
}

/**
 * As notas públicas do item com o formato, por `public.ler_notas_da_aprovacao`
 * (PEND-513; a leitura antiga não tem o formato e é lida por esquema estrito).
 * Se a leitura nova falha ou volta nula, as notas da leitura antiga saem como
 * texto: as marcas aparecem, mas nada se perde.
 */
async function notasComFormato(cliente: ClienteAprovacoes, numero: string, antigas: z.infer<typeof Lida>['notas']): Promise<AprovacaoLida['notas']> {
  const comoTexto = antigas.map((n) => ({ ...n, formato: 'texto' as const }));
  if (antigas.length === 0) return comoTexto;
  try {
    return (await chamar(cliente, 'ler_notas_da_aprovacao', NotasComFormato, { p_numero: numero })) ?? comoTexto;
  } catch {
    return comoTexto;
  }
}

/** Uma aprovação, ou null quando a pessoa não a alcança (ou ela não existe). */
export async function lerAprovacao(cliente: ClienteAprovacoes, numero: string): Promise<AprovacaoLida | null> {
  const a = await chamar(cliente, 'ler_aprovacao_para_decidir', Lida.nullable(), { p_numero: numero });
  if (a === null) return null;
  const notas = await notasComFormato(cliente, numero, a.notas);
  return {
    ...resumo(a),
    id: a.id,
    podeDecidir: a.pode_decidir,
    motivoDoCancelamento: a.motivo_do_cancelamento,
    decisao: a.decisao,
    notas,
    historico: a.historico.map((h) => ({
      numero: h.numero, nivel: h.nivel, estado: h.estado, aprovador: h.aprovador, delegadoDe: h.delegado_de,
      decididoEm: h.decidido_em, comentario: h.comentario,
    })),
    mudanca: a.mudanca === null ? null : {
      tipoMudanca: a.mudanca.tipo_mudanca, descricao: a.mudanca.descricao, justificativa: a.mudanca.justificativa,
      planoImplementacao: a.mudanca.plano_implementacao, planoTeste: a.mudanca.plano_teste, planoReversao: a.mudanca.plano_reversao,
    },
  };
}

/**
 * Lê as delegações vigentes da pessoa da sessão por `public.ler_minha_delegacao`:
 * a que ela concedeu e as que recebeu, com o nome e o fim de cada uma.
 * @param cliente cliente do Supabase com a sessão da pessoa.
 * @returns as delegações concedidas e recebidas.
 * @throws FalhaDeDependencia quando a RPC falha ou a resposta foge do esquema.
 */
export async function lerDelegacoes(cliente: ClienteAprovacoes): Promise<Delegacoes> {
  const d = await chamar(cliente, 'ler_minha_delegacao', EsquemaDelegacoes);
  const um = (x: z.infer<typeof Vigente>) => ({ pessoa: x.pessoa, fimEm: x.fim_em });
  return { concedida: d.concedida.map(um), recebida: d.recebida.map(um) };
}
