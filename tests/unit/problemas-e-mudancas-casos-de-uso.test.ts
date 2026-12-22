// Casos de uso, acesso a dados e Server Actions de problemas e mudanças, com o
// cliente do Supabase simulado (spec 0009: RF-P01 a RF-P27; CT-P16 a CT-P18;
// ADR 0025, CTRL-045).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, type ConfiguracaoFalsa } from './apoio/supabase-falso';
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DE_MUDANCA as MM } from '@/lib/dominio/mudancas/mensagens';
import { MENSAGENS_DE_PROBLEMA as MP } from '@/lib/dominio/problemas/mensagens';
import { MENSAGENS_DE_REGISTRO as MR, MENSAGENS_DE_TRANSICAO as MT } from '@/lib/dominio/registros/mensagens';

vi.mock('server-only', () => ({}));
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
  constructor(readonly tipo: 'redirect' | 'forbidden' | 'notFound') {
    super(tipo);
  }
}
vi.mock('next/navigation', () => ({
  redirect: () => { throw new Interrupcao('redirect'); },
  forbidden: () => { throw new Interrupcao('forbidden'); },
  notFound: () => { throw new Interrupcao('notFound'); },
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }) }));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));
vi.mock('@/lib/dados/limite', () => ({ limitador: () => ({ permitir: async () => true, zerar: async () => undefined }) }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  prb: typeof import('@/lib/casos-de-uso/problemas/problema');
  chg: typeof import('@/lib/casos-de-uso/mudancas/mudanca');
  acoesPrb: typeof import('@/app/_acoes/problemas');
  acoesChg: typeof import('@/app/_acoes/mudancas');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    prb: await import('@/lib/casos-de-uso/problemas/problema'),
    chg: await import('@/lib/casos-de-uso/mudancas/mudanca'),
    acoesPrb: await import('@/app/_acoes/problemas'),
    acoesChg: await import('@/app/_acoes/mudancas'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const AGORA = new Date('2026-12-20T12:00:00Z');
const em = (horas: number) => new Date(AGORA.getTime() + horas * 3_600_000).toISOString();
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });

/** O jsonb de public.contexto_de_acao: um PRB em análise que a pessoa atende. */
function acao(extra: Record<string, unknown> = {}) {
  return {
    id: 7, numero: 'PRB0000007', tipo: 'problema', estado: 'em_analise', versao: 3, motivo_espera: null, variante: null,
    pai_id: null, pai_terminal: null, lote_demo_id: null, categoria_preenchida: true, termino_em: null,
    eh_solicitante: false, eh_beneficiario: false, pode_atender: true, coordena: false, gestor_de_mudancas: false,
    eh_responsavel: false, pode_ler_interno: true, pode_escrever_interno: true, grupo_atribuido_id: 1, responsavel_id: null,
    filhas_abertas: 0, incidente_grave: false, tem_problema_vinculado: false, vinculo_pai_id: null, tem_filhos_por_vinculo: false,
    duplicado_de_id: null, ...extra,
  };
}
const chgAcao = (extra: Record<string, unknown> = {}) => acao({ numero: 'CHG0000007', tipo: 'mudanca', estado: 'rascunho', variante: 'normal', ...extra });

/** O jsonb de public.contexto_de_problema. */
function prbJson(extra: Record<string, unknown> = {}) {
  return {
    id: 7, servico_preenchido: true, causa_raiz_tamanho: 40, contorno_preenchido: true, solucao_definitiva_tamanho: 40,
    justificativa_sem_mudanca: false, artigo_id: 3, artigo_estado: 'publicado', mudanca_resolveu: true, ptask_abertas: 0,
    dias_uteis_desde_resolucao: null,
    incidentes: [{ id: 11, numero: 'INC0000011', estado: 'em_espera', motivo_pendente: null }, { id: 12, numero: 'INC0000012', estado: 'novo', motivo_pendente: 'sem_permissao' }],
    ...extra,
  };
}

/** O jsonb de public.contexto_de_mudanca. */
function chgJson(extra: Record<string, unknown> = {}) {
  return {
    id: 7, variante: 'normal', risco: 'medio', pontuacao_risco: 7, risco_elevado: null, campos_faltando: [],
    janela_inicio: em(2), janela_fim: em(4), janela_aprovada: false, modelo_situacao: null, modelo_janela_maxima_minutos: null,
    conflitos: [], justificativa_conflito: false, congelamento: null, excecao_congelamento: false, dias_uteis_ate_janela: 1,
    justificativa_fora_do_prazo: false, ctask_planejamento_abertas: 0, ctask_implementacao_abertas: 0, ctask_abertas: 0,
    aprovacoes_pendentes: 0, aprovacao_concluida: false, resultado: null, licoes_tamanho: 0, revisao_preenchida: false,
    incidentes_causados: 0, ...extra,
  };
}

type Respostas = Partial<Record<string, { data: unknown; error: unknown }>>;
const GRAVADO = { data: { id: 7, estado: 'x', versao: 4 }, error: null };
const LEITURAS = ['contexto_de_acao', 'contexto_de_problema', 'contexto_de_mudanca', 'conflitos_da_mudanca', 'calendario_mudancas', 'minha_autorizacao'];

/** Contexto com o cliente falso: cada RPC pelo nome; as de escrita sem resposta própria gravam. */
function contexto(respostas: Respostas = {}, extra: ConfiguracaoFalsa = {}): ContextoRegistros {
  cliente = criarClienteFalso({
    ...extra,
    rpcPor: (nome) => {
      if (nome in respostas) return respostas[nome];
      if (nome === 'minha_autorizacao') return undefined;
      return LEITURAS.includes(nome) ? { data: null, error: null } : GRAVADO;
    },
  });
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => AGORA };
}
const ok = (data: unknown) => ({ data, error: null });
const escritas = () => cliente.chamadas.filter((c) => c.metodo.startsWith('rpc:') && !LEITURAS.includes(c.metodo.slice(4))).map((c) => c.metodo.slice(4));
const argumentos = (nome: string) => chamadasDe(cliente, `rpc:${nome}`)[0]?.[0] as Record<string, unknown>;
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
const REG = { tarefaId: 7, versao: 3 };

/** `ler_problema_do_atendimento` com um rascunho interno do próprio autor (spec 0027). */
const telaDoProblema = () => ({
  id: 7, numero: 'PRB0000007', estado: 'causa_identificada', versao: 3, pode_ler_interno: true, sensivel: false, pode_atender: true, coordena: true,
  analise: { causa_raiz: 'c', metodo: null, contorno: 'reiniciar', solucao_definitiva: null, justificativa_sem_mudanca: null, artigo_id: null },
  causa_identificada: null, incidentes: [], incidentes_ocultos: 0, mudancas_causadoras: [], mudancas_que_resolvem: [], tarefas: [],
  artigos: [{
    id: 3, numero: 'KB0000003', titulo: 'Erro conhecido: lentidão', estado: 'rascunho', versao: 1, visibilidade: 'interno', categoria_id: 4,
    servico_id: null, resumo: null, palavras_chave: [], corpo: 'Texto', sintomas: null, causa: null, contorno: null, proprio: true,
    pode_editar: true, pode_publicar: true,
  }],
  tem_rascunho_oculto: false, categorias: [],
});

describe('acesso a dados (CT-P16)', () => {
  test('contexto do PRB e da CHG convertidos; nulo e erro viram null; formato errado lança', async () => {
    let c = contexto({ contexto_de_problema: ok(prbJson()), contexto_de_mudanca: ok(chgJson({ congelamento: { nome: 'Fim de ano', inicio: em(0), fim: em(9) } })) });
    expect((await c.dados.problemas.lerContexto(7))?.incidentes[1]).toEqual({ id: 12, numero: 'INC0000012', estado: 'novo', motivoPendente: 'sem_permissao' });
    const chg = await c.dados.mudancas.lerContexto(7);
    expect(chg?.janelaInicio).toEqual(new Date(em(2)));
    expect(chg?.congelamento?.fim).toEqual(new Date(em(9)));
    c = contexto({ contexto_de_problema: erroDb('42501') });
    expect(await c.dados.problemas.lerContexto(7)).toBeNull();
    expect(await c.dados.mudancas.lerContexto(7)).toBeNull();
    c = contexto({ contexto_de_mudanca: ok({ ...chgJson(), extra: 1 }) });
    await expect(c.dados.mudancas.lerContexto(7)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('SQLSTATE vira código e mensagem do domínio; desconhecido e exceção lançam', async () => {
    // A causa do 23514 é lida da mensagem do banco, que não sai no retorno (spec 0027).
    let c = contexto({ registrar_problema: { data: null, error: { code: '23514', message: 'o incidente já está vinculado a um problema' } } });
    const novo = { titulo: null, descricao: null, impacto: 'alto', urgencia: 'alta', grupoId: 1, servicoId: null, categoriaId: null, sistemasAfetados: null, responsavelId: null, incidentes: [1] };
    expect(recusa(await c.dados.problemas.registrarProblema(novo, CORRELACAO))).toEqual(['regra_violada', MP.incidenteJaVinculado]);
    c = contexto({ vincular_erro_conhecido: erroDb('22023') });
    expect(recusa(await c.dados.problemas.vincularErroConhecido(7, 3, 9, CORRELACAO))).toEqual(['entrada_invalida', MP.artigoInvalido]);
    c = contexto({ fechar_problema: erroDb('40001') });
    expect(recusa(await c.dados.problemas.fecharProblema(7, 3, null, CORRELACAO))).toEqual(['conflito_de_versao', MP.conflitoDeVersao]);
    c = contexto({ avancar_mudanca: erroDb('22023') });
    const avanco = { ...REG, para: 'aguardando_aprovacao', nota: null, justificativaConflito: null, justificativaForaDoPrazo: null, justificativaInicio: null };
    expect(recusa(await c.dados.mudancas.avancarMudanca(avanco, CORRELACAO))).toEqual(['regra_violada', MM.semAprovadores]);
    c = contexto({ definir_situacao_modelo: erroDb('P0002') });
    expect(recusa(await c.dados.mudancas.definirSituacaoModelo(1, 'ativo', null))).toEqual(['nao_encontrado', MM.modeloNaoEncontrado]);
    c = contexto({ converter_em_normal: erroDb('XX000') });
    await expect(c.dados.mudancas.converterEmNormal(7, 3, CORRELACAO)).rejects.toBeInstanceOf(FalhaDeDependencia);
    c = contexto({ converter_em_normal: { data: null, error: {} } });
    await expect(c.dados.mudancas.converterEmNormal(7, 3, CORRELACAO)).rejects.toBeInstanceOf(FalhaDeDependencia);
    c = contexto();
    Object.assign(cliente, { rpc: () => Promise.reject(new Error('rede')) });
    await expect(c.dados.mudancas.registrarRevisao(7, 3, 'x', CORRELACAO)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('conflitos e calendário: datas convertidas, nulo para quem não lê, calendário vazio para quem não atende', async () => {
    const linha = { id: 8, numero: 'CHG0000008', titulo: 'Outra', estado: 'agendada', janela_inicio: em(1), janela_fim: em(3) };
    let c = contexto({ conflitos_da_mudanca: ok([linha]) });
    expect(await m.chg.lerConflitos(c, 7)).toEqual({ ok: true, valor: [{ id: 8, numero: 'CHG0000008', titulo: 'Outra', estado: 'agendada', janelaInicio: new Date(em(1)), janelaFim: new Date(em(3)) }] });
    c = contexto();
    expect(recusa(await m.chg.lerConflitos(c, 7))).toEqual(['nao_encontrado', MR.naoEncontrado]);
    const intervalo = { de: new Date(em(0)), ate: new Date(em(24)) };
    expect(await m.chg.lerCalendario(contexto({ calendario_mudancas: ok(null) }), intervalo)).toEqual({ ok: true, valor: { mudancas: [], congelamentos: [] } });
    c = contexto({
      calendario_mudancas: ok({
        mudancas: [{ ...linha, variante: 'normal', risco: 'alto', servicos: [1], conflito: true, congelamento: false, excecao_congelamento: false }],
        congelamentos: [{ id: 1, nome: 'Fim de ano', inicio: em(0), fim: em(9), todos_servicos: true }],
      }),
    });
    const cal = await m.chg.lerCalendario(c, intervalo);
    expect(cal.ok && cal.valor.mudancas[0]).toMatchObject({ numero: 'CHG0000008', conflito: true, janelaFim: new Date(em(3)) });
    expect(cal.ok && cal.valor.congelamentos[0]).toMatchObject({ todosServicos: true });
    expect(argumentos('calendario_mudancas')).toEqual({ p_de: em(0), p_ate: em(24) });
    expect(recusa(await m.chg.lerCalendario(contexto({ calendario_mudancas: erroDb('22023') }), intervalo))).toEqual(['entrada_invalida', MM.intervaloDoCalendario]);
  });
});

describe('casos de uso do problema (CT-P17)', () => {
  test('registrar passa os incidentes; sem lista vai nulo', async () => {
    const c = contexto();
    const e = { titulo: 'Lentidão', descricao: null, impacto: 'medio' as const, urgencia: 'alta' as const, grupoId: 1, servicoId: null, categoriaId: null, sistemasAfetados: null, responsavelId: null };
    expect((await m.prb.registrarProblema(c, e)).ok).toBe(true);
    expect(argumentos('registrar_problema')).toMatchObject({ p_incidentes: null, p_id_correlacao: CORRELACAO });
    await m.prb.registrarProblema(contexto(), { ...e, incidentes: [4] });
    expect(argumentos('registrar_problema')).toMatchObject({ p_incidentes: [4] });
  });

  test('preparação: não encontrado, outro tipo, versão velha, quem não atende', async () => {
    const e = { ...REG, artigoId: 9 };
    expect(recusa(await m.prb.vincularErroConhecido(contexto(), e))).toEqual(['nao_encontrado', MR.naoEncontrado]);
    expect(recusa(await m.prb.vincularErroConhecido(contexto({ contexto_de_acao: ok(chgAcao()) }), e))).toEqual(['nao_encontrado', MR.naoEncontrado]);
    expect(recusa(await m.prb.vincularErroConhecido(contexto({ contexto_de_acao: ok(acao({ versao: 4 })) }), e))).toEqual(['conflito_de_versao', MR.conflitoDeVersao]);
    expect(recusa(await m.prb.vincularErroConhecido(contexto({ contexto_de_acao: ok(acao({ pode_atender: false })) }), e))).toEqual(['sem_permissao', MP.semPermissao]);
    expect(escritas()).toEqual([]);
    expect((await m.prb.vincularErroConhecido(contexto({ contexto_de_acao: ok(acao()) }), e)).ok).toBe(true);
    expect(escritas()).toEqual(['vincular_erro_conhecido']);
  });

  test('análise grava pelo RPC com nulo para o que não veio', async () => {
    const c = contexto({ contexto_de_acao: ok(acao()) });
    const r = await m.prb.registrarAnalise(c, { ...REG, causaRaiz: 'x'.repeat(40), metodo: null, contorno: '', solucaoDefinitiva: null, justificativaSemMudanca: null });
    expect(r.ok).toBe(true);
    expect(argumentos('registrar_analise_problema')).toMatchObject({ p_causa_raiz: 'x'.repeat(40), p_metodo: null, p_contorno: '' });
    expect(recusa(await m.prb.registrarAnalise(contexto(), { ...REG, causaRaiz: null, metodo: null, contorno: null, solucaoDefinitiva: null, justificativaSemMudanca: null })))
      .toEqual(['nao_encontrado', MR.naoEncontrado]);
  });

  test('avançar: aresta, guarda do PRB com a mensagem do domínio, depois a RPC genérica (RF-P04)', async () => {
    let c = contexto({ contexto_de_acao: ok(acao()), contexto_de_problema: ok(prbJson({ causa_raiz_tamanho: 0 })) });
    expect(recusa(await m.prb.avancarProblema(c, { ...REG, para: 'causa_identificada', nota: null }))).toEqual(['regra_violada', MP.semCausaRaiz]);
    expect(escritas()).toEqual([]);
    c = contexto({ contexto_de_acao: ok(acao()) });
    expect(recusa(await m.prb.avancarProblema(c, { ...REG, para: 'causa_identificada', nota: null }))).toEqual(['nao_encontrado', MR.naoEncontrado]);
    c = contexto({ contexto_de_acao: ok(acao()) });
    expect(recusa(await m.prb.avancarProblema(c, { ...REG, para: 'erro_conhecido', nota: null }))).toEqual(['transicao_invalida', MT.transicaoInvalida('em_analise', 'erro_conhecido')]);
    c = contexto({ contexto_de_acao: ok(acao()), contexto_de_problema: ok(prbJson()), mudar_estado_registro: GRAVADO });
    expect((await m.prb.avancarProblema(c, { ...REG, para: 'causa_identificada', nota: null })).ok).toBe(true);
    expect(escritas()).toEqual(['mudar_estado_registro']);
  });

  test('resolver: guarda com a solução que veio, RPC devolve resolvidos e pendentes (RF-P07)', async () => {
    const em = acao({ estado: 'causa_identificada' });
    let c = contexto({ contexto_de_acao: ok(em), contexto_de_problema: ok(prbJson({ solucao_definitiva_tamanho: 0, mudanca_resolveu: false })) });
    const e = { ...REG, solucao: 'x'.repeat(30), justificativaSemMudanca: null, texto: null, incidentes: [] };
    expect(recusa(await m.prb.resolverProblema(c, e))).toEqual(['regra_violada', MP.semEvidencia]);
    const resposta = { id: 7, estado: 'resolvido', versao: 4, resolvidos: [11], pendentes: [{ id: 12, motivo: 'sem_permissao' }] };
    c = contexto({ contexto_de_acao: ok(em), contexto_de_problema: ok(prbJson()), resolver_problema: ok(resposta) });
    expect(await m.prb.resolverProblema(c, e)).toEqual({ ok: true, valor: resposta });
    expect(argumentos('resolver_problema')).toMatchObject({ p_incidentes: [], p_solucao: 'x'.repeat(30) });
    c = contexto({ contexto_de_acao: ok(em), contexto_de_problema: ok(prbJson()), resolver_problema: erroDb('23514') });
    expect(recusa(await m.prb.resolverProblema(c, { ...e, incidentes: [11] }))).toEqual(['regra_violada', MP.regraViolada]);
    expect(recusa(await m.prb.resolverProblema(contexto(), e))).toEqual(['nao_encontrado', MR.naoEncontrado]);
    expect(recusa(await m.prb.resolverProblema(contexto({ contexto_de_acao: ok(acao({ estado: 'novo' })) }), e))[0]).toBe('transicao_invalida');
  });

  test('fechar: observação de 10 dias úteis ou justificativa; só o coordenador (RN-217)', async () => {
    const resolvido = acao({ estado: 'resolvido', coordena: true });
    let c = contexto({ contexto_de_acao: ok(resolvido), contexto_de_problema: ok(prbJson({ dias_uteis_desde_resolucao: 3 })) });
    expect(recusa(await m.prb.fecharProblema(c, { ...REG, justificativa: null }))).toEqual(['regra_violada', MP.emObservacao]);
    c = contexto({ contexto_de_acao: ok(resolvido), contexto_de_problema: ok(prbJson({ dias_uteis_desde_resolucao: 3 })) });
    expect((await m.prb.fecharProblema(c, { ...REG, justificativa: 'Usuários confirmaram' })).ok).toBe(true);
    c = contexto({ contexto_de_acao: ok(acao({ estado: 'resolvido' })) });
    expect(recusa(await m.prb.fecharProblema(c, { ...REG, justificativa: null }))).toEqual(['sem_permissao', MT.semPermissao]);
    expect(recusa(await m.prb.fecharProblema(contexto(), { ...REG, justificativa: null }))[0]).toBe('nao_encontrado');
  });

  test('ler o PRB devolve a prévia da resolução', async () => {
    expect(await m.prb.lerProblema(contexto({ contexto_de_problema: ok(prbJson()) }), 7)).toMatchObject({
      ok: true, valor: { previa: { aResolver: [11], pendentes: [{ id: 12, motivo: 'sem_permissao' }] } },
    });
    expect(recusa(await m.prb.lerProblema(contexto(), 7))[0]).toBe('nao_encontrado');
  });
});

describe('casos de uso da mudança (CT-P17)', () => {
  const avancar = { ...REG, nota: null, justificativaConflito: null, justificativaForaDoPrazo: null, justificativaInicio: null };

  test('registrar e salvar mandam p_campos só com o que veio', async () => {
    let c = contexto();
    expect((await m.chg.registrarMudanca(c, { variante: 'normal', titulo: 'Trocar', descricao: null, grupoId: 1, responsavelId: null, servicoId: null, modeloId: null })).ok).toBe(true);
    c = contexto({ contexto_de_acao: ok(chgAcao()), salvar_mudanca: ok({ id: 7, estado: 'rascunho', versao: 4, conflitos: [8] }) });
    expect(await m.chg.salvarMudanca(c, { ...REG, planoTeste: 'Teste' })).toEqual({ ok: true, valor: { id: 7, estado: 'rascunho', versao: 4, conflitos: [8] } });
    expect(argumentos('salvar_mudanca')).toMatchObject({ p_campos: { plano_teste: 'Teste' } });
    expect(recusa(await m.chg.salvarMudanca(contexto(), { ...REG }))[0]).toBe('nao_encontrado');
  });

  test('avançar: aresta e quem, guarda de dados, RPC (RF-P14, RF-P15)', async () => {
    let c = contexto({ contexto_de_acao: ok(chgAcao({ eh_responsavel: true })), contexto_de_mudanca: ok(chgJson({ campos_faltando: ['janela'] })) });
    expect(recusa(await m.chg.avancarMudanca(c, { ...avancar, para: 'avaliacao' }))).toEqual(['regra_violada', MM.camposFaltando(['janela'])]);
    c = contexto({ contexto_de_acao: ok(chgAcao({ eh_responsavel: true })) });
    expect(recusa(await m.chg.avancarMudanca(c, { ...avancar, para: 'avaliacao' }))[0]).toBe('nao_encontrado');
    c = contexto({ contexto_de_acao: ok(chgAcao({ eh_solicitante: true })), contexto_de_mudanca: ok(chgJson()) });
    expect((await m.chg.avancarMudanca(c, { ...avancar, para: 'avaliacao' })).ok).toBe(true);
    c = contexto({ contexto_de_acao: ok(chgAcao()), contexto_de_mudanca: ok(chgJson()) });
    expect(recusa(await m.chg.avancarMudanca(c, { ...avancar, para: 'avaliacao' }))).toEqual(['sem_permissao', MT.semPermissao]);
    c = contexto({ contexto_de_acao: ok(chgAcao({ estado: 'avaliacao' })), contexto_de_mudanca: ok(chgJson()) });
    expect(recusa(await m.chg.avancarMudanca(c, { ...avancar, para: 'aguardando_aprovacao' }))).toEqual(['sem_permissao', MT.semPermissao]);
    c = contexto({ contexto_de_acao: ok(chgAcao({ estado: 'avaliacao', gestor_de_mudancas: true })), contexto_de_mudanca: ok(chgJson()) });
    expect(recusa(await m.chg.avancarMudanca(c, { ...avancar, para: 'aguardando_aprovacao' }))).toEqual(['regra_violada', MM.foraDoPrazo]);
    c = contexto({ contexto_de_acao: ok(chgAcao({ estado: 'avaliacao', gestor_de_mudancas: true })), contexto_de_mudanca: ok(chgJson()) });
    expect((await m.chg.avancarMudanca(c, { ...avancar, para: 'aguardando_aprovacao', justificativaForaDoPrazo: 'parada combinada' })).ok).toBe(true);
    expect(argumentos('avancar_mudanca')).toMatchObject({ p_para: 'aguardando_aprovacao', p_justificativa_fora_do_prazo: 'parada combinada' });
  });

  test('reprogramar: só agendada; a normal pela aresta do responsável; a padrão direto (RF-P17)', async () => {
    const janela = { janelaInicio: new Date(em(30)), janelaFim: new Date(em(32)), justificativaConflito: null };
    let c = contexto({ contexto_de_acao: ok(chgAcao()) });
    expect(recusa(await m.chg.reprogramarMudanca(c, { ...REG, ...janela }))).toEqual(['regra_violada', MM.regraViolada]);
    c = contexto({ contexto_de_acao: ok(chgAcao({ estado: 'agendada' })) });
    expect(recusa(await m.chg.reprogramarMudanca(c, { ...REG, ...janela }))[0]).toBe('sem_permissao');
    c = contexto({ contexto_de_acao: ok(chgAcao({ estado: 'agendada', eh_responsavel: true })) });
    expect((await m.chg.reprogramarMudanca(c, { ...REG, ...janela })).ok).toBe(true);
    expect(argumentos('reprogramar_mudanca')).toMatchObject({ p_inicio: em(30), p_fim: em(32) });
    c = contexto({ contexto_de_acao: ok(chgAcao({ estado: 'agendada', variante: 'padrao' })) });
    expect((await m.chg.reprogramarMudanca(c, { ...REG, ...janela })).ok).toBe(true);
  });

  test('elevar risco: gestor, na avaliação, só para cima (RF-P11)', async () => {
    const e = { ...REG, risco: 'alto' as const, justificativa: 'Serviço crítico' };
    expect(recusa(await m.chg.elevarRisco(contexto({ contexto_de_acao: ok(chgAcao({ estado: 'avaliacao' })) }), e))).toEqual(['sem_permissao', MM.semPermissao]);
    const gestor = chgAcao({ estado: 'avaliacao', gestor_de_mudancas: true });
    expect(recusa(await m.chg.elevarRisco(contexto({ contexto_de_acao: ok({ ...gestor, estado: 'rascunho' }) }), e))[0]).toBe('regra_violada');
    expect(recusa(await m.chg.elevarRisco(contexto({ contexto_de_acao: ok(gestor) }), e))[0]).toBe('nao_encontrado');
    expect(recusa(await m.chg.elevarRisco(contexto({ contexto_de_acao: ok(gestor), contexto_de_mudanca: ok(chgJson({ risco: 'alto' })) }), e))).toEqual(['regra_violada', MM.riscoSoSobe]);
    expect((await m.chg.elevarRisco(contexto({ contexto_de_acao: ok(gestor), contexto_de_mudanca: ok(chgJson()) }), e)).ok).toBe(true);
  });

  test('converter, exceção, reverter, resultado e revisão conferem estado, variante e quem', async () => {
    const reg = { ...REG };
    expect(recusa(await m.chg.converterEmNormal(contexto({ contexto_de_acao: ok(chgAcao()) }), reg))[0]).toBe('regra_violada');
    expect((await m.chg.converterEmNormal(contexto({ contexto_de_acao: ok(chgAcao({ variante: 'padrao' })) }), reg)).ok).toBe(true);
    expect(recusa(await m.chg.converterEmNormal(contexto(), reg))[0]).toBe('nao_encontrado');
    const gestor = { gestor_de_mudancas: true };
    const just = { ...REG, justificativa: 'Correção urgente' };
    expect(recusa(await m.chg.concederExcecao(contexto({ contexto_de_acao: ok(chgAcao({ ...gestor, variante: 'emergencial' })) }), just))[0]).toBe('regra_violada');
    expect(recusa(await m.chg.concederExcecao(contexto({ contexto_de_acao: ok(chgAcao({ ...gestor, estado: 'agendada' })) }), just))[0]).toBe('regra_violada');
    expect((await m.chg.concederExcecao(contexto({ contexto_de_acao: ok(chgAcao(gestor)) }), just)).ok).toBe(true);
    expect(recusa(await m.chg.concederExcecao(contexto(), just))[0]).toBe('nao_encontrado');
    const motivo = { ...REG, motivo: 'Erro no banco' };
    expect(recusa(await m.chg.reverterMudanca(contexto({ contexto_de_acao: ok(chgAcao({ estado: 'em_implementacao' })) }), motivo))[0]).toBe('sem_permissao');
    expect(recusa(await m.chg.reverterMudanca(contexto({ contexto_de_acao: ok(chgAcao({ eh_responsavel: true })) }), motivo))[0]).toBe('regra_violada');
    expect((await m.chg.reverterMudanca(contexto({ contexto_de_acao: ok(chgAcao({ estado: 'em_implementacao', eh_responsavel: true })) }), motivo)).ok).toBe(true);
    expect(recusa(await m.chg.reverterMudanca(contexto(), motivo))[0]).toBe('nao_encontrado');
    const resultado = { ...REG, resultado: 'sucesso' as const, licoes: null, inicioReal: new Date(em(0)), fimReal: null };
    expect(recusa(await m.chg.registrarResultado(contexto({ contexto_de_acao: ok(chgAcao(gestor)) }), resultado))[0]).toBe('regra_violada');
    expect((await m.chg.registrarResultado(contexto({ contexto_de_acao: ok(chgAcao({ ...gestor, estado: 'em_revisao' })) }), resultado)).ok).toBe(true);
    expect(argumentos('registrar_resultado_mudanca')).toMatchObject({ p_inicio_real: em(0), p_fim_real: null });
    expect(recusa(await m.chg.registrarResultado(contexto(), resultado))[0]).toBe('nao_encontrado');
    const texto = { ...REG, texto: 'x'.repeat(40) };
    expect(recusa(await m.chg.registrarRevisao(contexto({ contexto_de_acao: ok(chgAcao({ ...gestor, estado: 'em_revisao' })) }), texto))[0]).toBe('regra_violada');
    expect((await m.chg.registrarRevisao(contexto({ contexto_de_acao: ok(chgAcao({ ...gestor, estado: 'em_revisao', variante: 'emergencial' })) }), texto)).ok).toBe(true);
    expect(recusa(await m.chg.registrarRevisao(contexto(), texto))[0]).toBe('nao_encontrado');
  });

  test('modelo e congelamento vão às RPCs com as chaves do banco', async () => {
    let c = contexto({ salvar_modelo_mudanca: ok({ id: 3 }) });
    const modelo = { id: null, nome: 'Certificado', descricao: null, servicoId: 1, grupoId: null, planoImplementacao: 'a', planoTeste: 'b', planoReversao: 'c', tempoReversaoMinutos: 30, janelaMaximaMinutos: 120 };
    expect(await m.chg.salvarModelo(c, { ...modelo, tarefas: [{ titulo: 'Renovar', fase: 'implementacao', grupoId: 2 }] })).toEqual({ ok: true, valor: { id: 3 } });
    expect(argumentos('salvar_modelo_mudanca')).toMatchObject({ p_dados: { servico_id: 1, janela_maxima_minutos: 120 }, p_tarefas: [{ titulo: 'Renovar', fase: 'implementacao', grupo_id: 2 }] });
    c = contexto({ salvar_modelo_mudanca: ok({ id: 3 }) });
    await m.chg.salvarModelo(c, modelo);
    expect(argumentos('salvar_modelo_mudanca')).toMatchObject({ p_tarefas: null });
    c = contexto({ definir_situacao_modelo: ok({ id: 3, situacao: 'ativo' }), criar_congelamento: ok({ id: 5 }) });
    expect((await m.chg.definirSituacaoModelo(c, { id: 3, situacao: 'ativo', justificativa: null })).ok).toBe(true);
    expect((await m.chg.criarCongelamento(c, { nome: 'Fim de ano', inicio: new Date(em(0)), fim: new Date(em(9)), servicos: [], motivo: 'Fechamento' })).ok).toBe(true);
    expect(argumentos('criar_congelamento')).toMatchObject({ p_servicos: [], p_inicio: em(0) });
  });
});

describe('Server Actions (CT-P18; RF-P27)', () => {
  function formulario(campos: Record<string, string>): FormData {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  }
  const como = (papeis: string[], respostas: Respostas = {}) => contexto(respostas, { linha: { papeis } });

  test('o solicitante recebe 403 antes de qualquer RPC; o agente não faz o que é do gestor', async () => {
    contexto();
    await expect(m.acoesPrb.registrarProblema(null, formulario({ titulo: 'Lentidão no ERP' }))).rejects.toMatchObject({ tipo: 'forbidden' });
    como(['agente']);
    await expect(m.acoesChg.elevarRisco(null, formulario({ tarefaId: '7', versao: '3' }))).rejects.toMatchObject({ tipo: 'forbidden' });
    await expect(m.acoesChg.criarCongelamento(null, formulario({}))).rejects.toMatchObject({ tipo: 'forbidden' });
    expect(escritas()).toEqual([]);
  });

  test('entrada inválida, caminho feliz com despacho, recusa do domínio e banco fora do ar', async () => {
    como(['agente']);
    const invalida = await m.acoesChg.avancarMudanca(null, formulario({ tarefaId: 'x', versao: '3', para: 'avaliacao' }));
    expect(invalida).toMatchObject({ ok: false, codigo: 'entrada_invalida', mensagem: MR.entradaInvalida });
    posCommit.tarefas.length = 0;
    como(['agente'], { contexto_de_acao: ok(acao()), contexto_de_problema: ok(prbJson()), mudar_estado_registro: GRAVADO });
    expect(await m.acoesPrb.avancarProblema(null, formulario({ tarefaId: '7', versao: '3', para: 'causa_identificada' }))).toEqual({ ok: true, valor: { id: 7, estado: 'x', versao: 4 } });
    expect(posCommit.tarefas).toHaveLength(1);
    como(['agente'], { contexto_de_acao: ok(acao()), contexto_de_problema: ok(prbJson({ causa_raiz_tamanho: 3 })) });
    expect(await m.acoesPrb.avancarProblema(null, formulario({ tarefaId: '7', versao: '3', para: 'causa_identificada' }))).toEqual({
      ok: false, codigo: 'regra_violada', mensagem: MP.semCausaRaiz,
    });
    como(['agente'], { contexto_de_acao: erroDb('XX000') });
    expect(await m.acoesPrb.fecharProblema(null, formulario({ tarefaId: '7', versao: '3' }))).toEqual({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(saidaDeLog.join('\n')).toContain('problemas.fechamento_falhou');
  });

  test('resolver o PRB despacha também os incidentes resolvidos', async () => {
    posCommit.tarefas.length = 0;
    posCommit.despachados.length = 0;
    como(['agente'], {
      contexto_de_acao: ok(acao({ estado: 'causa_identificada' })), contexto_de_problema: ok(prbJson()),
      resolver_problema: ok({ id: 7, estado: 'resolvido', versao: 4, resolvidos: [11, 13], pendentes: [] }),
    });
    expect((await m.acoesPrb.resolverProblema(null, formulario({ tarefaId: '7', versao: '3', incidentes: '' }))).ok).toBe(true);
    await posCommit.tarefas[0]!();
    expect(posCommit.despachados).toEqual([7, 11, 13]);
  });

  test('modelo e congelamento não despacham eventos', async () => {
    posCommit.tarefas.length = 0;
    como(['gestor_de_mudancas'], { criar_congelamento: ok({ id: 5 }) });
    const r = await m.acoesChg.criarCongelamento(null, formulario({ nome: 'Fim de ano', inicio: em(0), fim: em(9), motivo: 'Fechamento', servicos: '1,2' }));
    expect(r).toEqual({ ok: true, valor: { id: 5 } });
    expect(argumentos('criar_congelamento')).toMatchObject({ p_servicos: [1, 2] });
    expect(posCommit.tarefas).toHaveLength(0);
  });

  test('todas as ações respondem com a sessão certa', async () => {
    const chg = { contexto_de_acao: ok(chgAcao({ gestor_de_mudancas: true, eh_responsavel: true })), contexto_de_mudanca: ok(chgJson()) };
    const prb = { contexto_de_acao: ok(acao({ estado: 'causa_identificada' })), contexto_de_problema: ok(prbJson()) };
    const reg = { tarefaId: '7', versao: '3' };
    let pontas = 0;
    const casos: [(a: null, f: FormData) => Promise<{ ok: boolean }>, Record<string, string>, Respostas][] = [
      [m.acoesPrb.registrarProblema, { titulo: 'Lentidão no ERP', impacto: 'medio', urgencia: 'alta', grupoId: '1' }, {}],
      [m.acoesPrb.registrarAnalise, { ...reg, causaRaiz: 'x'.repeat(30) }, prb],
      [m.acoesPrb.vincularErroConhecido, { ...reg, artigoId: '3' }, prb],
      [m.acoesPrb.avancarProblema, { ...reg, para: 'erro_conhecido' }, { ...prb, contexto_de_acao: ok(acao({ estado: 'causa_identificada', coordena: true })) }],
      [m.acoesPrb.resolverProblema, { ...reg, solucao: 'x'.repeat(30), incidentes: '' }, { ...prb, resolver_problema: ok({ id: 7, resolvidos: [], pendentes: [] }) }],
      [m.acoesPrb.fecharProblema, { ...reg, justificativa: 'Confirmado pelos usuários' }, { contexto_de_acao: ok(acao({ estado: 'resolvido', coordena: true })), contexto_de_problema: ok(prbJson()) }],
      [m.acoesChg.registrarMudanca, { variante: 'normal', titulo: 'Trocar certificado', grupoId: '1' }, {}],
      [m.acoesChg.salvarMudanca, { ...reg, planoTeste: 'Teste' }, { ...chg, salvar_mudanca: ok({ id: 7, conflitos: [] }) }],
      [m.acoesChg.avancarMudanca, { ...reg, para: 'avaliacao' }, chg],
      [m.acoesChg.reprogramarMudanca, { ...reg, janelaInicio: em(30), janelaFim: em(31) }, { contexto_de_acao: ok(chgAcao({ estado: 'agendada', eh_responsavel: true })) }],
      [m.acoesChg.elevarRisco, { ...reg, risco: 'alto', justificativa: 'Serviço crítico' }, { ...chg, contexto_de_acao: ok(chgAcao({ estado: 'avaliacao', gestor_de_mudancas: true })) }],
      [m.acoesChg.converterEmNormal, reg, { contexto_de_acao: ok(chgAcao({ variante: 'padrao' })) }],
      [m.acoesChg.concederExcecaoCongelamento, { ...reg, justificativa: 'Correção urgente' }, chg],
      [m.acoesChg.reverterMudanca, { ...reg, motivo: 'Erro no banco' }, { contexto_de_acao: ok(chgAcao({ estado: 'em_implementacao', eh_responsavel: true })) }],
      [m.acoesChg.registrarResultadoMudanca, { ...reg, resultado: 'sucesso' }, { contexto_de_acao: ok(chgAcao({ estado: 'em_revisao', eh_responsavel: true })) }],
      [m.acoesChg.registrarRevisaoPosImplementacao, { ...reg, texto: 'x'.repeat(30) }, { contexto_de_acao: ok(chgAcao({ estado: 'em_revisao', variante: 'emergencial', gestor_de_mudancas: true })) }],
      [m.acoesChg.criarCongelamento, { nome: 'Fim de ano', inicio: em(0), fim: em(9), motivo: 'Fechamento' }, {}],
      [m.acoesChg.salvarModeloMudanca, { nome: 'Certificado', planoImplementacao: 'a', planoTeste: 'b', planoReversao: 'c', tempoReversaoMinutos: '30', janelaMaximaMinutos: '120' }, {}],
      [m.acoesChg.definirSituacaoModelo, { id: '3', situacao: 'ativo' }, {}],
      [m.acoesChg.registrarMudancaCompleta, { variante: 'normal', titulo: 'Trocar certificado', grupoId: '1' }, {}],
      [m.acoesChg.vincularNaMudanca, { tarefaId: '7', numeroDoVinculo: 'INC0000009', tipo: 'relacionado' }, {
        ...chg,
        // O vínculo lê o contexto das duas pontas: a CHG e, depois, o incidente.
        get contexto_de_acao() { pontas += 1; return ok(chgAcao({ id: pontas % 2 === 1 ? 7 : 9, tipo: pontas % 2 === 1 ? 'mudanca' : 'incidente', gestor_de_mudancas: true })); },
        ler_registro_do_atendimento: ok({ pode_ler_interno: false, id: 9, numero: 'INC0000009', tipo: 'incidente', titulo: 'Falha', estado: 'novo', eh_solicitante: false }),
      }],
      [m.acoesPrb.registrarProblemaNaTela, { titulo: 'Lentidão no ERP', impacto: 'medio', urgencia: 'alta', grupoId: '1' }, {}],
      [m.acoesPrb.vincularNoProblema, { tarefaId: '7', numeroDoVinculo: 'CHG0000009', papel: 'causadora' }, {
        get contexto_de_acao() {
          pontas += 1;
          return ok(chgAcao({ id: pontas % 2 === 1 ? 7 : 9, tipo: pontas % 2 === 1 ? 'problema' : 'mudanca', estado: 'em_implementacao', gestor_de_mudancas: true }));
        },
        ler_registro_do_atendimento: ok({ pode_ler_interno: false, id: 9, numero: 'CHG0000009', tipo: 'mudanca', titulo: 'Troca', estado: 'em_implementacao', eh_solicitante: false }),
      }],
      [m.acoesPrb.completarErroConhecido, { numero: 'PRB0000007', artigoId: '3', artigoVersao: '1', categoriaId: '4' }, {
        ler_problema_do_atendimento: ok(telaDoProblema()), salvar_artigo: ok({ id: 3, versao: 2, proxima_versao: null }),
      }],
      [m.acoesPrb.publicarErroConhecido, { numero: 'PRB0000007', artigoId: '3', artigoVersao: '1', ...reg }, {
        ...prb, contexto_de_acao: ok(acao({ estado: 'causa_identificada', coordena: true })), ler_problema_do_atendimento: ok(telaDoProblema()),
        publicar_artigo: ok({ id: 3, numero: 'KB0000003', slug: 'x', versao: 2, versao_publicada: 1 }), vincular_erro_conhecido: ok({ id: 7, versao: 3 }),
        mudar_estado_registro: ok({ id: 7, estado: 'erro_conhecido', versao: 4 }),
      }],
      [m.acoesChg.alterarCongelamento, { id: '1', versao: '1', nome: 'Fim de ano', inicio: em(0), fim: em(9), motivo: 'Fechamento' }, { alterar_congelamento: ok({ id: 1, versao: 2 }) }],
      [m.acoesChg.removerCongelamento, { id: '1', versao: '1' }, { remover_congelamento: ok({ id: 1 }) }],
      [m.acoesChg.salvarModeloConferido, { nome: 'Certificado', planoImplementacao: 'a', planoTeste: 'b', planoReversao: 'c', tempoReversaoMinutos: '30', janelaMaximaMinutos: '120' }, {
        salvar_modelo_conferido: ok({ id: 3, atualizado_em: '2026-12-20 10:00:00.123456+00' }),
      }],
    ];
    for (const [acaoDoServidor, campos, respostas] of casos) {
      como(['agente', 'coordenador', 'gestor_de_mudancas'], respostas);
      expect([acaoDoServidor.name, (await acaoDoServidor(null, formulario(campos))).ok]).toEqual([acaoDoServidor.name, true]);
    }
    // conferirJanela (spec 0026) e prepararProblema (spec 0027) recebem objeto, não o FormData.
    expect(casos).toHaveLength(Object.keys(m.acoesPrb).length + Object.keys(m.acoesChg).length - 2);
  });
});
