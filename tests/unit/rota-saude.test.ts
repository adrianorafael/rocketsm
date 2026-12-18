// GET /api/saude (spec 0001: RF-F09; CT-019 a CT-021; SD-087, REV-027, RNF-087)
// e o limite de taxa por IP (spec 0003: RF-A13; CT-A29; CTRL-009, PEND-021).
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';

vi.mock('server-only', () => ({}));

let resposta: { data: unknown; error: unknown } = { data: [{ banco_ok: true, fila_ok: false, sla_ok: false }], error: null };
vi.mock('@/lib/supabase/servidor', () => ({
  criarClienteServidor: async () => ({
    rpc: () => ({ abortSignal: () => Promise.resolve(resposta) }),
  }),
}));

/** Limitador simulado: nenhum teste abre conexão com o Postgres. */
let limite: { permitir: (regra: { prefixo: string }, valor: string) => Promise<boolean> } = { permitir: async () => true };
const pedidosDeLimite: string[] = [];
vi.mock('@/lib/dados/limite', () => ({
  limitador: () => ({
    permitir: (regra: { prefixo: string }, valor: string) => (pedidosDeLimite.push(`${regra.prefixo}:${valor}`), limite.permitir(regra, valor)),
    zerar: async () => undefined,
  }),
}));

let GET: (r: Request) => Promise<Response>;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  ({ GET } = await import('@/app/api/saude/route'));
});

const pedido = (cabecalhos: Record<string, string> = {}) => new Request('https://seu-dominio.com.br/api/saude', { headers: cabecalhos });

describe('GET /api/saude', () => {
  test('banco respondeu: 200 e só {"estado":"ok"}, sem fila nem SLA (CT-019)', async () => {
    resposta = { data: [{ banco_ok: true, fila_ok: false, sla_ok: false }], error: null };
    const r = await GET(pedido());
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('{"estado":"ok"}');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.headers.get('content-type')).toMatch(/^application\/json/);
  });

  test('banco com erro: 503 e só {"estado":"falha"}, sem mensagem do banco (CT-020)', async () => {
    resposta = { data: null, error: { message: 'relation "public.fila_envios" does not exist' } };
    const r = await GET(pedido());
    expect(r.status).toBe(503);
    expect(await r.text()).toBe('{"estado":"falha"}');
    expect(saidaDeLog.join('\n')).not.toContain('fila_envios');
    const ultimo = JSON.parse(saidaDeLog.at(-1)!);
    expect(ultimo).toMatchObject({ nivel: 'erro', evento: 'saude.falhou', codigo_erro: 'banco_indisponivel', status: 503, rota: '/api/saude' });
  });

  test('id de correlação: o recebido válido volta; o inválido é trocado (CT-021)', async () => {
    resposta = { data: [{ banco_ok: true }], error: null };
    const id = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f';
    expect((await GET(pedido({ 'x-feedsm-correlacao': id }))).headers.get('x-feedsm-correlacao')).toBe(id);
    const outro = (await GET(pedido({ 'x-feedsm-correlacao': 'nao-e-uuid' }))).headers.get('x-feedsm-correlacao');
    expect(outro).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('limite de taxa de /api/saude (CTRL-009, SD-087)', () => {
  test('dentro do limite: segue normal, com a chave saude_ip:<ip> (CT-A29)', async () => {
    limite = { permitir: async () => true };
    resposta = { data: [{ banco_ok: true }], error: null };
    pedidosDeLimite.length = 0;
    const r = await GET(pedido({ 'x-vercel-forwarded-for': '203.0.113.7' }));
    expect(r.status).toBe(200);
    expect(pedidosDeLimite).toEqual(['saude_ip:203.0.113.7']);
  });

  test('acima de 300 em 5 minutos: 429, Retry-After 300, sem consultar o banco (CT-A29)', async () => {
    limite = { permitir: async () => false };
    resposta = { data: null, error: { message: 'não deveria ser lido' } };
    const r = await GET(pedido({ 'x-vercel-forwarded-for': '203.0.113.7' }));
    expect(r.status).toBe(429);
    expect(await r.text()).toBe('{"estado":"limite"}');
    expect(r.headers.get('retry-after')).toBe('300');
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  test('contador fora do ar: falha aberta, o monitor continua vendo o banco (CT-A29)', async () => {
    limite = {
      permitir: async () => {
        throw new Error('connect ECONNREFUSED');
      },
    };
    resposta = { data: [{ banco_ok: true }], error: null };
    saidaDeLog.length = 0;
    const r = await GET(pedido({ 'x-vercel-forwarded-for': '203.0.113.7' }));
    expect(r.status).toBe(200);
    expect(saidaDeLog.join('\n')).toContain('saude.limite_indisponivel');
    expect(saidaDeLog.join('\n')).not.toContain('ECONNREFUSED');
    limite = { permitir: async () => true };
  });

  test('CT-J03 IPv6 conta pelo /64; sem IP, nenhum balde comum, só o log (spec 0022, RF-J04)', async () => {
    limite = { permitir: async () => false };
    resposta = { data: [{ banco_ok: true }], error: null };
    pedidosDeLimite.length = 0;
    expect((await GET(pedido({ 'x-vercel-forwarded-for': '2001:db8:0:1::5' }))).status).toBe(429);
    expect((await GET(pedido({ 'x-vercel-forwarded-for': '2001:DB8:0:1:ffff:ffff:ffff:ffff' }))).status).toBe(429);
    expect(pedidosDeLimite).toEqual(['saude_ip:2001:db8:0:1::/64', 'saude_ip:2001:db8:0:1::/64']);
    saidaDeLog.length = 0;
    const r = await GET(pedido());
    expect(r.status).toBe(200);
    expect(pedidosDeLimite).toHaveLength(2);
    expect(saidaDeLog.join('\n')).toContain('saude.ip_desconhecido');
    limite = { permitir: async () => true };
  });
});
