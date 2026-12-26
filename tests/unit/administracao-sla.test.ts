// Spec 0033, parte 3 (TELA-218 a TELA-220): CT-PS01 a CT-PS07. O cliente
// do Supabase é simulado; as telas são conferidas pela fonte.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO } from './apoio/supabase-falso';
import { EsquemaSalvarCalendario, EsquemaSalvarDefinicaoSla } from '@/lib/dominio/configuracao/entradas';
import {
  dataValida, faixasValidas, fusoConhecido, juntarFeriados, lerCsvDeFeriados, metaNoFormulario, minutosDaMeta, textoDaMeta,
  MENSAGENS_DO_SLA, nivelDoTipo, vencimentoDeExemplo,
} from '@/lib/dominio/configuracao/sla';
import { SECOES_DA_ADMINISTRACAO } from '@/components/administracao/secoes';
import { rota } from '@/lib/rotas';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: () => { throw new Error('redirect'); },
  forbidden: () => { throw new Error('forbidden'); },
  notFound: () => { throw new Error('notFound'); },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }),
}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

let dados: typeof import('@/lib/dados');
let acoes: typeof import('@/app/_acoes/configuracao');
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  dados = await import('@/lib/dados');
  acoes = await import('@/app/_acoes/configuracao');
});

const V = '2026-12-11T10:00:00.123456+00:00';
const ok = (data: unknown) => ({ data, error: null });
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco' } });

describe('CT-PS01 meta', () => {
  test('texto da meta', () => {
    expect(textoDaMeta(480, false)).toBe('8 h úteis');
    expect(textoDaMeta(240, true)).toBe('4 h corridas');
    expect(textoDaMeta(15, true)).toBe('15 min corridos');
    expect(textoDaMeta(90, false)).toBe('1 h 30 min úteis');
  });
  test('minutos e volta ao formulário', () => {
    expect(minutosDaMeta(8, 'horas')).toBe(480);
    expect(minutosDaMeta(2, 'dias')).toBe(2880);
    expect(minutosDaMeta(0, 'minutos')).toBeNull();
    expect(minutosDaMeta(1.5, 'horas')).toBeNull();
    expect(minutosDaMeta(366, 'dias')).toBeNull();
    expect(metaNoFormulario(2880)).toEqual({ numero: 2, unidade: 'dias' });
    expect(metaNoFormulario(480)).toEqual({ numero: 8, unidade: 'horas' });
    expect(metaNoFormulario(90)).toEqual({ numero: 90, unidade: 'minutos' });
  });
});

describe('CT-PS02 CSV de feriados', () => {
  test('lê com cabeçalho, BOM, CRLF e linhas vazias', () => {
    const r = lerCsvDeFeriados('\uFEFFdata;nome\r\n2027-01-01;Confraternização\r\n\r\n2027-04-21;Tiradentes;extra\r\n');
    expect(r).toEqual({ ok: true, feriados: [{ data: '2027-01-01', nome: 'Confraternização' }, { data: '2027-04-21', nome: 'Tiradentes;extra' }] });
  });
  test('recusa com a linha', () => {
    expect(lerCsvDeFeriados('2027-02-30;Nada')).toEqual({ ok: false, linha: 1, motivo: 'data inválida' });
    expect(lerCsvDeFeriados('2027-01-01;A\n2027-01-01;B')).toEqual({ ok: false, linha: 2, motivo: 'data repetida' });
    expect(lerCsvDeFeriados('2027-01-01;')).toEqual({ ok: false, linha: 1, motivo: 'nome inválido' });
    expect(lerCsvDeFeriados('2027-01-01;a\u202eb')).toMatchObject({ ok: false, motivo: 'nome inválido' });
    const muitas = Array.from({ length: 201 }, (_, i) => `2027-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')};F${i}`);
    expect(lerCsvDeFeriados(muitas.join('\n'))).toMatchObject({ ok: false, linha: 201 });
  });
  test('a data importada troca o nome da existente', () => {
    expect(juntarFeriados([{ data: '2027-01-01', nome: 'A' }, { data: '2026-12-25', nome: 'Natal' }], [{ data: '2027-01-01', nome: 'B' }]))
      .toEqual([{ data: '2026-12-25', nome: 'Natal' }, { data: '2027-01-01', nome: 'B' }]);
  });
  test('datas e fusos', () => {
    expect(dataValida('2028-02-29')).toBe(true);
    expect(dataValida('2027-02-29')).toBe(false);
    expect(fusoConhecido('America/Sao_Paulo')).toBe(true);
    expect(fusoConhecido('UTC')).toBe(true);
    expect(fusoConhecido('Marte/Olimpo')).toBe(false);
    expect(fusoConhecido('America/../etc')).toBe(false);
  });
});

describe('CT-PS03 entradas e tradução', () => {
  const definicao = {
    nome: 'INC P2', tipo: 'incidente', metrica: 'resolucao', prioridade: 'P2', numero: '8', unidade: 'horas', calendarioId: '3',
    pausaEmEspera: 'true', alertas: '50, 75', reatribuir: '', ativo: 'true',
  };
  test('definição', () => {
    const r = EsquemaSalvarDefinicaoSla.safeParse(definicao);
    expect(r.success && r.data).toMatchObject({ id: null, minutos: 480, prioridade: 'P2', alertas: [50, 75], pausaEmEspera: true, reatribuir: false });
    expect(EsquemaSalvarDefinicaoSla.safeParse({ ...definicao, prioridade: '' }).data?.prioridade).toBeNull();
    expect(EsquemaSalvarDefinicaoSla.safeParse({ ...definicao, alertas: '75, 75' }).success).toBe(false);
    expect(EsquemaSalvarDefinicaoSla.safeParse({ ...definicao, alertas: '100' }).success).toBe(false);
    expect(EsquemaSalvarDefinicaoSla.safeParse({ ...definicao, numero: '400', unidade: 'dias' }).success).toBe(false);
    expect(EsquemaSalvarDefinicaoSla.safeParse({ ...definicao, tipo: 'mudanca' }).success).toBe(false);
    expect(EsquemaSalvarDefinicaoSla.safeParse({ ...definicao, id: '4' }).success).toBe(false);
    expect(EsquemaSalvarDefinicaoSla.safeParse({ ...definicao, id: '4', atualizadoEm: V }).success).toBe(true);
  });
  const calendario = {
    nome: 'Expediente', fuso: 'America/Sao_Paulo', vinteQuatroSete: '', ativo: 'true',
    horarios: JSON.stringify([{ diaSemana: 1, inicio: '08:00', fim: '12:00' }, { diaSemana: 1, inicio: '13:00', fim: '18:00' }]),
    feriados: JSON.stringify([{ data: '2026-12-25', nome: 'Natal' }]),
  };
  test('calendário', () => {
    expect(EsquemaSalvarCalendario.safeParse(calendario).success).toBe(true);
    const sobreposta = JSON.stringify([{ diaSemana: 1, inicio: '08:00', fim: '14:00' }, { diaSemana: 1, inicio: '13:00', fim: '18:00' }]);
    expect(EsquemaSalvarCalendario.safeParse({ ...calendario, horarios: sobreposta }).success).toBe(false);
    expect(EsquemaSalvarCalendario.safeParse({ ...calendario, horarios: '[]' }).success).toBe(false);
    expect(EsquemaSalvarCalendario.safeParse({ ...calendario, horarios: '[]', vinteQuatroSete: 'true' }).success).toBe(true);
    expect(EsquemaSalvarCalendario.safeParse({ ...calendario, horarios: 'não é json' }).success).toBe(false);
    expect(EsquemaSalvarCalendario.safeParse({ ...calendario, fuso: 'Marte/Olimpo' }).success).toBe(false);
    const repetidos = JSON.stringify([{ data: '2026-12-25', nome: 'A' }, { data: '2026-12-25', nome: 'B' }]);
    expect(EsquemaSalvarCalendario.safeParse({ ...calendario, feriados: repetidos }).success).toBe(false);
    expect(faixasValidas([{ diaSemana: 2, inicio: '08:00', fim: '09:00' }, { diaSemana: 2, inicio: '10:00', fim: '11:00' }, { diaSemana: 2, inicio: '12:00', fim: '13:00' }])).toBe(false);
  });
  test('os SQLSTATE do SLA viram mensagem do domínio, nunca a do banco', async () => {
    for (const code of ['23514', '23505', '40P01', '55P03', '40001']) {
      const c = criarClienteFalso({ rpcPor: () => erroDb(code) });
      const r = await dados.criarAcessoDados(c).configuracao.salvarCalendario(null, null, {
        nome: 'X', fuso: 'UTC', vinteQuatroSete: true, ativo: true, horarios: [], feriados: [],
      }, 'id');
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.message).not.toContain('mensagem interna');
    }
  });
  test('o acesso a dados manda as chaves do banco e confere a resposta', async () => {
    const c = criarClienteFalso({ rpcPor: () => ok({ id: 9, nova_versao: true, atualizado_em: V }) });
    const r = await dados.criarAcessoDados(c).configuracao.salvarDefinicaoSla(4, V, {
      nome: 'N', tipo: 'incidente', metrica: 'resposta', prioridade: null, minutos: 30, calendarioId: 3, pausaEmEspera: false,
      alertas: [75], reatribuir: true, ativo: true,
    }, 'id');
    expect(r).toEqual({ ok: true, valor: { id: 9, nova_versao: true, atualizado_em: V } });
    expect(chamadasDe(c, 'rpc:salvar_definicao_sla')[0]?.[0]).toEqual({
      p_id: 4, p_atualizado_em: V, p_id_correlacao: 'id', p_dados: {
        nome: 'N', tipo_registro: 'incidente', metrica: 'resposta', prioridade: null, duracao_minutos: 30, calendario_id: 3,
        estados_pausa: [], alerta_percentuais: [75], reatribuir_coordenador: true, ativo: true,
      },
    });
    const fora = criarClienteFalso({ rpcPor: () => ok({ id: 9 }) });
    await expect(dados.criarAcessoDados(fora).configuracao.salvarDefinicaoSla(null, null, {
      nome: 'N', tipo: 'incidente', metrica: 'resposta', prioridade: null, minutos: 30, calendarioId: 3, pausaEmEspera: false,
      alertas: [], reatribuir: false, ativo: true,
    }, 'id')).rejects.toThrow();
  });
});

test('CT-PS04 exemplo de vencimento no Natal', () => {
  const dias = [1, 2, 3, 4, 5].map((d) => ({ diaSemana: d, inicio: '08:00', fim: '18:00' }));
  const cal = { fuso: 'America/Sao_Paulo', vinteQuatroSete: false, horarios: dias, feriados: ['2026-12-25'] };
  const fim = vencimentoDeExemplo(cal, new Date('2026-12-24T16:00:00-03:00'), 240);
  expect(fim?.toISOString()).toBe(new Date('2026-12-28T10:00:00-03:00').toISOString());
  expect(vencimentoDeExemplo({ ...cal, horarios: [] }, new Date(), 60)).toBeNull();
});

describe('CT-PS08 apoio da tela', () => {
  test('nível, fuso, faixas e vencimento', () => {
    expect(nivelDoTipo('incidente')).toBe('pedido');
    expect(nivelDoTipo('tarefa_catalogo')).toBe('tarefa');
    expect(fusoConhecido('UTC')).toBe(true);
    expect(fusoConhecido('America/Sao_Paulo')).toBe(true);
    expect(fusoConhecido('Fora/De_Lugar')).toBe(false);
    expect(fusoConhecido('a b')).toBe(false);
    expect(faixasValidas([{ diaSemana: 1, inicio: '10:00', fim: '09:00' }])).toBe(false);
    expect(faixasValidas([1, 2, 3].map((h) => ({ diaSemana: 1, inicio: `0${h}:00`, fim: `0${h}:30` })))).toBe(false);
    expect(faixasValidas([{ diaSemana: 1, inicio: '08:00', fim: '12:00' }, { diaSemana: 1, inicio: '11:00', fim: '18:00' }])).toBe(false);
    expect(faixasValidas([{ diaSemana: 1, inicio: '08:00', fim: '12:00' }, { diaSemana: 1, inicio: '13:00', fim: '18:00' }])).toBe(true);
    expect(() => vencimentoDeExemplo({ fuso: 'Fora/De_Lugar', vinteQuatroSete: false, horarios: [{ diaSemana: 1, inicio: '08:00', fim: '18:00' }], feriados: [] }, new Date(), 60)).toThrow();
  });
  test('mensagens no singular e no plural', () => {
    const M = MENSAGENS_DO_SLA;
    expect(M.padraoCarregado(28, 12)).toContain('28 definições');
    for (const f of [M.novaVersao, M.relogiosNaVersao, M.relogiosMarcados, M.confirmarRecalculo, M.csvLido]) {
      expect(f(1)).not.toEqual(f(2));
      expect(f(2)).toContain('2');
    }
    expect(M.csvInvalido(3, 'data inválida')).toContain('linha 3');
  });
  test('entradas já em lista', () => {
    const base = { nome: 'Cal', fuso: 'UTC', vinteQuatroSete: 'true', ativo: 'true' };
    expect(EsquemaSalvarCalendario.safeParse({ ...base, horarios: [], feriados: [] }).success).toBe(true);
    expect(EsquemaSalvarCalendario.safeParse({ ...base, horarios: '{', feriados: '[]' }).success).toBe(false);
    expect(EsquemaSalvarCalendario.safeParse({ ...base, horarios: '[]', feriados: '{' }).success).toBe(false);
    expect(EsquemaSalvarCalendario.safeParse({ ...base, horarios: '[]', feriados: [{ data: '2026-12-25', nome: 'A' }, { data: '2026-12-25', nome: 'B' }] }).success).toBe(false);
    expect(EsquemaSalvarCalendario.safeParse({ ...base, id: '3', horarios: '[]', feriados: '[]' }).success).toBe(false);
    expect(EsquemaSalvarCalendario.safeParse({ ...base, vinteQuatroSete: '', horarios: '[]', feriados: '[]' }).success).toBe(false);
    expect(dataValida('26-12-25')).toBe(false);
    expect(dataValida('2026-02-30')).toBe(false);
    const definicao = { nome: 'X', tipo: 'incidente', metrica: 'resposta', numero: '1', unidade: 'horas', calendarioId: '1', alertas: [50, 75] };
    expect(EsquemaSalvarDefinicaoSla.safeParse(definicao).data?.alertas).toEqual([50, 75]);
  });
});

describe('CT-PS05 as Server Actions recusam quem não administra', () => {
  test.each(['carregarSlaPadrao', 'salvarDefinicaoSla', 'salvarCalendario'] as const)('%s', async (nome) => {
    cliente = criarClienteFalso({ claims: { sub: USUARIO, aal: 'aal2', role: 'authenticated' }, linha: { papeis: ['agente'] } });
    await expect(acoes[nome](null, new FormData())).rejects.toThrow('notFound');
    expect(chamadasDe(cliente, `rpc:${nome === 'carregarSlaPadrao' ? 'carregar_sla_padrao' : nome === 'salvarCalendario' ? 'salvar_calendario' : 'salvar_definicao_sla'}`)).toHaveLength(0);
  });
});

describe('CT-PS06 telas', () => {
  const PAGINAS = ['app/administracao/sla/page.tsx', 'app/administracao/sla/nova/page.tsx', 'app/administracao/sla/[definicao]/page.tsx',
    'app/administracao/calendarios/novo/page.tsx', 'app/administracao/calendarios/[calendario]/page.tsx',
    'app/administracao/prioridade/page.tsx', 'app/administracao/parametros/page.tsx', 'app/administracao/estados-e-motivos/page.tsx'];
  test('toda página começa pela guarda, antes de params e searchParams', () => {
    for (const p of PAGINAS) {
      const fonte = readFileSync(p, 'utf8');
      const corpo = fonte.slice(fonte.indexOf('export default async function'));
      const guarda = corpo.indexOf('await sessaoDaAdministracao()');
      expect(guarda, p).toBeGreaterThan(0);
      for (const leitura of ['await params', 'await searchParams']) {
        const i = corpo.indexOf(leitura);
        if (i >= 0) expect(i, `${p}: ${leitura}`).toBeGreaterThan(guarda);
      }
    }
  });
  test('sem loading.tsx', () => {
    const procurar = (pasta: string): string[] => readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? procurar(join(pasta, e.name)) : e.name === 'loading.tsx' ? [join(pasta, e.name)] : []);
    expect(procurar('app/administracao')).toEqual([]);
    expect(existsSync('app/loading.tsx')).toBe(false);
  });
  test('rotas e moldura', () => {
    expect(rota('administracao.sla.definicao', { definicao: '7' })).toBe('/administracao/sla/7');
    expect(rota('administracao.calendario', { calendario: '3' })).toBe('/administracao/calendarios/3');
    const rotas = SECOES_DA_ADMINISTRACAO.flatMap((s) => s.itens.map((i) => rota(i.rota)));
    for (const r of ['/administracao/sla', '/administracao/prioridade', '/administracao/parametros', '/administracao/estados-e-motivos']) expect(rotas).toContain(r);
  });
});

test('CT-PS07 o padrão tem as 28 definições da RN-303', () => {
  const padrao = JSON.parse(readFileSync('tests/fixtures/sla-padrao.json', 'utf8')) as { definicoes: { sigla: string; prioridade: string; metrica: string; minutos: number; corrido: boolean }[] };
  expect(padrao.definicoes).toHaveLength(28);
  const doc = readFileSync('docs/03-regras-de-negocio/prioridade-sla-escalonamento.md', 'utf8');
  const minutos = (t: string): number | null => {
    if (t.startsWith('não se aplica')) return null;
    const m = /^(\d+) (min|h)/.exec(t);
    return m ? Number(m[1]) * (m[2] === 'h' ? 60 : 1) : NaN;
  };
  const esperadas: string[] = [];
  for (const linha of doc.split('\n')) {
    const c = /^\| (INC|RITM|SCTASK|ITASK|PRB) \| (P[1-4]) \| ([^|]+) \| ([^|]+) \| (corridas|úteis) \|$/.exec(linha);
    if (!c) continue;
    const [, sigla, prioridade, resposta, resolucao, contagem] = c as unknown as string[];
    for (const [metrica, texto] of [['resposta', resposta], ['resolucao', resolucao]] as const) {
      const m = minutos(texto!.trim());
      if (m !== null) esperadas.push(`${sigla} ${prioridade} ${metrica} ${m} ${contagem === 'corridas'}`);
    }
  }
  expect(esperadas).toHaveLength(28);
  expect(padrao.definicoes.map((d) => `${d.sigla} ${d.prioridade} ${d.metrica} ${d.minutos} ${d.corrido}`).sort()).toEqual(esperadas.sort());
});
