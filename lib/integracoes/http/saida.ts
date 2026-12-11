/**
 * Envio conferido para destinos externos (spec 0014, RF-X02; RN-595,
 * CTRL-016, PEND-095): a defesa contra SSRF por DNS. Vale para os webhooks
 * de saída e para o próximo envio ao Teams e ao Slack (spec 0015).
 *
 * 1. O nome é resolvido uma vez, com todos os endereços (`dns.lookup` com
 *    `all: true`, que segue o resolvedor do sistema, como a conexão faria).
 * 2. Se qualquer endereço cair fora da faixa pública
 *    (`enderecoNaoPublico`: IPv4, IPv6 e IPv4 mapeado), nada é enviado.
 *    IP literal é conferido sem resolver.
 * 3. A conexão usa o primeiro endereço conferido pela opção `lookup` da
 *    requisição `https` (sem segunda resolução, o que fecha a janela do
 *    DNS rebinding), com SNI e certificado do nome original.
 * 4. Redirecionamento não é seguido (`https.request` não segue: o 3xx
 *    volta como status), tempo limite total de 10 s, resposta lida até
 *    64 KB e descartada, sem agente compartilhado.
 *
 * O resolvedor e o transporte são injetáveis para os testes; o padrão é o
 * do Node (`node:dns/promises` e `node:https`, conferidos em
 * `@types/node`: `lookup?: LookupFunction` em `http.RequestOptions`).
 */
import 'server-only';
import { lookup as resolverDoSistema } from 'node:dns/promises';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { request as requisicaoHttps, type RequestOptions } from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { enderecoNaoPublico } from '@/lib/dominio/enderecos';
import type { FalhaDeRede } from '@/lib/dominio/integracoes/webhooks-saida';

/** Um endereço resolvido, como `dns.lookup` devolve. */
export type EnderecoResolvido = { address: string; family: number };
/** Resolve o nome em todos os endereços. */
export type Resolvedor = (host: string) => Promise<EnderecoResolvido[]>;
/** Abre a requisição; o padrão é `https.request`. */
export type Transporte = (opcoes: RequestOptions, aoResponder: (resposta: IncomingMessage) => void) => ClientRequest;

export const TEMPO_LIMITE_DO_ENVIO_MS = 10_000;
export const TETO_DA_RESPOSTA_BYTES = 64 * 1024;

const resolverPadrao: Resolvedor = (host) => resolverDoSistema(host, { all: true, verbatim: true });
const transportePadrao: Transporte = (opcoes, aoResponder) => requisicaoHttps(opcoes, aoResponder);

/** O destino conferido: o endereço que a conexão vai usar. */
export type DestinoConferido = { ok: true; endereco: EnderecoResolvido } | { ok: false; falha: 'dns' | 'destino_nao_publico' };

/**
 * Resolve e confere o host. Falha fechada: lista vazia é `dns`, e um só
 * endereço não público recusa o destino inteiro.
 */
export async function conferirDestino(host: string, resolver: Resolvedor = resolverPadrao): Promise<DestinoConferido> {
  const literal = isIP(host);
  if (literal !== 0) {
    return enderecoNaoPublico(host) ? { ok: false, falha: 'destino_nao_publico' } : { ok: true, endereco: { address: host, family: literal } };
  }
  let enderecos: EnderecoResolvido[];
  try {
    enderecos = await resolver(host);
  } catch {
    return { ok: false, falha: 'dns' };
  }
  const primeiro = enderecos[0];
  if (!primeiro) return { ok: false, falha: 'dns' };
  if (enderecos.some((e) => enderecoNaoPublico(e.address))) return { ok: false, falha: 'destino_nao_publico' };
  return { ok: true, endereco: primeiro };
}

/** `lookup` que devolve sempre o endereço já conferido, nas duas formas do Node. */
export function lookupFixo(endereco: EnderecoResolvido): LookupFunction {
  return (_host, opcoes, devolver) => {
    if (opcoes.all) devolver(null, [{ address: endereco.address, family: endereco.family }]);
    else devolver(null, endereco.address, endereco.family);
  };
}

/** O que voltou do envio: um status HTTP ou uma falha sem resposta. */
export type ResultadoDoEnvio =
  | { tipo: 'resposta'; status: number; retryAfter: string | null }
  | { tipo: 'falha'; falha: FalhaDeRede };

export type OpcoesDoEnvio = {
  resolver?: Resolvedor;
  transporte?: Transporte;
  tempoLimiteMs?: number;
  /** Só para os testes, com servidor local; o domínio só aceita a 443. */
  porta?: number;
};

/**
 * POST conferido. Nunca lança: toda falha vira `ResultadoDoEnvio`. A URL
 * já passou por `conferirUrlDeSaida`; aqui só se lê host, caminho e busca.
 */
export async function postarConferido(
  url: string, corpo: string, cabecalhos: Record<string, string>, opcoes: OpcoesDoEnvio = {},
): Promise<ResultadoDoEnvio> {
  let alvo: URL;
  try {
    alvo = new URL(url);
  } catch {
    return { tipo: 'falha', falha: 'rede' };
  }
  const host = alvo.hostname.startsWith('[') ? alvo.hostname.slice(1, -1) : alvo.hostname;
  const destino = await conferirDestino(host, opcoes.resolver);
  if (!destino.ok) return { tipo: 'falha', falha: destino.falha };
  const tempo = opcoes.tempoLimiteMs ?? TEMPO_LIMITE_DO_ENVIO_MS;
  const transporte = opcoes.transporte ?? transportePadrao;
  const bytes = Buffer.from(corpo, 'utf8');

  return new Promise<ResultadoDoEnvio>((resolver) => {
    let concluido = false;
    const concluir = (r: ResultadoDoEnvio) => {
      if (concluido) return;
      concluido = true;
      clearTimeout(relogio);
      resolver(r);
    };
    let requisicao: ClientRequest | undefined;
    const relogio = setTimeout(() => {
      concluir({ tipo: 'falha', falha: 'tempo' });
      requisicao?.destroy();
    }, tempo);
    try {
      requisicao = transporte({
        protocol: 'https:', hostname: host, servername: isIP(host) === 0 ? host : undefined,
        port: opcoes.porta ?? 443, path: `${alvo.pathname}${alvo.search}`, method: 'POST',
        headers: { ...cabecalhos, 'content-length': String(bytes.length) },
        lookup: lookupFixo(destino.endereco), agent: false, timeout: tempo,
      }, (resposta) => {
        let lidos = 0;
        const retry = resposta.headers['retry-after'];
        concluir({ tipo: 'resposta', status: resposta.statusCode ?? 0, retryAfter: typeof retry === 'string' ? retry : null });
        resposta.on('data', (pedaco: Buffer) => {
          lidos += pedaco.length;
          if (lidos > TETO_DA_RESPOSTA_BYTES) resposta.destroy();
        });
        resposta.on('error', () => undefined);
      });
    } catch {
      concluir({ tipo: 'falha', falha: 'rede' });
      return;
    }
    requisicao.on('timeout', () => requisicao?.destroy(new Error('tempo')));
    requisicao.on('error', (erro: NodeJS.ErrnoException) => {
      concluir({ tipo: 'falha', falha: erro.message === 'tempo' || erro.code === 'ETIMEDOUT' ? 'tempo' : 'rede' });
    });
    requisicao.end(bytes);
  });
}
