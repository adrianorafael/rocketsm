// Casos de uso, acesso a dados e Server Actions da base de conhecimento, com
// o cliente do Supabase simulado (spec 0010: RF-K01 a RF-K19; CT-K14 a
// CT-K18 e CT-K20; ADR 0025, CTRL-045). O HTML do artigo é montado na leitura:
// o `<script>` gravado direto pela Data API sai escapado (CT-K11).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, LINHA_PADRAO } from './apoio/supabase-falso';
import type { ContextoConhecimento } from '@/lib/casos-de-uso/conhecimento/artigos';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as MR } from '@/lib/dominio/registros/mensagens';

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
  notas: typeof import('@/lib/casos-de-uso/registros/notas');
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
    notas: await import('@/lib/casos-de-uso/registros/notas'),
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

/** O jsonb de public.ler_artigo: rascunho interno que a pessoa edita e publica. */
function artigoJson(extra: Record<string, unknown> = {}) {
  return {
    id: 5, numero: 'KB0000005', slug: 'kb0000005', titulo: 'VPN desconecta', resumo: null,
    corpo: '<script>alert(1)</script>\n**Passo**', palavras_chave: ['vpn'], estado: 'rascunho', visibilidade: 'interno',
    erro_conhecido: false, sintomas: null, causa: null, contorno: null, versao: 2, versao_publicada: null, publicado_em: null,
    revisado_em: null, arquivado_em: null, revisao_pedida_em: null, categoria: { id: 1, nome: 'Rede' }, servico: null,
    autor: { id: 9, nome: 'Ana' }, duplicado_de: null, portais: [], proxima_versao: null, problema: null, usos: 0, usos_na_resolucao: 0,
    permissoes: { editar: true, publicar: true, arquivar: true, tornar_publico: true }, ...extra,
  };
}

/** Contexto com o cliente falso: `respostas` por nome de RPC (o padrão de ler_artigo é o rascunho acima). */
function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}): ContextoConhecimento {
  cliente = criarClienteFalso({
    rpcPor: (nome) => respostas[nome] ?? (nome === 'ler_artigo' ? ok(artigoJson()) : undefined),
  });
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date('2026-12-10T12:00:00Z') };
}
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
const argumentos = (nome: string) => chamadasDe(cliente, `rpc:${nome}`)[0]![0] as Record<string, unknown>;
const CONTEUDO = { titulo: 'VPN desconecta', corpo: 'Passo', resumo: null, categoriaId: 1, servicoId: null, palavrasChave: [' VPN '],
  erroConhecido: false, problemaId: null, sintomas: null, causa: null, contorno: null };

describe('acesso a dados: tradução e formato (CT-K14)', () => {
  test('SQLSTATE conhecido vira código do domínio, sem a mensagem do banco', async () => {
    for (const [sqlstate, codigoEsperado] of [['42501', 'sem_permissao'], ['P0002', 'nao_encontrado'], ['40001', 'conflito_de_versao'],
      ['22023', 'entrada_invalida'], ['23514', 'regra_violada'], ['23505', 'regra_violada']] as const) {
      const r = await contexto({ ler_artigo: erroDb(sqlstate) }).dados.conhecimento.lerArtigo('KB0000005');
      expect(recusa(r)[0]).toBe(codigoEsperado);
      expect(recusa(r)[1]).not.toContain('interna');
    }
  });
  test('erro desconhecido, sem código, exceção do cliente ou formato inesperado: FalhaDeDependencia', async () => {
    await expect(contexto({ ler_artigo: erroDb('XX000') }).dados.conhecimento.lerArtigo('KB1')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(contexto({ ler_artigo: { data: null, error: {} } }).dados.conhecimento.lerArtigo('KB1')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(contexto({ ler_artigo: ok({ id: 'cinco' }) }).dados.conhecimento.lerArtigo('KB1')).rejects.toBeInstanceOf(FalhaDeDependencia);
    cliente = criarClienteFalso();
    const quebrado = { rpc: () => Promise.reject(new Error('rede')) } as unknown as Parameters<typeof m.dados.criarAcessoDados>[0];
    await expect(m.dados.criarAcessoDados(quebrado).conhecimento.lerArtigo('KB1')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('cada função chama a sua RPC com os argumentos do banco', async () => {
    const c = contexto({
      criar_artigo: ok({ id: 5, numero: 'KB0000005', versao: 1 }),
      definir_visibilidade_artigo: ok({ id: 5, versao: 3 }),
      arquivar_artigo: ok({ id: 5, versao: 3 }),
      artigos_ilegiveis_no_registro: ok(null),
      salvar_categoria_conhecimento: ok({ id: 2 }),
      buscar_artigos: ok([]), sugerir_artigos: ok([]), listar_artigos: ok([]), versoes_do_artigo: ok([]),
      ler_versao_artigo: ok(null), vinculos_do_artigo: ok([]), categorias_do_portal: ok([]), ler_artigo_do_portal: ok(null),
    });
    const d = c.dados.conhecimento;
    expect((await d.criarArtigo({ ...CONTEUDO, palavrasChave: ['vpn'] }, CORRELACAO)).ok).toBe(true);
    expect(argumentos('criar_artigo')).toMatchObject({ p_titulo: 'VPN desconecta', p_palavras_chave: ['vpn'], p_id_correlacao: CORRELACAO });
    await d.definirVisibilidade(5, 2, 'portal', [1], false, CORRELACAO);
    expect(argumentos('definir_visibilidade_artigo')).toMatchObject({ p_artigo_id: 5, p_versao: 2, p_visibilidade: 'portal', p_portais: [1] });
    await d.arquivarArtigo(5, 2, CORRELACAO);
    expect(await d.artigosIlegiveis(7, ['KB0000005'])).toEqual({ ok: true, valor: [] });
    await d.salvarCategoria({ id: null, nome: 'Rede', paiId: null, ordem: 0, icone: null, grupoId: 3, portais: [1], ativo: true }, CORRELACAO);
    expect(argumentos('salvar_categoria_conhecimento')).toMatchObject({ p_nome: 'Rede', p_grupo_id: 3, p_portais: [1] });
    await d.buscarArtigos({ termo: 'vpn', portalId: 1, categoriaId: null, limite: 10, deslocamento: 0 });
    await d.sugerirArtigos('vpn', null, 4);
    await d.listarArtigos({ termo: null, estado: 'rascunho', categoriaId: null, visibilidade: null, erroConhecido: null, limite: 20, deslocamento: 0 });
    await d.versoesDoArtigo(5);
    await d.lerVersao(5, 1);
    await d.vinculosDoArtigo(5);
    await d.categoriasDoPortal(1);
    await d.lerArtigoDoPortal('ti', 'vpn');
    expect(argumentos('sugerir_artigos')).toEqual({ p_termo: 'vpn', p_portal_id: null, p_servico_id: 4 });
    expect(argumentos('ler_artigo_do_portal')).toEqual({ p_portal_slug: 'ti', p_artigo_slug: 'vpn' });
  });
});

describe('escrita (CT-K15)', () => {
  test('criar valida antes de gravar', async () => {
    const c = contexto({ criar_artigo: ok({ id: 5, numero: 'KB0000005', versao: 1 }) });
    expect(recusa(await m.artigos.criarArtigo(c, { ...CONTEUDO, titulo: 'abc' }))).toEqual(['entrada_invalida', M.titulo]);
    expect(chamadasDe(cliente, 'rpc:criar_artigo')).toHaveLength(0);
    expect(await m.artigos.criarArtigo(c, CONTEUDO)).toEqual({ ok: true, valor: { id: 5, numero: 'KB0000005', versao: 1 } });
    expect(argumentos('criar_artigo').p_palavras_chave).toEqual(['vpn']);
  });

  test('salvar: conflito de versão, arquivado, erro conhecido fixo e gravação', async () => {
    const entrada = { numero: 'KB0000005', versao: 2, ...CONTEUDO };
    expect(recusa(await m.artigos.salvarArtigo(contexto(), { ...entrada, titulo: 'abc' }))[0]).toBe('entrada_invalida');
    expect(recusa(await m.artigos.salvarArtigo(contexto(), { ...entrada, versao: 1 }))).toEqual(['conflito_de_versao', M.conflitoDeVersao]);
    expect(recusa(await m.artigos.salvarArtigo(contexto({ ler_artigo: erroDb('P0002') }), entrada))[0]).toBe('nao_encontrado');
    expect(recusa(await m.artigos.salvarArtigo(contexto({ ler_artigo: ok(artigoJson({ estado: 'arquivado' })) }), entrada)))
      .toEqual(['regra_violada', M.arquivadoNaoMuda]);
    const ec = artigoJson({ estado: 'publicado', erro_conhecido: true, versao_publicada: 1,
      problema: { visivel: true, id: 8, numero: 'PRB0000008', estado: 'em_analise', resolvido_em: null, fechado_em: null, mudanca: null, erro_conhecido_publicado: null } });
    expect(recusa(await m.artigos.salvarArtigo(contexto({ ler_artigo: ok(ec) }), { ...entrada, erroConhecido: true, problemaId: 9 })))
      .toEqual(['regra_violada', M.erroConhecidoFixo]);
    expect(recusa(await m.artigos.salvarArtigo(contexto({ ler_artigo: ok(ec) }), entrada))).toEqual(['regra_violada', M.erroConhecidoFixo]);
    const c = contexto({ ler_artigo: ok(ec), salvar_artigo: ok({ id: 5, versao: 3, proxima_versao: 2 }) });
    expect(await m.artigos.salvarArtigo(c, { ...entrada, erroConhecido: true, problemaId: 8 })).toEqual({ ok: true, valor: { id: 5, versao: 3, proxima_versao: 2 } });
    expect(argumentos('salvar_artigo')).toMatchObject({ p_artigo_id: 5, p_versao: 2, p_problema_id: 8 });
    expect(recusa(await m.artigos.salvarArtigo(contexto({ salvar_artigo: erroDb('22023') }), entrada))).toEqual(['regra_violada', M.erroConhecidoFixo]);
  });

  test('publicar: guarda do domínio com a categoria da próxima versão', async () => {
    const entrada = { numero: 'KB0000005', versao: 2 };
    expect(recusa(await m.artigos.publicarArtigo(contexto({ ler_artigo: ok(artigoJson({ categoria: null, permissoes: { editar: false, publicar: false, arquivar: false, tornar_publico: false } })) }), entrada)))
      .toEqual(['regra_violada', M.categoriaObrigatoria]);
    const proxima = (categoria_id: number | null) => artigoJson({ estado: 'publicado', versao_publicada: 1, proxima_versao: {
      numero_versao: 2, atualizado_em: '2026-12-10T10:00:00Z', conteudo: { titulo: 'Novo título', resumo: null, corpo: 'c', palavras_chave: [],
        sintomas: null, causa: null, contorno: null, categoria_id, servico_id: null } } });
    expect(recusa(await m.artigos.publicarArtigo(contexto({ ler_artigo: ok(proxima(null)) }), entrada))).toEqual(['regra_violada', M.categoriaObrigatoria]);
    const c = contexto({ ler_artigo: ok(proxima(1)), publicar_artigo: ok({ id: 5, numero: 'KB0000005', slug: 'vpn-desconecta', versao: 3, versao_publicada: 2 }) });
    expect((await m.artigos.publicarArtigo(c, entrada)).ok).toBe(true);
    expect(recusa(await m.artigos.publicarArtigo(contexto(), { ...entrada, versao: 9 }))[0]).toBe('conflito_de_versao');
  });

  test('visibilidade: interno limpa os portais; público pede confirmação', async () => {
    const c = contexto({ definir_visibilidade_artigo: ok({ id: 5, versao: 3 }) });
    expect((await m.artigos.definirVisibilidade(c, { numero: 'KB0000005', versao: 2, visibilidade: 'interno', portais: [1], confirmacao: false })).ok).toBe(true);
    expect(argumentos('definir_visibilidade_artigo').p_portais).toEqual([]);
    expect(recusa(await m.artigos.definirVisibilidade(contexto(), { numero: 'KB0000005', versao: 2, visibilidade: 'publico', portais: [1], confirmacao: false })))
      .toEqual(['justificativa_obrigatoria', M.confirmeOPublico]);
    expect(recusa(await m.artigos.definirVisibilidade(contexto(), { numero: 'KB0000005', versao: 1, visibilidade: 'interno', portais: [], confirmacao: false }))[0])
      .toBe('conflito_de_versao');
    const p = contexto({ definir_visibilidade_artigo: ok({ id: 5, versao: 3 }) });
    await m.artigos.definirVisibilidade(p, { numero: 'KB0000005', versao: 2, visibilidade: 'portal', portais: [1, 2], confirmacao: false });
    expect(argumentos('definir_visibilidade_artigo').p_portais).toEqual([1, 2]);
  });

  test('arquivar, duplicar, restaurar, erro conhecido, vínculo e categoria', async () => {
    const pub = artigoJson({ estado: 'publicado', versao_publicada: 2 });
    expect(recusa(await m.artigos.arquivarArtigo(contexto({ ler_artigo: ok(artigoJson({ permissoes: { editar: true, publicar: true, arquivar: false, tornar_publico: false } })) }),
      { numero: 'KB0000005', versao: 2 }))).toEqual(['sem_permissao', M.semPermissaoParaArquivar]);
    expect(recusa(await m.artigos.arquivarArtigo(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005', versao: 2 }))[0]).toBe('nao_encontrado');
    expect((await m.artigos.arquivarArtigo(contexto({ arquivar_artigo: ok({ id: 5, versao: 3 }) }), { numero: 'KB0000005', versao: 2 })).ok).toBe(true);

    expect((await m.artigos.duplicarArtigo(contexto({ duplicar_artigo: ok({ id: 6, numero: 'KB0000006', versao: 1 }) }), { numero: 'KB0000005' })).ok).toBe(true);
    expect(argumentos('duplicar_artigo')).toEqual({ p_artigo_id: 5, p_id_correlacao: CORRELACAO });
    expect(recusa(await m.artigos.duplicarArtigo(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005' }))[0]).toBe('nao_encontrado');

    expect(recusa(await m.artigos.restaurarVersao(contexto(), { numero: 'KB0000005', versao: 2, numeroVersao: 1 }))).toEqual(['regra_violada', M.restaurarSoPublicado]);
    expect(recusa(await m.artigos.restaurarVersao(contexto(), { numero: 'KB0000005', versao: 1, numeroVersao: 1 }))[0]).toBe('conflito_de_versao');
    const r = contexto({ ler_artigo: ok(pub), restaurar_versao_artigo: ok({ id: 5, versao: 3, versao_publicada: 3, restaurada_de: 1 }) });
    expect(await m.artigos.restaurarVersao(r, { numero: 'KB0000005', versao: 2, numeroVersao: 1 }))
      .toEqual({ ok: true, valor: { id: 5, versao: 3, versao_publicada: 3, restaurada_de: 1 } });
    expect(recusa(await m.artigos.restaurarVersao(contexto({ ler_artigo: ok(pub), restaurar_versao_artigo: erroDb('P0002') }),
      { numero: 'KB0000005', versao: 2, numeroVersao: 1 }))).toEqual(['nao_encontrado', M.versaoInexistente]);

    expect(recusa(await m.artigos.gerarErroConhecido(contexto({ gerar_erro_conhecido: erroDb('23514') }), { problemaId: 8 })))
      .toEqual(['regra_violada', M.problemaEncerrado]);
    expect(recusa(await m.artigos.gerarErroConhecido(contexto({ gerar_erro_conhecido: erroDb('P0002') }), { problemaId: 8 })))
      .toEqual(['nao_encontrado', M.registroNaoEncontrado]);

    const v = { numero: 'KB0000005', tarefaId: 7, usadoNaResolucao: true };
    expect(recusa(await m.artigos.vincularArtigo(contexto(), v))).toEqual(['regra_violada', M.vinculoSoPublicado]);
    expect(recusa(await m.artigos.vincularArtigo(contexto({ ler_artigo: erroDb('P0002') }), v))[0]).toBe('nao_encontrado');
    expect(await m.artigos.vincularArtigo(contexto({ ler_artigo: ok(pub), vincular_artigo: ok({ id: 1, usos: 4 }) }), v)).toEqual({ ok: true, valor: { id: 1, usos: 4 } });
    expect(recusa(await m.artigos.vincularArtigo(contexto({ ler_artigo: ok(pub), vincular_artigo: erroDb('22023') }), v))).toEqual(['entrada_invalida', M.tipoNaoVincula]);

    const cat = { id: 3, nome: 'Rede', paiId: 3, ordem: 0, icone: null, grupoId: null, portais: [], ativo: true };
    expect(recusa(await m.artigos.salvarCategoria(contexto(), cat))).toEqual(['entrada_invalida', M.categoriaDoisNiveis]);
    expect(recusa(await m.artigos.salvarCategoria(contexto({ salvar_categoria_conhecimento: erroDb('42501') }), { ...cat, paiId: null })))
      .toEqual(['sem_permissao', M.semPermissaoNaCategoria]);
    expect(await m.artigos.salvarCategoria(contexto({ salvar_categoria_conhecimento: ok({ id: 3 }) }), { ...cat, id: null })).toEqual({ ok: true, valor: { id: 3 } });
  });
});

describe('leitura com HTML seguro (CT-K11, CT-K16)', () => {
  test('o script gravado sai escapado no artigo do atendente e na próxima versão', async () => {
    const a = artigoJson({ sintomas: '<b>s</b>', proxima_versao: { numero_versao: 2, atualizado_em: '2026-12-10T10:00:00Z',
      conteudo: { titulo: 'T', resumo: null, corpo: '<iframe>', palavras_chave: [], sintomas: null, causa: null, contorno: null, categoria_id: 1, servico_id: null } } });
    const r = await m.leitura.lerArtigo(contexto({ ler_artigo: ok(a) }), { numero: 'KB0000005' });
    expect(r.ok && r.valor.corpoHtml).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;<br><strong>Passo</strong></p>');
    expect(r.ok && r.valor.sintomasHtml).toBe('<p>&lt;b&gt;s&lt;/b&gt;</p>');
    expect(r.ok && r.valor.causaHtml).toBeNull();
    expect(r.ok && r.valor.proximaVersaoHtml?.corpoHtml).toBe('<p>&lt;iframe&gt;</p>');
    const sem = await m.leitura.lerArtigo(contexto(), { numero: 'KB0000005' });
    expect(sem.ok && sem.valor.proximaVersaoHtml).toBeNull();
    expect(recusa(await m.leitura.lerArtigo(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005' }))[0]).toBe('nao_encontrado');
  });

  test('portal: publicado com HTML, arquivado, exige login e 404', async () => {
    const publicado = { situacao: 'publicado', numero: 'KB0000005', slug: 'vpn', titulo: 'VPN', resumo: null, corpo: '<script>x</script>',
      palavras_chave: [], erro_conhecido: true, sintomas: 's', causa: null, contorno: null, categoria_id: 1, publicado_em: null, revisado_em: null };
    const r = await m.leitura.lerArtigoDoPortal(contexto({ ler_artigo_do_portal: ok(publicado) }), { portal: 'ti', artigo: 'vpn' });
    expect(r.ok && r.valor).toMatchObject({ situacao: 'publicado', corpoHtml: '<p>&lt;script&gt;x&lt;/script&gt;</p>', sintomasHtml: '<p>s</p>' });
    expect(r.ok && 'corpo' in r.valor).toBe(false);
    expect(await m.leitura.lerArtigoDoPortal(contexto({ ler_artigo_do_portal: ok({ situacao: 'arquivado' }) }), { portal: 'ti', artigo: 'vpn' }))
      .toEqual({ ok: true, valor: { situacao: 'arquivado' } });
    expect(await m.leitura.lerArtigoDoPortal(contexto({ ler_artigo_do_portal: ok({ situacao: 'exige_login' }) }), { portal: 'ti', artigo: 'vpn' }))
      .toEqual({ ok: true, valor: { situacao: 'exige_login' } });
    expect(recusa(await m.leitura.lerArtigoDoPortal(contexto({ ler_artigo_do_portal: ok(null) }), { portal: 'ti', artigo: 'vpn' })))
      .toEqual(['nao_encontrado', M.naoEncontrado]);
    expect(recusa(await m.leitura.lerArtigoDoPortal(contexto({ ler_artigo_do_portal: erroDb('42501') }), { portal: 'ti', artigo: 'vpn' }))[0])
      .toBe('sem_permissao');
  });

  test('busca, sugestão e lista: termo conferido antes do banco, página vira deslocamento', async () => {
    const b = contexto({ buscar_artigos: ok([]) });
    expect(recusa(await m.leitura.buscarNoPortal(b, { portalId: 1, termo: ' a ', categoriaId: null, pagina: 1 }))).toEqual(['entrada_invalida', M.termoDeBusca]);
    expect(recusa(await m.leitura.buscarNoPortal(b, { portalId: 1, termo: null, categoriaId: null, pagina: 1 }))).toEqual(['entrada_invalida', M.buscaSemCriterio]);
    expect(chamadasDe(cliente, 'rpc:buscar_artigos')).toHaveLength(0);
    expect((await m.leitura.buscarNoPortal(b, { portalId: 1, termo: null, categoriaId: 4, pagina: 3 })).ok).toBe(true);
    expect(argumentos('buscar_artigos')).toEqual({ p_termo: null, p_portal_id: 1, p_categoria_id: 4, p_limite: 10, p_deslocamento: 20 });

    const s = contexto({ sugerir_artigos: ok([{ id: 1, numero: 'KB1', slug: 'a', titulo: 'A', resumo: null, erro_conhecido: true }]) });
    expect(recusa(await m.leitura.sugerirArtigos(s, { termo: 'vp', portalId: null, servicoId: null }))).toEqual(['entrada_invalida', M.termoDeSugestao]);
    expect((await m.leitura.sugerirArtigos(s, { termo: '  vpn   caindo ', portalId: 1, servicoId: 2 })).ok).toBe(true);
    expect(argumentos('sugerir_artigos')).toEqual({ p_termo: 'vpn caindo', p_portal_id: 1, p_servico_id: 2 });

    const l = contexto({ listar_artigos: ok([]) });
    const filtros = { termo: null, estado: null, categoriaId: null, visibilidade: null, erroConhecido: null, pagina: 2 };
    expect(recusa(await m.leitura.listarArtigos(l, { ...filtros, termo: 'x' }))[0]).toBe('entrada_invalida');
    expect((await m.leitura.listarArtigos(l, filtros)).ok).toBe(true);
    expect(argumentos('listar_artigos')).toMatchObject({ p_limite: 20, p_deslocamento: 20 });
    expect((await m.leitura.categoriasDoPortal(contexto({ categorias_do_portal: ok([]) }), { portalId: 1 })).ok).toBe(true);
  });

  test('versões, comparação e vínculos', async () => {
    const versao = (n: number, corpo: string) => ok({ numero_versao: n, titulo: 'T', autor: 'Ana', publicado_em: '2026-12-10T10:00:00Z',
      restaurada_de: null, resumo: null, corpo, palavras_chave: [], sintomas: null, causa: null, contorno: null, visibilidade: 'interno' });
    cliente = criarClienteFalso({ rpcPor: (nome, args) => {
      if (nome === 'ler_artigo') return ok(artigoJson());
      if (nome === 'ler_versao_artigo') return args?.p_numero_versao === 9 ? ok(null) : versao(Number(args?.p_numero_versao), `linha ${String(args?.p_numero_versao)}`);
      return undefined;
    } });
    const c = { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date() };
    const r = await m.leitura.compararVersoes(c, { numero: 'KB0000005', de: 1, para: 2 });
    expect(r.ok && r.valor.corpo).toEqual({ grande: false, linhas: [{ tipo: 'removida', texto: 'linha 1' }, { tipo: 'incluida', texto: 'linha 2' }] });
    expect(recusa(await m.leitura.compararVersoes(c, { numero: 'KB0000005', de: 1, para: 9 }))).toEqual(['nao_encontrado', M.versaoInexistente]);
    expect(recusa(await m.leitura.compararVersoes(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005', de: 1, para: 2 }))[0]).toBe('nao_encontrado');
    expect(recusa(await m.leitura.compararVersoes(contexto({ ler_versao_artigo: erroDb('42501') }), { numero: 'KB0000005', de: 1, para: 2 }))[0]).toBe('sem_permissao');
    cliente = criarClienteFalso({ rpcPor: (nome, args) => {
      if (nome === 'ler_artigo') return ok(artigoJson());
      if (nome === 'ler_versao_artigo') return args?.p_numero_versao === 2 ? erroDb('42501') : versao(1, 'a');
      return undefined;
    } });
    expect(recusa(await m.leitura.compararVersoes({ ...c, dados: m.dados.criarAcessoDados(cliente) }, { numero: 'KB0000005', de: 1, para: 2 }))[0]).toBe('sem_permissao');

    expect((await m.leitura.versoesDoArtigo(contexto({ versoes_do_artigo: ok([]) }), { numero: 'KB0000005' })).ok).toBe(true);
    expect(recusa(await m.leitura.versoesDoArtigo(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005' }))[0]).toBe('nao_encontrado');
    expect((await m.leitura.vinculosDoArtigo(contexto({ vinculos_do_artigo: ok([]) }), { numero: 'KB0000005' })).ok).toBe(true);
    expect(recusa(await m.leitura.vinculosDoArtigo(contexto({ ler_artigo: erroDb('P0002') }), { numero: 'KB0000005' }))[0]).toBe('nao_encontrado');
  });
});

describe('nota pública com link de artigo (CT-K17, RN-728)', () => {
  function ctxNota(ilegiveis: { data: unknown; error: unknown }) {
    cliente = criarClienteFalso({ rpcPor: (nome) => {
      if (nome === 'contexto_de_acao') {
        return ok({ id: 7, numero: 'INC0000007', tipo: 'incidente', estado: 'em_atendimento', versao: 3, motivo_espera: null, variante: null,
          pai_id: null, pai_terminal: null, lote_demo_id: null, categoria_preenchida: true, termino_em: null, eh_solicitante: false,
          eh_beneficiario: false, pode_atender: true, coordena: false, gestor_de_mudancas: false, eh_responsavel: false, pode_ler_interno: true,
          pode_escrever_interno: true, grupo_atribuido_id: 1, responsavel_id: null, filhas_abertas: 0, incidente_grave: false,
          tem_problema_vinculado: false, vinculo_pai_id: null, tem_filhos_por_vinculo: false, duplicado_de_id: null });
      }
      if (nome === 'artigos_ilegiveis_no_registro') return ilegiveis;
      if (nome === 'adicionar_nota') return ok({ id: 7, estado: 'em_atendimento', versao: 4 });
      return undefined;
    } });
    return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date() };
  }

  test('artigo interno no link recusa a nota pública com a frase da regra', async () => {
    const r = await m.notas.adicionarNota(ctxNota(ok(['KB0000005'])), { tarefaId: 7, corpo: 'Veja KB0000005', privada: false });
    expect(recusa(r)).toEqual(['regra_violada', M.artigoIlegivelNaNota(['KB0000005'])]);
    expect(chamadasDe(cliente, 'rpc:artigos_ilegiveis_no_registro')[0]![0]).toEqual({ p_tarefa_id: 7, p_referencias: ['KB0000005'] });
  });
  test('artigo legível, nota privada ou sem link: grava sem perguntar de novo', async () => {
    expect((await m.notas.adicionarNota(ctxNota(ok([])), { tarefaId: 7, corpo: 'Veja /portais/ti/artigos/vpn', privada: false })).ok).toBe(true);
    expect((await m.notas.adicionarNota(ctxNota(ok(['KB0000005'])), { tarefaId: 7, corpo: 'Veja KB0000005', privada: true })).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:artigos_ilegiveis_no_registro')).toHaveLength(0);
    expect((await m.notas.adicionarNota(ctxNota(ok([])), { tarefaId: 7, corpo: 'Sem link', privada: false })).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:artigos_ilegiveis_no_registro')).toHaveLength(0);
  });
  test('mais de vinte artigos citados e erro do banco', async () => {
    const muitos = Array.from({ length: 21 }, (_, i) => `KB${String(i + 1).padStart(7, '0')}`).join(' ');
    expect(recusa(await m.notas.adicionarNota(ctxNota(ok([])), { tarefaId: 7, corpo: muitos, privada: false }))).toEqual(['entrada_invalida', M.referenciasDemais]);
    expect(recusa(await m.notas.adicionarNota(ctxNota(erroDb('P0002')), { tarefaId: 7, corpo: 'KB0000005', privada: false })))
      .toEqual(['nao_encontrado', M.registroNaoEncontrado]);
  });
});

describe('Server Actions (CT-K18)', () => {
  const formulario = (campos: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  };
  const comPapeis = (papeis: string[], rpcPor?: (nome: string) => { data: unknown; error: unknown } | undefined) => {
    cliente = criarClienteFalso({ linha: { ...LINHA_PADRAO, papeis }, rpcPor: (nome) => rpcPor?.(nome) ?? (nome === 'ler_artigo' ? ok(artigoJson()) : undefined) });
  };

  test('escrita pede papel de atendimento (403 ao solicitante)', async () => {
    comPapeis(['solicitante']);
    await expect(m.acoes.criarArtigo(null, formulario({ titulo: 'Título', corpo: 'x' }))).rejects.toMatchObject({ tipo: 'forbidden' });
  });
  test('entrada recusada pelo Zod devolve os campos', async () => {
    comPapeis(['agente']);
    const r = await m.acoes.publicarArtigo(null, formulario({ numero: 'KB1', versao: '2' }));
    expect(r).toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { numero: 'Artigo inválido.' } });
  });
  test('cada ação chega ao caso de uso', async () => {
    comPapeis(['agente'], (nome) => ({
      criar_artigo: ok({ id: 5, numero: 'KB0000005', versao: 1 }), salvar_artigo: ok({ id: 5, versao: 3, proxima_versao: null }),
      definir_visibilidade_artigo: ok({ id: 5, versao: 3 }), publicar_artigo: ok({ id: 5, numero: 'KB0000005', slug: 'vpn', versao: 3, versao_publicada: 1 }),
      arquivar_artigo: ok({ id: 5, versao: 3 }), duplicar_artigo: ok({ id: 6, numero: 'KB0000006', versao: 1 }),
      gerar_erro_conhecido: ok({ id: 7, numero: 'KB0000007', versao: 1 }), listar_artigos: ok([]), versoes_do_artigo: ok([]),
      vinculos_do_artigo: ok([]), sugerir_artigos: ok([]), buscar_artigos: ok([]), categorias_do_portal: ok([]),
      ler_artigo_do_portal: ok({ situacao: 'exige_login' }), salvar_categoria_conhecimento: ok({ id: 1 }),
    } as Record<string, { data: unknown; error: unknown }>)[nome]);
    const a = { numero: 'KB0000005', versao: '2' };
    expect((await m.acoes.criarArtigo(null, formulario({ titulo: 'Título', corpo: 'x' }))).ok).toBe(true);
    expect((await m.acoes.salvarArtigo(null, formulario({ ...a, titulo: 'Título', corpo: 'x' }))).ok).toBe(true);
    expect((await m.acoes.definirVisibilidadeDoArtigo(null, formulario({ ...a, visibilidade: 'interno' }))).ok).toBe(true);
    expect((await m.acoes.publicarArtigo(null, formulario(a))).ok).toBe(true);
    expect((await m.acoes.arquivarArtigo(null, formulario(a))).ok).toBe(true);
    expect((await m.acoes.duplicarArtigo(null, formulario({ numero: 'KB0000005' }))).ok).toBe(true);
    expect((await m.acoes.restaurarVersaoDoArtigo(null, formulario({ ...a, numeroVersao: '1' }))).ok).toBe(false);
    expect((await m.acoes.gerarErroConhecido(null, formulario({ problemaId: '8' }))).ok).toBe(true);
    expect((await m.acoes.vincularArtigo(null, formulario({ numero: 'KB0000005', tarefaId: '7' }))).ok).toBe(false);
    expect((await m.acoes.lerArtigo(null, formulario({ numero: 'KB0000005' }))).ok).toBe(true);
    expect((await m.acoes.listarArtigos(null, formulario({}))).ok).toBe(true);
    expect((await m.acoes.versoesDoArtigo(null, formulario({ numero: 'KB0000005' }))).ok).toBe(true);
    expect((await m.acoes.compararVersoesDoArtigo(null, formulario({ numero: 'KB0000005', de: '1', para: '2' }))).ok).toBe(false);
    expect((await m.acoes.vinculosDoArtigo(null, formulario({ numero: 'KB0000005' }))).ok).toBe(true);
    expect((await m.acoes.sugerirArtigos(null, formulario({ termo: 'vpn' }))).ok).toBe(true);
    expect((await m.acoes.buscarNoPortal(null, formulario({ portalId: '1', termo: 'vpn' }))).ok).toBe(true);
    expect((await m.acoes.categoriasDoPortal(null, formulario({ portalId: '1' }))).ok).toBe(true);
    expect(await m.acoes.lerArtigoDoPortal(null, formulario({ portal: 'TI', artigo: 'vpn' }))).toEqual({ ok: true, valor: { situacao: 'exige_login' } });
    expect(chamadasDe(cliente, 'rpc:ler_artigo_do_portal').at(-1)![0]).toEqual({ p_portal_slug: 'ti', p_artigo_slug: 'vpn' });
  });
  test('categoria só para coordenador ou administrador', async () => {
    comPapeis(['agente']);
    await expect(m.acoes.salvarCategoriaDeConhecimento(null, formulario({ nome: 'Rede' }))).rejects.toMatchObject({ tipo: 'forbidden' });
    comPapeis(['coordenador'], (nome) => (nome === 'salvar_categoria_conhecimento' ? ok({ id: 1 }) : undefined));
    expect(await m.acoes.salvarCategoriaDeConhecimento(null, formulario({ nome: 'Rede' }))).toEqual({ ok: true, valor: { id: 1 } });
  });
  test('banco fora do ar: mensagem genérica e evento no log, sem a mensagem do banco', async () => {
    comPapeis(['agente'], (nome) => (nome === 'ler_artigo' ? erroDb('XX000') : undefined));
    const r = await m.acoes.lerArtigo(null, formulario({ numero: 'KB0000005' }));
    expect(r).toMatchObject({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(saidaDeLog.join('\n')).toContain('conhecimento.acao_falhou');
    expect(saidaDeLog.join('\n')).not.toContain('mensagem interna');
  });
  test('exceção do cliente vira falha de dependência', async () => {
    comPapeis(['agente'], (nome) => {
      if (nome === 'ler_artigo') throw new TypeError('defeito');
      return undefined;
    });
    expect(await m.acoes.lerArtigo(null, formulario({ numero: 'KB0000005' }))).toMatchObject({ ok: false, codigo: 'falha_de_dependencia' });
  });
});
