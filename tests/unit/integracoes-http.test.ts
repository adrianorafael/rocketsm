// HTTP da API e do webhook, repositório SQL e criação de origem (spec 0006,
// RF-I01, RF-I10, RF-I11, RF-I21, CT-I60 a CT-I62).
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { credencialNaQuery, lerCorpoJson, respostaHttp } from '@/lib/http/integracao';
import { criarOrigemIntegracao } from '@/lib/casos-de-uso/integracoes/criar-origem';
import { aplicarAmbiente } from './apoio/ambiente';

vi.mock('server-only', () => ({}));

function req(corpo: string | Uint8Array[], cabecalhos: Record<string, string> = { 'content-type': 'application/json' }) {
  const body = typeof corpo === 'string' ? corpo : new ReadableStream<Uint8Array>({
    start(c) { for (const p of corpo) c.enqueue(p); c.close(); },
  });
  return new Request('https://feedsm.test/api/v1/incidentes', { method: 'POST', body, headers: cabecalhos, duplex: 'half' } as RequestInit);
}

describe('HTTP', () => {
  test('CT-I60 corpo contado em bytes no stream, sem confiar no Content-Length; 415; query; problem+json', async () => {
    expect(await lerCorpoJson(req('{"a":1}'), 10)).toEqual({ tipo: 'texto', texto: '{"a":1}', bytes: 7 });
    expect(await lerCorpoJson(req('{"a":"çç"}'), 9)).toEqual({ tipo: 'grande' }); // 11 bytes em UTF-8
    const pedacos = [new Uint8Array(6).fill(32), new Uint8Array(6).fill(32)];
    expect(await lerCorpoJson(req(pedacos), 10)).toEqual({ tipo: 'grande' });
    expect(await lerCorpoJson(req('{}', { 'content-type': 'application/json', 'content-length': '999999' }), 10)).toEqual({ tipo: 'grande' });
    expect(await lerCorpoJson(req('{}', { 'content-type': 'text/plain' }), 10)).toEqual({ tipo: 'tipo_de_conteudo' });
    expect(await lerCorpoJson(req('{}', { 'content-type': 'Application/JSON; charset=utf-8' }), 10)).toMatchObject({ tipo: 'texto' });
    expect(await lerCorpoJson(new Request('https://x.test', { method: 'POST', headers: { 'content-type': 'application/json' } }), 10))
      .toEqual({ tipo: 'texto', texto: '', bytes: 0 });

    expect(credencialNaQuery('https://x.test/api/v1/incidentes?api_key=abc')).toBe(true);
    expect(credencialNaQuery('https://x.test/api/v1/incidentes?token=')).toBe(true);
    expect(credencialNaQuery('https://x.test/api/v1/incidentes?estado=novo')).toBe(false);

    const p = respostaHttp({ status: 404, corpo: { codigo: 'nao_encontrado' }, cabecalhos: {}, problema: true }, 'c9');
    expect(p.headers.get('content-type')).toBe('application/problem+json; charset=utf-8');
    expect(p.headers.get('cache-control')).toBe('no-store');
    expect(p.headers.get('x-feedsm-correlacao')).toBe('c9');
    const ok = respostaHttp({ status: 201, corpo: { numero: 'INC0000001' }, cabecalhos: { location: '/api/v1/incidentes/INC0000001' } }, 'c9');
    expect(ok.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(ok.headers.get('location')).toBe('/api/v1/incidentes/INC0000001');
    expect(await ok.json()).toEqual({ numero: 'INC0000001' });
    expect(respostaHttp({ status: 204, corpo: null, cabecalhos: {} }, 'c9').body).toBeNull();
  });
});

describe('repositório SQL', () => {
  let dados: typeof import('@/lib/dados/integracao');
  beforeAll(async () => {
    aplicarAmbiente(vi.stubEnv);
    dados = await import('@/lib/dados/integracao');
  });

  function sqlFalso(respostas: (texto: string, valores: unknown[]) => unknown[]) {
    const consultas: Array<{ texto: string; valores: unknown[] }> = [];
    const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = partes.join('$');
      consultas.push({ texto, valores });
      return Promise.resolve(respostas(texto, valores));
    }) as unknown as import('@/lib/dados/filas').ConexaoSql;
    (sql as unknown as { begin: unknown }).begin = (cb: (tx: unknown) => Promise<unknown>) => cb(sql);
    return { sql, consultas };
  }

  test('CT-I61 autentica antes de tudo na mesma transação; sem credencial nada roda; JSON vai como texto', async () => {
    const { sql, consultas } = sqlFalso((t) => {
      if (t.includes('integracao_autenticar_api')) return [{ id: '7' }];
      if (t.includes('integracao_configuracao')) return [{ r: { origem_id: '7', tipo: 'api_rest', escopos: [], auto_resolver: false, exige_idempotencia: false, mapeamento: null } }];
      if (t.includes('integracao_criar_incidente')) return [{ r: { numero: 'INC0000001' } }];
      if (t.includes('integracao_registrar_entrega')) return [{ r: { id: '3', id_entrega: 'u' } }];
      if (t.includes('integracao_status_registro')) return [{ numero: 'INC0000001', tipo: 'incidente', estado: 'novo', prioridade: null, atualizado_em: '2026-12-06T10:00:00Z' }];
      if (t.includes('select public.integracao_')) return [{ r: null }];
      return [];
    });
    const repo = dados.criarRepositorioIntegracao(sql);
    const r = await repo.comChaveApi('AAAAAAAA', 'fsm_x', '203.0.113.7', async (tx) => {
      const cfg = await tx.configuracao();
      const inc = await tx.criarIncidente({ titulo: "x'); drop table t; --" });
      const e = await tx.registrarEntrega({ a: 1 }, 7, null);
      return { cfg, inc, e, ler: await tx.lerIncidente('INC1'), notas: await tx.listarNotas('INC1', 100), nota: await tx.adicionarNota('INC1', 't', false),
        st: await tx.statusRegistro('INC0000001') };
    });
    expect(r).toMatchObject({ autenticado: true, valor: { cfg: { origem_id: 7 }, inc: { numero: 'INC0000001' }, e: { id: 3, id_entrega: 'u' }, ler: null, notas: null, nota: null,
      st: { numero: 'INC0000001', prioridade: null } } });
    expect(consultas[0]!.texto).toContain('integracao_autenticar_api');
    const criar = consultas.find((c) => c.texto.includes('integracao_criar_incidente'))!;
    expect(criar.texto).toContain('::text::jsonb');
    expect(criar.texto).not.toContain('drop table');
    const nada = await repo.comTokenWebhook('whk_x', 't', null, async () => { throw new Error('não devia rodar'); });
    expect(nada).toEqual({ autenticado: false });
    await expect(repo.comChaveApi('A', 'b', null, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
  });

  test('CT-I61b idempotência, entrega e alerta passam pelos parâmetros', async () => {
    const { sql, consultas } = sqlFalso((t) => {
      if (t.includes('autenticar')) return [{ id: '1' }];
      if (t.includes('idempotencia_iniciar')) return [{ r: { estado: 'nova' } }];
      if (t.includes('processar_alerta')) return [{ r: { acao: 'criado', numero: 'INC0000009' } }];
      if (t.includes('integracao_configuracao')) return [{ r: null }];
      if (t.includes('integracao_status_registro')) return [];
      return [];
    });
    const repo = dados.criarRepositorioIntegracao(sql);
    const r = await repo.comTokenWebhook('whk_x', 't', null, async (tx) => {
      const est = await tx.iniciarIdempotencia('k', Buffer.from([1, 2]));
      await tx.concluirIdempotencia('k', 201, { a: 1 });
      await tx.concluirEntrega(3, 'erro', 'x');
      await tx.concluirEntrega(3, 'processada');
      return { est, alerta: await tx.processarAlerta({ status: 'disparado' }, 3), cfg: await tx.configuracao(), st: await tx.statusRegistro('INC1') };
    });
    expect(r).toEqual({ autenticado: true, valor: { est: { estado: 'nova' }, alerta: { acao: 'criado', numero: 'INC0000009' }, cfg: null, st: null } });
    expect(consultas.find((c) => c.texto.includes('idempotencia_iniciar'))!.valores[1]).toEqual(Buffer.from([1, 2]));
    expect(consultas.filter((c) => c.texto.includes('concluir_entrega')).map((c) => c.valores[2])).toEqual(['x', null]);
  });
});

describe('criação de origem (RF-I21)', () => {
  const SOLIC = 'd1000000-0000-4000-8000-000000000004';
  const gerador = { bytes: (n: number) => new Uint8Array(n).fill(7), resumo: (t: string) => `h(${t.length})` };
  function contexto(resposta: { ok: true; valor: number } | { ok: false; erro: unknown } = { ok: true, valor: 9 }) {
    const chamadas: unknown[] = [];
    const ctx = { dados: { integracoes: { criarOrigem: async (o: unknown) => { chamadas.push(o); return resposta; } } } };
    return { ctx: ctx as unknown as Parameters<typeof criarOrigemIntegracao>[0], chamadas };
  }

  test('CT-I62 chave de API em claro uma vez; o banco recebe só prefixo e hash; webhook com identificador e token', async () => {
    const a = contexto();
    const r = await criarOrigemIntegracao(a.ctx, gerador, { nome: 'Monitoramento', tipo: 'api_rest', escopos: ['incidentes:escrever'] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.credencial).toMatchObject({ tipo: 'chave_api' });
    const chave = (r.valor.credencial as { chave: string }).chave;
    expect(chave).toMatch(/^fsm_prod_[A-Z0-9]{8}_[0-9A-Za-z]{40}$/);
    expect(JSON.stringify(a.chamadas)).not.toContain(chave);
    expect(a.chamadas[0]).toMatchObject({ hashHex: `h(${chave.length})`, identificador: null, predefinicao: null, regras: null });

    const w = contexto();
    const rw = await criarOrigemIntegracao(w.ctx, gerador, { nome: 'Alertmanager prod', tipo: 'alertmanager', solicitantePadraoId: SOLIC, autoResolver: true });
    expect(rw.ok && rw.valor.credencial).toMatchObject({ tipo: 'webhook', caminho: expect.stringMatching(/^\/api\/v1\/webhooks\/entrada\/whk_[A-Za-z0-9]{16}$/) });
    expect(w.chamadas[0]).toMatchObject({ predefinicao: 'alertmanager', escopos: ['incidentes:escrever'], solicitantePadraoId: SOLIC, autoResolver: true });
    expect((w.chamadas[0] as { regras: unknown }).regras).toBeTruthy();
    const token = rw.ok ? (rw.valor.credencial as { token: string }).token : '';
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(w.chamadas)).not.toContain(token);

    const g = contexto();
    await criarOrigemIntegracao(g.ctx, gerador, { nome: 'Genérico', tipo: 'webhook_generico', solicitantePadraoId: SOLIC });
    expect(g.chamadas[0]).toMatchObject({ predefinicao: null, regras: null });
    await criarOrigemIntegracao(g.ctx, gerador, { nome: 'Genérico 2', tipo: 'webhook_generico', solicitantePadraoId: SOLIC, regras: { campos: { titulo: { caminho: '$.t' } } } });
    expect(g.chamadas[1]).toMatchObject({ predefinicao: 'generico' });

    // Recusas: escopo sensível, entrada inválida, regras na API, recusa do banco.
    for (const e of [
      { nome: 'X', tipo: 'api_rest' as const },
      { nome: 'Chat', tipo: 'api_rest' as const, escopos: ['chat:acoes' as const] },
      { nome: 'Com regras', tipo: 'api_rest' as const, regras: { campos: {} } },
      { nome: 'Validade', tipo: 'api_rest' as const, validadeDias: 999 },
      { nome: 'Sem solicitante', tipo: 'alertmanager' as const },
    ]) expect((await criarOrigemIntegracao(contexto().ctx, gerador, e)).ok).toBe(false);
    const negada = contexto({ ok: false, erro: { codigo: 'sem_permissao' } });
    expect(await criarOrigemIntegracao(negada.ctx, gerador, { nome: 'Sem MFA', tipo: 'api_rest' })).toEqual({ ok: false, erro: { codigo: 'sem_permissao' } });
    const semBytes = { bytes: () => new Uint8Array(0), resumo: () => '' };
    await expect(criarOrigemIntegracao(contexto().ctx, semBytes, { nome: 'Sem bytes', tipo: 'api_rest' })).rejects.toThrow();
    await expect(criarOrigemIntegracao(contexto().ctx, semBytes, { nome: 'Sem bytes', tipo: 'alertmanager', solicitantePadraoId: SOLIC })).rejects.toThrow();
  });
});
