// Registrar incidente e assumir pelo console (spec 0024, leva B1): domínio,
// entradas, acesso a dados (formatos reais, conferidos no ensaio AIB18) e
// caso de uso. A paridade da escolha da definição de SLA com o banco usa as
// fixtures de AIB03 (tests/fixtures/sla-previa-casos.json).
import { describe, expect, test, vi } from 'vitest';
import formatos from '../fixtures/atendimento-formatos.json';
import previa from '../fixtures/sla-previa-casos.json';
import * as dados from '@/lib/dados/atendimento';
import { assumirNaTela, buscarSolicitantes, registrarIncidente } from '@/lib/casos-de-uso/atendimento/registrar';
import { EsquemaAssumirNaTela, EsquemaRegistrarNoConsole } from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { definicaoAplicavel, padraoDeNome, rotuloDoCanal, textoDaMeta, type DefinicaoDeSla } from '@/lib/dominio/atendimento/registrar';
import { ErroDeDominio, falha, FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';
import type { Prioridade } from '@/lib/dominio/registros/prioridade';

vi.mock('server-only', () => ({}));

const definicoes = previa.definicoes.map((d, i) => ({
  id: i + 1, nome: d.nome, metrica: d.metrica as DefinicaoDeSla['metrica'], prioridade: d.prioridade as Prioridade | null,
  duracaoMinutos: d.duracao_minutos, ativo: d.ativo,
}));

describe('prévia de SLA', () => {
  test.each(previa.casos)('$prioridade $metrica: $esperada', (caso) => {
    const escolhida = definicaoAplicavel(definicoes.filter((d) => d.ativo), caso.metrica as DefinicaoDeSla['metrica'], caso.prioridade as Prioridade);
    expect(escolhida?.nome ?? null).toBe(caso.esperada);
  });

  test('a meta em horas e minutos', () => {
    expect([null, 15, 480, 90].map(textoDaMeta)).toEqual(['Sem meta definida', '15 min', '8 h', '1 h 30 min']);
  });
});

describe('canal e busca', () => {
  test('o rótulo do canal, o desconhecido e o ausente', () => {
    expect([rotuloDoCanal('presencial'), rotuloDoCanal('outro'), rotuloDoCanal(null)]).toEqual(['Presencial', 'outro', 'Não informado']);
  });
  test('os curingas do like viram texto', () => {
    expect(padraoDeNome(' a%_\\b ')).toBe('%a\\%\\_\\\\b%');
  });
});

const FORMULARIO = {
  solicitanteId: 'c2a00000-0000-0000-0000-000000000004', canal: 'telefone', titulo: 'Sem acesso ao portal', descricao: 'Não entra',
  impacto: 'medio', urgencia: 'media', grupoId: '3', categoriaId: '', servicoId: '', sistemasAfetados: '', responsavelId: '', mudancaId: '',
};

describe('entradas', () => {
  test('o registro aceita presencial e vira nulo o que está vazio', () => {
    const e = EsquemaRegistrarNoConsole.parse({ ...FORMULARIO, canal: 'presencial' });
    expect([e.canal, e.grupoId, e.categoriaId, e.mudancaId]).toEqual(['presencial', 3, null, null]);
  });
  test('canal de outra origem é recusado', () => {
    expect(EsquemaRegistrarNoConsole.safeParse({ ...FORMULARIO, canal: 'portal' }).success).toBe(false);
  });
  test('assumir sem e com o responsável esperado', () => {
    expect(EsquemaAssumirNaTela.parse({ tarefaId: '1', numero: 'INC0000001', esperado: '' }).esperado).toBeNull();
    expect(EsquemaAssumirNaTela.safeParse({ tarefaId: '1', numero: 'INC0000001', esperado: 'x' }).success).toBe(false);
  });
});

type Resposta = { data: unknown; error: unknown };

function cliente(rpcs: Record<string, Resposta>, tabelas: Record<string, unknown[]> = {}) {
  const chamadas: { nome: string; argumentos?: Record<string, unknown> }[] = [];
  const filtros: [string, string, string, unknown][] = [];
  const c: dados.ClienteAtendimento = {
    rpc(nome, argumentos) {
      chamadas.push({ nome, argumentos });
      return Promise.resolve(rpcs[nome] ?? { data: null, error: { code: 'XX000' } });
    },
    from(tabela) {
      return {
        select() {
          const q = {
            eq(col: string, v: unknown) { filtros.push([tabela, 'eq', col, v]); return q; },
            in(col: string, v: unknown) { filtros.push([tabela, 'in', col, v]); return q; },
            ilike(col: string, v: string) { filtros.push([tabela, 'ilike', col, v]); return q; },
            order() { return q; },
            limit() { return q; },
            then(ok: (r: Resposta) => unknown, erro?: (e: unknown) => unknown) {
              return Promise.resolve({ data: tabelas[tabela] ?? [], error: null }).then(ok, erro);
            },
          };
          return q;
        },
      };
    },
  };
  return { c, chamadas, filtros };
}
const ok = (data: unknown): Resposta => ({ data, error: null });
const erro = (code: string): Resposta => ({ data: null, error: { code, message: 'texto do banco' } });

describe('acesso a dados', () => {
  test('os formatos das três RPCs passam pelos esquemas estritos', async () => {
    const f = cliente({
      registrar_incidente_atendimento: ok(formatos.registrado),
      ler_mudancas_recentes_do_servico: ok(formatos.mudancas_recentes),
      tomar_registro: ok(formatos.tomado),
    });
    expect((await dados.registrarNoAtendimento(f.c, {} as dados.DadosDoRegistro, 'c')).ok).toBe(true);
    expect((await dados.lerMudancasRecentes(f.c, 1)).ok).toBe(true);
    expect((await dados.tomarRegistro(f.c, 1, 'u', 'c')).ok).toBe(true);
    const ja = cliente({ tomar_registro: ok(formatos.tomado_ja) });
    expect((await dados.tomarRegistro(ja.c, 1, 'u', 'c')).ok).toBe(true);
  });

  test('chave a mais é defeito do banco', async () => {
    const f = cliente({ registrar_incidente_atendimento: ok({ ...formatos.registrado, titulo: 'x' }) });
    await expect(dados.registrarNoAtendimento(f.c, {} as dados.DadosDoRegistro, 'c')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test.each([['42501', 'sem_permissao', A.registroSemPermissao], ['23503', 'entrada_invalida', undefined]])('o %s do registro', async (sql, codigo, mensagem) => {
    const r = await dados.registrarNoAtendimento(cliente({ registrar_incidente_atendimento: erro(sql) }).c, {} as dados.DadosDoRegistro, 'c');
    expect(!r.ok && r.erro.codigo).toBe(codigo);
    if (mensagem) expect(!r.ok && r.erro.message).toBe(mensagem);
  });

  test('o registro sem grupo na tomada', async () => {
    const r = await dados.tomarRegistro(cliente({ tomar_registro: erro('22023') }).c, 1, 'u', 'c');
    expect(!r.ok && r.erro.message).toBe(A.assumirSemGrupo);
  });

  test('a busca de pessoas manda o padrão ao ilike, só ativas', async () => {
    const f = cliente({}, { perfis: [{ id: 'u', nome: 'Ana', email: null }] });
    expect(await dados.buscarSolicitantes(f.c, '%an%')).toHaveLength(1);
    expect(f.filtros).toContainEqual(['perfis', 'ilike', 'nome', '%an%']);
    expect(f.filtros).toContainEqual(['perfis', 'eq', 'ativo', true]);
  });

  test('as referências: só os grupos atendidos, a matriz do banco e as definições sem item', async () => {
    const f = cliente({}, {
      categorias_registro: [{ id: 1, nome: 'Acesso' }],
      servicos: [{ id: 2, nome: 'Portal', grupo_suporte_id: 3 }],
      grupos: [
        { id: 3, nome: 'N1', pai_id: null, visivel_para_grupo_pai: true }, { id: 4, nome: 'Só lê', pai_id: null, visivel_para_grupo_pai: true },
        { id: 5, nome: 'De fora', pai_id: null, visivel_para_grupo_pai: true }, { id: 6, nome: 'Filho', pai_id: 3, visivel_para_grupo_pai: true },
        { id: 7, nome: 'Filho oculto', pai_id: 3, visivel_para_grupo_pai: false },
      ],
      membros_grupo: [{ grupo_id: 3 }, { grupo_id: 4 }],
      acessos_grupo_tipo: [{ grupo_id: 4, nivel: 'ler_atribuidos' }],
      matriz_prioridade: [{ impacto: 'baixo', urgencia: 'media', prioridade: 'P1' }],
      definicoes_sla: [
        { id: 1, nome: 'a', metrica: 'resposta', prioridade: null, duracao_minutos: 5, item_catalogo_id: null },
        { id: 2, nome: 'b', metrica: 'resposta', prioridade: null, duracao_minutos: 5, item_catalogo_id: 9 },
      ],
    });
    const r = await dados.lerReferenciasDoRegistro(f.c, 'u');
    expect(r.grupos.map((g) => g.id)).toEqual([3, 6]);
    expect(r.matriz.baixo.media).toBe('P1');
    expect(r.matriz.alto.alta).toBe('P1');
    expect(r.definicoes.map((d) => d.id)).toEqual([1]);
    expect(r.servicos).toEqual([{ id: 2, nome: 'Portal', grupoSuporteId: 3 }]);
  });

  test('sem grupo nenhum, não lê os acessos', async () => {
    const f = cliente({});
    expect((await dados.lerReferenciasDoRegistro(f.c, 'u')).grupos).toEqual([]);
    expect(f.filtros.some(([t]) => t === 'acessos_grupo_tipo')).toBe(false);
  });
});

function contexto(atendimento: Record<string, unknown>) {
  return { dados: { atendimento }, idCorrelacao: 'c', agora: () => new Date() } as unknown as Parameters<typeof assumirNaTela>[0];
}
const lido = { id: 7, pode_ler_interno: true, grupo_nome: 'Infra' };

describe('caso de uso', () => {
  test('o registro vai com a lista fechada de chaves', async () => {
    const registrar = vi.fn().mockResolvedValue(sucesso(formatos.registrado));
    await registrarIncidente(contexto({ registrar }), EsquemaRegistrarNoConsole.parse({ ...FORMULARIO, mudancaId: '9' }));
    expect(Object.keys(registrar.mock.calls[0]![0]).sort()).toEqual([
      'canal', 'categoria_id', 'descricao', 'grupo_id', 'impacto', 'mudanca_id', 'responsavel_id', 'servico_id', 'sistemas_afetados',
      'solicitante_id', 'titulo', 'urgencia',
    ]);
  });

  test('a busca curta nem pergunta ao banco', async () => {
    const buscar = vi.fn().mockResolvedValue([]);
    expect(await buscarSolicitantes(contexto({ buscarSolicitantes: buscar }), ' a ')).toEqual([]);
    expect(buscar).not.toHaveBeenCalled();
    await buscarSolicitantes(contexto({ buscarSolicitantes: buscar }), 'an');
    expect(buscar).toHaveBeenCalledWith('%an%');
  });

  test('número que não confere é 404, sem gravar', async () => {
    const assumir = vi.fn();
    const r = await assumirNaTela(contexto({ lerRegistro: async () => null, assumir }), 7, 'INC0000007', null);
    expect(!r.ok && r.erro.codigo).toBe('nao_encontrado');
    const outro = await assumirNaTela(contexto({ lerRegistro: async () => ({ ...lido, id: 8 }), assumir }), 7, 'INC0000007', null);
    expect(outro.ok).toBe(false);
    expect(assumir).not.toHaveBeenCalled();
  });

  test.each([
    [{ resultado: 'assumido', numero: 'INC0000007' }, 'assumido', A.assumido('INC0000007')],
    [{ resultado: 'ja_responsavel' }, 'ja_responsavel', A.jaResponsavel],
    [{ resultado: 'ja_assumido', responsavel_id: 'u', responsavel_nome: 'Bia' }, 'mudou', A.jaAssumido('Bia')],
    [{ resultado: 'ja_assumido', responsavel_id: 'u', responsavel_nome: null }, 'mudou', A.jaAssumido('outra pessoa')],
    [{ resultado: 'ja_assumido', responsavel_id: null, responsavel_nome: null }, 'mudou', A.semResponsavel],
  ])('a resposta %o', async (valor, tipo, mensagem) => {
    const r = await assumirNaTela(contexto({ lerRegistro: async () => lido, assumir: async () => sucesso(valor) }), 7, 'INC0000007', null);
    expect(r).toEqual(sucesso({ tipo, mensagem }));
  });

  test('com o esperado, é a tomada', async () => {
    const assumir = vi.fn();
    const tomar = vi.fn().mockResolvedValue(sucesso({ resultado: 'assumido', numero: 'INC0000007' }));
    await assumirNaTela(contexto({ lerRegistro: async () => lido, assumir, tomar }), 7, 'INC0000007', 'u');
    expect(tomar).toHaveBeenCalledWith(7, 'u', 'c');
    expect(assumir).not.toHaveBeenCalled();
  });

  test.each([
    ['sem_permissao', lido, A.assumirNaoMembro('Infra')],
    ['sem_permissao', { ...lido, grupo_nome: null }, 'banco'],
    ['regra_violada', lido, A.assumirEncerrado],
    ['entrada_invalida', lido, 'banco'],
  ] as const)('a recusa %s', async (codigo, registro, mensagem) => {
    const r = await assumirNaTela(
      contexto({ lerRegistro: async () => registro, assumir: async () => falha(new ErroDeDominio(codigo, 'banco')) }), 7, 'INC0000007', null);
    expect(!r.ok && r.erro.message).toBe(mensagem);
  });
});

describe('textos da tomada', () => {
  test('a confirmação cita quem está com o registro', () => {
    expect(A.confirmarTomada('Bia')).toBe('Este registro está com Bia. Assumir mesmo assim?');
  });
});
