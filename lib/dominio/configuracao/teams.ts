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
import { ipv4Reservado, ipv6Reservado, octetosIpv4 as octetos } from '@/lib/dominio/enderecos';

// A classificação de IP mudou para lib/dominio/enderecos.ts (spec 0014); os
// nomes continuam exportados daqui para quem já os usa.
export { gruposIpv6, ipv4Reservado, ipv6Reservado } from '@/lib/dominio/enderecos';

/** A URL conferida e os quatro últimos caracteres exibidos (RF-341). */
export type DestinoDoTeams = { url: string; final: string };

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
