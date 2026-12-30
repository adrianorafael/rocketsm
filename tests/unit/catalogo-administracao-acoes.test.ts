// Spec 0032, entrega A: as Server Actions e os casos de uso da administração
// do catálogo, com o cliente do Supabase simulado: a sessão de administrador,
// a validação, a forma do que vai à RPC, a recusa traduzida e a falha do banco.
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO } from './apoio/supabase-falso';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: () => { throw new Error('redirect'); },
  forbidden: () => { throw new Error('forbidden'); },
  notFound: () => { throw new Error('notFound'); },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }),
}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  caso: typeof import('@/lib/casos-de-uso/administracao/catalogo');
  acoes: typeof import('@/app/_acoes/administracao-catalogo');
};
let m: Modulos;
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  m = {
    dados: await import('@/lib/dados'),
    caso: await import('@/lib/casos-de-uso/administracao/catalogo'),
    acoes: await import('@/app/_acoes/administracao-catalogo'),
  };
});

const V = '2026-12-26T10:00:00.123456+00:00';
const ok = (data: unknown) => ({ data, error: null });
const gravado = { id: 7, atualizado_em: V };
const RESPOSTAS: Record<string, unknown> = {
  salvar_categoria_do_catalogo: gravado, mover_categoria_do_catalogo: { ...gravado, movida: true }, salvar_item_do_catalogo: gravado,
  publicar_item_do_catalogo: { ...gravado, publicado: true }, salvar_rascunho_do_formulario: gravado,
  publicar_formulario_do_item: { ...gravado, versao: 2, carrinhos: 0, avisos: [] }, salvar_aprovacoes_do_item: { ...gravado, niveis: 1 },
  salvar_modelo_de_tarefas: gravado, salvar_portal: { ...gravado, slug: 'rh' },
  salvar_identidade_do_portal: { atualizado_em: V }, salvar_marca_da_instalacao: { atualizado_em: V },
};

function sessao(respostas: Record<string, { data: unknown; error: unknown }> = {}, papeis = ['administrador']) {
  cliente = criarClienteFalso({
    claims: { sub: USUARIO, aal: 'aal2', role: 'authenticated', amr: [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000) }] },
    linha: { papeis },
    rpcPor: (nome) => respostas[nome] ?? (nome in RESPOSTAS ? ok(RESPOSTAS[nome]) : undefined),
  });
}
function fd(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  return f;
}
const ITEM = JSON.stringify({
  nome: 'Notebook', descricao_curta: null, descricao: null, categoria_id: 1, grupo_padrao_id: 2, modelo_tarefas_id: null, por_pessoa: false,
  aceita_outra_pessoa: true, quantidade_maxima: 1, sensivel: false, grupo_restrito_id: null, grupos_sensiveis: [], publico_anonimo: false,
  publico: { modo: 'todos' }, confirma_publico: false, confirma_todos: false,
});

describe('Server Actions do catálogo', () => {
  test('cada ação chama a RPC certa com os argumentos', async () => {
    sessao();
    const casos: [keyof Modulos['acoes'], Record<string, string>, string, Record<string, unknown>][] = [
      ['salvarCategoriaDoCatalogo', { portalId: '1', nome: 'TI', ativo: 'on' }, 'salvar_categoria_do_catalogo',
        { p_id: null, p_atualizado_em: null, p_dados: { portal_id: 1, nome: 'TI', descricao: null, icone: null, ativo: true } }],
      ['salvarCategoriaDoCatalogo', { id: '3', atualizadoEm: V, portalId: '1', nome: 'TI', icone: 'wifi' }, 'salvar_categoria_do_catalogo',
        { p_id: 3, p_atualizado_em: V, p_dados: { nome: 'TI', descricao: null, icone: 'wifi', ativo: false } }],
      ['moverCategoriaDoCatalogo', { id: '3', atualizadoEm: V, direcao: 'subir' }, 'mover_categoria_do_catalogo', { p_id: 3, p_direcao: 'subir' }],
      ['salvarItemDoCatalogo', { dados: ITEM }, 'salvar_item_do_catalogo', { p_id: null, p_dados: JSON.parse(ITEM) }],
      ['publicarItemDoCatalogo', { id: '7', atualizadoEm: V, publicado: 'true' }, 'publicar_item_do_catalogo', { p_id: 7, p_publicado: true }],
      ['salvarRascunhoDoFormulario', { itemId: '7', atualizadoEm: V, variaveis: '[]' }, 'salvar_rascunho_do_formulario', { p_item_id: 7, p_variaveis: [] }],
      ['publicarFormularioDoItem', { itemId: '7', atualizadoEm: V }, 'publicar_formulario_do_item', { p_item_id: 7, p_atualizado_em: V }],
      ['salvarAprovacoesDoItem', { itemId: '7', atualizadoEm: V, niveis: '[]', confirmaSemAprovacao: 'true' }, 'salvar_aprovacoes_do_item',
        { p_item_id: 7, p_niveis: [], p_substituto_id: null, p_confirma_sem_aprovacao: true }],
      ['salvarModeloDeTarefas', { dados: JSON.stringify({ nome: 'M', descricao: null, ativo: true, etapas: [{ ordem: 1, titulo: 'T', descricao: null, grupo_id: 1, condicao: null }] }) },
        'salvar_modelo_de_tarefas', { p_id: null }],
      ['salvarPortalDaAdministracao', { dados: JSON.stringify({ nome: 'RH', slug: 'rh', descricao: null, publico: false, ativo: true, padrao: false, acesso: { modo: 'todos' }, confirma_publico: false, confirma_todos: false }) },
        'salvar_portal', { p_id: null }],
      // Spec 0032, seção 17: cor vazia herda; o texto vai sem o espaço das pontas.
      ['salvarIdentidadeDoPortal', { id: '4', atualizadoEm: V, cor: ' #14603A ', texto: '  Olá\r\nRH  ' }, 'salvar_identidade_do_portal',
        { p_id: 4, p_atualizado_em: V, p_cor: '#14603A', p_texto: 'Olá\nRH' }],
      ['salvarIdentidadeDoPortal', { id: '4', atualizadoEm: V, cor: '', texto: '' }, 'salvar_identidade_do_portal', { p_cor: null, p_texto: null }],
      ['salvarMarcaDaInstalacao', { atualizadoEm: V, cor: '#1E2B47' }, 'salvar_marca_da_instalacao', { p_dados: { cor_primaria: '#1E2B47' } }],
    ];
    for (const [acao, campos, rpc, args] of casos) {
      const antes = chamadasDe(cliente, `rpc:${rpc}`).length;
      const r = await (m.acoes[acao] as (a: unknown, f: FormData) => Promise<{ ok: boolean }>)(null, fd(campos));
      expect(r, String(acao)).toMatchObject({ ok: true });
      const chamadas = chamadasDe(cliente, `rpc:${rpc}`).map((a) => a[0]);
      expect(chamadas.length).toBe(antes + 1);
      expect(chamadas.at(-1)).toMatchObject(args);
      expect(chamadas.at(-1)).toHaveProperty('p_id_correlacao');
    }
  });
  test('entrada inválida não chama o banco', async () => {
    sessao();
    const r = await m.acoes.salvarPortalDaAdministracao(null, fd({ dados: '{' }));
    expect(r.ok).toBe(false);
    expect(chamadasDe(cliente, 'rpc:salvar_portal')).toHaveLength(0);
  });
  test('cor fora do formato e texto longo não chegam ao banco (spec 0032, seção 17)', async () => {
    sessao();
    const r1 = await m.acoes.salvarIdentidadeDoPortal(null, fd({ id: '4', atualizadoEm: V, cor: 'verde', texto: '' }));
    const r2 = await m.acoes.salvarIdentidadeDoPortal(null, fd({ id: '4', atualizadoEm: V, cor: '', texto: 'x'.repeat(1001) }));
    const r3 = await m.acoes.salvarMarcaDaInstalacao(null, fd({ atualizadoEm: V, cor: '#12345' }));
    expect([r1.ok, r2.ok, r3.ok]).toEqual([false, false, false]);
    expect(chamadasDe(cliente, 'rpc:salvar_identidade_do_portal')).toHaveLength(0);
    expect(chamadasDe(cliente, 'rpc:salvar_marca_da_instalacao')).toHaveLength(0);
  });
  test('recusa do banco vira a mensagem do domínio, sem a mensagem interna', async () => {
    sessao({ publicar_item_do_catalogo: { data: null, error: { code: '23514', details: 'requisitos:grupo_padrao', message: 'interna' } } });
    const r = await m.acoes.publicarItemDoCatalogo(null, fd({ id: '7', atualizadoEm: V, publicado: 'true' }));
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).toContain('grupo padrão');
    expect(JSON.stringify(r)).not.toContain('interna');
  });
  test('falha do banco vira o estado de falha', async () => {
    sessao({ salvar_portal: { data: null, error: { code: 'XX000', message: 'interna' } } });
    const r = await m.acoes.salvarPortalDaAdministracao(null, fd({ dados: JSON.stringify({ nome: 'RH', slug: 'rh', descricao: null, publico: false, ativo: true, padrao: false, acesso: { modo: 'todos' }, confirma_publico: false, confirma_todos: false }) }));
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).not.toContain('interna');
  });
  test('quem não é administrador recebe 404 antes do banco', async () => {
    sessao({}, ['agente']);
    await expect(m.acoes.salvarCategoriaDoCatalogo(null, fd({ nome: 'TI' }))).rejects.toThrow('notFound');
  });
});

describe('leituras pelo caso de uso', () => {
  test('repassam ao acesso a dados', async () => {
    sessao({
      ler_catalogo_da_administracao: ok({ itens: [], total: 0, pagina: 1, categorias: [], portais: [] }),
      ler_item_da_administracao: ok(null), ler_modelos_de_tarefas_da_administracao: ok(null), ler_portais_da_administracao: ok(null),
    });
    const contexto = { dados: m.dados.criarAcessoDados(cliente) };
    expect((await m.caso.lerCatalogo(contexto, { busca: null, situacao: null, portalId: null, pagina: 1 })).ok).toBe(true);
    expect(await m.caso.lerItem(contexto, 1)).toEqual({ ok: true, valor: null });
    expect(await m.caso.lerModelos(contexto, 1)).toEqual({ ok: true, valor: null });
    expect(await m.caso.lerPortais(contexto, 'x')).toEqual({ ok: true, valor: null });
  });
});
