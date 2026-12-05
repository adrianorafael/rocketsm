/**
 * Identificador de correlação de ponta a ponta (SD-081, spec 0001 RF-F05).
 *
 * O proxy aceita o cabeçalho de entrada só se for UUID; senão gera um novo. O
 * valor segue no cabeçalho da requisição para páginas, ações e rotas, e volta
 * no cabeçalho da resposta. Sem dependência de Next nem de Supabase: roda no
 * proxy, nas rotas e nos testes.
 */

/** Nome do cabeçalho, igual na entrada e na saída (SD-081). */
export const CABECALHO_CORRELACAO = 'x-feedsm-correlacao';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Diz se um texto é um UUID (versões 1 a 8, variante RFC 9562).
 *
 * @param valor - O texto recebido, possivelmente nulo.
 * @returns true só para um UUID bem formado.
 */
export function ehUuid(valor: string | null | undefined): valor is string {
  return typeof valor === 'string' && UUID.test(valor);
}

/**
 * Escolhe o id de correlação de uma requisição.
 *
 * @param recebido - O valor do cabeçalho `x-feedsm-correlacao`, se veio.
 * @param gerar - Fonte de UUID novo; trocada nos testes.
 * @returns O UUID recebido, em minúsculas, quando válido; senão um novo.
 */
export function idCorrelacaoDe(
  recebido: string | null | undefined,
  gerar: () => string = () => crypto.randomUUID(),
): string {
  return ehUuid(recebido) ? recebido.toLowerCase() : gerar();
}

/**
 * Forma curta, para mostrar à pessoa e ao suporte (SD-011, SD-081).
 *
 * @param id - O id de correlação completo.
 * @returns Os 8 primeiros caracteres.
 */
export function idCurto(id: string): string {
  return id.slice(0, 8);
}
