/**
 * Etapa `fatores` do tique (spec 0021, RF-D25): regrava o relógio do conjunto
 * de fatores de quem o gatilho em `auth.mfa_factors` não marcou, consolida as
 * marcas de troca de senha e manda o e-mail de texto fixo pela janela de 10
 * minutos. Tudo no banco, numa transação por função, sem chamada externa: a
 * etapa só repassa o lote e soma as contagens. Roda sempre, com ou sem os
 * gatilhos; o e-mail entra em `fila_envios` e sai na etapa `envios`.
 */
import type { RepositorioFatores } from '@/lib/dados/contas';

export type DependenciasFatores = { fatores: RepositorioFatores };

/** Lote de pessoas por função em cada passada. */
export const LOTE_DOS_FATORES = 100;

/**
 * Uma passada: primeiro os fatores, depois as senhas.
 *
 * @returns As contagens das duas funções e o total de avisos como itens.
 */
export async function processarFatores(dep: DependenciasFatores, opcoes: { lote?: number } = {}) {
  const lote = opcoes.lote ?? LOTE_DOS_FATORES;
  const f = await dep.fatores.conferirFatoresConhecidos(lote);
  const s = await dep.fatores.avisarTrocasDeSenha(lote);
  return {
    itens: f.regravadas + f.avisadas + s.consolidadas + s.avisadas,
    contagem: {
      fatores_regravados: f.regravadas, fatores_avisados: f.avisadas, fatores_adiados: f.adiadas,
      senhas_consolidadas: s.consolidadas, senhas_avisadas: s.avisadas, senhas_adiadas: s.adiadas,
    },
  };
}
