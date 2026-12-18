// Rotas da API v1 e do webhook com as dependências trocadas pelo repositório
// falso (spec 0006, CT-I63 e CT-I64): o pedido chega inteiro ao caso de uso
// (número, Idempotency-Key, IP, query) e a resposta sai em problem+json.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CHAVE_A, ID_WEBHOOK, TOKEN_WEBHOOK, criarIntegracaoFalsa } from './apoio/integracao-falsa';

vi.mock('server-only', () => ({}));
const estado = vi.hoisted(() => ({ f: null as unknown as ReturnType<typeof import('./apoio/integracao-falsa').criarIntegracaoFalsa> }));
vi.mock('@/lib/casos-de-uso/integracoes/dependencias', () => ({ dependenciasDaIntegracao: () => estado.f.dep }));
vi.mock('@/lib/observabilidade', () => ({
  CABECALHO_CORRELACAO: 'x-feedsm-correlacao',
  idCorrelacaoDe: () => '0b9e6c1e-1f2a-4c3d-8e4f-000000000010',
}));

beforeEach(() => { estado.f = criarIntegracaoFalsa(); });

const base = 'https://feedsm.test';
const auth = { authorization: `Bearer ${CHAVE_A}`, 'x-vercel-forwarded-for': '203.0.113.7' };
const params = <T>(v: T) => ({ params: Promise.resolve(v) });

describe('rotas da API v1', () => {
  test('CT-I63 POST cria com Location e repete com Idempotent-Replayed; GET lê; 404 em problem+json; query recusada', async () => {
    const { POST } = await import('@/app/api/v1/incidentes/route');
    const corpo = JSON.stringify({ titulo: 'Fila parada', solicitante_email: 'ana@exemplo.com.br' });
    const pedir = () => POST(new Request(`${base}/api/v1/incidentes`, {
      method: 'POST', body: corpo, headers: { ...auth, 'content-type': 'application/json', 'idempotency-key': 'r1' } }));
    const a = await pedir();
    expect(a.status).toBe(201);
    expect(a.headers.get('location')).toBe('/api/v1/incidentes/INC0000100');
    expect(a.headers.get('x-feedsm-correlacao')).toBe('0b9e6c1e-1f2a-4c3d-8e4f-000000000010');
    const b = await pedir();
    expect(b.headers.get('idempotent-replayed')).toBe('true');
    expect(estado.f.auth.every((x) => x.ip === '203.0.113.7')).toBe(true);

    const { GET } = await import('@/app/api/v1/incidentes/[numero]/route');
    const lido = await GET(new Request(`${base}/api/v1/incidentes/INC0000100`, { headers: auth }), params({ numero: 'INC0000100' }));
    expect(await lido.json()).toMatchObject({ numero: 'INC0000100' });
    const fora = await GET(new Request(`${base}/api/v1/incidentes/INC0000002`, { headers: auth }), params({ numero: 'INC0000002' }));
    expect(fora.status).toBe(404);
    expect(fora.headers.get('content-type')).toBe('application/problem+json; charset=utf-8');
    const query = await GET(new Request(`${base}/api/v1/incidentes/INC0000100?api_key=x`, { headers: auth }), params({ numero: 'INC0000100' }));
    expect(query.status).toBe(401);

    const notas = await import('@/app/api/v1/incidentes/[numero]/notas/route');
    expect((await notas.GET(new Request(`${base}/x`, { headers: auth }), params({ numero: 'INC0000001' }))).status).toBe(200);
    const publica = await import('@/app/api/v1/incidentes/[numero]/notas-publicas/route');
    const np = await publica.POST(new Request(`${base}/x`, { method: 'POST', body: '{"texto":"Visto"}', headers: { ...auth, 'content-type': 'application/json' } }), params({ numero: 'INC0000001' }));
    expect(np.status).toBe(201);
    const privada = await import('@/app/api/v1/incidentes/[numero]/notas-privadas/route');
    const npv = await privada.POST(new Request(`${base}/x`, { method: 'POST', body: '{"texto":"x"}', headers: { ...auth, 'content-type': 'application/json' } }), params({ numero: 'INC0000001' }));
    expect(npv.status).toBe(403);
    const status = await import('@/app/api/v1/registros/[numero]/status/route');
    expect((await status.GET(new Request(`${base}/x`, { headers: auth }), params({ numero: 'INC0000001' }))).status).toBe(200);
    const grande = await POST(new Request(`${base}/api/v1/incidentes`, { method: 'POST', body: 'x'.repeat(256 * 1024 + 1), headers: { ...auth, 'content-type': 'application/json' } }));
    expect(grande.status).toBe(413);
  });

  test('CT-J15 IP com zona no cabeçalho: a rota responde sem 500 e não manda o endereço ao banco (spec 0022, RF-J15)', async () => {
    const { GET } = await import('@/app/api/v1/incidentes/[numero]/route');
    const r = await GET(new Request(`${base}/api/v1/incidentes/INC0000001`, { headers: { ...auth, 'x-vercel-forwarded-for': 'fe80::1%eth0' } }),
      params({ numero: 'INC0000001' }));
    expect(r.status).toBe(200);
    expect(estado.f.auth.at(-1)).toEqual({ tipo: 'api', ip: null });
  });

  test('CT-I64 webhook: 202 com o token em X-FeedSM-Token; 401 sem token', async () => {
    const { POST } = await import('@/app/api/v1/webhooks/entrada/[identificador]/route');
    const corpo = readFileSync('tests/fixtures/alertmanager-payload.json', 'utf8');
    const r = await POST(new Request(`${base}/api/v1/webhooks/entrada/${ID_WEBHOOK}`, {
      method: 'POST', body: corpo, headers: { 'content-type': 'application/json', 'x-feedsm-token': TOKEN_WEBHOOK } }), params({ identificador: ID_WEBHOOK }));
    expect(r.status).toBe(202);
    expect(await r.json()).toMatchObject({ recebido: true });
    const sem = await POST(new Request(`${base}/x`, { method: 'POST', body: corpo, headers: { 'content-type': 'application/json' } }), params({ identificador: ID_WEBHOOK }));
    expect(sem.status).toBe(401);
  });
});
