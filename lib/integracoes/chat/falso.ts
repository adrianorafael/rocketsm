/** Provedor de chat em memória, para testes (spec 0005 RF-S14). */
import type { CanalDeChat, ProvedorChat } from './tipos';

export type ProvedorChatFalso = ProvedorChat & { readonly enviados: Array<{ destino: string; texto: string }> };

/**
 * Cria o dublê de um canal de chat.
 *
 * @param canal - `slack` ou `teams`.
 * @returns Provedor que aceita tudo e guarda o que recebeu em `enviados`.
 */
export function criarProvedorChatFalso(canal: CanalDeChat): ProvedorChatFalso {
  const enviados: Array<{ destino: string; texto: string }> = [];
  return {
    canal,
    enviados,
    async enviar(destino, mensagem) {
      enviados.push({ destino, texto: mensagem.texto });
      return { tipo: 'enviado', idExterno: `${canal}-falso-${enviados.length}` };
    },
  };
}
