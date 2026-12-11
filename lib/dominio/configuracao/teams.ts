/**
 * Destino do canal do Teams por grupo (spec 0013, RF-W10; CTRL-016,
 * divergência 13): a conferência do cadastro que cabe sem rede. Só
 * `https`, sem usuário nem senha, sem `localhost` nem IP literal privado,
 * de loopback, de enlace local ou reservado (IPv4, IPv6 e IPv4 mapeado),
 * até 2.048 caracteres. A resolução do nome fica com o envio. O `URL` do
 * WHATWG normaliza o host antes da conferência (0x7f000001 vira 127.0.0.1).
 * Domínio puro (SD-005).
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DA_CONFIGURACAO as M } from './mensagens';
import { LIMITES_DA_CONFIGURACAO as L } from './tipos';

/** A URL conferida e os quatro últimos caracteres exibidos (RF-341). */
export type DestinoDoTeams = { url: string; final: string };

function octetos(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const n = m.slice(1).map(Number);
  return n.every((x) => x <= 255) ? n : null;
}

/** IPv4 fora da faixa pública: 0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4 e 240/4. */
export function ipv4Reservado([a, b, c]: readonly number[]): boolean {
  const x = a as number;
  const y = b as number;
  return x === 0 || x === 10 || x === 127 || x >= 224
    || (x === 100 && y >= 64 && y <= 127)
    || (x === 169 && y === 254)
    || (x === 172 && y >= 16 && y <= 31)
    || (x === 192 && y === 0 && (c === 0 || c === 2))
    || (x === 192 && y === 168)
    || (x === 198 && (y === 18 || y === 19))
    || (x === 198 && y === 51 && c === 100)
    || (x === 203 && y === 0 && c === 113);
}

/** Expande um IPv6 (sem colchetes) em oito grupos de 16 bits; nulo se malformado. */
export function gruposIpv6(host: string): number[] | null {
  let texto = host.toLowerCase();
  const ipv4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(texto);
  if (ipv4) {
    const o = octetos(ipv4[1] as string);
    if (!o) return null;
    texto = texto.slice(0, -(ipv4[1] as string).length)
      + `${((o[0] as number) * 256 + (o[1] as number)).toString(16)}:${((o[2] as number) * 256 + (o[3] as number)).toString(16)}`;
  }
  const partes = texto.split('::');
  if (partes.length > 2) return null;
  const lado = (s: string | undefined) => (s === undefined || s === '' ? [] : s.split(':'));
  const esquerda = lado(partes[0]);
  const direita = lado(partes[1]);
  const faltam = 8 - esquerda.length - direita.length;
  if ((partes.length === 1 && faltam !== 0) || (partes.length === 2 && faltam < 1)) return null;
  const todos = [...esquerda, ...Array<string>(partes.length === 2 ? faltam : 0).fill('0'), ...direita];
  if (todos.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return todos.map((g) => parseInt(g, 16));
}

/**
 * IPv6 fora da faixa pública: não especificado, loopback, IPv4 mapeado ou
 * traduzido com IPv4 reservado, único local (fc00::/7), enlace local
 * (fe80::/10), site local antigo (fec0::/10), multicast (ff00::/8) e
 * documentação (2001:db8::/32). Malformado conta como reservado.
 */
export function ipv6Reservado(host: string): boolean {
  const g = gruposIpv6(host);
  if (!g) return true;
  const [a, b] = g as [number, number];
  const zeros = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (zeros(8)) return true;
  if (zeros(7) && g[7] === 1) return true;
  const mapeado = zeros(5) && g[5] === 0xffff;
  const compativel = zeros(6);
  const traduzido = a === 0x64 && b === 0xff9b && g.slice(2, 6).every((x) => x === 0);
  if (mapeado || compativel || traduzido) {
    const v4 = [(g[6] as number) >> 8, (g[6] as number) & 0xff, (g[7] as number) >> 8, (g[7] as number) & 0xff];
    return ipv4Reservado(v4);
  }
  return (a & 0xfe00) === 0xfc00 || (a & 0xffc0) === 0xfe80 || (a & 0xffc0) === 0xfec0 || (a & 0xff00) === 0xff00
    || (a === 0x2001 && b === 0x0db8);
}

/** Confere a URL colada pelo administrador e separa os quatro últimos caracteres. */
export function conferirUrlDoTeams(bruta: string): Resultado<DestinoDoTeams> {
  const texto = bruta.trim();
  const recusa = falha(new ErroDeDominio('entrada_invalida', M.urlDoTeams));
  if (texto.length === 0 || texto.length > L.urlDoTeams || /[\s\u0000-\u001f\u007f]/.test(texto)) return recusa;
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return recusa;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return recusa;
  const host = url.hostname.replace(/\.$/, '');
  if (host.startsWith('[')) return ipv6Reservado(host.slice(1, -1)) ? recusa : sucesso({ url: url.href, final: url.href.slice(-4) });
  if (host === 'localhost' || host.endsWith('.localhost') || !host.includes('.')) return recusa;
  const v4 = octetos(host);
  if (v4 && ipv4Reservado(v4)) return recusa;
  return sucesso({ url: url.href, final: url.href.slice(-4) });
}
