/**
 * Envio de imagem ao artigo (spec 0035, RF-BC22). É rota, não Server Action:
 * o corpo de uma Server Action para em 1 MB. Sem a conferência de Origin que
 * o Next faz nas ações, esta confere a origem ela mesma, do mesmo jeito (o
 * host do `Origin` igual ao do pedido, `x-forwarded-host` ou `host`); o teto de 3 MB vale
 * na leitura do corpo, não pelo `content-length`; o tipo sai dos bytes, nas
 * duas portas; o banco confere quem edita o artigo e o limite por pessoa.
 */
import { TAMANHO_MAXIMO_DA_IMAGEM, tipoDaImagem } from '@/lib/dominio/conhecimento/imagens';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { numeroDeArtigoCanonico, PAPEIS_QUE_ESCREVEM } from '@/lib/dominio/conhecimento/telas';
import { log } from '@/lib/observabilidade';
import { exigirPapel } from '@/lib/sessao';

/** O `Origin` aponta para o mesmo host que recebeu o pedido. */
function mesmaOrigem(pedido: Request): boolean {
  const origem = pedido.headers.get('origin');
  const host = pedido.headers.get('x-forwarded-host') ?? pedido.headers.get('host');
  if (!origem || !host) return false;
  try { return new URL(origem).host === host; } catch { return false; }
}

const json = (status: number, corpo: unknown) => Response.json(corpo, { status, headers: { 'cache-control': 'no-store' } });

/** Lê o corpo até o teto; acima dele, nulo (sem guardar o resto). */
async function lerAte(pedido: Request, teto: number): Promise<Uint8Array | null> {
  const leitor = pedido.body?.getReader();
  if (!leitor) return new Uint8Array();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > teto) { await leitor.cancel(); return null; }
    partes.push(value);
  }
  const tudo = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { tudo.set(p, pos); pos += p.byteLength; }
  return tudo;
}

/**
 * Recebe os bytes da imagem no corpo e `?artigo=<número>`; responde 201 com
 * `{ id }`, ou o status da recusa (403 origem, 400 número, 413 tamanho, 415
 * tipo, 404 artigo, 429 limite, 422 o resto) com `{ erro }`.
 */
export async function POST(pedido: Request) {
  if (!mesmaOrigem(pedido)) return json(403, { erro: 'Origem recusada.' });
  const s = await exigirPapel(PAPEIS_QUE_ESCREVEM);
  const numero = numeroDeArtigoCanonico(new URL(pedido.url).searchParams.get('artigo') ?? '');
  if (numero === null) return json(400, { erro: 'Artigo inválido.' });
  const bytes = await lerAte(pedido, TAMANHO_MAXIMO_DA_IMAGEM);
  if (bytes === null) return json(413, { erro: M.imagemGrande });
  if (bytes.byteLength === 0 || tipoDaImagem(bytes) === null) return json(415, { erro: M.imagemInvalida });
  // O id pela leitura do artigo, que já é 404 para quem não o lê.
  const a = await s.dados.conhecimento.lerArtigo(numero);
  if (!a.ok) return json(404, { erro: M.naoEncontrado });
  const r = await s.dados.conhecimento.anexarImagemArtigo(a.valor.id, Buffer.from(bytes).toString('base64'));
  if (!r.ok) {
    log.aviso('conhecimento.imagem_recusada', { id_correlacao: s.idCorrelacao, codigo_erro: r.erro.codigo });
    const status = r.erro.codigo === 'limite_de_taxa' ? 429 : r.erro.codigo === 'nao_encontrado' ? 404 : r.erro.codigo === 'sem_permissao' ? 403 : 422;
    return json(status, { erro: r.erro.message });
  }
  return json(201, { id: r.valor.id });
}
