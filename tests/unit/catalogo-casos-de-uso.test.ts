// Casos de uso, acesso a dados e Server Actions de catálogo, carrinho,
// requisições e aprovações, com o cliente do Supabase simulado (spec 0007:
// RF-C01 a RF-C03, RF-C06, RF-C09, RF-C12, RF-C13, RF-C17, RF-C18, RF-C21;
// CT-C27 a CT-C30; ADR 0025, CTRL-045).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, type OperacaoDeTabela } from './apoio/supabase-falso';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { MENSAGENS_DE_APROVACAO } from '@/lib/dominio/aprovacoes/decisao';
import { MENSAGENS_DO_CARRINHO as MC } from '@/lib/dominio/catalogo/carrinho';
import { ErroDeFormulario, EsquemaAcrescentarLinha, EsquemaCriarDelegacao, EsquemaEnviarPedido, MENSAGENS_DE_ENTRADA_DO_CATALOGO as ME } from '@/lib/dominio/catalogo/entradas';
import { estadoDoResultadoDoCatalogo } from '@/lib/dominio/catalogo/estado-da-acao';
import { ErroDeDominio, falha, FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as MR } from '@/lib/dominio/registros/mensagens';
import { MENSAGENS_DE_REQUISICAO as MQ } from '@/lib/dominio/requisicoes/fluxo';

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
  carrinho: typeof import('@/lib/casos-de-uso/catalogo/carrinho');
  pedido: typeof import('@/lib/casos-de-uso/catalogo/pedido');
  aprovacoes: typeof import('@/lib/casos-de-uso/catalogo/aprovacoes');
  requisicao: typeof import('@/lib/casos-de-uso/catalogo/requisicao');
  acoes: typeof import('@/app/_acoes/catalogo');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    carrinho: await import('@/lib/casos-de-uso/catalogo/carrinho'),
    pedido: await import('@/lib/casos-de-uso/catalogo/pedido'),
    aprovacoes: await import('@/lib/casos-de-uso/catalogo/aprovacoes'),
    requisicao: await import('@/lib/casos-de-uso/catalogo/requisicao'),
    acoes: await import('@/app/_acoes/catalogo'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
});

const EU = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f';
const OUTRA = '00000000-0000-4000-8000-000000000020';
const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const AGORA = new Date('2026-12-07T12:00:00Z');
const erroDb = (code: string, details?: string) => ({ data: null, error: { code, message: 'mensagem interna do banco', details } });

function formJson(extra: Record<string, unknown> = {}) {
  return {
    id: 5, nome: 'Notebook', descricao_curta: null, descricao: null, por_pessoa: false, aceita_outra_pessoa: true,
    quantidade_maxima: 3, versao_formulario_id: 50, versao: 2,
    definicao: [{ nome_tecnico: 'setor', rotulo: 'Setor', tipo: 'escolha_unica', obrigatoria: true, opcoes: [{ valor: 'financeiro', rotulo: 'Financeiro' }] }],
    pode_solicitar: true, prazo: { minutos: 1200, minutos_por_dia: 600, vinte_quatro_sete: false, calendario_id: 1 }, hoje: '2026-12-07', ...extra,
  };
}
const linhaJson = (id: number, quantidade = 1, porPessoa = false, beneficiarios: string[] | null = null) => ({
  id, item_catalogo_id: 5, beneficiario_id: EU, beneficiarios, quantidade, itens_catalogo: { por_pessoa: porPessoa },
});
function ctxJson(extra: Record<string, unknown> = {}) {
  return {
    id: 9, numero: 'RITM0000009', tipo: 'item_requisicao', estado: 'concluido', versao: 4, motivo_espera: null, variante: null,
    pai_id: 8, pai_terminal: true, lote_demo_id: null, categoria_preenchida: true, termino_em: '2026-12-04T10:00:00Z',
    dias_uteis_desde_termino: 1, eh_solicitante: true, eh_beneficiario: false, pode_atender: false, coordena: false,
    gestor_de_mudancas: false, eh_responsavel: false, pode_ler_interno: false, pode_escrever_interno: false,
    grupo_atribuido_id: null, responsavel_id: null, filhas_abertas: null, incidente_grave: null, tem_problema_vinculado: null,
    vinculo_pai_id: null, tem_filhos_por_vinculo: null, duplicado_de_id: null, ...extra,
  };
}

type Config = {
  rpc?: Record<string, { data: unknown; error: unknown } | ((args: Record<string, unknown> | undefined) => { data: unknown; error: unknown })>;
  tabela?: (op: OperacaoDeTabela) => { data: unknown; error: unknown } | undefined;
};
function contexto(c: Config = {}): ContextoCatalogo {
  cliente = criarClienteFalso({
    rpcPor: (nome, args) => {
      if (nome === 'minha_autorizacao') return undefined;
      const r = c.rpc?.[nome];
      return typeof r === 'function' ? r(args) : (r ?? { data: null, error: null });
    },
    tabelaPor: c.tabela,
  });
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => AGORA, usuarioId: EU };
}
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
const tabelas = () => cliente.chamadas.filter((c) => c.metodo.startsWith('from:')).map((c) => c.argumentos[0] as OperacaoDeTabela);

/** Carrinho falso: `linhas` gravadas; insert e update devolvem o id. */
function carrinhoFalso(linhas: ReturnType<typeof linhaJson>[] | null, extra: (op: OperacaoDeTabela) => { data: unknown; error: unknown } | undefined = () => undefined) {
  return (op: OperacaoDeTabela) => {
    const e = extra(op);
    if (e) return e;
    if (op.tabela === 'carrinhos' && op.operacao === 'select') return { data: linhas === null ? null : { id: 3 }, error: null };
    if (op.tabela === 'carrinhos' && op.operacao === 'insert') return { data: { id: 4 }, error: null };
    if (op.tabela === 'itens_carrinho' && op.operacao === 'select' && op.colunas === 'carrinho_id') return { data: op.filtros.id === 1 ? { carrinho_id: 3 } : null, error: null };
    if (op.tabela === 'itens_carrinho' && op.operacao === 'select') return { data: linhas ?? [], error: null };
    if (op.tabela === 'itens_carrinho') return { data: { id: 11 }, error: null };
    return undefined;
  };
}
const entradaLinha = { portalId: 2, itemId: 5, beneficiarios: [EU], quantidade: 1, respostas: { setor: 'financeiro', extra: 1 } };

describe('CT-C27: portal, formulário e tradução do SQLSTATE (RF-C01, RF-C03)', () => {
  test('lerPortal: portal, redirecionamento e nulo', async () => {
    const p = { id: 2, slug: 'ti', nome: 'TI', descricao: null, publico: true, texto_boas_vindas: 'Oi', cor_primaria: null, cor_secundaria: null };
    expect(await contexto({ rpc: { portal_por_slug: { data: p, error: null } } }).dados.catalogo.lerPortal('ti')).toEqual({
      tipo: 'portal', id: 2, slug: 'ti', nome: 'TI', descricao: null, publico: true, textoBoasVindas: 'Oi', corPrimaria: null, corSecundaria: null,
    });
    expect(await contexto({ rpc: { portal_por_slug: { data: { redirecionar: 'novo' }, error: null } } }).dados.catalogo.lerPortal('velho')).toEqual({ tipo: 'redirecionar', slug: 'novo' });
    expect(await contexto().dados.catalogo.lerPortal('x')).toBeNull();
    expect(await contexto({ rpc: { portal_por_slug: erroDb('42501') } }).dados.catalogo.lerPortal('x')).toBeNull();
    await expect(contexto({ rpc: { portal_por_slug: { data: { id: 'x' }, error: null } } }).dados.catalogo.lerPortal('x')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('lerFormulario converte; prazo nulo; item invisível é nulo', async () => {
    const f = await contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } } }).dados.catalogo.lerFormulario(5);
    expect(f).toMatchObject({ id: 5, porPessoa: false, quantidadeMaxima: 3, versaoFormularioId: 50, podeSolicitar: true, prazo: { minutos: 1200, minutosPorDia: 600, vinteQuatroSete: false }, hoje: '2026-12-07' });
    expect((await contexto({ rpc: { formulario_do_item: { data: formJson({ prazo: null }), error: null } } }).dados.catalogo.lerFormulario(5))?.prazo).toBeNull();
    expect(await contexto().dados.catalogo.lerFormulario(5)).toBeNull();
  });

  test('erro desconhecido, sem código ou exceção do cliente: FalhaDeDependencia', async () => {
    await expect(contexto({ rpc: { minhas_aprovacoes: erroDb('XX000') } }).dados.catalogo.minhasAprovacoes()).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(contexto({ rpc: { minhas_aprovacoes: { data: null, error: { message: 'x' } } } }).dados.catalogo.minhasAprovacoes()).rejects.toBeInstanceOf(FalhaDeDependencia);
    contexto();
    const quebrado = { ...cliente, rpc: () => Promise.reject(new Error('rede')) };
    await expect(m.dados.criarAcessoDados(quebrado as never).catalogo.lerPortal('x')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('SQLSTATE padrão sem tradução própria', async () => {
    const c = contexto({ rpc: { cancelar_meu_item: erroDb('40001') } });
    expect(recusa(await c.dados.catalogo.cancelarMeuItem(9, 4, 1, null, CORRELACAO))).toEqual(['conflito_de_versao', MR.conflitoDeVersao]);
  });
});

describe('CT-C28: carrinho (RF-C06 a RF-C08, RF-C10)', () => {
  test('acrescentar cria o carrinho na primeira linha e grava a linha saneada', async () => {
    const c = contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } }, tabela: carrinhoFalso(null) });
    expect(await m.carrinho.acrescentarLinha(c, entradaLinha)).toEqual({ ok: true, valor: { id: 11 } });
    const insert = tabelas().find((o) => o.tabela === 'itens_carrinho' && o.operacao === 'insert');
    expect(insert?.valor).toEqual({ carrinho_id: 4, item_catalogo_id: 5, versao_formulario_id: 50, beneficiario_id: EU, beneficiarios: null, quantidade: 1, respostas: { setor: 'financeiro' } });
    expect(tabelas().find((o) => o.tabela === 'carrinhos' && o.operacao === 'insert')?.valor).toEqual({ usuario_id: EU, portal_id: 2 });
  });

  test('acrescentar no carrinho existente; por pessoa grava a lista', async () => {
    const c = contexto({ rpc: { formulario_do_item: { data: formJson({ por_pessoa: true, quantidade_maxima: 1 }), error: null } }, tabela: carrinhoFalso([linhaJson(1, 2)]) });
    expect((await m.carrinho.acrescentarLinha(c, { ...entradaLinha, beneficiarios: [EU, OUTRA] })).ok).toBe(true);
    expect(tabelas().some((o) => o.tabela === 'carrinhos' && o.operacao === 'insert')).toBe(false);
    expect(tabelas().find((o) => o.operacao === 'insert')?.valor).toMatchObject({ carrinho_id: 3, beneficiario_id: EU, beneficiarios: [EU, OUTRA] });
  });

  test('carrinho criado ao mesmo tempo por outro pedido: lê o existente', async () => {
    let lido = 0;
    const c = contexto({
      rpc: { formulario_do_item: { data: formJson(), error: null } },
      tabela: carrinhoFalso(null, (op) => {
        if (op.tabela === 'carrinhos' && op.operacao === 'insert') return erroDb('23505');
        if (op.tabela === 'carrinhos' && op.operacao === 'select') return { data: lido++ === 0 ? null : { id: 7 }, error: null };
        return undefined;
      }),
    });
    expect((await m.carrinho.acrescentarLinha(c, entradaLinha)).ok).toBe(true);
    expect(tabelas().find((o) => o.operacao === 'insert' && o.tabela === 'itens_carrinho')?.valor).toMatchObject({ carrinho_id: 7 });
  });

  test('criar carrinho: outro erro, ou 23505 sem carrinho, é FalhaDeDependencia', async () => {
    const c1 = contexto({ tabela: (op) => (op.operacao === 'insert' ? erroDb('XX000') : undefined) });
    await expect(c1.dados.catalogo.criarCarrinho(EU, 2)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const c2 = contexto({ tabela: (op) => (op.operacao === 'insert' ? erroDb('23505') : undefined) });
    await expect(c2.dados.catalogo.criarCarrinho(EU, 2)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('recusas antes de gravar: item invisível, sem permissão, forma, formulário e limite', async () => {
    expect(recusa(await m.carrinho.acrescentarLinha(contexto(), entradaLinha))).toEqual(['nao_encontrado', MC.itemNaoEncontrado]);
    for (const extra of [{ pode_solicitar: false }, { versao_formulario_id: null }]) {
      const c = contexto({ rpc: { formulario_do_item: { data: formJson(extra), error: null } } });
      expect(recusa(await m.carrinho.acrescentarLinha(c, entradaLinha))).toEqual(['sem_permissao', MC.naoPodePedir]);
    }
    const forma = contexto({ rpc: { formulario_do_item: { data: formJson({ aceita_outra_pessoa: false }), error: null } } });
    expect(recusa(await m.carrinho.acrescentarLinha(forma, { ...entradaLinha, beneficiarios: [OUTRA] }))).toEqual(['entrada_invalida', MC.soParaVoce]);
    const form = contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } } });
    const r = await m.carrinho.acrescentarLinha(form, { ...entradaLinha, respostas: {} });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toBeInstanceOf(ErroDeFormulario);
    const cheio = contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } }, tabela: carrinhoFalso([linhaJson(1, 50)]) });
    expect(recusa(await m.carrinho.acrescentarLinha(cheio, entradaLinha))).toEqual(['regra_violada', MC.limite]);
    expect(tabelas().some((o) => o.operacao === 'insert')).toBe(false);
  });

  test('o gatilho do banco recusa acima do limite (23514)', async () => {
    const c = contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } }, tabela: carrinhoFalso([], (op) => (op.operacao === 'insert' && op.tabela === 'itens_carrinho' ? erroDb('23514') : undefined)) });
    expect(recusa(await m.carrinho.acrescentarLinha(c, entradaLinha))).toEqual(['regra_violada', MC.limite]);
  });

  test('alterar: linha de outra pessoa é não encontrada; troca a linha antiga na conta do limite', async () => {
    expect(recusa(await m.carrinho.alterarLinha(contexto({ tabela: carrinhoFalso([]) }), { linhaId: 99, beneficiarios: [EU], quantidade: 1, respostas: {} }))).toEqual(['nao_encontrado', MC.linhaNaoEncontrada]);
    const c = contexto({ rpc: { formulario_do_item: { data: formJson({ quantidade_maxima: 50 }), error: null } }, tabela: carrinhoFalso([linhaJson(1, 49)]) });
    expect(await m.carrinho.alterarLinha(c, { linhaId: 1, beneficiarios: [EU], quantidade: 50, respostas: { setor: 'financeiro' } })).toEqual({ ok: true, valor: { id: 1 } });
    expect(tabelas().find((o) => o.operacao === 'update')).toMatchObject({ filtros: { id: 1 }, valor: { quantidade: 50, versao_formulario_id: 50 } });
  });

  test('alterar: recusa de formulário e de limite', async () => {
    const semResposta = contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } }, tabela: carrinhoFalso([linhaJson(1)]) });
    expect((await m.carrinho.alterarLinha(semResposta, { linhaId: 1, beneficiarios: [EU], quantidade: 1, respostas: {} })).ok).toBe(false);
    const cheio = contexto({ rpc: { formulario_do_item: { data: formJson({ quantidade_maxima: 50 }), error: null } }, tabela: carrinhoFalso([linhaJson(1), linhaJson(2, 49)]) });
    expect(recusa(await m.carrinho.alterarLinha(cheio, { linhaId: 1, beneficiarios: [EU], quantidade: 2, respostas: { setor: 'financeiro' } }))).toEqual(['regra_violada', MC.limite]);
  });

  test('alterar e remover: linha que sumiu entre a leitura e a gravação', async () => {
    const some = (op: OperacaoDeTabela) => (op.operacao === 'update' || op.operacao === 'delete' ? { data: null, error: null } : undefined);
    const c = contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } }, tabela: carrinhoFalso([linhaJson(1)], some) });
    expect(recusa(await m.carrinho.alterarLinha(c, { linhaId: 1, beneficiarios: [EU], quantidade: 1, respostas: { setor: 'financeiro' } }))).toEqual(['nao_encontrado', MC.linhaNaoEncontrada]);
    expect(recusa(await m.carrinho.removerLinha(c, { linhaId: 1 }))).toEqual(['nao_encontrado', MC.linhaNaoEncontrada]);
    const erro = contexto({ tabela: (op) => (op.operacao === 'update' || op.operacao === 'delete' ? erroDb('42501') : undefined) });
    expect(recusa(await erro.dados.catalogo.removerLinha(1))).toEqual(['nao_encontrado', MC.linhaNaoEncontrada]);
    expect(recusa(await erro.dados.catalogo.alterarLinha(1, { versaoFormularioId: 1, beneficiarios: [EU], porPessoa: false, quantidade: 1, respostas: {} }))).toEqual(['nao_encontrado', MC.linhaNaoEncontrada]);
  });

  test('remover a própria linha', async () => {
    expect(await m.carrinho.removerLinha(contexto({ tabela: carrinhoFalso([]) }), { linhaId: 1 })).toEqual({ ok: true, valor: { id: 1 } });
    expect(tabelas()[0]).toMatchObject({ tabela: 'itens_carrinho', operacao: 'delete', filtros: { id: 1 } });
  });

  test('leitura do carrinho com erro do banco: FalhaDeDependencia', async () => {
    for (const falhar of [(op: OperacaoDeTabela) => op.tabela === 'carrinhos', (op: OperacaoDeTabela) => op.tabela === 'itens_carrinho']) {
      const c = contexto({ tabela: carrinhoFalso([], (op) => (falhar(op) ? erroDb('XX000') : undefined)) });
      await expect(c.dados.catalogo.lerCarrinho(EU, 2)).rejects.toBeInstanceOf(FalhaDeDependencia);
    }
    const c = contexto({ tabela: (op) => (op.colunas === 'carrinho_id' ? erroDb('XX000') : undefined) });
    await expect(c.dados.catalogo.lerLinha(1)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('lerLinha: linha que a leitura das linhas não traz é nula; item por pessoa sem lista usa o único', async () => {
    const c = contexto({ tabela: carrinhoFalso([linhaJson(2)]) });
    expect(await c.dados.catalogo.lerLinha(1)).toBeNull();
    const d = contexto({ tabela: carrinhoFalso([linhaJson(2, 1, true, null), { ...linhaJson(1), itens_catalogo: null as never }]) });
    expect((await d.dados.catalogo.lerCarrinho(EU, 2))?.linhas).toEqual([
      { id: 1, itemId: 5, porPessoa: false, beneficiarios: [EU], quantidade: 1 },
      { id: 2, itemId: 5, porPessoa: true, beneficiarios: [EU], quantidade: 1 },
    ]);
  });

  test('resumo: disponibilidade e prazo em dias úteis; sem carrinho, vazio', async () => {
    expect(await m.carrinho.resumirCarrinho(contexto({ tabela: carrinhoFalso(null) }), 2)).toEqual({ ok: true, valor: { carrinhoId: null, linhas: [] } });
    const disp = [
      { linha: 1, item: 5, motivo: null, prazo: { minutos: 1200, minutos_por_dia: 600, vinte_quatro_sete: false } },
      { linha: 2, item: 6, motivo: 'despublicado', prazo: null },
    ];
    const c = contexto({ rpc: { disponibilidade_carrinho: { data: disp, error: null } }, tabela: carrinhoFalso([]) });
    expect(await m.carrinho.resumirCarrinho(c, 2)).toEqual({ ok: true, valor: { carrinhoId: 3, linhas: [
      { linha: 1, item: 5, disponivel: true, aviso: null, prazo: 'até 2 dias úteis' },
      { linha: 2, item: 6, disponivel: false, aviso: 'Este item não está mais disponível. Remova do carrinho.', prazo: null },
    ] } });
    const recusado = contexto({ rpc: { disponibilidade_carrinho: erroDb('42501') }, tabela: carrinhoFalso([]) });
    expect((await m.carrinho.resumirCarrinho(recusado, 2)).ok).toBe(false);
  });
});

describe('CT-C29: envio do pedido (RF-C09)', () => {
  const envio = { carrinhoId: 3, chave: '00000000-0000-4000-8000-0000000000aa', titulo: null, comentario: 'Urgente' };

  test('devolve a REQ, os detalhes com prazo e as linhas puladas', async () => {
    const data = {
      requisicao: 'REQ0000001', itens: ['RITM0000001'], ignoradas: [4],
      detalhes: [{ numero: 'RITM0000001', item: 'Notebook', beneficiario: 'Ana', estado: 'aberto', prazo: '2026-12-09T20:00:00Z', proximo: 'Em fila do grupo TI' },
        { numero: 'RITM0000002', item: 'Mouse', beneficiario: 'Ana', estado: 'aguardando_aprovacao', prazo: null, proximo: null }],
    };
    const c = contexto({ rpc: { submeter_carrinho: { data, error: null } } });
    const r = await m.pedido.enviarPedido(c, envio);
    expect(r).toMatchObject({ ok: true, valor: { requisicao: 'REQ0000001', repetido: false, ignoradas: [4] } });
    if (r.ok) expect(r.valor.detalhes.map((d) => d.prazo)).toEqual([new Date('2026-12-09T20:00:00Z'), null]);
    expect(chamadasDe(cliente, 'rpc:submeter_carrinho')[0]?.[0]).toEqual({ p_carrinho_id: 3, p_titulo: null, p_chave: envio.chave, p_comentario: 'Urgente' });
    const repetido = contexto({ rpc: { submeter_carrinho: { data: { ...data, repetido: true }, error: null } } });
    expect(await m.pedido.enviarPedido(repetido, envio)).toMatchObject({ ok: true, valor: { repetido: true } });
  });

  test('formulário recusado no banco: erro por campo com a linha', async () => {
    const c = contexto({ rpc: { submeter_carrinho: erroDb('22023', JSON.stringify({ linha: 4, campo: 'setor', codigo: 'opcao_invalida' })) } });
    const r = await m.pedido.enviarPedido(c, envio);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro).toBeInstanceOf(ErroDeFormulario);
      expect(estadoDoResultadoDoCatalogo(r)).toEqual({ ok: false, codigo: 'entrada_invalida', mensagem: MR.entradaInvalida, campos: { setor: MC.formularioMudou }, linha: 4 });
    }
  });

  test.each([
    ['P0002', undefined, 'nao_encontrado', MC.carrinhoNaoEncontrado],
    ['42501', undefined, 'regra_violada', MC.nenhumaDisponivel],
    ['23514', undefined, 'regra_violada', MC.limite],
    ['22023', undefined, 'entrada_invalida', MC.naoPodeSerPedido],
    ['22023', 'não é json', 'entrada_invalida', MC.naoPodeSerPedido],
    ['22023', '{"linha":"x"}', 'entrada_invalida', MC.naoPodeSerPedido],
  ])('SQLSTATE %s (detalhe %s) vira %s', async (code, details, codigo, mensagem) => {
    expect(recusa(await m.pedido.enviarPedido(contexto({ rpc: { submeter_carrinho: erroDb(code, details) } }), envio))).toEqual([codigo, mensagem]);
  });
});

describe('CT-C30: aprovações, delegação e ações do solicitante (RF-C12, RF-C13, RF-C17, RF-C18)', () => {
  test('decidir: rejeição curta não chama o banco; aprovada chega com o comentário aparado', async () => {
    const c = contexto();
    expect(recusa(await m.aprovacoes.decidirAprovacao(c, { aprovacaoId: 1, decisao: 'rejeitada', comentario: 'não', exigeJustificativa: false }))).toEqual(['entrada_invalida', MENSAGENS_DE_APROVACAO.motivoCurto]);
    expect(chamadasDe(cliente, 'rpc:decidir_aprovacao')).toHaveLength(0);
    expect(await m.aprovacoes.decidirAprovacao(c, { aprovacaoId: 1, decisao: 'aprovada', comentario: ' ok ', exigeJustificativa: false })).toEqual({ ok: true, valor: { id: 1 } });
    expect(chamadasDe(cliente, 'rpc:decidir_aprovacao')[0]?.[0]).toEqual({ p_aprovacao_id: 1, p_decisao: 'aprovada', p_comentario: 'ok' });
    const fora = contexto({ rpc: { decidir_aprovacao: erroDb('P0002') } });
    expect(recusa(await m.aprovacoes.decidirAprovacao(fora, { aprovacaoId: 1, decisao: 'aprovada', comentario: null, exigeJustificativa: false }))).toEqual(['nao_encontrado', MENSAGENS_DE_APROVACAO.naoEncontrada]);
    const semJustificativa = contexto({ rpc: { decidir_aprovacao: erroDb('22023') } });
    expect(recusa(await m.aprovacoes.decidirAprovacao(semJustificativa, { aprovacaoId: 1, decisao: 'aprovada', comentario: null, exigeJustificativa: false }))).toEqual(['entrada_invalida', MENSAGENS_DE_APROVACAO.justificativa]);
    expect(recusa(await m.aprovacoes.decidirAprovacao(semJustificativa, { aprovacaoId: 1, decisao: 'rejeitada', comentario: 'motivo longo o bastante', exigeJustificativa: false }))).toEqual(['entrada_invalida', MENSAGENS_DE_APROVACAO.motivoCurto]);
  });

  test('delegar: o domínio recusa para si; a válida grava com datas ISO', async () => {
    const base = { delegadoId: OUTRA, inicio: AGORA, fim: new Date(AGORA.getTime() + 86_400_000), escopo: 'itens' as const, itens: [5], incluiPendentes: false, motivo: 'Férias' };
    expect(recusa(await m.aprovacoes.criarDelegacao(contexto(), { ...base, delegadoId: EU }))).toEqual(['entrada_invalida', MENSAGENS_DE_APROVACAO.delegadoInvalido]);
    const c = contexto({ rpc: { criar_delegacao: { data: 12, error: null } } });
    expect(await m.aprovacoes.criarDelegacao(c, base)).toEqual({ ok: true, valor: { id: 12 } });
    expect(chamadasDe(cliente, 'rpc:criar_delegacao')[0]?.[0]).toEqual({
      p_delegado_id: OUTRA, p_inicio: AGORA.toISOString(), p_fim: base.fim.toISOString(), p_escopo: 'itens', p_itens: [5], p_inclui_pendentes: false, p_motivo: 'Férias',
    });
    const semItens = contexto({ rpc: { criar_delegacao: { data: 13, error: null } } });
    await m.aprovacoes.criarDelegacao(semItens, { ...base, escopo: 'aprovacoes', itens: null });
    expect(chamadasDe(cliente, 'rpc:criar_delegacao')[0]?.[0]).toMatchObject({ p_itens: null });
    const recusada = contexto({ rpc: { criar_delegacao: erroDb('22023') } });
    expect(recusa(await m.aprovacoes.criarDelegacao(recusada, base))).toEqual(['entrada_invalida', MENSAGENS_DE_APROVACAO.delegadoInvalido]);
  });

  test('minhas aprovações converte as datas', async () => {
    const a = { id: 1, numero: 'APR0000001', registro: 'RITM0000001', titulo: 'Notebook', tipo: 'item_requisicao', nivel: 1, prazo_em: '2026-12-08T12:00:00Z', exige_justificativa: false, titular: 'Bruno' };
    const c = contexto({ rpc: { minhas_aprovacoes: { data: [a, { ...a, id: 2, prazo_em: null, titular: null }], error: null } } });
    const r = await m.aprovacoes.listarMinhasAprovacoes(c);
    expect(r.ok && r.valor.map((x) => [x.id, x.prazoEm, x.titular])).toEqual([[1, new Date('2026-12-08T12:00:00Z'), 'Bruno'], [2, null, null]]);
    expect((await m.aprovacoes.listarMinhasAprovacoes(contexto({ rpc: { minhas_aprovacoes: erroDb('42501') } }))).ok).toBe(false);
  });

  test('cancelar item e REQ', async () => {
    const c = contexto({ rpc: { cancelar_meu_item: { data: { id: 9, estado: 'cancelado', versao: 5 }, error: null } } });
    expect(await m.requisicao.cancelarItem(c, { tarefaId: 9, versao: 4, motivoId: 1, observacao: null })).toEqual({ ok: true, valor: { id: 9, estado: 'cancelado', versao: 5 } });
    expect(chamadasDe(cliente, 'rpc:cancelar_meu_item')[0]?.[0]).toMatchObject({ p_id_correlacao: CORRELACAO });
    const naoPode = contexto({ rpc: { cancelar_meu_item: erroDb('23514') } });
    expect(recusa(await m.requisicao.cancelarItem(naoPode, { tarefaId: 9, versao: 4, motivoId: 1, observacao: null }))).toEqual(['regra_violada', MQ.naoCancelaSozinho]);
    const req = { requisicao: 'REQ0000001', cancelados: ['RITM0000001'], pedidos: ['RITM0000002'], estado: 'aberta' };
    const r = contexto({ rpc: { cancelar_minha_requisicao: { data: req, error: null } } });
    expect(await m.requisicao.cancelarRequisicao(r, { requisicaoId: 8, motivoId: 1, observacao: 'x' })).toEqual({ ok: true, valor: req });
    const enc = contexto({ rpc: { cancelar_minha_requisicao: erroDb('23514') } });
    expect(recusa(await m.requisicao.cancelarRequisicao(enc, { requisicaoId: 8, motivoId: 1, observacao: null }))).toEqual(['regra_violada', MQ.requisicaoEncerrada]);
  });

  test('pedir cancelamento: só quem pediu ou recebe, item aberto, nota pública', async () => {
    const em = ctxJson({ estado: 'em_atendimento' });
    const c = contexto({ rpc: { contexto_de_acao: { data: em, error: null }, adicionar_nota: { data: { id: 9 }, error: null } } });
    expect(await m.requisicao.pedirCancelamento(c, { tarefaId: 9, motivo: 'Não preciso mais' })).toEqual({ ok: true, valor: { id: 9 } });
    expect(chamadasDe(cliente, 'rpc:adicionar_nota')[0]?.[0]).toMatchObject({ p_tarefa_id: 9, p_corpo: 'Pedido de cancelamento: Não preciso mais', p_privada: false });
    expect(recusa(await m.requisicao.pedirCancelamento(contexto(), { tarefaId: 9, motivo: 'Não preciso mais' }))[0]).toBe('nao_encontrado');
    const inc = contexto({ rpc: { contexto_de_acao: { data: ctxJson({ tipo: 'incidente' }), error: null } } });
    expect(recusa(await m.requisicao.pedirCancelamento(inc, { tarefaId: 9, motivo: 'Não preciso mais' }))[0]).toBe('nao_encontrado');
    const alheio = contexto({ rpc: { contexto_de_acao: { data: ctxJson({ estado: 'aberto', eh_solicitante: false }), error: null } } });
    expect(recusa(await m.requisicao.pedirCancelamento(alheio, { tarefaId: 9, motivo: 'Não preciso mais' }))).toEqual(['sem_permissao', MQ.soQuemPediu]);
    const fim = contexto({ rpc: { contexto_de_acao: { data: ctxJson({ eh_solicitante: false, eh_beneficiario: true }), error: null } } });
    expect(recusa(await m.requisicao.pedirCancelamento(fim, { tarefaId: 9, motivo: 'Não preciso mais' }))).toEqual(['regra_violada', MQ.requisicaoEncerrada]);
  });

  test('informar que não foi atendido: concluído, dentro do prazo pelo calendário (PEND-027)', async () => {
    const ok = contexto({ rpc: { contexto_de_acao: { data: ctxJson(), error: null }, informar_nao_atendido: { data: { id: 9, estado: 'em_atendimento', versao: 5 }, error: null } } });
    expect(await m.requisicao.informarNaoAtendido(ok, { tarefaId: 9, versao: 4, motivo: 'O notebook não chegou' })).toEqual({ ok: true, valor: { id: 9, estado: 'em_atendimento', versao: 5 } });
    const casos: [Record<string, unknown> | null, string, string][] = [
      [null, 'nao_encontrado', MR.naoEncontrado],
      [ctxJson({ tipo: 'incidente' }), 'nao_encontrado', MR.naoEncontrado],
      [ctxJson({ eh_solicitante: false }), 'sem_permissao', MQ.soQuemPediu],
      [ctxJson({ estado: 'em_atendimento', eh_beneficiario: true }), 'regra_violada', MQ.soConcluido],
      [ctxJson({ dias_uteis_desde_termino: 6 }), 'regra_violada', MQ.prazoEsgotado],
      [ctxJson({ dias_uteis_desde_termino: undefined }), 'regra_violada', MQ.prazoEsgotado],
    ];
    for (const [ctx, codigo, mensagem] of casos) {
      const c = contexto({ rpc: { contexto_de_acao: { data: ctx, error: null } } });
      expect(recusa(await m.requisicao.informarNaoAtendido(c, { tarefaId: 9, versao: 4, motivo: 'O notebook não chegou' }))).toEqual([codigo, mensagem]);
    }
    const banco = contexto({ rpc: { contexto_de_acao: { data: ctxJson(), error: null }, informar_nao_atendido: erroDb('23514') } });
    expect(recusa(await m.requisicao.informarNaoAtendido(banco, { tarefaId: 9, versao: 4, motivo: 'O notebook não chegou' }))).toEqual(['regra_violada', MQ.prazoEsgotado]);
  });
});

describe('entradas e estado da ação (RF-C21)', () => {
  test('respostas e beneficiários em JSON; JSON malformado é recusado', () => {
    const ok = EsquemaAcrescentarLinha.safeParse({ portalId: '2', itemId: '5', beneficiarios: JSON.stringify([EU]), respostas: '{"setor":"financeiro"}' });
    expect(ok).toEqual({ success: true, data: { portalId: 2, itemId: 5, beneficiarios: [EU], quantidade: 1, respostas: { setor: 'financeiro' } } });
    const ruim = EsquemaAcrescentarLinha.safeParse({ portalId: '2', itemId: '5', beneficiarios: '[', respostas: '{' });
    expect(ruim.success).toBe(false);
    if (!ruim.success) expect(ruim.error.issues.map((i) => i.message)).toEqual([ME.beneficiarios, ME.respostas]);
  });

  test('objeto já decodificado passa direto; opcional preenchido é aparado', () => {
    expect(EsquemaAcrescentarLinha.safeParse({ portalId: 2, itemId: 5, beneficiarios: [EU], quantidade: 2, respostas: { a: 1 } }).success).toBe(true);
    const r = EsquemaEnviarPedido.safeParse({ carrinhoId: '3', chave: '00000000-0000-4000-8000-0000000000aa', titulo: ' Meu pedido ', comentario: '' });
    expect(r.success && [r.data.titulo, r.data.comentario]).toEqual(['Meu pedido', null]);
  });

  test('delegação: datas ISO viram Date; itens vazios viram null', () => {
    const r = EsquemaCriarDelegacao.safeParse({ delegadoId: OUTRA, inicio: '2026-12-07T12:00:00Z', fim: '2026-12-08T12:00:00-03:00', escopo: 'aprovacoes', itens: '', incluiPendentes: 'on' });
    expect(r.success && [r.data.inicio, r.data.fim, r.data.itens, r.data.incluiPendentes, r.data.motivo]).toEqual([new Date('2026-12-07T12:00:00Z'), new Date('2026-12-08T15:00:00Z'), null, true, null]);
  });

  test('ErroDeFormulario guarda o primeiro erro de cada campo', () => {
    const e = new ErroDeFormulario([{ campo: 'a', mensagem: '1' }, { campo: 'a', mensagem: '2' }, { campo: 'b', mensagem: '3' }]);
    expect([e.codigo, e.campos, e.linha, e.name]).toEqual(['entrada_invalida', { a: '1', b: '3' }, null, 'ErroDeFormulario']);
  });

  test('estado: sucesso e erro de domínio comum', () => {
    expect(estadoDoResultadoDoCatalogo(sucesso(1))).toEqual({ ok: true, valor: 1 });
    expect(estadoDoResultadoDoCatalogo(falha(new ErroDeDominio('regra_violada', 'x')))).toEqual({ ok: false, codigo: 'regra_violada', mensagem: 'x' });
  });
});

describe('Server Actions (RF-C21)', () => {
  function formulario(campos: Record<string, string>): FormData {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  }

  test('sem sessão: redireciona antes de qualquer RPC', async () => {
    contexto();
    cliente = criarClienteFalso({ claims: null });
    await expect(m.acoes.removerLinha(null, formulario({ linhaId: '1' }))).rejects.toMatchObject({ tipo: 'redirect' });
    expect(cliente.chamadas.some((c) => c.metodo.startsWith('from:'))).toBe(false);
  });

  test('entrada inválida volta com os campos; formulário recusado volta com o campo da variável', async () => {
    contexto();
    const r = await m.acoes.removerLinha(null, formulario({ linhaId: 'x' }));
    expect(r).toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { linhaId: ME.id } });
    contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } }, tabela: carrinhoFalso(null) });
    const f = await m.acoes.acrescentarLinha(null, formulario({ portalId: '2', itemId: '5', beneficiarios: JSON.stringify([EU]), respostas: '{}' }));
    expect(f).toEqual({ ok: false, codigo: 'entrada_invalida', mensagem: MR.entradaInvalida, campos: { setor: 'Preencha o campo Setor.' }, linha: null });
  });

  test('cada ação chama o seu caso de uso', async () => {
    const chave = '00000000-0000-4000-8000-0000000000aa';
    const casos: [keyof Modulos['acoes'], Record<string, string>, string][] = [
      ['alterarLinha', { linhaId: '1', beneficiarios: JSON.stringify([EU]), respostas: '{"setor":"financeiro"}' }, 'from:itens_carrinho'],
      ['removerLinha', { linhaId: '1' }, 'from:itens_carrinho'],
      ['enviarPedido', { carrinhoId: '3', chave }, 'rpc:submeter_carrinho'],
      ['decidirAprovacao', { aprovacaoId: '1', decisao: 'aprovada' }, 'rpc:decidir_aprovacao'],
      ['criarDelegacao', { delegadoId: OUTRA, inicio: new Date().toISOString(), fim: new Date(Date.now() + 86_400_000).toISOString(), escopo: 'aprovacoes' }, 'rpc:criar_delegacao'],
      ['cancelarItem', { tarefaId: '9', versao: '4', motivoId: '1' }, 'rpc:cancelar_meu_item'],
      ['cancelarRequisicao', { requisicaoId: '8', motivoId: '1' }, 'rpc:cancelar_minha_requisicao'],
      ['pedirCancelamento', { tarefaId: '9', motivo: 'Não preciso mais' }, 'rpc:contexto_de_acao'],
      ['informarNaoAtendido', { tarefaId: '9', versao: '4', motivo: 'O notebook não chegou' }, 'rpc:contexto_de_acao'],
    ];
    for (const [acao, campos, chamada] of casos) {
      contexto({ rpc: { formulario_do_item: { data: formJson(), error: null } }, tabela: carrinhoFalso([linhaJson(1)]) });
      await m.acoes[acao](null, formulario(campos)).catch(() => undefined);
      expect(cliente.chamadas.some((c) => c.metodo === chamada), acao).toBe(true);
    }
  });

  test('banco fora do ar: mensagem genérica, evento no log sem a mensagem do banco', async () => {
    contexto({ rpc: { cancelar_meu_item: erroDb('XX000') } });
    const r = await m.acoes.cancelarItem(null, formulario({ tarefaId: '9', versao: '4', motivoId: '1' }));
    expect(r).toEqual({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(saidaDeLog.join('\n')).toContain('requisicoes.cancelamento_falhou');
    expect(saidaDeLog.join('\n')).not.toContain('mensagem interna do banco');
  });

  test('defeito de código segue para o erro genérico do Next', async () => {
    contexto({ rpc: { cancelar_meu_item: { data: null, error: null } } });
    const base = cliente;
    const defeituosa = { get error(): unknown { throw new TypeError('defeito'); }, data: null };
    cliente = { ...base, rpc: (nome: string, args?: Record<string, unknown>) => (nome === 'cancelar_meu_item' ? Promise.resolve(defeituosa) : base.rpc(nome, args)) } as typeof cliente;
    await expect(m.acoes.cancelarItem(null, formulario({ tarefaId: '9', versao: '4', motivoId: '1' }))).rejects.toBeInstanceOf(TypeError);
  });

  test('arquivo no formulário vira campo ausente', async () => {
    contexto();
    const f = new FormData();
    f.set('linhaId', new Blob(['x']));
    expect(await m.acoes.removerLinha(null, f)).toMatchObject({ ok: false, campos: { linhaId: ME.id } });
  });
});
