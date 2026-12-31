// Spec 0035, RF-BC22: as rotas da imagem, com a sessão e o banco simulados.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { AMBIENTE_VALIDO, aplicarAmbiente } from './apoio/ambiente';

const conhecimento = {
  lerArtigo: vi.fn(),
  anexarImagemArtigo: vi.fn(),
  lerImagemArtigo: vi.fn(),
};
vi.mock('@/lib/sessao', () => ({
  exigirPapel: async () => ({ idCorrelacao: 'c', dados: { conhecimento } }),
}));
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => ({}) }));
vi.mock('@/lib/dados', () => ({ criarAcessoDados: () => ({ conhecimento }) }));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('404'); } }));

let rotas: { enviar: typeof import('@/app/anexos/artigos/route'); ler: typeof import('@/app/anexos/artigos/[id]/route') };
let origem: string;
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
const ID = '0b5e8a3c-1d2f-4a5b-8c9d-0e1f2a3b4c5d';

beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  origem = new URL(AMBIENTE_VALIDO.NEXT_PUBLIC_SITE_URL as string).origin;
  rotas = { enviar: await import('@/app/anexos/artigos/route'), ler: await import('@/app/anexos/artigos/[id]/route') };
});
beforeEach(() => { Object.values(conhecimento).forEach((f) => f.mockReset()); });

const pedido = (corpo: BodyInit | null, artigo = 'KB0000005', cabecalhos: Record<string, string> = { origin: 'https://app.exemplo', host: 'app.exemplo' }) => new Request(`${origem}/anexos/artigos?artigo=${artigo}`, {
  method: 'POST', body: corpo, headers: cabecalhos, ...(corpo instanceof ReadableStream ? { duplex: 'half' } : {}),
} as RequestInit);

describe('envio (POST /anexos/artigos)', () => {
  test('envia pelo id lido do número, também atrás do proxy (x-forwarded-host)', async () => {
    conhecimento.lerArtigo.mockResolvedValue({ ok: true, valor: { id: 7 } });
    conhecimento.anexarImagemArtigo.mockResolvedValue({ ok: true, valor: { id: ID, tipo: 'image/png' } });
    const atras = await rotas.enviar.POST(pedido(PNG, 'KB0000005', { origin: 'https://app.exemplo', host: 'interno:3000', 'x-forwarded-host': 'app.exemplo' }));
    expect(atras.status).toBe(201);
  });
  test('envia pelo id lido do número', async () => {
    conhecimento.lerArtigo.mockResolvedValue({ ok: true, valor: { id: 7 } });
    conhecimento.anexarImagemArtigo.mockResolvedValue({ ok: true, valor: { id: ID, tipo: 'image/png' } });
    const r = await rotas.enviar.POST(pedido(PNG));
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ id: ID });
    expect(conhecimento.anexarImagemArtigo).toHaveBeenCalledWith(7, Buffer.from(PNG).toString('base64'));
  });
  test('recusa origem, número, tamanho, tipo e artigo que não lê, sem ir ao banco antes da hora', async () => {
    expect((await rotas.enviar.POST(pedido(PNG, 'KB0000005', {}))).status).toBe(403);
    expect((await rotas.enviar.POST(pedido(PNG, 'KB0000005', { origin: 'https://outro.exemplo', host: 'app.exemplo' }))).status).toBe(403);
    expect((await rotas.enviar.POST(pedido(PNG, 'KB0000005', { origin: 'null', host: 'app.exemplo' }))).status).toBe(403);
    expect((await rotas.enviar.POST(pedido(PNG, 'KB0000005', { origin: 'https://app.exemplo', host: 'interno:3000', 'x-forwarded-host': 'outro.exemplo' }))).status).toBe(403);
    expect((await rotas.enviar.POST(pedido(PNG, 'x'))).status).toBe(400);
    expect((await rotas.enviar.POST(pedido(new Uint8Array(3 * 1024 * 1024 + 1)))).status).toBe(413);
    expect((await rotas.enviar.POST(pedido(Uint8Array.from([0x3c, 0x73, 0x76, 0x67])))).status).toBe(415);
    expect((await rotas.enviar.POST(pedido(null))).status).toBe(415);
    expect(conhecimento.lerArtigo).not.toHaveBeenCalled();
    conhecimento.lerArtigo.mockResolvedValue({ ok: false, erro: { codigo: 'nao_encontrado' } });
    expect((await rotas.enviar.POST(pedido(PNG))).status).toBe(404);
  });
  test.each([['limite_de_taxa', 429], ['nao_encontrado', 404], ['sem_permissao', 403], ['entrada_invalida', 422]])('recusa do banco %s vira %i', async (codigo, status) => {
    conhecimento.lerArtigo.mockResolvedValue({ ok: true, valor: { id: 7 } });
    conhecimento.anexarImagemArtigo.mockResolvedValue({ ok: false, erro: { codigo, message: 'm' } });
    expect((await rotas.enviar.POST(pedido(PNG))).status).toBe(status);
  });
});

describe('leitura (GET /anexos/artigos/[id])', () => {
  const ler = (id: string) => rotas.ler.GET(new Request(`${origem}/anexos/artigos/${id}`), { params: Promise.resolve({ id }) });
  test('devolve os bytes com tipo, nosniff e CSP própria', async () => {
    conhecimento.lerImagemArtigo.mockResolvedValue({ ok: true, valor: { tipo: 'image/png', base64: Buffer.from(PNG).toString('base64') } });
    const r = await ler(ID);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(PNG);
  });
  test('id inválido, nulo e recusa são o mesmo 404', async () => {
    await expect(ler('../x')).rejects.toThrow('404');
    expect(conhecimento.lerImagemArtigo).not.toHaveBeenCalled();
    conhecimento.lerImagemArtigo.mockResolvedValue({ ok: true, valor: null });
    await expect(ler(ID)).rejects.toThrow('404');
    conhecimento.lerImagemArtigo.mockResolvedValue({ ok: false, erro: { codigo: 'sem_permissao' } });
    await expect(ler(ID)).rejects.toThrow('404');
  });
});
