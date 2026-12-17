/**
 * Reautenticação recente e fator estabelecido (spec 0021, RF-D20 e RF-D23).
 *
 * Duas portas com o SQL, provadas pelas mesmas fixtures
 * (`tests/fixtures/reautenticacao-casos.json`, lidas por
 * `tests/unit/reautenticacao-paridade.test.ts` e por
 * `qa/banco/administracao-telas.sql` TAD07): `reautenticacaoRecente` e
 * `privado.reautenticacao_recente_em`, `motivoDoFator` e
 * `privado.motivo_do_fator_em` (migração 20261220100100). Mudar uma exige
 * mudar a outra.
 *
 * Módulo sem Zod: a tela (Client Component) pode importar estas funções sem
 * levar o Zod ao navegador, que a CSP sem `unsafe-eval` recusaria.
 */

/** Janela do código do segundo fator no banco (600 s). */
export const PRAZO_DA_REAUTENTICACAO_SEGUNDOS = 10 * 60;

/**
 * Margem da Server Action (R0021-23): a pré-conferência usa 540 s, para a
 * ação que confere perto do fim da janela chegar ao banco ainda dentro dela.
 */
export const MARGEM_DA_ACAO_SEGUNDOS = 60;

/** Tolerância para o horário à frente do relógio (60 s, a mesma do JWT). */
export const TOLERANCIA_A_FRENTE_SEGUNDOS = 60;

/** Quanto o conjunto de fatores precisa ficar sem mudança (24 horas, P-325). */
export const PRAZO_DO_FATOR_SEGUNDOS = 24 * 60 * 60;

/** Motivo do fator de quem pede, na ordem em que a guarda confere. */
export type MotivoDoFator = 'sem_fator' | 'mais_de_um' | 'recente' | 'estabelecido';

function objeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/**
 * Verdadeiro só se o `amr` é um array com algum objeto de método `totp` e
 * horário numérico entre `agora - janela` e `agora + 60 s`. Array só de
 * nomes (RFC 8176), objeto sem horário, horário em texto, `mfa/totp` ou
 * qualquer outro formato dão falso (falha fechada).
 *
 * @param amr - O claim `amr` do JWT, cru.
 * @param agoraSegundos - Agora, em segundos desde 1970.
 * @param janelaSegundos - A janela; o banco usa 600 s e a Server Action, 540 s.
 * @returns Se a sessão confirmou o código do segundo fator há pouco.
 */
export function reautenticacaoRecente(
  amr: unknown,
  agoraSegundos: number,
  janelaSegundos: number = PRAZO_DA_REAUTENTICACAO_SEGUNDOS,
): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some(
    (e) =>
      objeto(e) &&
      e.method === 'totp' &&
      typeof e.timestamp === 'number' &&
      Number.isFinite(e.timestamp) &&
      e.timestamp >= agoraSegundos - janelaSegundos &&
      e.timestamp <= agoraSegundos + TOLERANCIA_A_FRENTE_SEGUNDOS,
  );
}

/**
 * O motivo do fator sobre a lista crua dos fatores de quem pede (todos, de
 * qualquer tipo e situação; R0021-36) e o relógio do conjunto: `sem_fator`
 * (nenhum TOTP verificado), `mais_de_um` (um TOTP verificado e outro item
 * qualquer), `recente` (um só, com o relógio nulo ou de menos de 24 horas)
 * ou `estabelecido`. Formato inesperado dá `sem_fator`.
 *
 * @param fatores - A lista crua (`listFactors().all`), com `factor_type` e `status`.
 * @param relogioSegundos - O relógio do conjunto, em segundos desde 1970, ou null.
 * @param agoraSegundos - Agora, em segundos desde 1970.
 * @returns O motivo.
 */
export function motivoDoFator(fatores: unknown, relogioSegundos: number | null, agoraSegundos: number): MotivoDoFator {
  if (!Array.isArray(fatores)) return 'sem_fator';
  let totpVerificados = 0;
  for (const f of fatores) {
    if (!objeto(f) || typeof f.factor_type !== 'string' || typeof f.status !== 'string') return 'sem_fator';
    if (f.factor_type === 'totp' && f.status === 'verified') totpVerificados += 1;
  }
  if (totpVerificados === 0) return 'sem_fator';
  if (fatores.length > 1) return 'mais_de_um';
  if (relogioSegundos === null || relogioSegundos > agoraSegundos - PRAZO_DO_FATOR_SEGUNDOS) return 'recente';
  return 'estabelecido';
}
