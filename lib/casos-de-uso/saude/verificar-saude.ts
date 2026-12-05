/**
 * Caso de uso da verificação de saúde (SD-087, REV-027, RNF-087).
 *
 * Lê `public.saude()` com tempo limite e devolve só o estado público. Nunca
 * lança: falha de banco, tempo esgotado ou defeito viram `falha`, com o motivo
 * separado para a porta registrar no log (o motivo não vai na resposta).
 */
import type { ContextoExecucao } from '@/lib/casos-de-uso/contexto';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { estadoDaSaude, LIMITE_DA_VERIFICACAO_MS, type EstadoDeSaude } from '@/lib/dominio/saude';

export type ResultadoDaSaude =
  | { estado: 'ok' }
  | { estado: 'falha'; motivo: 'banco_indisponivel' | 'banco_sem_resposta' | 'defeito'; erro?: unknown };

/**
 * Verifica a saúde da instalação.
 *
 * @param contexto - Contexto com `dados.saude.ler`.
 * @param limiteMs - Tempo limite total; padrão de 250 ms (SD-087).
 * @returns `ok` quando o banco respondeu com `banco_ok` verdadeiro; senão
 *   `falha` com o motivo.
 */
export async function verificarSaude(
  contexto: { dados: Pick<ContextoExecucao['dados'], 'saude'> },
  limiteMs: number = LIMITE_DA_VERIFICACAO_MS,
): Promise<ResultadoDaSaude> {
  try {
    const leitura = await contexto.dados.saude.ler(AbortSignal.timeout(limiteMs));
    const estado: EstadoDeSaude = estadoDaSaude(leitura);
    return estado === 'ok' ? { estado } : { estado, motivo: 'banco_sem_resposta' };
  } catch (erro) {
    if (erro instanceof FalhaDeDependencia) return { estado: 'falha', motivo: 'banco_indisponivel', erro };
    return { estado: 'falha', motivo: 'defeito', erro };
  }
}
