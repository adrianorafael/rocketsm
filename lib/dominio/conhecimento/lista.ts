/**
 * Os filtros da lista da base (spec 0029, RF-CO03): a URL é a fonte.
 * Valor fora do esperado é ignorado; o termo fora de 2 a 200 caracteres
 * chega ao banco, que o recusa com a mensagem da busca. Domínio puro.
 */
import { ESTADOS_DE_ARTIGO, VISIBILIDADES, type EstadoDeArtigo, type Visibilidade } from './tipos';

export type ConsultaDaBase = {
  termo: string | null; estado: EstadoDeArtigo | null; categoriaId: number | null; visibilidade: Visibilidade | null;
  erroConhecido: boolean | null; revisaoPedida: boolean | null; pagina: number;
};

/** A última página que o teto de deslocamento do banco (10.000) alcança. */
const ULTIMA_PAGINA = 401;

/** Os filtros da URL da TELA-126; valor desconhecido ou fora da faixa é ignorado. */
export function consultaDaLista(p: Record<string, string | string[] | undefined>): ConsultaDaBase {
  const um = (n: string) => (typeof p[n] === 'string' ? (p[n] as string) : '');
  const termo = um('termo').trim().slice(0, 400);
  const inteiro = (v: string, maximo: number) => (/^\d{1,15}$/.test(v) && Number(v) >= 1 && Number(v) <= maximo ? Number(v) : null);
  return {
    termo: termo === '' ? null : termo,
    estado: ESTADOS_DE_ARTIGO.find((e) => e === um('estado')) ?? null,
    categoriaId: inteiro(um('categoria'), Number.MAX_SAFE_INTEGER),
    visibilidade: VISIBILIDADES.find((v) => v === um('visibilidade')) ?? null,
    erroConhecido: um('erro_conhecido') === 'true' ? true : null,
    revisaoPedida: um('revisao') === 'true' ? true : null,
    pagina: inteiro(um('pagina'), ULTIMA_PAGINA) ?? 1,
  };
}

/** A query string da consulta, com os mesmos nomes que o formulário GET envia. */
export function queryDaLista(c: ConsultaDaBase): string {
  const q = new URLSearchParams();
  if (c.termo !== null) q.set('termo', c.termo);
  if (c.estado !== null) q.set('estado', c.estado);
  if (c.categoriaId !== null) q.set('categoria', String(c.categoriaId));
  if (c.visibilidade !== null) q.set('visibilidade', c.visibilidade);
  if (c.erroConhecido) q.set('erro_conhecido', 'true');
  if (c.revisaoPedida) q.set('revisao', 'true');
  if (c.pagina > 1) q.set('pagina', String(c.pagina));
  const s = q.toString();
  return s === '' ? '' : `?${s}`;
}
