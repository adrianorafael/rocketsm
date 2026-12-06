/**
 * Porta de saída para Slack e Teams (spec 0005 RF-S14). Nesta spec só a
 * interface e a implementação falsa: nenhuma chamada real, e o despacho conta
 * as linhas desses canais como `sem_destino` até a spec das integrações de
 * chat definir o destino (canal ou webhook) e a cifragem do segredo.
 */
export type CanalDeChat = 'slack' | 'teams';

export type ResultadoEnvioChat = { tipo: 'enviado'; idExterno: string } | { tipo: 'falha'; transitoria: boolean; codigo: string };

export interface ProvedorChat {
  readonly canal: CanalDeChat;
  enviar(destino: string, mensagem: { texto: string }, sinal?: AbortSignal): Promise<ResultadoEnvioChat>;
}
