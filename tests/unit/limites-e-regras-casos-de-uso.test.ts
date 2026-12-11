// Spec 0017 (RF-Z03, RF-Z07 a RF-Z14; CT-Z04 a CT-Z08): entradas, acesso a
// dados, casos de uso e Server Actions do alcance da regra, do teste do
// modelo e do webhook, do reenvio e do canal com problema, com o cliente do
// Supabase simulado; e as partes do tique (etapa `resumos_email` e marca do
// canal com problema no envio). Nenhuma mensagem do banco chega ao retorno.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, LINHA_PADRAO, USUARIO } from './apoio/supabase-falso';
import { criarFilasFalsas, eventoDeExemplo } from './jobs-filas-falsas';
import type { ContextoSaida } from '@/lib/casos-de-uso/administracao/integracoes-de-saida';
import type { DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import type { ExecutorSql } from '@/lib/dados/limite';
import { MENSAGENS_DE_SAIDA as M } from '@/lib/dominio/integracoes/mensagens-de-saida';
import {
  EsquemaDefinirAlcance, EsquemaDefinirGruposWebhook, EsquemaId, LIMITE_DE_TESTE, MENSAGENS_DE_ENTRADA_DE_ALCANCE as E,
} from '@/lib/dominio/notificacoes/entradas-de-alcance';
import { MENSAGENS_DE_NOTIFICACOES as N } from '@/lib/dominio/notificacoes/mensagens';
import { criarProvedorEmailFalso } from '@/lib/integracoes/email/falso';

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
const limite = vi.hoisted(() => ({ permitir: true, chamadas: [] as Array<[unknown, string]> }));
vi.mock('@/lib/dados/limite', () => ({
  limitador: () => ({
    permitir: async (regra: unknown, valor: string) => {
      limite.chamadas.push([regra, valor]);
      return limite.permitir;
    },
    zerar: async () => undefined,
  }),
}));
vi.mock('@/lib/integracoes/http/saida', () => ({ conferirDestino: async () => ({ ok: true }) }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  saida: typeof import('@/lib/casos-de-uso/administracao/integracoes-de-saida');
  notificacoes: typeof import('@/lib/casos-de-uso/administracao/notificacoes');
  acoesSaida: typeof import('@/app/_acoes/integracoes-de-saida');
  acoesNotificacoes: typeof import('@/app/_acoes/notificacoes');
  despachar: typeof import('@/lib/casos-de-uso/jobs/despachar');
  enviar: typeof import('@/lib/casos-de-uso/jobs/enviar');
  tique: typeof import('@/lib/casos-de-uso/jobs/tique');
  filas: typeof import('@/lib/dados/filas');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    saida: await import('@/lib/casos-de-uso/administracao/integracoes-de-saida'),
    notificacoes: await import('@/lib/casos-de-uso/administracao/notificacoes'),
    acoesSaida: await import('@/app/_acoes/integracoes-de-saida'),
    acoesNotificacoes: await import('@/app/_acoes/notificacoes'),
    despachar: await import('@/lib/casos-de-uso/jobs/despachar'),
    enviar: await import('@/lib/casos-de-uso/jobs/enviar'),
    tique: await import('@/lib/casos-de-uso/jobs/tique'),
    filas: await import('@/lib/dados/filas'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
  limite.permitir = true;
  limite.chamadas.length = 0;
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const V = '2026-12-11T10:00:00.123456+00:00';
const PESSOA = 'C7000000-0000-4000-8000-0000000000AA';
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });
const ok = (data: unknown) => ({ data, error: null });
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);

const ALCANCE = {
  id: 2, evento: 'criado', condicoes: { prioridades: ['P1'], grupos: [4] }, pessoas: [{ id: PESSOA.toLowerCase(), nome: 'Ana' }],
  grupos: [{ id: 4, nome: 'Rede' }], dono_servico: true, atualizado_em: V,
};
const GRUPOS = { id: 7, grupos: [{ id: 4, nome: 'Rede' }], atualizado_em: V };
const RESPOSTAS: Record<string, unknown> = {
  ler_alcance_regra_notificacao: ALCANCE, definir_alcance_regra_notificacao: ALCANCE,
  enviar_teste_modelo: { enfileirado: true }, reenviar_envio: { reenviado: true },
  ler_canais_com_problema: [{ usuario_id: PESSOA.toLowerCase(), nome: 'Ana', canal: 'email', codigo: 'resend:422', desde: V }],
  ler_grupos_webhook_saida: GRUPOS, definir_grupos_webhook_saida: GRUPOS, enviar_evento_teste_webhook: { enfileirada: true },
};
const PADRAO = (nome: string) => (nome in RESPOSTAS ? ok(RESPOSTAS[nome]) : undefined);

function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}): ContextoSaida {
  cliente = criarClienteFalso({ rpcPor: (nome) => respostas[nome] ?? PADRAO(nome) });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date('2026-12-11T12:00:00Z'),
    usuarioId: USUARIO, papeis: ['administrador'],
    cifrar: () => { throw new Error('não cifra'); }, gerarSegredo: () => 'x', novoIdentificador: () => 'x', conferirDestino: async () => ({ ok: true }),
  };
}
const ultimaRpc = (nome: string) => chamadasDe(cliente, `rpc:${nome}`).at(-1)?.[0] as Record<string, unknown> | undefined;
const ENTRADA = {
  id: 2, atualizadoEm: V, prioridades: ['P1' as const], grupos: [4], servicos: [], itensCatalogo: [9],
  pessoas: [PESSOA.toLowerCase()], gruposDestino: [4], donoServico: true,
};

describe('entradas (RF-Z14)', () => {
  test('listas por vírgula ou repetidas, deduplicadas; ausentes viram vazias', () => {
    const r = EsquemaDefinirAlcance.parse({
      id: '2', atualizadoEm: V, prioridades: 'P1, P3', grupos: ['4', '4', '5'], itensCatalogo: '9', pessoas: `${PESSOA},${PESSOA.toLowerCase()}`,
      gruposDestino: '', donoServico: 'on',
    });
    expect(r).toEqual({
      id: 2, atualizadoEm: V, prioridades: ['P1', 'P3'], grupos: [4, 5], servicos: [], itensCatalogo: [9],
      pessoas: [PESSOA.toLowerCase()], gruposDestino: [], donoServico: true,
    });
    expect(EsquemaDefinirAlcance.parse({ id: 1, atualizadoEm: V, donoServico: true }).donoServico).toBe(true);
    expect(EsquemaDefinirAlcance.parse({ id: 1, atualizadoEm: V, donoServico: 'true' }).donoServico).toBe(true);
    expect(EsquemaDefinirAlcance.parse({ id: 1, atualizadoEm: V }).donoServico).toBe(false);
  });
  test('valores fora da lista e listas longas são recusados com a mensagem do campo', () => {
    const erro = (e: Record<string, unknown>) => EsquemaDefinirAlcance.safeParse({ id: 1, atualizadoEm: V, ...e }).error?.issues[0]?.message;
    expect(erro({ prioridades: 'P5' })).toBe(E.prioridades);
    expect(erro({ grupos: 'x' })).toBe(E.id);
    expect(erro({ grupos: 7 })).toBe(E.ids);
    expect(erro({ servicos: Array.from({ length: 51 }, (_, i) => i + 1) })).toBe(E.ids);
    expect(erro({ pessoas: 'nao-e-uuid' })).toBe(E.pessoas);
    expect(erro({ gruposDestino: Array.from({ length: 21 }, (_, i) => i + 1) })).toBe(E.grupos);
    expect(EsquemaDefinirAlcance.safeParse({ id: 0, atualizadoEm: ' ' }).error?.issues.map((i) => i.message)).toEqual([E.id, E.versao]);
    expect(EsquemaDefinirGruposWebhook.parse({ id: '7', atualizadoEm: V, grupos: '4,4' })).toEqual({ id: 7, atualizadoEm: V, grupos: [4] });
    expect(EsquemaId.safeParse({ id: 'a' }).success).toBe(false);
    expect(LIMITE_DE_TESTE).toEqual({ prefixo: 'envio_teste', maximo: 5, janelaSegundos: 3600 });
  });
});

describe('alcance da regra (RF-Z07, CT-Z04)', () => {
  test('ler e gravar: condições montadas pelo domínio, extras como vieram', async () => {
    const c = contexto();
    expect(await m.notificacoes.lerAlcance(c, { id: 2 })).toEqual({ ok: true, valor: ALCANCE });
    expect((await m.notificacoes.definirAlcance(c, ENTRADA)).ok).toBe(true);
    expect(ultimaRpc('definir_alcance_regra_notificacao')).toEqual({
      p_id: 2, p_atualizado_em: V, p_condicoes: { prioridades: ['P1'], grupos: [4], itens_catalogo: [9] },
      p_pessoas: [PESSOA.toLowerCase()], p_grupos: [4], p_dono_servico: true, p_id_correlacao: CORRELACAO,
    });
  });
  test('condição recusada pelo domínio não chega ao banco', async () => {
    const c = contexto();
    const muitas = Array.from({ length: 51 }, (_, i) => i + 1);
    expect(recusa(await m.notificacoes.definirAlcance(c, { ...ENTRADA, grupos: muitas }))).toEqual(['entrada_invalida', N.condicoes.lista_longa]);
    expect(chamadasDe(cliente, 'rpc:definir_alcance_regra_notificacao')).toHaveLength(0);
  });
  test('SQLSTATE vira a mensagem do domínio, sem a do banco', async () => {
    const com = (code: string) => m.notificacoes.definirAlcance(contexto({ definir_alcance_regra_notificacao: erroDb(code) }), ENTRADA);
    expect(recusa(await com('P0002'))).toEqual(['nao_encontrado', N.regraNaoEncontrada]);
    expect(recusa(await com('22023'))).toEqual(['entrada_invalida', N.alcanceInvalido]);
    expect(recusa(await com('23514'))).toEqual(['regra_violada', N.regra.nota_privada_destinatario]);
    expect(recusa(await com('40001'))).toEqual(['conflito_de_versao', N.conflito]);
    expect(recusa(await m.notificacoes.lerAlcance(contexto({ ler_alcance_regra_notificacao: erroDb('P0002') }), { id: 9 })))
      .toEqual(['nao_encontrado', N.regraNaoEncontrada]);
  });
});

describe('testes, reenvio e canal com problema (RF-Z09 a RF-Z13)', () => {
  test('teste do modelo passa pelo limite por pessoa; acima dele, nada vai ao banco', async () => {
    const c = contexto();
    expect(await m.notificacoes.enviarTesteDoModelo(c, { id: 3 })).toEqual({ ok: true, valor: { enfileirado: true } });
    expect(limite.chamadas.at(-1)).toEqual([LIMITE_DE_TESTE, USUARIO]);
    limite.permitir = false;
    expect(recusa(await m.notificacoes.enviarTesteDoModelo(c, { id: 3 }))).toEqual(['limite_de_taxa', N.limiteDeTeste]);
    expect(recusa(await m.saida.enviarEventoDeTesteDoWebhook(c, { id: 7 }))).toEqual(['limite_de_taxa', M.limiteDeTeste]);
    expect(chamadasDe(cliente, 'rpc:enviar_teste_modelo')).toHaveLength(1);
    expect(chamadasDe(cliente, 'rpc:enviar_evento_teste_webhook')).toHaveLength(0);
  });
  test('modelo sem e-mail, modelo ausente e webhook inativo', async () => {
    expect(recusa(await m.notificacoes.enviarTesteDoModelo(contexto({ enviar_teste_modelo: erroDb('22023') }), { id: 3 })))
      .toEqual(['regra_violada', N.testeSemEmail]);
    expect(recusa(await m.notificacoes.enviarTesteDoModelo(contexto({ enviar_teste_modelo: erroDb('P0002') }), { id: 3 })))
      .toEqual(['nao_encontrado', N.modeloNaoEncontrado]);
    expect(await m.saida.enviarEventoDeTesteDoWebhook(contexto(), { id: 7 })).toEqual({ ok: true, valor: { enfileirada: true } });
    expect(recusa(await m.saida.enviarEventoDeTesteDoWebhook(contexto({ enviar_evento_teste_webhook: erroDb('22023') }), { id: 7 })))
      .toEqual(['regra_violada', M.webhookInativo]);
  });
  test('o limite de testes recusado pelo banco vira limite_de_taxa (R0017-01)', async () => {
    expect(recusa(await m.notificacoes.enviarTesteDoModelo(contexto({ enviar_teste_modelo: erroDb('54000') }), { id: 3 })))
      .toEqual(['limite_de_taxa', N.limiteDeTeste]);
    expect(recusa(await m.saida.enviarEventoDeTesteDoWebhook(contexto({ enviar_evento_teste_webhook: erroDb('54000') }), { id: 7 })))
      .toEqual(['limite_de_taxa', M.limiteDeTeste]);
  });
  test('reenvio e leitura do canal com problema', async () => {
    expect(await m.notificacoes.reenviarEnvio(contexto(), { id: 11 })).toEqual({ ok: true, valor: { reenviado: true } });
    expect(await m.notificacoes.reenviarEnvio(contexto({ reenviar_envio: { data: { reenviado: false }, error: null } }), { id: 11 }))
      .toEqual({ ok: true, valor: { reenviado: false } });
    expect(ultimaRpc('reenviar_envio')).toEqual({ p_id: 11, p_id_correlacao: CORRELACAO });
    expect(recusa(await m.notificacoes.reenviarEnvio(contexto({ reenviar_envio: erroDb('P0002') }), { id: 11 })))
      .toEqual(['nao_encontrado', N.envioNaoEncontrado]);
    expect(recusa(await m.notificacoes.reenviarEnvio(contexto({ reenviar_envio: erroDb('22023') }), { id: 11 })))
      .toEqual(['regra_violada', N.envioNaoReenviavel]);
    const r = await m.notificacoes.lerCanaisComProblema(contexto());
    expect(r.ok && r.valor).toEqual([expect.objectContaining({ canal: 'email', codigo: 'resend:422' })]);
  });
  test('grupos do webhook (RF-Z08)', async () => {
    expect(await m.saida.lerGruposDoWebhook(contexto(), { id: 7 })).toEqual({ ok: true, valor: GRUPOS });
    expect((await m.saida.definirGruposDoWebhook(contexto(), { id: 7, atualizadoEm: V, grupos: [4] })).ok).toBe(true);
    expect(ultimaRpc('definir_grupos_webhook_saida')).toEqual({ p_id: 7, p_grupos: [4], p_atualizado_em: V, p_id_correlacao: CORRELACAO });
    expect(recusa(await m.saida.definirGruposDoWebhook(contexto({ definir_grupos_webhook_saida: erroDb('22023') }), { id: 7, atualizadoEm: V, grupos: [999] })))
      .toEqual(['entrada_invalida', M.gruposInvalidos]);
  });
});

describe('Server Actions (RF-Z14)', () => {
  const formulario = (campos: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) f.append(k, x);
    return f;
  };
  const comPapeis = (papeis: string[]) => {
    cliente = criarClienteFalso({ linha: { ...LINHA_PADRAO, papeis }, rpcPor: PADRAO });
  };

  test('cada ação chega ao caso de uso', async () => {
    comPapeis(['administrador']);
    const n = m.acoesNotificacoes;
    const s = m.acoesSaida;
    expect((await n.lerAlcanceDaRegra(null, formulario({ id: '2' }))).ok).toBe(true);
    expect((await n.definirAlcanceDaRegra(null, formulario({ id: '2', atualizadoEm: V, prioridades: ['P1', 'P2'], donoServico: 'on' }))).ok).toBe(true);
    expect(ultimaRpc('definir_alcance_regra_notificacao')).toMatchObject({ p_condicoes: { prioridades: ['P1', 'P2'] }, p_dono_servico: true });
    expect((await n.enviarTesteDoModelo(null, formulario({ id: '3' }))).ok).toBe(true);
    expect((await n.reenviarEnvio(null, formulario({ id: '11' }))).ok).toBe(true);
    expect((await n.lerCanaisComProblema(null, formulario({}))).ok).toBe(true);
    expect((await s.lerGruposDoWebhook(null, formulario({ id: '7' }))).ok).toBe(true);
    expect((await s.definirGruposDoWebhook(null, formulario({ id: '7', atualizadoEm: V, grupos: '4' }))).ok).toBe(true);
    expect((await s.enviarEventoDeTesteDoWebhook(null, formulario({ id: '7' }))).ok).toBe(true);
    expect(await n.definirAlcanceDaRegra(null, formulario({ id: '2', atualizadoEm: V, prioridades: 'P9' })))
      .toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { prioridades: E.prioridades } });
  });
  test('o auditor lê o canal com problema e nada mais; os outros papéis recebem 404', async () => {
    comPapeis(['auditor']);
    expect((await m.acoesNotificacoes.lerCanaisComProblema(null, formulario({}))).ok).toBe(true);
    await expect(m.acoesNotificacoes.reenviarEnvio(null, formulario({ id: '11' }))).rejects.toMatchObject({ tipo: 'notFound' });
    await expect(m.acoesSaida.enviarEventoDeTesteDoWebhook(null, formulario({ id: '7' }))).rejects.toMatchObject({ tipo: 'notFound' });
    comPapeis(['agente']);
    await expect(m.acoesNotificacoes.lerCanaisComProblema(null, formulario({}))).rejects.toMatchObject({ tipo: 'notFound' });
  });
});

describe('tique e envio (RF-Z03, RF-Z12)', () => {
  const T0 = Date.parse('2027-01-26T12:00:00Z');
  function cenario() {
    const relogio = { agora: T0 };
    const banco = criarFilasFalsas(relogio);
    const email = criarProvedorEmailFalso();
    const marcas: Array<[number, string]> = [];
    const dep: DependenciasTique = {
      filas: banco.filas, email, plano: 'pro', agora: () => new Date(relogio.agora), aleatorio: () => 0.5,
      log: { info: () => undefined, erro: () => undefined },
    };
    return { banco, email, dep, marcas };
  }

  test('etapa resumos_email: desligada sem o repositório; com ele, conta os resumos; erro só nela', async () => {
    const { dep } = cenario();
    expect(await m.tique.executarTique(dep)).toMatchObject({ status: 'ok', etapas: { resumos_email: { resultado: 'desligada' } } });
    const vistos: Date[] = [];
    dep.resumosEmail = { gerarResumosEmail: async (agora) => (vistos.push(agora), { resumos: 2, resumidas: 45, suprimidas: 1 }) };
    expect(await m.tique.executarTique(dep, { chaveExecucao: 'r-1' })).toMatchObject({
      status: 'ok', etapas: { resumos_email: { resultado: 'ok', resumos: 2, resumidas: 45, suprimidas: 1 } },
    });
    expect(vistos[0]!.getTime()).toBe(T0);
    dep.resumosEmail = { gerarResumosEmail: async () => { throw Object.assign(new Error('x'), { code: '57014' }); } };
    expect(await m.tique.executarTique(dep, { chaveExecucao: 'r-2' })).toMatchObject({
      status: 'parcial', etapas: { resumos_email: { resultado: 'erro', codigo: '57014' }, envios: { resultado: 'ok' } },
    });
  });

  test('falha definitiva de e-mail marca o canal; falha na marca não derruba o envio', async () => {
    const { banco, email, dep, marcas } = cenario();
    banco.eventos.push(eventoDeExemplo({ prioridade: 'P1' }));
    await m.despachar.despacharEventos(dep);
    email.programar({ tipo: 'falha', transitoria: false, codigo: 'resend:400:validation_error' });
    dep.problemas = { marcarCanalComProblema: async (id, codigo) => (marcas.push([id, codigo]), true) };
    expect(await m.enviar.enviarPendentes(dep)).toMatchObject({ dead_letter: 1, marcados: 1 });
    expect(marcas).toEqual([[banco.fila[0]!.id, 'resend:400:validation_error']]);

    banco.eventos.push(eventoDeExemplo({ prioridade: 'P1' }));
    await m.despachar.despacharEventos(dep);
    email.programar({ tipo: 'falha', transitoria: false, codigo: 'resend:400:validation_error' });
    dep.problemas = { marcarCanalComProblema: async () => { throw new Error('caiu'); } };
    const c = await m.enviar.enviarPendentes(dep);
    expect(c).toMatchObject({ dead_letter: 1, marcas_falhas: 1 });
    expect(c.marcados).toBeUndefined();

    banco.eventos.push(eventoDeExemplo({ prioridade: 'P1' }));
    await m.despachar.despacharEventos(dep);
    email.programar({ tipo: 'falha', transitoria: false, codigo: 'resend:400:validation_error' });
    dep.problemas = { marcarCanalComProblema: async () => false };
    const d = await m.enviar.enviarPendentes(dep);
    expect(d).toMatchObject({ dead_letter: 1 });
    expect(d.marcados).toBeUndefined();
  });

  test('falha do provedor ou da configuração não marca a pessoa (R0017-09)', async () => {
    const { banco, email, dep, marcas } = cenario();
    dep.problemas = { marcarCanalComProblema: async (id, codigo) => (marcas.push([id, codigo]), true) };
    for (const codigo of ['resend:401:validation_error', 'resend:403:validation_error', 'resend:200:sem_id', 'resend:422:missing_required_field']) {
      banco.eventos.push(eventoDeExemplo({ prioridade: 'P1' }));
      await m.despachar.despacharEventos(dep);
      email.programar({ tipo: 'falha', transitoria: false, codigo });
      const c = await m.enviar.enviarPendentes(dep);
      expect(c).toMatchObject({ dead_letter: 1, falhas_do_provedor: 1 });
      expect(c.marcados).toBeUndefined();
    }
    expect(marcas).toEqual([]);
  });

  test('o repositório chama as funções de privado e converte', async () => {
    const consultas: { texto: string; valores: unknown[] }[] = [];
    let resposta: unknown[] = [{ r: { resumos: '2', resumidas: 3, suprimidas: '0' } }];
    const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
      consultas.push({ texto: partes.join('$'), valores });
      return Promise.resolve(resposta);
    }) as unknown as ExecutorSql;
    const repo = m.filas.criarRepositorioResumos(sql);
    const agora = new Date('2027-01-26T12:00:00Z');
    expect(await repo.gerarResumosEmail(agora)).toEqual({ resumos: 2, resumidas: 3, suprimidas: 0 });
    expect(consultas[0]!.texto).toContain('privado.gerar_resumos_email');
    expect(consultas[0]!.valores).toEqual([agora.toISOString()]);
    resposta = [{ r: true }];
    expect(await repo.marcarCanalComProblema(5, 'x'.repeat(80))).toBe(true);
    expect(consultas[1]!.valores).toEqual([5, 'x'.repeat(60)]);
    resposta = [];
    expect(await repo.gerarResumosEmail(agora)).toEqual({ resumos: 0, resumidas: 0, suprimidas: 0 });
    expect(await repo.marcarCanalComProblema(5, 'x')).toBe(false);
  });
});
