// Casos de uso, acesso a dados e Server Actions de registros, com o cliente
// do Supabase simulado (spec 0004: RF-N07 a RF-N15, RF-N17; CT-N13, CT-N14,
// CT-N17 a CT-N21; ADR 0025, CTRL-045).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, type ConfiguracaoFalsa } from './apoio/supabase-falso';
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as MR, MENSAGENS_DE_TRANSICAO as MT, MENSAGENS_DE_VINCULO as MV } from '@/lib/dominio/registros/mensagens';

vi.mock('server-only', () => ({}));

// Spec 0005 RF-S12: o after() das ações vira uma fila que o teste roda.
const posCommit = vi.hoisted(() => ({ tarefas: [] as Array<() => Promise<void>>, despachados: [] as number[], falhar: false }));
vi.mock('next/server', () => ({ after: (fn: () => Promise<void>) => { posCommit.tarefas.push(fn); } }));
vi.mock('@/lib/casos-de-uso/jobs/dependencias', () => ({
  dependenciasDosJobs: () => {
    if (posCommit.falhar) throw new Error('sem banco');
    return {};
  },
}));
vi.mock('@/lib/casos-de-uso/jobs/tique', () => ({
  despacharAposCommit: async (_dep: unknown, id: number) => { posCommit.despachados.push(id); },
}));

class Interrupcao extends Error {
  constructor(readonly tipo: 'redirect' | 'forbidden' | 'notFound', readonly destino?: string) {
    super(`${tipo}${destino ? ` ${destino}` : ''}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (destino: string) => {
    throw new Interrupcao('redirect', destino);
  },
  forbidden: () => {
    throw new Interrupcao('forbidden');
  },
  notFound: () => {
    throw new Interrupcao('notFound');
  },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }),
}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));
vi.mock('@/lib/dados/limite', () => ({ limitador: () => ({ permitir: async () => true, zerar: async () => undefined }) }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  estado: typeof import('@/lib/casos-de-uso/registros/estado');
  incidente: typeof import('@/lib/casos-de-uso/registros/incidente');
  atribuicao: typeof import('@/lib/casos-de-uso/registros/atribuicao');
  tarefa: typeof import('@/lib/casos-de-uso/registros/tarefa-filha');
  notas: typeof import('@/lib/casos-de-uso/registros/notas');
  vinculos: typeof import('@/lib/casos-de-uso/registros/vinculos');
  acoes: typeof import('@/app/_acoes/registros');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    estado: await import('@/lib/casos-de-uso/registros/estado'),
    incidente: await import('@/lib/casos-de-uso/registros/incidente'),
    atribuicao: await import('@/lib/casos-de-uso/registros/atribuicao'),
    tarefa: await import('@/lib/casos-de-uso/registros/tarefa-filha'),
    notas: await import('@/lib/casos-de-uso/registros/notas'),
    vinculos: await import('@/lib/casos-de-uso/registros/vinculos'),
    acoes: await import('@/app/_acoes/registros'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const PESSOA = '00000000-0000-0000-0000-000000000010';
const AGORA = new Date('2026-12-07T12:00:00Z');

/** O jsonb de public.contexto_de_acao para um INC em atendimento que a pessoa atende. */
function ctxJson(extra: Record<string, unknown> = {}) {
  return {
    id: 7, numero: 'INC0000007', tipo: 'incidente', estado: 'em_atendimento', versao: 3, motivo_espera: null, variante: null,
    pai_id: null, pai_terminal: null, lote_demo_id: null, categoria_preenchida: true, termino_em: null,
    eh_solicitante: false, eh_beneficiario: false, pode_atender: true, coordena: false, gestor_de_mudancas: false,
    eh_responsavel: false, pode_ler_interno: true, pode_escrever_interno: true, grupo_atribuido_id: 1, responsavel_id: null,
    filhas_abertas: 0, incidente_grave: false, tem_problema_vinculado: false, vinculo_pai_id: null, tem_filhos_por_vinculo: false,
    duplicado_de_id: null, ...extra,
  };
}
const SOLICITANTE = { pode_atender: false, eh_solicitante: true, pode_ler_interno: false, pode_escrever_interno: false, grupo_atribuido_id: null, filhas_abertas: null };
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });

/** Contexto com o cliente falso: `contextos` por id de registro; `gravacao` responde às RPCs de escrita. */
function contexto(
  contextos: Record<number, Record<string, unknown> | null> = { 7: ctxJson() },
  gravacao: { data: unknown; error: unknown } = { data: { id: 7, estado: 'x', versao: 4 }, error: null },
  extra: ConfiguracaoFalsa = {},
): ContextoRegistros {
  cliente = criarClienteFalso({
    ...extra,
    rpcPor: (nome, args) => {
      if (nome === 'contexto_de_acao') return { data: contextos[Number(args?.p_tarefa_id)] ?? null, error: null };
      if (nome === 'minha_autorizacao') return undefined;
      return gravacao;
    },
  });
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => AGORA };
}
const escritas = () => cliente.chamadas.filter((c) => c.metodo.startsWith('rpc:') && c.metodo !== 'rpc:contexto_de_acao' && c.metodo !== 'rpc:minha_autorizacao');
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);

describe('acesso a dados: contexto e tradução do SQLSTATE (CT-N13)', () => {
  test('lerContexto converte o jsonb; nulo e P0002 viram null', async () => {
    const c = contexto({ 7: ctxJson({ termino_em: '2026-12-05T10:00:00Z', variante: null }) });
    const lido = await c.dados.registros.lerContexto(7);
    expect(lido).toMatchObject({ id: 7, tipo: 'incidente', podeAtender: true, grupoAtribuidoId: 1, terminoEm: new Date('2026-12-05T10:00:00Z') });
    expect(await c.dados.registros.lerContexto(99)).toBeNull();
    cliente = criarClienteFalso({ rpcs: { contexto_de_acao: erroDb('P0002') } });
    expect(await m.dados.criarAcessoDados(cliente).registros.lerContexto(7)).toBeNull();
  });

  test('formato inesperado, erro desconhecido ou exceção do cliente: FalhaDeDependencia', async () => {
    const formato = contexto({ 7: { id: 'sete' } });
    await expect(formato.dados.registros.lerContexto(7)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const desconhecido = contexto(undefined, erroDb('XX000'));
    await expect(desconhecido.dados.registros.adicionarNota(7, 'x', true, CORRELACAO)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const semCodigo = contexto(undefined, { data: null, error: { message: 'sem código' } });
    await expect(semCodigo.dados.registros.adicionarNota(7, 'x', true, CORRELACAO)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const gravacaoRuim = contexto(undefined, { data: { id: 'x' }, error: null });
    await expect(gravacaoRuim.dados.registros.adicionarNota(7, 'x', true, CORRELACAO)).rejects.toBeInstanceOf(FalhaDeDependencia);
    cliente = criarClienteFalso();
    const quebrado = { ...cliente, rpc: () => Promise.reject(new Error('rede')) };
    await expect(m.dados.criarAcessoDados(quebrado as never).registros.lerContexto(7)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('cada SQLSTATE vira um código de domínio, sem a mensagem do banco (CTRL-045)', async () => {
    const tabela: [string, string, string][] = [
      ['P0002', 'nao_encontrado', MR.naoEncontrado],
      ['42501', 'sem_permissao', MR.naoEncontrado],
      ['40001', 'conflito_de_versao', MR.conflitoDeVersao],
      ['23514', 'regra_violada', MR.recusadoPeloBanco],
      ['22023', 'entrada_invalida', MR.entradaInvalida],
      ['23503', 'entrada_invalida', MR.entradaInvalida],
    ];
    for (const [sqlstate, codigo, mensagem] of tabela) {
      const c = contexto(undefined, erroDb(sqlstate));
      const r = await c.dados.registros.mudarEstado({ tarefaId: 7, versao: 3, para: 'em_espera', motivoEspera: 'outro', nota: null, notaPublica: false }, CORRELACAO);
      expect(recusa(r), sqlstate).toEqual([codigo, mensagem]);
    }
  });

  test('gravação devolve só os campos conhecidos', async () => {
    const c = contexto(undefined, { data: { id: 9, numero: 'INC0000009', estado: 'novo', versao: 1, visivel: true, extra: 'x' }, error: null });
    expect(await c.dados.registros.registrarIncidente(
      { titulo: 'Impressora', descricao: 'x', solicitanteId: PESSOA, impacto: 'medio', urgencia: 'alta', grupoId: 1, categoriaId: null, servicoId: null, sistemasAfetados: null, responsavelId: null },
      CORRELACAO,
    )).toEqual({ ok: true, valor: { id: 9, numero: 'INC0000009', estado: 'novo', versao: 1, visivel: true } });
    expect(chamadasDe(cliente, 'rpc:registrar_incidente')[0]![0]).toMatchObject({ p_titulo: 'Impressora', p_grupo_id: 1, p_id_correlacao: CORRELACAO });
  });
});

describe('mudar estado (CT-N14; RF-081, RF-084, RN-018)', () => {
  const pedido = { tarefaId: 7, versao: 3, para: 'em_espera', motivoEspera: 'aguardando_usuario' as const, nota: null, notaPublica: false };

  test('registro invisível: 404 sem gravar; versão velha: 409 sem gravar', async () => {
    expect(recusa(await m.estado.mudarEstado(contexto({ 7: null }), pedido))).toEqual(['nao_encontrado', MR.naoEncontrado]);
    expect(escritas()).toHaveLength(0);
    expect(recusa(await m.estado.mudarEstado(contexto(), { ...pedido, versao: 2 }))).toEqual(['conflito_de_versao', MR.conflitoDeVersao]);
    expect(escritas()).toHaveLength(0);
  });

  test('domínio recusa antes do banco: sem motivo, sem aresta, sem papel', async () => {
    expect(recusa(await m.estado.mudarEstado(contexto(), { ...pedido, motivoEspera: null }))).toEqual(['regra_violada', MT.motivoDeEspera]);
    expect(recusa(await m.estado.mudarEstado(contexto(), { ...pedido, para: 'novo' }))[0]).toBe('transicao_invalida');
    const sol = contexto({ 7: ctxJson({ ...SOLICITANTE, estado: 'resolvido' }) });
    expect(recusa(await m.estado.mudarEstado(sol, { ...pedido, para: 'fechado', motivoEspera: null }))).toEqual(['sem_permissao', MT.semPermissao]);
    expect(escritas()).toHaveLength(0);
  });

  test('aceito: uma RPC com a versão lida, o motivo e a correlação', async () => {
    const r = await m.estado.mudarEstado(contexto(), pedido);
    expect(r).toEqual({ ok: true, valor: { id: 7, estado: 'x', versao: 4 } });
    expect(chamadasDe(cliente, 'rpc:mudar_estado_registro')).toEqual([[{
      p_tarefa_id: 7, p_versao: 3, p_estado: 'em_espera', p_motivo_espera: 'aguardando_usuario', p_nota: null, p_nota_publica: false, p_id_correlacao: CORRELACAO,
    }]]);
  });

  test('saindo de em_espera, o motivo enviado é descartado', async () => {
    await m.estado.mudarEstado(contexto({ 7: ctxJson({ estado: 'em_espera', motivo_espera: 'outro' }) }), { ...pedido, para: 'em_atendimento', motivoEspera: 'outro' });
    expect(chamadasDe(cliente, 'rpc:mudar_estado_registro')[0]![0]).toMatchObject({ p_motivo_espera: null });
  });

  test('o banco ainda pode recusar: corrida de versão e transição', async () => {
    expect(recusa(await m.estado.mudarEstado(contexto(undefined, erroDb('40001')), pedido))[0]).toBe('conflito_de_versao');
    expect(recusa(await m.estado.mudarEstado(contexto(undefined, erroDb('23514')), pedido))).toEqual(['regra_violada', MR.recusadoPeloBanco]);
  });

  test('cancelar pelo atendente: motivo e RPC própria; motivo recusado pelo banco', async () => {
    const entrada = { tarefaId: 7, versao: 3, motivoId: 4, observacao: null };
    expect((await m.estado.cancelar(contexto(), entrada)).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:cancelar_registro')[0]![0]).toMatchObject({ p_motivo_id: 4, p_versao: 3 });
    expect(recusa(await m.estado.cancelar(contexto(undefined, erroDb('22023')), entrada))).toEqual(['regra_violada', MT.motivoDeCancelamento]);
    expect(recusa(await m.estado.cancelar(contexto({ 7: null }), entrada))[0]).toBe('nao_encontrado');
    expect(recusa(await m.estado.cancelar(contexto(), { ...entrada, versao: 1 }))[0]).toBe('conflito_de_versao');
    expect(recusa(await m.estado.cancelar(contexto({ 7: ctxJson({ estado: 'fechado' }) }), entrada))[0]).toBe('transicao_invalida');
  });
});

describe('incidente: registrar, resolver, responder e cancelar o próprio (CT-N17, CT-N18)', () => {
  const novo = {
    titulo: 'Impressora parada', descricao: 'Sem toner', solicitanteId: PESSOA, impacto: 'medio' as const, urgencia: 'alta' as const,
    grupoId: 1, categoriaId: null, servicoId: null, sistemasAfetados: null, responsavelId: null,
  };

  test('registrar: a RLS decide; responsável fora do grupo tem mensagem própria', async () => {
    expect((await m.incidente.registrarIncidente(contexto(), novo)).ok).toBe(true);
    expect(recusa(await m.incidente.registrarIncidente(contexto(undefined, erroDb('42501')), novo))[0]).toBe('sem_permissao');
    expect(recusa(await m.incidente.registrarIncidente(contexto(undefined, erroDb('22023')), novo))).toEqual(['regra_violada', MR.responsavelForaDoGrupo]);
  });

  test('resolver: guardas de RN-155, RN-160 e RN-162 antes do banco', async () => {
    const entrada = { tarefaId: 7, versao: 3, codigo: 'resolvido_definitivo', solucao: 'Toner trocado e impressora testada' };
    expect(recusa(await m.incidente.resolverIncidente(contexto({ 7: ctxJson({ filhas_abertas: 1 }) }), entrada))).toEqual(['regra_violada', MT.filhasAbertasAoResolver]);
    expect(recusa(await m.incidente.resolverIncidente(contexto(), { ...entrada, codigo: 'solucao_contorno' }))).toEqual(['regra_violada', MT.contornoSemProblema]);
    expect(recusa(await m.incidente.resolverIncidente(contexto({ 7: ctxJson({ categoria_preenchida: false }) }), entrada))).toEqual(['regra_violada', MT.categoriaObrigatoria]);
    expect(recusa(await m.incidente.resolverIncidente(contexto({ 7: ctxJson({ tipo: 'problema' }) }), entrada))[0]).toBe('nao_encontrado');
    expect(recusa(await m.incidente.resolverIncidente(contexto(), { ...entrada, versao: 9 }))[0]).toBe('conflito_de_versao');
    expect(escritas()).toHaveLength(0);
    expect((await m.incidente.resolverIncidente(contexto(), entrada)).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:resolver_incidente')[0]![0]).toMatchObject({ p_codigo: 'resolvido_definitivo', p_versao: 3 });
  });

  test('responder à solução: só o solicitante, só em resolvido, recusa com motivo', async () => {
    const resolvido = { 7: ctxJson({ ...SOLICITANTE, estado: 'resolvido' }) };
    const entrada = { tarefaId: 7, versao: 3, resolvido: false, motivo: null };
    expect(recusa(await m.incidente.responderSolucao(contexto({ 7: ctxJson({ estado: 'resolvido' }) }), entrada))).toEqual(['sem_permissao', MR.soOSolicitante]);
    expect(recusa(await m.incidente.responderSolucao(contexto({ 7: ctxJson({ ...SOLICITANTE }) }), entrada))).toEqual(['regra_violada', MR.incidenteNaoResolvido]);
    expect(recusa(await m.incidente.responderSolucao(contexto(resolvido), entrada))).toEqual(['regra_violada', MT.notaObrigatoria]);
    expect(recusa(await m.incidente.responderSolucao(contexto(resolvido), { ...entrada, versao: 2 }))[0]).toBe('conflito_de_versao');
    expect(recusa(await m.incidente.responderSolucao(contexto({ 7: null }), entrada))[0]).toBe('nao_encontrado');
    expect((await m.incidente.responderSolucao(contexto(resolvido), { ...entrada, motivo: 'Voltou a falhar' })).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:responder_solucao_incidente')[0]![0]).toMatchObject({ p_resolvido: false, p_motivo: 'Voltou a falhar' });
    await m.incidente.responderSolucao(contexto(resolvido), { ...entrada, resolvido: true, motivo: 'ignorado' });
    expect(chamadasDe(cliente, 'rpc:responder_solucao_incidente')[0]![0]).toMatchObject({ p_resolvido: true, p_motivo: null });
  });

  test('cancelar o próprio: antes de resolvido, só o solicitante', async () => {
    const entrada = { tarefaId: 7, versao: 3, motivoId: 1, observacao: null };
    expect(recusa(await m.incidente.cancelarMeuIncidente(contexto({ 7: ctxJson({ ...SOLICITANTE, estado: 'resolvido' }) }), entrada))[0]).toBe('transicao_invalida');
    expect(recusa(await m.incidente.cancelarMeuIncidente(contexto(), entrada))).toEqual(['sem_permissao', MR.soOSolicitante]);
    expect(recusa(await m.incidente.cancelarMeuIncidente(contexto({ 7: ctxJson(SOLICITANTE) }), { ...entrada, versao: 1 }))[0]).toBe('conflito_de_versao');
    expect(recusa(await m.incidente.cancelarMeuIncidente(contexto({ 7: null }), entrada))[0]).toBe('nao_encontrado');
    expect((await m.incidente.cancelarMeuIncidente(contexto({ 7: ctxJson(SOLICITANTE) }), entrada)).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:cancelar_meu_incidente')).toHaveLength(1);
  });
});

describe('atribuição, tarefa filha, nota e vínculo (CT-N19 a CT-N21)', () => {
  test('atribuir: motivo só na troca de grupo; versão e visibilidade', async () => {
    const entrada = { tarefaId: 7, versao: 3, grupoId: 2, responsavelId: null, motivo: null };
    expect(recusa(await m.atribuicao.atribuir(contexto(), entrada))).toEqual(['regra_violada', MR.motivoDeReatribuicao]);
    expect(recusa(await m.atribuicao.atribuir(contexto({ 7: null }), entrada))[0]).toBe('nao_encontrado');
    expect(recusa(await m.atribuicao.atribuir(contexto(), { ...entrada, versao: 1 }))[0]).toBe('conflito_de_versao');
    await m.atribuicao.atribuir(contexto(), { ...entrada, motivo: 'Rede' });
    expect(chamadasDe(cliente, 'rpc:atribuir_registro')[0]![0]).toMatchObject({ p_grupo_id: 2, p_motivo: 'Rede' });
    await m.atribuicao.atribuir(contexto(), { ...entrada, grupoId: 1, responsavelId: PESSOA, motivo: 'não vai' });
    expect(chamadasDe(cliente, 'rpc:atribuir_registro')[0]![0]).toMatchObject({ p_grupo_id: 1, p_responsavel_id: PESSOA, p_motivo: null });
  });

  test('tarefa filha: fase só na CTASK; pai invisível é 404', async () => {
    const entrada = { paiId: 7, titulo: 'Trocar cabo', descricao: null, grupoId: 2, responsavelId: null, fase: 'teste' as const };
    expect(recusa(await m.tarefa.criarTarefaFilha(contexto({ 7: null }), entrada))[0]).toBe('nao_encontrado');
    expect(recusa(await m.tarefa.criarTarefaFilha(contexto({ 7: ctxJson({ tipo: 'mudanca', estado: 'rascunho', variante: 'normal' }) }), { ...entrada, fase: null }))).toEqual(['regra_violada', MR.faseObrigatoria]);
    await m.tarefa.criarTarefaFilha(contexto(), entrada);
    expect(chamadasDe(cliente, 'rpc:criar_tarefa_filha')[0]![0]).toMatchObject({ p_pai_id: 7, p_fase: null });
    await m.tarefa.criarTarefaFilha(contexto({ 7: ctxJson({ tipo: 'mudanca', estado: 'rascunho', variante: 'normal' }) }), entrada);
    expect(chamadasDe(cliente, 'rpc:criar_tarefa_filha')[0]![0]).toMatchObject({ p_fase: 'teste' });
  });

  test('nota: privada sem acesso é 403; encerrado recusado pelo banco tem mensagem própria', async () => {
    const entrada = { tarefaId: 7, corpo: 'Senha do switch', privada: true };
    expect(recusa(await m.notas.adicionarNota(contexto({ 7: ctxJson(SOLICITANTE) }), entrada))).toEqual(['sem_permissao', MR.notaPrivadaSemAcesso]);
    expect(recusa(await m.notas.adicionarNota(contexto({ 7: null }), entrada))[0]).toBe('nao_encontrado');
    expect((await m.notas.adicionarNota(contexto(), entrada)).ok).toBe(true);
    expect(recusa(await m.notas.adicionarNota(contexto(undefined, erroDb('23514')), { ...entrada, privada: false }))).toEqual(['regra_violada', MR.notaPublicaEmEncerrado]);
  });

  test('vínculo: as duas pontas lidas, regra do domínio, repetido pelo banco', async () => {
    const pontas = { 7: ctxJson(), 8: ctxJson({ id: 8, numero: 'PRB0000008', tipo: 'problema', estado: 'novo' }) };
    expect(recusa(await m.vinculos.vincular(contexto({ 7: ctxJson() }), { origemId: 7, destinoId: 8, tipo: 'causado_por' }))[0]).toBe('nao_encontrado');
    expect(recusa(await m.vinculos.vincular(contexto({ ...pontas, 7: ctxJson({ pode_atender: false }) }), { origemId: 7, destinoId: 8, tipo: 'causado_por' }))[0]).toBe('sem_permissao');
    expect(recusa(await m.vinculos.vincular(contexto(pontas), { origemId: 7, destinoId: 8, tipo: 'resolve' }))).toEqual(['regra_violada', MV.resolve]);
    expect(recusa(await m.vinculos.vincular(contexto({ ...pontas, 7: ctxJson({ tem_problema_vinculado: true }) }), { origemId: 7, destinoId: 8, tipo: 'causado_por' })))
      .toEqual(['regra_violada', MV.umProblemaPorIncidente]);
    expect(escritas()).toHaveLength(0);
    expect(recusa(await m.vinculos.vincular(contexto(pontas, erroDb('23505')), { origemId: 7, destinoId: 8, tipo: 'causado_por' }))).toEqual(['regra_violada', MV.repetido]);
    expect((await m.vinculos.vincular(contexto(pontas), { origemId: 7, destinoId: 8, tipo: 'causado_por' })).ok).toBe(true);
  });
});

describe('Server Actions (CT-N21; RF-N17)', () => {
  const comoAgente = (contextos: Record<number, Record<string, unknown> | null> = { 7: ctxJson() }, gravacao?: { data: unknown; error: unknown }) =>
    contexto(contextos, gravacao, { linha: { papeis: ['agente'] } });
  function formulario(campos: Record<string, string>): FormData {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  }

  test('ação do atendente exige o papel: solicitante recebe 403 antes de qualquer RPC de registro', async () => {
    contexto();
    await expect(m.acoes.mudarEstado(null, formulario({ tarefaId: '7', versao: '3', para: 'em_atendimento' }))).rejects.toMatchObject({ tipo: 'forbidden' });
    expect(chamadasDe(cliente, 'rpc:mudar_estado_registro')).toHaveLength(0);
  });

  test('entrada inválida: estado com os campos, sem chamar o caso de uso', async () => {
    comoAgente();
    const r = await m.acoes.atribuir(null, formulario({ tarefaId: 'x', versao: '3', grupoId: '' }));
    expect(r).toMatchObject({ ok: false, codigo: 'entrada_invalida', mensagem: MR.entradaInvalida });
    expect(r.ok ? {} : r.campos).toHaveProperty('tarefaId');
    expect(escritas()).toHaveLength(0);
  });

  test('caminho feliz e recusa do domínio chegam como estado, com a mensagem do domínio', async () => {
    comoAgente();
    expect(await m.acoes.mudarEstado(null, formulario({ tarefaId: '7', versao: '3', para: 'em_espera', motivoEspera: 'outro' }))).toEqual({
      ok: true, valor: { id: 7, estado: 'x', versao: 4 },
    });
    comoAgente();
    expect(await m.acoes.mudarEstado(null, formulario({ tarefaId: '7', versao: '3', para: 'em_espera' }))).toEqual({
      ok: false, codigo: 'regra_violada', mensagem: MT.motivoDeEspera,
    });
  });

  test('banco fora do ar: mensagem genérica, evento no log sem a mensagem do banco', async () => {
    comoAgente(undefined, erroDb('XX000'));
    const r = await m.acoes.adicionarNota(null, formulario({ tarefaId: '7', corpo: 'Oi', privada: 'on' }));
    expect(r).toEqual({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(saidaDeLog.join('\n')).toContain('registros.nota_falhou');
    expect(saidaDeLog.join('\n')).not.toContain('mensagem interna do banco');
  });

  test('exceção do cliente vira falha de dependência; defeito de código segue para o erro genérico do Next', async () => {
    const campos = { tarefaId: '7', versao: '3', motivoId: '1' };
    comoAgente();
    const original = cliente;
    const rejeita = (nome: string, args?: Record<string, unknown>) =>
      nome === 'contexto_de_acao' ? Promise.reject(new Error('rede')) : original.rpc(nome, args);
    cliente = { ...original, rpc: rejeita } as typeof cliente;
    expect(await m.acoes.cancelar(null, formulario(campos))).toEqual({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(saidaDeLog.join('\n')).toContain('registros.cancelamento_falhou');

    comoAgente();
    const base = cliente;
    // Resposta cujo `error` lança: defeito fora da chamada ao banco, não FalhaDeDependencia.
    const defeituosa = {
      get error(): unknown {
        throw new TypeError('defeito');
      },
      data: null,
    };
    const comDefeito = (nome: string, args?: Record<string, unknown>) =>
      nome === 'contexto_de_acao' ? Promise.resolve(defeituosa) : base.rpc(nome, args);
    cliente = { ...base, rpc: comDefeito } as typeof cliente;
    await expect(m.acoes.cancelar(null, formulario(campos))).rejects.toBeInstanceOf(TypeError);
    expect(chamadasDe(base, 'rpc:minha_autorizacao')).toHaveLength(1);
  });

  test('gravação aceita agenda o despacho pós-commit do registro; recusa não agenda (spec 0005 RF-S12)', async () => {
    posCommit.tarefas.length = 0;
    posCommit.despachados.length = 0;
    comoAgente();
    await m.acoes.mudarEstado(null, formulario({ tarefaId: '7', versao: '3', para: 'em_espera' }));
    expect(posCommit.tarefas).toHaveLength(0);
    comoAgente();
    await m.acoes.mudarEstado(null, formulario({ tarefaId: '7', versao: '3', para: 'em_espera', motivoEspera: 'outro' }));
    expect(posCommit.tarefas).toHaveLength(1);
    await posCommit.tarefas[0]!();
    expect(posCommit.despachados).toEqual([7]);
    posCommit.falhar = true;
    comoAgente();
    await m.acoes.mudarEstado(null, formulario({ tarefaId: '7', versao: '3', para: 'em_espera', motivoEspera: 'outro' }));
    await expect(posCommit.tarefas[1]!()).resolves.toBeUndefined();
    posCommit.falhar = false;
    expect(saidaDeLog.join('\n')).toContain('pos_commit_indisponivel');
  });

  test('todas as ações respondem com a sessão certa', async () => {
    const casos: [keyof Modulos['acoes'], Record<string, string>, Record<string, unknown>?][] = [
      ['registrarIncidente', { titulo: 'Impressora parada', descricao: 'x', solicitanteId: PESSOA, impacto: 'medio', urgencia: 'alta', grupoId: '1' }],
      ['criarTarefaFilha', { paiId: '7', titulo: 'Trocar cabo', grupoId: '2' }],
      ['vincular', { origemId: '7', destinoId: '7', tipo: 'relacionado' }],
      ['resolverIncidente', { tarefaId: '7', versao: '3', codigo: 'resolvido_definitivo', solucao: 'Toner trocado e impressora testada' }],
      ['cancelar', { tarefaId: '7', versao: '3', motivoId: '1' }],
      ['atribuir', { tarefaId: '7', versao: '3', grupoId: '1', responsavelId: PESSOA }],
    ];
    for (const [acao, campos] of casos) {
      comoAgente();
      const r = await m.acoes[acao](null, formulario(campos));
      expect(r.ok || r.codigo, acao).not.toBe('entrada_invalida');
    }
    contexto({ 7: ctxJson({ ...SOLICITANTE, estado: 'resolvido' }) });
    expect((await m.acoes.responderSolucao(null, formulario({ tarefaId: '7', versao: '3', resolvido: 'true' }))).ok).toBe(true);
    contexto({ 7: ctxJson(SOLICITANTE) });
    expect((await m.acoes.cancelarMeuIncidente(null, formulario({ tarefaId: '7', versao: '3', motivoId: '1' }))).ok).toBe(true);
  });
});
