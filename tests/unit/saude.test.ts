// Verificação de saúde (spec 0001: RF-F09; CT-013 a CT-018; SD-087, REV-027).
import { describe, expect, test, vi } from 'vitest';
import { estadoDaSaude, statusHttpDaSaude } from '@/lib/dominio/saude';
import { verificarSaude } from '@/lib/casos-de-uso/saude/verificar-saude';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));
const { lerSaude } = await import('@/lib/dados/saude');

/** Cliente falso: devolve a resposta dada, ou espera o aborto. */
function cliente(resposta: { data: unknown; error: unknown } | 'trava' | 'lanca') {
  return {
    rpc: (nome: 'saude') => ({
      abortSignal: (sinal: AbortSignal) => {
        expect(nome).toBe('saude');
        if (resposta === 'lanca') return Promise.reject(new TypeError('fetch failed'));
        if (resposta === 'trava') {
          return new Promise<{ data: unknown; error: unknown }>((_, rejeitar) => {
            sinal.addEventListener('abort', () => rejeitar(sinal.reason));
          });
        }
        return Promise.resolve(resposta);
      },
    }),
  };
}

describe('domínio', () => {
  test('ok só com banco_ok verdadeiro (CT-013)', () => {
    expect(estadoDaSaude({ banco_ok: true })).toBe('ok');
    expect(estadoDaSaude({ banco_ok: false })).toBe('falha');
    expect(estadoDaSaude({ banco_ok: null })).toBe('falha');
    expect(estadoDaSaude(null)).toBe('falha');
    expect(statusHttpDaSaude('ok')).toBe(200);
    expect(statusHttpDaSaude('falha')).toBe(503);
  });
});

describe('lib/dados/saude.ts', () => {
  test('descarta fila_ok e sla_ok mesmo quando a RPC os traz (REV-027, CT-014)', async () => {
    const leitura = await lerSaude(cliente({ data: [{ banco_ok: true, fila_ok: false, sla_ok: false }], error: null }), AbortSignal.timeout(1000));
    expect(leitura).toEqual({ banco_ok: true });
  });

  test('erro do banco, exceção de rede e formato inesperado viram FalhaDeDependencia (CT-015)', async () => {
    const sinal = AbortSignal.timeout(1000);
    await expect(lerSaude(cliente({ data: null, error: { message: 'x' } }), sinal)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(lerSaude(cliente('lanca'), sinal)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(lerSaude(cliente({ data: [{ banco_ok: 'sim' }], error: null }), sinal)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(lerSaude(cliente({ data: [{ banco_ok: true }, { banco_ok: true }], error: null }), sinal)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('lista vazia é leitura nula', async () => {
    expect(await lerSaude(cliente({ data: [], error: null }), AbortSignal.timeout(1000))).toBeNull();
  });
});

describe('caso de uso', () => {
  const contexto = (ler: (s: AbortSignal) => Promise<{ banco_ok: boolean | null } | null>) => ({ dados: { saude: { ler } } });

  test('ok e falha (CT-016)', async () => {
    expect(await verificarSaude(contexto(async () => ({ banco_ok: true })))).toEqual({ estado: 'ok' });
    expect(await verificarSaude(contexto(async () => null))).toEqual({ estado: 'falha', motivo: 'banco_sem_resposta' });
  });

  test('banco que não responde no tempo limite vira falha, sem esperar (CT-017)', async () => {
    const inicio = Date.now();
    const r = await verificarSaude({ dados: { saude: { ler: (s) => lerSaude(cliente('trava'), s) } } }, 50);
    expect(r.estado).toBe('falha');
    if (r.estado === 'falha') expect(r.motivo).toBe('banco_indisponivel');
    expect(Date.now() - inicio).toBeLessThan(1000);
  });

  test('defeito inesperado também vira falha, nunca exceção (CT-018)', async () => {
    const r = await verificarSaude(contexto(async () => {
      throw new RangeError('x');
    }));
    expect(r).toMatchObject({ estado: 'falha', motivo: 'defeito' });
  });
});
