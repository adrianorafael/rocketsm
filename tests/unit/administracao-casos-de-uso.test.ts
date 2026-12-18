// Acesso a dados, casos de uso e Server Actions da administração de pessoas
// e grupos, com o cliente do Supabase simulado (spec 0011: RF-U01 a RF-U19;
// CT-U09 a CT-U12; ADR 0025, CTRL-045). Nenhuma mensagem do banco chega ao
// retorno; o formato de cada resposta é conferido.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, LINHA_PADRAO, USUARIO } from './apoio/supabase-falso';
import type { ContextoAdministracao } from '@/lib/casos-de-uso/administracao/pessoas';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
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

type Modulos = {
  dados: typeof import('@/lib/dados');
  pessoas: typeof import('@/lib/casos-de-uso/administracao/pessoas');
  grupos: typeof import('@/lib/casos-de-uso/administracao/grupos');
  consulta: typeof import('@/lib/casos-de-uso/administracao/consulta');
  acoes: typeof import('@/app/_acoes/administracao');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    dados: await import('@/lib/dados'),
    pessoas: await import('@/lib/casos-de-uso/administracao/pessoas'),
    grupos: await import('@/lib/casos-de-uso/administracao/grupos'),
    consulta: await import('@/lib/casos-de-uso/administracao/consulta'),
    acoes: await import('@/app/_acoes/administracao'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  saidaDeLog.length = 0;
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const OUTRA = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e01';
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });
const ok = (data: unknown) => ({ data, error: null });
/** Fator estabelecido há meses (spec 0021): as ações da reautenticação seguem. */
const RELOGIO_ANTIGO = ok({ mudou_em: '2026-01-01T00:00:00Z' });
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);

function ficha(extra: Record<string, unknown> = {}) {
  return {
    id: OUTRA, nome: 'Letícia', email: 'leticia@exemplo.invalid', telefone: null, cargo: null, departamento_id: null, departamento: null, // scan-secrets:allow (fictício)
    localizacao_id: null, localidade: null, gestor: null, fuso: null, vip: false, ativo: true, estado: 'ativo', origem: 'manual',
    desativado_em: null, sessoes_encerradas_em: null, atualizado_em: '2026-12-10T10:00:00Z', papeis: ['agente'],
    grupos: [{ id: 1, nome: 'Rede', coordenador: false }], convite: null, ultimo_administrador: false, registros_abertos: 2,
    aprovacoes_pendentes: 0, ...extra,
  };
}
function fichaDoGrupo(extra: Record<string, unknown> = {}) {
  return {
    id: 4, nome: 'Rede', descricao: null, finalidade: 'atendimento', email: null, pai_id: null, visivel_para_grupo_pai: false,
    restrito: false, ativo: true, calendario_id: null, definicao_sla_padrao_id: null, canal_chat: 'nenhum', canal_slack_id: null,
    atualizado_em: '2026-12-10T10:00:00Z', tem_filhos: false, registros_abertos: 3, membros: [], niveis: { incidente: 'ler_todos' },
    itens_sensiveis: [], ...extra,
  };
}

const padrao = (nome: string) => (nome === 'ler_usuario' ? ok(ficha()) : nome === 'meu_relogio_de_fatores' ? RELOGIO_ANTIGO : undefined);

/** Contexto com o cliente falso: `respostas` por nome de RPC. */
function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}, papeis: string[] = ['administrador']): ContextoAdministracao {
  cliente = criarClienteFalso({ fatores: [{ id: 'f1' }], rpcPor: (nome) => respostas[nome] ?? padrao(nome) });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date('2026-12-10T12:00:00Z'),
    usuarioId: USUARIO, papeis: papeis as ContextoAdministracao['papeis'],
    segundoFatorEm: Date.parse('2026-12-10T11:59:00Z') / 1000,
  };
}
const ultimaRpc = (nome: string) => chamadasDe(cliente, `rpc:${nome}`).at(-1)?.[0] as Record<string, unknown> | undefined;

const PESSOA = {
  nome: 'Letícia', telefone: null, cargo: null, departamentoId: 3, localizacaoId: null, gestorId: null, fuso: 'America/Sao_Paulo', vip: false,
};

describe('pessoas (CT-U09, RF-U01 a RF-U05)', () => {
  test('salvar: argumentos, gestor igual à pessoa recusado antes do banco e o ciclo do gatilho', async () => {
    const c = contexto({ salvar_usuario: ok({ id: 1, atualizado_em: 'x' }) });
    expect(await m.pessoas.salvarUsuario(c, { usuarioId: OUTRA, atualizadoEm: 'v1', ...PESSOA })).toEqual({ ok: true, valor: { id: 1, atualizado_em: 'x' } });
    expect(ultimaRpc('salvar_usuario')).toMatchObject({ p_usuario: OUTRA, p_atualizado_em: 'v1', p_departamento_id: 3, p_id_correlacao: CORRELACAO });
    expect(recusa(await m.pessoas.salvarUsuario(c, { usuarioId: OUTRA, atualizadoEm: 'v1', ...PESSOA, gestorId: OUTRA })))
      .toEqual(['regra_violada', M.cicloDeGestores]);
    const d = contexto({ salvar_usuario: erroDb('23514') });
    expect(recusa(await m.pessoas.salvarUsuario(d, { usuarioId: OUTRA, atualizadoEm: 'v1', ...PESSOA }))).toEqual(['regra_violada', M.cicloDeGestores]);
    const e = contexto({ salvar_usuario: erroDb('22023') });
    expect(recusa(await m.pessoas.salvarUsuario(e, { usuarioId: OUTRA, atualizadoEm: 'v1', ...PESSOA }))).toEqual(['entrada_invalida', M.camposDaPessoa]);
    const f = contexto({ salvar_usuario: erroDb('40001') });
    expect(recusa(await m.pessoas.salvarUsuario(f, { usuarioId: OUTRA, atualizadoEm: 'v1', ...PESSOA }))).toEqual(['conflito_de_versao', M.conflitoDeVersao]);
  });
  test('pedido de conta: papéis decididos, grupos com a marca e e-mail repetido', async () => {
    const c = contexto({ convidar_usuario: ok({ id: 7, modo: 'cadastro', estado: 'pendente' }) });
    const e = { ...PESSOA, email: 'leticia@exemplo.invalid', papeis: ['agente'], grupos: [1, 2], coordenadorDe: [2, 5], confirmacao: false }; // scan-secrets:allow (fictício)
    expect(await m.pessoas.convidarUsuario(c, e)).toEqual({ ok: true, valor: { id: 7, modo: 'cadastro', estado: 'pendente' } });
    expect(ultimaRpc('convidar_usuario')).toMatchObject({
      p_email: 'leticia@exemplo.invalid', p_papeis: ['agente'], p_confirmacao: false, // scan-secrets:allow (fictício)
      p_grupos: [{ grupo_id: 1, coordenador: false }, { grupo_id: 2, coordenador: true }, { grupo_id: 5, coordenador: true }],
    });
    expect(recusa(await m.pessoas.convidarUsuario(c, { ...e, papeis: ['administrador'] }))).toEqual(['entrada_invalida', M.confirmeOPapel(['administrador'])]);
    const d = contexto({ convidar_usuario: erroDb('23505') });
    expect(recusa(await m.pessoas.convidarUsuario(d, e))).toEqual(['regra_violada', M.emailRepetido]);
  });
  test('reenviar e cancelar o convite', async () => {
    const c = contexto({ reenviar_convite: ok({ id: 7, estado: 'pendente' }), cancelar_convite: erroDb('23514') });
    expect(await m.pessoas.reenviarConvite(c, { conviteId: 7 })).toEqual({ ok: true, valor: { id: 7, estado: 'pendente' } });
    expect(recusa(await m.pessoas.cancelarConvite(c, { conviteId: 7 }))).toEqual(['regra_violada', M.conviteAceito]);
    const d = contexto({ reenviar_convite: erroDb('23514'), cancelar_convite: erroDb('P0002') });
    expect(recusa(await m.pessoas.reenviarConvite(d, { conviteId: 7 }))).toEqual(['regra_violada', M.conviteEncerrado]);
    expect(recusa(await m.pessoas.cancelarConvite(d, { conviteId: 7 }))).toEqual(['nao_encontrado', M.conviteNaoEncontrado]);
  });
  test('desativar: a própria conta, o último administrador e o aviso dos registros (RN-042)', async () => {
    const c = contexto({ desativar_usuario: ok({ id: OUTRA, ativo: false, registros_abertos: 2, aprovacoes_pendentes: 0 }) });
    expect(recusa(await m.pessoas.desativarUsuario(c, { usuarioId: USUARIO }))).toEqual(['sem_permissao', M.propriaConta]);
    expect(await m.pessoas.desativarUsuario(c, { usuarioId: OUTRA })).toEqual({
      ok: true, valor: {
        id: OUTRA, ativo: false, registros_abertos: 2, aprovacoes_pendentes: 0, aprovacoes_repassadas: 0, aprovacoes_sem_substituto: 0,
        aviso: '2 registros continuam atribuídos a Letícia. Reatribuir agora?',
      },
    });
    const d = contexto({ ler_usuario: ok(ficha({ ultimo_administrador: true })) });
    expect(recusa(await m.pessoas.desativarUsuario(d, { usuarioId: OUTRA }))).toEqual(['regra_violada', M.ultimoAdministrador]);
    expect(chamadasDe(cliente, 'rpc:desativar_usuario')).toHaveLength(0);
    const e = contexto({ ler_usuario: erroDb('P0002') });
    expect(recusa(await m.pessoas.desativarUsuario(e, { usuarioId: OUTRA }))).toEqual(['nao_encontrado', M.pessoaNaoEncontrada]);
    const f = contexto({ desativar_usuario: erroDb('23514') });
    expect(recusa(await m.pessoas.desativarUsuario(f, { usuarioId: OUTRA }))).toEqual(['regra_violada', M.ultimoAdministrador]);
  });
  test('reativar e encerrar sessões (RF-349)', async () => {
    const c = contexto({ reativar_usuario: ok({ id: OUTRA, ativo: true }), encerrar_sessoes_usuario: ok({ id: OUTRA, encerradas_em: '2026-12-10T12:00:00Z' }) });
    expect((await m.pessoas.reativarUsuario(c, { usuarioId: OUTRA })).ok).toBe(true);
    expect(recusa(await m.pessoas.encerrarSessoes(c, { usuarioId: USUARIO }))).toEqual(['sem_permissao', M.propriaSessao]);
    expect(await m.pessoas.encerrarSessoes(c, { usuarioId: OUTRA })).toEqual({ ok: true, valor: { id: OUTRA, encerradas_em: '2026-12-10T12:00:00Z' } });
  });
  test('papéis: confirmação só do que é novo, último administrador e a recusa do banco', async () => {
    const c = contexto({ definir_papeis_usuario: ok({ id: OUTRA, papeis: ['administrador', 'agente'], sessoes_encerradas: true }) });
    expect(recusa(await m.pessoas.definirPapeis(c, { usuarioId: OUTRA, papeis: ['agente', 'administrador'], confirmacao: false })))
      .toEqual(['entrada_invalida', M.confirmeOPapel(['administrador'])]);
    expect((await m.pessoas.definirPapeis(c, { usuarioId: OUTRA, papeis: ['agente', 'administrador'], confirmacao: true })).ok).toBe(true);
    expect(ultimaRpc('definir_papeis_usuario')).toMatchObject({ p_papeis: ['administrador', 'agente'], p_confirmacao: true });
    const d = contexto({
      ler_usuario: ok(ficha({ papeis: ['administrador'], ultimo_administrador: true })),
      definir_papeis_usuario: ok({ id: OUTRA, papeis: ['administrador', 'agente'], sessoes_encerradas: false }),
    });
    expect(recusa(await m.pessoas.definirPapeis(d, { usuarioId: OUTRA, papeis: ['agente'], confirmacao: false }))).toEqual(['regra_violada', M.ultimoAdministrador]);
    expect((await m.pessoas.definirPapeis(d, { usuarioId: OUTRA, papeis: ['administrador', 'agente'], confirmacao: false })).ok).toBe(true);
    const e = contexto({ ler_usuario: erroDb('P0002') });
    expect((await m.pessoas.definirPapeis(e, { usuarioId: OUTRA, papeis: [], confirmacao: false })).ok).toBe(false);
    const f = contexto({ definir_papeis_usuario: erroDb('23514') });
    expect(recusa(await m.pessoas.definirPapeis(f, { usuarioId: OUTRA, papeis: [], confirmacao: false }))).toEqual(['regra_violada', M.ultimoAdministrador]);
  });
  test('estrutura: departamento e localização com as traduções', async () => {
    const c = contexto({ salvar_departamento: ok({ id: 3, atualizado_em: 'x' }), salvar_localizacao: erroDb('23505') });
    expect((await m.pessoas.salvarDepartamento(c, { id: null, atualizadoEm: null, nome: 'TI', gestorId: null, ativo: true })).ok).toBe(true);
    expect(ultimaRpc('salvar_departamento')).toMatchObject({ p_id: null, p_nome: 'TI', p_ativo: true });
    expect(recusa(await m.pessoas.salvarLocalizacao(c, { id: null, atualizadoEm: null, nome: 'SP', ativo: true }))).toEqual(['regra_violada', M.nomeRepetido]);
    const d = contexto({ salvar_departamento: erroDb('23514') });
    expect(recusa(await m.pessoas.salvarDepartamento(d, { id: 3, atualizadoEm: 'x', nome: 'TI', gestorId: OUTRA, ativo: true })))
      .toEqual(['regra_violada', M.gestorInativo]);
  });
});

describe('grupos (CT-U10, RF-U08 a RF-U11)', () => {
  const grupo = {
    id: null, atualizadoEm: null, nome: 'Rede', descricao: null, finalidade: 'atendimento' as const, email: null, paiId: null,
    visivelParaGrupoPai: false, restrito: false, calendarioId: null, slaPadraoId: null, canal: 'nenhum' as const, canalSlackId: null,
    ativo: true, confirmacao: false,
  };
  test('novo: canal e restrito decididos antes do banco', async () => {
    const c = contexto({ salvar_grupo: ok({ id: 4, atualizado_em: 'x', registros_abertos: 0 }) });
    expect((await m.grupos.salvarGrupo(c, grupo)).ok).toBe(true);
    expect(ultimaRpc('salvar_grupo')).toMatchObject({ p_nome: 'Rede', p_canal_chat: 'nenhum', p_confirmacao: false, p_definicao_sla_padrao_id: null });
    expect(recusa(await m.grupos.salvarGrupo(c, { ...grupo, canal: 'teams' }))).toEqual(['entrada_invalida', M.canalTeams]);
    expect(recusa(await m.grupos.salvarGrupo(c, { ...grupo, restrito: true }))).toEqual(['entrada_invalida', M.confirmeORestrito]);
  });
  test('edição lê o grupo: desativar com abertos pede a confirmação; hierarquia e finalidade pelo banco', async () => {
    const c = contexto({ ler_grupo: ok(fichaDoGrupo()), salvar_grupo: erroDb('55000') });
    const edicao = { ...grupo, id: 4, atualizadoEm: 'x' };
    expect(recusa(await m.grupos.salvarGrupo(c, { ...edicao, ativo: false }))).toEqual(['entrada_invalida', M.confirmeADesativacaoDoGrupo(3)]);
    expect(recusa(await m.grupos.salvarGrupo(c, { ...edicao, finalidade: 'cab' }))).toEqual(['regra_violada', M.finalidadeEmUso]);
    const d = contexto({ ler_grupo: ok(fichaDoGrupo({ canal_chat: 'teams' })), salvar_grupo: erroDb('23514') });
    expect(recusa(await m.grupos.salvarGrupo(d, { ...edicao, canal: 'teams', paiId: 9 }))).toEqual(['regra_violada', M.hierarquia]);
    const e = contexto({ ler_grupo: erroDb('P0002') });
    expect(recusa(await m.grupos.salvarGrupo(e, edicao))).toEqual(['nao_encontrado', M.grupoNaoEncontrado]);
  });
  test('membros: o coordenador não dá a marca; o banco decide o resto', async () => {
    const c = contexto({ incluir_membro_grupo: ok({ grupo_id: 4, usuario_id: OUTRA, coordenador: false }), retirar_membro_grupo: erroDb('P0002') }, ['coordenador']);
    expect(recusa(await m.grupos.incluirMembro(c, { grupoId: 4, usuarioId: OUTRA, coordenador: true }))).toEqual(['sem_permissao', M.coordenadorSemMarca]);
    expect((await m.grupos.incluirMembro(c, { grupoId: 4, usuarioId: OUTRA, coordenador: false })).ok).toBe(true);
    expect(recusa(await m.grupos.retirarMembro(c, { grupoId: 4, usuarioId: OUTRA }))).toEqual(['nao_encontrado', M.membroNaoEncontrado]);
    const d = contexto({ incluir_membro_grupo: erroDb('22023') });
    expect(recusa(await m.grupos.incluirMembro(d, { grupoId: 4, usuarioId: OUTRA, coordenador: true }))).toEqual(['entrada_invalida', M.grupoInativo]);
    const e = contexto({ incluir_membro_grupo: erroDb('42501') }, ['coordenador']);
    expect(recusa(await m.grupos.incluirMembro(e, { grupoId: 4, usuarioId: OUTRA, coordenador: false }))).toEqual(['sem_permissao', M.semPermissao]);
  });
  test('acessos por tipo: só os informados; nenhum é entrada inválida', async () => {
    const c = contexto({ definir_acessos_grupo: ok({ grupo_id: 4, niveis: { incidente: 'ler_todos', problema: 'atender_atribuidos' } }) });
    const vazio = {
      grupoId: 4, requisicao: null, item_requisicao: null, tarefa_catalogo: null, incidente: null, tarefa_incidente: null, problema: null,
      tarefa_problema: null, mudanca: null, tarefa_mudanca: null, artigo: null,
    };
    expect(recusa(await m.grupos.definirAcessos(c, vazio))).toEqual(['entrada_invalida', M.niveis]);
    expect((await m.grupos.definirAcessos(c, { ...vazio, incidente: 'ler_todos', problema: 'atender_atribuidos' })).ok).toBe(true);
    expect(ultimaRpc('definir_acessos_grupo')).toMatchObject({ p_grupo: 4, p_acessos: { incidente: 'ler_todos', problema: 'atender_atribuidos' } });
  });
  test('grupos sensíveis do item', async () => {
    const c = contexto({ definir_grupos_sensiveis_item: erroDb('23514') });
    expect(recusa(await m.grupos.definirGruposSensiveis(c, { itemId: 2, grupos: [4] }))).toEqual(['regra_violada', M.itemNaoSensivel]);
    const d = contexto({ definir_grupos_sensiveis_item: ok({ item_id: 2, grupos: [4] }) });
    expect(await m.grupos.definirGruposSensiveis(d, { itemId: 2, grupos: [4] })).toEqual({ ok: true, valor: { item_id: 2, grupos: [4] } });
  });
});

describe('consulta (CT-U11, RF-U13 a RF-U18)', () => {
  test('lista paginada de 20', async () => {
    const c = contexto({ listar_usuarios: ok({ total: 1, itens: [{ id: null, convite_id: 7, nome: 'Ana', email: 'ana@exemplo.invalid', estado: 'convidado', origem: 'manual', departamento: null, papeis: ['agente'], grupos: [] }] }) }); // scan-secrets:allow (fictício)
    const r = await m.consulta.listarUsuarios(c, { termo: 'ana', papel: null, grupoId: null, estado: null, origem: null, pagina: 3 });
    expect(r).toMatchObject({ ok: true, valor: { total: 1, pagina: 3 } });
    expect(ultimaRpc('listar_usuarios')).toMatchObject({ p_termo: 'ana', p_limite: 20, p_deslocamento: 40 });
    const d = contexto({ listar_usuarios: erroDb('22023') });
    expect(recusa(await m.consulta.listarUsuarios(d, { termo: null, papel: null, grupoId: null, estado: null, origem: null, pagina: 1 }))).toEqual(['entrada_invalida', M.filtros]);
  });
  test('fichas, grupos e estrutura', async () => {
    const c = contexto({
      ler_grupo: ok(fichaDoGrupo()), listar_grupos: ok([{ id: 4, nome: 'Rede', finalidade: 'atendimento', pai_id: null, visivel_para_grupo_pai: false, restrito: false, ativo: true, membros: 2, coordenadores: 1 }]),
      listar_estrutura: ok({ departamentos: [{ id: 3, nome: 'TI', ativo: true, atualizado_em: 'x', gestor: { id: OUTRA, nome: 'Letícia' }, pessoas: 4 }], localizacoes: [] }),
    });
    expect((await m.consulta.lerUsuario(c, { usuarioId: OUTRA })).ok).toBe(true);
    expect((await m.consulta.lerGrupo(c, { grupoId: 4 })).ok).toBe(true);
    expect((await m.consulta.listarGrupos(c)).ok).toBe(true);
    expect((await m.consulta.listarEstrutura(c)).ok).toBe(true);
  });
  test('matriz: papel com CSV, grupo por tipo e pessoas por papel', async () => {
    const c = contexto({ matriz_de_acessos: ok([{ id: 4, nome: 'Rede', ativo: true, niveis: { incidente: 'ler_todos' } }]), contagem_por_papel: ok({ solicitante: 10, agente: 3 }) });
    const r = await m.consulta.matrizDePermissoes(c);
    expect(r).toMatchObject({ ok: true, valor: { grupos: [{ id: 4 }], pessoasPorPapel: { solicitante: 10, agente: 3 } } });
    expect(r.ok && r.valor.csv.startsWith('Funcionalidade,')).toBe(true);
    const d = contexto({ matriz_de_acessos: erroDb('42501') });
    expect((await m.consulta.matrizDePermissoes(d)).ok).toBe(false);
    const e = contexto({ matriz_de_acessos: ok([]), contagem_por_papel: erroDb('42501') });
    expect((await m.consulta.matrizDePermissoes(e)).ok).toBe(false);
  });
  test('por que vê: as frases do domínio', async () => {
    const c = contexto({ explicar_acesso: ok({
      numero: 'RITM0000001', tipo: 'item_requisicao', estado: 'em_atendimento', sensivel: false, titulo: 'Notebook', ve: true, atende: false,
      motivos: [{ regra: 'tarefa_filha', registro: 'SCTASK0002070', grupo: 'Suporte de Campo', tipo_pai: 'item_requisicao' }],
    }) });
    const r = await m.consulta.explicarAcesso(c, { pessoaId: OUTRA, numero: 'RITM0000001' });
    expect(r).toMatchObject({ ok: true, valor: { ve: true, frases: ['Membro do grupo Suporte de Campo, atribuído à SCTASK0002070, filha deste item'] } });
    const d = contexto({ explicar_acesso: erroDb('P0002') });
    expect(recusa(await m.consulta.explicarAcesso(d, { pessoaId: OUTRA, numero: 'INC1' }))).toEqual(['nao_encontrado', M.registroNaoEncontrado]);
  });
  test('resposta fora do formato é falha de dependência', async () => {
    const c = contexto({ ler_grupo: ok({ id: 'x' }) });
    await expect(m.consulta.lerGrupo(c, { grupoId: 4 })).rejects.toMatchObject({ name: 'FalhaDeDependencia' });
  });
});

describe('Server Actions (CT-U12, RF-U19)', () => {
  const formulario = (campos: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  };
  const comPapeis = (papeis: string[], rpcPor?: (nome: string) => { data: unknown; error: unknown } | undefined) => {
    cliente = criarClienteFalso({
      linha: { ...LINHA_PADRAO, papeis },
      rpcPor: (nome) => rpcPor?.(nome) ?? (nome === 'ler_usuario' ? ok(ficha()) : nome === 'ler_grupo' ? ok(fichaDoGrupo()) : undefined),
    });
  };

  test('quem não é administrador recebe 404 (P-051)', async () => {
    comPapeis(['agente']);
    await expect(m.acoes.desativarUsuario(null, formulario({ usuarioId: OUTRA }))).rejects.toMatchObject({ tipo: 'notFound' });
    comPapeis(['auditor']);
    await expect(m.acoes.salvarGrupo(null, formulario({ nome: 'Rede', finalidade: 'atendimento' }))).rejects.toMatchObject({ tipo: 'notFound' });
  });
  test('o auditor consulta; o coordenador gere membros e não entra no resto', async () => {
    comPapeis(['auditor'], (nome) => (nome === 'listar_grupos' ? ok([]) : undefined));
    expect(await m.acoes.listarGrupos(null, formulario({}))).toEqual({ ok: true, valor: [] });
    comPapeis(['coordenador'], (nome) => (nome === 'retirar_membro_grupo' ? ok({ grupo_id: 4, usuario_id: OUTRA }) : undefined));
    expect((await m.acoes.retirarMembroGrupo(null, formulario({ grupoId: '4', usuarioId: OUTRA }))).ok).toBe(true);
    expect(await m.acoes.incluirMembroGrupo(null, formulario({ grupoId: '4', usuarioId: OUTRA, coordenador: 'on' })))
      .toMatchObject({ ok: false, codigo: 'sem_permissao', mensagem: M.coordenadorSemMarca });
    await expect(m.acoes.listarUsuarios(null, formulario({}))).rejects.toMatchObject({ tipo: 'notFound' });
    comPapeis(['agente']);
    await expect(m.acoes.incluirMembroGrupo(null, formulario({ grupoId: '4', usuarioId: OUTRA }))).rejects.toMatchObject({ tipo: 'forbidden' });
  });
  test('entrada recusada pelo Zod devolve os campos', async () => {
    comPapeis(['administrador']);
    expect(await m.acoes.desativarUsuario(null, formulario({ usuarioId: 'x' }))).toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { usuarioId: 'Pessoa inválida.' } });
  });
  test('cada ação chega ao caso de uso', async () => {
    const respostas: Record<string, { data: unknown; error: unknown }> = {
      salvar_usuario: ok({ id: 1, atualizado_em: 'x' }), convidar_usuario: ok({ id: 7, modo: 'convite', estado: 'pendente' }),
      reenviar_convite: ok({ id: 7, estado: 'pendente' }), cancelar_convite: ok({ id: 7, estado: 'cancelado' }),
      desativar_usuario: ok({ id: OUTRA, ativo: false, registros_abertos: 0, aprovacoes_pendentes: 0 }),
      reativar_usuario: ok({ id: OUTRA, ativo: true }), encerrar_sessoes_usuario: ok({ id: OUTRA, encerradas_em: 'x' }),
      definir_papeis_usuario: ok({ id: OUTRA, papeis: ['agente'], sessoes_encerradas: false }),
      salvar_departamento: ok({ id: 3, atualizado_em: 'x' }), salvar_localizacao: ok({ id: 2, atualizado_em: 'x' }),
      salvar_grupo: ok({ id: 4, atualizado_em: 'x', registros_abertos: 0 }),
      incluir_membro_grupo: ok({ grupo_id: 4, usuario_id: OUTRA, coordenador: true }),
      retirar_membro_grupo: ok({ grupo_id: 4, usuario_id: OUTRA }),
      definir_acessos_grupo: ok({ grupo_id: 4, niveis: { incidente: 'ler_todos' } }),
      definir_grupos_sensiveis_item: ok({ item_id: 2, grupos: [4] }), listar_usuarios: ok({ total: 0, itens: [] }),
      listar_grupos: ok([]), listar_estrutura: ok({ departamentos: [], localizacoes: [] }), matriz_de_acessos: ok([]),
      contagem_por_papel: ok({ solicitante: 1 }),
      explicar_acesso: ok({ numero: 'INC0000001', tipo: 'incidente', estado: 'novo', sensivel: false, titulo: null, ve: false, atende: false, motivos: [] }),
    };
    comPapeis(['administrador'], (nome) => respostas[nome]);
    const u = { usuarioId: OUTRA };
    expect((await m.acoes.salvarUsuario(null, formulario({ ...u, atualizadoEm: 'x', nome: 'Letícia' }))).ok).toBe(true);
    expect((await m.acoes.convidarUsuario(null, formulario({ nome: 'Ana', email: 'ana@exemplo.invalid', papeis: 'agente' }))).ok).toBe(true); // scan-secrets:allow (fictício)
    expect((await m.acoes.reenviarConvite(null, formulario({ conviteId: '7' }))).ok).toBe(true);
    expect((await m.acoes.cancelarConvite(null, formulario({ conviteId: '7' }))).ok).toBe(true);
    expect(await m.acoes.desativarUsuario(null, formulario(u))).toMatchObject({ ok: true, valor: { aviso: null } });
    expect((await m.acoes.reativarUsuario(null, formulario(u))).ok).toBe(true);
    expect((await m.acoes.encerrarSessoesUsuario(null, formulario(u))).ok).toBe(true);
    expect((await m.acoes.definirPapeisUsuario(null, formulario({ ...u, papeis: 'agente' }))).ok).toBe(true);
    expect((await m.acoes.salvarDepartamento(null, formulario({ nome: 'TI', ativo: 'on' }))).ok).toBe(true);
    expect((await m.acoes.salvarLocalizacao(null, formulario({ nome: 'SP', ativo: 'on' }))).ok).toBe(true);
    expect((await m.acoes.salvarGrupo(null, formulario({ nome: 'Rede', finalidade: 'atendimento', ativo: 'on' }))).ok).toBe(true);
    expect((await m.acoes.incluirMembroGrupo(null, formulario({ grupoId: '4', usuarioId: OUTRA, coordenador: 'on' }))).ok).toBe(true);
    expect((await m.acoes.retirarMembroGrupo(null, formulario({ grupoId: '4', usuarioId: OUTRA }))).ok).toBe(true);
    expect((await m.acoes.definirAcessosGrupo(null, formulario({ grupoId: '4', incidente: 'ler_todos' }))).ok).toBe(true);
    expect((await m.acoes.definirGruposSensiveisItem(null, formulario({ itemId: '2', grupos: '4' }))).ok).toBe(true);
    expect((await m.acoes.listarUsuarios(null, formulario({}))).ok).toBe(true);
    expect((await m.acoes.lerUsuario(null, formulario(u))).ok).toBe(true);
    expect((await m.acoes.listarGrupos(null, formulario({}))).ok).toBe(true);
    expect((await m.acoes.lerGrupo(null, formulario({ grupoId: '4' }))).ok).toBe(true);
    expect((await m.acoes.listarEstrutura(null, formulario({}))).ok).toBe(true);
    expect((await m.acoes.matrizDePermissoes(null, formulario({}))).ok).toBe(true);
    expect(await m.acoes.explicarAcesso(null, formulario({ pessoaId: OUTRA, numero: 'inc0000001' })))
      .toMatchObject({ ok: true, valor: { frases: ['Não vê este registro: nenhuma regra dá acesso.'] } });
    expect(ultimaRpc('explicar_acesso')).toEqual({ p_pessoa: OUTRA, p_numero: 'INC0000001' });
  });
  test('banco fora do ar: mensagem genérica e evento no log, sem a mensagem do banco', async () => {
    comPapeis(['administrador'], (nome) => (nome === 'listar_grupos' ? erroDb('XX000') : undefined));
    expect(await m.acoes.listarGrupos(null, formulario({}))).toMatchObject({ ok: false, codigo: 'falha_de_dependencia', mensagem: MR.falhaDoBanco });
    expect(saidaDeLog.join('\n')).toContain('administracao.acao_falhou');
    expect(saidaDeLog.join('\n')).not.toContain('mensagem interna');
  });
  test('defeito que não é de dependência sobe', async () => {
    comPapeis(['administrador'], (nome) => {
      if (nome === 'listar_grupos') throw new TypeError('defeito');
      return undefined;
    });
    expect(await m.acoes.listarGrupos(null, formulario({}))).toMatchObject({ ok: false, codigo: 'falha_de_dependencia' });
  });
});
