/**
 * Editor de nota do console (spec 0023, RF-Q20): os dois destinos, o texto do
 * botão e quando a resposta ao solicitante fica desabilitada (RN-011). Domínio
 * puro, sem Zod (a tela importa).
 */
export const DESTINOS_DA_NOTA = ['privada', 'publica'] as const;
export type DestinoDaNota = (typeof DESTINOS_DA_NOTA)[number];

/**
 * Texto do botão de envio.
 *
 * @example textoDoBotao('publica', 'Carla Mendes', 1) // "Enviar resposta para Carla Mendes e 1 pessoa em cópia"
 */
export function textoDoBotao(destino: DestinoDaNota, solicitante: string | null, emCopia: number): string {
  if (destino === 'privada') return 'Salvar nota privada';
  const para = solicitante ?? 'o solicitante';
  if (emCopia <= 0) return `Enviar resposta para ${para}`;
  return `Enviar resposta para ${para} e ${emCopia} ${emCopia === 1 ? 'pessoa' : 'pessoas'} em cópia`;
}

/** Aviso de quem vai ler, abaixo do campo. */
export function avisoDoDestino(destino: DestinoDaNota): string {
  return destino === 'privada'
    ? 'Só quem atende o registro vê esta nota. O solicitante não recebe.'
    : 'O solicitante e as pessoas em cópia recebem esta resposta e a veem no portal.';
}

/** A resposta ao solicitante fica desabilitada em registro encerrado (RN-011). */
export function respostaDisponivel(terminal: boolean): boolean {
  return !terminal;
}
