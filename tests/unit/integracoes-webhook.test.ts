// Webhook de entrada com repositório falso (spec 0006, RF-I12 a RF-I20,
// CT-I51 a CT-I56). Ataques: token de outra origem, chave de API no webhook,
// replay, payload gigante, JSONPath malicioso nas regras.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, test } from 'vitest';
import { receberEntrega, type PedidoDoWebhook } from '@/lib/casos-de-uso/integracoes/webhook';
import { testarMapeamento } from '@/lib/casos-de-uso/integracoes/testar-mapeamento';
import { CHAVE_A, ID_WEBHOOK, TOKEN_OUTRO, TOKEN_WEBHOOK, criarIntegracaoFalsa } from './apoio/integracao-falsa';

const ALERTMANAGER = readFileSync('tests/fixtures/alertmanager-payload.json', 'utf8');
let f: ReturnType<typeof criarIntegracaoFalsa>;
beforeEach(() => { f = criarIntegracaoFalsa(); });

const corpo = (t: string) => ({ tipo: 'texto' as const, texto: t, bytes: Buffer.byteLength(t) });
function pedido(p: Partial<PedidoDoWebhook> = {}): PedidoDoWebhook {
  return { idCorrelacao: 'c1', rota: '/api/v1/webhooks/entrada/[identificador]', identificador: ID_WEBHOOK,
    autorizacao: `Bearer ${TOKEN_WEBHOOK}`, tokenCabecalho: null, credencialNaQuery: false, ip: '203.0.113.7', corpo: corpo(ALERTMANAGER), ...p };
}

describe('webhook', () => {
  test('CT-I51 entrega Alertmanager: 202 com id_entrega, entrega gravada e processada, um INC por alerta', async () => {
    const r = await receberEntrega(f.dep, pedido());
    expect(r.status).toBe(202);
    expect(r.corpo).toEqual({ recebido: true, id_entrega: '00000000-0000-4000-8000-000000000001' });
    expect(f.entregas.get(1)).toMatchObject({ estado: 'processada', origem: 4 });
    expect(f.alertas.length).toBeGreaterThan(0);
    expect(f.alertas[0]).toMatchObject({ status: 'disparado' });
    expect([...f.eventos.values()].every((e) => e.ocorrencias === 1)).toBe(true);
  });

  test('CT-I52 replay: a mesma entrega repetida só soma ocorrências (RN-566)', async () => {
    await receberEntrega(f.dep, pedido());
    const r = await receberEntrega(f.dep, pedido({ tokenCabecalho: TOKEN_WEBHOOK, autorizacao: null }));
    expect(r.status).toBe(202);
    expect(f.entregas.size).toBe(2);
    expect([...f.eventos.values()].every((e) => e.ocorrencias === 2)).toBe(true);
  });

  test('CT-I53 token de outra origem, chave de API, token na query, identificador ruim: 401 sem gravar', async () => {
    for (const p of [
      pedido({ autorizacao: `Bearer ${TOKEN_OUTRO}` }),
      pedido({ autorizacao: `Bearer ${CHAVE_A}` }),
      pedido({ credencialNaQuery: true }),
      pedido({ identificador: 'whk_../../x' }),
      pedido({ autorizacao: null }),
    ]) {
      const r = await receberEntrega(f.dep, p);
      expect(r.status).toBe(401);
      expect(r.corpo).toMatchObject({ codigo: 'nao_autenticado' });
    }
    expect(f.entregas.size).toBe(0);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(5);
  });

  test('CT-I54 corpo acima de 1 MB: 413 sem ir ao banco; JSON inválido: 400 sem gravar; 415', async () => {
    expect((await receberEntrega(f.dep, pedido({ corpo: { tipo: 'grande' } }))).status).toBe(413);
    expect((await receberEntrega(f.dep, pedido({ corpo: { tipo: 'tipo_de_conteudo' } }))).status).toBe(415);
    expect(f.auth).toEqual([]);
    expect((await receberEntrega(f.dep, pedido({ corpo: corpo('{"a":') }))).status).toBe(400);
    expect(f.entregas.size).toBe(0);
  });

  test('CT-I55 mapeamento falho: 422, entrega marcada erro com o código, nada criado', async () => {
    f.origens[3]!.mapeamento = { predefinicao: null, regras: { iterar_em: '$..alerts[*]', campos: {} } };
    const r = await receberEntrega(f.dep, pedido());
    expect(r.status).toBe(422);
    expect(f.entregas.get(1)).toMatchObject({ estado: 'erro' });
    expect(f.entregas.get(1)!.erro).toMatch(/^mapeamento_invalido: iterar_em: descida recursiva/);
    expect(f.alertas).toEqual([]);
    // Acima de 500 alertas: 413.
    const muitos = JSON.stringify({ ...JSON.parse(ALERTMANAGER), alerts: Array.from({ length: 501 }, () => JSON.parse(ALERTMANAGER).alerts[0]) });
    f.origens[3]!.mapeamento = null;
    const g = await receberEntrega(f.dep, pedido({ corpo: corpo(muitos) }));
    expect(g.status).toBe(413);
    expect(f.entregas.get(2)!.erro).toBe('muitos_alertas');
  });

  test('CT-I56 falha no processamento: tudo desfeito, entrega erro, 500 sem detalhe; corpo grande guardado só como tamanho', async () => {
    f.falhas.processar = true;
    const r = await receberEntrega(f.dep, pedido());
    expect(r.status).toBe(500);
    expect(f.entregas.get(1)).toMatchObject({ estado: 'erro', erro: 'falha_no_processamento' });
    expect(f.eventos.size).toBe(0);
    f.falhas.processar = false;
    const grande = JSON.stringify({ ...JSON.parse(ALERTMANAGER), commonAnnotations: { texto: 'x'.repeat(70_000) } });
    await receberEntrega(f.dep, pedido({ corpo: corpo(grande) }));
    expect(f.entregas.get(2)!.corpo).toEqual({ truncado: true, tamanho: Buffer.byteLength(grande) });
  });

  test('CT-I57 webhook genérico aceita o payload nativo; limite do identificador 429; IP bloqueado 429', async () => {
    const generico = JSON.stringify({ status: 'disparado', chave_deduplicacao: 'k1', titulo: 'Disco cheio' });
    const r = await receberEntrega(f.dep, pedido({ identificador: 'whk_OutraOrigem01', autorizacao: `Bearer ${TOKEN_OUTRO}`, corpo: corpo(generico) }));
    expect(r.status).toBe(202);
    f.limite.cheio.add('webhook');
    expect((await receberEntrega(f.dep, pedido())).status).toBe(429);
    f.limite.cheio.clear();
    for (let i = 0; i < 20; i++) await receberEntrega(f.dep, pedido({ autorizacao: null }));
    f.limite.agora += 31;
    const bloqueado = await receberEntrega(f.dep, pedido());
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.cabecalhos['retry-after']).toBe('300');
  });

  test('CT-I58 origem desativada entre as transações: 401; falha ao gravar: 500 com log', async () => {
    let n = 0;
    const real = f.dep.repo.comTokenWebhook.bind(f.dep.repo);
    f.dep.repo.comTokenWebhook = async (i, t, ip, fn) => (++n === 2 ? { autenticado: false } : real(i, t, ip, fn));
    expect((await receberEntrega(f.dep, pedido())).status).toBe(401);
    f.dep.repo.comTokenWebhook = async () => { throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' }); };
    expect((await receberEntrega(f.dep, pedido())).status).toBe(503);
    expect(f.logs.at(-1)).toMatchObject(['erro', 'integracao.webhook', { codigo_erro: 'indisponivel' }]);
    n = 0;
    f.dep.repo.comTokenWebhook = async (i, t, ip, fn) => (++n === 3 ? Promise.reject(new Error('fora')) : real(i, t, ip, fn));
    f.falhas.processar = true;
    expect((await receberEntrega(f.dep, pedido())).status).toBe(500);
    expect(f.logs.some(([, , c]) => c?.codigo_erro === 'falha_ao_marcar_entrega')).toBe(true);
  });
});

describe('teste do mapeamento (RF-I20)', () => {
  test('CT-I59 prévia sem gravar nada; regras maliciosas e payload ruim viram erros', () => {
    const r = testarMapeamento({ predefinicao: 'alertmanager', payload: ALERTMANAGER });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.incidentes[0]).toMatchObject({ status: 'disparado' });
    expect(testarMapeamento({ regras: { campos: { titulo: { caminho: '$.__proto__.polluted' } } }, payload: '{}' }).ok).toBe(false);
    expect(testarMapeamento({ regras: { campos: { titulo: { caminho: "$[?(@.x)]" } } }, payload: '{}' })).toMatchObject({ ok: false });
    expect(testarMapeamento({ predefinicao: 'generico', payload: '{' })).toEqual({ ok: false, erros: ['o payload não é JSON válido'] });
    expect(testarMapeamento({ predefinicao: 'generico', payload: ' '.repeat(1024 * 1024 + 1) })).toEqual({ ok: false, erros: ['payload acima de 1 MB'] });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('bloqueio por falhas do IP atômico no webhook (spec 0022, RF-J06 a RF-J09, PEND-222)', () => {
  test('CT-J06 vaga antes da credencial; o 401 a deixa; a válida a devolve na primeira transação; IPv6 pelo /64', async () => {
    expect((await receberEntrega(f.dep, pedido({ autorizacao: `Bearer ${TOKEN_OUTRO}` }))).status).toBe(401);
    expect((await receberEntrega(f.dep, pedido({ identificador: 'whk_../../x' }))).status).toBe(401);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(2);
    expect((await receberEntrega(f.dep, pedido())).status).toBe(202);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(2);
    expect(f.devolucoes).toEqual(['integracao_falha_ip:203.0.113.7']);
    await receberEntrega(f.dep, pedido({ autorizacao: `Bearer ${TOKEN_OUTRO}`, ip: '2001:db8:0:1::5' }));
    await receberEntrega(f.dep, pedido({ autorizacao: `Bearer ${TOKEN_OUTRO}`, ip: '2001:db8:0:1:ffff::9' }));
    expect(f.contagem.get('integracao_falha_ip:2001:db8:0:1::/64')).toBe(2);
  });

  test('CT-J06 origem desativada entre as transações: a vaga já voltou, e a falha conta por permitir', async () => {
    let n = 0;
    const real = f.dep.repo.comTokenWebhook.bind(f.dep.repo);
    f.dep.repo.comTokenWebhook = async (i, t, ip, fn) => (++n === 2 ? { autenticado: false } : real(i, t, ip, fn));
    expect((await receberEntrega(f.dep, pedido())).status).toBe(401);
    expect(f.devolucoes).toHaveLength(1);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(1);
  });

  test('CT-J07 rajada paralela de 40 tokens errados: no máximo 20 chegam ao banco', async () => {
    const respostas = await Promise.all(Array.from({ length: 40 }, () => receberEntrega(f.dep, pedido({ autorizacao: `Bearer ${TOKEN_OUTRO}` }))));
    expect(f.auth.length).toBeLessThanOrEqual(20);
    expect(respostas.filter((r) => r.status === 429).length).toBeGreaterThanOrEqual(20);
  });

  test('CT-J08 entregas válidas, 400, 422, 429 do identificador e 503 devolvem a vaga: nenhuma fica', async () => {
    for (let i = 0; i < 30; i++) expect((await receberEntrega(f.dep, pedido())).status).toBe(202);
    expect((await receberEntrega(f.dep, pedido({ corpo: corpo('{"a":') }))).status).toBe(400);
    f.origens[3]!.mapeamento = { predefinicao: null, regras: { iterar_em: '$..alerts[*]', campos: {} } };
    expect((await receberEntrega(f.dep, pedido())).status).toBe(422);
    f.origens[3]!.mapeamento = null;
    f.limite.cheio.add('webhook');
    expect((await receberEntrega(f.dep, pedido())).status).toBe(429);
    f.limite.cheio.clear();
    f.dep.repo.comTokenWebhook = async () => { throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' }); };
    expect((await receberEntrega(f.dep, pedido())).status).toBe(503);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(0);
    expect(f.reservas.size).toBe(0);
  });

  test('CT-J08 e CT-J12 30 entregas válidas simultâneas com a conexão em fila de uma transação: 30 de 202, nenhuma vaga fica (o C1 da revisão)', async () => {
    // A conexão de integração com `max: 1`: uma transação por vez, 1 ms cada.
    let fila: Promise<unknown> = Promise.resolve();
    const real = f.dep.repo.comTokenWebhook.bind(f.dep.repo);
    f.dep.repo.comTokenWebhook = (i, t, ip, fn) => {
      const vez = fila.then(async () => {
        await new Promise((r) => setTimeout(r, 1));
        return real(i, t, ip, fn);
      });
      fila = vez.catch(() => undefined);
      return vez;
    };
    const respostas = await Promise.all(Array.from({ length: 30 }, () => receberEntrega(f.dep, pedido())));
    expect(respostas.map((r) => r.status)).toEqual(Array<number>(30).fill(202));
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(0);
    expect(f.reservas.size).toBe(0);
    expect(f.devolucoes).toHaveLength(30);
  });

  test('CT-J09 sem IP: nem reserva nem contagem, e o log', async () => {
    expect((await receberEntrega(f.dep, pedido({ ip: null, autorizacao: `Bearer ${TOKEN_OUTRO}` }))).status).toBe(401);
    expect((await receberEntrega(f.dep, pedido({ ip: null }))).status).toBe(202);
    expect([...f.contagem.keys()].filter((k) => k.startsWith('integracao_falha_ip:'))).toEqual([]);
    expect(f.logs.filter(([, , c]) => c?.codigo_erro === 'ip_desconhecido')).toHaveLength(2);
  });
});
