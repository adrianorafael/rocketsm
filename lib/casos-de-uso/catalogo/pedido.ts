/**
 * Envio do pedido (spec 0007, RF-C09; RN-077 a RN-082). O banco revalida
 * cada linha e devolve a REQ, os RITMs e o próximo passo de cada um.
 */
import type { EntradaEnviarPedido } from '@/lib/dominio/catalogo/entradas';
import type { Resultado } from '@/lib/dominio/erros';
import type { PedidoEnviado } from '@/lib/dados/catalogo';
import type { ContextoCatalogo } from './contexto';

/**
 * Envia o carrinho. A chave torna o envio idempotente (RN-079): repetir com
 * a mesma chave devolve a mesma REQ, com `repetido`.
 *
 * @returns A REQ, os RITMs com prazo e próximo passo, e as linhas indisponíveis que ficaram no carrinho.
 * @throws FalhaDeDependencia quando o banco está fora do ar.
 */
export async function enviarPedido(contexto: ContextoCatalogo, entrada: EntradaEnviarPedido): Promise<Resultado<PedidoEnviado>> {
  return contexto.dados.catalogo.submeterCarrinho({
    carrinhoId: entrada.carrinhoId,
    titulo: entrada.titulo,
    chave: entrada.chave,
    comentario: entrada.comentario,
  });
}
