// Leituras, registro completo e calendário das telas de mudança do
// atendimento, com o cliente do Supabase simulado (spec 0026, RF-MU37;
// Emenda do G1; CT-MU02, CT-MU05, CT-MU06 e CT-MU07).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, type ConfiguracaoFalsa } from './apoio/supabase-falso';
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { inicioDaSemana, lerData, meiaNoiteNoFuso, pedidoDoCalendario } from '@/lib/dominio/mudancas/calendario';
import {
  CHAVES_DA_MUDANCA_COMPLETA, dadosDaMudancaCompleta, EsquemaConferirJanela, EsquemaRegistrarMudancaCompleta,
  MENSAGENS_DA_MUDANCA_COMPLETA,
} from '@/lib/dominio/mudancas/entradas';
import { MENSAGENS_DE_MUDANCA as MM } from '@/lib/dominio/mudancas/mensagens';
import { MENSAGENS_DE_REGISTRO as MR } from '@/lib/dominio/registros/mensagens';

vi.mock('server-only', () => ({}));
const posCommit = vi.hoisted(() => ({ tarefas: [] as Array<() => Promise<void>> }));
vi.mock('next/server', () => ({ after: (fn: () => Promise<void>) => { posCommit.tarefas.push(fn); } }));
vi.mock('@/lib/casos-de-uso/jobs/dependencias', () => ({ dependenciasDosJobs: () => ({}) }));
vi.mock('@/lib/casos-de-uso/jobs/tique', () => ({ despacharAposCommit: async () => undefined }));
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
  casos: typeof import('@/lib/casos-de-uso/mudancas/atendimento');
  acoes: typeof import('@/app/_acoes/mudancas');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    casos: await import('@/lib/casos-de-uso/mudancas/atendimento'),
    acoes: await import('@/app/_acoes/mudancas'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const AGORA = new Date('2026-12-20T12:00:00Z');
const em = (horas: number) => new Date(AGORA.getTime() + horas * 3_600_000).toISOString();
const ok = (data: unknown) => ({ data, error: null });
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
type Respostas = Partial<Record<string, { data: unknown; error: unknown }>>;

function contexto(respostas: Respostas = {}, extra: ConfiguracaoFalsa = {}): ContextoRegistros {
  cliente = criarClienteFalso({
    ...extra,
    rpcPor: (nome) => (nome in respostas ? respostas[nome] : nome === 'minha_autorizacao' ? undefined : { data: null, error: null }),
  });
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => AGORA };
}
const argumentos = (nome: string) => chamadasDe(cliente, `rpc:${nome}`)[0]?.[0] as Record<string, unknown>;

/** A linha de public.mudancas como to_jsonb(m) devolve, com uma coluna que a tela não usa. */
const linha = (extra: Record<string, unknown> = {}) => ({
  id: 7, tipo: 'mudanca', tipo_mudanca: 'normal', risco: 'medio', pontuacao_risco: 7, risco_elevado: null,
  respostas_risco: { usuarios: 'ate_50' }, modelo_id: null, justificativa: 'Renovar', justificativa_risco: null,
  plano_implementacao: 'a', plano_teste: 'b', plano_reversao: 'c', tempo_reversao_minutos: 30, justificativa_sem_teste: null,
  justificativa_emergencia: null, justificativa_conflito: null, justificativa_fora_do_prazo: null, justificativa_inicio: null,
  janela_inicio: em(48), janela_fim: em(50), janela_aprovada_inicio: null, janela_aprovada_fim: null, excecao_congelamento: null,
  resultado: null, motivo_reversao: null, licoes: null, inicio_real: null, fim_real: null, revisao_pos_implementacao: null,
  grupo_cab_id: null, aviso_congelamento: null, ...extra,
});
const aprovacao = {
  id: 3, numero: 'APR0000003', conjunto: 1, nivel: 1, modo: 'todos', estado: 'pendente', tipo_aprovador: 'dono_servico',
  aprovador_id: '0b9e6c1e-1f2a-4c3d-8e4f-000000000009', aprovador_nome: 'Joana Prado', comentario: null, decidido_em: null,
  prazo_em: null, exige_justificativa: false, pode_decidir: true,
};
const cabecalho = {
  id: 7, numero: 'CHG0000007', titulo: 'Trocar certificado', descricao: null, estado: 'avaliacao', versao: 3, grupo_id: 1,
  responsavel_id: null, mudanca: linha(), servicos: [{ id: 4, nome: 'Rede', criticidade: 'alta', principal: true }], aprovacoes: [aprovacao],
};
const completa = (extra: Record<string, unknown> = {}) => ({
  visao: 'completa', ...cabecalho, solicitante_id: null, criado_em: em(-2), modelo: null,
  tarefas: [{ id: 9, numero: 'CTASK0000009', titulo: 'Preparar', estado: 'novo', versao: 1, fase: 'planejamento', grupo_id: 1, responsavel_id: null, pode_atender: true }],
  conflitos: [{ id: 8, numero: 'CHG0000008', titulo: 'Nobreak', estado: 'agendada', janela_inicio: null, janela_fim: null, sobreposicao_minutos: null }],
  conflitos_ocultos: 1, ...extra,
});

describe('leituras (CT-MU02)', () => {
  test('as três visões da CHG; nulo e recusa viram 404; chave a mais ou faltando lança', async () => {
    let c = contexto({ ler_mudanca_do_atendimento: ok(completa()) });
    const r = await m.casos.lerMudancaDoAtendimento(c, 7);
    expect(r.ok && r.valor.visao === 'completa' && r.valor.mudanca.janela_inicio).toEqual(new Date(em(48)));
    expect(r.ok && r.valor.visao === 'completa' && r.valor.conflitos_ocultos).toBe(1);
    c = contexto({ ler_mudanca_do_atendimento: ok({ visao: 'aprovador', ...cabecalho }) });
    expect((await m.casos.lerMudancaDoAtendimento(c, 7)).ok).toBe(true);
    c = contexto({ ler_mudanca_do_atendimento: ok({ visao: 'resumo', id: 7, numero: 'CHG0000007' }) });
    expect(await m.casos.lerMudancaDoAtendimento(c, 7)).toEqual({ ok: true, valor: { visao: 'resumo', id: 7, numero: 'CHG0000007' } });
    for (const resposta of [ok(null), erroDb('42501')]) {
      c = contexto({ ler_mudanca_do_atendimento: resposta });
      expect(recusa(await m.casos.lerMudancaDoAtendimento(c, 7))).toEqual(['nao_encontrado', MR.naoEncontrado]);
    }
    const faltando: Record<string, unknown> = completa();
    delete faltando.conflitos_ocultos;
    for (const errada of [completa({ extra: 1 }), faltando, { visao: 'resumo', id: 7, numero: 'CHG0000007', titulo: 'x' }, { visao: 'aprovador', ...cabecalho, tarefas: [] }]) {
      c = contexto({ ler_mudanca_do_atendimento: ok(errada) });
      await expect(m.casos.lerMudancaDoAtendimento(c, 7)).rejects.toBeInstanceOf(FalhaDeDependencia);
    }
  });

  test('a linha de mudancas ignora coluna nova da tabela; o resto é estrito', async () => {
    const c = contexto({ ler_mudanca_do_atendimento: ok(completa({ mudanca: linha({ coluna_nova: 'x' }) })) });
    expect((await m.casos.lerMudancaDoAtendimento(c, 7)).ok).toBe(true);
    const sem = contexto({ ler_mudanca_do_atendimento: ok(completa({ mudanca: { ...linha(), resultado: 'outro' } })) });
    await expect(m.casos.lerMudancaDoAtendimento(sem, 7)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('calendário e histórico: formato estrito; histórico sem leitura do interno é 404', async () => {
    const calendario = {
      mudancas: [{ id: 7, numero: 'CHG0000007', titulo: 'x', estado: 'agendada', variante: 'normal', grupo_id: 1, janela_inicio: em(1), janela_fim: em(2), servicos: [4], risco: null, conflito: null, conflito_oculto: null }],
      pares: [{ a: 7, b: 8 }], congelamentos: [],
    };
    let c = contexto({ calendario_de_mudancas_do_atendimento: ok(calendario) });
    const p = pedidoDoCalendario({ servico: '4', risco: 'alto' }, AGORA);
    const r = await m.casos.lerCalendarioDoAtendimento(c, p);
    expect(r.ok && r.valor.mudancas[0]?.janela_fim).toEqual(new Date(em(2)));
    expect(argumentos('calendario_de_mudancas_do_atendimento')).toEqual({
      p_de: p.de.toISOString(), p_ate: p.ate.toISOString(), p_filtros: { servicos: [4], riscos: ['alto'] },
    });
    c = contexto({ calendario_de_mudancas_do_atendimento: ok({ ...calendario, extra: [] }) });
    await expect(m.casos.lerCalendarioDoAtendimento(c, p)).rejects.toBeInstanceOf(FalhaDeDependencia);
    c = contexto({ calendario_de_mudancas_do_atendimento: erroDb('22023') });
    expect(recusa(await m.casos.lerCalendarioDoAtendimento(c, p))).toEqual(['entrada_invalida', MM.filtroDoCalendario]);

    const historico = {
      linhas: [{ id: 50, criado_em: em(-1), ator: null, tabela: 'mudancas', operacao: 'UPDATE', acao: null, registro: null, campos: [{ campo: 'risco', antes: 'baixo', depois: 'alto' }] }],
      proximo_cursor: null,
    };
    c = contexto({ ler_historico_de_mudanca: ok(historico) });
    expect((await m.casos.lerHistoricoDeMudanca(c, 7, null)).ok).toBe(true);
    expect(argumentos('ler_historico_de_mudanca')).toEqual({ p_tarefa_id: 7, p_cursor: null });
    c = contexto({ ler_historico_de_mudanca: ok({ ...historico, linhas: [{ ...historico.linhas[0], ip: '1' }] }) });
    await expect(m.casos.lerHistoricoDeMudanca(c, 7, null)).rejects.toBeInstanceOf(FalhaDeDependencia);
    c = contexto({ ler_historico_de_mudanca: erroDb('42501') });
    expect(recusa(await m.casos.lerHistoricoDeMudanca(c, 7, null))).toEqual(['nao_encontrado', MR.naoEncontrado]);
  });
});

describe('registro completo (CT-MU05)', () => {
  test('a lista de chaves é a mesma da migração', () => {
    const sql = readFileSync(join(process.cwd(), 'supabase/migrations/20261228100100_cria_registro_completo_de_mudanca.sql'), 'utf8');
    const trecho = /where k\.chave not in \(([\s\S]*?)\)\) then/.exec(sql)?.[1] ?? '';
    const chaves = [...trecho.matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
    expect(chaves).toEqual([...CHAVES_DA_MUDANCA_COMPLETA]);
  });

  test('p_dados só com as chaves da lista e só as preenchidas; p_enviar só na emergencial', async () => {
    const e = EsquemaRegistrarMudancaCompleta.parse({
      variante: 'normal', titulo: 'Trocar certificado', grupoId: '1', servicoId: '4', descricao: '', planoTeste: 'Teste',
      janelaInicio: em(48), janelaFim: em(50), servicosAfetados: '5,6', usuarios: 'menos_de_50', indisponibilidade: 'true',
      historico: 'sucesso', reversao: 'testada', incidente: ' inc0000012 ', justificativaConflito: '',
    });
    const dados = dadosDaMudancaCompleta(e);
    expect(Object.keys(dados).every((k) => (CHAVES_DA_MUDANCA_COMPLETA as readonly string[]).includes(k))).toBe(true);
    expect(dados).toEqual({
      variante: 'normal', titulo: 'Trocar certificado', grupo_id: 1, servico_id: 4, plano_teste: 'Teste',
      janela_inicio: em(48), janela_fim: em(50), servicos_afetados: [5, 6], incidente: 'INC0000012',
      respostas_risco: { usuarios: 'menos_de_50', indisponibilidade: true, historico: 'sucesso', reversao: 'testada' },
    });
    const c = contexto({ registrar_mudanca_completa: ok({ id: 7, numero: 'CHG0000007', estado: 'rascunho', versao: 2 }) });
    expect(await m.casos.registrarMudancaCompleta(c, e)).toEqual({ ok: true, valor: { id: 7, numero: 'CHG0000007', estado: 'rascunho', versao: 2 } });
    expect(argumentos('registrar_mudanca_completa')).toEqual({ p_dados: dados, p_enviar: false, p_id_correlacao: CORRELACAO });

    const normal = EsquemaRegistrarMudancaCompleta.safeParse({ variante: 'normal', titulo: 'Trocar certificado', grupoId: '1', enviar: 'true' });
    expect(normal.success ? [] : normal.error.issues.map((i) => i.message)).toEqual([MENSAGENS_DA_MUDANCA_COMPLETA.enviar]);
    const emergencial = EsquemaRegistrarMudancaCompleta.parse({ variante: 'emergencial', titulo: 'Corrigir falha', grupoId: '1', enviar: 'true' });
    contexto({ registrar_mudanca_completa: ok({ id: 8, estado: 'aguardando_aprovacao', versao: 4 }) });
    await m.casos.registrarMudancaCompleta({ dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => AGORA }, emergencial);
    expect(argumentos('registrar_mudanca_completa')).toMatchObject({ p_enviar: true });
  });

  test('entrada: número de INC e PRB, padrão com modelo, questionário inteiro', () => {
    const base = { variante: 'normal', titulo: 'Trocar certificado', grupoId: '1' };
    const mensagens = (campos: Record<string, string>) => {
      const r = EsquemaRegistrarMudancaCompleta.safeParse({ ...base, ...campos });
      return r.success ? [] : r.error.issues.map((i) => i.message);
    };
    expect(mensagens({ incidente: 'PRB0000001' })).toEqual([MENSAGENS_DA_MUDANCA_COMPLETA.incidente]);
    expect(mensagens({ problema: 'PRB12' })).toEqual([MENSAGENS_DA_MUDANCA_COMPLETA.problema]);
    expect(mensagens({ variante: 'padrao' })).toHaveLength(1);
    expect(mensagens({ usuarios: 'menos_de_50' })).toHaveLength(1);
    expect(mensagens({ janelaInicio: em(0), janelaFim: em(73) })).toEqual([MM.janelaLonga]);
  });

  test('cada SQLSTATE vira a mensagem do domínio; a do banco nunca sai', async () => {
    const e = EsquemaRegistrarMudancaCompleta.parse({ variante: 'normal', titulo: 'Trocar certificado', grupoId: '1' });
    const casos: [string, string[]][] = [
      ['42501', ['sem_permissao', MM.semPermissao]], ['P0002', ['nao_encontrado', MM.vinculoNaoEncontrado]],
      ['22023', ['entrada_invalida', MM.entradaInvalida]], ['23514', ['regra_violada', MM.regraViolada]],
      ['40001', ['conflito_de_versao', MM.conflitoDeVersao]],
    ];
    for (const [codigo, esperado] of casos) {
      const c = contexto({ registrar_mudanca_completa: erroDb(codigo) });
      expect(recusa(await m.casos.registrarMudancaCompleta(c, e))).toEqual(esperado);
    }
    const c = contexto({ registrar_mudanca_completa: erroDb('XX000') });
    await expect(m.casos.registrarMudancaCompleta(c, e)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('conferência da janela (CT-MU06)', () => {
  const conferencia = { conflitos: [], conflitos_ocultos: 2, congelamentos: [{ id: 1, nome: 'Fim de ano', inicio: em(0), fim: em(9) }], excecao: false };

  test('traduz 54000, 55P03 e 25000; chama a RPC uma vez por pedido, sem limite próprio', async () => {
    const e = EsquemaConferirJanela.parse({ servicos: [4, 5], inicio: em(1), fim: em(3) });
    let c = contexto({ conferir_janela_de_mudanca: ok(conferencia) });
    const r = await m.casos.conferirJanela(c, e);
    expect(r.ok && r.valor.conflitos_ocultos).toBe(2);
    expect(argumentos('conferir_janela_de_mudanca')).toEqual({ p_servicos: [4, 5], p_inicio: em(1), p_fim: em(3), p_mudanca_id: null });
    const casos: [string, string[]][] = [
      ['54000', ['limite_de_taxa', MM.limiteDaConferencia]], ['55P03', ['limite_de_taxa', MM.conferenciaIndisponivel]],
      ['25000', ['limite_de_taxa', MM.conferenciaIndisponivel]], ['42501', ['sem_permissao', MM.semPermissao]],
    ];
    for (const [codigo, esperado] of casos) {
      c = contexto({ conferir_janela_de_mudanca: erroDb(codigo) });
      expect(recusa(await m.casos.conferirJanela(c, e))).toEqual(esperado);
    }
    c = contexto({ conferir_janela_de_mudanca: ok({ ...conferencia, excecao: null }) });
    await expect(m.casos.conferirJanela(c, e)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const fonte = readFileSync(join(process.cwd(), 'lib/casos-de-uso/mudancas/atendimento.ts'), 'utf8');
    expect(fonte).not.toMatch(/limitador|limite\.ts/);
  });

  test('entrada: de 1 a 21 serviços, janela de até 72 horas', () => {
    const servicos = Array.from({ length: 22 }, (_, i) => i + 1);
    expect(EsquemaConferirJanela.safeParse({ servicos: servicos.slice(0, 21), inicio: em(0), fim: em(72) }).success).toBe(true);
    expect(EsquemaConferirJanela.safeParse({ servicos, inicio: em(0), fim: em(1) }).success).toBe(false);
    expect(EsquemaConferirJanela.safeParse({ servicos: [], inicio: em(0), fim: em(1) }).success).toBe(false);
    expect(EsquemaConferirJanela.safeParse({ servicos: [1], inicio: em(0), fim: em(73) }).success).toBe(false);
    expect(EsquemaConferirJanela.safeParse({ servicos: [1], inicio: em(2), fim: em(1) }).success).toBe(false);
  });

  test('a ação exige papel de atendimento, valida e registra a falha do banco no log', async () => {
    contexto();
    await expect(m.acoes.conferirJanela({ servicos: [1], inicio: em(0), fim: em(1) })).rejects.toMatchObject({ tipo: 'forbidden' });
    contexto({}, { linha: { papeis: ['agente'] } });
    expect(await m.acoes.conferirJanela({ servicos: [], inicio: em(0), fim: em(1) })).toMatchObject({ ok: false, codigo: 'entrada_invalida' });
    expect(chamadasDe(cliente, 'rpc:conferir_janela_de_mudanca')).toHaveLength(0);
    contexto({ conferir_janela_de_mudanca: erroDb('54000') }, { linha: { papeis: ['agente'] } });
    expect(await m.acoes.conferirJanela({ servicos: [1], inicio: em(0), fim: em(1) })).toEqual({ ok: false, codigo: 'limite_de_taxa', mensagem: MM.limiteDaConferencia });
    contexto({ conferir_janela_de_mudanca: erroDb('XX000') }, { linha: { papeis: ['agente'] } });
    expect(await m.acoes.conferirJanela({ servicos: [1], inicio: em(0), fim: em(1) })).toMatchObject({ ok: false, codigo: 'falha_de_dependencia' });
    expect(saidaDeLog.join('\n')).toContain('mudancas.conferir_janela');
  });

  test('a ação de registro completo exige papel e despacha o registro gravado', async () => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ variante: 'normal', titulo: 'Trocar certificado', grupoId: '1' })) f.set(k, v);
    contexto();
    await expect(m.acoes.registrarMudancaCompleta(null, f)).rejects.toMatchObject({ tipo: 'forbidden' });
    posCommit.tarefas.length = 0;
    contexto({ registrar_mudanca_completa: ok({ id: 7, numero: 'CHG0000007', estado: 'rascunho', versao: 2 }) }, { linha: { papeis: ['agente'] } });
    expect(await m.acoes.registrarMudancaCompleta(null, f)).toEqual({ ok: true, valor: { id: 7, numero: 'CHG0000007', estado: 'rascunho', versao: 2 } });
    expect(posCommit.tarefas).toHaveLength(1);
  });
});

describe('pedido do calendário (CT-MU07)', () => {
  const DIA = 86_400_000;

  test('de inválido cai na segunda-feira da semana atual, no fuso', () => {
    // 2026-12-20 é domingo; a semana começa na segunda 14/12, 00:00 em São Paulo (03:00 UTC).
    expect(inicioDaSemana(AGORA).toISOString()).toBe('2026-12-14T03:00:00.000Z');
    for (const de of [undefined, 'x', '2026-02-30', '2026-13-01', '26-12-01']) {
      const p = pedidoDoCalendario({ de }, AGORA);
      expect(p.de.toISOString()).toBe('2026-12-14T03:00:00.000Z');
      expect(p.ate.getTime() - p.de.getTime()).toBe(7 * DIA);
    }
    expect(lerData('2026-12-07')?.toISOString()).toBe('2026-12-07T03:00:00.000Z');
    expect(meiaNoiteNoFuso(2026, 1, 1, 'UTC').toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  test('intervalo de até 92 dias; além disso ou invertido, sete dias', () => {
    expect(pedidoDoCalendario({ de: '2026-12-01', ate: '2027-03-03' }, AGORA).ate.toISOString()).toBe('2027-03-03T03:00:00.000Z');
    expect(pedidoDoCalendario({ de: '2026-12-01', ate: '2027-03-04' }, AGORA).ate.toISOString()).toBe('2026-12-08T03:00:00.000Z');
    expect(pedidoDoCalendario({ de: '2026-12-01', ate: '2026-11-30' }, AGORA).ate.toISOString()).toBe('2026-12-08T03:00:00.000Z');
  });

  test('filtros de lista fechada: fora da lista e parâmetro desconhecido são ignorados', () => {
    const p = pedidoDoCalendario({
      servico: ['3,4', '4', '0', '-1', 'x'], grupo: '9', tipo: 'normal,qualquer', risco: ['alto', 'critico'],
      estado: 'agendada,fechada,apagada', visao: 'lista', outro: '1',
    }, AGORA);
    expect(p.visao).toBe('lista');
    expect(p.filtros).toEqual({ servicos: [3, 4], grupos: [9], tipos: ['normal'], riscos: ['alto'], estados: ['agendada', 'fechada'] });
    expect(pedidoDoCalendario({ visao: 'grade' }, AGORA)).toMatchObject({ visao: 'semana', filtros: {} });
    const muitos = pedidoDoCalendario({ servico: Array.from({ length: 60 }, (_, i) => String(i + 1)) }, AGORA);
    expect(muitos.filtros.servicos).toHaveLength(50);
  });
});
