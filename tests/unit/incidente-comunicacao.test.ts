// Aprovações e erro conhecido no incidente (spec 0024, leva C1): acesso a
// dados com os formatos reais (conferidos no ensaio AIC06) e a tela.
import { describe, expect, test, vi } from 'vitest';
import formatos from '../fixtures/atendimento-formatos.json';
import * as dados from '@/lib/dados/atendimento';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));

type Resposta = { data: unknown; error: unknown };
function cliente(respostas: Record<string, Resposta | (() => never)>) {
  const chamadas: { nome: string; argumentos: unknown }[] = [];
  const c = {
    rpc(nome: string, argumentos?: Record<string, unknown>) {
      chamadas.push({ nome, argumentos });
      const r = respostas[nome];
      if (typeof r === 'function') return r();
      return Promise.resolve(r ?? { data: null, error: { code: 'XX000' } });
    },
    from() { throw new Error('não usado'); },
  } as unknown as dados.ClienteAtendimento;
  return { c, chamadas };
}
const ok = (data: unknown): Resposta => ({ data, error: null });

describe('leituras da leva C1', () => {
  test('os formatos reais passam pelos esquemas estritos, com o id do registro', async () => {
    const f = cliente({ ler_aprovacoes_do_registro: ok(formatos.aprovacoes_do_registro), erros_conhecidos_do_registro: ok(formatos.erros_conhecidos) });
    expect(await dados.lerAprovacoesDoRegistro(f.c, 7)).toHaveLength(1);
    expect((await dados.lerErrosConhecidosDoRegistro(f.c, 7))?.[0]?.legivel_pelo_solicitante).toBe(true);
    expect(f.chamadas.map((x) => x.argumentos)).toEqual([{ p_tarefa_id: 7 }, { p_tarefa_id: 7 }]);
  });

  test('registro que a pessoa não vê volta null', async () => {
    const f = cliente({ ler_aprovacoes_do_registro: ok(null), erros_conhecidos_do_registro: ok(null) });
    expect(await dados.lerAprovacoesDoRegistro(f.c, 7)).toBeNull();
    expect(await dados.lerErrosConhecidosDoRegistro(f.c, 7)).toBeNull();
  });

  test('chave a mais, mais de 3 artigos, erro do banco e exceção são falha de dependência', async () => {
    const extra = cliente({ ler_aprovacoes_do_registro: ok([{ ...formatos.aprovacoes_do_registro[0], comentario: 'x' }]) });
    await expect(dados.lerAprovacoesDoRegistro(extra.c, 1)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const quatro = cliente({ erros_conhecidos_do_registro: ok(Array(4).fill(formatos.erros_conhecidos[0])) });
    await expect(dados.lerErrosConhecidosDoRegistro(quatro.c, 1)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const erro = cliente({ ler_aprovacoes_do_registro: { data: null, error: { code: '42501' } } });
    await expect(dados.lerAprovacoesDoRegistro(erro.c, 1)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const lanca = cliente({ erros_conhecidos_do_registro: () => { throw new Error('rede'); } });
    await expect(dados.lerErrosConhecidosDoRegistro(lanca.c, 1)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('cópia da leva C2', () => {
  const U = '00000000-0000-4000-8000-000000000001';
  const erro = (code: string, details: string | null = null): Resposta => ({ data: null, error: { code, details, message: 'x' } });

  test('incluir e retirar mandam o registro, a pessoa e a correlação', async () => {
    const f = cliente({ incluir_em_copia: ok({ incluido: true, em_copia: 3 }), retirar_de_copia: ok({ retirado: true }) });
    expect(await dados.incluirEmCopia(f.c, 7, U, 'c')).toEqual({ ok: true, valor: { incluido: true, em_copia: 3 } });
    expect(await dados.retirarDeCopia(f.c, 7, U, 'c')).toEqual({ ok: true, valor: { retirado: true } });
    expect(f.chamadas).toEqual([
      { nome: 'incluir_em_copia', argumentos: { p_tarefa_id: 7, p_usuario_id: U, p_id_correlacao: 'c' } },
      { nome: 'retirar_de_copia', argumentos: { p_tarefa_id: 7, p_usuario_id: U, p_id_correlacao: 'c' } },
    ]);
  });

  test.each([
    ['42501', null, 'sem_permissao', 'Só quem atende'],
    ['P0002', null, 'nao_encontrado', 'não foi encontrado'],
    ['22023', 'lote', 'entrada_invalida', 'não pode acompanhar'],
    ['22023', 'pessoa', 'entrada_invalida', 'Escolha uma pessoa'],
    ['23514', 'teto', 'regra_violada', '10 pessoas'],
    ['23514', null, 'regra_violada', 'restrito'],
  ])('a recusa %s (%s) vira %s', async (code, details, codigo, trecho) => {
    const r = await dados.incluirEmCopia(cliente({ incluir_em_copia: erro(code, details) }).c, 7, U, 'c');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro.codigo).toBe(codigo);
      expect(r.erro.message).toContain(trecho);
    }
  });

  test('outro erro, resposta fora do formato e exceção são falha de dependência', async () => {
    await expect(dados.retirarDeCopia(cliente({ retirar_de_copia: erro('XX000') }).c, 7, U, 'c')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.incluirEmCopia(cliente({ incluir_em_copia: ok({ incluido: true }) }).c, 7, U, 'c')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.incluirEmCopia(cliente({ incluir_em_copia: () => { throw new Error('rede'); } }).c, 7, U, 'c')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('filhos da leva C2b', () => {
  const erro = (code: string, details: string | null = null): Resposta => ({ data: null, error: { code, details, message: 'x' } });

  test('a contagem, a resposta e a resolução mandam o pai e devolvem só contagens', async () => {
    const f = cliente({
      contar_filhos_abertos: ok({ abertos: 3, restritos: 1 }),
      responder_aos_filhos: ok({ respondidos: 2, recusados: 1 }),
      resolver_com_filhos: ok({ resolvidos: 2, recusados: 1 }),
    });
    expect(await dados.lerFilhosAbertos(f.c, 9)).toEqual({ abertos: 3, restritos: 1 });
    expect(await dados.responderAosFilhos(f.c, 9, 'texto', 'c')).toEqual({ ok: true, valor: { respondidos: 2, recusados: 1 } });
    expect(await dados.resolverComFilhos(f.c, 9, 4, 'c')).toEqual({ ok: true, valor: { resolvidos: 2, recusados: 1 } });
    expect(f.chamadas.map((x) => x.argumentos)).toEqual([
      { p_pai_id: 9 },
      { p_pai_id: 9, p_corpo: 'texto', p_id_correlacao: 'c' },
      { p_pai_id: 9, p_versao: 4, p_id_correlacao: 'c' },
    ]);
  });

  test('quem não atende o pai lê null; resposta com id ou chave a mais é falha de dependência', async () => {
    expect(await dados.lerFilhosAbertos(cliente({ contar_filhos_abertos: ok(null) }).c, 9)).toBeNull();
    await expect(dados.lerFilhosAbertos(cliente({ contar_filhos_abertos: ok({ abertos: 1, restritos: 0, ids: [1] }) }).c, 9)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.resolverComFilhos(cliente({ resolver_com_filhos: ok({ resolvidos: 1, recusados: 0, numeros: [] }) }).c, 9, 1, 'c')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test.each([
    ['42501', null, 'sem_permissao', 'Só quem atende o incidente pai'],
    ['P0002', null, 'nao_encontrado', 'não foi encontrado'],
    ['40001', null, 'conflito_de_versao', 'mudou desde'],
    ['22023', null, 'entrada_invalida', 'Escreva a resposta'],
    ['23514', 'pai', 'regra_violada', 'Resolva o incidente pai'],
    ['23514', null, 'regra_violada', 'não puderam'],
    ['54000', 'teto', 'regra_violada', 'mais de 100'],
    ['54000', 'limite', 'limite_de_taxa', ''],
  ])('a recusa %s (%s) vira %s', async (code, details, codigo, trecho) => {
    const r = await dados.resolverComFilhos(cliente({ resolver_com_filhos: erro(code, details) }).c, 9, 1, 'c');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro.codigo).toBe(codigo);
      expect(r.erro.message).toContain(trecho);
    }
  });
});
