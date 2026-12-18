// Etapa `fatores` do tique (spec 0021, RF-D25; CT-D16): repassa o lote às
// duas funções de privado pela conexão dos jobs, soma as contagens, roda
// antes de `envios` e fica `desligada` sem o repositório. As regras (trava
// da pessoa, janela de 10 minutos, texto fixo) estão provadas no ensaio
// (qa/banco/administracao-telas.sql, TAD14 e TAD16).
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { criarFilasFalsas } from './jobs-filas-falsas';
import { LOTE_DOS_FATORES, processarFatores } from '@/lib/casos-de-uso/jobs/fatores';
import { executarTique, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import type { RepositorioFatores } from '@/lib/dados/contas';
import type { ExecutorSql } from '@/lib/dados/limite';

vi.mock('server-only', () => ({}));
beforeAll(() => aplicarAmbiente(vi.stubEnv));

function fatoresFalsos() {
  const chamadas: [string, number][] = [];
  const repo: RepositorioFatores = {
    async conferirFatoresConhecidos(lote) {
      chamadas.push(['fatores', lote]);
      return { regravadas: 1, avisadas: 2, adiadas: 3 };
    },
    async avisarTrocasDeSenha(lote) {
      chamadas.push(['senhas', lote]);
      return { consolidadas: 4, avisadas: 5, adiadas: 6 };
    },
  };
  return { repo, chamadas };
}

describe('etapa fatores (CT-D16)', () => {
  test('primeiro os fatores, depois as senhas, com o lote; itens somam o que mudou ou avisou', async () => {
    const f = fatoresFalsos();
    expect(await processarFatores({ fatores: f.repo })).toEqual({
      itens: 1 + 2 + 4 + 5,
      contagem: {
        fatores_regravados: 1, fatores_avisados: 2, fatores_adiados: 3, senhas_consolidadas: 4, senhas_avisadas: 5, senhas_adiadas: 6,
      },
    });
    expect(f.chamadas).toEqual([['fatores', LOTE_DOS_FATORES], ['senhas', LOTE_DOS_FATORES]]);
  });

  function tique(fatores?: RepositorioFatores) {
    const banco = criarFilasFalsas({ agora: Date.parse('2026-12-10T12:00:00Z') });
    const dep: DependenciasTique = {
      filas: banco.filas, email: null, plano: 'pro', agora: () => new Date('2026-12-10T12:00:00Z'),
      log: { info: () => undefined, erro: () => undefined }, ...(fatores ? { fatores: { fatores } } : {}),
    };
    return dep;
  }
  test('no tique: roda antes de envios, desligada sem o repositório, e o erro deixa o tique parcial', async () => {
    const r = await executarTique(tique(fatoresFalsos().repo));
    expect(r).toMatchObject({ status: 'ok', etapas: { fatores: { resultado: 'ok', fatores_avisados: 2, senhas_avisadas: 5 } } });
    const nomes = Object.keys((r as { etapas: Record<string, unknown> }).etapas);
    expect(nomes.indexOf('fatores')).toBeLessThan(nomes.indexOf('envios'));
    expect(await executarTique(tique())).toMatchObject({ etapas: { fatores: { resultado: 'desligada' } } });
    const quebrado = fatoresFalsos().repo;
    quebrado.avisarTrocasDeSenha = async () => { throw Object.assign(new Error('x'), { code: '08006' }); };
    expect(await executarTique(tique(quebrado))).toMatchObject({ status: 'parcial', etapas: { fatores: { resultado: 'erro', codigo: '08006' } } });
  });

  test('o repositório chama as duas funções de privado com o lote e lê o jsonb', async () => {
    const { criarRepositorioFatores } = await import('@/lib/dados/contas');
    const consultas: { texto: string; valores: unknown[] }[] = [];
    const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = partes.join('$');
      consultas.push({ texto, valores });
      if (texto.includes('conferir_fatores_conhecidos')) return Promise.resolve([{ r: { regravadas: 2, avisadas: 1, adiadas: 0 } }]);
      return Promise.resolve([{ r: { consolidadas: 3, avisadas: 0, adiadas: 1 } }]);
    }) as unknown as ExecutorSql;
    const repo = criarRepositorioFatores(sql);
    expect(await repo.conferirFatoresConhecidos(50)).toEqual({ regravadas: 2, avisadas: 1, adiadas: 0 });
    expect(await repo.avisarTrocasDeSenha(50)).toEqual({ consolidadas: 3, avisadas: 0, adiadas: 1 });
    expect(consultas.map((c) => [c.texto.includes('privado.conferir_fatores_conhecidos') || c.texto.includes('privado.avisar_trocas_de_senha'), c.valores]))
      .toEqual([[true, [50]], [true, [50]]]);
  });

  // R020B-09: a forma inesperada é falha de dependência, nunca zeros; as duas funções rodam por si.
  test.each([
    ['sem uma chave', { regravadas: 2, avisadas: 1 }],
    ['texto no lugar do número', { regravadas: 2, avisadas: '1', adiadas: 0 }],
    ['chave a mais', { regravadas: 2, avisadas: 1, adiadas: 0, outra: 1 }],
    ['nulo', null],
  ])('o repositório recusa a resposta %s com FalhaDeDependencia', async (_nome, r) => {
    const { criarRepositorioFatores } = await import('@/lib/dados/contas');
    const { FalhaDeDependencia } = await import('@/lib/dominio/erros');
    const sql = (() => Promise.resolve([{ r }])) as unknown as ExecutorSql;
    await expect(criarRepositorioFatores(sql).conferirFatoresConhecidos(10)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('a falha dos fatores não impede as senhas: as duas rodam, cada falha vai ao log, e a primeira sobe', async () => {
    const f = fatoresFalsos();
    f.repo.conferirFatoresConhecidos = async (lote) => { f.chamadas.push(['fatores', lote]); throw Object.assign(new Error('x'), { code: 'XX000' }); };
    const erros: [string, unknown][] = [];
    const log = { info: () => undefined, erro: (evento: string, campos?: unknown) => { erros.push([evento, campos]); } };
    await expect(processarFatores({ fatores: f.repo }, { log, execucaoId: 7 })).rejects.toMatchObject({ code: 'XX000' });
    expect(f.chamadas).toEqual([['fatores', LOTE_DOS_FATORES], ['senhas', LOTE_DOS_FATORES]]);
    expect(erros).toEqual([['job.etapa', { job: 'tique.fatores.fatores', execucao_id: 7, codigo_erro: 'XX000' }]]);
  });
});
