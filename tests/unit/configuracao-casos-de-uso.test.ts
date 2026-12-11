// Acesso a dados, casos de uso e Server Actions da configuração, com o
// cliente do Supabase simulado (spec 0013: RF-W01 a RF-W17; CT-W04; ADR
// 0025, CTRL-045). Nenhuma mensagem do banco chega ao retorno; o formato
// de cada resposta é conferido; a URL do Teams só sai cifrada.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, LINHA_PADRAO, USUARIO } from './apoio/supabase-falso';
import type { ContextoConfiguracao } from '@/lib/casos-de-uso/administracao/configuracao';
import { MENSAGENS_DA_CONFIGURACAO as M } from '@/lib/dominio/configuracao/mensagens';
import { MATRIZ_PADRAO } from '@/lib/dominio/registros/prioridade';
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
// Spec 0016: nenhum teste resolve nome de verdade; o DNS do canal é este dublê.
const dns = vi.hoisted(() => ({
  resposta: { ok: true } as { ok: true } | { ok: false; falha: 'dns' | 'destino_nao_publico' }, hosts: [] as string[],
}));
vi.mock('@/lib/integracoes/http/saida', () => ({ conferirDestino: async (host: string) => { dns.hosts.push(host); return dns.resposta; } }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  caso: typeof import('@/lib/casos-de-uso/administracao/configuracao');
  acoes: typeof import('@/app/_acoes/configuracao');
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
    caso: await import('@/lib/casos-de-uso/administracao/configuracao'),
    acoes: await import('@/app/_acoes/configuracao'),
    cifragem: await import('@/lib/cifragem'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
  dns.resposta = { ok: true };
  dns.hosts.length = 0;
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const V = '2026-12-11T10:00:00.123456+00:00';
const HASH = 'a'.repeat(32);
const URL_DO_TEAMS = 'https://prod-00.westus.logic.azure.com/workflows/abc/triggers/manual/paths/invoke?sig=X9F2A';
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });
const ok = (data: unknown) => ({ data, error: null });
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
const FABRICA = Object.entries(MATRIZ_PADRAO).flatMap(([impacto, linha]) =>
  Object.entries(linha).map(([urgencia, prioridade]) => ({ impacto, urgencia, prioridade })));

const LEITURAS: Record<string, unknown> = {
  ler_parametros: {
    parametros: [{ chave: 'itens_por_pagina', valor: 25, descricao: 'Itens por página', atualizado_em: V }],
    fuso: 'America/Sao_Paulo', idioma: 'pt-BR', atualizado_em: V,
  },
  ler_matriz_prioridade: { celulas: FABRICA, hash: HASH, versoes: [{ versao: 1, celulas: FABRICA, criado_em: V, autor: null }] },
  ler_estados_e_motivos: {
    estados: [{ tipo: 'incidente', estado: 'novo', rotulo: 'Novo', terminal: false, ordem: 1, atualizado_em: V }],
    motivos_espera: [{ codigo: 'aguardando_usuario', rotulo: 'Aguardando usuário', pausa_sla: true, ativo: true, atualizado_em: V }],
    codigos_resolucao: [{ codigo: 'resolvido', tipo: 'incidente', rotulo: 'Resolvido', de_sistema: false, ativo: true, ordem: 1, atualizado_em: V }],
    motivos_cancelamento: [{ id: 1, tipo: 'incidente', rotulo: 'Duplicado', uso: 'agente', exige_texto: false, ativo: true, ordem: 1, atualizado_em: V }],
  },
  ler_categorias_e_servicos: {
    categorias: [
      { id: 1, tipo: 'incidente', nome: 'Rede', pai_id: null, nivel: 1, sensivel: false, grupo_restrito_id: null, ativo: true, atualizado_em: V, em_uso: true },
      { id: 2, tipo: 'incidente', nome: 'Wi-Fi', pai_id: 1, nivel: 2, sensivel: false, grupo_restrito_id: null, ativo: true, atualizado_em: V, em_uso: false },
      { id: 3, tipo: 'incidente', nome: 'Sinal', pai_id: 2, nivel: 3, sensivel: false, grupo_restrito_id: null, ativo: true, atualizado_em: V, em_uso: false },
    ],
    servicos: [{
      id: 1, nome: 'E-mail', descricao: null, criticidade: 'alta', grupo_suporte_id: 4, grupo_suporte: 'Rede', dono_id: null, dono: null,
      janela_manutencao: null, sistemas: ['Exchange'], ativo: true, atualizado_em: V,
    }],
  },
  ler_checklist_go_live: {
    itens: [{ item: 'nome_da_empresa', tipo: 'automatico', ok: true }, { item: 'backup_agendado', tipo: 'manual', ok: false }],
    concluivel: false, confirmacoes: [], concluido_em: null,
  },
  ler_canal_teams_grupo: { id: 4, canal_chat: 'teams', definido: true, final: '9F2A', versao_chave: 1, atualizado_em: V },
  ler_eventos_canal_grupo: {
    id: 4, canal_chat: 'teams', definido: true, eventos: ['sla_violado'],
    permitidos: ['registro_criado', 'atribuido_sem_responsavel', 'sla_alerta', 'sla_violado', 'incidente_grave'], atualizado_em: V,
  },
};
const GRAVACOES: Record<string, unknown> = {
  salvar_parametro: { chave: 'itens_por_pagina', valor: 30, atualizado_em: V },
  salvar_fuso_padrao: { fuso: 'America/Manaus', atualizado_em: V },
  definir_matriz_prioridade: { alteradas: 1, hash: HASH, versoes: 2 },
  salvar_rotulo_estado: { tipo: 'incidente', estado: 'novo', rotulo: 'Aberto', atualizado_em: V },
  salvar_motivo_espera: { codigo: 'aguardando_usuario', atualizado_em: V },
  salvar_codigo_resolucao: { codigo: 'contorno', atualizado_em: V },
  salvar_motivo_cancelamento: { id: 2, atualizado_em: V },
  salvar_categoria: { id: 4, atualizado_em: V },
  salvar_servico: { id: 2, atualizado_em: V },
  confirmar_item_go_live: { item: 'backup_agendado', confirmado: true },
  concluir_go_live: { concluido_em: V },
  definir_canal_teams_grupo: { id: 4, atualizado_em: V, final: '9F2A' },
  remover_canal_teams_grupo: { id: 4, atualizado_em: V, final: null },
  definir_eventos_canal_grupo: { id: 4, eventos: ['registro_criado', 'sla_violado'], atualizado_em: V },
};
const PADRAO = (nome: string) => (nome in LEITURAS ? ok(LEITURAS[nome]) : nome in GRAVACOES ? ok(GRAVACOES[nome]) : undefined);

/** Contexto com o cliente falso: `respostas` por nome de RPC, o resto pelo padrão. */
function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}, permiteDemo = false): ContextoConfiguracao {
  cliente = criarClienteFalso({ rpcPor: (nome) => respostas[nome] ?? PADRAO(nome) });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date('2026-12-11T12:00:00Z'),
    usuarioId: USUARIO, papeis: ['administrador'], permiteDemo,
    cifrar: (texto, aad) => m.cifragem.cifrar(texto, aad, 'integracoes'),
    conferirDestino: async (host) => { dns.hosts.push(host); return dns.resposta; },
  };
}
const ultimaRpc = (nome: string) => chamadasDe(cliente, `rpc:${nome}`).at(-1)?.[0] as Record<string, unknown> | undefined;

describe('parâmetros e fuso (RF-W01, RF-W02, RF-W11)', () => {
  test('a leitura leva o exemplo do número', async () => {
    const r = await m.caso.lerParametros(contexto());
    expect(r).toMatchObject({ ok: true, valor: { fuso: 'America/Sao_Paulo', exemploDoNumero: 'INC0001234' } });
  });
  test('valor fora da faixa recusado antes do banco, com a mensagem do painel', async () => {
    const c = contexto();
    expect(recusa(await m.caso.salvarParametro(c, { chave: 'anexo_tamanho_maximo_mb', valor: '26', atualizadoEm: V })))
      .toEqual(['entrada_invalida', 'O máximo permitido é 25 MB']);
    expect(recusa(await m.caso.salvarParametro(c, { chave: 'anexo_tipos_permitidos', valor: 'image/png, text/html', atualizadoEm: V })))
      .toEqual(['entrada_invalida', M.tipoAtivo]);
    expect(ultimaRpc('salvar_parametro')).toBeUndefined();
  });
  test('valor válido vai como JSON, com a correlação', async () => {
    const c = contexto();
    expect((await m.caso.salvarParametro(c, { chave: 'itens_por_pagina', valor: '30', atualizadoEm: V })).ok).toBe(true);
    expect(ultimaRpc('salvar_parametro')).toEqual({ p_chave: 'itens_por_pagina', p_valor: 30, p_atualizado_em: V, p_id_correlacao: CORRELACAO });
  });
  test('trava, chave sumida e guarda do banco viram mensagens do domínio', async () => {
    const e = { chave: 'itens_por_pagina' as const, valor: '30', atualizadoEm: V };
    expect(recusa(await m.caso.salvarParametro(contexto({ salvar_parametro: erroDb('40001') }), e))).toEqual(['conflito_de_versao', M.conflitoDeVersao]);
    expect(recusa(await m.caso.salvarParametro(contexto({ salvar_parametro: erroDb('P0002') }), e))).toEqual(['nao_encontrado', M.parametroDesconhecido]);
    expect(recusa(await m.caso.salvarParametro(contexto({ salvar_parametro: erroDb('23514') }), e))).toEqual(['regra_violada', M.recusadoPeloBanco]);
    expect(recusa(await m.caso.salvarParametro(contexto({ salvar_parametro: erroDb('42501') }), e))).toEqual(['sem_permissao', M.semPermissao]);
  });
  test('fuso fora da lista', async () => {
    const r = await m.caso.salvarFusoPadrao(contexto({ salvar_fuso_padrao: erroDb('22023') }), { fuso: 'America/Atlantida', atualizadoEm: V });
    expect(recusa(r)).toEqual(['entrada_invalida', M.fuso]);
  });
});

describe('matriz (RF-W03, RF-W12)', () => {
  test('incompleta recusada antes do banco; completa vai com o hash', async () => {
    const c = contexto();
    expect(recusa(await m.caso.definirMatrizPrioridade(c, { celulas: FABRICA.slice(0, 8), hash: HASH }))).toEqual(['entrada_invalida', M.matrizIncompleta]);
    expect(await m.caso.definirMatrizPrioridade(c, { celulas: FABRICA, hash: HASH })).toEqual({ ok: true, valor: { alteradas: 1, hash: HASH, versoes: 2 } });
    expect(ultimaRpc('definir_matriz_prioridade')).toEqual({ p_celulas: FABRICA, p_hash: HASH, p_id_correlacao: CORRELACAO });
    expect((await m.caso.lerMatrizPrioridade(c)).ok).toBe(true);
  });
  test('hash antigo e matriz recusada pelo banco', async () => {
    const e = { celulas: FABRICA, hash: HASH };
    expect(recusa(await m.caso.definirMatrizPrioridade(contexto({ definir_matriz_prioridade: erroDb('40001') }), e)))
      .toEqual(['conflito_de_versao', M.conflitoDeVersao]);
    expect(recusa(await m.caso.definirMatrizPrioridade(contexto({ definir_matriz_prioridade: erroDb('22023') }), e)))
      .toEqual(['entrada_invalida', M.matrizIncompleta]);
  });
});

describe('estados, motivos e códigos (RF-W04 a RF-W06, RF-W13)', () => {
  test('cada gravação com os argumentos da RPC', async () => {
    const c = contexto();
    expect((await m.caso.lerEstadosEMotivos(c)).ok).toBe(true);
    expect((await m.caso.salvarRotuloEstado(c, { tipo: 'incidente', estado: 'novo', rotulo: 'Aberto', atualizadoEm: V })).ok).toBe(true);
    expect(ultimaRpc('salvar_rotulo_estado')).toEqual({ p_tipo: 'incidente', p_estado: 'novo', p_rotulo: 'Aberto', p_atualizado_em: V, p_id_correlacao: CORRELACAO });
    expect((await m.caso.salvarMotivoEspera(c, { codigo: 'aguardando_usuario', rotulo: 'Aguardando', pausaSla: false, ativo: true, atualizadoEm: V })).ok).toBe(true);
    expect(ultimaRpc('salvar_motivo_espera')).toMatchObject({ p_pausa_sla: false, p_ativo: true });
    expect((await m.caso.salvarCodigoResolucao(c, { codigo: 'contorno', atualizadoEm: null, tipo: 'incidente', rotulo: 'Contorno', ativo: true, ordem: 2 })).ok).toBe(true);
    expect(ultimaRpc('salvar_codigo_resolucao')).toEqual({
      p_codigo: 'contorno', p_atualizado_em: null, p_tipo: 'incidente', p_rotulo: 'Contorno', p_ativo: true, p_ordem: 2, p_id_correlacao: CORRELACAO,
    });
    const motivo = { id: null, atualizadoEm: null, tipo: 'incidente' as const, rotulo: 'Duplicado', uso: 'agente' as const, exigeTexto: true, ativo: true, ordem: 1 };
    expect((await m.caso.salvarMotivoCancelamento(c, motivo)).ok).toBe(true);
    expect(ultimaRpc('salvar_motivo_cancelamento')).toMatchObject({ p_id: null, p_uso: 'agente', p_exige_texto: true });
    expect(recusa(await m.caso.salvarMotivoCancelamento(c, { ...motivo, id: 2 }))).toEqual(['entrada_invalida', M.entradaInvalida]);
  });
  test('repetição, código de sistema e rótulo vazio', async () => {
    const codigo = { codigo: 'contorno', atualizadoEm: null, tipo: 'incidente' as const, rotulo: 'Contorno', ativo: false, ordem: 0 };
    expect(recusa(await m.caso.salvarCodigoResolucao(contexto({ salvar_codigo_resolucao: erroDb('23505') }), codigo))).toEqual(['regra_violada', M.codigoRepetido]);
    expect(recusa(await m.caso.salvarCodigoResolucao(contexto({ salvar_codigo_resolucao: erroDb('23514') }), codigo))).toEqual(['regra_violada', M.codigoDeSistema]);
    const motivo = { id: null, atualizadoEm: null, tipo: 'incidente' as const, rotulo: 'Duplicado', uso: 'ambos' as const, exigeTexto: false, ativo: true, ordem: 0 };
    expect(recusa(await m.caso.salvarMotivoCancelamento(contexto({ salvar_motivo_cancelamento: erroDb('23505') }), motivo))).toEqual(['regra_violada', M.motivoRepetido]);
    expect(recusa(await m.caso.salvarRotuloEstado(contexto({ salvar_rotulo_estado: erroDb('22023') }), { tipo: 'incidente', estado: 'novo', rotulo: 'x', atualizadoEm: V })))
      .toEqual(['entrada_invalida', M.rotulo(60)]);
  });
});

describe('categorias e serviços (RF-W07, RF-W08, RF-W14)', () => {
  const categoria = { id: null, atualizadoEm: null, tipo: 'incidente' as const, nome: 'Nova', paiId: null, sensivel: false, grupoRestritoId: null, ativo: true };
  test('a hierarquia é conferida na árvore lida, com a mensagem do painel', async () => {
    const c = contexto();
    expect(recusa(await m.caso.salvarCategoria(c, { ...categoria, paiId: 3 }))).toEqual(['regra_violada', 'A categoria pode ter no máximo três níveis']);
    expect(recusa(await m.caso.salvarCategoria(c, { ...categoria, paiId: 9 }))).toEqual(['entrada_invalida', M.paiInexistente]);
    expect(recusa(await m.caso.salvarCategoria(c, { ...categoria, id: 1, atualizadoEm: V, nome: 'Rede', ativo: false })))
      .toEqual(['regra_violada', 'Desative as subcategorias antes']);
    expect(recusa(await m.caso.salvarCategoria(c, { ...categoria, id: 8, atualizadoEm: V }))).toEqual(['nao_encontrado', M.naoEncontrado]);
    expect(recusa(await m.caso.salvarCategoria(c, { ...categoria, id: 1 }))).toEqual(['entrada_invalida', M.entradaInvalida]);
    expect(recusa(await m.caso.salvarCategoria(c, { ...categoria, sensivel: true }))).toEqual(['entrada_invalida', M.grupoSensivel]);
    expect(ultimaRpc('salvar_categoria')).toBeUndefined();
  });
  test('categoria válida vai ao banco; o banco ainda pode recusar', async () => {
    const c = contexto();
    expect(await m.caso.salvarCategoria(c, { ...categoria, paiId: 2 })).toEqual({ ok: true, valor: { id: 4, atualizado_em: V } });
    expect(ultimaRpc('salvar_categoria')).toEqual({
      p_id: null, p_atualizado_em: null, p_tipo: 'incidente', p_nome: 'Nova', p_pai_id: 2, p_sensivel: false, p_grupo_restrito_id: null,
      p_ativo: true, p_id_correlacao: CORRELACAO,
    });
    expect(recusa(await m.caso.salvarCategoria(contexto({ salvar_categoria: erroDb('23514') }), { ...categoria, sensivel: true, grupoRestritoId: 5 })))
      .toEqual(['regra_violada', M.grupoSensivel]);
    expect(recusa(await m.caso.salvarCategoria(contexto({ salvar_categoria: erroDb('23505') }), categoria))).toEqual(['regra_violada', M.nomeRepetido]);
    expect(recusa(await m.caso.salvarCategoria(contexto({ ler_categorias_e_servicos: erroDb('42501') }), categoria))).toEqual(['sem_permissao', M.semPermissao]);
  });
  test('serviço com sistemas, grupo e dono', async () => {
    const servico = {
      id: null, atualizadoEm: null, nome: 'ERP', descricao: null, criticidade: 'media' as const, grupoSuporteId: 4, donoId: USUARIO,
      janelaManutencao: null, sistemas: ['SAP'], ativo: true,
    };
    const c = contexto();
    expect((await m.caso.lerCategoriasEServicos(c)).ok).toBe(true);
    expect((await m.caso.salvarServico(c, servico)).ok).toBe(true);
    expect(ultimaRpc('salvar_servico')).toMatchObject({ p_sistemas: ['SAP'], p_grupo_suporte_id: 4, p_dono_id: USUARIO });
    expect(recusa(await m.caso.salvarServico(c, { ...servico, atualizadoEm: V }))).toEqual(['entrada_invalida', M.entradaInvalida]);
    expect(recusa(await m.caso.salvarServico(contexto({ salvar_servico: erroDb('23514') }), servico))).toEqual(['regra_violada', M.grupoOuDono]);
  });
});

describe('checklist de go-live (RF-W09, RF-W15)', () => {
  test('o fato do ambiente vai do contexto para o banco', async () => {
    let c = contexto({}, true);
    expect((await m.caso.lerChecklistGoLive(c)).ok).toBe(true);
    expect(ultimaRpc('ler_checklist_go_live')).toEqual({ p_permite_demo: true });
    c = contexto();
    expect((await m.caso.concluirGoLive(c)).ok).toBe(true);
    expect(ultimaRpc('concluir_go_live')).toEqual({ p_permite_demo: false, p_id_correlacao: CORRELACAO });
    expect((await m.caso.confirmarItemGoLive(c, { item: 'backup_agendado', confirmado: true, observacao: 'PITR' })).ok).toBe(true);
    expect(ultimaRpc('confirmar_item_go_live')).toEqual({ p_item: 'backup_agendado', p_confirmado: true, p_observacao: 'PITR', p_id_correlacao: CORRELACAO });
  });
  test('concluir com item reprovado', async () => {
    expect(recusa(await m.caso.concluirGoLive(contexto({ concluir_go_live: erroDb('23514') })))).toEqual(['regra_violada', M.checklistIncompleto]);
  });
});

describe('canal do Teams (RF-W10, RF-W16)', () => {
  test('a URL vai cifrada com a AAD da linha; só os quatro últimos caracteres em claro', async () => {
    const c = contexto();
    expect(await m.caso.definirCanalTeamsGrupo(c, { grupoId: 4, atualizadoEm: V, url: URL_DO_TEAMS }))
      .toEqual({ ok: true, valor: { id: 4, atualizado_em: V, final: '9F2A' } });
    const a = ultimaRpc('definir_canal_teams_grupo')!;
    expect(a).toMatchObject({ p_grupo: 4, p_atualizado_em: V, p_versao_chave: 1, p_final: '9F2A', p_id_correlacao: CORRELACAO });
    expect(JSON.stringify(a)).not.toContain('logic.azure.com');
    const cifrado = Buffer.from((a.p_cifrada as string).slice(2), 'hex');
    const nonce = Buffer.from((a.p_nonce as string).slice(2), 'hex');
    expect(a.p_cifrada).toMatch(/^\\x[0-9a-f]+$/);
    expect(nonce).toHaveLength(12);
    expect(m.cifragem.decifrar(cifrado, nonce, m.cifragem.aadDe('grupos', 'canal_teams_url_cifrada', 4), 'integracoes')).toBe(URL_DO_TEAMS);
  });
  test('URL interna recusada antes de cifrar; grupo sumido e versão antiga', async () => {
    const c = contexto();
    expect(recusa(await m.caso.definirCanalTeamsGrupo(c, { grupoId: 4, atualizadoEm: V, url: 'https://169.254.169.254/x' })))
      .toEqual(['entrada_invalida', M.urlDoTeams]);
    expect(ultimaRpc('definir_canal_teams_grupo')).toBeUndefined();
    const e = { grupoId: 4, atualizadoEm: V, url: URL_DO_TEAMS };
    expect(recusa(await m.caso.definirCanalTeamsGrupo(contexto({ definir_canal_teams_grupo: erroDb('P0002') }), e))).toEqual(['nao_encontrado', M.grupoNaoEncontrado]);
    expect(recusa(await m.caso.definirCanalTeamsGrupo(contexto({ definir_canal_teams_grupo: erroDb('40001') }), e))).toEqual(['conflito_de_versao', M.conflitoDeVersao]);
    expect(recusa(await m.caso.definirCanalTeamsGrupo(contexto({ definir_canal_teams_grupo: erroDb('22023') }), e))).toEqual(['entrada_invalida', M.urlDoTeams]);
  });
  test('RF-Y05: o nome que resolve para a rede interna ou não resolve é recusado antes de cifrar', async () => {
    const e = { grupoId: 4, atualizadoEm: V, url: URL_DO_TEAMS };
    dns.resposta = { ok: false, falha: 'destino_nao_publico' };
    expect(recusa(await m.caso.definirCanalTeamsGrupo(contexto(), e))).toEqual(['entrada_invalida', M.teamsInterno]);
    expect(dns.hosts).toEqual(['prod-00.westus.logic.azure.com']);
    dns.resposta = { ok: false, falha: 'dns' };
    expect(recusa(await m.caso.definirCanalTeamsGrupo(contexto(), e))).toEqual(['entrada_invalida', M.teamsSemResposta]);
    expect(ultimaRpc('definir_canal_teams_grupo')).toBeUndefined();
    dns.resposta = { ok: true };
    expect((await m.caso.definirCanalTeamsGrupo(contexto(), { ...e, url: 'https://[2606:4700::1111]/x' })).ok).toBe(true);
    expect(dns.hosts.at(-1)).toBe('2606:4700::1111');
  });
  test('RF-Y04: eventos do canal lidos e gravados; grupo sem canal e evento fora da lista', async () => {
    expect(await m.caso.lerEventosCanalGrupo(contexto(), { grupoId: 4 })).toMatchObject({ ok: true, valor: { eventos: ['sla_violado'] } });
    const e = { grupoId: 4, atualizadoEm: V, eventos: ['sla_violado', 'registro_criado'] as Array<'sla_violado' | 'registro_criado'> };
    expect(await m.caso.definirEventosCanalGrupo(contexto(), e)).toMatchObject({ ok: true, valor: { eventos: ['registro_criado', 'sla_violado'] } });
    expect(ultimaRpc('definir_eventos_canal_grupo')).toEqual({
      p_grupo: 4, p_eventos: ['sla_violado', 'registro_criado'], p_atualizado_em: V, p_id_correlacao: CORRELACAO,
    });
    expect(recusa(await m.caso.definirEventosCanalGrupo(contexto({ definir_eventos_canal_grupo: erroDb('22023') }), e))).toEqual(['regra_violada', M.grupoSemCanal]);
    expect(recusa(await m.caso.definirEventosCanalGrupo(contexto({ definir_eventos_canal_grupo: erroDb('23514') }), e))).toEqual(['entrada_invalida', M.eventosDoCanal]);
    expect(recusa(await m.caso.definirEventosCanalGrupo(contexto({ definir_eventos_canal_grupo: erroDb('40001') }), e))).toEqual(['conflito_de_versao', M.conflitoDeVersao]);
  });
  test('leitura e remoção', async () => {
    const c = contexto();
    expect(await m.caso.lerCanalTeamsGrupo(c, { grupoId: 4 })).toMatchObject({ ok: true, valor: { final: '9F2A', definido: true } });
    expect((await m.caso.removerCanalTeamsGrupo(c, { grupoId: 4, atualizadoEm: V })).ok).toBe(true);
    expect(ultimaRpc('remover_canal_teams_grupo')).toEqual({ p_grupo: 4, p_atualizado_em: V, p_id_correlacao: CORRELACAO });
  });
  test('resposta fora do formato é falha de dependência', async () => {
    await expect(m.caso.lerCanalTeamsGrupo(contexto({ ler_canal_teams_grupo: ok({ id: 4, url: URL_DO_TEAMS }) }), { grupoId: 4 }))
      .rejects.toMatchObject({ name: 'FalhaDeDependencia' });
  });
});

describe('Server Actions (CT-W04, RF-W17)', () => {
  const formulario = (campos: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  };
  const comPapeis = (papeis: string[], rpcPor: (nome: string) => { data: unknown; error: unknown } | undefined = PADRAO) => {
    cliente = criarClienteFalso({ linha: { ...LINHA_PADRAO, papeis }, rpcPor });
  };

  test('quem não é administrador recebe 404, também o auditor (P-051)', async () => {
    comPapeis(['agente']);
    await expect(m.acoes.lerParametros(null, formulario({}))).rejects.toMatchObject({ tipo: 'notFound' });
    comPapeis(['auditor']);
    await expect(m.acoes.lerChecklistGoLive(null, formulario({}))).rejects.toMatchObject({ tipo: 'notFound' });
  });
  test('entrada recusada pelo Zod devolve os campos', async () => {
    comPapeis(['administrador']);
    expect(await m.acoes.salvarParametro(null, formulario({ chave: 'outra', valor: '1', atualizadoEm: V })))
      .toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { chave: 'Parâmetro desconhecido.' } });
  });
  test('cada ação chega ao caso de uso', async () => {
    comPapeis(['administrador']);
    const a = m.acoes;
    const nada = formulario({});
    expect((await a.lerParametros(null, nada)).ok).toBe(true);
    expect((await a.salvarParametro(null, formulario({ chave: 'itens_por_pagina', valor: '30', atualizadoEm: V }))).ok).toBe(true);
    expect((await a.salvarFusoPadrao(null, formulario({ fuso: 'America/Manaus', atualizadoEm: V }))).ok).toBe(true);
    expect((await a.lerMatrizPrioridade(null, nada)).ok).toBe(true);
    expect((await a.definirMatrizPrioridade(null, formulario({ celulas: JSON.stringify(FABRICA), hash: HASH }))).ok).toBe(true);
    expect((await a.lerEstadosEMotivos(null, nada)).ok).toBe(true);
    expect((await a.salvarRotuloEstado(null, formulario({ tipo: 'incidente', estado: 'novo', rotulo: 'Aberto', atualizadoEm: V }))).ok).toBe(true);
    expect((await a.salvarMotivoEspera(null, formulario({ codigo: 'aguardando_usuario', rotulo: 'Aguardando', ativo: 'on', atualizadoEm: V }))).ok).toBe(true);
    expect((await a.salvarCodigoResolucao(null, formulario({ codigo: 'contorno', tipo: 'incidente', rotulo: 'Contorno', ativo: 'on' }))).ok).toBe(true);
    expect((await a.salvarMotivoCancelamento(null, formulario({ tipo: 'incidente', rotulo: 'Duplicado', uso: 'agente', ativo: 'on' }))).ok).toBe(true);
    expect((await a.lerCategoriasEServicos(null, nada)).ok).toBe(true);
    expect((await a.salvarCategoria(null, formulario({ tipo: 'incidente', nome: 'Nova', paiId: '1', ativo: 'on' }))).ok).toBe(true);
    expect((await a.salvarServico(null, formulario({ nome: 'ERP', criticidade: 'baixa', sistemas: 'SAP', ativo: 'on' }))).ok).toBe(true);
    expect((await a.lerChecklistGoLive(null, nada)).ok).toBe(true);
    expect(ultimaRpc('ler_checklist_go_live')).toEqual({ p_permite_demo: false });
    expect((await a.confirmarItemGoLive(null, formulario({ item: 'backup_agendado', confirmado: 'on' }))).ok).toBe(true);
    expect((await a.concluirGoLive(null, nada)).ok).toBe(true);
    expect((await a.lerCanalTeamsGrupo(null, formulario({ grupoId: '4' }))).ok).toBe(true);
    expect((await a.definirCanalTeamsGrupo(null, formulario({ grupoId: '4', atualizadoEm: V, url: URL_DO_TEAMS }))).ok).toBe(true);
    expect((await a.removerCanalTeamsGrupo(null, formulario({ grupoId: '4', atualizadoEm: V }))).ok).toBe(true);
    expect((await a.lerEventosCanalGrupo(null, formulario({ grupoId: '4' }))).ok).toBe(true);
    expect((await a.definirEventosCanalGrupo(null, formulario({ grupoId: '4', atualizadoEm: V, eventos: 'sla_violado, registro_criado, sla_violado' }))).ok).toBe(true);
    expect(ultimaRpc('definir_eventos_canal_grupo')).toMatchObject({ p_eventos: ['registro_criado', 'sla_violado'] });
    expect(await a.definirEventosCanalGrupo(null, formulario({ grupoId: '4', atualizadoEm: V, eventos: 'nota_privada' })))
      .toMatchObject({ ok: false, codigo: 'entrada_invalida' });
    dns.resposta = { ok: false, falha: 'destino_nao_publico' };
    expect(await a.definirCanalTeamsGrupo(null, formulario({ grupoId: '4', atualizadoEm: V, url: URL_DO_TEAMS })))
      .toMatchObject({ ok: false, mensagem: M.teamsInterno });
    dns.resposta = { ok: true };
    expect(saidaDeLog.join('\n')).not.toContain('logic.azure.com');
  });
  test('banco fora do ar: mensagem genérica e evento no log, sem a mensagem do banco', async () => {
    comPapeis(['administrador'], (nome) => (nome === 'ler_parametros' ? erroDb('XX000') : undefined));
    expect(await m.acoes.lerParametros(null, formulario({}))).toMatchObject({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(saidaDeLog.join('\n')).toContain('configuracao.acao_falhou');
    expect(saidaDeLog.join('\n')).not.toContain('mensagem interna');
  });
  test('resposta fora do formato vira falha de dependência', async () => {
    comPapeis(['administrador'], (nome) => (nome === 'ler_parametros' ? ok({ parametros: 'x' }) : undefined));
    expect(await m.acoes.lerParametros(null, formulario({}))).toMatchObject({ ok: false, codigo: 'falha_de_dependencia' });
  });
  test('defeito que não é de dependência sobe', async () => {
    comPapeis(['administrador']);
    const falhar = vi.spyOn(m.caso, 'lerParametros').mockRejectedValueOnce(new TypeError('defeito'));
    await expect(m.acoes.lerParametros(null, formulario({}))).rejects.toThrow('defeito');
    falhar.mockRestore();
  });
});
