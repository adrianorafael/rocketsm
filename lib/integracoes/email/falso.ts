/**
 * Provedor de e-mail em memória, para testes (spec 0005 RF-S13). Guarda o que
 * recebeu, devolve o mesmo id para a mesma chave de idempotência (como o
 * Resend nas 24 h da chave) e responde com a fila de resultados programada.
 */
import type { MensagemEmail, ProvedorEmail, ResultadoEnvioEmail } from './tipos';

export type ProvedorEmailFalso = ProvedorEmail & {
  /** Toda chamada recebida, na ordem, inclusive as que falharam. */
  readonly chamadas: Array<{ mensagem: MensagemEmail; chave: string }>;
  /** Mensagens que o provedor aceitou, uma por chave. */
  readonly entregues: Map<string, MensagemEmail>;
  /** Próximas respostas; vazia, aceita. */
  programar(...resultados: Array<Extract<ResultadoEnvioEmail, { tipo: 'falha' }> | 'lancar'>): void;
};

/**
 * Cria o dublê de e-mail.
 *
 * @returns Provedor em memória; `programar` enfileira falhas ou `lancar`
 * (exceção, para provar que o caso de uso sobrevive a um adaptador com defeito).
 */
export function criarProvedorEmailFalso(): ProvedorEmailFalso {
  const chamadas: Array<{ mensagem: MensagemEmail; chave: string }> = [];
  const entregues = new Map<string, MensagemEmail>();
  const fila: Array<Extract<ResultadoEnvioEmail, { tipo: 'falha' }> | 'lancar'> = [];
  return {
    nome: 'falso',
    chamadas,
    entregues,
    programar: (...r) => { fila.push(...r); },
    async enviar(mensagem, chave) {
      chamadas.push({ mensagem, chave });
      const proximo = fila.shift();
      if (proximo === 'lancar') throw new Error('falha programada');
      if (proximo) return proximo;
      if (!entregues.has(chave)) entregues.set(chave, mensagem);
      return { tipo: 'enviado', idExterno: `falso-${[...entregues.keys()].indexOf(chave) + 1}` };
    },
  };
}
