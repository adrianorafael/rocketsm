// Spec 0034, entrega A: CT-AD07 (identificação nas duas portas e tradução dos
// erros), CT-AD08 (esquemas estritos), as leituras das TELAS-201 e 236 e
// CT-AD03 (telas sem loading.tsx, guarda antes dos parâmetros).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO } from './apoio/supabase-falso';
import casos from '../fixtures/identificacao-casos.json';
import type { ContextoConfiguracao } from '@/lib/casos-de-uso/administracao/configuracao';
import {
  conferirIdentificacao, MENSAGENS_DA_IDENTIFICACAO as MI,
} from '@/lib/dominio/configuracao/identificacao';
import { MENSAGENS_DO_GO_LIVE as G, TEXTOS_DO_GO_LIVE } from '@/lib/dominio/configuracao/tela-go-live';
import { ITENS_AUTOMATICOS, ITENS_MANUAIS } from '@/lib/dominio/configuracao/tipos';
import {
  abaDe, MENSAGENS_DA_PRIVACIDADE as MP, pedeAnonimizacao, reducaoDePrazo, rotuloDoEstado, rotuloDoTipo, textoDoPrazo,
} from '@/lib/dominio/lgpd/tela';
import { EsquemaIdentificacao } from '@/lib/dominio/configuracao/entradas';

vi.mock('server-only', () => ({}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  configuracao: typeof import('@/lib/casos-de-uso/administracao/configuracao');
  operacao: typeof import('@/lib/casos-de-uso/administracao/operacao');
};
let m: Modulos;
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  m = {
    dados: await import('@/lib/dados'),
    configuracao: await import('@/lib/casos-de-uso/administracao/configuracao'),
    operacao: await import('@/lib/casos-de-uso/administracao/operacao'),
  };
});

const ok = (data: unknown) => ({ data, error: null });
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco' } });
type Resposta = { data: unknown; error: unknown };

const IDENTIFICACAO = { nome_empresa: 'Aurora', dpo_nome: null, dpo_email: null, atualizado_em: 'T1' };
const CHECKLIST = { itens: [{ item: 'nome_da_empresa', tipo: 'automatico', ok: true }], concluivel: false, confirmacoes: [], concluido_em: null };
const PARAMETROS = { parametros: [], fuso: 'America/Manaus', idioma: 'pt-BR', atualizado_em: 'x' };
const REGRA = {
  id: 1, nome: 'R', tipo_registro: null, evento: 'e', destinatarios: [], canais: [], ativo: true,
  desativada_em: null, desativada_por: null, atualizado_em: 'x',
};
const POLITICA = {
  categoria: 'auditoria', descricao: 'Trilha', acao: 'sinalizar', unidade: 'anos', prazo: 5, minimo: 1, maximo: 20, ativo: true,
};
const FINALIDADE = { codigo: 'x', finalidade: 'F', base_legal_proposta: 'P', base_legal: null, confirmada_em: null };
const PEDIDO = {
  id: 1, titular_id: null, titular: null, tipo: 'correcao', estado: 'recebida', campos: null, justificativa: null,
  prazo_em: '2026-12-30T00:00:00Z', criado_em: '2026-12-15T00:00:00Z', atrasado: false,
};

const DEFINICAO = {
  id: 1, nome: 'INC P1', tipo_registro: 'incidente', nivel: 'registro', metrica: 'resolucao', prioridade: 'P1',
  item_catalogo_id: null, duracao_minutos: 240, calendario_id: 1, estados_pausa: [], alerta_percentuais: [75],
  padrao_itil: true, reatribuir_coordenador: false, ativo: true, atualizado_em: '2026-12-15T00:00:00Z',
  relogios_em_curso: 0, tem_relogios: false,
};
const SLA = { fuso_padrao: 'America/Manaus', definicoes: [DEFINICAO, { ...DEFINICAO, id: 2, ativo: false }], calendarios: [] };

function contexto(rpcs: Record<string, Resposta> = {}, tabelas: Record<string, Resposta> = {}): ContextoConfiguracao {
  const padrao: Record<string, Resposta> = {
    ler_checklist_go_live: ok(CHECKLIST), ler_identificacao_da_instalacao: ok(IDENTIFICACAO), ler_parametros: ok(PARAMETROS),
    ler_regras_notificacao: ok([REGRA, { ...REGRA, id: 2, ativo: false }]), fila_pedidos_titular: ok([PEDIDO]),
    salvar_identificacao_da_instalacao: ok(IDENTIFICACAO), ler_sla_da_administracao: ok(SLA),
  };
  cliente = criarClienteFalso({
    rpcPor: (nome) => rpcs[nome] ?? padrao[nome],
    tabelaPor: (op) => tabelas[op.tabela] ?? ok(op.tabela === 'politicas_retencao' ? [POLITICA] : [FINALIDADE]),
  });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000009',
    agora: () => new Date('2026-12-26T12:00:00Z'), usuarioId: USUARIO, papeis: ['administrador'],
    permiteDemo: false, cifrar: () => { throw new Error('não se usa'); }, conferirDestino: async () => ({ ok: true }),
  };
}

describe('CT-AD07 identificação', () => {
  test.each(casos)('$caso', (c) => {
    const r = conferirIdentificacao({ nomeEmpresa: c.nome_empresa, dpoNome: c.dpo_nome, dpoEmail: c.dpo_email });
    expect(r.ok).toBe(c.valido);
  });

  test('apara só espaços e devolve o encarregado vazio como nulo', () => {
    expect(conferirIdentificacao({ nomeEmpresa: ' Aurora ', dpoNome: '  ', dpoEmail: '' })).toEqual({
      ok: true, valor: { nomeEmpresa: 'Aurora', dpoNome: null, dpoEmail: null },
    });
  });

  const entrada = { nomeEmpresa: 'Aurora', dpoNome: '', dpoEmail: '', atualizadoEm: 'T1' };

  test('grava o conferido com a trava', async () => {
    const r = await m.configuracao.salvarIdentificacao(contexto(), entrada);
    expect(r.ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:salvar_identificacao_da_instalacao')).toEqual([[expect.objectContaining({
      p_nome_empresa: 'Aurora', p_dpo_nome: null, p_dpo_email: null, p_atualizado_em: 'T1',
    })]]);
  });

  test('formato recusado não vai ao banco', async () => {
    const r = await m.configuracao.salvarIdentificacao(contexto(), { ...entrada, nomeEmpresa: ' ' });
    expect(r.ok ? null : r.erro.message).toBe(MI.nomeEmpresa);
    expect(chamadasDe(cliente, 'rpc:salvar_identificacao_da_instalacao')).toHaveLength(0);
  });

  test.each([['40001', 'conflito_de_versao'], ['22023', 'entrada_invalida'], ['42501', 'sem_permissao'], ['23514', 'regra_violada']])(
    'o banco recusa com %s', async (sqlstate, codigo) => {
      const r = await m.configuracao.salvarIdentificacao(contexto({ salvar_identificacao_da_instalacao: erroDb(sqlstate) }), entrada);
      expect(r.ok ? null : r.erro.codigo).toBe(codigo);
    },
  );

  test('o texto de apagar o encarregado depois do go-live', async () => {
    const r = await m.configuracao.salvarIdentificacao(contexto({ salvar_identificacao_da_instalacao: erroDb('23514') }), entrada);
    expect(r.ok ? null : r.erro.message).toBe(MI.naoSeApaga);
  });

  test('a entrada da ação exige os quatro campos', () => {
    expect(EsquemaIdentificacao.safeParse(entrada).success).toBe(true);
    expect(EsquemaIdentificacao.safeParse({ ...entrada, atualizadoEm: '' }).success).toBe(false);
  });
});

describe('CT-AD08 leituras das telas, com esquema estrito', () => {
  test('o go-live traz o checklist, a identificação, o fuso e as regras ativas', async () => {
    const r = await m.operacao.lerPaginaDoGoLive(contexto(), false);
    expect(r.ok && r.valor).toMatchObject({ fuso: 'America/Manaus', regrasAtivas: 1, slasAtivos: 1, identificacao: IDENTIFICACAO });
  });

  test('PEND-607: sem definição de SLA ativa, zero; sem leitura, nulo; o go-live segue', async () => {
    const r = await m.operacao.lerPaginaDoGoLive(contexto({ ler_sla_da_administracao: ok({ ...SLA, definicoes: [{ ...DEFINICAO, ativo: false }] }) }), false);
    expect(r.ok && r.valor.slasAtivos).toBe(0);
    const s = await m.operacao.lerPaginaDoGoLive(contexto({ ler_sla_da_administracao: erroDb('42501') }), false);
    expect(s.ok && s.valor.slasAtivos).toBeNull();
  });

  test('sem parâmetros nem regras legíveis: fuso de reserva e regras nulas', async () => {
    const r = await m.operacao.lerPaginaDoGoLive(contexto({ ler_parametros: erroDb('XX000'), ler_regras_notificacao: erroDb('42501') }), false);
    expect(r.ok && [r.valor.fuso, r.valor.regrasAtivas]).toEqual(['America/Sao_Paulo', null]);
    const s = await m.operacao.lerPaginaDoGoLive(contexto({ ler_regras_notificacao: erroDb('XX000') }), false);
    expect(s.ok && s.valor.regrasAtivas).toBeNull();
  });

  test('a recusa do checklist ou da identificação sobe', async () => {
    const a = await m.operacao.lerPaginaDoGoLive(contexto({ ler_checklist_go_live: erroDb('42501') }), false);
    const b = await m.operacao.lerPaginaDoGoLive(contexto({ ler_identificacao_da_instalacao: erroDb('42501') }), false);
    expect([a.ok, b.ok]).toEqual([false, false]);
  });

  test('cada aba lê só o seu', async () => {
    const p = await m.operacao.lerPaginaDePrivacidade(contexto(), 'pedidos');
    expect(p.ok && p.valor.aba === 'pedidos' && p.valor.pedidos).toHaveLength(1);
    expect(chamadasDe(cliente, 'from:politicas_retencao')).toHaveLength(0);
    const r = await m.operacao.lerPaginaDePrivacidade(contexto(), 'retencao');
    expect(r.ok && r.valor.aba === 'retencao' && [r.valor.politicas.length, r.valor.finalidades.length]).toEqual([1, 1]);
    const e = await m.operacao.lerPaginaDePrivacidade(contexto(), 'encarregado');
    expect(e.ok && e.valor.aba).toBe('encarregado');
  });

  test('as recusas de cada aba sobem', async () => {
    const r = await Promise.all([
      m.operacao.lerPaginaDePrivacidade(contexto({ fila_pedidos_titular: erroDb('42501') }), 'pedidos'),
      m.operacao.lerPaginaDePrivacidade(contexto({}, { politicas_retencao: erroDb('42501') }), 'retencao'),
      m.operacao.lerPaginaDePrivacidade(contexto({}, { finalidades_tratamento: erroDb('42501') }), 'retencao'),
      m.operacao.lerPaginaDePrivacidade(contexto({ ler_identificacao_da_instalacao: erroDb('42501') }), 'encarregado'),
    ]);
    expect(r.map((x) => x.ok)).toEqual([false, false, false, false]);
  });

  test('as bases legais não pedem quem confirmou', async () => {
    await m.operacao.lerPaginaDePrivacidade(contexto(), 'retencao');
    const [[op]] = chamadasDe(cliente, 'from:finalidades_tratamento') as [[{ colunas: string }]];
    expect(op.colunas).not.toContain('confirmada_por');
  });

  test.each([
    ['ler_identificacao_da_instalacao', { ...IDENTIFICACAO, extra: 1 }, 'encarregado'],
  ] as const)('chave a mais em %s vira falha', async (rpc, valor, aba) => {
    await expect(m.operacao.lerPaginaDePrivacidade(contexto({ [rpc]: ok(valor) }), aba)).rejects.toThrow();
  });

  test('chave a mais nas tabelas vira falha', async () => {
    await expect(m.operacao.lerPaginaDePrivacidade(contexto({}, { finalidades_tratamento: ok([{ ...FINALIDADE, confirmada_por: 'x' }]) }), 'retencao'))
      .rejects.toThrow();
    await expect(m.operacao.lerPaginaDePrivacidade(contexto({}, { politicas_retencao: ok([{ ...POLITICA, extra: 1 }]) }), 'retencao'))
      .rejects.toThrow();
  });
});

describe('textos das telas', () => {
  test('cada um dos treze itens tem rótulo e como resolver', () => {
    const todos = [...ITENS_AUTOMATICOS, ...ITENS_MANUAIS];
    expect(Object.keys(TEXTOS_DO_GO_LIVE).sort()).toEqual([...todos].sort());
    for (const i of todos) expect(TEXTOS_DO_GO_LIVE[i].comoResolver.length).toBeGreaterThan(10);
  });

  test('o go-live conta e avisa', () => {
    expect(G.concluidos(3, 13)).toBe('3 de 13 concluídos');
    expect(G.pendencias(1)).toContain('Falta 1');
    expect(G.pendencias(2)).toContain('Faltam 2');
    expect(G.emProducao('01/01')).toContain('01/01');
    expect(G.confirmado('Ana', '01/01')).toContain('Ana');
  });

  test('privacidade: abas, rótulos, prazos', () => {
    expect([abaDe(undefined), abaDe('retencao'), abaDe(['encarregado']), abaDe('x')]).toEqual(['pedidos', 'retencao', 'encarregado', 'pedidos']);
    expect([rotuloDoTipo('correcao'), rotuloDoTipo('novo'), rotuloDoEstado('em_analise'), rotuloDoEstado('outro')])
      .toEqual(['Correção', 'novo', 'Em análise', 'outro']);
    expect([pedeAnonimizacao('eliminacao'), pedeAnonimizacao('anonimizacao'), pedeAnonimizacao('correcao')]).toEqual([true, true, false]);
    expect([reducaoDePrazo(5, 4), reducaoDePrazo(5, 5), reducaoDePrazo(5, Number.NaN)]).toEqual([true, false, false]);
    expect([textoDoPrazo(1, 'anos'), textoDoPrazo(2, 'dias'), textoDoPrazo(1, 'dias')]).toEqual(['1 ano', '2 dias', '1 dia']);
    expect(MP.reducao('5 anos', '4 anos')).toContain('apagado ou anonimizado no próximo ciclo');
    expect(MP.registrosAbertos('INC1')).toContain('INC1');
    expect(MP.confirmadaEm('01/01')).toContain('01/01');
  });
});

// A CSP recusa `eval`, e o Zod testa `Function("")` ao carregar: componente cliente não importa valor de módulo com Zod.
describe('componentes das telas sem Zod', () => {
  test.each(['lib/dominio/lgpd/tela.ts', 'lib/dominio/lgpd/limites.ts', 'lib/dominio/configuracao/tela-go-live.ts',
    'lib/dominio/configuracao/identificacao.ts', 'lib/dominio/configuracao/tipos.ts'])('%s', (arquivo) => {
    const texto = readFileSync(join(__dirname, '..', '..', arquivo), 'utf8');
    expect(texto).not.toMatch(/from 'zod'|from '\.\/titular'/);
  });
});

describe('CT-AD03 as duas páginas', () => {
  const raiz = join(__dirname, '..', '..', 'app', 'administracao');
  test.each(['checklist-de-go-live', 'privacidade-e-retencao'])('%s: guarda antes de tudo e sem loading.tsx', (pasta) => {
    expect(readdirSync(join(raiz, pasta))).toEqual(['page.tsx']);
    const texto = readFileSync(join(raiz, pasta, 'page.tsx'), 'utf8');
    const corpo = texto.slice(texto.indexOf('export default'));
    expect(corpo.indexOf('sessaoDaAdministracao()')).toBeGreaterThan(0);
    for (const depois of ['searchParams)', 'lerPagina']) {
      const i = corpo.indexOf(depois);
      if (i >= 0) expect(i).toBeGreaterThan(corpo.indexOf('sessaoDaAdministracao()'));
    }
  });
});
