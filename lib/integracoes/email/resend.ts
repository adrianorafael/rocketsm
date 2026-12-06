/**
 * Adaptador do Resend (spec 0005 RF-S13). Só existe quando a chave e o
 * remetente estão configurados; sem eles o caso de uso não chama a rede.
 *
 * Conferido na documentação oficial do Resend (resend.com/docs, dezembro de
 * 2026):
 * - `POST https://api.resend.com/emails` com `Authorization: Bearer <chave>`;
 * - corpo JSON com `from`, `to`, `subject` e `text`; resposta `{ "id": ... }`;
 * - cabeçalho `Idempotency-Key` de até 256 caracteres, válido por 24 h;
 * - erros com `{ statusCode, name, message }`: 400, 401, 403 e 422 são de
 *   validação, chave ou domínio (definitivos); 429 é limite de taxa ou cota;
 *   409 `concurrent_idempotent_requests` é a mesma chave ainda em curso
 *   (transitório) e 409 `invalid_idempotent_request` é a chave reutilizada com
 *   outro corpo (definitivo); 500 e 503 são do provedor.
 *
 * A verificar: o nome dos cabeçalhos de limite de taxa (a página de erros
 * manda lê-los sem nomeá-los); aqui se lê `Retry-After`, se vier.
 *
 * O código de falha leva só o status e o `name` do erro: `message` pode
 * repetir o destinatário e não vai para log nem para a fila.
 */
import { falhaTransitoria, lerRetryAfter } from '@/lib/dominio/filas/atraso';
import type { ProvedorEmail, ResultadoEnvioEmail } from './tipos';

export const ENDERECO_RESEND = 'https://api.resend.com/emails';
const TAMANHO_MAXIMO_DA_CHAVE = 256;

export type ConfigResend = {
  chaveApi: string;
  /** `Nome <endereco@dominio>` ou só o endereço, de domínio verificado no Resend. */
  remetente: string;
  /** Trocado nos testes; padrão, o `fetch` global. */
  fetch?: typeof fetch;
  agora?: () => Date;
};

function nomeDoErro(corpo: unknown): string {
  if (corpo && typeof corpo === 'object' && 'name' in corpo && typeof corpo.name === 'string') {
    return corpo.name.replace(/[^a-z0-9_]/gi, '').slice(0, 60);
  }
  return 'sem_nome';
}

/**
 * Cria o adaptador do Resend.
 *
 * @param config - Chave, remetente e, nos testes, `fetch` e relógio.
 * @returns Provedor cujo `enviar` nunca lança: rede e tempo esgotado viram
 * falha transitória.
 */
export function criarProvedorResend(config: ConfigResend): ProvedorEmail {
  const chamar = config.fetch ?? fetch;
  const agora = config.agora ?? (() => new Date());
  return {
    nome: 'resend',
    async enviar(mensagem, chaveIdempotencia, sinal): Promise<ResultadoEnvioEmail> {
      let resposta: Response;
      try {
        resposta = await chamar(ENDERECO_RESEND, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.chaveApi}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': chaveIdempotencia.slice(0, TAMANHO_MAXIMO_DA_CHAVE),
          },
          body: JSON.stringify({ from: config.remetente, to: [mensagem.para], subject: mensagem.assunto, text: mensagem.texto }),
          signal: sinal,
        });
      } catch (erro) {
        const tempo = erro instanceof Error && (erro.name === 'TimeoutError' || erro.name === 'AbortError');
        return { tipo: 'falha', transitoria: true, codigo: tempo ? 'resend:tempo_esgotado' : 'resend:rede' };
      }
      const corpo: unknown = await resposta.json().catch(() => null);
      if (resposta.ok) {
        const id = corpo && typeof corpo === 'object' && 'id' in corpo && typeof corpo.id === 'string' ? corpo.id : '';
        return id
          ? { tipo: 'enviado', idExterno: id }
          : { tipo: 'falha', transitoria: false, codigo: `resend:${resposta.status}:sem_id` };
      }
      const nome = nomeDoErro(corpo);
      const transitoria = falhaTransitoria(resposta.status)
        || (resposta.status === 409 && nome === 'concurrent_idempotent_requests');
      const retryAfterSeg = lerRetryAfter(resposta.headers.get('retry-after'), agora());
      return {
        tipo: 'falha', transitoria, codigo: `resend:${resposta.status}:${nome}`,
        ...(retryAfterSeg === undefined ? {} : { retryAfterSeg }),
      };
    },
  };
}
