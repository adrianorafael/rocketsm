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
