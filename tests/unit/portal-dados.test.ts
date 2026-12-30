// Leituras do portal do solicitante pela Data API (spec 0015, CT-T03) e
// casos de uso das telas (CT-T04), com o cliente do Supabase simulado.
import { describe, expect, test, vi } from 'vitest';
import { criarClienteFalso, type OperacaoDeTabela, USUARIO } from './apoio/supabase-falso';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';
import * as portal from '@/lib/dados/portal';
import {
  idDoSegmento, lerCarrinhoParaTela, lerCategoria, lerInicio, lerItem, lerMoldura, lerPedidoParaTela, lerPortalDeEntrada, lerSolicitacoes, NAO_ENCONTRADO, TAMANHO_DA_PAGINA,
} from '@/lib/casos-de-uso/portal/telas';

vi.mock('server-only', () => ({}));

type Resposta = { data: unknown; error: unknown };
const ok = (data: unknown): Resposta => ({ data, error: null });

function clientePor(f: (op: OperacaoDeTabela) => Resposta | undefined) {
  return criarClienteFalso({ tabelaPor: f });
}
const operacoes = (c: ReturnType<typeof criarClienteFalso>) => c.chamadas.filter((x) => x.metodo.startsWith('from:')).map((x) => x.argumentos[0] as OperacaoDeTabela);

const item = (id: number, nome: string, categoria: number | null) => ({
  item_catalogo_id: id, itens_catalogo: { id, nome, descricao_curta: null, categoria_id: categoria },
});
const categoria = (id: number, nome: string, ordem: number) => ({ id, nome, descricao: null, icone: 'laptop', ordem });
const registro = (id: number, numero: string, tipo: string, estado: string, criado: string, pai: number | null = null) => ({
  id, numero, tipo, estado, titulo: `Título ${numero}`, criado_em: criado, pai_id: pai,
});

describe('lib/dados/portal (CT-T03)', () => {
  test('números do lote de demonstração: lote_demo_id é uuid, só os com lote entram (CT-O03)', async () => {
    const lote = 'c2500000-0000-4000-8000-000000000001';
    const c = clientePor((op) => (op.tabela === 'tarefas' ? ok([{ numero: 'INC0000456', lote_demo_id: lote }, { numero: 'REQ0001200', lote_demo_id: null }]) : undefined));
    expect([...(await portal.lerNumerosDeDemonstracao(c, ['INC0000456', 'REQ0001200']))]).toEqual(['INC0000456']);
    const [op] = operacoes(c);
    expect(op).toMatchObject({ filtros: { 'in:numero': ['INC0000456', 'REQ0001200'] }, limite: portal.TETO_DA_LISTA });
    expect(op!.colunas).toBe('numero, lote_demo_id');
    expect((await portal.lerNumerosDeDemonstracao(clientePor(() => undefined), [])).size).toBe(0);
    await expect(portal.lerNumerosDeDemonstracao(clientePor(() => ok([{ numero: 'INC1', lote_demo_id: 7 }])), ['INC1'])).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('portal de entrada: ativo, o padrão primeiro, depois por nome; sem portal dá null', async () => {
    const c = clientePor((op) => (op.tabela === 'portais' ? ok([{ slug: 'ti', padrao: true }]) : undefined));
    expect(await portal.lerPortalDeEntrada(c)).toBe('ti');
    const [op] = operacoes(c);
    expect(op).toMatchObject({ filtros: { ativo: true }, limite: 1 });
    expect(op!.colunas).toBe('slug, padrao');
    expect(await portal.lerPortalDeEntrada(clientePor(() => ok([])))).toBeNull();
    await expect(portal.lerPortalDeEntrada(clientePor(() => ok([{ slug: 1 }])))).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('categorias ativas do portal, na ordem, só as com item visível, e o teto da lista', async () => {
    const c = clientePor((op) => {
      if (op.tabela === 'categorias_catalogo') return ok([categoria(1, 'Acessos', 1), categoria(2, 'Vazia', 2), categoria(3, 'Hardware', 3)]);
      if (op.tabela === 'itens_catalogo_portais') return ok([item(10, 'A', 1), item(11, 'B', 3), item(12, 'C', 3), item(13, 'D', null)]);
      return undefined;
    });
    expect(await portal.lerCategorias(c, 7)).toEqual([
      { id: 1, nome: 'Acessos', descricao: null, icone: 'laptop', quantidade: 1 },
      { id: 3, nome: 'Hardware', descricao: null, icone: 'laptop', quantidade: 2 },
    ]);
    const [cat, itens] = operacoes(c);
    expect(cat).toMatchObject({ filtros: { portal_id: 7, ativo: true }, ordem: { coluna: 'ordem', ascending: true } });
    expect(itens).toMatchObject({ filtros: { portal_id: 7 }, limite: portal.TETO_DA_LISTA });
    expect(itens!.colunas).toContain('itens_catalogo!inner(');
  });

  test('categoria com itens por nome; inexistente ou inativa dá null', async () => {
    const c = clientePor((op) => {
      if (op.tabela === 'categorias_catalogo') return ok(op.filtros.id === 3 ? categoria(3, 'Hardware', 3) : null);
      return ok([item(11, 'Teclado', 3), item(12, 'Monitor', 3), item(10, 'Outro', 1)]);
    });
    expect(await portal.lerCategoria(c, 7, 3)).toEqual({
      categoria: { id: 3, nome: 'Hardware', descricao: null, icone: 'laptop', quantidade: 2 },
      itens: [{ id: 12, nome: 'Monitor', descricaoCurta: null }, { id: 11, nome: 'Teclado', descricaoCurta: null }],
    });
    expect(await portal.lerCategoria(c, 7, 4)).toBeNull();
  });

  test('categoria do item no portal: ativa dá id e nome; sem vínculo, sem categoria ou inativa dá null', async () => {
    const c = clientePor((op) => {
      if (op.tabela === 'itens_catalogo_portais') return ok(op.filtros.item_catalogo_id === 10 ? [{ itens_catalogo: { categoria_id: 3 } }] : op.filtros.item_catalogo_id === 11 ? [{ itens_catalogo: { categoria_id: null } }] : op.filtros.item_catalogo_id === 12 ? [{ itens_catalogo: { categoria_id: 4 } }] : []);
      if (op.tabela === 'categorias_catalogo') return ok(op.filtros.id === 3 ? categoria(3, 'Hardware', 3) : null);
      return undefined;
    });
    expect(await portal.lerCategoriaDoItem(c, 7, 10)).toEqual({ id: 3, nome: 'Hardware' });
    expect(await portal.lerCategoriaDoItem(c, 7, 11)).toBeNull();
    expect(await portal.lerCategoriaDoItem(c, 7, 12)).toBeNull();
    expect(await portal.lerCategoriaDoItem(c, 7, 13)).toBeNull();
    const [vinculo, cat] = operacoes(c);
    expect(vinculo).toMatchObject({ filtros: { portal_id: 7, item_catalogo_id: 10 }, limite: 1 });
    expect(cat).toMatchObject({ filtros: { id: 3, portal_id: 7, ativo: true } });
  });

  test('detalhes das linhas do carrinho, com item fora do alcance como nome nulo', async () => {
    const c = clientePor(() => ok([
      { id: 1, item_catalogo_id: 10, quantidade: 1, respostas: { a: 1 }, itens_catalogo: { nome: 'Notebook' } },
      { id: 2, item_catalogo_id: 11, quantidade: 1, respostas: {}, itens_catalogo: null },
    ]));
    expect(await portal.lerDetalhesDasLinhas(c, 5)).toEqual([
      { id: 1, itemId: 10, nome: 'Notebook', respostas: { a: 1 } },
      { id: 2, itemId: 11, nome: null, respostas: {} },
    ]);
    expect(operacoes(c)[0]!.filtros).toEqual({ carrinho_id: 5 });
  });

  test('minhas solicitações: REQ do portal e INC próprios, RITM só de pedido de outra pessoa, mais recentes primeiro (achado 8)', async () => {
    const c = clientePor((op) => {
      if (op.tabela === 'tarefas') {
        return ok([
          { ...registro(1, 'REQ0000001', 'requisicao', 'aberta', '2026-12-01T10:00:00Z'), portal_id: 7 },
          { ...registro(2, 'INC0000002', 'incidente', 'novo', '2026-12-03T10:00:00Z'), portal_id: 8 },
          { ...registro(7, 'REQ0000007', 'requisicao', 'aberta', '2026-12-05T10:00:00Z'), portal_id: 8 },
          { ...registro(8, 'REQ0000008', 'requisicao', 'aberta', '2026-12-05T10:00:00Z'), portal_id: null },
        ]);
      }
      return ok([
        { id: 1, tarefas: { ...registro(3, 'RITM0000003', 'item_requisicao', 'novo', '2026-12-02T10:00:00Z', 1), solicitante_id: USUARIO } },
        { id: 2, tarefas: { ...registro(4, 'RITM0000004', 'item_requisicao', 'novo', '2026-12-04T10:00:00Z', 99), solicitante_id: 'outra' } },
        { id: 3, tarefas: { ...registro(5, 'RITM0000005', 'item_requisicao', 'novo', '2026-12-01T10:00:00Z', null), solicitante_id: 'outra' } },
        { id: 4, tarefas: { ...registro(6, 'RITM0000006', 'item_requisicao', 'novo', '2026-12-01T10:00:00Z', 98), solicitante_id: 'outra' } },
        // RITM de REQ própria de outro portal: nem a REQ nem ele entram aqui.
        { id: 5, tarefas: { ...registro(9, 'RITM0000009', 'item_requisicao', 'novo', '2026-12-05T10:00:00Z', 7), solicitante_id: USUARIO } },
      ]);
    });
    const r = await portal.lerMinhasSolicitacoes(c, USUARIO, 7);
    expect(r.map((x) => x.numero)).toEqual(['RITM0000004', 'INC0000002', 'REQ0000001', 'RITM0000005', 'RITM0000006']);
    const [tarefas, itens] = operacoes(c);
    expect(tarefas).toMatchObject({ filtros: { solicitante_id: USUARIO, 'in:tipo': ['requisicao', 'incidente'] }, ordem: { coluna: 'criado_em', ascending: false }, limite: portal.TETO_DA_LISTA });
    expect(itens).toMatchObject({ filtros: { beneficiario_id: USUARIO }, limite: portal.TETO_DA_LISTA });
  });

  test('estados dos itens agrupados pela REQ; lista vazia não consulta', async () => {
    const c = clientePor(() => ok([{ pai_id: 1, estado: 'novo' }, { pai_id: 1, estado: 'em_atendimento' }, { pai_id: 2, estado: 'novo' }]));
    const m = await portal.lerEstadosDosItens(c, [1, 2]);
    expect(m.get(1)).toEqual(['novo', 'em_atendimento']);
    expect(m.get(2)).toEqual(['novo']);
    expect(operacoes(c)[0]!.filtros).toEqual({ 'in:pai_id': [1, 2], tipo: 'item_requisicao' });
    const vazio = clientePor(() => ok([]));
    expect((await portal.lerEstadosDosItens(vazio, [])).size).toBe(0);
    expect(operacoes(vazio)).toEqual([]);
  });

  test('nome da pessoa: exibição quando houver, senão o nome; sem perfil dá null', async () => {
    expect(await portal.lerNomeDaPessoa(clientePor(() => ok({ nome: 'Carla Mendes', nome_exibicao: ' Carla ' })), USUARIO)).toBe('Carla');
    expect(await portal.lerNomeDaPessoa(clientePor(() => ok({ nome: 'Carla Mendes', nome_exibicao: '  ' })), USUARIO)).toBe('Carla Mendes');
    expect(await portal.lerNomeDaPessoa(clientePor(() => ok(null)), USUARIO)).toBeNull();
  });

  test('erro do banco, formato inesperado e exceção viram FalhaDeDependencia', async () => {
    await expect(portal.lerCategorias(clientePor(() => ({ data: null, error: { code: '42501' } })), 1)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(portal.lerDetalhesDasLinhas(clientePor(() => ok([{ id: 'x' }])), 1)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const quebra = { from: () => { throw new Error('rede'); } };
    await expect(portal.lerNomeDaPessoa(quebra, USUARIO)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

// ---------------------------------------------------------------------
// Casos de uso das telas (CT-T04)
// ---------------------------------------------------------------------

type Dados = {
  catalogo: Record<string, (...a: never[]) => unknown>;
  portal: Record<string, (...a: never[]) => unknown>;
};
function contexto(dados: Partial<{ catalogo: object; portal: object }>): ContextoCatalogo {
  const d: Dados = { catalogo: {}, portal: {}, ...dados } as Dados;
  return { dados: d, idCorrelacao: 'c', agora: () => new Date('2026-12-11T12:00:00Z'), usuarioId: USUARIO } as unknown as ContextoCatalogo;
}
const FORMULARIO = {
  id: 10, nome: 'Notebook', descricaoCurta: null, descricao: null, porPessoa: false, aceitaOutraPessoa: false, quantidadeMaxima: 1,
  versaoFormularioId: 1, versao: 1, definicao: [{ nome_tecnico: 'perfil', rotulo: 'Perfil', tipo: 'texto' }],
  podeSolicitar: true, prazo: { dias: 3, unidade: 'dias_uteis' }, hoje: '2026-12-11',
};

describe('casos de uso das telas do portal (CT-T04)', () => {
  test('segmento de rota: só inteiro positivo', () => {
    expect(idDoSegmento('12')).toBe(12);
    for (const s of ['0', '-1', '1.5', 'abc', '01', '']) expect(idDoSegmento(s)).toBeNull();
  });

  test('moldura: portal, redirecionamento de slug antigo e não encontrado', async () => {
    const lerPortal = vi.fn(async (slug: string) => slug === 'ti'
      ? { tipo: 'portal', id: 7, slug: 'ti', nome: 'Portal de TI' }
      : slug === 'antigo' ? { tipo: 'redirecionar', slug: 'ti' } : null);
    const ctx = (carrinho: unknown, nome: string | null) => contexto({
      catalogo: { lerPortal, lerCarrinho: async () => carrinho, lerCorDaInstalacao: async () => '#1F4E79' },
      portal: { lerNomeDaPessoa: async () => nome },
    });
    const sem = { corDaMarca: null, textoBoasVindas: undefined };
    expect(await lerMoldura(ctx({ id: 1, linhas: [{}, {}] }, 'Carla'), 'ti')).toEqual(sucesso({ portalId: 7, slug: 'ti', nomePortal: 'Portal de TI', nomePessoa: 'Carla', linhasNoCarrinho: 2, ...sem }));
    expect(await lerMoldura(ctx(null, null), 'ti')).toEqual(sucesso({ portalId: 7, slug: 'ti', nomePortal: 'Portal de TI', nomePessoa: '', linhasNoCarrinho: 0, ...sem }));
    expect(await lerMoldura(ctx(null, null), 'antigo')).toEqual(sucesso({ redirecionar: 'ti' }));
    const r = await lerMoldura(ctx(null, null), 'nada');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.message).toBe(NAO_ENCONTRADO);
  });

  test('moldura: cor da marca do portal, herdada, de fábrica, recusada e leitura que falha (spec 0032, seção 17)', async () => {
    const ctx = (cor: string | null, daInstalacao: () => Promise<string | null>) => contexto({
      catalogo: {
        lerPortal: async () => ({ tipo: 'portal', id: 7, slug: 'ti', nome: 'TI', corPrimaria: cor, textoBoasVindas: 'Olá' }),
        lerCarrinho: async () => null, lerCorDaInstalacao: vi.fn(daInstalacao),
      },
      portal: { lerNomeDaPessoa: async () => null },
    });
    const cor = async (c: ReturnType<typeof ctx>) => {
      const r = await lerMoldura(c, 'ti');
      return r.ok && !('redirecionar' in r.valor) ? [r.valor.corDaMarca, r.valor.textoBoasVindas] : 'erro';
    };
    const propria = ctx('#14603a', async () => '#1E2B47');
    expect(await cor(propria)).toEqual(['#14603A', 'Olá']);
    expect(await cor(ctx(null, async () => '#1E2B47'))).toEqual(['#1E2B47', 'Olá']);
    expect(await cor(ctx(null, async () => '#1F4E79'))).toEqual([null, 'Olá']);
    expect(await cor(ctx('#777777', async () => null))).toEqual([null, 'Olá']);
    expect(await cor(ctx(null, async () => { throw new Error('rede'); }))).toEqual([null, 'Olá']);
  });

  test('portal de entrada de `/`', async () => {
    expect(await lerPortalDeEntrada(contexto({ portal: { lerPortalDeEntrada: async () => 'ti' } }))).toBe('ti');
    expect(await lerPortalDeEntrada(contexto({ portal: { lerPortalDeEntrada: async () => null } }))).toBeNull();
  });

  test('início, categoria e item, com segmento inválido como não encontrado', async () => {
    const ctx = contexto({
      portal: {
        lerCategorias: async () => [{ id: 1 }],
        lerCategoria: async (_p: number, id: number) => (id === 3 ? { categoria: { id: 3 }, itens: [] } : null),
        lerCategoriaDoItem: async () => ({ id: 3, nome: 'Hardware' }),
      },
      catalogo: { lerFormulario: async (id: number) => (id === 10 ? FORMULARIO : null) },
    });
    expect(await lerInicio(ctx, 7)).toEqual([{ id: 1 }]);
    expect((await lerCategoria(ctx, 7, '3')).ok).toBe(true);
    expect((await lerCategoria(ctx, 7, '4')).ok).toBe(false);
    expect((await lerCategoria(ctx, 7, 'x')).ok).toBe(false);
    const i = await lerItem(ctx, 7, '10');
    expect(i.ok && i.valor.prazoTexto).toBeTruthy();
    expect(i.ok && i.valor.categoria).toEqual({ id: 3, nome: 'Hardware' });
    expect((await lerItem(ctx, 7, '11')).ok).toBe(false);
    expect((await lerItem(ctx, 7, 'slug-antigo')).ok).toBe(false);
  });

  test('carrinho para a tela: nome, itens, resumo sem texto longo, indisponível e item fora do catálogo', async () => {
    const lerFormulario = vi.fn(async (id: number) => (id === 10 ? FORMULARIO : null));
    const ctx = contexto({
      catalogo: {
        lerCarrinho: async () => ({
          id: 5,
          linhas: [
            { id: 1, itemId: 10, porPessoa: false, beneficiarios: [USUARIO], quantidade: 2 },
            { id: 2, itemId: 11, porPessoa: true, beneficiarios: [USUARIO, 'outra'], quantidade: 1 },
          ],
        }),
        lerDisponibilidade: async () => sucesso([
          { linha: 1, item: 10, motivo: null, prazo: { dias: 3, unidade: 'dias_uteis' } },
          { linha: 2, item: 11, motivo: 'despublicado', prazo: null },
          { linha: 3, item: 10, motivo: null, prazo: null },
        ]),
        lerFormulario,
      },
      portal: {
        lerDetalhesDasLinhas: async () => [
          { id: 1, itemId: 10, nome: 'Notebook', respostas: { perfil: 'Consulta' } },
          { id: 2, itemId: 11, nome: null, respostas: {} },
        ],
      },
    });
    const r = await lerCarrinhoParaTela(ctx, 7);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.carrinhoId).toBe(5);
    const [a, b, c] = r.valor.linhas;
    expect(a).toMatchObject({ id: 1, nome: 'Notebook', itens: 2, paraVoce: true, resumo: 'Perfil: Consulta.', disponivel: true, aviso: null });
    expect(b).toMatchObject({ id: 2, nome: 'Item fora do catálogo', itens: 2, paraVoce: false, resumo: null, disponivel: false });
    expect(b!.aviso).toBeTruthy();
    expect(c).toMatchObject({ id: 3, itens: 1, paraVoce: true, resumo: null });
    // Uma leitura do formulário por item distinto.
    expect(lerFormulario.mock.calls.map((x) => x[0])).toEqual([10, 11]);
  });

  test('carrinho inexistente ou vazio e falha da disponibilidade', async () => {
    const semCarrinho = contexto({ catalogo: { lerCarrinho: async () => null } });
    expect(await lerCarrinhoParaTela(semCarrinho, 7)).toEqual(sucesso({ carrinhoId: null, linhas: [] }));
    const vazio = contexto({ catalogo: { lerCarrinho: async () => ({ id: 5, linhas: [] }), lerDisponibilidade: async () => sucesso([]) } });
    expect(await lerCarrinhoParaTela(vazio, 7)).toEqual(sucesso({ carrinhoId: 5, linhas: [] }));
    const erro = { ok: false, erro: new Error('x') };
    const falhou = contexto({ catalogo: { lerCarrinho: async () => ({ id: 5, linhas: [] }), lerDisponibilidade: async () => erro } });
    expect(await lerCarrinhoParaTela(falhou, 7)).toBe(erro);
  });

  test('minhas solicitações: contagem por aba, página de 20, resumo dos itens e página além da última', async () => {
    const regs = Array.from({ length: 25 }, (_, i) => ({
      id: i + 1, numero: `REQ${String(i + 1).padStart(7, '0')}`, tipo: i === 0 ? 'incidente' : 'requisicao',
      estado: i < 22 ? 'aberta' : 'concluida', titulo: 't', criadoEm: '2026-12-01', paiId: null,
    }));
    const lerEstadosDosItens = vi.fn(async (ids: number[]) => new Map(ids.map((id) => [id, ['aguardando_aprovacao']])));
    const ctx = contexto({ portal: { lerMinhasSolicitacoes: async () => regs, lerEstadosDosItens } });

    const p1 = await lerSolicitacoes(ctx, 'abertas', 1, 7);
    expect(p1.contagem).toEqual({ abertas: 22, concluidas: 3, todas: 25 });
    expect(p1).toMatchObject({ pagina: 1, paginas: 2, total: 22, primeiro: 1, ultimo: TAMANHO_DA_PAGINA });
    expect(p1.cartoes[0]).toMatchObject({ numero: 'REQ0000001', rotuloDoEstado: 'Aberta', resumo: null });
    expect(p1.cartoes[1]!.resumo).toBe('1 item aguardando aprovação.');
    expect(lerEstadosDosItens.mock.calls[0]![0]).not.toContain(1);

    const alem = await lerSolicitacoes(ctx, 'abertas', 9, 7);
    expect(alem).toMatchObject({ pagina: 2, primeiro: 21, ultimo: 22 });

    const nenhuma = await lerSolicitacoes(contexto({ portal: { lerMinhasSolicitacoes: async () => [], lerEstadosDosItens } }), 'todas', 1, 7);
    expect(nenhuma).toMatchObject({ cartoes: [], pagina: 1, paginas: 1, total: 0, primeiro: 0, ultimo: 0 });
  });
});

describe('detalhe do pedido, TELA-018 (spec 0018, CT-E07)', () => {
  test('lê a REQ pelo número e pelo portal, os itens em ordem e o beneficiário de cada um', async () => {
    const c = clientePor((op) => {
      if (op.tabela === 'tarefas' && op.filtros.numero) return ok({ ...registro(9, 'REQ0000009', 'requisicao', 'aberta', '2026-11-30T13:12:00Z'), solicitante_id: USUARIO });
      if (op.tabela === 'tarefas') return ok([{ id: 91, numero: 'RITM0000091', estado: 'novo', titulo: 'Notebook' }, { id: 92, numero: 'RITM0000092', estado: 'em_atendimento', titulo: 'Monitor' }]);
      return ok([{ id: 91, beneficiario_id: USUARIO }]);
    });
    const lido = await portal.lerPedido(c, 'REQ0000009', 7);
    expect(lido!.pedido).toMatchObject({ id: 9, numero: 'REQ0000009', solicitanteId: USUARIO });
    expect(lido!.itens).toEqual([
      { numero: 'RITM0000091', titulo: 'Notebook', estado: 'novo', beneficiarioId: USUARIO },
      { numero: 'RITM0000092', titulo: 'Monitor', estado: 'em_atendimento', beneficiarioId: null },
    ]);
    const [req, filhos, benef] = operacoes(c);
    expect(req!.filtros).toEqual({ numero: 'REQ0000009', tipo: 'requisicao', portal_id: 7 });
    expect(filhos!.filtros).toEqual({ pai_id: 9, tipo: 'item_requisicao' });
    expect(benef!.filtros).toEqual({ 'in:id': [91, 92] });
  });

  test('REQ que a RLS esconde dá null; REQ sem itens não lê beneficiários', async () => {
    expect(await portal.lerPedido(clientePor(() => ok(null)), 'REQ0000001', 7)).toBeNull();
    const c = clientePor((op) => (op.filtros.numero ? ok({ ...registro(9, 'REQ0000009', 'requisicao', 'aberta', 'x'), solicitante_id: 'outra' }) : ok([])));
    expect((await portal.lerPedido(c, 'REQ0000009', 7))!.itens).toEqual([]);
    expect(operacoes(c)).toHaveLength(2);
  });

  test('caso de uso: número fora do formato, REQ invisível e REQ de outra pessoa são não encontrado; itens, para quem e resumo (achado 8)', async () => {
    const lerPedido = vi.fn(async (n: string, portalId: number) => (portalId !== 7 ? null : (n === 'REQ0000009'
      ? {
        pedido: { id: 9, numero: 'REQ0000009', tipo: 'requisicao', estado: 'aberta', titulo: 't', criadoEm: '2026-11-30T13:12:00Z', paiId: null, solicitanteId: USUARIO },
        itens: [
          { numero: 'RITM1', titulo: 'Notebook', estado: 'aguardando_aprovacao', beneficiarioId: USUARIO },
          { numero: 'RITM2', titulo: 'Notebook', estado: 'aguardando_aprovacao', beneficiarioId: 'outra' },
          { numero: 'RITM3', titulo: 'Monitor', estado: 'em_atendimento', beneficiarioId: null },
        ],
      }
      : n === 'REQ0000010'
        ? { pedido: { id: 10, numero: 'REQ0000010', tipo: 'requisicao', estado: 'aberta', titulo: 't', criadoEm: 'x', paiId: null, solicitanteId: 'outra' }, itens: [{ numero: 'RITM4', titulo: 'Monitor', estado: 'novo', beneficiarioId: USUARIO }] }
        : n === 'REQ0000011'
          // O que a RLS mostra a atendente, gestor ou auditor: nem solicitante nem beneficiária.
          ? { pedido: { id: 11, numero: 'REQ0000011', tipo: 'requisicao', estado: 'aberta', titulo: 't', criadoEm: 'x', paiId: null, solicitanteId: 'outra' }, itens: [{ numero: 'RITM5', titulo: 'Monitor', estado: 'novo', beneficiarioId: 'outra' }, { numero: 'RITM6', titulo: 'Monitor', estado: 'novo', beneficiarioId: null }] }
          : null)));
    const ctx = contexto({ portal: { lerPedido } });
    for (const n of ['INC0000456', 'REQ1', 'req0000009', "REQ0000009'"]) expect((await lerPedidoParaTela(ctx, n, 'Carla', 7)).ok).toBe(false);
    expect(lerPedido).not.toHaveBeenCalled();
    expect((await lerPedidoParaTela(ctx, 'REQ0000001', 'Carla', 7)).ok).toBe(false);
    expect((await lerPedidoParaTela(ctx, 'REQ0000011', 'Carla', 7)).ok).toBe(false);
    expect((await lerPedidoParaTela(ctx, 'REQ0000009', 'Carla', 8)).ok).toBe(false);
    expect(lerPedido).toHaveBeenCalledWith('REQ0000011', 7);
    const r = await lerPedidoParaTela(ctx, 'REQ0000009', 'Carla Mendes', 7);
    expect(r.ok && r.valor).toEqual({
      id: 9, numero: 'REQ0000009', souSolicitante: true, estado: 'aberta', pedidoPor: 'Carla Mendes (você)', enviadoEm: '30/11/2026 às 10:12',
      itens: [
        { numero: 'RITM1', titulo: 'Notebook', estado: 'aguardando_aprovacao', paraQuem: 'Carla Mendes (você)' },
        { numero: 'RITM2', titulo: 'Notebook', estado: 'aguardando_aprovacao', paraQuem: 'Outra pessoa' },
        { numero: 'RITM3', titulo: 'Monitor', estado: 'em_atendimento', paraQuem: null },
      ],
      resumoDosItens: '3 itens: 2 aguardando aprovação, 1 em atendimento.',
    });
    // Beneficiária de um item do pedido de outra pessoa: vê o pedido.
    const outro = await lerPedidoParaTela(ctx, 'REQ0000010', 'Carla', 7);
    expect(outro.ok && outro.valor).toMatchObject({ souSolicitante: false, pedidoPor: 'Outra pessoa', enviadoEm: null, resumoDosItens: '1 item: 1 novo.' });
    // Com o fuso da pessoa (spec 0025, RF-O22).
    const noFuso = await lerPedidoParaTela(ctx, 'REQ0000009', 'Carla Mendes', 7, 'America/Manaus');
    expect(noFuso.ok && noFuso.valor.enviadoEm).toBe('30/11/2026 às 09:12');
  });
});
