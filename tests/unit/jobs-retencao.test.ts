// Etapa `retencao` do tique e repositório da retenção (spec 0008: RF-L05 a
// RF-L07; CT-L12). Repositórios em memória com a semântica das funções de
// privado; as regras do SQL em si estão provadas em qa/banco/lgpd.sql.
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { criarFilasFalsas } from './jobs-filas-falsas';
import { executarRetencaoDoDia, processarPendencias, type PortaLgpdExterna } from '@/lib/casos-de-uso/jobs/retencao';
import { executarTique, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import type { PendenciaExterna, RepositorioRetencao, ResultadoDePendencia } from '@/lib/dados/retencao';

vi.mock('server-only', () => ({}));
beforeAll(() => aplicarAmbiente(vi.stubEnv));

// 03:20 em São Paulo; 02:00 é antes da janela.
const DEPOIS = Date.parse('2026-12-06T06:20:00Z');
const ANTES = Date.parse('2026-12-06T05:00:00Z');

function retencaoFalsa(rodadas: Record<string, unknown>[] = [{ eventos_limite: 3, registros_anonimizados: 1, registros_adiados: 2, restantes: 0 }]) {
  const pendencias: (PendenciaExterna & { concluida?: ResultadoDePendencia; erro?: string })[] = [];
  const chamadas: Date[] = [];
  const falhas: { executar?: Error; fuso?: string } = {};
  const repo: RepositorioRetencao = {
    async fusoDaInstalacao() { return falhas.fuso ?? 'America/Sao_Paulo'; },
    async executar(agora) {
      if (falhas.executar) throw falhas.executar;
      chamadas.push(agora);
      return rodadas[Math.min(chamadas.length - 1, rodadas.length - 1)]!;
    },
    async reservarPendencias(lote) {
      return pendencias.filter((p) => !p.concluida).slice(0, lote).map((p) => ({ id: p.id, tipo: p.tipo, bucket: p.bucket, alvo: p.alvo, tentativas: p.tentativas }));
    },
    async concluirPendencia(id, resultado, erro) {
      const p = pendencias.find((x) => x.id === id)!;
      if (resultado === 'falha') { p.tentativas++; p.erro = erro; return true; }
      if (resultado === 'ok') p.concluida = 'ok';
      return true;
    },
    async limparAcessosVencidos() { return 0; },
  };
  return { repo, pendencias, chamadas, falhas };
}

function cenario(opcoes: { agora?: number; rodadas?: Record<string, unknown>[]; porta?: PortaLgpdExterna | null } = {}) {
  const relogio = { agora: opcoes.agora ?? DEPOIS };
  const banco = criarFilasFalsas(relogio);
  const r = retencaoFalsa(opcoes.rodadas);
  const dep = { filas: banco.filas, retencao: r.repo, porta: opcoes.porta, agora: () => new Date(relogio.agora) };
  return { relogio, banco, r, dep };
}

describe('janela e chave do dia (RF-L06)', () => {
  test('antes das 03:15 locais não roda nem abre execução', async () => {
    const { banco, r, dep } = cenario({ agora: ANTES });
    expect(await executarRetencaoDoDia(dep)).toEqual({ itens: 0, contagem: { situacao: 'fora_da_janela', pendencias: 'sem_adaptador' } });
    expect(banco.execucoes).toHaveLength(0);
    expect(r.chamadas).toHaveLength(0);
  });

  test('depois das 03:15 roda uma vez, grava a execução com a chave e não repete no mesmo dia', async () => {
    const { banco, r, dep, relogio } = cenario();
    const res = await executarRetencaoDoDia(dep);
    expect(res).toMatchObject({ itens: 4, contagem: { situacao: 'executada', execucao_id: 1, chave: '2026-12-06', chamadas: 1, eventos_limite: 3 } });
    expect(r.chamadas.map((d) => d.toISOString())).toEqual(['2026-12-06T06:20:00.000Z']);
    expect(banco.execucoes[0]).toMatchObject({ chave: '2026-12-06', resultado: 'ok', itens: 4 });
    expect(banco.execucoes[0]!.detalhes).toMatchObject({ chave: '2026-12-06', abandonadas_fechadas: 0, restantes: 0 });
    relogio.agora += 3_600_000;
    expect(await executarRetencaoDoDia(dep)).toMatchObject({ itens: 0, contagem: { situacao: 'ja_executada', chave: '2026-12-06' } });
    expect(r.chamadas).toHaveLength(1);
    relogio.agora += 24 * 3_600_000;
    expect(await executarRetencaoDoDia(dep)).toMatchObject({ contagem: { situacao: 'executada', chave: '2026-12-07' } });
  });

  test('execução concorrente (23505) conta em andamento; outro erro sobe', async () => {
    const { banco, dep } = cenario();
    banco.filas.iniciarExecucao = async () => { throw Object.assign(new Error('duplicada'), { code: '23505' }); };
    expect(await executarRetencaoDoDia(dep)).toMatchObject({ itens: 0, contagem: { situacao: 'em_andamento' } });
    banco.filas.iniciarExecucao = async () => { throw new TypeError('x'); };
    await expect(executarRetencaoDoDia(dep)).rejects.toBeInstanceOf(TypeError);
  });

  test('fecha antes a execução presa e conta em detalhes', async () => {
    const { banco, dep } = cenario();
    banco.execucoes.push({ id: 1, resultado: 'em_execucao', presa: true });
    await executarRetencaoDoDia(dep);
    expect(banco.execucoes[1]!.detalhes).toMatchObject({ abandonadas_fechadas: 1 });
  });
});

describe('lote e orçamento (RF-L05, RF-L06)', () => {
  test('repete enquanto houver restantes e soma as contagens', async () => {
    const { banco, r, dep } = cenario({ rodadas: [{ eventos_limite: 500, restantes: 700 }, { eventos_limite: 500, restantes: 200 }, { eventos_limite: 200, restantes: 0 }] });
    const res = await executarRetencaoDoDia(dep);
    expect(r.chamadas).toHaveLength(3);
    expect(res.contagem).toMatchObject({ eventos_limite: 1200, restantes: 0, chamadas: 3 });
    expect(banco.execucoes[0]).toMatchObject({ resultado: 'ok', itens: 1200 });
  });

  test('para no orçamento de 30 s e fecha parcial com o que restou', async () => {
    const { banco, r, dep, relogio } = cenario({ rodadas: [{ eventos_limite: 500, restantes: 10_000 }] });
    r.repo.executar = async (agora) => { r.chamadas.push(agora); relogio.agora += 11_000; return { eventos_limite: 500, restantes: 10_000 }; };
    const res = await executarRetencaoDoDia(dep);
    expect(r.chamadas).toHaveLength(3);
    expect(res.contagem).toMatchObject({ restantes: 10_000 });
    expect(banco.execucoes[0]).toMatchObject({ resultado: 'parcial' });
  });

  test('para quando a chamada não andou (só adiados), sem repetir a auditoria', async () => {
    const { banco, r, dep } = cenario({ rodadas: [{ eventos_limite: 0, registros_adiados: 600, restantes: 600 }] });
    await executarRetencaoDoDia(dep);
    expect(r.chamadas).toHaveLength(1);
    expect(banco.execucoes[0]).toMatchObject({ resultado: 'parcial', itens: 0 });
  });

  test('o prazo do tique, menor que o orçamento, também para', async () => {
    const { r, dep, relogio } = cenario({ rodadas: [{ restantes: 5 }] });
    r.repo.executar = async (agora) => { r.chamadas.push(agora); relogio.agora += 1_000; return { eventos_limite: 1, restantes: 5 }; };
    await executarRetencaoDoDia(dep, new Date(DEPOIS + 1_500));
    expect(r.chamadas).toHaveLength(2);
  });

  test('erro do banco fecha a execução como erro e sobe', async () => {
    const { banco, r, dep } = cenario();
    r.falhas.executar = Object.assign(new Error('x'), { code: '57014' });
    await expect(executarRetencaoDoDia(dep)).rejects.toMatchObject({ code: '57014' });
    expect(banco.execucoes[0]).toMatchObject({ resultado: 'erro', itens: 0, erro: '57014' });
  });
});

describe('pendências externas (RF-L07)', () => {
  function comPendencias() {
    const c = cenario({ agora: ANTES });
    c.r.pendencias.push(
      { id: 1, tipo: 'auth_anonimizar', bucket: null, alvo: 'u1', tentativas: 0 },
      { id: 2, tipo: 'storage_remover', bucket: 'anexos', alvo: 'tarefas/9/a.png', tentativas: 0 },
      { id: 3, tipo: 'storage_remover', bucket: null, alvo: 'perfis/u1.png', tentativas: 0 },
      { id: 4, tipo: 'storage_remover', bucket: 'outro', alvo: 'x', tentativas: 0 },
    );
    return c;
  }

  test('sem porta, nada é reservado', async () => {
    const { r, dep } = comPendencias();
    const reservar = vi.spyOn(r.repo, 'reservarPendencias');
    expect(await processarPendencias(dep)).toEqual({ pendencias: 'sem_adaptador' });
    expect(reservar).not.toHaveBeenCalled();
  });

  test('com porta: conclui, conta falha com o código e devolve o que o adaptador não trata', async () => {
    const contas: string[] = [];
    const objetos: string[] = [];
    const porta: PortaLgpdExterna = {
      async anonimizarConta(id) { contas.push(id); },
      removerObjeto(bucket, caminho) {
        if (bucket === 'outro') return Promise.reject(Object.assign(new Error('x'), { code: 'storage_404' }));
        objetos.push(`${bucket}/${caminho}`);
        return bucket === 'anexos' ? Promise.resolve() : null;
      },
    };
    const { r, dep } = comPendencias();
    expect(await processarPendencias({ ...dep, porta })).toEqual({ pendencias_ok: 2, pendencias_falha: 1, pendencias_sem_adaptador: 1 });
    expect(contas).toEqual(['u1']);
    expect(objetos).toEqual(['anexos/tarefas/9/a.png']);
    expect(r.pendencias.map((p) => p.concluida ?? p.erro ?? p.tentativas)).toEqual(['ok', 'ok', 0, 'storage_404']);
    porta.anonimizarConta = async () => { throw new Error('sem código'); };
    r.pendencias.push({ id: 5, tipo: 'auth_anonimizar', bucket: null, alvo: 'u2', tentativas: 0 });
    await processarPendencias({ ...dep, porta });
    expect(r.pendencias.find((p) => p.id === 5)!.erro).toBe('Error');
    porta.anonimizarConta = async () => { throw 'texto'; };
    await processarPendencias({ ...dep, porta });
    expect(r.pendencias.find((p) => p.id === 5)!.erro).toBe('desconhecido');
  });
});

describe('no tique (ADR 0030)', () => {
  function tique(opcoes: { agora?: number; retencao?: boolean } = {}) {
    const c = cenario({ agora: opcoes.agora });
    const logs: unknown[][] = [];
    const dep: DependenciasTique = {
      filas: c.banco.filas, email: null, plano: 'pro', agora: c.dep.agora,
      log: { info: (...a) => void logs.push(['info', ...a]), erro: (...a) => void logs.push(['erro', ...a]) },
      ...(opcoes.retencao === false ? {} : { retencao: { retencao: c.r.repo, porta: null } }),
    };
    return { ...c, dep, logs };
  }

  test('roda depois de envios e grava a contagem na execução do tique', async () => {
    const { banco, dep } = tique();
    const r = await executarTique(dep);
    expect(r).toMatchObject({ status: 'ok', etapas: { retencao: { resultado: 'ok', situacao: 'executada', eventos_limite: 3 } } });
    const ordem = Object.keys(banco.execucoes.find((e) => e.chave === undefined)!.detalhes!.etapas as object);
    expect(ordem.indexOf('retencao')).toBe(ordem.indexOf('envios') + 2);
    expect(banco.execucoes.filter((e) => e.chave === '2026-12-06')).toHaveLength(1);
  });

  test('erro na retenção deixa o tique parcial e vai para o log com o código', async () => {
    const { r, dep, logs } = tique();
    r.falhas.fuso = 'Lugar/Nenhum';
    expect(await executarTique(dep)).toMatchObject({ status: 'parcial', etapas: { retencao: { resultado: 'erro', codigo: 'RangeError' } } });
    expect(logs.find((l) => l[0] === 'erro')).toEqual(['erro', 'job.etapa', { job: 'tique.retencao', execucao_id: 1, codigo_erro: 'RangeError' }]);
  });

  test('sem o repositório a etapa fica desligada e não conta para o resultado', async () => {
    const { banco, dep } = tique({ retencao: false });
    banco.falhas.sla = new Error('a');
    banco.falhas.despacho = new Error('b');
    banco.falhas.envios = new Error('c');
    banco.falhas.entregas = new Error('d');
    expect(await executarTique(dep)).toMatchObject({ status: 'erro', etapas: { retencao: { resultado: 'desligada' } } });
  });
});

describe('repositório sobre o driver (lib/dados/retencao.ts)', () => {
  function sqlFalso(respostas: (texto: string) => unknown[]) {
    const consultas: { texto: string; valores: unknown[] }[] = [];
    const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = partes.join('$');
      consultas.push({ texto, valores });
      return Promise.resolve(respostas(texto));
    }) as unknown as import('@/lib/dados/limite').ExecutorSql;
    return { sql, consultas };
  }

  test('chama as funções de privado com os parâmetros e converte', async () => {
    const { criarRepositorioRetencao } = await import('@/lib/dados/retencao');
    const { sql, consultas } = sqlFalso((t) => {
      if (t.includes('fuso_da_instalacao')) return [{ r: 'America/Recife' }];
      if (t.includes('executar_retencao')) return [{ r: { restantes: 1 } }];
      if (t.includes('reservar_pendencias_lgpd')) return [{ id: '7', tipo: 'auth_anonimizar', bucket: null, alvo: 'u', tentativas: 2 }];
      return [{ r: true }];
    });
    const repo = criarRepositorioRetencao(sql);
    const agora = new Date('2026-12-06T06:20:00Z');
    expect(await repo.fusoDaInstalacao()).toBe('America/Recife');
    expect(await repo.executar(agora, 500, 100, 50)).toEqual({ restantes: 1 });
    expect(await repo.reservarPendencias(50, 120)).toEqual([{ id: 7, tipo: 'auth_anonimizar', bucket: null, alvo: 'u', tentativas: 2 }]);
    expect(await repo.concluirPendencia(7, 'falha', 'storage_404')).toBe(true);
    expect(await repo.concluirPendencia(7, 'ok')).toBe(true);
    expect(consultas.map((c) => c.valores)).toEqual([[], [agora, 500, 100, 50], [50, 120], [7, 'falha', 'storage_404'], [7, 'ok', null]]);
  });

  test('respostas vazias têm padrão seguro', async () => {
    const { criarRepositorioRetencao } = await import('@/lib/dados/retencao');
    const repo = criarRepositorioRetencao(sqlFalso(() => []).sql);
    expect(await repo.fusoDaInstalacao()).toBe('America/Sao_Paulo');
    expect(await repo.executar(new Date(), 1, 1, 1)).toEqual({});
    expect(await repo.reservarPendencias(1, 10)).toEqual([]);
    expect(await repo.concluirPendencia(1, 'ok')).toBe(false);
  });
});

describe('limpeza dos acessos na retenção (spec 0030, E7)', () => {
  test('repete enquanto o lote vem cheio, fica fora dos itens e a falha não derruba a retenção', async () => {
    const lotes = [10_000, 3];
    const { r, dep } = cenario();
    r.repo.limparAcessosVencidos = async () => lotes.shift() ?? 0;
    const sai = await executarRetencaoDoDia(dep);
    expect(sai.itens).toBe(4);
    expect(sai.contagem).toMatchObject({ acessos_apagados: 10_003 });
    const outro = cenario();
    outro.r.repo.limparAcessosVencidos = async () => { throw Object.assign(new Error('x'), { code: '57014' }); };
    expect(await executarRetencaoDoDia(outro.dep)).toMatchObject({ itens: 4, contagem: { situacao: 'executada', acessos: '57014' } });
  });
});
