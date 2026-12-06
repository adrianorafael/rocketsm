/**
 * Porta de saída de e-mail (spec 0005 RF-S13, ADR 0019).
 *
 * O caso de uso fala só com esta interface; o adaptador traduz para a API do
 * provedor. Nenhum adaptador registra destino, assunto ou corpo em log
 * (SD-080); o código de falha também não carrega esses dados.
 */

export type MensagemEmail = {
  para: string;
  assunto: string;
  /** Texto simples (o domínio não monta HTML nesta spec). */
  texto: string;
};

export type ResultadoEnvioEmail =
  | { tipo: 'enviado'; idExterno: string }
  /** `codigo` curto e sem dado pessoal, gravado em `fila_envios.ultimo_erro`. */
  | { tipo: 'falha'; transitoria: boolean; codigo: string; retryAfterSeg?: number };

export interface ProvedorEmail {
  readonly nome: string;
  /**
   * Envia uma mensagem. A mesma `chaveIdempotencia` em toda tentativa da mesma
   * linha impede envio duplicado no provedor que a suporta (RF-S08).
   * Nunca lança: erro de rede ou tempo esgotado viram falha transitória.
   */
  enviar(mensagem: MensagemEmail, chaveIdempotencia: string, sinal?: AbortSignal): Promise<ResultadoEnvioEmail>;
}
