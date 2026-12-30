/**
 * Spec 0032, entrega A: os esquemas estritos de `lib/dados/catalogo-administracao.ts`
 * contra a forma real das quatro leituras (`tests/fixtures/catalogo-administracao-formatos.json`,
 * gerada no ensaio do banco), as escritas e a tradução das recusas pelo
 * SQLSTATE e pelo código do `detail`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import * as d from '@/lib/dados/catalogo-administracao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { aplicarAmbiente } from './apoio/ambiente';

const F = JSON.parse(readFileSync('tests/fixtures/catalogo-administracao-formatos.json', 'utf8')) as Record<string, unknown>;

function cliente(resposta: { data?: unknown; error?: unknown } | Error) {
  const chamadas: { nome: string; args: Record<string, unknown> }[] = [];
  return {
    chamadas,
    rpc: async (nome: string, args: Record<string, unknown>) => {
      chamadas.push({ nome, args });
      if (resposta instanceof Error) throw resposta;
      return { data: resposta.data ?? null, error: resposta.error ?? null };
    },
  };
}

describe('leituras: a forma real passa nos esquemas estritos', () => {
  it.each([
    ['catalogo', (c: d.ClienteCatalogoAdministracao) => d.lerCatalogo(c, { busca: null, situacao: null, portalId: null, pagina: 1 })],
    ['item', (c: d.ClienteCatalogoAdministracao) => d.lerItem(c, 3)],
    ['item_novo', (c: d.ClienteCatalogoAdministracao) => d.lerItem(c, null)],
    ['modelos', (c: d.ClienteCatalogoAdministracao) => d.lerModelos(c, null)],
    ['modelo', (c: d.ClienteCatalogoAdministracao) => d.lerModelos(c, 1)],
    ['portais', (c: d.ClienteCatalogoAdministracao) => d.lerPortais(c, null)],
    ['portal', (c: d.ClienteCatalogoAdministracao) => d.lerPortais(c, 'adc-rh')],
  ])('%s', async (chave, ler) => {
    const r = await ler(cliente({ data: F[chave] }));
    expect(r.ok).toBe(true);
  });
  it('nulo (inexistente) passa nas leituras que o admitem', async () => {
    expect(await d.lerItem(cliente({ data: null }), 9)).toEqual({ ok: true, valor: null });
    expect(await d.lerPortais(cliente({ data: null }), 'x')).toEqual({ ok: true, valor: null });
    expect(await d.lerModelos(cliente({ data: null }), 9)).toEqual({ ok: true, valor: null });
  });
  it('chave a mais na leitura é falha de dependência', async () => {
    const c = { ...(F.catalogo as object), extra: 1 };
    await expect(d.lerCatalogo(cliente({ data: c }), { busca: null, situacao: null, portalId: null, pagina: 1 })).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  it('os argumentos vão com os nomes da RPC', async () => {
    const c = cliente({ data: F.catalogo });
    await d.lerCatalogo(c, { busca: 'a', situacao: 'publicado', portalId: 2, pagina: 3 });
    expect(c.chamadas[0]).toEqual({ nome: 'ler_catalogo_da_administracao', args: { p_busca: 'a', p_situacao: 'publicado', p_portal_id: 2, p_pagina: 3 } });
  });
});

describe('escritas', () => {
  const gravado = { id: 1, atualizado_em: '2026-12-26T10:00:00+00:00' };
  it('cada escrita chama a RPC certa e lê a resposta', async () => {
    const casos: [string, unknown, (c: d.ClienteCatalogoAdministracao) => Promise<unknown>][] = [
      ['salvar_categoria_do_catalogo', gravado, (c) => d.salvarCategoria(c, null, null, { portal_id: 1, nome: 'A', descricao: null, icone: null, ativo: true }, 'k')],
      ['mover_categoria_do_catalogo', { ...gravado, movida: true }, (c) => d.moverCategoria(c, 1, 'v', 'subir', 'k')],
      ['salvar_item_do_catalogo', gravado, (c) => d.salvarItem(c, 1, 'v', {} as d.DadosDoItem, 'k')],
      ['publicar_item_do_catalogo', { ...gravado, publicado: true }, (c) => d.publicarItem(c, 1, 'v', true, 'k')],
      ['salvar_rascunho_do_formulario', gravado, (c) => d.salvarRascunho(c, 1, 'v', [], 'k')],
      ['publicar_formulario_do_item', { ...gravado, versao: 2, carrinhos: 0, avisos: ['item_anonimo'] }, (c) => d.publicarFormulario(c, 1, 'v', 'k')],
      ['salvar_aprovacoes_do_item', { ...gravado, niveis: 1 }, (c) => d.salvarAprovacoes(c, 1, 'v', [], null, false, 'k')],
      ['salvar_modelo_de_tarefas', gravado, (c) => d.salvarModelo(c, null, null, { nome: 'M', descricao: null, ativo: true, etapas: [] }, 'k')],
      ['salvar_portal', { ...gravado, slug: 'rh' }, (c) => d.salvarPortal(c, null, null, {} as d.DadosDoPortal, 'k')],
      // Spec 0032, seção 17.
      ['ler_identidade_do_portal', { cor_primaria: '#14603A', texto_boas_vindas: null, atualizado_em: 'v', cor_da_instalacao: '#1F4E79' }, (c) => d.lerIdentidadeDoPortal(c, 1)],
      ['ler_identidade_do_portal', null, (c) => d.lerIdentidadeDoPortal(c, 99)],
      ['salvar_identidade_do_portal', { atualizado_em: 'v2' }, (c) => d.salvarIdentidadeDoPortal(c, 1, 'v', null, 'Olá', 'k')],
      ['ler_marca_da_instalacao', { cor_primaria: '#1F4E79', atualizado_em: 'v' }, (c) => d.lerMarcaDaInstalacao(c)],
      ['salvar_marca_da_instalacao', { atualizado_em: 'v2' }, (c) => d.salvarMarcaDaInstalacao(c, 'v', null, 'k')],
    ];
    for (const [nome, data, chamar] of casos) {
      const c = cliente({ data });
      expect(await chamar(c)).toEqual({ ok: true, valor: data });
      expect(c.chamadas[0]!.nome).toBe(nome);
    }
  });
  it('a marca manda a cor vazia como texto vazio, e o contraste recusado vira a mensagem da cor', async () => {
    const c = cliente({ data: { atualizado_em: 'v2' } });
    await d.salvarMarcaDaInstalacao(c, 'v', null, 'k');
    expect(c.chamadas[0]!.args).toEqual({ p_atualizado_em: 'v', p_dados: { cor_primaria: '' }, p_id_correlacao: 'k' });
    const r = await d.salvarIdentidadeDoPortal(cliente({ error: { code: '23514', details: 'contraste' } }), 1, 'v', '#777777', null, 'k');
    expect(r).toMatchObject({ ok: false, erro: { codigo: 'regra_violada', message: expect.stringContaining('4,5:1') } });
    await expect(d.lerMarcaDaInstalacao(cliente({ data: { cor_primaria: 'azul', atualizado_em: 'v' } }))).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  it('recusa conhecida vira ErroDoCatalogo com o detalhe', async () => {
    const r = await d.publicarItem(cliente({ error: { code: '23514', details: 'requisitos:formulario', message: 'x' } }), 1, 'v', true, 'k');
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erro).toBeInstanceOf(d.ErroDoCatalogo);
    expect(r.erro).toMatchObject({ codigo: 'regra_violada', detalhe: 'requisitos:formulario' });
    expect(r.erro.message).toContain('formulário publicado');
  });
  it.each([
    ['42501', null, 'sem_permissao'], ['40001', 'versao', 'conflito_de_versao'], ['40P01', null, 'conflito_de_versao'],
    ['P0002', 'item', 'nao_encontrado'], ['22023', 'icone', 'entrada_invalida'], ['23505', 'slug', 'regra_violada'],
  ])('%s vira %s', async (code, details, codigo) => {
    const r = await d.salvarPortal(cliente({ error: { code, details } }), 1, 'v', {} as d.DadosDoPortal, 'k');
    expect(r).toMatchObject({ ok: false, erro: { codigo } });
  });
  it('erro desconhecido, sem código ou exceção do cliente é falha de dependência', async () => {
    await expect(d.salvarPortal(cliente({ error: { code: 'XX000' } }), 1, 'v', {} as d.DadosDoPortal, 'k')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(d.salvarPortal(cliente({ error: {} }), 1, 'v', {} as d.DadosDoPortal, 'k')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(d.salvarPortal(cliente(new Error('rede')), 1, 'v', {} as d.DadosDoPortal, 'k')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  it('criarAcessoDados expõe o grupo e repassa ao cliente', async () => {
    aplicarAmbiente(vi.stubEnv);
    const { criarAcessoDados } = await import('@/lib/dados');
    const c = cliente({ data: gravado });
    const dados = criarAcessoDados(c as never);
    await dados.catalogoAdministracao.salvarModelo(null, null, { nome: 'M', descricao: null, ativo: true, etapas: [] }, 'k');
    await dados.catalogoAdministracao.salvarCategoria(1, 'v', { nome: 'A', descricao: null, icone: null, ativo: true }, 'k');
    await dados.catalogoAdministracao.salvarItem(1, 'v', {} as d.DadosDoItem, 'k');
    await dados.catalogoAdministracao.salvarRascunho(1, 'v', [], 'k');
    expect(c.chamadas.map((x) => x.nome)).toEqual([
      'salvar_modelo_de_tarefas', 'salvar_categoria_do_catalogo', 'salvar_item_do_catalogo', 'salvar_rascunho_do_formulario',
    ]);
    await criarAcessoDados(cliente({ data: { ...gravado, slug: 'rh' } }) as never).catalogoAdministracao.salvarPortal(1, 'v', {} as d.DadosDoPortal, 'k');
    // Spec 0032, seção 17: as quatro da identidade e da marca, pelo acesso e pelo caso de uso.
    const versao = { atualizado_em: 'v2' };
    const ca = await import('@/lib/casos-de-uso/administracao/catalogo');
    const ctx = (data: unknown) => ({ dados: criarAcessoDados(cliente({ data }) as never), idCorrelacao: 'k' }) as never;
    expect(await ca.lerIdentidadeDoPortal(ctx(null), 1)).toEqual({ ok: true, valor: null });
    expect(await ca.lerMarcaDaInstalacao(ctx({ cor_primaria: '#1F4E79', atualizado_em: 'v' }))).toMatchObject({ ok: true });
    expect(await ca.salvarIdentidadeDoPortal(ctx(versao), { id: 1, atualizadoEm: 'v', cor: null, texto: null })).toMatchObject({ ok: true });
    expect(await ca.salvarMarcaDaInstalacao(ctx(versao), { atualizadoEm: 'v', cor: '#1E2B47' })).toMatchObject({ ok: true });
    const l = cliente({ data: { ...gravado, movida: false } });
    await criarAcessoDados(l as never).catalogoAdministracao.moverCategoria(1, 'v', 'descer', 'k');
    const p = cliente({ data: { ...gravado, publicado: false } });
    await criarAcessoDados(p as never).catalogoAdministracao.publicarItem(1, 'v', false, 'k');
    const f = cliente({ data: { ...gravado, versao: 1, carrinhos: 0, avisos: [] } });
    await criarAcessoDados(f as never).catalogoAdministracao.publicarFormulario(1, 'v', 'k');
    const a = cliente({ data: { ...gravado, niveis: 0 } });
    await criarAcessoDados(a as never).catalogoAdministracao.salvarAprovacoes(1, 'v', [], null, true, 'k');
    for (const [nome, chamar] of [
      ['catalogo', (x: never) => criarAcessoDados(x).catalogoAdministracao.lerCatalogo({ busca: null, situacao: null, portalId: null, pagina: 1 })],
      ['item', (x: never) => criarAcessoDados(x).catalogoAdministracao.lerItem(3)],
      ['modelos', (x: never) => criarAcessoDados(x).catalogoAdministracao.lerModelos(null)],
      ['portais', (x: never) => criarAcessoDados(x).catalogoAdministracao.lerPortais(null)],
    ] as const) expect((await chamar(cliente({ data: F[nome] }) as never)).ok).toBe(true);
  });
});
