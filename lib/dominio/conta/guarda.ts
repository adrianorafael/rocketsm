/**
 * Guarda da conta (spec 0030, Emenda do G1, E3): o que se exige antes de
 * trocar a senha, trocar de aplicativo, descartar ou remover o segundo fator.
 * Sem fator verificado, segue. Com fator, exige `aal2` e o `totp` do `amr`
 * há até 540 s (a janela do banco menos a margem da ação), com ou sem MFA
 * exigido; não exige o fator estabelecido há 24 horas (spec 0021), que é
 * regra da administração. A lista de fatores que falha nunca chega aqui: quem
 * chama recusa antes. Domínio puro (SD-005), sem Zod.
 */
import type { NivelDeGarantia } from '@/lib/dominio/autenticacao';
import { MARGEM_DA_ACAO_SEGUNDOS, PRAZO_DA_REAUTENTICACAO_SEGUNDOS, reautenticacaoRecente } from '@/lib/dominio/reautenticacao';

export type DecisaoDaGuarda = 'seguir' | 'codigo';

/**
 * @param sessao - Nível e horário do `totp` do `amr` da sessão validada.
 * @param verificados - Quantos fatores verificados a lista do Auth trouxe.
 * @param agoraSegundos - Agora, em segundos desde 1970.
 * @returns `seguir`, ou `codigo` (abrir o diálogo "Confirme que é você").
 */
export function guardaDaConta(
  sessao: { aal: NivelDeGarantia; segundoFatorEm: number | null },
  verificados: number,
  agoraSegundos: number,
): DecisaoDaGuarda {
  if (verificados === 0) return 'seguir';
  if (sessao.aal !== 'aal2' || sessao.segundoFatorEm === null) return 'codigo';
  const amr = [{ method: 'totp', timestamp: sessao.segundoFatorEm }];
  const janela = PRAZO_DA_REAUTENTICACAO_SEGUNDOS - MARGEM_DA_ACAO_SEGUNDOS;
  return reautenticacaoRecente(amr, agoraSegundos, janela) ? 'seguir' : 'codigo';
}
