/**
 * IP do cliente para limite de taxa e auditoria (CTRL-009, CTRL-029).
 *
 * Fonte: https://vercel.com/docs/headers/request-headers (lida em 2026-12-05).
 * A Vercel sobrescreve `x-forwarded-for` "to prevent IP spoofing";
 * `x-vercel-forwarded-for` é idêntico e não é trocado por um proxy na frente;
 * `x-real-ip` também é idêntico. Lemos nessa ordem e aceitamos só um endereço
 * IPv4 ou IPv6 válido (net.isIP) e sem zona; qualquer outra coisa vira
 * null. O endereço com zona (`fe80::1%eth0`) passa no `net.isIP`, mas o
 * `::inet` do Postgres o recusa com 22P02, e a API e o webhook respondiam
 * 500: é recusado e conta como sem IP (spec 0022, RF-J15; R0210c-07). Fora da
 * Vercel (máquina local, outro provedor, um proxy na frente que não
 * sobrescreve os três) os cabeçalhos podem vir do próprio cliente: quem
 * chama troca de chave a cada tentativa (burla o limite por IP) ou usa o IP
 * de outra pessoa (bloqueio direcionado). O limite por IP só vale como
 * proteção na Vercel (spec 0003, "a verificar" no preview; revisão da spec
 * 0019, achado 3); o limite por e-mail e o do segundo fator não dependem dele.
 *
 * Sem IP conhecido (null), nenhum limite por IP se aplica e quem chama
 * registra o fato no log (`ip_desconhecido`): o antigo balde comum
 * `desconhecido` deixava qualquer um bloquear todos (spec 0022, RF-J04 e
 * RF-J09; PEND-220). Toda chave de limite por IP sai de `chaveDoIp`.
 */
import { isIP } from 'node:net';

const CABECALHOS = ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'] as const;

/** O mínimo de `Headers` que esta função lê. */
export type LeitorDeCabecalhos = { get(nome: string): string | null };

/**
 * Lê o IP do cliente.
 *
 * @param cabecalhos - Cabeçalhos da requisição (Request.headers ou headers() do Next).
 * @returns O primeiro endereço válido e sem zona, ou null.
 */
export function ipDoCliente(cabecalhos: LeitorDeCabecalhos): string | null {
  for (const nome of CABECALHOS) {
    const primeiro = cabecalhos.get(nome)?.split(',')[0]?.trim();
    if (primeiro && !primeiro.includes('%') && isIP(primeiro) !== 0) return primeiro;
  }
  return null;
}

/**
 * Chave do limite por IP (revisão da spec 0019, achado 3): o IPv4 inteiro;
 * o IPv6 pelo prefixo /64 (`2001:db8:0:1::/64`), porque quem tem um /64 troca
 * de endereço a cada tentativa e nunca encheria o balde de um endereço só. O
 * IPv4 dentro do IPv6 (`::ffff:203.0.113.7`) conta como o IPv4. A zona
 * (`%eth0`) é descartada.
 *
 * @param ip - Endereço já conferido por `ipDoCliente`.
 * @returns A chave; texto que não é IP volta como veio, em minúsculas.
 */
export function chaveDoIp(ip: string): string {
  const semZona = ip.trim().split('%')[0]!;
  if (isIP(semZona) === 4) return semZona;
  if (isIP(semZona) !== 6) return semZona.toLowerCase();
  const grupos = gruposDoIpv6(semZona.toLowerCase());
  /* v8 ignore next -- defesa: um IPv6 que passou no isIP sempre tem oito grupos */
  if (!grupos) return semZona.toLowerCase();
  // ::ffff:a.b.c.d (IPv4 mapeado): o IPv4.
  if (grupos.slice(0, 5).every((g) => g === 0) && grupos[5] === 0xffff) {
    const [a, b] = [grupos[6]!, grupos[7]!];
    return `${a >> 8}.${a & 0xff}.${b >> 8}.${b & 0xff}`;
  }
  return `${grupos.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64`;
}

/** Os oito grupos de 16 bits de um IPv6 válido (com `::` e IPv4 no fim), ou null. */
function gruposDoIpv6(ip: string): number[] | null {
  let texto = ip;
  const ipv4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(texto);
  if (ipv4) {
    const [a, b, c, d] = ipv4[1]!.split('.').map(Number) as [number, number, number, number];
    texto = `${texto.slice(0, ipv4.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [cabeca, cauda] = texto.split('::') as [string, string | undefined];
  const parte = (t: string | undefined) => (t ? t.split(':').map((g) => Number.parseInt(g, 16)) : []);
  const inicio = parte(cabeca);
  const fim = parte(cauda);
  const zeros = cauda === undefined ? 0 : 8 - inicio.length - fim.length;
  const grupos = [...inicio, ...Array<number>(Math.max(zeros, 0)).fill(0), ...fim];
  /* v8 ignore next -- defesa: a entrada já passou no isIP */
  return grupos.length === 8 && grupos.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? grupos : null;
}
