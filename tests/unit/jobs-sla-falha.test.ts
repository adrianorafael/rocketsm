/**
 * PEND-605: o relógio com erro não derruba a etapa de SLA. O banco devolve
 * `relogios_com_falha`; o tique mantém a etapa `ok`, guarda a lista na
 * contagem, fora da soma de itens, e manda um erro ao log só com o código.
 */
import { describe, expect, test } from 'vitest';
import { criarFilasFalsas } from './jobs-filas-falsas';
import { executarTique, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import { criarProvedorEmailFalso } from '@/lib/integracoes/email/falso';

function cenario(resposta: Record<string, unknown>) {
  const relogio = { agora: Date.parse('2027-01-26T12:00:00Z') };
  const banco = criarFilasFalsas(relogio);
  banco.filas.avaliarSlas = async () => resposta;
  const erros: Array<[string, Record<string, unknown>]> = [];
  const dep: DependenciasTique = {
    filas: banco.filas, email: criarProvedorEmailFalso(), plano: 'pro', agora: () => new Date(relogio.agora), aleatorio: () => 0.5,
    log: { info: () => undefined, erro: (evento, campos) => { erros.push([evento, { ...campos }]); } },
  };
  return { dep, erros };
}

describe('PEND-605 relógio com falha na etapa de SLA', () => {
  test('a etapa continua ok, com a lista na contagem e o erro no log', async () => {
    const falhas = [{ relogio_id: 7, erro: '23514' }];
    const { dep, erros } = cenario({ recalculados: 1, alertas: 2, violacoes: 1, escalonamentos: 0, tique_atrasado: false, relogios_com_falha: falhas });
    const r = await executarTique(dep, { chaveExecucao: 'sla-1' });
    expect(r).toMatchObject({ etapas: { sla: { resultado: 'ok', alertas: 2, relogios_com_falha: falhas } } });
    expect(erros).toContainEqual(['job.sla_relogio_falhou', expect.objectContaining({ job: 'tique.sla', codigo_erro: 'relogio_com_falha' })]);
    expect(JSON.stringify(erros)).not.toContain('23514');
  });

  test('sem falha (ou com a resposta antiga, sem a chave) não há erro do SLA no log', async () => {
    for (const resposta of [{ recalculados: 0, relogios_com_falha: [] }, { recalculados: 0 }]) {
      const { dep, erros } = cenario(resposta);
      await executarTique(dep, { chaveExecucao: 'sla-2' });
      expect(erros.map(([e]) => e)).not.toContain('job.sla_relogio_falhou');
    }
  });
});
