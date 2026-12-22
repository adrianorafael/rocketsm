/**
 * Entradas das Server Actions de catálogo, carrinho, requisições e
 * aprovações (spec 0007, RF-C21; R6, CTRL-010): allowlist com Zod e
 * mensagens em pt-BR. Domínio puro (SD-005).
 *
 * As respostas do formulário entram como objeto (ou texto JSON vindo do
 * FormData) e só são aceitas depois de `validarRespostas` contra a versão
 * vigente, no caso de uso; aqui só se confere que é um objeto.
 */
import { z } from 'zod';
import { ErroDeDominio } from '@/lib/dominio/erros';
import { ESCOPOS_DE_DELEGACAO, MINIMO_DO_MOTIVO_DE_REJEICAO } from '@/lib/dominio/aprovacoes/decisao';
import { LIMITE_DO_CARRINHO, MAXIMO_DE_BENEFICIARIOS } from './carrinho';
import type { ErroDeCampo } from './formulario';

/** RN-078: comentário geral do pedido. */
export const MAXIMO_DO_COMENTARIO = 2000;
/** RN-122: motivo de "não fui atendido" e do pedido de cancelamento. */
export const MOTIVO_DO_SOLICITANTE = { minimo: 10, maximo: 2000 } as const;
const OBSERVACAO_MAXIMA = 1000;
const TITULO_MAXIMO = 200;

export const MENSAGENS_DE_ENTRADA_DO_CATALOGO = {
  id: 'Registro inválido.',
  versao: 'Atualize a página e tente de novo.',
  pessoa: 'Escolha uma pessoa da lista.',
  beneficiarios: `Escolha de 1 a ${MAXIMO_DE_BENEFICIARIOS} pessoas.`,
  quantidade: `A quantidade precisa ser um número inteiro de 1 a ${LIMITE_DO_CARRINHO.itens}.`,
  respostas: 'As respostas do formulário não vieram no formato esperado.',
  titulo: `O título passa de ${TITULO_MAXIMO} caracteres.`,
  comentario: `O comentário passa de ${MAXIMO_DO_COMENTARIO} caracteres.`,
  chave: 'Atualize a página e envie de novo.',
  decisao: 'Escolha aprovar ou rejeitar.',
  data: 'Escolha uma data e hora válidas.',
  escopo: 'Escolha o que delegar.',
  itens: 'Escolha os itens da delegação.',
  motivoCancelamento: 'Escolha o motivo do cancelamento.',
  observacao: `A observação passa de ${OBSERVACAO_MAXIMA} caracteres.`,
  motivo: `Escreva de ${MOTIVO_DO_SOLICITANTE.minimo} a ${MOTIVO_DO_SOLICITANTE.maximo} caracteres.`,
  rejeicao: `Explique a rejeição em pelo menos ${MINIMO_DO_MOTIVO_DE_REJEICAO} caracteres.`,
} as const;
const M = MENSAGENS_DE_ENTRADA_DO_CATALOGO;

const Id = (mensagem: string) => z.coerce.number({ error: mensagem }).int(mensagem).positive(mensagem).max(Number.MAX_SAFE_INTEGER, mensagem);
const Versao = z.coerce.number({ error: M.versao }).int(M.versao).min(1, M.versao).max(2_147_483_647, M.versao);
const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (v === '' || v === undefined ? null : v), esquema.nullable());
const Texto = (maximo: number, mensagem: string) => z.string({ error: mensagem }).trim().max(maximo, mensagem);
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());

/** Texto JSON do FormData vira valor; JSON malformado vira um valor que o esquema recusa. */
function json(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v) as unknown;
  } catch {
    return Symbol('json_invalido');
  }
}

const Beneficiarios = z.preprocess(json, z.array(z.guid({ error: M.pessoa }), { error: M.beneficiarios }).min(1, M.beneficiarios).max(MAXIMO_DE_BENEFICIARIOS, M.beneficiarios));
const Quantidade = z.coerce.number({ error: M.quantidade }).int(M.quantidade).min(1, M.quantidade).max(LIMITE_DO_CARRINHO.itens, M.quantidade);
const Respostas = z.preprocess(json, z.record(z.string(), z.unknown(), { error: M.respostas }));
const Motivo = z.string({ error: M.motivo }).trim().min(MOTIVO_DO_SOLICITANTE.minimo, M.motivo).max(MOTIVO_DO_SOLICITANTE.maximo, M.motivo);
const DataHora = z.iso.datetime({ offset: true, error: M.data }).transform((s) => new Date(s));

export const EsquemaAcrescentarLinha = z.object({
  portalId: Id(M.id),
  itemId: Id(M.id),
  beneficiarios: Beneficiarios,
  quantidade: Quantidade.default(1),
  respostas: Respostas,
});
export type EntradaAcrescentarLinha = z.infer<typeof EsquemaAcrescentarLinha>;

export const EsquemaAlterarLinha = z.object({
  linhaId: Id(M.id),
  beneficiarios: Beneficiarios,
  quantidade: Quantidade.default(1),
  respostas: Respostas,
});
export type EntradaAlterarLinha = z.infer<typeof EsquemaAlterarLinha>;

export const EsquemaRemoverLinha = z.object({ linhaId: Id(M.id) });
export type EntradaRemoverLinha = z.infer<typeof EsquemaRemoverLinha>;

export const EsquemaEnviarPedido = z.object({
  carrinhoId: Id(M.id),
  chave: z.guid({ error: M.chave }),
  titulo: opcional(Texto(TITULO_MAXIMO, M.titulo)),
  comentario: opcional(Texto(MAXIMO_DO_COMENTARIO, M.comentario)),
});
export type EntradaEnviarPedido = z.infer<typeof EsquemaEnviarPedido>;

export const EsquemaDecidirAprovacao = z.object({
  aprovacaoId: Id(M.id),
  decisao: z.enum(['aprovada', 'rejeitada'], { error: M.decisao }),
  comentario: opcional(Texto(MAXIMO_DO_COMENTARIO, M.comentario)),
  exigeJustificativa: Booleano,
});
export type EntradaDecidirAprovacao = z.infer<typeof EsquemaDecidirAprovacao>;

/** A decisão da central (spec 0028): o número da APR; o resto o servidor relê. */
export const EsquemaDecidirPeloNumero = z.object({
  numero: z.string({ error: M.id }).regex(/^APR[0-9]{7,}$/, M.id),
  decisao: z.enum(['aprovada', 'rejeitada'], { error: M.decisao }),
  comentario: opcional(Texto(MAXIMO_DO_COMENTARIO, M.comentario)),
});
export type EntradaDecidirPeloNumero = z.infer<typeof EsquemaDecidirPeloNumero>;

export const EsquemaCriarDelegacao = z.object({
  delegadoId: z.guid({ error: M.pessoa }),
  inicio: DataHora,
  fim: DataHora,
  escopo: z.enum(ESCOPOS_DE_DELEGACAO, { error: M.escopo }),
  itens: opcional(z.preprocess(json, z.array(Id(M.itens), { error: M.itens }).max(100, M.itens))),
  incluiPendentes: Booleano,
  motivo: opcional(Texto(OBSERVACAO_MAXIMA, M.observacao)),
});
export type EntradaCriarDelegacao = z.infer<typeof EsquemaCriarDelegacao>;

export const EsquemaCancelarItem = z.object({
  tarefaId: Id(M.id),
  versao: Versao,
  motivoId: Id(M.motivoCancelamento),
  observacao: opcional(Texto(OBSERVACAO_MAXIMA, M.observacao)),
});
export type EntradaCancelarItem = z.infer<typeof EsquemaCancelarItem>;

export const EsquemaCancelarRequisicao = z.object({
  requisicaoId: Id(M.id),
  motivoId: Id(M.motivoCancelamento),
  observacao: opcional(Texto(OBSERVACAO_MAXIMA, M.observacao)),
});
export type EntradaCancelarRequisicao = z.infer<typeof EsquemaCancelarRequisicao>;

export const EsquemaPedirCancelamento = z.object({ tarefaId: Id(M.id), motivo: Motivo });
export type EntradaPedirCancelamento = z.infer<typeof EsquemaPedirCancelamento>;

export const EsquemaInformarNaoAtendido = z.object({ tarefaId: Id(M.id), versao: Versao, motivo: Motivo });
export type EntradaInformarNaoAtendido = z.infer<typeof EsquemaInformarNaoAtendido>;

/**
 * Formulário do item recusado, com o erro de cada campo (RF-C04). A ação
 * devolve `campos` para a tela marcar cada variável.
 */
export class ErroDeFormulario extends ErroDeDominio {
  readonly campos: Readonly<Record<string, string>>;
  readonly linha: number | null;

  /**
   * @param erros - Erros por campo, na ordem da definição.
   * @param linha - Linha do carrinho, quando a recusa veio da submissão.
   */
  constructor(erros: readonly Pick<ErroDeCampo, 'campo' | 'mensagem'>[], linha: number | null = null) {
    super('entrada_invalida', 'Confira os campos destacados.');
    this.name = 'ErroDeFormulario';
    const campos: Record<string, string> = {};
    for (const e of erros) campos[e.campo] ??= e.mensagem;
    this.campos = campos;
    this.linha = linha;
  }
}
