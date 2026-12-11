// Acesso a dados, casos de uso e Server Actions das notificações e dos
// webhooks de saída, com o cliente do Supabase simulado (spec 0014: RF-X03
// a RF-X05, RF-X09, RF-X12, RF-X14 a RF-X21; CT-X05; ADR 0025, CTRL-045).
// Nenhuma mensagem do banco chega ao retorno; o segredo só sai cifrado
// para o banco e em claro uma vez para quem criou ou trocou.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, LINHA_PADRAO, USUARIO } from './apoio/supabase-falso';
import type { ContextoSaida } from '@/lib/casos-de-uso/administracao/integracoes-de-saida';
import { MENSAGENS_DE_SAIDA as M } from '@/lib/dominio/integracoes/mensagens-de-saida';
import { segredoValido } from '@/lib/dominio/integracoes/webhooks-saida';
import { MENSAGENS_DE_NOTIFICACOES as N } from '@/lib/dominio/notificacoes/mensagens';
import { MENSAGENS_DE_REGISTRO as MR } from '@/lib/dominio/registros/mensagens';

vi.mock('server-only', () => ({}));
class Interrupcao extends Error {
  constructor(readonly tipo: string) {
    super(tipo);
  }
}
vi.mock('next/navigation', () => ({
  redirect: () => { throw new Interrupcao('redirect'); },
  forbidden: () => { throw new Interrupcao('forbidden'); },
  notFound: () => { throw new Interrupcao('notFound'); },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }),
}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));
vi.mock('@/lib/dados/limite', () => ({ limitador: () => ({ permitir: async () => true, zerar: async () => undefined }) }));
// Nenhum teste resolve nome de verdade: o destino da ação é conferido por este dublê.
const dns = vi.hoisted(() => ({ resposta: { ok: true } as { ok: true } | { ok: false; falha: 'dns' | 'destino_nao_publico' } }));
vi.mock('@/lib/integracoes/http/saida', () => ({ conferirDestino: async () => dns.resposta }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  saida: typeof import('@/lib/casos-de-uso/administracao/integracoes-de-saida');
  notificacoes: typeof import('@/lib/casos-de-uso/administracao/notificacoes');
  acoesSaida: typeof import('@/app/_acoes/integracoes-de-saida');
  acoesNotificacoes: typeof import('@/app/_acoes/notificacoes');
  cifragem: typeof import('@/lib/cifragem');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    saida: await import('@/lib/casos-de-uso/administracao/integracoes-de-saida'),
    notificacoes: await import('@/lib/casos-de-uso/administracao/notificacoes'),
    acoesSaida: await import('@/app/_acoes/integracoes-de-saida'),
    acoesNotificacoes: await import('@/app/_acoes/notificacoes'),
    cifragem: await import('@/lib/cifragem'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
  dns.resposta = { ok: true };
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const V = '2026-12-11T10:00:00.123456+00:00';
const IDENT = 'ab000000-0000-4000-8000-0000000000aa';
const URL_OK = 'https://hooks.exemplo.com.br/entrada';
const SEGREDO = `whsec_${'Q'.repeat(43)}`;
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });
const ok = (data: unknown) => ({ data, error: null });
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);

const WEBHOOK = {
  id: 7, identificador: IDENT, nome: 'ERP', url: URL_OK, eventos: ['incidente.criado'], tipos_registro: [], estado: 'ativa',
  falhas_consecutivas: 0, ultimo_sucesso_em: null, segredo_final: 'QQQQ', versao_chave: 1, segredo_anterior_ate: null, criado_em: V, atualizado_em: V,
};
const MODELO = {
  id: 3, codigo: 'nota_publica_email', canal: 'email', assunto: '[{{registro.numero}}]', corpo: 'x {{link}}', ativo: true,
  de_fabrica: true, restauravel: true, atualizado_em: V, variaveis: ['link'],
};
const REGRA = {
  id: 2, nome: 'Avisar solicitante', tipo_registro: null, evento: 'criado', destinatarios: ['solicitante'], canais: ['email'], ativo: false,
  desativada_em: V, desativada_por: 'Marcos Oliveira', atualizado_em: V,
};
const RESPOSTAS: Record<string, unknown> = {
  ler_webhooks_saida: [WEBHOOK], criar_webhook_saida: WEBHOOK, salvar_webhook_saida: WEBHOOK, definir_situacao_webhook: WEBHOOK,
  trocar_segredo_webhook: { ...WEBHOOK, segredo_anterior_ate: V },
  ler_entregas_webhook: [{
    id: 1, id_evento: IDENT, evento: 'incidente.criado', numero: 'INC0000001', estado: 'dead_letter', tentativas: 8, status_http: 500,
    ultimo_erro: 'http_500', criado_em: V, proxima_tentativa_em: V, entregue_em: null,
  }],
  reenviar_entrega_webhook: { id: 1, estado: 'pendente' }, reenviar_dead_letter_webhook: { reenviadas: 3 },
  ler_registro_de_entregas: [{
    id: 1, tipo_evento: 'nota_publica', canal: 'email', estado: 'enviado', tentativas: 1, ultimo_erro: null, motivo_supressao: null,
    numero: 'INC0000001', destinatario: 'Ana', criado_em: V, enviado_em: V, proxima_tentativa_em: V,
  }],
  ler_chamadas_de_origem: [{ id_entrega: IDENT, estado: 'erro', tentativas: 1, erro: 'mapeamento', tamanho_bytes: 120, recebida_em: V, processada_em: null }],
  ler_modelos_mensagem: { modelos: [MODELO, { ...MODELO, id: 4, codigo: 'conta_troca_email', assunto: 'Confirme', corpo: 'Abra {{link}}' }], variaveis: ['link'] },
  salvar_modelo_mensagem: MODELO, restaurar_modelo_mensagem: MODELO,
  ler_regras_notificacao: [REGRA], salvar_regra_notificacao: REGRA,
};
const PADRAO = (nome: string) => (nome in RESPOSTAS ? ok(RESPOSTAS[nome]) : undefined);

function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}): ContextoSaida {
  cliente = criarClienteFalso({ rpcPor: (nome) => respostas[nome] ?? PADRAO(nome) });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date('2026-12-11T12:00:00Z'),
    usuarioId: USUARIO, papeis: ['administrador'],
    cifrar: (texto, aad) => m.cifragem.cifrar(texto, aad, 'integracoes'),
    gerarSegredo: () => SEGREDO, novoIdentificador: () => IDENT, conferirDestino: async () => dns.resposta,
  };
}
const ultimaRpc = (nome: string) => chamadasDe(cliente, `rpc:${nome}`).at(-1)?.[0] as Record<string, unknown> | undefined;
const ASSINATURA = { nome: 'ERP', url: ` ${URL_OK} `, eventos: ['incidente.criado' as const], tiposRegistro: [] };

describe('webhooks de saída (RF-X03 a RF-X05, RF-X16)', () => {
  test('criar: URL normalizada, segredo cifrado com o AAD do identificador e devolvido uma vez', async () => {
    const r = await m.saida.criarWebhook(contexto(), ASSINATURA);
    expect(r).toMatchObject({ ok: true, valor: { id: 7, segredo: SEGREDO } });
    const a = ultimaRpc('criar_webhook_saida')!;
    expect(a).toMatchObject({ p_identificador: IDENT, p_url: URL_OK, p_final: 'QQQQ', p_versao_chave: 1, p_id_correlacao: CORRELACAO });
    expect(JSON.stringify(a)).not.toContain('whsec_');
    const cifrado = Buffer.from((a.p_cifrado as string).slice(2), 'hex');
    const nonce = Buffer.from((a.p_nonce as string).slice(2), 'hex');
    expect(m.cifragem.decifrar(cifrado, nonce, `webhooks_saida:segredo_cifrado:${IDENT}`, 'integracoes')).toBe(SEGREDO);
  });
  test('destino recusado antes do banco: sintaxe, rede interna e nome que não resolve', async () => {
    expect(recusa(await m.saida.criarWebhook(contexto(), { ...ASSINATURA, url: 'http://hooks.exemplo.com.br/' }))).toEqual(['entrada_invalida', M.urlDeSaida]);
    dns.resposta = { ok: false, falha: 'destino_nao_publico' };
    expect(recusa(await m.saida.criarWebhook(contexto(), ASSINATURA))).toEqual(['entrada_invalida', M.destinoInterno]);
    dns.resposta = { ok: false, falha: 'dns' };
    expect(recusa(await m.saida.salvarWebhook(contexto(), { id: 7, atualizadoEm: V, ...ASSINATURA }))).toEqual(['entrada_invalida', M.destinoSemResposta]);
    expect(ultimaRpc('criar_webhook_saida')).toBeUndefined();
  });
  test('o gatilho do destino e a trava viram mensagens do domínio', async () => {
    expect(recusa(await m.saida.criarWebhook(contexto({ criar_webhook_saida: erroDb('23514') }), ASSINATURA))).toEqual(['entrada_invalida', M.urlDeSaida]);
    expect(recusa(await m.saida.salvarWebhook(contexto({ salvar_webhook_saida: erroDb('40001') }), { id: 7, atualizadoEm: V, ...ASSINATURA })))
      .toEqual(['conflito_de_versao', M.conflito]);
    expect(recusa(await m.saida.salvarWebhook(contexto({ salvar_webhook_saida: erroDb('42501') }), { id: 7, atualizadoEm: V, ...ASSINATURA })))
      .toEqual(['sem_permissao', M.semPermissao]);
  });
  test('editar, situação e leitura', async () => {
    const c = contexto();
    expect((await m.saida.salvarWebhook(c, { id: 7, atualizadoEm: V, ...ASSINATURA })).ok).toBe(true);
    expect(ultimaRpc('salvar_webhook_saida')).toMatchObject({ p_id: 7, p_url: URL_OK, p_tipos_registro: [] });
    expect((await m.saida.definirSituacaoWebhook(c, { id: 7, atualizadoEm: V, ativa: true })).ok).toBe(true);
    expect(ultimaRpc('definir_situacao_webhook')).toEqual({ p_id: 7, p_atualizado_em: V, p_ativa: true, p_id_correlacao: CORRELACAO });
    expect(await m.saida.lerWebhooks(c)).toMatchObject({ ok: true, valor: [{ segredo_final: 'QQQQ' }] });
  });
  test('trocar o segredo pelo identificador lido do banco; assinatura sumida', async () => {
    const r = await m.saida.trocarSegredoWebhook(contexto(), { id: 7, atualizadoEm: V });
    expect(r).toMatchObject({ ok: true, valor: { segredo: SEGREDO, segredo_anterior_ate: V } });
    expect(ultimaRpc('trocar_segredo_webhook')).toMatchObject({ p_id: 7, p_identificador: IDENT });
    expect(recusa(await m.saida.trocarSegredoWebhook(contexto(), { id: 8, atualizadoEm: V }))).toEqual(['nao_encontrado', M.webhookNaoEncontrado]);
    expect(recusa(await m.saida.trocarSegredoWebhook(contexto({ ler_webhooks_saida: erroDb('42501') }), { id: 7, atualizadoEm: V })))
      .toEqual(['sem_permissao', M.semPermissao]);
    expect(recusa(await m.saida.criarWebhook(contexto({ criar_webhook_saida: erroDb('22023') }), ASSINATURA))).toEqual(['entrada_invalida', M.entradaInvalida]);
    expect((await m.saida.trocarSegredoWebhook(contexto({ trocar_segredo_webhook: erroDb('40001') }), { id: 7, atualizadoEm: V })).ok).toBe(false);
  });
  test('resposta com segredo ou campo a mais é falha de dependência', async () => {
    await expect(m.saida.lerWebhooks(contexto({ ler_webhooks_saida: ok([{ ...WEBHOOK, segredo_cifrado: 'x' }]) }))).rejects.toMatchObject({ name: 'FalhaDeDependencia' });
  });
});

describe('entregas e registros (RF-X09, RF-X17 a RF-X19)', () => {
  test('leituras e reenvios chegam às RPCs com os filtros', async () => {
    const c = contexto();
    expect((await m.saida.lerEntregas(c, { webhookId: 7, estado: 'dead_letter' })).ok).toBe(true);
    expect(ultimaRpc('ler_entregas_webhook')).toEqual({ p_webhook: 7, p_estado: 'dead_letter', p_limite: 50 });
    expect(await m.saida.reenviarEntrega(c, { entregaId: 1 })).toMatchObject({ ok: true, valor: { estado: 'pendente' } });
    const desde = new Date('2026-12-01T00:00:00Z');
    const ate = new Date('2026-12-10T00:00:00Z');
    expect(await m.saida.reenviarDeadLetter(c, { webhookId: 7, desde, ate })).toMatchObject({ ok: true, valor: { reenviadas: 3 } });
    expect(ultimaRpc('reenviar_dead_letter_webhook')).toMatchObject({ p_desde: desde.toISOString(), p_ate: ate.toISOString() });
    expect((await m.saida.lerRegistroDeEntregas(c, { canal: 'email', estado: null })).ok).toBe(true);
    expect(ultimaRpc('ler_registro_de_entregas')).toEqual({ p_canal: 'email', p_estado: null, p_limite: 50 });
    expect((await m.saida.lerChamadasDeOrigem(c, { origemId: 2, soFalhas: true })).ok).toBe(true);
    expect(ultimaRpc('ler_chamadas_de_origem')).toEqual({ p_origem: 2, p_so_falhas: true, p_limite: 50 });
  });
  test('as recusas próprias de cada RPC', async () => {
    expect(recusa(await m.saida.reenviarEntrega(contexto({ reenviar_entrega_webhook: erroDb('P0002') }), { entregaId: 1 }))).toEqual(['nao_encontrado', M.entregaNaoEncontrada]);
    expect(recusa(await m.saida.reenviarEntrega(contexto({ reenviar_entrega_webhook: erroDb('23514') }), { entregaId: 1 }))).toEqual(['regra_violada', M.entregaNaoReenviavel]);
    const d = new Date(0);
    expect(recusa(await m.saida.reenviarDeadLetter(contexto({ reenviar_dead_letter_webhook: erroDb('22023') }), { webhookId: 7, desde: d, ate: d })))
      .toEqual(['entrada_invalida', M.intervalo]);
    expect(recusa(await m.saida.lerChamadasDeOrigem(contexto({ ler_chamadas_de_origem: erroDb('P0002') }), { origemId: 2, soFalhas: false })))
      .toEqual(['nao_encontrado', M.origemNaoEncontrada]);
    expect(recusa(await m.saida.lerEntregas(contexto({ ler_entregas_webhook: erroDb('P0002') }), { webhookId: 9, estado: null })))
      .toEqual(['nao_encontrado', M.webhookNaoEncontrado]);
  });
  test('registro de entregas com corpo ou endereço é recusado pelo formato (RF-258)', async () => {
    const linha = (RESPOSTAS.ler_registro_de_entregas as object[])[0];
    await expect(m.saida.lerRegistroDeEntregas(contexto({ ler_registro_de_entregas: ok([{ ...linha, destino: 'ana\u0040exemplo.test' }]) }), { canal: null, estado: null })) // scan-secrets:allow (fictício)
      .rejects.toMatchObject({ name: 'FalhaDeDependencia' });
  });
});

describe('modelos e regras (RF-X12, RF-X14, RF-X15, RF-X20)', () => {
  test('salvar confere o modelo pelo código e canal do banco', async () => {
    const c = contexto();
    expect((await m.notificacoes.salvarModelo(c, { id: 3, atualizadoEm: V, assunto: 'Novo [{{registro.numero}}]', corpo: 'x', ativo: true })).ok).toBe(true);
    expect(ultimaRpc('salvar_modelo_mensagem')).toEqual({
      p_id: 3, p_atualizado_em: V, p_assunto: 'Novo [{{registro.numero}}]', p_corpo: 'x', p_ativo: true, p_id_correlacao: CORRELACAO,
    });
    expect(recusa(await m.notificacoes.salvarModelo(c, { id: 3, atualizadoEm: V, assunto: null, corpo: 'x', ativo: true })))
      .toEqual(['entrada_invalida', N.modelo.assunto_obrigatorio]);
    expect(recusa(await m.notificacoes.salvarModelo(c, { id: 3, atualizadoEm: V, assunto: 'a', corpo: '{{nota_privada}}', ativo: true })))
      .toEqual(['entrada_invalida', 'Variável não permitida para este destinatário.']);
    expect(recusa(await m.notificacoes.salvarModelo(c, { id: 4, atualizadoEm: V, assunto: 'a', corpo: 'sem link', ativo: true })))
      .toEqual(['entrada_invalida', N.modelo.link_obrigatorio]);
    expect(recusa(await m.notificacoes.salvarModelo(c, { id: 9, atualizadoEm: V, assunto: 'a', corpo: 'x', ativo: true })))
      .toEqual(['nao_encontrado', N.modeloNaoEncontrado]);
    expect((await m.notificacoes.salvarModelo(contexto({ ler_modelos_mensagem: erroDb('42501') }), { id: 3, atualizadoEm: V, assunto: 'a', corpo: 'x', ativo: true })).ok)
      .toBe(false);
  });
  test('restaurar, prévia e leituras', async () => {
    const c = contexto();
    expect((await m.notificacoes.restaurarModelo(c, { id: 3, atualizadoEm: V })).ok).toBe(true);
    expect(recusa(await m.notificacoes.restaurarModelo(contexto({ restaurar_modelo_mensagem: erroDb('22023') }), { id: 3, atualizadoEm: V })))
      .toEqual(['regra_violada', N.modeloSemFabrica]);
    expect(await m.notificacoes.previsualizarModelo(c, { assunto: null, corpo: '{{registro.numero}}' })).toEqual({ ok: true, valor: { assunto: '', corpo: 'INC0004512' } });
    expect(await m.notificacoes.lerModelos(c)).toMatchObject({ ok: true, valor: { variaveis: ['link'] } });
    expect(await m.notificacoes.lerRegras(c)).toMatchObject({ ok: true, valor: [{ desativada_por: 'Marcos Oliveira' }] });
  });
  test('regra: restrições do esquema antes do banco; criar e editar', async () => {
    const c = contexto();
    const base = { id: null, atualizadoEm: null, nome: 'R', tipoRegistro: null, evento: 'criado' as const, destinatarios: ['solicitante' as const], canais: ['email' as const], ativo: true };
    expect((await m.notificacoes.salvarRegra(c, base)).ok).toBe(true);
    expect(ultimaRpc('salvar_regra_notificacao')).toMatchObject({ p_id: null, p_atualizado_em: null, p_evento: 'criado', p_ativo: true });
    expect(recusa(await m.notificacoes.salvarRegra(c, { ...base, evento: 'nota_privada' }))).toEqual(['entrada_invalida', N.regra.nota_privada_destinatario]);
    expect(recusa(await m.notificacoes.salvarRegra(contexto({ salvar_regra_notificacao: erroDb('P0002') }), { ...base, id: 9, atualizadoEm: V })))
      .toEqual(['nao_encontrado', N.regraNaoEncontrada]);
  });
});

describe('Server Actions (CT-X05, RF-X21)', () => {
  const formulario = (campos: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) f.append(k, x);
    return f;
  };
  const comPapeis = (papeis: string[], rpcPor: (nome: string) => { data: unknown; error: unknown } | undefined = PADRAO) => {
    cliente = criarClienteFalso({ linha: { ...LINHA_PADRAO, papeis }, rpcPor });
  };

  test('quem não é administrador recebe 404', async () => {
    comPapeis(['agente']);
    await expect(m.acoesSaida.lerWebhooksSaida(null, formulario({}))).rejects.toMatchObject({ tipo: 'notFound' });
    comPapeis(['auditor']);
    await expect(m.acoesNotificacoes.lerRegrasNotificacao(null, formulario({}))).rejects.toMatchObject({ tipo: 'notFound' });
  });
  test('campo repetido vira lista; entrada recusada pelo Zod devolve os campos', async () => {
    comPapeis(['administrador']);
    expect((await m.acoesSaida.criarWebhookSaida(null, formulario({ nome: 'ERP', url: URL_OK, eventos: ['incidente.criado', 'incidente.fechado'] }))).ok).toBe(true);
    expect(ultimaRpc('criar_webhook_saida')).toMatchObject({ p_eventos: ['incidente.criado', 'incidente.fechado'] });
    expect(await m.acoesSaida.criarWebhookSaida(null, formulario({ nome: 'ERP', url: URL_OK, eventos: 'nota_privada.criada' })))
      .toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { eventos: M.eventos } });
  });
  test('cada ação chega ao caso de uso, e o segredo não vai para o log', async () => {
    comPapeis(['administrador']);
    const s = m.acoesSaida;
    const n = m.acoesNotificacoes;
    const nada = formulario({});
    const criado = await s.criarWebhookSaida(null, formulario({ nome: 'ERP', url: URL_OK, eventos: 'incidente.criado' }));
    expect(criado.ok && segredoValido(criado.valor.segredo)).toBe(true);
    expect((await s.lerWebhooksSaida(null, nada)).ok).toBe(true);
    expect((await s.salvarWebhookSaida(null, formulario({ id: '7', atualizadoEm: V, nome: 'ERP', url: URL_OK, eventos: 'incidente.criado' }))).ok).toBe(true);
    expect((await s.definirSituacaoWebhook(null, formulario({ id: '7', atualizadoEm: V, ativa: 'on' }))).ok).toBe(true);
    expect((await s.trocarSegredoWebhook(null, formulario({ id: '7', atualizadoEm: V }))).ok).toBe(true);
    expect((await s.lerEntregasWebhook(null, formulario({ webhookId: '7' }))).ok).toBe(true);
    expect((await s.reenviarEntregaWebhook(null, formulario({ entregaId: '1' }))).ok).toBe(true);
    expect((await s.reenviarDeadLetterWebhook(null, formulario({ webhookId: '7', desde: '2026-12-01T00:00:00Z', ate: '2026-12-10T00:00:00Z' }))).ok).toBe(true);
    expect((await s.lerRegistroDeEntregas(null, nada)).ok).toBe(true);
    expect((await s.lerChamadasDeOrigem(null, formulario({ origemId: '2', soFalhas: 'on' }))).ok).toBe(true);
    expect((await n.lerModelosMensagem(null, nada)).ok).toBe(true);
    expect((await n.salvarModeloMensagem(null, formulario({ id: '3', atualizadoEm: V, assunto: 'A', corpo: 'x', ativo: 'on' }))).ok).toBe(true);
    expect((await n.restaurarModeloMensagem(null, formulario({ id: '3', atualizadoEm: V }))).ok).toBe(true);
    expect((await n.previsualizarModeloMensagem(null, formulario({ corpo: '{{link}}' }))).ok).toBe(true);
    expect((await n.lerRegrasNotificacao(null, nada)).ok).toBe(true);
    expect((await n.salvarRegraNotificacao(null, formulario({ nome: 'R', evento: 'criado', destinatarios: ['solicitante', 'responsavel'], canais: 'app' }))).ok).toBe(true);
    expect(ultimaRpc('salvar_regra_notificacao')).toMatchObject({ p_destinatarios: ['solicitante', 'responsavel'], p_canais: ['app'] });
    expect(saidaDeLog.join('\n')).not.toContain('whsec_');
  });
  test('o destino da ação passa pela resolução conferida', async () => {
    comPapeis(['administrador']);
    dns.resposta = { ok: false, falha: 'destino_nao_publico' };
    expect(await m.acoesSaida.criarWebhookSaida(null, formulario({ nome: 'ERP', url: URL_OK, eventos: 'incidente.criado' })))
      .toMatchObject({ ok: false, mensagem: M.destinoInterno });
  });
  test('banco fora do ar: mensagem genérica e evento no log, sem a mensagem do banco', async () => {
    comPapeis(['administrador'], (nome) => (nome.startsWith('ler_') && nome !== 'minha_autorizacao' ? erroDb('XX000') : undefined));
    expect(await m.acoesSaida.lerWebhooksSaida(null, formulario({}))).toMatchObject({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(await m.acoesNotificacoes.lerModelosMensagem(null, formulario({}))).toMatchObject({ ok: false, codigo: 'falha_de_dependencia' });
    const log = saidaDeLog.join('\n');
    expect(log).toContain('integracoes_de_saida.acao_falhou');
    expect(log).toContain('notificacoes.acao_falhou');
    expect(log).not.toContain('mensagem interna');
  });
  test('defeito que não é de dependência sobe', async () => {
    comPapeis(['administrador']);
    const a = vi.spyOn(m.saida, 'lerWebhooks').mockRejectedValueOnce(new TypeError('defeito'));
    await expect(m.acoesSaida.lerWebhooksSaida(null, formulario({}))).rejects.toThrow('defeito');
    a.mockRestore();
    const b = vi.spyOn(m.notificacoes, 'lerRegras').mockRejectedValueOnce(new TypeError('defeito'));
    await expect(m.acoesNotificacoes.lerRegrasNotificacao(null, formulario({}))).rejects.toThrow('defeito');
    b.mockRestore();
  });
});
