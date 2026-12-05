/**
 * Modo de manutenção (spec 0001, RF-F08; SD-054 `/manutencao`).
 *
 * Ligado por FEEDSM_MANUTENCAO=true, sem consultar o banco: numa restauração de
 * backup o banco fica fora do ar (operacao-e-runbooks.md, RB de restauração).
 * Função pura, chamada pelo proxy.ts.
 */

/** Caminhos que continuam servidos durante a manutenção. */
const CAMINHOS_LIBERADOS = ['/manutencao', '/api/saude'];
const PREFIXOS_LIBERADOS = ['/_next/'];

/**
 * Decide se uma requisição recebe a página de manutenção.
 *
 * @param caminho - pathname da requisição, sem query string.
 * @param ligada - Valor de env.FEEDSM_MANUTENCAO.
 * @returns true quando a manutenção está ligada e o caminho não é liberado: a
 *   própria página, a verificação de saúde (o monitor precisa continuar
 *   medindo), os arquivos do Next e qualquer arquivo com extensão.
 */
export function deveServirManutencao(caminho: string, ligada: boolean): boolean {
  if (!ligada) return false;
  if (CAMINHOS_LIBERADOS.some((c) => caminho === c || caminho === `${c}/`)) return false;
  if (PREFIXOS_LIBERADOS.some((p) => caminho.startsWith(p))) return false;
  const ultimo = caminho.slice(caminho.lastIndexOf('/') + 1);
  return !ultimo.includes('.');
}

/** Segundos sugeridos no Retry-After da resposta 503. */
export const ESPERA_SUGERIDA_S = 600;
