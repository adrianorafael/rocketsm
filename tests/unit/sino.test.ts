/** Spec 0030, fase C: CT-CP07 (destino por nome de rota), o contador, o ritmo, os esquemas estritos e as portas do sino. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { abrirAviso, marcarTodosOsAvisos } from '@/app/_acoes/avisos-do-app';
import { GET as contagem } from '@/app/api/conta/notificacoes/contagem/route';
import { GET as lista } from '@/app/api/conta/notificacoes/route';
import {
  abrirNotificacao, AVISO_INEXISTENTE, AVISO_LIMITADO, marcarNotificacoesLidas,
} from '@/lib/casos-de-uso/conta/notificacoes';
import * as dados from '@/lib/dados/notificacoes-do-app';
import {
  enderecoDoDestino, nomeDoSino, perguntarNaNavegacao, perguntarNoRitmo, quandoFoi, rotuloDoContador, TEXTO_SEM_LINK, tituloDoPainel,
} from '@/lib/dominio/conta/notificacoes';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/dados/limite', () => ({ limitador: () => ({}) }));
// Os módulos da fase B leem o ambiente ao carregar; o sino não os usa.
vi.mock('@/lib/supabase/descartavel', () => ({ criarClienteDescartavel: () => ({}) }));
vi.mock('@/lib/dados/acessos', () => ({ repositorioAcessos: () => ({}) }));
const registrado = vi.hoisted(() => vi.fn());
vi.mock('@/lib/observabilidade', () => ({
  CABECALHO_CORRELACAO: 'x-id-correlacao',
  idCorrelacaoDe: () => 'c',
  pilhaSemMensagem: () => '',
  log: { erro: registrado, aviso: registrado, info: registrado, debug: registrado },
}));

const rpc = vi.hoisted(() => vi.fn<(nome: string, argumentos?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>>());
const getClaims = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => ({ rpc, auth: { getClaims } }) }));
const exigirSessao = vi.hoisted(() => vi.fn());
vi.mock('@/lib/sessao', () => ({ exigirSessao: () => exigirSessao() }));

const cliente = { rpc };
const ok = (data: unknown) => rpc.mockResolvedValue({ data, error: null });
const erro = (code: string) => rpc.mockResolvedValue({ data: null, error: { code } });
const item = { id: 3, titulo: 'INC0000001', texto: 'Respondeu', criado_em: '2026-12-01T10:00:00Z', lida: false };
const destino = (tela: string, numero: string | null, portal: string | null) => ({ destino: { tela, numero, portal }, motivo: null });

beforeEach(async () => {
  rpc.mockReset();
  getClaims.mockReset().mockResolvedValue({ data: { claims: { sub: 'u1' } }, error: null });
  const { criarAcessoDados } = await import('@/lib/dados');
  const { criarClienteServidor } = await import('@/lib/supabase/servidor');
  exigirSessao.mockReset().mockResolvedValue({ dados: criarAcessoDados((await criarClienteServidor()) as never), idCorrelacao: 'c' });
});

describe('CT-CP07: o destino sai pelo nome da rota', () => {
  it('cada tela', () => {
    expect(enderecoDoDestino({ tela: 'registro', numero: 'INC0000001' })).toBe('/registros/INC0000001');
    expect(enderecoDoDestino({ tela: 'aprovacoes' })).toBe('/aprovacoes');
    expect(enderecoDoDestino({ tela: 'solicitacao', numero: 'REQ0000002', portal: 'ti' })).toBe('/portais/ti/minhas-solicitacoes/REQ0000002');
  });
  it('a resposta do banco vira endereço, motivo ou aviso', async () => {
    const abrir = async () => abrirNotificacao({ dados: { notificacoesDoApp: { abrir: (id: number) => dados.abrirNotificacao(cliente, id) } } as never }, 3);
    ok(destino('registro', 'INC0000001', null));
    expect(await abrir()).toEqual({ tipo: 'ir', endereco: '/registros/INC0000001' });
    ok(destino('aprovacoes', null, null));
    expect(await abrir()).toEqual({ tipo: 'ir', endereco: '/aprovacoes' });
    ok(destino('solicitacao', 'REQ0000002', 'ti'));
    expect(await abrir()).toEqual({ tipo: 'ir', endereco: '/portais/ti/minhas-solicitacoes/REQ0000002' });
    ok({ destino: null, motivo: 'portal_inalcancavel' });
    expect(await abrir()).toEqual({ tipo: 'sem_link', mensagem: TEXTO_SEM_LINK.portal_inalcancavel });
    ok({ destino: null, motivo: null });
    expect(await abrir()).toEqual({ tipo: 'sem_link', mensagem: TEXTO_SEM_LINK.sem_tela });
    erro('P0002');
    expect(await abrir()).toEqual({ tipo: 'erro', mensagem: AVISO_INEXISTENTE });
    erro('54000');
    expect(await abrir()).toEqual({ tipo: 'erro', mensagem: AVISO_LIMITADO });
    for (const incompleto of [destino('registro', null, null), destino('solicitacao', 'REQ0000002', null), destino('solicitacao', null, 'ti')]) {
      ok(incompleto);
      await expect(abrir()).rejects.toBeInstanceOf(FalhaDeDependencia);
    }
    erro('XX000');
    await expect(abrir()).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('contador, título, tempo e ritmo (RF-CP27, CP28 e CP32)', () => {
  it('rótulo, nome acessível e título', () => {
    expect([rotuloDoContador(3), rotuloDoContador(99), rotuloDoContador(100)]).toEqual(['3', '99', '99+']);
    expect(nomeDoSino(null)).toBe('Notificações');
    expect(nomeDoSino(0)).toBe('Notificações');
    expect(nomeDoSino(1)).toBe('Notificações, 1 não lida');
    expect(nomeDoSino(3)).toBe('Notificações, 3 não lidas');
    expect(tituloDoPainel(null)).toBe('Notificações');
    expect(tituloDoPainel(0)).toBe('Nenhuma não lida');
    expect(tituloDoPainel(1)).toBe('1 não lida');
    expect(tituloDoPainel(100)).toBe('99+ não lidas');
  });
  it('relativo até 7 dias, depois a data', () => {
    const agora = new Date('2026-12-20T12:00:00Z');
    const ha = (ms: number) => new Date(agora.getTime() - ms).toISOString();
    const min = 60_000;
    expect(quandoFoi(ha(10_000), agora)).toBe('agora');
    expect(quandoFoi(ha(5 * min), agora)).toBe('há 5 min');
    expect(quandoFoi(ha(3 * 60 * min), agora)).toBe('há 3 h');
    expect(quandoFoi(ha(24 * 60 * min), agora)).toBe('há 1 dia');
    expect(quandoFoi(ha(7 * 24 * 60 * min), agora)).toBe('há 7 dias');
    expect(quandoFoi('2026-12-01T12:00:00Z', agora, 'America/Sao_Paulo')).toBe('01/12/2026');
    expect(quandoFoi('2026-12-01T12:00:00Z', agora)).toBe('01/12/2026');
    expect(quandoFoi('nada', agora)).toBe('');
  });
  it('o ritmo para com a aba escondida ou 15 minutos sem interação', () => {
    const agora = 1_000_000_000;
    expect(perguntarNoRitmo({ agora, visivel: true, ultimaInteracao: agora - 14 * 60_000 })).toBe(true);
    expect(perguntarNoRitmo({ agora, visivel: true, ultimaInteracao: agora - 15 * 60_000 })).toBe(false);
    expect(perguntarNoRitmo({ agora, visivel: false, ultimaInteracao: agora })).toBe(false);
    expect(perguntarNaNavegacao(agora, agora - 9_999)).toBe(false);
    expect(perguntarNaNavegacao(agora, agora - 10_000)).toBe(true);
  });
});

describe('camada de dados e portas', () => {
  it('lista e contagem com esquema estrito', async () => {
    ok({ nao_lidas: 1, ate: 3, itens: [item] });
    expect(await dados.listarNotificacoes(cliente)).toEqual({
      naoLidas: 1, ate: 3, itens: [{ id: 3, titulo: 'INC0000001', texto: 'Respondeu', criadoEm: item.criado_em, lida: false }],
    });
    ok({ nao_lidas: 1, extra: true });
    await expect(dados.contarNotificacoes(cliente)).rejects.toBeInstanceOf(FalhaDeDependencia);
    rpc.mockRejectedValue(new Error('rede'));
    await expect(dados.contarNotificacoes(cliente)).rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(dados.codigoDaFalha(new Error('x'))).toBeUndefined();
  });
  it('marcar: certo, limitado e falha', async () => {
    const marcar = () => marcarNotificacoesLidas({ dados: { notificacoesDoApp: { marcarLidas: (a: number) => dados.marcarNotificacoesLidas(cliente, a) } } as never }, 9);
    ok({});
    expect(await marcar()).toBeNull();
    expect(rpc).toHaveBeenLastCalledWith('marcar_notificacoes_lidas', { p_ate: 9 });
    erro('54000');
    expect(await marcar()).toBe(AVISO_LIMITADO);
    erro('42501');
    await expect(marcar()).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  it('as rotas: 200 sem cache, 401, 403 e 503 sem corpo', async () => {
    const pedido = () => new Request('http://feedsm.invalid/api/conta/notificacoes');
    ok({ nao_lidas: 2 });
    let r = await contagem(pedido());
    expect([r.status, r.headers.get('cache-control'), await r.json()]).toEqual([200, 'private, no-store', { naoLidas: 2 }]);
    ok({ nao_lidas: 0, ate: null, itens: [] });
    r = await lista(pedido());
    expect([r.status, await r.json()]).toEqual([200, { naoLidas: 0, ate: null, itens: [] }]);
    for (const [codigo, status] of [['42501', 403], ['XX000', 503]] as const) {
      erro(codigo);
      r = await contagem(pedido());
      expect([r.status, r.headers.get('cache-control'), await r.text()]).toEqual([status, 'private, no-store', '']);
    }
    getClaims.mockResolvedValue({ data: null, error: null });
    rpc.mockReset();
    r = await lista(pedido());
    expect([r.status, await r.text()]).toEqual([401, '']);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('as ações conferem o número e não vazam a falha', async () => {
    expect(await abrirAviso(-1)).toMatchObject({ tipo: 'erro' });
    expect(await marcarTodosOsAvisos(0)).not.toBeNull();
    expect(rpc).not.toHaveBeenCalled();
    ok(destino('aprovacoes', null, null));
    expect(await abrirAviso(3)).toEqual({ tipo: 'ir', endereco: '/aprovacoes' });
    ok({});
    expect(await marcarTodosOsAvisos(3)).toBeNull();
    erro('XX000');
    expect(await abrirAviso(3)).toMatchObject({ tipo: 'erro' });
    expect(await marcarTodosOsAvisos(3)).not.toBeNull();
  });
});
