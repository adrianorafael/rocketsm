/**
 * Aprovações de item de catálogo (spec 0007: RF-C11 a RF-C13; RN-401 a
 * RN-422). Domínio puro (SD-005).
 *
 * O banco é a barreira (`public.decidir_aprovacao`, `privado.resultado_do_nivel`,
 * `privado.delegacao_cobre`, `public.criar_delegacao`): aqui as mesmas regras
 * recusam antes de chamar, com a mensagem em pt-BR.
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';

/** RN-408. */
export const MINIMO_DO_MOTIVO_DE_REJEICAO = 10;
/** RN-418: delegação de até 90 dias. */
export const MAXIMO_DE_DIAS_DE_DELEGACAO = 90;

export const MODOS_DE_NIVEL = ['todos', 'qualquer_um', 'maioria'] as const;
export type ModoDoNivel = (typeof MODOS_DE_NIVEL)[number];
export type EstadoDaAprovacao = 'pendente' | 'aprovada' | 'rejeitada' | 'cancelada';
export const ESCOPOS_DE_DELEGACAO = ['aprovacoes', 'requisicoes', 'mudancas', 'itens'] as const;
export type EscopoDeDelegacao = (typeof ESCOPOS_DE_DELEGACAO)[number];

/** Mensagens das aprovações (R17). */
export const MENSAGENS_DE_APROVACAO = {
  motivoCurto: 'Explique a rejeição em pelo menos 10 caracteres.',
  justificativa: 'Esta aprovação pede uma justificativa.',
  naoEncontrada: 'Aprovação não encontrada ou já decidida.',
  simultanea: 'Outra mudança neste pedido estava sendo gravada. Tente de novo.',
  delegadoInvalido: 'Escolha outra pessoa ativa para receber a delegação.',
  periodoInvalido: 'O período precisa terminar no futuro, depois do início, em até 90 dias.',
  escopoInvalido: 'Escolha o que delegar; para uma lista de itens, escolha ao menos um.',
} as const;

/**
 * Resultado do nível (RN-405, RN-407), igual a `privado.resultado_do_nivel`:
 * `todos` aprova com todas aprovadas e rejeita com uma rejeição;
 * `qualquer_um` aprova com uma e rejeita com todas rejeitadas. Modos
 * misturados e `maioria` (Fase 2) valem como `todos`. Canceladas não contam.
 * Nulo: indeciso.
 */
export function resultadoDoNivel(aprovacoes: readonly { modo: ModoDoNivel; estado: EstadoDaAprovacao }[]): 'aprovado' | 'rejeitado' | null {
  const vivas = aprovacoes.filter((a) => a.estado !== 'cancelada');
  if (vivas.length === 0) return null;
  const conta = (e: EstadoDaAprovacao) => vivas.filter((a) => a.estado === e).length;
  if (vivas.every((a) => a.modo === 'qualquer_um')) {
    if (conta('aprovada') > 0) return 'aprovado';
    return conta('pendente') === 0 ? 'rejeitado' : null;
  }
  if (conta('rejeitada') > 0) return 'rejeitado';
  return conta('pendente') === 0 ? 'aprovado' : null;
}

function recusa(mensagem: string): Resultado<never> {
  return falha(new ErroDeDominio('entrada_invalida', mensagem));
}

/**
 * Confere a decisão (RN-408, RN-426): rejeição com motivo de pelo menos 10
 * caracteres; aprovação que exige justificativa, com comentário.
 */
export function validarDecisao(
  decisao: 'aprovada' | 'rejeitada',
  comentario: string | null,
  exigeJustificativa: boolean,
): Resultado<{ decisao: 'aprovada' | 'rejeitada'; comentario: string | null }> {
  const texto = (comentario ?? '').trim();
  if (decisao === 'rejeitada' && [...texto].length < MINIMO_DO_MOTIVO_DE_REJEICAO) return recusa(MENSAGENS_DE_APROVACAO.motivoCurto);
  if (exigeJustificativa && texto === '') return recusa(MENSAGENS_DE_APROVACAO.justificativa);
  return sucesso({ decisao, comentario: texto === '' ? null : texto });
}

/** Uma delegação a criar (RN-418 a RN-422). */
export type NovaDelegacao = {
  delegadoId: string;
  inicio: Date;
  fim: Date;
  escopo: EscopoDeDelegacao;
  itens: readonly number[] | null;
  incluiPendentes: boolean;
};

/** Confere a delegação como `public.criar_delegacao`: não para si, período e escopo. */
export function validarDelegacao(d: NovaDelegacao, deleganteId: string, agora: Date): Resultado<NovaDelegacao> {
  if (d.delegadoId === deleganteId) return recusa(MENSAGENS_DE_APROVACAO.delegadoInvalido);
  const ms = d.fim.getTime() - d.inicio.getTime();
  if (ms <= 0 || d.fim.getTime() <= agora.getTime() || ms > MAXIMO_DE_DIAS_DE_DELEGACAO * 86_400_000) {
    return recusa(MENSAGENS_DE_APROVACAO.periodoInvalido);
  }
  const temItens = d.itens !== null && d.itens.length > 0;
  if ((d.escopo === 'itens') !== temItens) return recusa(MENSAGENS_DE_APROVACAO.escopoInvalido);
  return sucesso({ ...d, itens: d.escopo === 'itens' ? d.itens : null });
}

/**
 * A delegação cobre a APR (RN-419, RN-422), igual a `privado.delegacao_cobre`:
 * vigente, escopo do tipo do registro ou do item, e as pendentes de antes só
 * com `incluiPendentes`.
 */
export function delegacaoCobre(
  d: { inicio: Date; fim: Date; escopo: EscopoDeDelegacao; itens: readonly number[] | null; incluiPendentes: boolean },
  apr: { criadaEm: Date; tipoDoRegistro: string; itemId: number | null },
  agora: Date,
): boolean {
  if (agora < d.inicio || agora > d.fim) return false;
  if (!d.incluiPendentes && apr.criadaEm < d.inicio) return false;
  switch (d.escopo) {
    case 'aprovacoes': return true;
    case 'requisicoes': return apr.tipoDoRegistro === 'item_requisicao';
    case 'mudancas': return apr.tipoDoRegistro === 'mudanca';
    case 'itens': return apr.itemId !== null && (d.itens ?? []).includes(apr.itemId);
  }
}
