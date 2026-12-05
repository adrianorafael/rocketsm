/**
 * Regra da verificação de saúde (SD-087, REV-027, RNF-087). Domínio puro.
 *
 * A rota é anônima e responde só `ok` ou `falha`: `ok` quando o banco
 * respondeu, `falha` quando não. Fila e SLA nunca entram aqui, mesmo que a
 * leitura os traga: o detalhe é do painel técnico, com sessão de administrador.
 */

export type EstadoDeSaude = 'ok' | 'falha';

/** O que a camada de dados leu de `public.saude()`; null quando não houve resposta. */
export type LeituraDeSaude = { banco_ok: boolean | null } | null;

/**
 * Converte a leitura no estado público.
 *
 * @param leitura - A linha de `public.saude()`, ou null se o banco não respondeu.
 * @returns `ok` só quando `banco_ok` é verdadeiro.
 */
export function estadoDaSaude(leitura: LeituraDeSaude): EstadoDeSaude {
  return leitura?.banco_ok === true ? 'ok' : 'falha';
}

/** Status HTTP do estado: 200 ou 503 (SD-087). */
export function statusHttpDaSaude(estado: EstadoDeSaude): 200 | 503 {
  return estado === 'ok' ? 200 : 503;
}

/** Tempo limite total da verificação, abaixo da meta de 300 ms do RNF-087. */
export const LIMITE_DA_VERIFICACAO_MS = 250;
