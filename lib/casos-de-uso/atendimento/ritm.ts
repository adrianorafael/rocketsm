/**
 * O RITM no console e o cancelamento do pedido (spec 0028, entrega B;
 * RF-RA15 a RA26). Quem lê e quem grava é decidido pelas funções do banco; o
 * caso de uso junta o conflito de versão da spec 0023 à resposta e não repete
 * regra.
 */
import { mudarEstado } from '@/lib/casos-de-uso/registros/estado';
import type { PedidoCancelado, PreviaDoCancelamento } from '@/lib/dados/atendimento';
import type { Gravacao } from '@/lib/dados/registros';
import type { EntradaCancelarPedido, EntradaNaoConcluir } from '@/lib/dominio/atendimento/entradas';
import { ErroDeDominio, falha, sucesso, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';
import type { ContextoDoAtendimento } from './fila';
import { explicarConflito } from './gravacoes';

/** "Não concluído" (RF-RA16): o motivo vai como resposta ao solicitante, na mesma transação. */
export async function naoConcluir(contexto: ContextoDoAtendimento, e: EntradaNaoConcluir): Promise<Resultado<Gravacao>> {
  return explicarConflito(contexto, e.numero, await mudarEstado(contexto, {
    tarefaId: e.tarefaId, versao: e.versao, para: 'nao_concluido', motivoEspera: null, nota: e.motivo, notaPublica: true,
  }));
}

/** A prévia mais os motivos de `item_requisicao` que o agente pode escolher. */
export type Previa = { requisicao: string; itens: PreviaDoCancelamento['itens']; motivos: { id: number; rotulo: string; exigeTexto: boolean }[] };

/** O que o diálogo da TELA-130 mostra; recusa quando a pessoa não atende o RITM. */
export async function previaDoPedido(contexto: ContextoDoAtendimento, numero: string): Promise<Resultado<Previa>> {
  const r = await contexto.dados.atendimento.lerPreviaDoCancelamento(numero);
  if (!r.ok) return r;
  if (r.valor === null || r.valor.requisicao === null) return falha(new ErroDeDominio('nao_encontrado', R.naoEncontrado));
  const referencias = await contexto.dados.atendimento.lerReferenciasDoIncidente('item_requisicao');
  return sucesso({ requisicao: r.valor.requisicao, itens: r.valor.itens, motivos: referencias.motivosDeCancelamento });
}

/** Cancela o conjunto que o diálogo mostrou (RF-RA26); o conflito volta como `conflito_de_versao`. */
export function cancelarPedido(contexto: ContextoDoAtendimento, e: EntradaCancelarPedido): Promise<Resultado<PedidoCancelado>> {
  return contexto.dados.atendimento.cancelarPedido(
    { numero: e.numero, itens: e.itens, motivoId: e.motivoId, resposta: e.resposta }, contexto.idCorrelacao,
  );
}
