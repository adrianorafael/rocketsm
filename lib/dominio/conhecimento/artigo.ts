/**
 * Campos do artigo (spec 0010, RF-K01, RF-K02; R6): normalização e
 * validação antes de gravar. As mesmas regras estão em
 * `privado.normalizar_texto_artigo`, `privado.normalizar_palavras_chave` e
 * `privado.conferir_campos_artigo` (20261210100200), provadas pelas
 * fixtures de tests/fixtures/conhecimento-casos.json. O corpo é Markdown;
 * nenhum HTML gravado vale, porque a saída é escapada (markdown.ts).
 * Domínio puro.
 */
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_CONHECIMENTO as M } from './mensagens';
import { LIMITES_DO_ARTIGO as L } from './tipos';

// Controles, menos tabulação (\x09) e quebra de linha (\x0a e \x0d, tratadas antes).
const CONTROLES = /[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]/g;

/**
 * Quebra de linha única (`\n`), sem caractere de controle, sem espaço nem
 * quebra nas pontas. Vazio vira nulo.
 */
export function normalizarTexto(texto: string | null | undefined): string | null {
  if (texto === null || texto === undefined) return null;
  const t = texto.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(CONTROLES, '').replace(/^[ \n\t]+|[ \n\t]+$/g, '');
  return t === '' ? null : t;
}

/**
 * Palavras-chave aparadas (espaços, como o btrim do banco), em minúsculas,
 * sem repetição, na ordem em que apareceram; nulo quando passam do limite.
 * As minúsculas de letra acentuada dependem da localidade do banco: a
 * paridade é provada com letras ASCII (a verificar no projeto hospedado).
 */
export function normalizarPalavrasChave(palavras: readonly string[]): string[] | null {
  const vistas: string[] = [];
  for (const bruta of palavras) {
    const p = bruta.replace(/^ +| +$/g, '').toLowerCase();
    if (p !== '' && !vistas.includes(p)) vistas.push(p);
  }
  if (vistas.length > L.palavrasMaximo || vistas.some((p) => [...p].length > L.palavraMaxima)) return null;
  return vistas;
}

export type EntradaDeArtigo = {
  titulo: string;
  corpo: string;
  resumo?: string | null;
  categoriaId?: number | null;
  servicoId?: number | null;
  palavrasChave?: readonly string[];
  erroConhecido?: boolean;
  problemaId?: number | null;
  sintomas?: string | null;
  causa?: string | null;
  contorno?: string | null;
};

export type ArtigoValidado = {
  titulo: string;
  corpo: string;
  resumo: string | null;
  categoriaId: number | null;
  servicoId: number | null;
  palavrasChave: string[];
  erroConhecido: boolean;
  problemaId: number | null;
  sintomas: string | null;
  causa: string | null;
  contorno: string | null;
};

const invalido = (mensagem: string) => falha(new ErroDeDominio('entrada_invalida', mensagem));
/** Caracteres como o Postgres conta (char_length), não unidades UTF-16. */
const tamanho = (t: string) => [...t].length;
const acima = (t: string | null, maximo: number) => t !== null && tamanho(t) > maximo;

/** Valida e normaliza os campos; o erro conhecido sem problema não segue (TELA-127). */
export function validarArtigo(e: EntradaDeArtigo): Resultado<ArtigoValidado> {
  const titulo = e.titulo.replace(/^ +| +$/g, '');
  if (tamanho(titulo) < L.tituloMinimo || tamanho(titulo) > L.tituloMaximo) return invalido(M.titulo);
  const corpo = normalizarTexto(e.corpo);
  if (corpo === null || acima(corpo, L.corpoMaximo)) return invalido(M.corpo);
  const resumo = normalizarTexto(e.resumo);
  if (acima(resumo, L.resumoMaximo)) return invalido(M.resumo);
  const palavrasChave = normalizarPalavrasChave(e.palavrasChave ?? []);
  if (palavrasChave === null) return invalido(M.palavrasChave);
  const sintomas = normalizarTexto(e.sintomas);
  const causa = normalizarTexto(e.causa);
  const contorno = normalizarTexto(e.contorno);
  if ([sintomas, causa, contorno].some((t) => acima(t, L.campoDeErroMaximo))) return invalido(M.campoDeErro);
  const erroConhecido = e.erroConhecido ?? false;
  const problemaId = erroConhecido ? (e.problemaId ?? null) : null;
  if (erroConhecido && problemaId === null) return falha(new ErroDeDominio('regra_violada', M.problemaObrigatorio));
  return sucesso({
    titulo, corpo, resumo, categoriaId: e.categoriaId ?? null, servicoId: e.servicoId ?? null, palavrasChave,
    erroConhecido, problemaId, sintomas, causa, contorno,
  });
}
