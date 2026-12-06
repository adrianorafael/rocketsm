/**
 * Ações do solicitante sobre o pedido (spec 0007, RF-C17, RF-C18; RN-012,
 * RN-118 a RN-122). O contexto do registro (spec 0004) diz quem é a pessoa
 * no RITM e quantos dias úteis passaram do término (PEND-027).
 */
import { naoEncontrado } from '@/lib/casos-de-uso/registros/contexto';
import type {
  EntradaCancelarItem, EntradaCancelarRequisicao, EntradaInformarNaoAtendido, EntradaPedirCancelamento,
} from '@/lib/dominio/catalogo/entradas';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
import { dentroDoPrazoDeReabertura, itemTerminal, MENSAGENS_DE_REQUISICAO, notaDePedidoDeCancelamento } from '@/lib/dominio/requisicoes/fluxo';
import type { RequisicaoCancelada } from '@/lib/dados/catalogo';
import type { Gravacao } from '@/lib/dados/registros';
import type { ContextoCatalogo } from './contexto';

type GravacaoDoItem = { id: number; estado: string; versao: number };

/** Cancela o próprio RITM; o banco confere se o atendimento já começou (RN-118, RN-119). */
export async function cancelarItem(contexto: ContextoCatalogo, entrada: EntradaCancelarItem): Promise<Resultado<GravacaoDoItem>> {
  return contexto.dados.catalogo.cancelarMeuItem(entrada.tarefaId, entrada.versao, entrada.motivoId, entrada.observacao, contexto.idCorrelacao);
}

/** Cancela a REQ: o que pode, cancela; nos demais, registra o pedido em nota pública (RN-120, RN-121). */
export async function cancelarRequisicao(contexto: ContextoCatalogo, entrada: EntradaCancelarRequisicao): Promise<Resultado<RequisicaoCancelada>> {
  return contexto.dados.catalogo.cancelarMinhaRequisicao(entrada.requisicaoId, entrada.motivoId, entrada.observacao, contexto.idCorrelacao);
}

/**
 * Pede o cancelamento de um RITM já em atendimento, por nota pública
 * (RN-121): só quem pediu ou quem recebe, e só com o item aberto.
 */
export async function pedirCancelamento(contexto: ContextoCatalogo, entrada: EntradaPedirCancelamento): Promise<Resultado<Gravacao>> {
  const c = await contexto.dados.registros.lerContexto(entrada.tarefaId);
  if (!c || c.tipo !== 'item_requisicao') return naoEncontrado();
  if (!c.ehSolicitante && !c.ehBeneficiario) return falha(new ErroDeDominio('sem_permissao', MENSAGENS_DE_REQUISICAO.soQuemPediu));
  if (itemTerminal(c.estado)) return falha(new ErroDeDominio('regra_violada', MENSAGENS_DE_REQUISICAO.requisicaoEncerrada));
  return contexto.dados.registros.adicionarNota(c.id, notaDePedidoDeCancelamento(entrada.motivo), false, contexto.idCorrelacao);
}

/**
 * Informa que não foi atendido (RN-012, RN-122): RITM concluído, até 5 dias
 * úteis do término pelo calendário; o RITM volta a em atendimento.
 */
export async function informarNaoAtendido(contexto: ContextoCatalogo, entrada: EntradaInformarNaoAtendido): Promise<Resultado<GravacaoDoItem>> {
  const c = await contexto.dados.registros.lerContexto(entrada.tarefaId);
  if (!c || c.tipo !== 'item_requisicao') return naoEncontrado();
  if (!c.ehSolicitante && !c.ehBeneficiario) return falha(new ErroDeDominio('sem_permissao', MENSAGENS_DE_REQUISICAO.soQuemPediu));
  if (c.estado !== 'concluido') return falha(new ErroDeDominio('regra_violada', MENSAGENS_DE_REQUISICAO.soConcluido));
  if (!dentroDoPrazoDeReabertura(c.diasUteisDesdeTermino)) return falha(new ErroDeDominio('regra_violada', MENSAGENS_DE_REQUISICAO.prazoEsgotado));
  return contexto.dados.catalogo.informarNaoAtendido(c.id, entrada.versao, entrada.motivo, contexto.idCorrelacao);
}
