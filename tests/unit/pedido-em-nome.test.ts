// Spec 0028, entrega C (TELA-118): entradas, dados e caso de uso do pedido em nome.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { buscarPessoasParaPedido, enviarPedidoEmNome } from '@/app/_acoes/pedido-em-nome';
import { criarAcessoDados } from '@/lib/dados';
import { ErroDeDominio, FalhaDeDependencia } from '@/lib/dominio/erros';
import { abrirPedidoEmNome, buscarPessoasDoPedido } from '@/lib/casos-de-uso/atendimento/pedido-em-nome';
import * as dados from '@/lib/dados/pedido-em-nome';
import { MENSAGENS_DO_PEDIDO_EM_NOME as M, textoDoMotivo } from '@/lib/dominio/requisicoes/em-nome';
import { EsquemaPedidoEmNome } from '@/lib/dominio/requisicoes/em-nome-entradas';

vi.mock('server-only', () => ({}));
// lib/env.ts valida no import: o ambiente entra antes dos imports.
await vi.hoisted(async () => {
  const { aplicarAmbiente } = await import('./apoio/ambiente');
  aplicarAmbiente((nome, valor) => vi.stubEnv(nome, valor));
});
const { exigirPapel } = vi.hoisted(() => ({ exigirPapel: vi.fn() }));
vi.mock('@/lib/sessao', () => ({ exigirPapel }));
vi.mock('@/lib/dados/limite', () => ({ limitador: {} }));

const PESSOA = '11111111-1111-4111-8111-111111111111';
const CHAVE = '22222222-2222-4222-8222-222222222222';
const entrada = {
  solicitanteId: PESSOA, beneficiarioId: '', portalId: '3', itemId: '7',
  respostas: '{"motivo":"x"}', comentario: '  ', chave: CHAVE,
};

function cliente(respostas: Record<string, { data?: unknown; error?: unknown }>) {
  const chamadas: [string, Record<string, unknown> | undefined][] = [];
  return {
    chamadas,
    rpc: async (nome: string, argumentos?: Record<string, unknown>) => {
      chamadas.push([nome, argumentos]);
      const r = respostas[nome] ?? {};
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
}

describe('entradas', () => {
  test('vazios viram nulo e as respostas viram objeto', () => {
    const e = EsquemaPedidoEmNome.parse(entrada);
    expect(e).toMatchObject({ beneficiarioId: null, portalId: 3, itemId: 7, respostas: { motivo: 'x' }, comentario: null });
  });

  test.each(['[1]', '"a"', 'null', '{'])('respostas %s são recusadas', (respostas) => {
    expect(EsquemaPedidoEmNome.safeParse({ ...entrada, respostas }).success).toBe(false);
  });

  test('beneficiário e comentário preenchidos ou ausentes', () => {
    expect(EsquemaPedidoEmNome.parse({ ...entrada, beneficiarioId: PESSOA, comentario: ' oi ' })).toMatchObject({ beneficiarioId: PESSOA, comentario: 'oi' });
    const sem = { solicitanteId: PESSOA, portalId: '3', itemId: '7', respostas: '{}', chave: CHAVE };
    expect(EsquemaPedidoEmNome.parse(sem)).toMatchObject({ beneficiarioId: null, comentario: null });
  });

  test('motivo desconhecido tem texto genérico, também para nome de protótipo', () => {
    expect(textoDoMotivo('sem_permissao')).toBe('A pessoa não pode solicitar este item.');
    expect(textoDoMotivo('toString')).toBe('O item não está disponível.');
  });
});

describe('dados', () => {
  test('pessoas, portais, itens e formulário', async () => {
    const c = cliente({
      buscar_pessoas_para_pedido: { data: [{ id: PESSOA, nome: 'Carla', departamento: null }] },
      listar_portais_para_solicitante: { data: { solicitante: 'Carla', portais: [{ id: 3, nome: 'Geral' }] } },
      listar_itens_para_solicitante: { data: [{ id: 7, nome: 'Item', descricao_curta: null, motivo: null }] },
      formulario_do_item_para: { data: { id: 7, nome: 'Item', aceita_outra_pessoa: true, definicao: [], hoje: '2026-12-23', versao: 1 } },
    });
    expect(await dados.buscarPessoas(c, 'car')).toMatchObject({ ok: true, valor: [{ nome: 'Carla' }] });
    expect(await dados.listarPortais(c, PESSOA)).toMatchObject({ ok: true, valor: { solicitante: 'Carla' } });
    expect(await dados.listarItens(c, PESSOA, 3, null)).toMatchObject({ ok: true, valor: [{ descricaoCurta: null }] });
    expect(await dados.lerFormularioEmNome(c, 7, PESSOA, 3)).toMatchObject({ ok: true, valor: { aceitaOutraPessoa: true } });
  });

  test('formulário nulo e recusas', async () => {
    expect(await dados.lerFormularioEmNome(cliente({}), 7, PESSOA, 3)).toEqual({ ok: true, valor: null });
    const c = cliente({
      buscar_pessoas_para_pedido: { error: { code: '54000' } },
      listar_portais_para_solicitante: { error: { code: '42501' } },
      listar_itens_para_solicitante: { error: { code: 'P0002' } },
      formulario_do_item_para: { error: { code: '42501' } },
    });
    expect(await dados.buscarPessoas(c, 'car')).toMatchObject({ ok: false, erro: { message: M.muitasBuscas } });
    expect(await dados.listarPortais(c, PESSOA)).toMatchObject({ ok: false, erro: { message: M.semPermissao } });
    expect(await dados.listarItens(c, PESSOA, 3, 'x')).toMatchObject({ ok: false, erro: { message: M.naoEncontrado } });
    expect(await dados.lerFormularioEmNome(c, 7, PESSOA, 3)).toMatchObject({ ok: false });
  });

  const pedido = { solicitante: PESSOA, beneficiario: null, portalId: 3, itemId: 7, respostas: {}, chave: CHAVE, comentario: null };

  test.each([
    [{ code: '23514', details: '{"motivo":"sem_permissao"}' }, 'A pessoa não pode solicitar este item.'],
    [{ code: '23514', details: 'x' }, M.entradaInvalida],
    [{ code: '23514' }, M.entradaInvalida],
    [{ code: '54000' }, M.muitos],
    [{ code: '22023' }, M.formularioMudou],
  ])('submissão recusada %o', async (error, mensagem) => {
    const r = await dados.submeterEmNome(cliente({ submeter_pedido_em_nome: { error } }), pedido, CHAVE);
    expect(r).toMatchObject({ ok: false, erro: { message: mensagem } });
  });

  test('submissão aceita manda os parâmetros do banco', async () => {
    const c = cliente({ submeter_pedido_em_nome: { data: { requisicao: 'REQ1', itens: ['RITM1'], repetido: false } } });
    expect(await dados.submeterEmNome(c, pedido, CHAVE)).toMatchObject({ ok: true, valor: { itens: ['RITM1'] } });
    expect(c.chamadas[0]?.[1]).toMatchObject({ p_solicitante: PESSOA, p_portal_id: 3, p_item_id: 7, p_id_correlacao: CHAVE });
  });
});

describe('ligação ao cliente', () => {
  test('cada função do acesso a dados chama a sua RPC', async () => {
    const c = cliente({ submeter_pedido_em_nome: { data: { requisicao: 'REQ1', itens: [], repetido: false } }, buscar_pessoas_para_pedido: { data: [] },
      listar_portais_para_solicitante: { data: { solicitante: 'x', portais: [] } }, listar_itens_para_solicitante: { data: [] } });
    const d = criarAcessoDados(c as unknown as Parameters<typeof criarAcessoDados>[0]).pedidoEmNome;
    await d.buscarPessoas('abc');
    await d.listarPortais(PESSOA);
    await d.listarItens(PESSOA, 3, null);
    await d.lerFormulario(7, PESSOA, 3);
    await d.submeter({ solicitante: PESSOA, beneficiario: null, portalId: 3, itemId: 7, respostas: {}, chave: CHAVE, comentario: null }, CHAVE);
    expect(c.chamadas.map((x) => x[0])).toEqual([
      'buscar_pessoas_para_pedido', 'listar_portais_para_solicitante', 'listar_itens_para_solicitante', 'formulario_do_item_para', 'submeter_pedido_em_nome',
    ]);
  });
});

describe('Server Actions', () => {
  const dadosFalsos = {
    limite: { reservar: vi.fn() },
    pedidoEmNome: { buscarPessoas: vi.fn(), lerFormulario: vi.fn(), submeter: vi.fn() },
  };
  beforeEach(() => {
    vi.resetAllMocks();
    exigirPapel.mockResolvedValue({ dados: dadosFalsos, usuarioId: PESSOA, idCorrelacao: CHAVE });
    dadosFalsos.limite.reservar.mockResolvedValue({ cabe: true });
    dadosFalsos.pedidoEmNome.lerFormulario.mockResolvedValue({ ok: true, valor: null });
  });
  const formulario = (campos: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(campos)) fd.set(k, v);
    return fd;
  };

  test('a busca exige o papel, traz o departamento no rótulo e nunca o e-mail', async () => {
    dadosFalsos.pedidoEmNome.buscarPessoas.mockResolvedValue({ ok: true, valor: [
      { id: '1', nome: 'Carla', departamento: 'TI' }, { id: '2', nome: 'Caio', departamento: null },
    ] });
    expect(await buscarPessoasParaPedido('car')).toEqual([{ id: '1', nome: 'Carla (TI)', email: null }, { id: '2', nome: 'Caio', email: null }]);
    expect(exigirPapel).toHaveBeenCalledWith(['agente', 'coordenador']);
  });

  test('a busca devolve null no limite, na recusa e na falha', async () => {
    dadosFalsos.limite.reservar.mockResolvedValueOnce({ cabe: false });
    expect(await buscarPessoasParaPedido('car')).toBeNull();
    dadosFalsos.pedidoEmNome.buscarPessoas.mockResolvedValueOnce({ ok: false, erro: {} });
    expect(await buscarPessoasParaPedido('car')).toBeNull();
    dadosFalsos.pedidoEmNome.buscarPessoas.mockRejectedValueOnce(new FalhaDeDependencia('banco', new Error('x')));
    expect(await buscarPessoasParaPedido('car')).toBeNull();
    dadosFalsos.pedidoEmNome.buscarPessoas.mockRejectedValueOnce(new Error('defeito'));
    await expect(buscarPessoasParaPedido('car')).rejects.toThrow('defeito');
  });

  test('o envio grava, recusa entrada ruim, limite, regra, campo e falha', async () => {
    const ok = { ok: true, valor: { requisicao: 'REQ1', itens: ['RITM1'], repetido: false } };
    dadosFalsos.pedidoEmNome.submeter.mockResolvedValueOnce(ok);
    expect(await enviarPedidoEmNome(null, formulario(entrada))).toEqual({ ok: true, pedido: ok.valor });
    expect(await enviarPedidoEmNome(null, formulario({}))).toEqual({ ok: false, mensagem: M.entradaInvalida });
    dadosFalsos.limite.reservar.mockResolvedValueOnce({ cabe: false });
    expect(await enviarPedidoEmNome(null, formulario(entrada))).toEqual({ ok: false, mensagem: M.muitos });
    dadosFalsos.pedidoEmNome.submeter.mockResolvedValueOnce({ ok: false, erro: new ErroDeDominio('regra_violada', 'regra') });
    expect(await enviarPedidoEmNome(null, formulario(entrada))).toEqual({ ok: false, mensagem: 'regra' });
    dadosFalsos.pedidoEmNome.lerFormulario.mockResolvedValueOnce({ ok: true, valor: { hoje: '2026-12-23', definicao: [{ nome_tecnico: 'motivo', rotulo: 'Motivo', tipo: 'texto', obrigatoria: true }] } });
    expect(await enviarPedidoEmNome(null, formulario({ ...entrada, respostas: '{}' }))).toMatchObject({ ok: false, campos: { motivo: expect.any(String) } });
    dadosFalsos.pedidoEmNome.submeter.mockRejectedValueOnce(new FalhaDeDependencia('banco', new Error('x')));
    expect(await enviarPedidoEmNome(null, formulario(entrada))).toEqual({ ok: false, mensagem: M.falhaDoBanco });
    dadosFalsos.pedidoEmNome.submeter.mockRejectedValueOnce(new Error('defeito'));
    await expect(enviarPedidoEmNome(null, formulario(entrada))).rejects.toThrow('defeito');
  });
});

describe('caso de uso', () => {
  const definicao = [{ nome_tecnico: 'motivo', rotulo: 'Motivo', tipo: 'texto', obrigatoria: true }];
  function contexto(formulario: unknown, resposta: unknown = { ok: true, valor: { requisicao: 'REQ1', itens: ['RITM1'], repetido: false } }) {
    const submeter = vi.fn().mockResolvedValue(resposta);
    const buscar = vi.fn().mockResolvedValue({ ok: true, valor: [] });
    return {
      submeter, buscar,
      c: {
        dados: { pedidoEmNome: { lerFormulario: vi.fn().mockResolvedValue(formulario), submeter, buscarPessoas: buscar } },
        idCorrelacao: CHAVE, agora: () => new Date(),
      } as unknown as Parameters<typeof abrirPedidoEmNome>[0],
    };
  }
  const formulario = { ok: true, valor: { definicao, hoje: '2026-12-23' } };

  test('termo curto não consulta', async () => {
    const { c, buscar } = contexto(formulario);
    expect(await buscarPessoasDoPedido(c, ' ca ')).toEqual({ ok: true, valor: [] });
    expect(buscar).not.toHaveBeenCalled();
    await buscarPessoasDoPedido(c, ' carla ');
    expect(buscar).toHaveBeenCalledWith('carla');
  });

  test('resposta que falta sai no campo, sem gravar', async () => {
    const { c, submeter } = contexto(formulario);
    const r = await abrirPedidoEmNome(c, EsquemaPedidoEmNome.parse({ ...entrada, respostas: '{}' }));
    expect(r).toMatchObject({ ok: false, erro: { campos: { motivo: expect.any(String) } } });
    expect(submeter).not.toHaveBeenCalled();
  });

  test('grava com as respostas saneadas', async () => {
    const { c, submeter } = contexto(formulario);
    expect(await abrirPedidoEmNome(c, EsquemaPedidoEmNome.parse(entrada))).toMatchObject({ ok: true });
    expect(submeter).toHaveBeenCalledWith(expect.objectContaining({ solicitante: PESSOA, respostas: { motivo: 'x' } }), CHAVE);
  });

  test('falha ao ler o formulário volta; formulário nulo deixa o banco decidir', async () => {
    const falhou = { ok: false, erro: { codigo: 'nao_encontrado' } };
    const e = EsquemaPedidoEmNome.parse(entrada);
    expect(await abrirPedidoEmNome(contexto(falhou).c, e)).toBe(falhou);
    expect(await abrirPedidoEmNome(contexto({ ok: true, valor: null }).c, e)).toMatchObject({ ok: true });
    const recusado = contexto({ ok: true, valor: null }, { ok: false, erro: { codigo: 'entrada_invalida' } });
    expect(await abrirPedidoEmNome(recusado.c, e)).toMatchObject({ ok: false, erro: { message: M.entradaInvalida } });
    const limite = contexto({ ok: true, valor: null }, { ok: false, erro: { codigo: 'limite_de_taxa' } });
    expect(await abrirPedidoEmNome(limite.c, e)).toMatchObject({ erro: { codigo: 'limite_de_taxa' } });
  });
});
