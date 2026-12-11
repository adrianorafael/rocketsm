/**
 * Destino de saída (spec 0014, RF-X01; RN-595, CTRL-016): a conferência
 * sintática, sem rede, da URL de um webhook de saída. Só `https`, sem
 * usuário nem senha, porta 443, host com nome DNS de ao menos dois rótulos
 * ou IP literal público, sem `localhost`, até 2.000 caracteres. A
 * resolução do nome e a conexão no endereço conferido ficam com
 * lib/integracoes/http/saida.ts.
 *
 * Duas portas, provadas pelas mesmas fixtures (`tests/fixtures/saida-casos.json`,
 * bloco `urls`): `motivoDaUrlDeSaida` aqui e `privado.url_de_saida_invalida`
 * no banco, que recebe a forma já normalizada pelo `URL` do WHATWG
 * (`href`). Domínio puro (SD-005).
 */
import { ipv4Reservado, ipv6Reservado, octetosIpv4 } from '@/lib/dominio/enderecos';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_SAIDA as M } from './mensagens-de-saida';

/** Teto do esquema (`webhooks_saida.url`). */
export const TAMANHO_MAXIMO_DA_URL = 2000;

/** Por que a URL não serve; os mesmos códigos de `privado.url_de_saida_invalida`. */
export type MotivoDaUrl = 'vazia' | 'longa' | 'malformada' | 'protocolo' | 'credencial' | 'porta' | 'host' | 'ip_reservado';

/** Nome DNS em minúsculas com ao menos dois rótulos, sem ponto final (forma do `URL`). */
const NOME_DNS = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

function motivoDoHost(host: string): MotivoDaUrl | null {
  if (host.startsWith('[')) return ipv6Reservado(host.slice(1, -1)) ? 'ip_reservado' : null;
  const v4 = octetosIpv4(host);
  if (v4) return ipv4Reservado(v4) ? 'ip_reservado' : null;
  // Último rótulo só de dígitos o `URL` já recusa (lê como IPv4); o SQL
  // confere também, porque recebe o texto de quem chama a RPC.
  return !NOME_DNS.test(host) || host === 'localhost' || host.endsWith('.localhost') ? 'host' : null;
}

/**
 * O motivo da recusa, ou nulo quando a URL serve.
 *
 * @param bruta - O texto colado; espaço nas pontas é ignorado.
 */
export function motivoDaUrlDeSaida(bruta: string): MotivoDaUrl | null {
  const texto = bruta.trim();
  if (texto.length === 0) return 'vazia';
  if (texto.length > TAMANHO_MAXIMO_DA_URL) return 'longa';
  if (/[\s\u0000-\u001f\u007f]/.test(texto)) return 'malformada';
  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return 'malformada';
  }
  if (url.protocol !== 'https:') return 'protocolo';
  if (url.username !== '' || url.password !== '') return 'credencial';
  // O `URL` tira a 443 do https; qualquer porta que sobra é outra.
  if (url.port !== '') return 'porta';
  if (url.href.length > TAMANHO_MAXIMO_DA_URL) return 'longa';
  return motivoDoHost(url.hostname);
}

/** A URL normalizada, o host (para a resolução) e o caminho com a busca. */
export type DestinoDeSaida = { url: string; host: string };

/** Confere a URL e devolve a forma normalizada que vai ao banco. */
export function conferirUrlDeSaida(bruta: string): Resultado<DestinoDeSaida> {
  if (motivoDaUrlDeSaida(bruta) !== null) return falha(new ErroDeDominio('entrada_invalida', M.urlDeSaida));
  const url = new URL(bruta.trim());
  const host = url.hostname.startsWith('[') ? url.hostname.slice(1, -1) : url.hostname;
  return sucesso({ url: url.href, host });
}
