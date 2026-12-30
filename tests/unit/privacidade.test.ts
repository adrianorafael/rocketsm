/**
 * Spec 0034, seção 19 (PEND-146): o contato da política de privacidade.
 * Pede só as três colunas, pelo nome; o texto padrão da instalação nova não
 * é nome de empresa; o encarregado só com nome e e-mail; resposta com
 * coluna a mais é falha de dependência.
 */
import { describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { lerContatoDaPrivacidade } from '@/lib/dados/privacidade';
import { lerCorDaInstalacao } from '@/lib/dados/catalogo';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

function cliente(resposta: { data: unknown; error: unknown } | Error) {
  const pedidos: unknown[] = [];
  const c = {
    from(tabela: string) {
      pedidos.push(tabela);
      return {
        select(colunas: string) {
          pedidos.push(colunas);
          return {
            eq(coluna: string, valor: boolean) {
              pedidos.push([coluna, valor]);
              return { maybeSingle: () => (resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta)) };
            },
          };
        },
      };
    },
  };
  return { c, pedidos };
}

const linha = (x: Record<string, unknown>) => ({ data: { nome_empresa: 'Rocket', dpo_nome: 'Joana', dpo_email: 'dpo\u0040x.example', ...x }, error: null });

describe('contato da política de privacidade', () => {
  test('pede só as três colunas da linha da instalação', async () => {
    const { c, pedidos } = cliente(linha({}));
    expect(await lerContatoDaPrivacidade(c)).toEqual({ empresa: 'Rocket', encarregado: { nome: 'Joana', email: 'dpo\u0040x.example' } });
    expect(pedidos).toEqual(['instalacao', 'nome_empresa, dpo_nome, dpo_email', ['id', true]]);
  });

  test('o texto padrão e o encarregado incompleto ficam de fora', async () => {
    expect(await lerContatoDaPrivacidade(cliente(linha({ nome_empresa: 'Empresa não configurada', dpo_email: null })).c))
      .toEqual({ empresa: null, encarregado: null });
    expect(await lerContatoDaPrivacidade(cliente({ data: null, error: null }).c)).toEqual({ empresa: null, encarregado: null });
  });

  test('erro, exceção e coluna a mais são falha de dependência', async () => {
    await expect(lerContatoDaPrivacidade(cliente({ data: null, error: { code: '42501' } }).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(lerContatoDaPrivacidade(cliente(new Error('rede')).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(lerContatoDaPrivacidade(cliente(linha({ permite_demo: true })).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('cor da instalação (spec 0032, seção 17)', () => {
  test('pede só a coluna da cor e devolve o texto, ou null sem a linha', async () => {
    const { c, pedidos } = cliente({ data: { cor_primaria: '#1E2B47' }, error: null });
    expect(await lerCorDaInstalacao(c as never)).toBe('#1E2B47');
    expect(pedidos).toEqual(['instalacao', 'cor_primaria', ['id', true]]);
    expect(await lerCorDaInstalacao(cliente({ data: null, error: null }).c as never)).toBeNull();
  });
  test('erro, exceção e forma errada são falha de dependência', async () => {
    for (const r of [{ data: null, error: { code: '42501' } }, new Error('rede'), { data: { cor_primaria: 1 }, error: null }]) {
      await expect(lerCorDaInstalacao(cliente(r).c as never)).rejects.toBeInstanceOf(FalhaDeDependencia);
    }
  });
  test('o acesso aos dados expõe a leitura', async () => {
    const { aplicarAmbiente } = await import('./apoio/ambiente');
    aplicarAmbiente(vi.stubEnv);
    const { criarAcessoDados } = await import('@/lib/dados');
    const { c } = cliente({ data: { cor_primaria: '#1E2B47' }, error: null });
    expect(await criarAcessoDados(c as never).catalogo.lerCorDaInstalacao()).toBe('#1E2B47');
  });
});

