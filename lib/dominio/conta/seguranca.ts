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

/** O fuso usado quando a pessoa não escolheu um ou o gravado não vale. */
export const FUSO_DA_CONTA = 'America/Sao_Paulo';

/** Data e hora no fuso da pessoa; fuso desconhecido cai no de reserva. */
export function dataEHora(iso: string, fuso: string | null): string {
  const formatar = (timeZone: string) => new Intl.DateTimeFormat('pt-BR', {
    timeZone, hourCycle: 'h23', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
  try {
    return formatar(fuso ?? FUSO_DA_CONTA);
  } catch {
    return formatar(FUSO_DA_CONTA);
  }
}

export const SITUACOES_DO_ACESSO = { atual: 'Esta sessão', aberta: 'Aberta', encerrada: 'Encerrada' } as const;

/** "Navegador no sistema"; sessão sem registro do FeedSM não tem nenhum dos dois. */
export function descricaoDoAcesso(a: { navegador: string | null; sistema: string | null }): string {
  if (a.navegador === null && a.sistema === null) return 'Acesso sem detalhe';
  return `${a.navegador ?? 'Outro'} no ${a.sistema ?? 'Outro'}`;
}

/** Nome do aplicativo na lista de dois ou mais (E2): pela antiguidade. */
export function rotuloDoAplicativo(posicao: number, total: number): string {
  if (posicao === 0) return 'Mais antigo';
  if (posicao === total - 1) return 'Mais novo';
  return `Aplicativo ${posicao + 1}`;
}

/** Título do bloco com dois ou mais aplicativos (E2 e G0030-18). */
export function tituloDosAplicativos(total: number): string {
  return total === 2 ? 'Há dois aplicativos' : `Há ${total} aplicativos`;
}

/** Com dois, "antigo" e "novo" (texto da E2); com mais, o rótulo pela antiguidade. */
export function rotuloDeRemover(posicao: number, total: number): string {
  if (total === 2) return `Remover o aplicativo ${posicao === 0 ? 'antigo' : 'novo'}`;
  return `Remover o ${rotuloDoAplicativo(posicao, total).toLowerCase().replace(/^mais /, 'aplicativo mais ')}`;
}
