// GET /api/saude (spec 0001: RF-F09; CT-019 a CT-021; SD-087, REV-027, RNF-087).
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';

vi.mock('server-only', () => ({}));

let resposta: { data: unknown; error: unknown } = { data: [{ banco_ok: true, fila_ok: false, sla_ok: false }], error: null };
vi.mock('@/lib/supabase/servidor', () => ({
  criarClienteServidor: async () => ({
    rpc: () => ({ abortSignal: () => Promise.resolve(resposta) }),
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
