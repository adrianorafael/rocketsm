/**
 * Leitura da base de conhecimento (spec 0010, RF-K06, RF-K07, RF-K09,
 * RF-K14 a RF-K17, RF-K19). Todo texto do artigo sai em HTML montado aqui,
 * no servidor, por `renderizarMarkdown`, a cada leitura: o que o banco
 * guarda nunca vai cru para a tela, nem o que foi gravado direto pela Data
 * API (R6). A tela recebe `*Html` e não converte nada.
 */
import type {
  ArtigoAchado, ArtigoDoAtendente, CategoriaDoPortal, ItemDaLista, Sugestao, VersaoNaLista, VinculoDoArtigo,
} from '@/lib/dados/conhecimento';
import type {
  EntradaArtigoDoPortal, EntradaBuscarNoPortal, EntradaCategoriasDoPortal, EntradaCompararVersoes, EntradaListarArtigos,
  EntradaNumeroDoArtigo, EntradaSugerirArtigos,
} from '@/lib/dominio/conhecimento/entradas';
import { termoValido } from '@/lib/dominio/conhecimento/busca';
import {
  artigosCitados, type HtmlSeguro, type OpcoesDoMarkdown, renderizarComIndice, renderizarMarkdown, type TituloDoIndice,
} from '@/lib/dominio/conhecimento/markdown';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { LIMITES_DO_ARTIGO as L } from '@/lib/dominio/conhecimento/tipos';
import { type Comparacao, compararTextos } from '@/lib/dominio/conhecimento/versoes';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { minutosDeLeitura } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import type { ContextoConhecimento } from './artigos';

/** Por página na busca do portal (RF-K15) e na lista interna (RF-K17). */
export const POR_PAGINA = { busca: 10, lista: 20 } as const;

type TextosDoErro = { sintomas: string | null; causa: string | null; contorno: string | null };

/**
 * O conteúdo convertido: corpo e os três campos do erro conhecido, no tipo
 * marcado que só `renderizarMarkdown` cria (spec 0025, RF-O13).
 */
export type ConteudoEmHtml = {
  corpoHtml: HtmlSeguro; sintomasHtml: HtmlSeguro | null; causaHtml: HtmlSeguro | null; contornoHtml: HtmlSeguro | null;
  /** Os títulos do corpo, para o índice (spec 0035, RF-BC13); vazio sem `ancoras`. */
  indice: TituloDoIndice[];
};

function emHtml(corpo: string, t: TextosDoErro, opcoes: OpcoesDoMarkdown = {}): ConteudoEmHtml {
  // As âncoras só no corpo: os três campos do erro conhecido repetiriam ids.
  const ou = (x: string | null) => (x === null ? null : renderizarMarkdown(x, { ...opcoes, ancoras: false }));
  const { html, indice } = renderizarComIndice(corpo, opcoes);
  return { corpoHtml: html, sintomasHtml: ou(t.sintomas), causaHtml: ou(t.causa), contornoHtml: ou(t.contorno), indice };
}

/**
 * O mapa dos artigos citados que a pessoa lê, para o leitor (spec 0035,
 * RF-BC11): número para o endereço, no console ou na página do portal. Sem
 * citação, nenhuma chamada. A falha da consulta volta sem mapa (o link sai
 * só como rótulo, como antes), para a leitura do artigo não cair junto.
 */
export async function mapaDosCitados(
  contexto: Pick<ContextoConhecimento, 'dados'>, textos: (string | null | undefined)[], portal: { id: number; slug: string } | null = null,
): Promise<ReadonlyMap<string, string> | undefined> {
  const numeros = artigosCitados(...textos);
  if (numeros.length === 0) return undefined;
  const r = await contexto.dados.conhecimento.resolverArtigosCitados(numeros, portal?.id ?? null).catch(() => null);
  if (r === null || !r.ok) return undefined;
  return new Map(r.valor.map((x) => [x.numero, portal
    ? rota('portal.artigo', { portal: portal.slug, artigo: x.slug })
    : rota('conhecimento.artigo', { numero: x.numero })]));
}

export type ArtigoParaAtendente = ArtigoDoAtendente & ConteudoEmHtml & { proximaVersaoHtml: ConteudoEmHtml | null };

/**
 * O artigo para quem atende (RF-K14; TELA-128), com o HTML seguro do
 * publicado e da próxima versão.
 *
 * @param opcoes - Como tratar imagens: a tela passa a imagem externa como
 *   link (spec 0029, C7), porque a CSP só aceita o próprio site e o Supabase.
 *
 * @returns O artigo, ou 404 para quem não o lê (SD-010).
 * @throws FalhaDeDependencia quando o banco está fora do ar.
 */
export async function lerArtigo(
  contexto: ContextoConhecimento, entrada: EntradaNumeroDoArtigo, opcoes: OpcoesDoMarkdown = {},
): Promise<Resultado<ArtigoParaAtendente>> {
  const r = await contexto.dados.conhecimento.lerArtigo(entrada.numero);
  if (!r.ok) return r;
  const a = r.valor;
  const proxima = a.proxima_versao?.conteudo ?? null;
  const artigos = await mapaDosCitados(contexto, [a.corpo, a.sintomas, a.causa, a.contorno,
    proxima?.corpo, proxima?.sintomas, proxima?.causa, proxima?.contorno]);
  const comLinks: OpcoesDoMarkdown = { ...opcoes, ...(artigos ? { artigos } : {}), ancoras: true };
  return sucesso({ ...a, ...emHtml(a.corpo, a, comLinks), proximaVersaoHtml: proxima === null ? null : emHtml(proxima.corpo, proxima, comLinks) });
}

export type ArtigoNoPortal =
  | ({ situacao: 'publicado'; numero: string; slug: string; titulo: string; resumo: string | null; palavrasChave: string[];
      erroConhecido: boolean; categoriaId: number | null; publicadoEm: string | null; revisadoEm: string | null;
      /** Tempo de leitura pelo corpo (spec 0025, RF-O13), para o corpo cru não sair daqui. */
      minutosDeLeitura: number } & ConteudoEmHtml)
  | { situacao: 'arquivado' | 'exige_login' };

/**
 * O artigo pelo endereço do portal (RF-K06, RF-017). Interno, rascunho ou
 * de outro portal: 404. Visitante diante de artigo só de portal:
 * `exige_login` (a página manda para o login, RN-722). Arquivado: a página
 * diz "Este artigo foi arquivado" (RN-729).
 *
 * @param opcoes As do renderizador; as páginas do portal passam
 *   `imagensExternas: 'link'` e a origem do Supabase (spec 0025, RF-O14).
 */
export async function lerArtigoDoPortal(
  contexto: ContextoConhecimento, entrada: EntradaArtigoDoPortal, opcoes: OpcoesDoMarkdown = {},
  portalId: number | null = null,
): Promise<Resultado<ArtigoNoPortal>> {
  const r = await contexto.dados.conhecimento.lerArtigoDoPortal(entrada.portal, entrada.artigo);
  if (!r.ok) return r;
  const a = r.valor;
  if (a === null) return falha(new ErroDeDominio('nao_encontrado', M.naoEncontrado));
  if (a.situacao !== 'publicado') return sucesso({ situacao: a.situacao });
  return sucesso({
    situacao: 'publicado', numero: a.numero, slug: a.slug, titulo: a.titulo, resumo: a.resumo, palavrasChave: a.palavras_chave,
    erroConhecido: a.erro_conhecido, categoriaId: a.categoria_id, publicadoEm: a.publicado_em, revisadoEm: a.revisado_em,
    minutosDeLeitura: minutosDeLeitura(a.corpo),
    ...emHtml(a.corpo, a, { ...opcoes, ...await opcoesDoPortal(contexto, a, entrada.portal, portalId) }),
  });
}

/** Links e âncoras do portal (spec 0035): os citados só com o id do portal. */
async function opcoesDoPortal(
  contexto: ContextoConhecimento, a: TextosDoErro & { corpo: string }, slug: string, portalId: number | null,
): Promise<OpcoesDoMarkdown> {
  const artigos = portalId === null ? undefined : await mapaDosCitados(contexto, [a.corpo, a.sintomas, a.causa, a.contorno], { id: portalId, slug });
  return { ...(artigos ? { artigos } : {}), ancoras: true };
}

const termoCurto = (mensagem: string) => falha(new ErroDeDominio('entrada_invalida', mensagem));

/** Busca do portal (RF-K15, RF-285; RN-760): termo de 2 a 200 caracteres ou uma categoria. */
export async function buscarNoPortal(contexto: ContextoConhecimento, entrada: EntradaBuscarNoPortal): Promise<Resultado<ArtigoAchado[]>> {
  const digitado = (entrada.termo ?? '').trim() !== '';
  const termo = termoValido(entrada.termo, L.termoDeBuscaMinimo);
  if (digitado && termo === null) return termoCurto(M.termoDeBusca);
  if (termo === null && entrada.categoriaId === null) return termoCurto(M.buscaSemCriterio);
  return contexto.dados.conhecimento.buscarArtigos({
    termo, portalId: entrada.portalId, categoriaId: entrada.categoriaId, limite: POR_PAGINA.busca,
    deslocamento: (entrada.pagina - 1) * POR_PAGINA.busca,
  });
}

/** Sugestão ao abrir o chamado (RF-K16, RF-285; RN-726): só a partir de 3 caracteres. */
export async function sugerirArtigos(contexto: ContextoConhecimento, entrada: EntradaSugerirArtigos): Promise<Resultado<Sugestao[]>> {
  const termo = termoValido(entrada.termo, L.termoDeSugestaoMinimo);
  if (termo === null) return termoCurto(M.termoDeSugestao);
  return contexto.dados.conhecimento.sugerirArtigos(termo, entrada.portalId, entrada.servicoId);
}

/** A base interna com filtros (RF-K17; TELA-126). */
export async function listarArtigos(contexto: ContextoConhecimento, entrada: EntradaListarArtigos): Promise<Resultado<ItemDaLista[]>> {
  const digitado = (entrada.termo ?? '').trim() !== '';
  const termo = termoValido(entrada.termo, L.termoDeBuscaMinimo);
  if (digitado && termo === null) return termoCurto(M.termoDeBusca);
  return contexto.dados.conhecimento.listarArtigos({
    termo, estado: entrada.estado, categoriaId: entrada.categoriaId, visibilidade: entrada.visibilidade,
    erroConhecido: entrada.erroConhecido, limite: POR_PAGINA.lista, deslocamento: (entrada.pagina - 1) * POR_PAGINA.lista,
  });
}

/** Categorias do portal com artigo legível (RF-K09, RF-282). */
export function categoriasDoPortal(contexto: ContextoConhecimento, entrada: EntradaCategoriasDoPortal): Promise<Resultado<CategoriaDoPortal[]>> {
  return contexto.dados.conhecimento.categoriasDoPortal(entrada.portalId);
}

/** Histórico de versões (RF-K07; TELA-127). */
export async function versoesDoArtigo(contexto: ContextoConhecimento, entrada: EntradaNumeroDoArtigo): Promise<Resultado<VersaoNaLista[]>> {
  const a = await contexto.dados.conhecimento.lerArtigo(entrada.numero);
  if (!a.ok) return a;
  return contexto.dados.conhecimento.versoesDoArtigo(a.valor.id);
}

export type ComparacaoDeVersoes = { de: number; para: number; titulo: Comparacao; corpo: Comparacao };

/** Compara duas versões publicadas, linha a linha (RF-K07, RF-287). */
export async function compararVersoes(contexto: ContextoConhecimento, entrada: EntradaCompararVersoes): Promise<Resultado<ComparacaoDeVersoes>> {
  const a = await contexto.dados.conhecimento.lerArtigo(entrada.numero);
  if (!a.ok) return a;
  const [de, para] = await Promise.all([
    contexto.dados.conhecimento.lerVersao(a.valor.id, entrada.de),
    contexto.dados.conhecimento.lerVersao(a.valor.id, entrada.para),
  ]);
  if (!de.ok) return de;
  if (!para.ok) return para;
  if (de.valor === null || para.valor === null) return falha(new ErroDeDominio('nao_encontrado', M.versaoInexistente));
  return sucesso({
    de: entrada.de, para: entrada.para,
    titulo: compararTextos(de.valor.titulo, para.valor.titulo), corpo: compararTextos(de.valor.corpo, para.valor.corpo),
  });
}

/** Registros ligados ao artigo que a pessoa abre (RF-K12; TELA-128). */
export async function vinculosDoArtigo(contexto: ContextoConhecimento, entrada: EntradaNumeroDoArtigo): Promise<Resultado<VinculoDoArtigo[]>> {
  const a = await contexto.dados.conhecimento.lerArtigo(entrada.numero);
  if (!a.ok) return a;
  return contexto.dados.conhecimento.vinculosDoArtigo(a.valor.id);
}
