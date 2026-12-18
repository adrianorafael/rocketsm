// POST /api/interno/tique (spec 0005, CT-S49 a CT-S52): segredo em tempo
// constante, falha fechada sem CRON_SECRET, ce-id como chave da ocorrência e
// nenhum detalhe no corpo.
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const estado = vi.hoisted(() => ({
  env: { CRON_SECRET: 'segredo-de-teste-com-32-caracteres' as string | undefined }, // scan-secrets:allow (fictício)
  chamadas: [] as Array<{ chaveExecucao?: string; prazoMs?: number }>,
  resposta: { status: 'ok' } as unknown,
  lancar: false,
  logs: [] as Array<[string, string, Record<string, unknown> | undefined]>,
  limite: { cabe: true, lancar: false, chamadas: [] as Array<[string, string]> },
}));
vi.mock('@/lib/dados/limite', () => ({
  limitador: () => ({
    permitir: async (regra: { prefixo: string }, valor: string) => {
      estado.limite.chamadas.push([regra.prefixo, valor]);
      if (estado.limite.lancar) throw new Error('banco fora');
      return estado.limite.cabe;
    },
  }),
}));
vi.mock('@/lib/env', () => ({ env: estado.env }));
vi.mock('@/lib/observabilidade', () => ({
  CABECALHO_CORRELACAO: 'x-feedsm-correlacao',
  idCorrelacaoDe: () => '0b9e6c1e-1f2a-4c3d-8e4f-000000000009',
  pilhaSemMensagem: () => undefined,
  log: {
    aviso: (e: string, c?: Record<string, unknown>) => estado.logs.push(['aviso', e, c]),
    erro: (e: string, c?: Record<string, unknown>) => estado.logs.push(['erro', e, c]),
  },
}));
vi.mock('@/lib/casos-de-uso/jobs/dependencias', () => ({ dependenciasDosJobs: () => ({}) }));
vi.mock('@/lib/casos-de-uso/jobs/tique', () => ({
  executarTique: async (_dep: unknown, opcoes: { chaveExecucao?: string; prazoMs?: number }) => {
    estado.chamadas.push(opcoes);
    if (estado.lancar) throw new Error('banco fora');
    return estado.resposta;
  },
}));

const rota = await import('@/app/api/interno/tique/route');
const pedir = (cabecalhos: Record<string, string> = {}) =>
  rota.POST(new Request('https://exemplo.test/api/interno/tique', { method: 'POST', headers: cabecalhos }));
const AUTORIZADO = { authorization: `Bearer ${estado.env.CRON_SECRET}` };

beforeEach(() => {
  estado.env.CRON_SECRET = 'segredo-de-teste-com-32-caracteres'; // scan-secrets:allow (fictício)
  estado.chamadas.length = 0;
  estado.logs.length = 0;
  estado.resposta = { status: 'ok' };
  estado.lancar = false;
  estado.limite.cabe = true;
  estado.limite.lancar = false;
  estado.limite.chamadas.length = 0;
});

describe('limite de taxa do tique (PEND-029)', () => {
  test('CT-S58 acima do limite: 429 antes do segredo, mesmo com o segredo certo, sem motivo no corpo', async () => {
    estado.limite.cabe = false;
    const r = await pedir({ ...AUTORIZADO, 'x-real-ip': '203.0.113.7' });
    expect(r.status).toBe(429);
    expect(r.headers.get('retry-after')).toBe('300');
    expect(await r.json()).toEqual({ estado: 'nao_autorizado' });
    expect(estado.chamadas).toHaveLength(0);
    expect(estado.limite.chamadas).toEqual([['tique_ip', '203.0.113.7']]);
  });

  test('CT-S59 tentativa com segredo errado também conta no balde', async () => {
    const r = await pedir({ authorization: 'Bearer ERRADO-DE-TESTE-0000', 'x-real-ip': '203.0.113.7' }); // scan-secrets:allow (fictício)
    expect(r.status).toBe(401);
    expect(estado.limite.chamadas).toEqual([['tique_ip', '203.0.113.7']]);
  });

  test('CT-J03 IPv6 conta pelo /64; sem IP, nenhum balde comum, só o log, e o segredo segue a trava (spec 0022, RF-J04)', async () => {
    estado.limite.cabe = false;
    expect((await pedir({ ...AUTORIZADO, 'x-real-ip': '2001:db8:0:1::5' })).status).toBe(429);
    expect(estado.limite.chamadas).toEqual([['tique_ip', '2001:db8:0:1::/64']]);
    expect((await pedir({ authorization: 'Bearer ERRADO-DE-TESTE-0000' })).status).toBe(401); // scan-secrets:allow (fictício)
    expect((await pedir(AUTORIZADO)).status).toBe(200);
    expect(estado.limite.chamadas).toHaveLength(1);
    expect(estado.logs.filter((l) => l[2]?.codigo_erro === 'ip_desconhecido')).toHaveLength(2);
  });

  test('CT-S60 contador fora do ar: segue para o segredo (falha aberta) e registra o aviso', async () => {
    estado.limite.lancar = true;
    expect((await pedir({ 'x-real-ip': '203.0.113.7' })).status).toBe(401);
    expect((await pedir({ ...AUTORIZADO, 'x-real-ip': '203.0.113.7' })).status).toBe(200);
    expect(estado.logs.some((l) => l[2]?.codigo_erro === 'limite_indisponivel')).toBe(true);
  });
});

describe('rota do tique', () => {
  test('CT-S49 sem cabeçalho, segredo errado ou outro esquema: 401 sem rodar e sem motivo no corpo', async () => {
    const errado = 'Bearer SEGREDO-ERRADO-DE-TESTE'; // scan-secrets:allow (fictício)
    const ip = { 'x-real-ip': '203.0.113.7' };
    const casos: Array<Record<string, string>> = [ip, { ...ip, authorization: errado }, { ...ip, authorization: `Basic ${estado.env.CRON_SECRET}` }];
    for (const h of casos) {
      const r = await pedir(h);
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ estado: 'nao_autorizado' });
      expect(r.headers.get('cache-control')).toBe('no-store');
    }
    expect(estado.chamadas).toHaveLength(0);
    expect(estado.logs[0]).toEqual(['aviso', 'job.tique', expect.objectContaining({ status: 401, codigo_erro: 'nao_autorizado' })]);
  });

  test('CT-S50 sem CRON_SECRET configurado, nem o cabeçalho vazio passa (falha fechada)', async () => {
    estado.env.CRON_SECRET = undefined;
    expect((await pedir({ authorization: 'Bearer ' })).status).toBe(401);
    expect((await pedir(AUTORIZADO)).status).toBe(401);
    expect(estado.chamadas).toHaveLength(0);
  });

  test('CT-S51 autorizado: roda com o ce-id como chave e o prazo; repetido e parcial respondem 200, erro 500', async () => {
    const r = await pedir({ ...AUTORIZADO, 'ce-id': 'exec_123' });
    expect([r.status, await r.json()]).toEqual([200, { estado: 'ok' }]);
    expect(estado.chamadas[0]).toEqual({ chaveExecucao: 'exec_123', prazoMs: 90_000 });
    estado.resposta = { status: 'repetido' };
    expect((await pedir(AUTORIZADO)).status).toBe(200);
    expect(estado.chamadas[1]!.chaveExecucao).toBeUndefined();
    estado.resposta = { status: 'parcial' };
    expect((await pedir(AUTORIZADO)).status).toBe(200);
    estado.resposta = { status: 'erro' };
    expect((await pedir(AUTORIZADO)).status).toBe(500);
  });

  test('CT-S52 exceção vira 500 genérico com evento no log; só POST é exportado (outro método, 405 do Next)', async () => {
    estado.lancar = true;
    const r = await pedir(AUTORIZADO);
    expect([r.status, await r.json()]).toEqual([500, { estado: 'erro' }]);
    expect(estado.logs.at(-1)).toEqual(['erro', 'job.tique', expect.objectContaining({ codigo_erro: 'falha_do_tique' })]);
    expect(Object.keys(rota).sort()).toEqual(['POST', 'maxDuration']);
    expect(rota.maxDuration).toBe(120);
  });
});
