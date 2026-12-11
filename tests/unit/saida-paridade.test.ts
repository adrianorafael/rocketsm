// Paridade da saída com o SQL (spec 0014, CT-X02): as mesmas fixtures que
// qa/banco/saida.sql (SAI01) roda contra privado.url_de_saida_invalida,
// privado.ip_reservado e privado.modelo_invalido. Mudar uma porta exige
// mudar a outra. Texto longo vem como { repetir, vezes }.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { enderecoNaoPublico } from '@/lib/dominio/enderecos';
import { motivoDaUrlDeSaida } from '@/lib/dominio/integracoes/saida';
import { motivoDoModeloInvalido } from '@/lib/dominio/notificacoes/modelos';

type Texto = string | { repetir: string; vezes: number };
type Fixtures = {
  urls: { nome: string; url: string; motivo: string | null }[];
  ips: { ip: string; reservado: boolean }[];
  modelos: { nome: string; codigo: string; canal: string; assunto: Texto | null; corpo: Texto; motivo: string | null }[];
};
const fixtures = JSON.parse(readFileSync('tests/fixtures/saida-casos.json', 'utf8')) as Fixtures;
const texto = (t: Texto) => (typeof t === 'string' ? t : t.repetir.repeat(t.vezes));

describe('fixtures da saída contra o domínio', () => {
  test.each(fixtures.urls)('url: $nome', (c) => {
    expect(motivoDaUrlDeSaida(c.url)).toBe(c.motivo);
  });
  test.each(fixtures.urls.filter((c) => c.motivo === null || !['vazia', 'malformada', 'longa'].includes(c.motivo)))(
    'url já normalizada (o banco recebe o href): $nome', (c) => {
      expect(new URL(c.url).href).toBe(c.url);
    });
  test.each(fixtures.ips)('ip: $ip', (c) => {
    expect(enderecoNaoPublico(c.ip)).toBe(c.reservado);
  });
  test.each(fixtures.modelos)('modelo: $nome', (c) => {
    const assunto = c.assunto === null ? null : texto(c.assunto);
    expect(motivoDoModeloInvalido({ codigo: c.codigo, canal: c.canal, assunto, corpo: texto(c.corpo) })).toBe(c.motivo);
  });
  test('as fixtures cobrem todo motivo', () => {
    expect(new Set(fixtures.urls.map((c) => c.motivo))).toEqual(
      new Set([null, 'vazia', 'longa', 'malformada', 'protocolo', 'credencial', 'porta', 'host', 'ip_reservado']));
    expect(new Set(fixtures.modelos.map((c) => c.motivo))).toEqual(new Set([
      null, 'corpo_vazio', 'corpo_longo', 'assunto_longo', 'assunto_obrigatorio', 'chave_malformada',
      'variavel_proibida', 'variavel_desconhecida', 'link_obrigatorio']));
    expect(new Set(fixtures.ips.map((c) => c.reservado))).toEqual(new Set([true, false]));
  });
});
