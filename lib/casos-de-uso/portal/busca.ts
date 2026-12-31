/**
 * Busca, base de conhecimento e artigo no portal (spec 0025, TELA-012,
 * TELA-020, TELA-021). Leituras pelas RPCs de forma fixa
 * (`buscar_no_portal`, `listar_artigos_do_portal`) e pela leitura do artigo
 * da spec 0010; o "pode ver" é a RLS e a função. Nenhuma Server Action: as
 * páginas chamam estes casos de uso (G0025-10).
 */
import type { ArtigoDaBase, ResultadoDaBuscaNoPortal } from '@/lib/dados/portal';
import { termoValido } from '@/lib/dominio/conhecimento/busca';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { type ArtigoNoPortal, lerArtigoDoPortal } from '@/lib/casos-de-uso/conhecimento/leitura';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';

export const POR_PAGINA_DA_BUSCA = 10;
export const POR_PAGINA_DA_BASE = 20;
/** O deslocamento máximo das duas leituras no banco (M1 e M2). */
const DESLOCAMENTO_MAXIMO = 1000;
/** Termo da busca: 2 a 200 caracteres (RN-760). */
export const TERMO_DA_BUSCA = { minimo: 2, maximo: 200 } as const;
export const ORIENTACAO_DO_TERMO = 'Digite de 2 a 200 caracteres para buscar.';

export type BuscaParaTela =
  | { tipo: 'orientacao' }
  | { tipo: 'redirecionar'; numero: string }
  | ({ tipo: 'resultado'; pagina: number; paginas: number } & ResultadoDaBuscaNoPortal);

/** Página da URL limitada ao que o banco aceita (deslocamento até 1.000). */
function paginaLimitada(pagina: number, porPagina: number): number {
  return Math.min(Math.max(1, pagina), Math.floor(DESLOCAMENTO_MAXIMO / porPagina) + 1);
}

/**
 * TELA-012 (RF-O04, RF-O05). Termo fora de 2 a 200 caracteres dá a
 * orientação sem consulta. O número do registro devolvido pelo banco, e só
 * ele, vira redirecionamento (G0025-13).
 */
export async function buscarNoPortalCompleto(
  contexto: ContextoCatalogo, portalId: number, termo: string | null, tipo: 'servicos' | 'artigos' | null, pagina: number,
): Promise<Resultado<BuscaParaTela>> {
  const t = (termo ?? '').trim();
  if (t.length < TERMO_DA_BUSCA.minimo || t.length > TERMO_DA_BUSCA.maximo || termoValido(t, TERMO_DA_BUSCA.minimo) === null) {
    return sucesso({ tipo: 'orientacao' });
  }
  const atual = tipo === null ? 1 : paginaLimitada(pagina, POR_PAGINA_DA_BUSCA);
  const r = await contexto.dados.portal.buscarNoPortal(portalId, t, tipo, POR_PAGINA_DA_BUSCA, (atual - 1) * POR_PAGINA_DA_BUSCA);
  if (!r.ok) return r.erro.codigo === 'entrada_invalida' ? sucesso({ tipo: 'orientacao' }) : r;
  if (r.valor.registro !== null) return sucesso({ tipo: 'redirecionar', numero: r.valor.registro });
  const total = tipo === 'servicos' ? r.valor.totalServicos : tipo === 'artigos' ? r.valor.totalArtigos : 0;
  return sucesso({ tipo: 'resultado', pagina: atual, paginas: Math.max(1, Math.ceil(total / POR_PAGINA_DA_BUSCA)), ...r.valor });
}

export type BaseParaTela = { artigos: ArtigoDaBase[]; total: number; pagina: number; paginas: number; termoInvalido: boolean };

/** TELA-020 (RF-O12): a lista com total, 20 por página. Termo inválido mostra a orientação e lista sem ele. */
export async function listarArtigosDaBase(
  contexto: ContextoCatalogo, portalId: number, termo: string | null, categoriaId: number | null, pagina: number,
): Promise<Resultado<BaseParaTela>> {
  const digitado = (termo ?? '').trim();
  const valido = digitado === '' ? null : termoValido(digitado, TERMO_DA_BUSCA.minimo);
  const termoInvalido = digitado !== '' && (valido === null || digitado.length > TERMO_DA_BUSCA.maximo);
  const atual = paginaLimitada(pagina, POR_PAGINA_DA_BASE);
  const r = await contexto.dados.portal.listarArtigos(
    portalId, termoInvalido ? null : digitado || null, categoriaId, POR_PAGINA_DA_BASE, (atual - 1) * POR_PAGINA_DA_BASE,
  );
  if (!r.ok) return r;
  return sucesso({
    ...r.valor, pagina: atual, paginas: Math.max(1, Math.ceil(r.valor.total / POR_PAGINA_DA_BASE)), termoInvalido,
  });
}

export type RelacionadoNoPortal = { slug: string; titulo: string };
export type ArtigoParaTela = { artigo: ArtigoNoPortal; minutos: number | null; relacionados: RelacionadoNoPortal[] };

/**
 * TELA-021 (RF-O13, RF-O14): o artigo pelo slug, com a imagem externa como
 * link e até 5 da mesma categoria. Interno, rascunho, de outro portal ou
 * inexistente: "não encontrado".
 *
 * @param origemDeImagens - A origem do Supabase, a mesma que a CSP aceita em `img-src`.
 */
export async function lerArtigoNoPortal(
  contexto: ContextoCatalogo, portal: { id: number; slug: string }, artigo: string, origemDeImagens: string | null,
): Promise<Resultado<ArtigoParaTela>> {
  const r = await lerArtigoDoPortal(contexto, { portal: portal.slug, artigo }, { imagensExternas: 'link', origemDeImagens }, portal.id);
  if (!r.ok) return r;
  const a = r.valor;
  if (a.situacao === 'exige_login') return falha(new ErroDeDominio('nao_encontrado', 'Artigo não encontrado.'));
  if (a.situacao !== 'publicado') return sucesso({ artigo: a, minutos: null, relacionados: [] });
  let relacionados: RelacionadoNoPortal[] = [];
  if (a.categoriaId !== null) {
    const outros = await contexto.dados.conhecimento.buscarArtigos({
      termo: null, portalId: portal.id, categoriaId: a.categoriaId, limite: 6, deslocamento: 0,
    });
    if (outros.ok) relacionados = outros.valor.filter((o) => o.numero !== a.numero).slice(0, 5).map((o) => ({ slug: o.slug, titulo: o.titulo }));
  }
  return sucesso({ artigo: a, minutos: a.minutosDeLeitura, relacionados });
}
