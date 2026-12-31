// Revisões, data de rever, avaliação e Markdown dos artigos (spec 0035,
// entrega A: RF-BC01 a RF-BC08), com o cliente do Supabase simulado. O banco
// decide quem lê e quem grava; aqui, a forma das chamadas e das respostas.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso } from './apoio/supabase-falso';
import type { ContextoConhecimento } from '@/lib/casos-de-uso/conhecimento/artigos';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));
class Interrupcao extends Error {
  constructor(readonly tipo: string) {
    super(tipo);
  }
}
vi.mock('next/navigation', () => ({
  redirect: () => { throw new Interrupcao('redirect'); },
  forbidden: () => { throw new Interrupcao('forbidden'); },
  notFound: () => { throw new Interrupcao('notFound'); },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }),
}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));
vi.mock('@/lib/dados/limite', () => ({ limitador: () => ({ permitir: async () => true, zerar: async () => undefined }) }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  artigos: typeof import('@/lib/casos-de-uso/conhecimento/artigos');
  leitura: typeof import('@/lib/casos-de-uso/conhecimento/leitura');
  revisoes: typeof import('@/lib/casos-de-uso/conhecimento/revisoes');
  acoes: typeof import('@/app/_acoes/conhecimento');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    artigos: await import('@/lib/casos-de-uso/conhecimento/artigos'),
    leitura: await import('@/lib/casos-de-uso/conhecimento/leitura'),
    revisoes: await import('@/lib/casos-de-uso/conhecimento/revisoes'),
    acoes: await import('@/app/_acoes/conhecimento'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });
const ok = (data: unknown) => ({ data, error: null });


function artigoJson(extra: Record<string, unknown> = {}) {
  return {
    id: 5, numero: 'KB0000005', slug: 'kb0000005', titulo: 'VPN desconecta', resumo: null,
    corpo: 'Passo', palavras_chave: ['vpn'], estado: 'rascunho', visibilidade: 'interno',
    erro_conhecido: false, sintomas: null, causa: null, contorno: null, versao: 2, versao_publicada: null, publicado_em: null,
    revisado_em: null, arquivado_em: null, revisao_pedida_em: null, categoria: { id: 1, nome: 'Rede' }, servico: null,
    autor: { id: 9, nome: 'Ana' }, duplicado_de: null, portais: [], proxima_versao: null, problema: null, usos: 0, usos_na_resolucao: 0,
    permissoes: { editar: true, publicar: true, arquivar: true, tornar_publico: true }, ...extra,
  };
}

function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}): ContextoConhecimento {
  cliente = criarClienteFalso({
    rpcPor: (nome) => respostas[nome] ?? (nome === 'ler_artigo' ? ok(artigoJson()) : undefined),
  });
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date('2026-12-10T12:00:00Z') };
}
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
const argumentos = (nome: string) => chamadasDe(cliente, `rpc:${nome}`)[0]![0] as Record<string, unknown>;
const REVISAO = { numero: 2, titulo: 'VPN', origem: 'gravacao', comentario: 'ajuste', restaurada_de: null,
  criado_em: '2026-12-01T10:00:00Z', autor: 'Ana', publicada: false, no_ar: null };
const INTEIRA = (numero: number, corpo: string) => ({ numero, titulo: 'VPN', resumo: null, corpo, sintomas: null, causa: null, contorno: null,
  criado_em: '2026-12-01T10:00:00Z' });

describe('histórico e comparação (RF-BC04)', () => {
  test('lê pelo id do artigo e devolve as revisões', async () => {
    const r = await m.revisoes.lerHistorico(contexto({ ler_historico_artigo: ok({ revisoes: [REVISAO], pode_restaurar: true, pode_conferir: false }) }),
      { numero: 'KB0000005' });
    expect(r.ok && r.valor.revisoes[0]!.comentario).toBe('ajuste');
    expect(argumentos('ler_historico_artigo')).toEqual({ p_artigo_id: 5 });
  });
  test('nulo, artigo invisível e formato fora do esquema', async () => {
    expect(recusa(await m.revisoes.lerHistorico(contexto({ ler_historico_artigo: ok(null) }), { numero: 'KB0000005' })))
      .toEqual(['nao_encontrado', M.revisaoInexistente]);
    expect(recusa(await m.revisoes.lerHistorico(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005' }))[0]).toBe('nao_encontrado');
    expect(recusa(await m.revisoes.lerHistorico(contexto({ ler_historico_artigo: erroDb('42501') }), { numero: 'KB0000005' }))[0]).toBe('sem_permissao');
    await expect(m.revisoes.lerHistorico(contexto({ ler_historico_artigo: ok({ revisoes: [{ ...REVISAO, extra: 1 }], pode_restaurar: true, pode_conferir: false }) }),
      { numero: 'KB0000005' })).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('compara duas revisões e recusa a que não existe', async () => {
    const c = contexto({ ler_revisao_artigo: ok(INTEIRA(1, 'a')) });
    const r = await m.revisoes.compararRevisoes(c, { numero: 'KB0000005', de: 1, com: 2 });
    expect(r.ok && r.valor.de.corpo).toBe('a');
    expect(chamadasDe(cliente, 'rpc:ler_revisao_artigo').map((x) => x[0])).toEqual([{ p_artigo_id: 5, p_numero: 1 }, { p_artigo_id: 5, p_numero: 2 }]);
    expect(recusa(await m.revisoes.compararRevisoes(contexto({ ler_revisao_artigo: ok(null) }), { numero: 'KB0000005', de: 1, com: 2 }))[0])
      .toBe('nao_encontrado');
    expect(recusa(await m.revisoes.compararRevisoes(contexto({ ler_revisao_artigo: erroDb('42501') }), { numero: 'KB0000005', de: 1, com: 2 }))[0])
      .toBe('sem_permissao');
    expect(recusa(await m.revisoes.compararRevisoes(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005', de: 1, com: 2 }))[0])
      .toBe('nao_encontrado');
  });
  test('o segundo lado com erro também recusa', async () => {
    let n = 0;
    cliente = criarClienteFalso({ rpcPor: (nome) => (nome === 'ler_artigo' ? ok(artigoJson())
      : nome === 'ler_revisao_artigo' ? (++n === 1 ? ok(INTEIRA(1, 'a')) : erroDb('42501')) : undefined) });
    const c: ContextoConhecimento = { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date() };
    expect(recusa(await m.revisoes.compararRevisoes(c, { numero: 'KB0000005', de: 1, com: 2 }))[0]).toBe('sem_permissao');
  });
});

describe('gravar com comentário e restaurar (RF-BC01, RF-BC04)', () => {
  const entrada = { numero: 'KB0000005', versao: 2, titulo: 'VPN desconecta', corpo: 'Passo', resumo: null, categoriaId: 1, servicoId: null,
    palavrasChave: ['vpn'], erroConhecido: false, problemaId: null, sintomas: null, causa: null, contorno: null };
  test('com comentário, a gravação vai pela RPC nova; sem, pela antiga', async () => {
    const salvo = ok({ id: 5, versao: 3, proxima_versao: null });
    const c = contexto({ salvar_artigo_com_comentario: salvo, salvar_artigo: salvo });
    expect((await m.artigos.salvarArtigo(c, { ...entrada, comentario: 'corrigi o passo' })).ok).toBe(true);
    expect(argumentos('salvar_artigo_com_comentario')).toMatchObject({ p_artigo_id: 5, p_versao: 2, p_comentario: 'corrigi o passo' });
    expect(chamadasDe(cliente, 'rpc:salvar_artigo')).toHaveLength(0);
    const c2 = contexto({ salvar_artigo: salvo });
    expect((await m.artigos.salvarArtigo(c2, entrada)).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:salvar_artigo_com_comentario')).toHaveLength(0);
    // O editor sempre manda o campo: vazio chega como nulo e vai pela antiga.
    const c3 = contexto({ salvar_artigo: salvo });
    expect((await m.artigos.salvarArtigo(c3, { ...entrada, comentario: null })).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:salvar_artigo_com_comentario')).toHaveLength(0);
  });
  test('restaurar confere a versão e manda a revisão', async () => {
    const c = contexto({ restaurar_revisao_artigo: ok({ id: 5, versao: 3, proxima_versao: null }) });
    expect((await m.revisoes.restaurarRevisao(c, { numero: 'KB0000005', versao: 2, revisao: 1 })).ok).toBe(true);
    expect(argumentos('restaurar_revisao_artigo')).toEqual({ p_artigo_id: 5, p_versao: 2, p_numero: 1, p_id_correlacao: CORRELACAO });
    expect(recusa(await m.revisoes.restaurarRevisao(contexto(), { numero: 'KB0000005', versao: 1, revisao: 1 }))[0]).toBe('conflito_de_versao');
  });
});

describe('selos, rever e meu trabalho (RF-BC03, RF-BC05, RF-BC08)', () => {
  test('conferir selos', async () => {
    const r = await m.revisoes.conferirSelos(contexto({ conferir_selos_artigo: ok({ revisoes: 4, quebrada_em: null }) }), { numero: 'KB0000005' });
    expect(r.ok && r.valor).toEqual({ revisoes: 4, quebrada_em: null });
    expect(recusa(await m.revisoes.conferirSelos(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005' }))[0]).toBe('nao_encontrado');
  });
  test('rever até: data fora da faixa vira a mensagem própria', async () => {
    const c = contexto({ definir_rever_ate_artigo: ok({ rever_ate: '2027-06-01' }) });
    expect((await m.revisoes.definirReverAte(c, { numero: 'KB0000005', data: '2027-06-01' })).ok).toBe(true);
    expect(argumentos('definir_rever_ate_artigo')).toEqual({ p_artigo_id: 5, p_data: '2027-06-01', p_id_correlacao: CORRELACAO });
    expect(recusa(await m.revisoes.definirReverAte(contexto({ definir_rever_ate_artigo: erroDb('22023') }), { numero: 'KB0000005', data: '2099-01-01' })))
      .toEqual(['entrada_invalida', M.reverAteForaDaFaixa]);
    expect(recusa(await m.revisoes.definirReverAte(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005', data: null }))[0])
      .toBe('nao_encontrado');
  });
  test('meu trabalho: nulo vira listas vazias e o erro passa', async () => {
    const vazio = await m.revisoes.lerMeuTrabalhoNaBase(contexto({ ler_meu_trabalho_na_base: ok(null) }));
    expect(vazio.ok && vazio.valor).toEqual({ rascunhos: [], a_rever: [] });
    const cheio = await m.revisoes.lerMeuTrabalhoNaBase(contexto({ ler_meu_trabalho_na_base: ok({
      rascunhos: [{ numero: 'KB0000005', titulo: 'VPN', atualizado_em: '2026-12-01T10:00:00Z' }],
      a_rever: [{ numero: 'KB0000006', titulo: 'Wi-Fi', rever_ate: '2026-11-01' }] }) }));
    expect(cheio.ok && cheio.valor.a_rever[0]!.rever_ate).toBe('2026-11-01');
    expect(recusa(await m.revisoes.lerMeuTrabalhoNaBase(contexto({ ler_meu_trabalho_na_base: erroDb('42501') })))[0]).toBe('sem_permissao');
  });
});

describe('avaliação (RF-BC06)', () => {
  test('o comentário só vai no "não"; o limite vira a mensagem própria', async () => {
    const c = contexto({ avaliar_artigo: ok({ ajudou: true }) });
    expect((await m.revisoes.avaliarArtigo(c, { numero: 'KB0000005', ajudou: true, comentario: 'ignorado' })).ok).toBe(true);
    expect(argumentos('avaliar_artigo')).toEqual({ p_numero: 'KB0000005', p_ajudou: true, p_comentario: null });
    contexto({ avaliar_artigo: ok({ ajudou: false }) });
    await m.revisoes.avaliarArtigo({ dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date() },
      { numero: 'KB0000005', ajudou: false, comentario: 'faltou o passo 3' });
    expect(argumentos('avaliar_artigo')).toEqual({ p_numero: 'KB0000005', p_ajudou: false, p_comentario: 'faltou o passo 3' });
    expect(recusa(await m.revisoes.avaliarArtigo(contexto({ avaliar_artigo: erroDb('54000') }), { numero: 'KB0000005', ajudou: true, comentario: null })))
      .toEqual(['limite_de_taxa', M.muitasAvaliacoes]);
  });
  test('extras: formato estrito e nulo', async () => {
    const r = await m.revisoes.lerExtrasDoArtigo(contexto({ ler_extras_do_artigo: ok({ rever_ate: null, minha: { ajudou: false, comentario: null },
      avaliacoes: { sim: 2, nao: 1, comentarios: [{ comentario: 'x', em: '2026-12-01T10:00:00Z' }] } }) }), 'KB0000005');
    expect(r.ok && r.valor?.avaliacoes?.sim).toBe(2);
    expect(argumentos('ler_extras_do_artigo')).toEqual({ p_numero: 'KB0000005' });
    const nulo = await m.revisoes.lerExtrasDoArtigo(contexto({ ler_extras_do_artigo: ok(null) }), 'KB0000005');
    expect(nulo.ok && nulo.valor).toBeNull();
    await expect(m.revisoes.lerExtrasDoArtigo(contexto({ ler_extras_do_artigo: ok({ rever_ate: null, minha: null }) }), 'KB0000005'))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('entradas (RF-BC01, RF-BC05, RF-BC06)', () => {
  test('comentário da gravação: corta espaços, vazio é nulo, acima de 300 recusa', async () => {
    const { EsquemaSalvarArtigo, EsquemaDefinirReverAte, EsquemaAvaliarArtigo, EsquemaRestaurarRevisao } = await import('@/lib/dominio/conhecimento/entradas');
    const base = { numero: 'KB0000005', versao: 2, titulo: 'VPN desconecta', corpo: 'Passo' };
    expect(EsquemaSalvarArtigo.safeParse({ ...base, comentario: '  ' }).data?.comentario).toBeNull();
    expect(EsquemaSalvarArtigo.safeParse({ ...base, comentario: ' ok ' }).data?.comentario).toBe('ok');
    expect(EsquemaSalvarArtigo.safeParse({ ...base, comentario: 'x'.repeat(301) }).success).toBe(false);
    expect(EsquemaDefinirReverAte.safeParse({ numero: 'KB0000005', data: '2027-01-31' }).success).toBe(true);
    expect(EsquemaDefinirReverAte.safeParse({ numero: 'KB0000005', data: '31/01/2027' }).success).toBe(false);
    expect(EsquemaDefinirReverAte.safeParse({ numero: 'KB0000005', data: '' }).data?.data).toBeNull();
    expect(EsquemaAvaliarArtigo.safeParse({ numero: 'KB0000005', ajudou: 'sim' }).data?.ajudou).toBe(true);
    expect(EsquemaAvaliarArtigo.safeParse({ numero: 'KB0000005', ajudou: 'nao', comentario: 'x'.repeat(1001) }).success).toBe(false);
    expect(EsquemaAvaliarArtigo.safeParse({ numero: 'KB0000005', ajudou: 'talvez' }).success).toBe(false);
    expect(EsquemaAvaliarArtigo.safeParse({ numero: 'KB0000005', ajudou: 'nao', comentario: '   ' }).data?.comentario).toBeNull();
    expect(EsquemaAvaliarArtigo.safeParse({ numero: 'KB0000005', ajudou: 'nao', comentario: ' faltou ' }).data?.comentario).toBe('faltou');
    // Valor que não é texto não passa pelo corte de espaços e é recusado.
    expect(EsquemaSalvarArtigo.safeParse({ ...base, comentario: 5 }).success).toBe(false);
    expect(EsquemaAvaliarArtigo.safeParse({ numero: 'KB0000005', ajudou: 'nao', comentario: 5 }).success).toBe(false);
    expect(EsquemaRestaurarRevisao.safeParse({ numero: 'KB0000005', versao: '2', revisao: '1' }).success).toBe(true);
    expect(EsquemaRestaurarRevisao.safeParse({ numero: 'KB0000005', versao: '2', revisao: '0' }).success).toBe(false);
  });
});

describe('domínio das revisões (sem Zod)', () => {
  test('textos, datas e Markdown', async () => {
    const d = await import('@/lib/dominio/conhecimento/revisoes');
    expect(d.textoDosSelos({ revisoes: 1, quebrada_em: null })).toBe('O selo da única revisão confere.');
    expect(d.textoDosSelos({ revisoes: 3, quebrada_em: null })).toContain('3 revisões');
    expect(d.textoDosSelos({ revisoes: 3, quebrada_em: 2 })).toContain('revisão 2');
    expect(d.hojeEmBrasilia(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31');
    expect(d.reverVencido(null, '2026-12-31')).toBe(false);
    expect(d.reverVencido('2026-12-30', '2026-12-31')).toBe(true);
    expect(d.reverVencido('2026-12-31', '2026-12-31')).toBe(false);
    expect(d.dataCurta('2027-03-05')).toBe('05/03/2027');
    expect(d.dataCurta('outra')).toBe('outra');
    expect(d.ROTULOS_DAS_ORIGENS.herdada).toBe('Anterior ao histórico');
    expect(d.markdownDoArtigo({ titulo: ' VPN\n desconecta ', resumo: 'Resumo', corpo: 'Passo\n', erro_conhecido: false,
      sintomas: 'S', causa: null, contorno: null })).toBe('# VPN desconecta\n\nResumo\n\nPasso\n');
    expect(d.markdownDoArtigo({ titulo: 'E', resumo: null, corpo: 'C', erro_conhecido: true, sintomas: 'S', causa: null, contorno: 'K' }))
      .toBe('# E\n\nC\n\n## Sintomas\n\nS\n\n## Solução de contorno\n\nK\n');
  });
});

describe('Server Actions (RF-BC06)', () => {
  test('avaliar exige sessão e manda o número', async () => {
    cliente = criarClienteFalso({ rpcPor: (nome) => (nome === 'avaliar_artigo' ? ok({ ajudou: true })
      : nome === 'minha_autorizacao' ? ok([{ papeis: ['solicitante'], lote_demo_id: null }]) : undefined) });
    const fd = new FormData();
    fd.set('numero', 'KB0000005');
    fd.set('ajudou', 'sim');
    const r = await m.acoes.avaliarArtigo(null, fd);
    expect(r.ok).toBe(true);
    expect(argumentos('avaliar_artigo')).toEqual({ p_numero: 'KB0000005', p_ajudou: true, p_comentario: null });
  });
});

describe('citações (RF-BC11, RF-BC12)', () => {
  test('o console resolve os citados e marca o resto; o índice vem do corpo', async () => {
    const c = contexto({
      ler_artigo: ok(artigoJson({ corpo: '## Passo\n## Outro\n[VPN](kb0000001) e [X](KB0000009)' })),
      resolver_artigos_citados: ok([{ numero: 'KB0000001', slug: 'vpn' }]),
    });
    const r = await m.leitura.lerArtigo(c, { numero: 'KB0000005' });
    expect(r.ok && r.valor.corpoHtml).toContain('<a href="/conhecimento/KB0000001">VPN</a>');
    expect(r.ok && r.valor.corpoHtml).toContain('link-indisponivel');
    expect(r.ok && r.valor.indice.map((t) => t.id)).toEqual(['secao-passo', 'secao-outro']);
    expect(argumentos('resolver_artigos_citados')).toEqual({ p_numeros: ['KB0000001', 'KB0000009'], p_portal_id: null });
  });
  test('sem citação não consulta; a falha volta sem mapa', async () => {
    await m.leitura.lerArtigo(contexto(), { numero: 'KB0000005' });
    expect(chamadasDe(cliente, 'rpc:resolver_artigos_citados')).toHaveLength(0);
    const c = contexto({ ler_artigo: ok(artigoJson({ corpo: '[VPN](KB0000001)' })), resolver_artigos_citados: erroDb('XX000') });
    const r = await m.leitura.lerArtigo(c, { numero: 'KB0000005' });
    expect(r.ok && r.valor.corpoHtml).toBe('<p>VPN</p>');
    const c2 = contexto({ ler_artigo: ok(artigoJson({ corpo: '[VPN](KB0000001)' })), resolver_artigos_citados: erroDb('42501') });
    expect((await m.leitura.lerArtigo(c2, { numero: 'KB0000005' })).ok).toBe(true);
  });
  test('o portal leva à página do portal pelo slug', async () => {
    const c = contexto({ resolver_artigos_citados: ok([{ numero: 'KB0000001', slug: 'vpn' }]) });
    const mapa = await m.leitura.mapaDosCitados(c, ['[VPN](KB0000001)'], { id: 3, slug: 'ti' });
    expect(mapa?.get('KB0000001')).toBe('/portais/ti/artigos/vpn');
    expect(argumentos('resolver_artigos_citados')).toEqual({ p_numeros: ['KB0000001'], p_portal_id: 3 });
  });
  test('citado por: lista, nulo vira vazio e o erro passa', async () => {
    const r = await m.revisoes.lerCitadoPor(contexto({ ler_citado_por: ok([{ numero: 'KB0000002', titulo: 'Outro' }]) }), 5);
    expect(r.ok && r.valor).toEqual([{ numero: 'KB0000002', titulo: 'Outro' }]);
    const n = await m.revisoes.lerCitadoPor(contexto({ ler_citado_por: ok(null) }), 5);
    expect(n.ok && n.valor).toEqual([]);
    expect(recusa(await m.revisoes.lerCitadoPor(contexto({ ler_citado_por: erroDb('42501') }), 5))[0]).toBe('sem_permissao');
  });
});

describe('imagens do artigo (RF-BC22)', () => {
  const comDetalhe = (code: string, details: string) => ({ data: null, error: { code, details, message: 'interno' } });
  const enviar = (resposta: { data: unknown; error: unknown }) => contexto({ anexar_imagem_artigo: resposta }).dados.conhecimento.anexarImagemArtigo(5, 'iVBO');
  test('envia e traduz cada recusa', async () => {
    const id = '0b5e8a3c-1d2f-4a5b-8c9d-0e1f2a3b4c5d';
    const r = await enviar(ok({ id, tipo: 'image/png' }));
    expect(r.ok && r.valor).toEqual({ id, tipo: 'image/png' });
    expect(argumentos('anexar_imagem_artigo')).toEqual({ p_artigo_id: 5, p_base64: 'iVBO' });
    expect(recusa(await enviar(comDetalhe('22023', 'tamanho')))[1]).toBe(M.imagemGrande);
    expect(recusa(await enviar(comDetalhe('22023', 'tipo')))[1]).toBe(M.imagemInvalida);
    expect(recusa(await enviar(comDetalhe('23514', 'teto')))[1]).toBe(M.imagensDemais);
    expect(recusa(await enviar(erroDb('54000')))[0]).toBe('limite_de_taxa');
    expect(recusa(await enviar(erroDb('42501')))[0]).toBe('sem_permissao');
    await expect(enviar(erroDb('XX000'))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(enviar(ok({ id: 'x', tipo: 'image/svg+xml' }))).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('a leitura devolve a imagem ou nulo; o cliente que cai é falha de dependência', async () => {
    const ler = (resposta: { data: unknown; error: unknown }) => contexto({ ler_imagem_artigo: resposta }).dados.conhecimento.lerImagemArtigo('id');
    const r = await ler(ok({ tipo: 'image/gif', base64: 'R0lG' }));
    expect(r.ok && r.valor).toEqual({ tipo: 'image/gif', base64: 'R0lG' });
    const n = await ler(ok(null));
    expect(n.ok && n.valor).toBeNull();
    const quebrado = contexto();
    vi.spyOn(cliente, 'rpc').mockImplementationOnce(() => { throw new Error('rede'); });
    await expect(quebrado.dados.conhecimento.anexarImagemArtigo(1, 'x')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});
