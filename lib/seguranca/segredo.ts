/**
 * Comparação de segredo compartilhado em tempo constante (spec 0005 RF-S11,
 * CTRL-034). Os dois lados passam por SHA-256 antes de `timingSafeEqual`:
 * os resumos têm sempre 32 bytes, então nem o tamanho do segredo vaza pelo
 * tempo de resposta, e `timingSafeEqual` nunca lança por tamanho diferente.
 */
import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

function resumo(texto: string): Buffer {
  return createHash('sha256').update(texto, 'utf8').digest();
}

/**
 * Confere o segredo recebido contra o configurado.
 *
 * @param recebido - O que chegou na requisição (pode faltar).
 * @param esperado - O valor configurado. Ausente ou vazio, nada confere (falha fechada).
 * @returns `true` só quando os dois existem e são iguais.
 */
export function segredoConfere(recebido: string | null | undefined, esperado: string | null | undefined): boolean {
  if (!esperado) return false;
  return timingSafeEqual(resumo(recebido ?? ''), resumo(esperado));
}

/**
 * Extrai o token de `Authorization: Bearer <token>`.
 *
 * @returns O token, ou `null` quando o cabeçalho falta ou tem outro esquema.
 */
export function tokenBearer(cabecalho: string | null | undefined): string | null {
  const m = /^Bearer[ ]+(\S+)\s*$/i.exec(cabecalho ?? '');
  return m?.[1] ?? null;
}
