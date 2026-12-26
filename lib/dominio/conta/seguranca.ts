/**
 * Textos e estado do segundo fator na tela "Segurança da conta" (TELA-026,
 * spec 0030, RF-CP21 a RF-CP23 e Emenda E2; G0030-18). Domínio puro, sem
 * Zod: a tela importa daqui.
 */

export const MENSAGENS_DA_CONTA = {
  naoConferido: 'Não foi possível conferir agora. Tente de novo em alguns minutos.',
  confirmeQueEVoce: 'Confirme que é você para continuar.',
  senhaAtualIncorreta: 'A senha atual não confere.',
  muitasTentativasDeSenha: 'Muitas tentativas. Tente de novo em 15 minutos.', // scan-secrets:allow (texto da tela)
  estadoMudou: 'Os aplicativos da sua conta mudaram. Recarregue a página.',
  mfaObrigatorio: 'A verificação em duas etapas é obrigatória para o seu papel.',
  naoRemovido: 'Não foi possível remover o aplicativo. Tente de novo.',
  antigoNaoSaiu: 'O aplicativo novo foi cadastrado, mas o antigo não saiu. Remova o antigo abaixo.',
  semRegistro: 'Não foi possível registrar a troca no histórico.',
} as const;

export type AplicativoDaConta = { posicao: number; ativadoEm: string };

export type EstadoDoSegundoFator =
  | { tipo: 'indisponivel' }
  | { tipo: 'sem_fator' }
  | { tipo: 'um'; ativadoEm: string; incompleto: boolean }
  /** Dois ou mais (qualquer origem): a tela lista, do mais antigo ao mais novo. */
  | { tipo: 'varios'; aplicativos: AplicativoDaConta[] };

/** Do mais antigo ao mais novo: a `posicao` é o que a tela manda, nunca o id do fator. */
export function porAntiguidade<T extends { criadoEm: string }>(fatores: readonly T[]): T[] {
  return [...fatores].sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
}

export function estadoDoSegundoFator(
  verificados: readonly { criadoEm: string }[],
  naoVerificados: number,
): EstadoDoSegundoFator {
  const ordem = porAntiguidade(verificados);
  const [unico, ...resto] = ordem;
  if (!unico) return { tipo: 'sem_fator' };
  if (resto.length === 0) return { tipo: 'um', ativadoEm: unico.criadoEm, incompleto: naoVerificados > 0 };
  return { tipo: 'varios', aplicativos: ordem.map((f, posicao) => ({ posicao, ativadoEm: f.criadoEm })) };
}
