/**
 * IP do cliente para limite de taxa e auditoria (CTRL-009, CTRL-029).
 *
 * Fonte: https://vercel.com/docs/headers/request-headers (lida em 2026-12-05).
 * A Vercel sobrescreve `x-forwarded-for` "to prevent IP spoofing";
 * `x-vercel-forwarded-for` é idêntico e não é trocado por um proxy na frente;
 * `x-real-ip` também é idêntico. Lemos nessa ordem e aceitamos só um endereço
 * IPv4 ou IPv6 válido (net.isIP); qualquer outra coisa vira null. Fora da
 * Vercel (máquina local) os cabeçalhos podem vir do próprio cliente: o limite
 * por IP só vale como proteção na Vercel (spec 0003, "a verificar" no preview).
 */
import { isIP } from 'node:net';

const CABECALHOS = ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'] as const;

/** O mínimo de `Headers` que esta função lê. */
export type LeitorDeCabecalhos = { get(nome: string): string | null };

/**
 * Lê o IP do cliente.
 *
 * @param cabecalhos - Cabeçalhos da requisição (Request.headers ou headers() do Next).
 * @returns O primeiro endereço válido, ou null.
 */
export function ipDoCliente(cabecalhos: LeitorDeCabecalhos): string | null {
  for (const nome of CABECALHOS) {
    const primeiro = cabecalhos.get(nome)?.split(',')[0]?.trim();
    if (primeiro && isIP(primeiro) !== 0) return primeiro;
  }
  return null;
}

/** Valor usado na chave de limite quando o IP não veio: todos dividem o mesmo balde. */
export const IP_DESCONHECIDO = 'desconhecido';
