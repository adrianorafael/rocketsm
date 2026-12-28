/**
 * TELA-235, trilha de auditoria (spec 0034, entrega B, seção 18): a leitura
 * dos filtros do endereço, o período padrão e o máximo, a pilha de cursores,
 * os filtros que o banco recebe (chaves fechadas), os rótulos, o esquema
 * estrito das duas RPCs e a fonte da página (guarda antes de `searchParams`,
 * nenhuma ação de escrita).
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso } from './apoio/supabase-falso';
import {
  DIAS_MAXIMOS, diasEntre, enderecoDaTrilha, filtrosDoBanco, lerBuscaDaTrilha, lerPilha, rotuloDoAutor, rotuloDoCanal,
  rotuloDoEvento, textoDaPilha, TIPOS_DE_EVENTO, valorDoCampo,
} from '@/lib/dominio/auditoria/trilha';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

let dados: typeof import('@/lib/dados');
let casos: typeof import('@/lib/casos-de-uso/administracao/auditoria');
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  dados = await import('@/lib/dados');
  casos = await import('@/lib/casos-de-uso/administracao/auditoria');
});

const AGORA = new Date('2026-12-28T15:00:00Z');
const LINHA = {
  id: 9, criado_em: '2026-12-27T10:00:00.123456+00:00', autor: 'Renata', ator_tipo: 'usuario', tabela: 'tarefas',
  operacao: 'UPDATE', acao: null, alvo: 'INC0000001', canal: 'app', ip: '192.0.2.1', demonstracao: false,
};

describe('filtros do endereço', () => {
  test('sem período, os últimos 7 dias em Brasília', () => {
    const b = lerBuscaDaTrilha({}, AGORA);
    expect(b).toMatchObject({ de: '2026-12-22', ate: '2026-12-28', pessoa: null, numero: null, tipo: null, demo: false, erro: null });
    expect(diasEntre(b.de, b.ate) + 1).toBe(7);
  });
  test('período invertido, incompleto ou acima de 92 dias volta ao padrão com a mensagem', () => {
    expect(lerBuscaDaTrilha({ de: '2026-12-10', ate: '2026-12-01' }, AGORA).erro).toMatch(/antes da inicial/);
    expect(lerBuscaDaTrilha({ de: '2026-12-10' }, AGORA).erro).toMatch(/duas datas/);
    expect(lerBuscaDaTrilha({ de: '2026-01-01', ate: '2026-12-01' }, AGORA)).toMatchObject({ erro: expect.stringMatching(/92 dias/), de: '2026-12-22' });
    const limite = lerBuscaDaTrilha({ de: '2026-09-28', ate: '2026-12-28' }, AGORA);
    expect(diasEntre(limite.de, limite.ate) + 1).toBe(DIAS_MAXIMOS);
    expect(limite.erro).toBeNull();
  });
  test('pessoa só uuid, número só na forma, tipo só da lista; o resto cai', () => {
    const b = lerBuscaDaTrilha({ pessoa: 'x', numero: 'INC1; drop', tipo: 'outro', demo: 'sim' }, AGORA);
    expect(b).toMatchObject({ pessoa: null, numero: null, tipo: null, demo: false });
    const c = lerBuscaDaTrilha({ pessoa: 'C3200000-0000-0000-0000-000000000001', pnome: 'Ana', numero: 'inc0000001', tipo: 'perfil', demo: '1' }, AGORA);
    expect(c).toMatchObject({ pessoa: 'c3200000-0000-0000-0000-000000000001', pessoaNome: 'Ana', numero: 'INC0000001', tipo: 'perfil', demo: true });
  });
  test('a pilha de cursores ida e volta, com microssegundos; pilha estragada vira vazia', () => {
    const pilha = [{ id: 7, criado_em: '2026-12-27T10:00:00.123456+00:00' }, { id: 3, criado_em: '2026-12-26T01:02:03+00:00' }];
    expect(lerPilha(textoDaPilha(pilha))).toEqual(pilha);
    expect(lerPilha('abc')).toEqual([]);
    expect(lerPilha('1~!!!')).toEqual([]);
    expect(lerPilha(`1~${btoa('não é data')}`)).toEqual([]);
  });
  test('o evento aberto vem do endereço', () => {
    const texto = textoDaPilha([{ id: 9, criado_em: LINHA.criado_em }]);
    expect(lerBuscaDaTrilha({ evento: texto }, AGORA).evento).toEqual({ id: 9, criadoEm: LINHA.criado_em });
    expect(lerBuscaDaTrilha({ evento: `${texto},${texto}` }, AGORA).evento).toBeNull();
  });
  test('o endereço guarda a busca e troca só a pilha ou o evento', () => {
    const b = lerBuscaDaTrilha({ pessoa: 'c3200000-0000-0000-0000-000000000001', pnome: 'Ana', tipo: 'perfil', demo: '1' }, AGORA);
    const url = new URL(enderecoDaTrilha('/administracao/auditoria', b, { pilha: [{ id: 2, criado_em: '2026-12-27T00:00:00+00:00' }] }), 'http://x');
    const volta = lerBuscaDaTrilha(Object.fromEntries(url.searchParams), AGORA);
    expect(volta).toMatchObject({ pessoa: b.pessoa, pessoaNome: 'Ana', tipo: 'perfil', demo: true, pilha: [{ id: 2 }], evento: null });
  });
});

describe('filtros do banco', () => {
  test('só as chaves fechadas da RPC, com o dia inteiro em Brasília', () => {
    const permitidas = ['de', 'ate', 'pessoa', 'numero', 'tabela', 'operacao', 'acao', 'demo'];
    for (const t of TIPOS_DE_EVENTO) {
      const f = filtrosDoBanco(lerBuscaDaTrilha({ tipo: t.codigo, numero: 'INC1', pessoa: '00000000-0000-0000-0000-000000000001', demo: '1' }, AGORA));
      for (const k of Object.keys(f)) expect(permitidas).toContain(k);
      expect(f.tabela ?? f.acao).toBeTruthy();
    }
    const f = filtrosDoBanco(lerBuscaDaTrilha({}, AGORA));
    expect(f).toEqual({ de: '2026-12-22T00:00:00-03:00', ate: '2026-12-28T23:59:59.999-03:00' });
  });
  test('os códigos da lista são únicos', () => {
    expect(new Set(TIPOS_DE_EVENTO.map((t) => t.codigo)).size).toBe(TIPOS_DE_EVENTO.length);
  });
});

describe('rótulos', () => {
  test('evento, autor, canal e valor', () => {
    expect(rotuloDoEvento({ tabela: 'tarefas', operacao: 'UPDATE', acao: null })).toBe('Alteração: Registro');
    expect(rotuloDoEvento({ tabela: 'perfis', operacao: 'ACAO', acao: 'lgpd.anonimizar_titular' })).toBe('Anonimização (LGPD)');
    expect(rotuloDoEvento({ tabela: 'x', operacao: 'ACAO', acao: 'nova.acao' })).toBe('nova.acao');
    expect(rotuloDoEvento({ tabela: 'grupos', operacao: 'DELETE', acao: null })).toBe('Exclusão: Grupo');
    expect(rotuloDoAutor(null, 'sistema')).toBe('Sistema');
    expect(rotuloDoAutor(null, 'integracao')).toBe('Integração');
    expect(rotuloDoAutor(null, 'usuario')).toBe('Pessoa não identificada');
    expect(rotuloDoAutor('Renata', 'usuario')).toBe('Renata');
    expect(rotuloDoCanal(null)).toBe('');
    expect(rotuloDoCanal('api')).toBe('API');
    expect(rotuloDoCanal('outro')).toBe('outro');
    expect([valorDoCampo(undefined), valorDoCampo(null), valorDoCampo('a'), valorDoCampo({ b: 1 })]).toEqual(['', 'vazio', 'a', '{"b":1}']);
  });
});

describe('dados', () => {
  test('a lista passa filtros, cursor e limite e confere o formato estrito', async () => {
    cliente = criarClienteFalso({ rpcs: { ler_trilha_de_auditoria: { data: { linhas: [LINHA], proximo: null, total: 1, total_limitado: false }, error: null } } });
    const b = lerBuscaDaTrilha({ pilha: textoDaPilha([{ id: 20, criado_em: '2026-12-28T00:00:00+00:00' }]) }, AGORA);
    const r = await casos.lerPaginaDaTrilha({ dados: dados.criarAcessoDados(cliente) }, b);
    expect(r).toMatchObject({ ok: true, valor: { total: 1 } });
    expect(chamadasDe(cliente, 'rpc:ler_trilha_de_auditoria')).toEqual([[expect.objectContaining({
      p_filtros: filtrosDoBanco(b), p_cursor: { id: 20, criado_em: '2026-12-28T00:00:00+00:00' }, p_limite: 50,
    })]]);
  });
  test('chave a mais na linha é falha de dependência', async () => {
    cliente = criarClienteFalso({ rpcs: { ler_trilha_de_auditoria: { data: { linhas: [{ ...LINHA, antes: {} }], proximo: null, total: 1, total_limitado: false }, error: null } } });
    await expect(casos.lerPaginaDaTrilha({ dados: dados.criarAcessoDados(cliente) }, lerBuscaDaTrilha({}, AGORA))).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('o evento: nulo passa, recusa do banco vira resultado', async () => {
    cliente = criarClienteFalso({ rpcs: { ler_evento_de_auditoria: { data: null, error: null } } });
    expect(await casos.lerEventoDaTrilha({ dados: dados.criarAcessoDados(cliente) }, 1, 'x')).toEqual({ ok: true, valor: null });
    cliente = criarClienteFalso({ rpcs: { ler_evento_de_auditoria: { data: { ...LINHA, antes: null, depois: { a: 1 }, campos: ['a'] }, error: null } } });
    expect(await casos.lerEventoDaTrilha({ dados: dados.criarAcessoDados(cliente) }, 9, LINHA.criado_em)).toMatchObject({ ok: true, valor: { campos: ['a'] } });
    cliente = criarClienteFalso({ rpcs: { ler_evento_de_auditoria: { data: null, error: { code: '42501', message: 'interno' } } } });
    expect(await casos.lerEventoDaTrilha({ dados: dados.criarAcessoDados(cliente) }, 9, 'x')).toMatchObject({ ok: false, erro: { codigo: 'sem_permissao' } });
  });
});

describe('fonte da página', () => {
  const pagina = readFileSync('app/administracao/auditoria/page.tsx', 'utf8');
  test('guarda antes de searchParams e nenhuma ação de escrita', () => {
    expect(pagina.indexOf('await sessaoDaAdministracao()')).toBeLessThan(pagina.indexOf('await searchParams'));
    expect(pagina).not.toMatch(/_acoes|use server|Exportar/);
  });
});

describe('ramos do domínio', () => {
  test('data que não existe no calendário cai no padrão', () => {
    expect(lerBuscaDaTrilha({ de: '2026-02-31', ate: '2026-03-02' }, AGORA).erro).toMatch(/duas datas/);
    expect(lerBuscaDaTrilha({ de: ['2026-12-01', 'x'], ate: '2026-12-02' }, AGORA)).toMatchObject({ de: '2026-12-01', erro: null });
  });
  test('pilha com base64 inválido e pessoa sem nome', () => {
    expect(lerPilha('1~%%%')).toEqual([]);
    const b = lerBuscaDaTrilha({ pessoa: '00000000-0000-0000-0000-000000000001', numero: 'CHG12', evento: textoDaPilha([{ id: 4, criado_em: '2026-12-01T00:00:00+00:00' }]) }, AGORA);
    const url = new URL(enderecoDaTrilha('/a', b), 'http://x');
    expect(url.searchParams.get('pnome')).toBeNull();
    expect(url.searchParams.get('numero')).toBe('CHG12');
    expect(lerBuscaDaTrilha(Object.fromEntries(url.searchParams), AGORA).evento).toEqual({ id: 4, criadoEm: '2026-12-01T00:00:00+00:00' });
    expect(new URL(enderecoDaTrilha('/a', b, { evento: null }), 'http://x').searchParams.has('evento')).toBe(false);
  });
  test('operação e tabela desconhecidas saem como vieram', () => {
    expect(rotuloDoEvento({ tabela: 'nova', operacao: 'TRUNCATE', acao: null })).toBe('TRUNCATE: nova');
    expect(rotuloDoEvento({ tabela: 'notas_publicas', operacao: 'INSERT', acao: null })).toBe('Inclusão: Nota pública');
  });
});

describe('ramos restantes', () => {
  test('endereço sem pessoa e recusa do banco na lista', async () => {
    expect(new URL(enderecoDaTrilha('/a', lerBuscaDaTrilha({}, AGORA)), 'http://x').searchParams.has('pessoa')).toBe(false);
    cliente = criarClienteFalso({ rpcs: { ler_trilha_de_auditoria: { data: null, error: { code: '22023', message: 'interno' } } } });
    expect(await casos.lerPaginaDaTrilha({ dados: dados.criarAcessoDados(cliente) }, lerBuscaDaTrilha({}, AGORA))).toMatchObject({ ok: false, erro: { codigo: 'entrada_invalida' } });
  });
});

describe('pilha longa', () => {
  test('guarda os cursores mais recentes: a página 52 segue para a 53', () => {
    const pilha = Array.from({ length: 51 }, (_, i) => ({ id: 1000 - i, criado_em: `2026-12-27T10:00:${String(i % 60).padStart(2, '0')}+00:00` }));
    const lida = lerPilha(textoDaPilha(pilha));
    expect(lida).toHaveLength(50);
    expect(lida.at(-1)).toEqual(pilha.at(-1));
    expect(lida[0]).toEqual(pilha[1]);
  });
});
