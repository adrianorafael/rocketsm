// Troca de e-mail, redefinição de MFA, repasse na desativação e importação
// por CSV (spec 0012: RF-V07 a RF-V14; CT-V03), pelo acesso a
// dados, casos de uso e Server Actions com o cliente do Supabase simulado.
// As regras do banco estão provadas em qa/banco/contas.sql (CNT01 a CNT14f).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, LINHA_PADRAO, USUARIO } from './apoio/supabase-falso';
import type { ContextoAdministracao } from '@/lib/casos-de-uso/administracao/pessoas';
import { MENSAGENS_DA_IMPORTACAO as MI, LIMITES_DA_IMPORTACAO } from '@/lib/dominio/administracao/importacao';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';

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
  importacao: typeof import('@/lib/casos-de-uso/administracao/importacao');
  acoes: typeof import('@/app/_acoes/administracao');
};
let m: Modulos;
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  m = {
    dados: await import('@/lib/dados'),
    pessoas: await import('@/lib/casos-de-uso/administracao/pessoas'),
    importacao: await import('@/lib/casos-de-uso/administracao/importacao'),
    acoes: await import('@/app/_acoes/administracao'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
});

const CORRELACAO = '0b9e6c1e-1f2a-4c3d-8e4f-000000000003';
const OUTRA = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e01';
const A = String.fromCharCode(64);
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco com detalhe' } });
const ok = (data: unknown) => ({ data, error: null });
/** Fator estabelecido há meses (spec 0021): as ações da reautenticação seguem. */
const RELOGIO_ANTIGO = ok({ mudou_em: '2026-01-01T00:00:00Z' });
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);

function ficha(extra: Record<string, unknown> = {}) {
  return {
    id: OUTRA, nome: 'Letícia', email: `leticia${A}exemplo.invalid`, telefone: null, cargo: null, departamento_id: null, departamento: null,
    localizacao_id: null, localidade: null, gestor: null, fuso: null, vip: false, ativo: true, estado: 'ativo', origem: 'manual',
    desativado_em: null, sessoes_encerradas_em: null, atualizado_em: '2026-12-10T10:00:00Z', papeis: ['agente'],
    grupos: [], convite: null, ultimo_administrador: false, registros_abertos: 0, aprovacoes_pendentes: 0, ...extra,
  };
}
const padrao = (nome: string) => (nome === 'ler_usuario' ? ok(ficha()) : nome === 'meu_relogio_de_fatores' ? RELOGIO_ANTIGO : undefined);
function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}): ContextoAdministracao {
  cliente = criarClienteFalso({ fatores: [{ id: 'f1' }], rpcPor: (nome) => respostas[nome] ?? padrao(nome) });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: CORRELACAO, agora: () => new Date('2026-12-10T12:00:00Z'),
    usuarioId: USUARIO, papeis: ['administrador'],
    segundoFatorEm: Date.parse('2026-12-10T11:59:00Z') / 1000,
  };
}
const ultimaRpc = (nome: string) => chamadasDe(cliente, `rpc:${nome}`).at(-1)?.[0] as Record<string, unknown> | undefined;

const CABECALHO = 'nome;email;cargo;departamento;localidade;email_gestor;grupos;papeis';
const csv = (...linhas: string[]) => [CABECALHO, ...linhas].join('\n');
const IMPORTADO = { criadas: 1, atualizadas: 0, ignoradas: 0, erros: 1, erros_por_linha: [{ linha: 3, codigo: 'departamento' }], convites: [41], envio_liberado: false };

describe('desativar com repasse (RF-V07)', () => {
  test('o aviso junta os registros e o repasse; as pendentes que sobram são as sem substituto', async () => {
    const c = contexto({
      ler_usuario: ok(ficha({ registros_abertos: 1 })),
      desativar_usuario: ok({ id: OUTRA, ativo: false, registros_abertos: 1, aprovacoes_pendentes: 1, aprovacoes_repassadas: 2, aprovacoes_sem_substituto: 1 }),
    });
    const r = await m.pessoas.desativarUsuario(c, { usuarioId: OUTRA });
    expect(r).toMatchObject({ ok: true, valor: { aprovacoes_repassadas: 2, aprovacoes_sem_substituto: 1 } });
    expect(r.ok && r.valor.aviso).toBe(
      '1 registro continua atribuído a Letícia. Reatribuir agora? 2 aprovações pendentes foram repassadas ao substituto; 1 aprovação ficou sem substituto: escolha quem decide.',
    );
    const d = contexto({ desativar_usuario: ok({ id: OUTRA, ativo: false, registros_abertos: 0, aprovacoes_pendentes: 0, aprovacoes_repassadas: 1, aprovacoes_sem_substituto: 0 }) });
    const s = await m.pessoas.desativarUsuario(d, { usuarioId: OUTRA });
    expect(s.ok && s.valor.aviso).toBe('1 aprovação pendente foi repassada ao substituto.');
  });
});

describe('troca de e-mail (RF-V08)', () => {
  test('pede a troca com os argumentos e devolve o aviso', async () => {
    const c = contexto({ trocar_email_usuario: ok({ id: 9, estado: 'pendente' }) });
    expect(await m.pessoas.trocarEmail(c, { usuarioId: OUTRA, email: `nova${A}exemplo.invalid` }))
      .toEqual({ ok: true, valor: { id: 9, estado: 'pendente', aviso: M.trocaDeEmailPedida } });
    expect(ultimaRpc('trocar_email_usuario')).toEqual({ p_usuario: OUTRA, p_novo_email: `nova${A}exemplo.invalid`, p_id_correlacao: CORRELACAO });
  });
  test('o igual ao atual é recusado antes do banco; inválido e repetido vêm do banco', async () => {
    const c = contexto();
    expect(recusa(await m.pessoas.trocarEmail(c, { usuarioId: OUTRA, email: `leticia${A}exemplo.invalid` }))).toEqual(['entrada_invalida', M.emailIgual]);
    expect(chamadasDe(cliente, 'rpc:trocar_email_usuario')).toEqual([]);
    const d = contexto({ trocar_email_usuario: erroDb('23505') });
    expect(recusa(await m.pessoas.trocarEmail(d, { usuarioId: OUTRA, email: `x${A}exemplo.invalid` }))).toEqual(['regra_violada', M.emailRepetido]);
    const e = contexto({ trocar_email_usuario: erroDb('22023') });
    expect(recusa(await m.pessoas.trocarEmail(e, { usuarioId: OUTRA, email: `x${A}exemplo.invalid` }))).toEqual(['entrada_invalida', M.email]);
    const f = contexto({ ler_usuario: erroDb('P0002') });
    expect(recusa(await m.pessoas.trocarEmail(f, { usuarioId: OUTRA, email: `x${A}exemplo.invalid` }))).toEqual(['nao_encontrado', M.pessoaNaoEncontrada]);
  });
});

describe('redefinir MFA (RF-V09)', () => {
  test('a própria conta é recusada; a de outra pessoa vai ao banco; sem aal2 o banco recusa', async () => {
    const c = contexto({ redefinir_mfa_usuario: ok({ id: OUTRA, encerradas_em: '2026-12-10T12:00:00Z' }) });
    expect(recusa(await m.pessoas.redefinirMfa(c, { usuarioId: USUARIO }))).toEqual(['sem_permissao', M.propriaMfa]);
    expect(await m.pessoas.redefinirMfa(c, { usuarioId: OUTRA }))
      .toEqual({ ok: true, valor: { id: OUTRA, encerradas_em: '2026-12-10T12:00:00Z', aviso: M.mfaRedefinido } });
    expect(ultimaRpc('redefinir_mfa_usuario')).toEqual({ p_usuario: OUTRA, p_id_correlacao: CORRELACAO });
    const d = contexto({ redefinir_mfa_usuario: erroDb('42501') });
    expect(recusa(await m.pessoas.redefinirMfa(d, { usuarioId: OUTRA }))).toEqual(['regra_violada', M.mfaPedeSegundoFator]);
  });
});

describe('desbloquear o segundo fator (reconferência da 0019, PEND-226)', () => {
  test('a própria conta é recusada; a de outra pessoa vai ao banco; sem aal2 o banco recusa', async () => {
    const c = contexto({ desbloquear_segundo_fator_usuario: ok({ id: OUTRA, tentativas_removidas: 51 }) });
    expect(recusa(await m.pessoas.desbloquearSegundoFator(c, { usuarioId: USUARIO }))).toEqual(['sem_permissao', M.propriaDesbloqueio]);
    expect(await m.pessoas.desbloquearSegundoFator(c, { usuarioId: OUTRA }))
      .toEqual({ ok: true, valor: { id: OUTRA, tentativas_removidas: 51, aviso: M.segundoFatorDesbloqueado } });
    expect(ultimaRpc('desbloquear_segundo_fator_usuario')).toEqual({ p_usuario: OUTRA, p_id_correlacao: CORRELACAO });
    const d = contexto({ desbloquear_segundo_fator_usuario: erroDb('42501') });
    expect(recusa(await m.pessoas.desbloquearSegundoFator(d, { usuarioId: OUTRA }))).toEqual(['regra_violada', M.desbloqueioPedeSegundoFator]);
  });
});

describe('importação (RF-V10 a RF-V13)', () => {
  const linhaBoa = `Ana;ana${A}exemplo.invalid;;;;;Rede;agente`;
  test('prévia conta as válidas e diz o motivo de cada linha', async () => {
    const r = await m.importacao.previaDaImportacao(contexto(), { texto: csv(linhaBoa, `Bia;nao-e-email;;;;;;`) });
    expect(r).toMatchObject({ ok: true, valor: { resumo: '1 válida, 1 com erro', frases: ['Linha 3: e-mail inválido'] } });
    expect(recusa(await m.importacao.previaDaImportacao(contexto(), { texto: '' }))).toEqual(['entrada_invalida', MI.vazio]);
  });
  test('importa as válidas e junta os erros da prévia e do banco, por linha', async () => {
    const c = contexto({ importar_usuarios: ok(IMPORTADO) });
    const texto = csv(`Zé;nao-e-email;;;;;;`, linhaBoa, `Cid;cid${A}exemplo.invalid;;TI Inexistente;;;;`);
    const e = { texto, modo: 'criar' as const, enviar: false, confirmacao: false, soValidas: true };
    const r = await m.importacao.importarUsuarios(c, e);
    expect(r).toEqual({
      ok: true,
      valor: {
        criadas: 1, atualizadas: 0, ignoradas: 0, erros: 2, convites: [41], envio_liberado: false,
        resumo: '1 pessoa criada, 0 atualizadas, 0 já existiam, 2 com erro',
        frases: ['Linha 2: e-mail inválido', 'Linha 3: departamento não encontrado ou inativo'],
      },
    });
    const args = ultimaRpc('importar_usuarios')!;
    expect(args).toMatchObject({ p_modo: 'criar', p_enviar: false, p_confirmacao: false, p_id_correlacao: CORRELACAO });
    expect((args.p_linhas as { linha: number }[]).map((l) => l.linha)).toEqual([3, 4]);
  });
  test('com erro de prévia sem "só válidas", arquivo ruim e banco recusando', async () => {
    const c = contexto({ importar_usuarios: erroDb('22023') });
    const base = { modo: 'criar' as const, enviar: true, confirmacao: false };
    expect(recusa(await m.importacao.importarUsuarios(c, { ...base, texto: csv(`Zé;x;;;;;;`, linhaBoa), soValidas: false })))
      .toEqual(['entrada_invalida', MI.comErros]);
    expect(recusa(await m.importacao.importarUsuarios(c, { ...base, texto: 'a;b', soValidas: true }))).toEqual(['entrada_invalida', MI.cabecalho]);
    expect(recusa(await m.importacao.importarUsuarios(c, { ...base, texto: csv(linhaBoa), soValidas: false }))).toEqual(['entrada_invalida', M.entradaInvalida]);
  });
  test('liberar convites: lista vazia recusada; a lista vai ao banco', async () => {
    const c = contexto({ liberar_convites: ok({ liberados: 2 }) });
    expect(recusa(await m.importacao.liberarConvites(c, { convites: [] }))).toEqual(['entrada_invalida', M.conviteNaoLiberado]);
    expect(await m.importacao.liberarConvites(c, { convites: [41, 42] })).toEqual({ ok: true, valor: { liberados: 2 } });
    expect(ultimaRpc('liberar_convites')).toEqual({ p_convites: [41, 42], p_id_correlacao: CORRELACAO });
  });
});

describe('Server Actions da spec 0012 (RF-V14)', () => {
  const formulario = (campos: Record<string, string | Blob>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(campos)) f.set(k, v);
    return f;
  };
  const comAdministrador = (respostas: Record<string, { data: unknown; error: unknown }>) => {
    cliente = criarClienteFalso({
      linha: { ...LINHA_PADRAO, papeis: ['administrador'] }, fatores: [{ id: 'f1' }],
      claims: { sub: USUARIO, aal: 'aal2', role: 'authenticated', amr: [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000) - 30 }] },
      rpcPor: (nome) => respostas[nome] ?? padrao(nome),
    });
  };
  test('quem não é administrador recebe 404', async () => {
    cliente = criarClienteFalso({ linha: { ...LINHA_PADRAO, papeis: ['agente'] } });
    await expect(m.acoes.redefinirMfaUsuario(null, formulario({ usuarioId: OUTRA }))).rejects.toMatchObject({ tipo: 'notFound' });
    await expect(m.acoes.desbloquearSegundoFatorUsuario(null, formulario({ usuarioId: OUTRA }))).rejects.toMatchObject({ tipo: 'notFound' });
    await expect(m.acoes.importarUsuarios(null, formulario({}))).rejects.toMatchObject({ tipo: 'notFound' });
  });
  test('cada ação chega ao caso de uso; o arquivo vira texto', async () => {
    comAdministrador({
      trocar_email_usuario: ok({ id: 9, estado: 'pendente' }), redefinir_mfa_usuario: ok({ id: OUTRA, encerradas_em: 'x' }),
      desbloquear_segundo_fator_usuario: ok({ id: OUTRA, tentativas_removidas: 0 }),
      importar_usuarios: ok({ ...IMPORTADO, erros: 0, erros_por_linha: [] }), liberar_convites: ok({ liberados: 1 }),
    });
    const arquivo = new Blob([`﻿${csv(`Ana;ana${A}exemplo.invalid;;;;;;`)}`], { type: 'text/csv' });
    expect((await m.acoes.trocarEmailUsuario(null, formulario({ usuarioId: OUTRA, email: `Nova${A}Exemplo.invalid` }))).ok).toBe(true);
    expect(ultimaRpc('trocar_email_usuario')).toMatchObject({ p_novo_email: `nova${A}exemplo.invalid` });
    expect((await m.acoes.redefinirMfaUsuario(null, formulario({ usuarioId: OUTRA }))).ok).toBe(true);
    expect((await m.acoes.desbloquearSegundoFatorUsuario(null, formulario({ usuarioId: OUTRA }))).ok).toBe(true);
    expect(await m.acoes.previaDaImportacao(null, formulario({ arquivo }))).toMatchObject({ ok: true, valor: { resumo: '1 válida, 0 com erro' } });
    expect(await m.acoes.importarUsuarios(null, formulario({ arquivo, modo: 'criar_e_atualizar', enviar: 'on' })))
      .toMatchObject({ ok: true, valor: { criadas: 1, frases: [] } });
    expect(ultimaRpc('importar_usuarios')).toMatchObject({ p_modo: 'criar_e_atualizar', p_enviar: true, p_confirmacao: false });
    expect((await m.acoes.liberarConvites(null, formulario({ convites: '41' }))).ok).toBe(true);
  });
  test('sem arquivo, modo desconhecido e arquivo grande', async () => {
    comAdministrador({});
    expect(await m.acoes.previaDaImportacao(null, formulario({}))).toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { texto: MI.vazio } });
    expect(await m.acoes.importarUsuarios(null, formulario({ arquivo: new Blob(['x']), modo: 'apagar' })))
      .toMatchObject({ ok: false, codigo: 'entrada_invalida', campos: { modo: 'Escolha criar ou criar e atualizar.' } });
    const grande = new Blob(['a'.repeat(LIMITES_DA_IMPORTACAO.bytes + 10)]);
    expect(await m.acoes.previaDaImportacao(null, formulario({ arquivo: grande }))).toMatchObject({ ok: false, mensagem: MI.grande });
  });
});
