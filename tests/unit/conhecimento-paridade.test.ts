// Paridade da base de conhecimento com o SQL (spec 0010, CT-K13): as mesmas
// fixtures que qa/banco/conhecimento.sql (KB01) roda contra
// privado.transicao_artigo_valida, normalizar_texto_artigo,
// normalizar_palavras_chave, termo_de_busca e conferir_campos_artigo.
// Texto longo vem como { repetir, vezes }, para o JSON caber num argumento
// do psql.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { normalizarPalavrasChave, normalizarTexto, validarArtigo } from '@/lib/dominio/conhecimento/artigo';
import { termoValido } from '@/lib/dominio/conhecimento/busca';
import { transicaoDeArtigoValida } from '@/lib/dominio/conhecimento/maquina';

type Texto = string | { repetir: string; vezes: number };
type Fixtures = {
  transicoes: { de: string; para: string; valida: boolean }[];
  textos: { nome: string; entrada: string | null; esperado: string | null }[];
  palavras: { nome: string; entrada: Texto[]; esperado: Texto[] | null }[];
  termos: { nome: string; entrada: Texto | null; minimo: number; esperado: Texto | null }[];
  campos: { nome: string; titulo: Texto; corpo: Texto; resumo?: Texto; sintomas?: Texto; causa?: Texto; contorno?: Texto; valido: boolean }[];
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/conhecimento-casos.json', 'utf8')) as Fixtures;

function expandir(t: Texto): string;
function expandir(t: Texto | null | undefined): string | null;
function expandir(t: Texto | null | undefined): string | null {
  if (t === null || t === undefined) return null;
  return typeof t === 'string' ? t : t.repetir.repeat(t.vezes);
}

describe('fixtures de conhecimento contra o domínio', () => {
  test.each(fixtures.transicoes)('transição $de -> $para', (c) => {
    expect(transicaoDeArtigoValida(c.de, c.para)).toBe(c.valida);
  });
  test.each(fixtures.textos)('texto: $nome', (c) => {
    expect(normalizarTexto(c.entrada)).toBe(c.esperado);
  });
  test.each(fixtures.palavras)('palavras: $nome', (c) => {
    expect(normalizarPalavrasChave(c.entrada.map((p) => expandir(p)))).toEqual(c.esperado === null ? null : c.esperado.map((p) => expandir(p)));
  });
  test.each(fixtures.termos)('termo: $nome', (c) => {
    expect(termoValido(expandir(c.entrada), c.minimo)).toBe(expandir(c.esperado));
  });
  test.each(fixtures.campos)('campos: $nome', (c) => {
    const r = validarArtigo({
      titulo: expandir(c.titulo), corpo: expandir(c.corpo), resumo: expandir(c.resumo), sintomas: expandir(c.sintomas),
      causa: expandir(c.causa), contorno: expandir(c.contorno),
    });
    expect(r.ok).toBe(c.valido);
  });
});
