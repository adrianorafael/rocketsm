// API pública v1 com repositório falso (spec 0006, RF-I01 a RF-I11,
// CT-I31 a CT-I50). Inclui os ataques pedidos: chave de outra origem,
// escopo insuficiente, nota privada sem escopo, registro de outra origem
// (REV-016), corpo gigante e credencial na query.
import { beforeEach, describe, expect, test } from 'vitest';
import { executarNaApi, type PedidoDaApi } from '@/lib/casos-de-uso/integracoes/api';
import { CHAVE_A, CHAVE_B, CHAVE_SUSPENSA, TOKEN_WEBHOOK, criarIntegracaoFalsa } from './apoio/integracao-falsa';

let f: ReturnType<typeof criarIntegracaoFalsa>;
beforeEach(() => { f = criarIntegracaoFalsa(); });

const texto = (v: unknown) => { const t = JSON.stringify(v); return { tipo: 'texto' as const, texto: t, bytes: Buffer.byteLength(t) }; };
const NOVO = { titulo: 'Fila parada', solicitante_email: 'ana@exemplo.com.br', impacto: 'medio', urgencia: 'alta' };

function pedido(p: Partial<PedidoDaApi> & Pick<PedidoDaApi, 'operacao'>): PedidoDaApi {
  return { idCorrelacao: 'c1', rota: '/api/v1/x', metodo: 'GET', autorizacao: `Bearer ${CHAVE_A}`, credencialNaQuery: false, ip: '203.0.113.7', ...p };
}
const codigo = (r: { corpo: unknown }) => (r.corpo as { codigo?: string }).codigo;

describe('autenticação', () => {
  test('CT-I31 sem credencial, formato errado, chave inexistente ou suspensa: o mesmo 401', async () => {
    for (const autorizacao of [null, 'Basic abc', `Bearer ${CHAVE_A}x`, `Bearer fsm_prod_ZZZZZZZZ_${'z'.repeat(40)}`, `Bearer ${CHAVE_SUSPENSA}`]) {
      const r = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', autorizacao }));
      expect(r.status).toBe(401);
      expect(r.corpo).toEqual({ type: '/api/v1/erros/nao_autenticado', title: 'Credencial ausente ou inválida.', status: 401, codigo: 'nao_autenticado', id_correlacao: 'c1' });
      expect(r.problema).toBe(true);
    }
    // Formato errado nem vai ao banco.
    expect(f.auth.length).toBe(2);
  });

  test('CT-I32 token de webhook usado como chave da API: 401', async () => {
    const r = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', autorizacao: `Bearer ${TOKEN_WEBHOOK}` }));
    expect(r.status).toBe(401);
  });

  test('CT-I33 chave na query string é recusada mesmo com o cabeçalho certo (RN-554)', async () => {
    const r = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', credencialNaQuery: true }));
    expect(r.status).toBe(401);
    expect(f.auth).toEqual([]);
  });

  test('CT-I34 20 falhas em 5 minutos bloqueiam o IP com 429 e Retry-After; outro IP segue', async () => {
    for (let i = 0; i < 20; i++) await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', autorizacao: null }));
    // As falhas assentam depois de 30 s (spec 0022, RF-J13): é o bloqueio por falhas.
    f.limite.agora += 31;
    const r = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001' }));
    expect(r.status).toBe(429);
    expect(r.cabecalhos['retry-after']).toBe('300');
    const outro = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', ip: '198.51.100.9' }));
    expect(outro.status).toBe(200);
  });

  test('CT-I35 contador fora do ar não derruba a API (falha aberta, com aviso)', async () => {
    f.limite.lancar = true;
    const r = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001' }));
    expect(r.status).toBe(200);
    expect(f.logs.some(([, , c]) => c?.codigo_erro === 'limite_indisponivel')).toBe(true);
    const sem = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', autorizacao: null, ip: null }));
    expect(sem.status).toBe(401);
  });
});

describe('escopo e alcance', () => {
  test('CT-I36 escopo insuficiente: 403 antes do 404, sem tocar no registro', async () => {
    const r = await executarNaApi(f.dep, pedido({ operacao: 'adicionarNotaPrivada', metodo: 'POST', numero: 'INC9999999', corpo: texto({ texto: 'x' }) }));
    expect(r.status).toBe(403);
    expect(codigo(r)).toBe('sem_escopo');
    expect(f.notas.length).toBe(2);
  });

  test('CT-I37 chave de outra origem não lê o INC (REV-016): 404 igual ao inexistente', async () => {
    const outro = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000002' }));
    const inexistente = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000404' }));
    expect(outro.status).toBe(404);
    expect(outro).toEqual(inexistente);
    const nota = await executarNaApi(f.dep, pedido({ operacao: 'adicionarNotaPublica', metodo: 'POST', numero: 'INC0000002', corpo: texto({ texto: 'oi' }) }));
    expect(nota.status).toBe(404);
    const status = await executarNaApi(f.dep, pedido({ operacao: 'consultarStatus', numero: 'INC0000002' }));
    expect(status.status).toBe(404);
  });

  test('CT-I38 número fora do padrão: 404, sem consulta', async () => {
    for (const numero of ['inc0000001', 'INC1', "INC0000001' or 1=1", '']) {
      expect((await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero }))).status).toBe(404);
    }
    expect((await executarNaApi(f.dep, pedido({ operacao: 'consultarStatus', numero: 'XYZ0000001' }))).status).toBe(404);
  });

  test('CT-I39 notas sem notas_privadas:ler: só as públicas; com o escopo, as duas', async () => {
    f.origens[0]!.escopos.push('incidentes:ler');
    f.incidentes.get('INC0000002')!.origem = 1;
    const a = await executarNaApi(f.dep, pedido({ operacao: 'listarNotas', numero: 'INC0000002' }));
    expect(a.status).toBe(200);
    expect((a.corpo as { itens: Array<{ texto: string }> }).itens.map((n) => n.texto)).toEqual(['Pública']);
    expect(a.corpo).toHaveProperty('proximo_cursor', null);
    f.incidentes.get('INC0000002')!.origem = 2;
    const b = await executarNaApi(f.dep, pedido({ operacao: 'listarNotas', numero: 'INC0000002', autorizacao: `Bearer ${CHAVE_B}` }));
    expect((b.corpo as { itens: unknown[] }).itens).toHaveLength(2);
  });

  test('CT-I40 nota privada recusada pelo banco (42501) vira 403, nunca 500', async () => {
    f.origens[0]!.escopos.push('notas_privadas:escrever');
    f.falhas.rls = true; // o servidor deixou passar; a RLS barra
    const r = await executarNaApi(f.dep, pedido({ operacao: 'adicionarNotaPrivada', metodo: 'POST', numero: 'INC0000001', corpo: texto({ texto: 'x' }) }));
    expect(r.status).toBe(403);
    expect(f.notas).toHaveLength(2);
    f.falhas.rls = false;
    const ok = await executarNaApi(f.dep, pedido({ operacao: 'adicionarNotaPrivada', metodo: 'POST', numero: 'INC0000001', corpo: texto({ texto: 'x' }) }));
    expect(ok.status).toBe(201);
    expect(ok.corpo).toMatchObject({ visibilidade: 'privada', texto: 'x' });
  });
});

describe('criar incidente', () => {
  test('CT-I41 201 com o incidente e Location pela rota', async () => {
    const r = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto(NOVO) }));
    expect(r.status).toBe(201);
    expect(r.corpo).toMatchObject({ numero: 'INC0000100', estado: 'novo', canal: 'api' });
    expect(r.cabecalhos.location).toBe('/api/v1/incidentes/INC0000100');
  });

  test('CT-I42 prioridade enviada e campo desconhecido: 422 com erros, nada criado', async () => {
    const r = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto({ ...NOVO, prioridade: 'P1' }) }));
    expect(r.status).toBe(422);
    expect((r.corpo as { erros: Record<string, string[]> }).erros).toEqual({ prioridade: ['Campo não aceito.'] });
    expect(f.incidentes.size).toBe(2);
  });

  test('CT-I43 JSON inválido 400; corpo grande 413; tipo errado 415; solicitante desconhecido 422', async () => {
    expect((await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: { tipo: 'texto', texto: '{x', bytes: 2 } }))).status).toBe(400);
    expect((await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST' }))).status).toBe(400);
    expect((await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: { tipo: 'grande' } }))).status).toBe(413);
    expect((await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: { tipo: 'tipo_de_conteudo' } }))).status).toBe(415);
    // 413 e 415 nem vão ao banco; o 400 vem depois da credencial e do escopo.
    expect(f.auth).toHaveLength(2);
    const r = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto({ ...NOVO, solicitante_email: 'nao@exemplo.com.br' }) }));
    expect(r.status).toBe(422);
    expect((r.corpo as { erros: unknown }).erros).toEqual({ solicitante_email: ['Nenhuma pessoa ativa com este e-mail.'] });
  });

  test('CT-I44 limite de escrita da origem: a 61ª no minuto é 429 com Retry-After 60', async () => {
    f.limite.cheio.add('api_escrita');
    const r = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto(NOVO) }));
    expect(r.status).toBe(429);
    expect(r.cabecalhos['retry-after']).toBe('60');
    expect(f.contagem.get('api_escrita:1')).toBe(1);
    const leitura = await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001' }));
    expect(leitura.status).toBe(200);
  });
});

describe('idempotência', () => {
  test('CT-I45 mesma chave e mesmo corpo: a resposta guardada com Idempotent-Replayed', async () => {
    const p = pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto(NOVO), chaveIdempotencia: 'pedido-1' });
    const a = await executarNaApi(f.dep, p);
    const b = await executarNaApi(f.dep, p);
    expect(b.status).toBe(201);
    expect(b.corpo).toEqual(a.corpo);
    expect(b.cabecalhos).toEqual({ 'idempotent-replayed': 'true', location: '/api/v1/incidentes/INC0000100' });
    expect(f.incidentes.size).toBe(3);
  });

  test('CT-I46 mesma chave com outro corpo ou noutra operação: 422 idempotencia_conflito', async () => {
    await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto(NOVO), chaveIdempotencia: 'k' }));
    const r = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto({ ...NOVO, titulo: 'Outro' }), chaveIdempotencia: 'k' }));
    expect(codigo(r)).toBe('idempotencia_conflito');
    expect(r.status).toBe(422);
    // A mesma chave noutra operação também é conflito (o hash inclui a operação e o número).
    const nota = await executarNaApi(f.dep, pedido({ operacao: 'adicionarNotaPublica', metodo: 'POST', numero: 'INC0000001', corpo: texto({ texto: 'x' }), chaveIdempotencia: 'k' }));
    expect(codigo(nota)).toBe('idempotencia_conflito');
  });

  test('CT-I47 requisição concorrente com a mesma chave ainda sem resposta: 409', async () => {
    const p = pedido({ operacao: 'adicionarNotaPublica', metodo: 'POST', numero: 'INC0000001', corpo: texto({ texto: 'Visto' }), chaveIdempotencia: 'n1' });
    await executarNaApi(f.dep, p);
    const guardada = f.idempotencia.get('1:n1')!;
    f.idempotencia.set('1:n1', { hash: guardada.hash });
    const r = await executarNaApi(f.dep, p);
    expect(r.status).toBe(409);
    expect(codigo(r)).toBe('idempotencia_em_andamento');
  });

  test('CT-I48 origem que exige idempotência: sem a chave 422 no cabeçalho; chave fora do formato 422', async () => {
    const sem = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', autorizacao: `Bearer ${CHAVE_B}`, corpo: texto(NOVO) }));
    expect((sem.corpo as { erros: unknown }).erros).toEqual({ 'Idempotency-Key': ['Envie o cabeçalho Idempotency-Key.'] });
    const ruim = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto(NOVO), chaveIdempotencia: 'com espaço' }));
    expect(ruim.status).toBe(422);
    const replay422 = pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto({ ...NOVO, solicitante_email: 'nao@exemplo.com.br' }), chaveIdempotencia: 'q' });
    await executarNaApi(f.dep, replay422);
    const de_novo = await executarNaApi(f.dep, replay422);
    expect(de_novo.status).toBe(422);
    expect(de_novo.problema).toBe(true);
    expect(de_novo.cabecalhos['idempotent-replayed']).toBe('true');
  });
});

describe('status e falhas', () => {
  test('CT-I49 status do registro alcançado', async () => {
    const r = await executarNaApi(f.dep, pedido({ operacao: 'consultarStatus', numero: 'INC0000001' }));
    expect(r).toEqual({ status: 200, cabecalhos: {}, corpo: { numero: 'INC0000001', tipo: 'incidente', estado: 'novo', prioridade: null, atualizado_em: '2026-12-06T10:00:00Z' } });
  });

  test('CT-I50 falha do banco: 500 sem detalhe e desfeita; sem SQLSTATE, 503; log só com campos da lista', async () => {
    f.falhas.criar = true;
    const r = await executarNaApi(f.dep, pedido({ operacao: 'criarIncidente', metodo: 'POST', corpo: texto(NOVO), chaveIdempotencia: 'z' }));
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.corpo)).not.toContain('falha');
    expect(f.idempotencia.has('1:z')).toBe(false);
    const [, evento, campos] = f.logs.at(-1)!;
    expect(evento).toBe('integracao.api');
    expect(campos).toMatchObject({ status: 500, origem_id: 1, codigo_erro: 'erro_interno' });
    f.dep.repo.comChaveApi = async () => { throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' }); };
    expect((await executarNaApi(f.dep, pedido({ operacao: 'consultarIncidente', numero: 'INC0000001' }))).status).toBe(503);
  });
});

describe('bloqueio por falhas do IP atômico (spec 0022, RF-J06 a RF-J09, PEND-222)', () => {
  const ERRADA = `Bearer fsm_prod_ZZZZZZZZ_${'z'.repeat(40)}`;
  const consulta = (p: Partial<PedidoDaApi> = {}) => pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', ...p });

  test('CT-J05 a vaga é reservada antes da credencial; o 401 a deixa; IPv6 do mesmo /64 na mesma chave', async () => {
    expect((await executarNaApi(f.dep, consulta({ autorizacao: 'Basic abc' }))).status).toBe(401);
    expect((await executarNaApi(f.dep, consulta({ autorizacao: ERRADA }))).status).toBe(401);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(2);
    expect(f.devolucoes).toEqual([]);
    await executarNaApi(f.dep, consulta({ autorizacao: ERRADA, ip: '2001:db8:0:1::5' }));
    await executarNaApi(f.dep, consulta({ autorizacao: ERRADA, ip: '2001:DB8:0:1:ffff:ffff:ffff:ffff' }));
    expect(f.contagem.get('integracao_falha_ip:2001:db8:0:1::/64')).toBe(2);
    // O IP cru (não a chave) continua indo ao banco de integração.
    expect(f.auth.at(-1)).toEqual({ tipo: 'api', ip: '2001:DB8:0:1:ffff:ffff:ffff:ffff' });
  });

  test('CT-J07 rajada paralela de 40 credenciais erradas do mesmo IP: no máximo 20 chegam ao banco', async () => {
    const respostas = await Promise.all(Array.from({ length: 40 }, () => executarNaApi(f.dep, consulta({ autorizacao: ERRADA }))));
    expect(f.auth.length).toBeLessThanOrEqual(20);
    expect(respostas.filter((r) => r.status === 429).length).toBeGreaterThanOrEqual(20);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(20);
  });

  test('CT-J08 requisições válidas devolvem a vaga em qualquer saída: nenhuma fica', async () => {
    for (let i = 0; i < 30; i++) expect((await executarNaApi(f.dep, consulta())).status).toBe(200);
    // 400, 422, 403, 404 e 429 da origem, depois da autenticação.
    const escrita = { operacao: 'criarIncidente' as const, metodo: 'POST' };
    expect((await executarNaApi(f.dep, pedido({ ...escrita, corpo: { tipo: 'texto', texto: '{', bytes: 1 } }))).status).toBe(400);
    expect((await executarNaApi(f.dep, pedido({ ...escrita, corpo: texto({ titulo: 'x' }) }))).status).toBe(422);
    expect((await executarNaApi(f.dep, pedido({ operacao: 'adicionarNotaPrivada', metodo: 'POST', numero: 'INC0000001', corpo: texto({ texto: 'x' }) }))).status).toBe(403);
    expect((await executarNaApi(f.dep, consulta({ numero: 'INC0000002' }))).status).toBe(404);
    f.limite.cheio.add('api_leitura');
    expect((await executarNaApi(f.dep, consulta())).status).toBe(429);
    f.limite.cheio.clear();
    // Banco de integração fora: 503, e a vaga volta (não é falha de credencial).
    const real = f.dep.repo.comChaveApi.bind(f.dep.repo);
    f.dep.repo.comChaveApi = async () => { throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' }); };
    expect((await executarNaApi(f.dep, consulta())).status).toBe(503);
    f.dep.repo.comChaveApi = real;
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(0);
    expect(f.reservas.size).toBe(0);
    expect(f.devolucoes).toHaveLength(36);
  });

  test('CT-J09 sem IP: nem reserva nem contagem, e o log; contador fora do ar: passa com aviso', async () => {
    expect((await executarNaApi(f.dep, consulta({ ip: null, autorizacao: ERRADA }))).status).toBe(401);
    expect((await executarNaApi(f.dep, consulta({ ip: null }))).status).toBe(200);
    expect([...f.contagem.keys()].filter((k) => k.startsWith('integracao_falha_ip:'))).toEqual([]);
    expect(f.logs.filter(([, , c]) => c?.codigo_erro === 'ip_desconhecido')).toHaveLength(2);
    f.limite.lancar = true;
    expect((await executarNaApi(f.dep, consulta())).status).toBe(200);
    expect((await executarNaApi(f.dep, consulta({ autorizacao: ERRADA }))).status).toBe(401);
    expect(f.logs.some(([, , c]) => c?.codigo_erro === 'limite_indisponivel')).toBe(true);
  });
});

describe('reserva barrada e IP com zona (spec 0022, emenda da revisão da 0.21.0: RF-J12 a RF-J15)', () => {
  const ERRADA = `Bearer fsm_prod_ZZZZZZZZ_${'z'.repeat(40)}`;
  const consulta = (p: Partial<PedidoDaApi> = {}) => pedido({ operacao: 'consultarIncidente', numero: 'INC0000001', ...p });
  const semEspera = () => { f.dep.esperar = async () => {}; };

  test('CT-J13 barrada duas vezes: falhas assentadas dão 300; vagas recentes dão 2 e vagas_em_voo; contagem fora dá 300', async () => {
    semEspera();
    for (let i = 0; i < 20; i++) expect((await executarNaApi(f.dep, consulta({ autorizacao: ERRADA }))).status).toBe(401);
    const recente = await executarNaApi(f.dep, consulta());
    expect(recente.status).toBe(429);
    expect(recente.cabecalhos['retry-after']).toBe('2');
    expect(f.logs.some(([, , c]) => c?.codigo_erro === 'vagas_em_voo')).toBe(true);
    f.limite.agora += 30;
    const assentada = await executarNaApi(f.dep, consulta());
    expect(assentada.cabecalhos['retry-after']).toBe('300');
    // A contagem das assentadas falha: o lado conservador.
    f.limite.agora = 0;
    const real = f.dep.limite.assentadas;
    f.dep.limite.assentadas = async () => { throw new Error('banco fora'); };
    expect((await executarNaApi(f.dep, consulta())).cabecalhos['retry-after']).toBe('300');
    f.dep.limite.assentadas = real;
    // Nenhuma das barradas chegou ao banco de integração nem gravou vaga.
    expect(f.auth).toHaveLength(20);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(20);
  });

  test('CT-J13 a segunda tentativa que cabe segue: a vaga em voo voltou durante a espera', async () => {
    for (let i = 0; i < 19; i++) await executarNaApi(f.dep, consulta({ autorizacao: ERRADA }));
    // Uma válida em voo segura a vigésima vaga até a espera da outra.
    let soltar: () => void = () => {};
    const presa = new Promise<void>((r) => { soltar = r; });
    const real = f.dep.repo.comChaveApi.bind(f.dep.repo);
    f.dep.repo.comChaveApi = async (pr, ch, ip, fn) => { await presa; return real(pr, ch, ip, fn); };
    let esperas = 0;
    f.dep.esperar = async () => { esperas++; soltar(); await new Promise((r) => setTimeout(r, 5)); };
    const emVoo = executarNaApi(f.dep, consulta());
    await new Promise((r) => setTimeout(r, 0));
    const segunda = await executarNaApi(f.dep, consulta());
    expect(esperas).toBe(1);
    expect(segunda.status).toBe(200);
    expect((await emVoo).status).toBe(200);
    expect(f.contagem.get('integracao_falha_ip:203.0.113.7')).toBe(19);
  });

  test('CT-J12 a devolução não segura a transação e termina antes da resposta', async () => {
    let soltar: () => void = () => {};
    const lenta = new Promise<void>((r) => { soltar = r; });
    const devolver = f.dep.limite.devolver;
    f.dep.limite.devolver = async (...a) => { await lenta; return devolver(...a); };
    const real = f.dep.repo.comChaveApi.bind(f.dep.repo);
    let transacaoTerminou = false;
    f.dep.repo.comChaveApi = async (pr, ch, ip, fn) => {
      const r = await real(pr, ch, ip, fn);
      transacaoTerminou = true;
      return r;
    };
    let respondeu = false;
    const resposta = executarNaApi(f.dep, consulta()).then((r) => { respondeu = true; return r; });
    for (let i = 0; i < 20 && !transacaoTerminou; i++) await new Promise((r) => setTimeout(r, 1));
    // A transação terminou com a devolução ainda pendente; a resposta espera.
    expect(transacaoTerminou).toBe(true);
    expect(respondeu).toBe(false);
    expect(f.reservas.size).toBe(1);
    soltar();
    expect((await resposta).status).toBe(200);
    expect(f.reservas.size).toBe(0);
  });

  test('CT-J14 55P03 na reserva falha fechada com 2 e limite_ocupado; outro erro do contador deixa passar', async () => {
    f.limite.lancar = true;
    f.limite.erro = Object.assign(new Error('dependência indisponível: banco'), {
      cause: Object.assign(new Error('canceling statement due to lock timeout'), { code: '55P03' }),
    });
    const r = await executarNaApi(f.dep, consulta());
    expect(r.status).toBe(429);
    expect(r.cabecalhos['retry-after']).toBe('2');
    expect(f.auth).toEqual([]);
    expect(f.logs.some(([, , c]) => c?.codigo_erro === 'limite_ocupado')).toBe(true);
    f.limite.erro = Object.assign(new Error('dependência indisponível: banco'), { cause: Object.assign(new Error('x'), { code: '57P01' }) });
    expect((await executarNaApi(f.dep, consulta())).status).toBe(200);
    expect(f.logs.some(([, , c]) => c?.codigo_erro === 'limite_indisponivel')).toBe(true);
  });
});
