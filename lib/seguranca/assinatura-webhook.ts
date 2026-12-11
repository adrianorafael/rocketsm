/**
 * Segredo e assinatura dos webhooks de saída (spec 0014, RF-X03, RF-X05,
 * RF-X07; CTRL-017, CTRL-019). O segredo é `whsec_` mais 32 bytes do CSPRNG
 * do Node em base64url; a assinatura é `hex(HMAC-SHA256(segredo, base))`,
 * com a base `v1:<timestamp>:<corpo>` de lib/dominio/integracoes/webhooks-saida.ts.
 * O segredo em claro existe só na memória do servidor: na criação e na
 * troca (devolvido uma vez) e na entrega (decifrado por lib/cifragem.ts).
 */
import 'server-only';
import { createHmac, randomBytes } from 'node:crypto';
import { PREFIXO_DO_SEGREDO } from '@/lib/dominio/integracoes/webhooks-saida';

/** Um segredo novo: `whsec_` e 43 caracteres base64url. */
export function gerarSegredoDeWebhook(bytes: (n: number) => Uint8Array = (n) => randomBytes(n)): string {
  return PREFIXO_DO_SEGREDO + Buffer.from(bytes(32)).toString('base64url');
}

/** `hex(HMAC-SHA256(segredo, base))`; o segredo entra inteiro, com o prefixo. */
export function assinarWebhook(segredo: string, base: string): string {
  return createHmac('sha256', segredo).update(base, 'utf8').digest('hex');
}
