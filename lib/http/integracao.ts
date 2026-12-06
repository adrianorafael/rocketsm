/**
 * Entrada e saída HTTP da API pública e do webhook (spec 0006, RF-I01,
 * RF-I10, RF-I11). O corpo é lido do stream contando bytes e a leitura para
 * no primeiro byte acima do teto: `Content-Length` não é confiado (pode
 * faltar ou mentir). Fora de `application/json`, 415 sem ler o corpo.
 *
 * Conferido em node_modules/next/dist/docs/app/api-reference/file-conventions/route.md
 * (Next 16.5): o handler recebe o `Request` da Web API, com `body` como
 * `ReadableStream`. O teto de corpo da própria Vercel (4,5 MB) fica acima
 * dos nossos.
 */
import { PARAMETROS_DE_CREDENCIAL } from '@/lib/dominio/integracoes/credenciais';
import type { CorpoLido, RespostaDaIntegracao } from '@/lib/casos-de-uso/integracoes/comum';
import { CABECALHO_CORRELACAO } from '@/lib/observabilidade/correlacao';

/** RF-I11: 256 KB na API, 1 MB no webhook. */
export const TETO_DA_API = 256 * 1024;
export const TETO_DO_WEBHOOK = 1024 * 1024;

/**
 * Lê o corpo JSON até o teto.
 *
 * @param request - A requisição.
 * @param teto - Máximo de bytes.
 */
export async function lerCorpoJson(request: Request, teto: number): Promise<CorpoLido> {
  const tipo = (request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (tipo !== 'application/json') return { tipo: 'tipo_de_conteudo' };
  const declarado = Number(request.headers.get('content-length'));
  if (Number.isFinite(declarado) && declarado > teto) return { tipo: 'grande' };
  if (!request.body) return { tipo: 'texto', texto: '', bytes: 0 };
  const leitor = request.body.getReader();
  const partes: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > teto) {
      await leitor.cancel().catch(() => undefined);
      return { tipo: 'grande' };
    }
    partes.push(value);
  }
  const junto = new Uint8Array(bytes);
  let pos = 0;
  for (const p of partes) {
    junto.set(p, pos);
    pos += p.byteLength;
  }
  return { tipo: 'texto', texto: new TextDecoder('utf-8').decode(junto), bytes };
}

/** RN-554: a query string tem parâmetro com nome de credencial. */
export function credencialNaQuery(url: string): boolean {
  const busca = new URL(url).searchParams;
  return PARAMETROS_DE_CREDENCIAL.some((nome) => busca.has(nome));
}

/** Transforma a resposta do caso de uso em `Response`, sem cache e com o id de correlação. */
export function respostaHttp(r: RespostaDaIntegracao, idCorrelacao: string): Response {
  const cabecalhos = new Headers({
    'cache-control': 'no-store',
    [CABECALHO_CORRELACAO]: idCorrelacao,
    ...r.cabecalhos,
  });
  if (r.corpo === null) return new Response(null, { status: r.status, headers: cabecalhos });
  cabecalhos.set('content-type', r.problema ? 'application/problem+json; charset=utf-8' : 'application/json; charset=utf-8');
  return new Response(JSON.stringify(r.corpo), { status: r.status, headers: cabecalhos });
}
