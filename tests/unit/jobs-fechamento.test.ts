// Etapa `fechamento` do tique (spec 0024, RF-IN38; CT-IN38).
import { describe, expect, test, vi } from 'vitest';
import { executarTique, LOTE_DE_FECHAMENTO, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import { criarRepositorioIncidentes } from '@/lib/dados/filas';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { criarFilasFalsas } from './jobs-filas-falsas';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ env: {} }));

function tique(incidentes?: DependenciasTique['incidentes']): DependenciasTique {
  const agora = Date.parse('2026-12-22T12:00:00Z');
  return {
    filas: criarFilasFalsas({ agora }).filas, email: null, plano: 'pro', agora: () => new Date(agora),
    log: { info: () => undefined, erro: () => undefined }, ...(incidentes ? { incidentes } : {}),
  };
}

describe('etapa fechamento (CT-IN38)', () => {
  test('roda antes do despacho, com o lote, e soma os fechados como itens', async () => {
    const fecharConfirmados = vi.fn(() => Promise.resolve({ fechados: 3, falhas: 1 }));
    const r = await executarTique(tique({ fecharConfirmados }));
    expect(fecharConfirmados).toHaveBeenCalledWith(LOTE_DE_FECHAMENTO);
    if (r.status === 'repetido') throw new Error('repetido');
    expect(r.etapas.fechamento).toEqual({ resultado: 'ok', fechados: 3, falhas: 1 });
    const nomes = Object.keys(r.etapas);
    expect(nomes.indexOf('fechamento')).toBeLessThan(nomes.indexOf('despacho'));
  });

  test('falha da etapa não impede as outras; sem repositório fica desligada', async () => {
    const r = await executarTique(tique({ fecharConfirmados: () => Promise.reject(new Error('x')) }));
    expect(r).toMatchObject({ status: 'parcial', etapas: { fechamento: { resultado: 'erro' }, despacho: { resultado: 'ok' } } });
    expect(await executarTique(tique())).toMatchObject({ etapas: { fechamento: { resultado: 'desligada' } } });
  });

  test('o repositório recusa resposta fora do formato', async () => {
    const sql = ((resposta: unknown) => (() => Promise.resolve([{ r: resposta }])) as never);
    expect(await criarRepositorioIncidentes(sql({ fechados: 1, falhas: 0 })).fecharConfirmados(5)).toEqual({ fechados: 1, falhas: 0 });
    await expect(criarRepositorioIncidentes(sql({ fechados: 1 })).fecharConfirmados(5)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});
