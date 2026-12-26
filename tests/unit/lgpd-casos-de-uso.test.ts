// Casos de uso, acesso a dados e Server Actions da LGPD com o cliente do
// Supabase simulado (spec 0008: RF-L09, RF-L12 a RF-L16; CT-L12 a CT-L15;
// ADR 0025, CTRL-045).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, LINHA_PADRAO } from './apoio/supabase-falso';
import type { ContextoLgpd } from '@/lib/casos-de-uso/lgpd/titular';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DE_RETENCAO } from '@/lib/dominio/lgpd/retencao';
import { ErroDeBloqueio, MENSAGENS_DO_TITULAR as M } from '@/lib/dominio/lgpd/titular';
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
  titular: typeof import('@/lib/casos-de-uso/lgpd/titular');
  adm: typeof import('@/lib/casos-de-uso/lgpd/administracao');
  meus: typeof import('@/app/_acoes/meus-dados');
  priv: typeof import('@/app/_acoes/privacidade');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    titular: await import('@/lib/casos-de-uso/lgpd/titular'),
    adm: await import('@/lib/casos-de-uso/lgpd/administracao'),
    meus: await import('@/app/_acoes/meus-dados'),
    priv: await import('@/app/_acoes/privacidade'),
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
type Rpcs = Record<string, { data: unknown; error: unknown }>;

function contexto(rpcs: Rpcs = {}, papeis: string[] = ['solicitante']): ContextoLgpd {
  cliente = criarClienteFalso({
    linha: { ...LINHA_PADRAO, papeis },
    rpcPor: (nome) => (nome === 'minha_autorizacao' ? undefined : (rpcs[nome]
      ?? (nome === 'minhas_preferencias_de_notificacao' ? { data: { email_desligado: ['criado'] }, error: null }
        : { data: nome === 'exportar_meus_acessos' ? [] : null, error: null }))),
  });
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => AGORA, usuarioId: EU };
}
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);

function exportacaoJson(extra: Record<string, unknown> = {}) {
  return {
    formato: 'feedsm.meus-dados.v1', gerado_em: '2026-12-07T12:00:00+00:00',
    perfil: { id: EU, nome: 'Ana', email: 'ana@exemplo.test', telefone: null, cargo: null, departamento: null, localidade: null, // scan-secrets:allow (fictício)
      nome_exibicao: null, tem_gestor: false, vip: false, criado_em: '2026-01-01T00:00:00+00:00' },
    preferencias: { pagina_inicial: null, painel_inicial: null, tema: null, densidade: null, fuso: 'UTC' },
    papeis: ['solicitante'], grupos: [], registros: [], pedidos: [], acessos_de_terceiros: [], ...extra,
  };
}
const formulario = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};

describe('CT-L12 exportação (RF-L12, RF-L13)', () => {
  test('arquivo com o nome do dia no fuso da pessoa e o JSON conferido', async () => {
    const c = contexto({ exportar_meus_dados: { data: exportacaoJson(), error: null } });
    const r = await m.titular.exportarMeusDados(c);
    expect(r.ok && r.valor.nome).toBe('meus-dados-2026-12-07.json');
    expect(r.ok && JSON.parse(r.valor.conteudo).perfil.id).toBe(EU);
    expect(chamadasDe(cliente, 'rpc:exportar_meus_dados')[0]).toEqual([{ p_id_correlacao: CORRELACAO }]);
    // Spec 0030 (RF-CP18): as preferências de aviso entram no arquivo.
    expect(r.ok && JSON.parse(r.valor.conteudo).preferencias_de_notificacao).toEqual({ email_desligado: ['criado'] });
  });
  test('falha ao ler as preferências não gasta a exportação', async () => {
    const c = contexto({ minhas_preferencias_de_notificacao: erroDb('XX000') });
    await expect(m.titular.exportarMeusDados(c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(chamadasDe(cliente, 'rpc:exportar_meus_dados')).toHaveLength(0);
  });
  test('acima do limite: limite_de_taxa com a mensagem do domínio', async () => {
    expect(recusa(await m.titular.exportarMeusDados(contexto({ exportar_meus_dados: erroDb('54000') })))).toEqual(['limite_de_taxa', M.limiteDeExportacoes]);
  });
  test('JSON com chave fora do esquema não sai: falha de dependência', async () => {
    const c = contexto({ exportar_meus_dados: { data: exportacaoJson({ notas_privadas: [] }), error: null } });
    await expect(m.titular.exportarMeusDados(c)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('erro desconhecido e exceção do cliente viram falha de dependência', async () => {
    await expect(m.titular.exportarMeusDados(contexto({ exportar_meus_dados: erroDb('XX000') }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(m.titular.exportarMeusDados(contexto({ exportar_meus_dados: { data: null, error: {} } }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    const c = contexto();
    cliente = { ...cliente, rpc: () => Promise.reject(new Error('rede')) } as unknown as typeof cliente;
    await expect(m.dados.criarAcessoDados(cliente).lgpd.exportarMeusDados('x')).rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(c.usuarioId).toBe(EU);
  });
});

describe('CT-L13 pedidos do titular (RF-L14)', () => {
  const gravado = { data: { id: 4, prazo_em: '2026-12-22T12:00:00+00:00', ja_existia: false }, error: null };
  test('correção valida, manda só campos e justificativa, e lê o prazo do banco', async () => {
    const r = await m.titular.pedirCorrecao(contexto({ pedir_direito_titular: gravado }), { nome: ' Ana S. ', justificativa: 'Errado' });
    expect(r).toEqual({ ok: true, valor: { id: 4, prazoEm: new Date('2026-12-22T12:00:00Z'), jaExistia: false } });
    expect(chamadasDe(cliente, 'rpc:pedir_direito_titular')[0]).toEqual([{
      p_tipo: 'correcao', p_campos: { nome: 'Ana S.' }, p_justificativa: 'Errado', p_id_correlacao: CORRELACAO,
    }]);
  });
  test('correção sem campo não chega ao banco', async () => {
    expect(recusa(await m.titular.pedirCorrecao(contexto(), {}))).toEqual(['entrada_invalida', M.correcaoSemCampos]);
    expect(chamadasDe(cliente, 'rpc:pedir_direito_titular')).toHaveLength(0);
  });
  test('eliminação sem campos; justificativa longa recusada antes', async () => {
    await m.titular.pedirEliminacao(contexto({ pedir_direito_titular: gravado }), {});
    expect(chamadasDe(cliente, 'rpc:pedir_direito_titular')[0]![0]).toMatchObject({ p_tipo: 'eliminacao', p_campos: null, p_justificativa: null });
    expect(recusa(await m.titular.pedirEliminacao(contexto(), { justificativa: 'x'.repeat(2001) }))).toEqual(['entrada_invalida', M.justificativaLonga]);
  });
  test('sem sessão no banco: sem permissão; formato inesperado: falha de dependência', async () => {
    expect(recusa(await m.titular.pedirEliminacao(contexto({ pedir_direito_titular: erroDb('42501') }), {}))).toEqual(['sem_permissao', M.semPermissao]);
    await expect(m.titular.pedirEliminacao(contexto({ pedir_direito_titular: { data: { id: 'x' }, error: null } }), {})).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('CT-L14 administração (RF-L02, RF-L03, RF-L09, RF-L15)', () => {
  test('fila convertida', async () => {
    const linha = { id: 1, titular_id: OUTRA, titular: 'Bia', tipo: 'correcao', estado: 'recebida', campos: { nome: 'B' },
      justificativa: null, prazo_em: '2026-12-20T00:00:00+00:00', criado_em: '2026-12-05T00:00:00+00:00', atrasado: false };
    const r = await m.adm.filaDePedidos(contexto({ fila_pedidos_titular: { data: [linha], error: null } }));
    expect(r).toEqual({ ok: true, valor: [{ id: 1, titularId: OUTRA, titular: 'Bia', tipo: 'correcao', estado: 'recebida', campos: { nome: 'B' },
      justificativa: null, prazoEm: new Date('2026-12-20T00:00:00Z'), criadoEm: new Date('2026-12-05T00:00:00Z'), atrasado: false }] });
    expect(recusa(await m.adm.filaDePedidos(contexto({ fila_pedidos_titular: erroDb('42501') })))).toEqual(['sem_permissao', M.semPermissao]);
  });
  test('atender: validação local, pedido fechado e resposta curta pelo banco', async () => {
    expect(await m.adm.atenderPedido(contexto(), { id: 1, estado: 'atendida', resposta: 'Nome corrigido.' })).toEqual({ ok: true, valor: { id: 1, estado: 'atendida' } });
    expect(chamadasDe(cliente, 'rpc:atender_pedido_titular')[0]).toEqual([{ p_id: 1, p_estado: 'atendida', p_resposta: 'Nome corrigido.', p_id_correlacao: CORRELACAO }]);
    expect(recusa(await m.adm.atenderPedido(contexto(), { id: 1, estado: 'negada' }))).toEqual(['entrada_invalida', M.respostaObrigatoria]);
    expect(recusa(await m.adm.atenderPedido(contexto({ atender_pedido_titular: erroDb('23514') }), { id: 1, estado: 'em_analise' }))).toEqual(['regra_violada', M.pedidoFechado]);
    expect(recusa(await m.adm.atenderPedido(contexto({ atender_pedido_titular: erroDb('22023') }), { id: 1, estado: 'em_analise' }))).toEqual(['entrada_invalida', M.respostaObrigatoria]);
    expect(recusa(await m.adm.atenderPedido(contexto({ atender_pedido_titular: erroDb('P0002') }), { id: 1, estado: 'em_analise' }))).toEqual(['nao_encontrado', M.naoEncontrado]);
  });
  test('anonimizar: pseudônimo, bloqueio com números, já anonimizado, confirmação errada', async () => {
    const ok = await m.adm.anonimizarTitular(contexto({ anonimizar_titular: { data: { estado: 'anonimizado', pseudonimo: 'Pessoa anonimizada 4F2A' }, error: null } }),
      { titularId: OUTRA, confirmacao: ' bia@exemplo.test ', motivo: ' Desligamento confirmado ', pedidoId: 3 }); // scan-secrets:allow (fictício)
    expect(ok).toEqual({ ok: true, valor: { pseudonimo: 'Pessoa anonimizada 4F2A' } });
    expect(chamadasDe(cliente, 'rpc:anonimizar_titular')[0]).toEqual([{
      p_titular: OUTRA, p_confirmacao: 'bia@exemplo.test', p_pedido_id: 3, p_motivo: 'Desligamento confirmado', p_id_correlacao: CORRELACAO, // scan-secrets:allow (fictício)
    }]);
    const bloqueio = await m.adm.anonimizarTitular(contexto({ anonimizar_titular: erroDb('23514', '["INC0000003"]') }),
      { titularId: OUTRA, confirmacao: 'b', motivo: 'Desligamento confirmado' });
    expect(!bloqueio.ok && bloqueio.erro instanceof ErroDeBloqueio && bloqueio.erro.registros).toEqual(['INC0000003']);
    expect(chamadasDe(cliente, 'rpc:anonimizar_titular')[0]![0]).toMatchObject({ p_pedido_id: null });
    expect(recusa(await m.adm.anonimizarTitular(contexto({ anonimizar_titular: erroDb('23514') }), { titularId: OUTRA, confirmacao: 'b', motivo: 'Desligamento confirmado' })))
      .toEqual(['regra_violada', M.jaAnonimizado]);
    expect(recusa(await m.adm.anonimizarTitular(contexto({ anonimizar_titular: erroDb('22023') }), { titularId: OUTRA, confirmacao: 'b', motivo: 'Desligamento confirmado' })))
      .toEqual(['entrada_invalida', M.confirmacaoNaoConfere]);
  });
  test('anonimizar a si mesmo ou sem motivo não chega ao banco', async () => {
    expect(recusa(await m.adm.anonimizarTitular(contexto(), { titularId: EU, confirmacao: 'a', motivo: 'Desligamento confirmado' }))).toEqual(['regra_violada', M.semPermissao]);
    expect(recusa(await m.adm.anonimizarTitular(contexto(), { titularId: OUTRA, confirmacao: 'a', motivo: 'curto' }))).toEqual(['entrada_invalida', M.motivoObrigatorio]);
    expect(chamadasDe(cliente, 'rpc:anonimizar_titular')).toHaveLength(0);
  });
  test('prazo e base legal: motivo local, limites pelo banco', async () => {
    expect(await m.adm.alterarPrazo(contexto(), { categoria: 'notificacoes', prazo: 90, motivo: ' Reduzir avisos ' })).toEqual({ ok: true, valor: { categoria: 'notificacoes', prazo: 90 } });
    expect(chamadasDe(cliente, 'rpc:alterar_politica_retencao')[0]).toEqual([{ p_categoria: 'notificacoes', p_prazo: 90, p_motivo: 'Reduzir avisos', p_id_correlacao: CORRELACAO }]);
    expect(recusa(await m.adm.alterarPrazo(contexto({ alterar_politica_retencao: erroDb('22023') }), { categoria: 'eventos_limite', prazo: 2, motivo: 'Motivo valido' })))
      .toEqual(['entrada_invalida', MENSAGENS_DE_RETENCAO.prazoForaDosLimites]);
    expect(recusa(await m.adm.alterarPrazo(contexto(), { categoria: 'x', prazo: 2, motivo: 'curto' }))).toEqual(['entrada_invalida', MENSAGENS_DE_RETENCAO.motivoObrigatorio]);
    expect(await m.adm.registrarBaseLegal(contexto(), { codigo: 'prestar_servico', baseLegal: ' Contrato ', motivo: 'Decisão do comitê' })).toEqual({ ok: true, valor: { codigo: 'prestar_servico' } });
    expect(chamadasDe(cliente, 'rpc:registrar_base_legal')[0]![0]).toMatchObject({ p_base_legal: 'Contrato' });
    for (const e of [{ baseLegal: ' ', motivo: 'Decisão do comitê' }, { baseLegal: 'x'.repeat(301), motivo: 'Decisão do comitê' }, { baseLegal: 'Contrato', motivo: 'curto' }]) {
      expect(recusa(await m.adm.registrarBaseLegal(contexto(), { codigo: 'prestar_servico', ...e }))).toEqual(['entrada_invalida', M.entradaInvalida]);
    }
    expect(recusa(await m.adm.registrarBaseLegal(contexto({ registrar_base_legal: erroDb('P0002') }), { codigo: 'x', baseLegal: 'Contrato', motivo: 'Decisão do comitê' })))
      .toEqual(['nao_encontrado', M.naoEncontrado]);
  });
});

describe('CT-L15 Server Actions (RF-L16)', () => {
  test('sem sessão: redireciona antes de qualquer RPC', async () => {
    cliente = criarClienteFalso({ claims: null });
    await expect(m.meus.exportar(null, formulario({}))).rejects.toMatchObject({ tipo: 'redirect' });
    expect(chamadasDe(cliente, 'rpc:exportar_meus_dados')).toHaveLength(0);
  });
  test('exportar devolve nome e conteúdo; pedidos chamam a RPC', async () => {
    contexto({ exportar_meus_dados: { data: exportacaoJson(), error: null } });
    const r = await m.meus.exportar(null, formulario({}));
    expect(r.ok && r.valor.nome).toMatch(/^meus-dados-\d{4}-\d{2}-\d{2}\.json$/);
    expect(r.ok && Object.keys(r.valor)).toEqual(['nome', 'conteudo']);
    contexto({ exportar_meus_dados: erroDb('54000') });
    expect(await m.meus.exportar(null, formulario({}))).toEqual({ ok: false, codigo: 'limite_de_taxa', mensagem: M.limiteDeExportacoes });
    contexto({ pedir_direito_titular: { data: { id: 1, prazo_em: '2026-12-22T00:00:00Z', ja_existia: true }, error: null } });
    expect(await m.meus.pedirCorrecao(null, formulario({ nome: 'Ana', cargo: '' }))).toMatchObject({ ok: true, valor: { id: 1, jaExistia: true } });
    expect(await m.meus.pedirEliminacao(null, formulario({}))).toMatchObject({ ok: true });
    expect(chamadasDe(cliente, 'rpc:pedir_direito_titular')).toHaveLength(2);
  });
  test('entrada inválida volta com os campos; arquivo vira ausente', async () => {
    contexto();
    const f = formulario({});
    f.set('nome', new Blob(['x']));
    expect(await m.meus.pedirCorrecao(null, f)).toEqual({ ok: false, codigo: 'entrada_invalida', mensagem: M.correcaoSemCampos });
    contexto({}, ['administrador']);
    expect(await m.priv.atenderPedido(null, formulario({ id: 'x', estado: 'atendida' }))).toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { id: expect.any(String) } });
    expect(await m.meus.pedirCorrecao(null, formulario({ nome: 'x'.repeat(5001) }))).toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { nome: expect.any(String) } });
  });
  test('privacidade: quem não é administrador recebe 404', async () => {
    contexto();
    await expect(m.priv.atenderPedido(null, formulario({ id: '1', estado: 'em_analise' }))).rejects.toMatchObject({ tipo: 'notFound' });
    expect(chamadasDe(cliente, 'rpc:atender_pedido_titular')).toHaveLength(0);
  });
  test('auditor lê a fila mas não atende', async () => {
    contexto({ fila_pedidos_titular: { data: [], error: null } }, ['auditor']);
    expect(await m.priv.lerFilaDePedidos(null, formulario({}))).toEqual({ ok: true, valor: [] });
    await expect(m.priv.anonimizarTitular(null, formulario({ titularId: OUTRA, confirmacao: 'a', motivo: 'Desligamento confirmado' }))).rejects.toMatchObject({ tipo: 'notFound' });
  });
  test('cada ação do administrador chama a sua RPC; bloqueio volta com os números', async () => {
    const casos: [keyof Modulos['priv'], Record<string, string>, string][] = [
      ['atenderPedido', { id: '1', estado: 'em_analise' }, 'rpc:atender_pedido_titular'],
      ['alterarPrazoDeRetencao', { categoria: 'notificacoes', prazo: '90', motivo: 'Reduzir avisos' }, 'rpc:alterar_politica_retencao'],
      ['registrarBaseLegal', { codigo: 'prestar_servico', baseLegal: 'Contrato', motivo: 'Decisão do comitê' }, 'rpc:registrar_base_legal'],
      ['lerFilaDePedidos', {}, 'rpc:fila_pedidos_titular'],
    ];
    for (const [acao, campos, chamada] of casos) {
      contexto({ fila_pedidos_titular: { data: [], error: null } }, ['administrador']);
      await m.priv[acao](null, formulario(campos));
      expect(cliente.chamadas.some((c) => c.metodo === chamada), acao).toBe(true);
    }
    contexto({ anonimizar_titular: erroDb('23514', '["INC0000003","APR0000002"]') }, ['administrador']);
    expect(await m.priv.anonimizarTitular(null, formulario({ titularId: OUTRA, confirmacao: 'a', motivo: 'Desligamento confirmado', pedidoId: '' }))).toEqual({
      ok: false, codigo: 'regra_violada', mensagem: M.bloqueado, campos: { registros: 'INC0000003, APR0000002' },
    });
  });
  test('banco fora do ar: mensagem genérica, evento no log sem a mensagem do banco', async () => {
    contexto({ pedir_direito_titular: erroDb('XX000') });
    expect(await m.meus.pedirEliminacao(null, formulario({}))).toEqual({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    contexto({ atender_pedido_titular: erroDb('XX000') }, ['administrador']);
    expect(await m.priv.atenderPedido(null, formulario({ id: '1', estado: 'em_analise' }))).toEqual({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    const log = saidaDeLog.join('\n');
    expect(log).toContain('lgpd.pedido_falhou');
    expect(log).toContain('lgpd.administracao_falhou');
    expect(log).not.toContain('mensagem interna do banco');
  });
  test('defeito de código segue para o erro genérico do Next', async () => {
    for (const [acao, nome] of [['meus', 'exportar_meus_dados'], ['priv', 'atender_pedido_titular']] as const) {
      contexto({}, ['administrador']);
      const base = cliente;
      const defeituosa = { get error(): unknown { throw new TypeError('defeito'); }, data: null };
      cliente = { ...base, rpc: (n: string, args?: Record<string, unknown>) => (n === nome ? Promise.resolve(defeituosa) : base.rpc(n, args)) } as typeof cliente;
      const chamada = acao === 'meus' ? m.meus.exportar(null, formulario({})) : m.priv.atenderPedido(null, formulario({ id: '1', estado: 'em_analise' }));
      await expect(chamada).rejects.toBeInstanceOf(TypeError);
    }
  });
});
