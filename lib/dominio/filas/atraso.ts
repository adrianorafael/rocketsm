/**
 * Escada de novas tentativas da fila de saída (SD-120, spec 0005 RF-S07).
 *
 * `tentativa` é o número da tentativa que acabou de falhar, como
 * `privado.reservar_envios` devolve (a reserva já somou 1): a primeira falha
 * espera 1 min, a quinta 6 h, e a sexta vai para `dead_letter`. Cada degrau
 * varia 20% para cima ou para baixo, para que linhas que falharam juntas não
 * voltem juntas. `Retry-After` do provedor alonga a espera, até 24 h.
 *
 * Função pura: o sorteio vem de fora (`aleatorio`, padrão `Math.random`).
 */

/** Degraus em segundos: 1 min, 5 min, 30 min, 2 h e 6 h. */
export const ESCADA_SEGUNDOS: readonly number[] = [60, 300, 1800, 7200, 21_600];
/** Variação de cada degrau, para mais ou para menos. */
export const VARIACAO = 0.2;
/** Teto do `Retry-After` respeitado. */
export const RETRY_AFTER_MAXIMO_SEG = 86_400;

/** Repetir em `em`, ou desistir (`dead_letter`). */
export type DecisaoDeTentativa = { tipo: 'repetir'; em: Date; esperaSeg: number } | { tipo: 'dead_letter' };

export type OpcoesDeTentativa = {
  /** Segundos pedidos pelo provedor (`Retry-After`), se houver. */
  retryAfterSeg?: number;
  /** Sorteio em [0, 1), trocado nos testes. */
  aleatorio?: () => number;
  escada?: readonly number[];
};

/**
 * Decide a próxima tentativa depois de uma falha transitória.
 *
 * @param tentativa - Número da tentativa que falhou (1 na primeira).
 * @param agora - Momento da falha.
 */
export function proximaTentativa(tentativa: number, agora: Date, opcoes: OpcoesDeTentativa = {}): DecisaoDeTentativa {
  const escada = opcoes.escada ?? ESCADA_SEGUNDOS;
  const degrau = escada[Math.max(tentativa, 1) - 1];
  if (degrau === undefined) return { tipo: 'dead_letter' };
  const sorteio = (opcoes.aleatorio ?? Math.random)();
  const variado = Math.round(degrau * (1 + VARIACAO * (2 * sorteio - 1)));
  const pedido = Math.min(Math.max(opcoes.retryAfterSeg ?? 0, 0), RETRY_AFTER_MAXIMO_SEG);
  const esperaSeg = Math.max(variado, pedido);
  return { tipo: 'repetir', em: new Date(agora.getTime() + esperaSeg * 1000), esperaSeg };
}

/**
 * Lê o cabeçalho `Retry-After` (RFC 9110): segundos inteiros ou data HTTP.
 * Valor ausente, inválido ou no passado devolve `undefined`.
 */
export function lerRetryAfter(valor: string | null | undefined, agora: Date): number | undefined {
  if (!valor) return undefined;
  const texto = valor.trim();
  if (/^\d+$/.test(texto)) return Number(texto);
  const data = Date.parse(texto);
  if (Number.isNaN(data)) return undefined;
  const seg = Math.ceil((data - agora.getTime()) / 1000);
  return seg > 0 ? seg : undefined;
}

/**
 * Classificação genérica de uma resposta HTTP de falha: 408, 429 e 5xx são
 * transitórias; o resto é definitivo. O adaptador refina com o código do
 * provedor (por exemplo, o 409 de requisição idempotente concorrente).
 */
export function falhaTransitoria(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}
