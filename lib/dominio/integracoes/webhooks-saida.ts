/**
 * Webhooks de saída (spec 0014, RF-X03 a RF-X08; 07-integracoes/saida,
 * seção 5; RN-595 a RN-598, CTRL-017, CTRL-019): a lista fechada de
 * eventos, a forma do corpo e dos cabeçalhos, a base da assinatura, a
 * classificação da resposta e a escada de novas tentativas.
 *
 * O HMAC é calculado fora do domínio (lib/seguranca/assinatura-webhook.ts):
 * aqui só a base `v1:<timestamp>:<corpo>` e o cabeçalho com uma ou duas
 * assinaturas. Domínio puro (SD-005).
 */

/** Eventos do catálogo de webhooks (seção 5.1). Não existe evento de nota privada (RN-580). */
export const EVENTOS_DE_WEBHOOK = [
  'incidente.criado', 'incidente.atualizado', 'incidente.resolvido', 'incidente.fechado',
  'nota_publica.criada', 'requisicao.criada', 'item_requisicao.atualizado',
  'aprovacao.decidida', 'mudanca.agendada', 'mudanca.fechada',
] as const;
export type EventoDeWebhook = (typeof EVENTOS_DE_WEBHOOK)[number];

/** Tipos de registro que o filtro da assinatura aceita (`tarefas.tipo`). */
export const TIPOS_DE_REGISTRO_DO_WEBHOOK = [
  'requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente',
  'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca',
] as const;

/** RN-596: 1 min, 5 min, 30 min, 2 h, 6 h, 12 h e 24 h; depois, `dead_letter`. */
export const ESCADA_DO_WEBHOOK_SEGUNDOS: readonly number[] = [60, 300, 1800, 7200, 21_600, 43_200, 86_400];

/** Prefixo do segredo gerado pelo servidor; 32 bytes em base64url vêm depois. */
export const PREFIXO_DO_SEGREDO = 'whsec_';

/** Formato do segredo: prefixo e 43 caracteres base64url (32 bytes). */
export function segredoValido(segredo: string): boolean {
  return /^whsec_[A-Za-z0-9_-]{43}$/.test(segredo);
}

/**
 * O AAD do segredo do webhook (ADR 0023): o identificador gerado na
 * criação, nunca o id da linha (divergência 4). O segredo anterior foi
 * movido sem recifrar e continua com este mesmo AAD.
 */
export function aadDoSegredoDoWebhook(identificador: string): string {
  return `webhooks_saida:segredo_cifrado:${identificador}`;
}

/** Os quatro últimos caracteres exibidos ("Segredo terminado em 9F2A", RF-341). */
export function finalDoSegredo(segredo: string): string {
  return segredo.slice(-4);
}

/** O que a entrega carrega, montado do que o banco reservou. */
export type DadosDaEntrega = {
  idEvento: string;
  evento: string;
  /** Data do evento em ISO 8601. */
  ocorridoEm: string;
  /** Host da instalação (`servicos.acme.com.br`). */
  instalacao: string;
  /** Projeção pública do banco (`privado.carga_webhook`) mais a URL do registro. */
  dados: Record<string, unknown>;
};

/** O corpo JSON, com as chaves na ordem da seção 5.1. */
export function corpoDaEntrega(d: DadosDaEntrega): string {
  return JSON.stringify({ id_evento: d.idEvento, tipo: d.evento, ocorrido_em: d.ocorridoEm, instalacao: d.instalacao, dados: d.dados });
}

/** A base da assinatura: `v1:` + timestamp + `:` + corpo bruto. */
export function baseDaAssinatura(timestamp: number, corpo: string): string {
  return `v1:${timestamp}:${corpo}`;
}

/** O cabeçalho com a assinatura vigente e, na rotação, a anterior (CTRL-019). */
export function cabecalhoDaAssinatura(vigenteHex: string, anteriorHex?: string): string {
  return anteriorHex ? `v1=${vigenteHex},v1=${anteriorHex}` : `v1=${vigenteHex}`;
}

/** Os cabeçalhos da requisição (seção 5.1). */
export function cabecalhosDaEntrega(
  d: Pick<DadosDaEntrega, 'idEvento' | 'evento'>, tentativa: number, timestamp: number, assinatura: string,
): Record<string, string> {
  return {
    'content-type': 'application/json',
    'user-agent': 'FeedSM-Webhook/1.0',
    'x-feedsm-evento': d.evento,
    'x-feedsm-id-evento': d.idEvento,
    'x-feedsm-tentativa': String(tentativa),
    'x-feedsm-timestamp': String(timestamp),
    'x-feedsm-assinatura': assinatura,
  };
}

/** Resultado de uma tentativa, do ponto de vista da fila. */
export type DesfechoDaEntrega = 'entregue' | 'transitoria' | 'definitiva';

/**
 * RN-596: 2xx entrega; 408, 429 e 5xx repetem; o resto (3xx, que não é
 * seguido, e 4xx) é definitivo.
 */
export function desfechoDoStatus(status: number): DesfechoDaEntrega {
  if (status >= 200 && status <= 299) return 'entregue';
  if (status === 408 || status === 429 || status >= 500) return 'transitoria';
  return 'definitiva';
}

/** Falhas sem resposta HTTP do envio conferido (lib/integracoes/http/saida.ts). */
export type FalhaDeRede = 'destino_nao_publico' | 'dns' | 'tempo' | 'rede';

/** RN-595 e divergência 5: destino não público é definitivo; DNS, tempo e rede repetem. */
export function desfechoDaFalha(falha: FalhaDeRede): DesfechoDaEntrega {
  return falha === 'destino_nao_publico' ? 'definitiva' : 'transitoria';
}
