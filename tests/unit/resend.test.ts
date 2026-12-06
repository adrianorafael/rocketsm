// Adaptador do Resend com fetch trocado (spec 0005, CT-S53): nenhum teste vai
// à rede. Confere o pedido montado e a classificação de cada resposta.
import { describe, expect, test, vi } from 'vitest';
import { ENDERECO_RESEND, criarProvedorResend } from '@/lib/integracoes/email/resend';
import { criarProvedorEmailFalso } from '@/lib/integracoes/email/falso';
import { criarProvedorChatFalso } from '@/lib/integracoes/chat/falso';

const PARA = 'pessoa@exemplo.test'; // scan-secrets:allow (fictício, domínio reservado)
const REMETENTE = 'FeedSM <nao-responda@exemplo.test>'; // scan-secrets:allow (fictício)
const msg = { para: PARA, assunto: '[INC-000001] Teste', texto: 'corpo' };
const agora = () => new Date('2027-01-26T12:00:00Z');

function resposta(status: number, corpo: unknown, cabecalhos: Record<string, string> = {}) {
  return new Response(corpo === undefined ? 'não é json' : JSON.stringify(corpo), { status, headers: cabecalhos });
}

function provedor(r: Response | Error) {
  const f = vi.fn(async () => { if (r instanceof Error) throw r; return r; });
  return { f, p: criarProvedorResend({ chaveApi: 're_teste_ficticio', remetente: REMETENTE, fetch: f as unknown as typeof fetch, agora }) };
}

describe('criarProvedorResend', () => {
  test('CT-S53 monta o pedido documentado e devolve o id', async () => {
    const { f, p } = provedor(resposta(200, { id: 'abc-123' }));
    const sinal = AbortSignal.timeout(1000);
    expect(await p.enviar(msg, 'k'.repeat(300), sinal)).toEqual({ tipo: 'enviado', idExterno: 'abc-123' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ENDERECO_RESEND);
    expect(init.method).toBe('POST');
    expect(init.signal).toBe(sinal);
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe('Bearer re_teste_ficticio');
    expect(h['Idempotency-Key']).toHaveLength(256);
    expect(JSON.parse(init.body as string)).toEqual({ from: REMETENTE, to: [PARA], subject: '[INC-000001] Teste', text: 'corpo' });
    expect(p.nome).toBe('resend');
  });

  test.each([
    [422, { name: 'missing_required_field', message: PARA }, false, 'resend:422:missing_required_field'],
    [401, { name: 'missing_api_key' }, false, 'resend:401:missing_api_key'],
    [409, { name: 'invalid_idempotent_request' }, false, 'resend:409:invalid_idempotent_request'],
    [409, { name: 'concurrent_idempotent_requests' }, true, 'resend:409:concurrent_idempotent_requests'],
    [500, { name: 'application_error' }, true, 'resend:500:application_error'],
    [503, undefined, true, 'resend:503:sem_nome'],
    [400, { name: 7 }, false, 'resend:400:sem_nome'],
    [200, { outro: 1 }, false, 'resend:200:sem_id'],
    [200, undefined, false, 'resend:200:sem_id'],
  ])('status %i classifica sem copiar a mensagem do erro', async (status, corpo, transitoria, codigo) => {
    const { p } = provedor(resposta(status, corpo));
    const r = await p.enviar(msg, 'chave');
    expect(r).toEqual({ tipo: 'falha', transitoria, codigo });
    expect(JSON.stringify(r)).not.toContain(PARA);
  });

  test('429 lê Retry-After', async () => {
    const { p } = provedor(resposta(429, { name: 'rate_limit_exceeded' }, { 'retry-after': '30' }));
    expect(await p.enviar(msg, 'chave')).toEqual({ tipo: 'falha', transitoria: true, codigo: 'resend:429:rate_limit_exceeded', retryAfterSeg: 30 });
  });

  test('erro de rede e tempo esgotado viram falha transitória', async () => {
    expect(await provedor(new TypeError('fetch failed')).p.enviar(msg, 'c')).toEqual({ tipo: 'falha', transitoria: true, codigo: 'resend:rede' });
    expect(await provedor(new DOMException('x', 'TimeoutError')).p.enviar(msg, 'c')).toEqual({ tipo: 'falha', transitoria: true, codigo: 'resend:tempo_esgotado' });
    expect(await provedor(new DOMException('x', 'AbortError')).p.enviar(msg, 'c')).toMatchObject({ codigo: 'resend:tempo_esgotado' });
  });

  test('padrões: fetch global e relógio do sistema', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => resposta(429, {}, { 'retry-after': 'Tue, 26 Jan 2100 12:00:00 GMT' })) as unknown as typeof fetch;
    try {
      const r = await criarProvedorResend({ chaveApi: 'x', remetente: REMETENTE }).enviar(msg, 'c');
      expect(r).toMatchObject({ tipo: 'falha', transitoria: true });
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('dublês', () => {
  test('e-mail falso: mesma chave, mesmo id e uma entrega; falhas programadas', async () => {
    const p = criarProvedorEmailFalso();
    p.programar({ tipo: 'falha', transitoria: true, codigo: 'x' }, 'lancar');
    expect(await p.enviar(msg, 'a')).toMatchObject({ tipo: 'falha' });
    await expect(p.enviar(msg, 'a')).rejects.toThrow('falha programada');
    expect(await p.enviar(msg, 'a')).toEqual({ tipo: 'enviado', idExterno: 'falso-1' });
    expect(await p.enviar(msg, 'a')).toEqual({ tipo: 'enviado', idExterno: 'falso-1' });
    expect(await p.enviar(msg, 'b')).toEqual({ tipo: 'enviado', idExterno: 'falso-2' });
    expect([p.chamadas.length, p.entregues.size, p.nome]).toEqual([5, 2, 'falso']);
  });

  test('chat falso para Slack e Teams', async () => {
    const s = criarProvedorChatFalso('slack');
    expect(await s.enviar('#canal', { texto: 'oi' })).toEqual({ tipo: 'enviado', idExterno: 'slack-falso-1' });
    expect([s.canal, s.enviados]).toEqual(['slack', [{ destino: '#canal', texto: 'oi' }]]);
    expect(criarProvedorChatFalso('teams').canal).toBe('teams');
  });
});
