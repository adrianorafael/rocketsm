// Envio conferido (spec 0014, CT-X03; RF-X02, RN-595, PEND-095): o
// resolvedor e o transporte são falsos ou locais. Nenhum teste sai da
// máquina: o transporte de teste troca o https pelo http num servidor em
// 127.0.0.1, depois de conferir que o `lookup` entrega o IP fixado.
import { createServer, request as requisicaoHttp, type Server } from 'node:http';
import type { AddressInfo, LookupFunction } from 'node:net';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { conferirDestino, lookupFixo, postarConferido } = await import('@/lib/integracoes/http/saida');
const { assinarWebhook, gerarSegredoDeWebhook } = await import('@/lib/seguranca/assinatura-webhook');
const { segredoValido } = await import('@/lib/dominio/integracoes/webhooks-saida');
type Transporte = import('@/lib/integracoes/http/saida').Transporte;

const PUBLICO = { address: '93.184.216.34', family: 4 };
const publico = async () => [PUBLICO];

let servidor: Server;
let porta = 0;
const recebidos: { url: string; cabecalhos: Record<string, unknown>; corpo: string }[] = [];
beforeAll(async () => {
  servidor = createServer((req, res) => {
    let corpo = '';
    req.on('data', (p: Buffer) => { corpo += p.toString('utf8'); });
    req.on('end', () => {
      recebidos.push({ url: req.url ?? '', cabecalhos: req.headers, corpo });
      if (req.url === '/lento') return; // nunca responde
      if (req.url === '/redireciona') { res.writeHead(302, { location: 'http://127.0.0.1/' }); res.end(); return; }
      if (req.url === '/ocupado') { res.writeHead(429, { 'retry-after': '120' }); res.end(); return; }
      if (req.url === '/grande') { res.writeHead(200); res.end(Buffer.alloc(200 * 1024, 1)); return; }
      res.writeHead(204);
      res.end();
    });
  });
  await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  porta = (servidor.address() as AddressInfo).port;
});
afterAll(() => {
  servidor.closeAllConnections();
  servidor.close();
});

/** Confere o IP fixado e então fala http com o servidor local. */
const fixados: unknown[] = [];
const local: Transporte = (opcoes, aoResponder) => {
  const lookup = opcoes.lookup as LookupFunction;
  lookup(String(opcoes.hostname), { all: true }, (_e, enderecos) => fixados.push(enderecos));
  return requisicaoHttp({ ...opcoes, protocol: 'http:', hostname: '127.0.0.1', lookup: undefined, agent: undefined }, aoResponder);
};

describe('conferência do destino', () => {
  test('nome com todos os endereços públicos devolve o primeiro', async () => {
    expect(await conferirDestino('hooks.exemplo.com.br', async () => [PUBLICO, { address: '2606:4700::1111', family: 6 }]))
      .toEqual({ ok: true, endereco: PUBLICO });
  });
  test('um só endereço interno recusa o destino inteiro', async () => {
    const r = await conferirDestino('rebind.exemplo.com.br', async () => [PUBLICO, { address: '169.254.169.254', family: 4 }]);
    expect(r).toEqual({ ok: false, falha: 'destino_nao_publico' });
    expect(await conferirDestino('x.exemplo.com.br', async () => [{ address: '::ffff:127.0.0.1', family: 6 }])).toEqual({ ok: false, falha: 'destino_nao_publico' });
  });
  test('IP literal é conferido sem resolver', async () => {
    const resolver = vi.fn(publico);
    expect(await conferirDestino('127.0.0.1', resolver)).toEqual({ ok: false, falha: 'destino_nao_publico' });
    expect(await conferirDestino('2606:4700::1111', resolver)).toEqual({ ok: true, endereco: { address: '2606:4700::1111', family: 6 } });
    expect(resolver).not.toHaveBeenCalled();
  });
  test('erro e lista vazia de DNS são dns', async () => {
    expect(await conferirDestino('nada.exemplo.com.br', async () => { throw new Error('ENOTFOUND'); })).toEqual({ ok: false, falha: 'dns' });
    expect(await conferirDestino('vazio.exemplo.com.br', async () => [])).toEqual({ ok: false, falha: 'dns' });
  });
  test('o lookup fixo responde nas duas formas do Node', () => {
    const l = lookupFixo(PUBLICO);
    const um = vi.fn();
    const todos = vi.fn();
    l('qualquer', {}, um);
    l('qualquer', { all: true }, todos);
    expect(um).toHaveBeenCalledWith(null, PUBLICO.address, 4);
    expect(todos).toHaveBeenCalledWith(null, [PUBLICO]);
  });
});

describe('envio conferido', () => {
  test('entrega no IP fixado, com caminho, busca e cabeçalhos', async () => {
    const r = await postarConferido('https://hooks.exemplo.com.br/entrada?x=1', '{"a":1}', { 'x-feedsm-evento': 'incidente.criado' },
      { resolver: publico, transporte: local, porta });
    expect(r).toEqual({ tipo: 'resposta', status: 204, retryAfter: null });
    const ultimo = recebidos.at(-1);
    expect(ultimo?.url).toBe('/entrada?x=1');
    expect(ultimo?.corpo).toBe('{"a":1}');
    expect(ultimo?.cabecalhos['x-feedsm-evento']).toBe('incidente.criado');
    expect(fixados.at(-1)).toEqual([PUBLICO]);
  });
  test('destino interno falha sem abrir conexão', async () => {
    const transporte = vi.fn(local);
    const r = await postarConferido('https://interno.exemplo.com.br/', '{}', {}, {
      resolver: async () => [{ address: '10.0.0.7', family: 4 }], transporte, porta, // scan-secrets:allow (faixa reservada, caso de teste)
    });
    expect(r).toEqual({ tipo: 'falha', falha: 'destino_nao_publico' });
    expect(transporte).not.toHaveBeenCalled();
  });
  test('3xx volta como status, sem seguir', async () => {
    const antes = recebidos.length;
    expect(await postarConferido('https://hooks.exemplo.com.br/redireciona', '{}', {}, { resolver: publico, transporte: local, porta }))
      .toEqual({ tipo: 'resposta', status: 302, retryAfter: null });
    expect(recebidos.length).toBe(antes + 1);
  });
  test('Retry-After vem junto do status', async () => {
    expect(await postarConferido('https://hooks.exemplo.com.br/ocupado', '{}', {}, { resolver: publico, transporte: local, porta }))
      .toEqual({ tipo: 'resposta', status: 429, retryAfter: '120' });
  });
  test('resposta grande é cortada no teto', async () => {
    expect(await postarConferido('https://hooks.exemplo.com.br/grande', '{}', {}, { resolver: publico, transporte: local, porta }))
      .toMatchObject({ tipo: 'resposta', status: 200 });
  });
  test('sem resposta no prazo é tempo', async () => {
    expect(await postarConferido('https://hooks.exemplo.com.br/lento', '{}', {}, { resolver: publico, transporte: local, porta, tempoLimiteMs: 150 }))
      .toEqual({ tipo: 'falha', falha: 'tempo' });
  });
  test('conexão recusada é rede; transporte que lança também', async () => {
    const recusa: Transporte = (opcoes, aoResponder) => requisicaoHttp({ ...opcoes, protocol: 'http:', hostname: '127.0.0.1', port: 1, lookup: undefined }, aoResponder);
    expect(await postarConferido('https://hooks.exemplo.com.br/', '{}', {}, { resolver: publico, transporte: recusa }))
      .toEqual({ tipo: 'falha', falha: 'rede' });
    expect(await postarConferido('https://hooks.exemplo.com.br/', '{}', {}, { resolver: publico, transporte: () => { throw new Error('x'); } }))
      .toEqual({ tipo: 'falha', falha: 'rede' });
  });
  test('o timeout do socket vira tempo', async () => {
    expect(await postarConferido('https://hooks.exemplo.com.br/lento', '{}', {}, {
      resolver: publico, porta, tempoLimiteMs: 5_000,
      transporte: (opcoes, aoResponder) => requisicaoHttp({ ...opcoes, protocol: 'http:', hostname: '127.0.0.1', lookup: undefined, timeout: 100 }, aoResponder),
    })).toEqual({ tipo: 'falha', falha: 'tempo' });
  });
  test('URL ilegível e falha de DNS', async () => {
    expect(await postarConferido('não é url', '{}', {})).toEqual({ tipo: 'falha', falha: 'rede' });
    expect(await postarConferido('https://nada.exemplo.com.br/', '{}', {}, { resolver: async () => [] })).toEqual({ tipo: 'falha', falha: 'dns' });
  });
});

describe('segredo e assinatura', () => {
  test('segredo novo no formato e HMAC conhecido', () => {
    expect(segredoValido(gerarSegredoDeWebhook())).toBe(true);
    expect(gerarSegredoDeWebhook(() => new Uint8Array(32))).toBe(`whsec_${'A'.repeat(43)}`);
    // RFC 4231, caso 2: chave "Jefe".
    expect(assinarWebhook('Jefe', 'what do ya want for nothing?')).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
  });
});
