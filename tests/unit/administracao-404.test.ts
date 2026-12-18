// O 404 da administração pelo proxy (spec 0021, RF-D02, RN-532; revisão R020B-01).
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO, type ConfiguracaoFalsa } from './apoio/supabase-falso';
import { DESTINO_DO_NAO_ENCONTRADO, ehCaminhoDaAdministracao, PAPEIS_DA_ADMINISTRACAO } from '@/lib/seguranca/administracao';

vi.mock('server-only', () => ({}));

const META = { idCorrelacao: '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f', ip: '203.0.113.7' };

async function esconder(config: ConfiguracaoFalsa, sessao: { logado?: boolean; aal?: 'aal1' | 'aal2'; leituraFalha?: boolean } = {}) {
  aplicarAmbiente(vi.stubEnv);
  const { esconderAdministracao } = await import('@/lib/supabase/proxy');
  const cliente = criarClienteFalso({ rpcs: { registrar_evento_de_acesso: { data: true, error: null } }, ...config });
  if (sessao.leituraFalha) {
    const rpc = cliente.rpc;
    cliente.rpc = (nome, argumentos) => (nome === 'minha_autorizacao' ? Object.assign(Promise.resolve({ data: null, error: { message: 'x' } }), { abortSignal: () => Promise.resolve({ data: null, error: { message: 'x' } }) }) as never : rpc(nome, argumentos));
  }
  const logado = sessao.logado ?? true;
  const r = await esconderAdministracao(
    // O falso cobre o que `criarAcessoDados` usa aqui (rpc).
    { logado, usuarioId: logado ? USUARIO : undefined, aal: sessao.aal ?? 'aal1', cliente: (logado ? cliente : undefined) as never, cookies: [], cabecalhos: {} },
    META,
  );
  return { r, cliente };
}

describe('caminho e papéis', () => {
  test('só /administracao e o que vem abaixo', () => {
    for (const c of ['/administracao', '/administracao/usuarios', '/administracao/usuarios/convidar', '/administracao/x/y']) expect(ehCaminhoDaAdministracao(c)).toBe(true);
    for (const c of ['/', '/administracao-x', '/administracaousuarios', '/portais/ti', '/Administracao/usuarios']) expect(ehCaminhoDaAdministracao(c)).toBe(false);
  });

  test('o destino é uma pasta privada (nunca casa com rota) e os papéis são os da página', () => {
    expect(DESTINO_DO_NAO_ENCONTRADO.startsWith('/_')).toBe(true);
    expect(PAPEIS_DA_ADMINISTRACAO).toEqual(['administrador']);
  });
});

describe('esconderAdministracao', () => {
  beforeEach(() => vi.resetModules());

  test('quem não administra: esconde e grava a trilha uma vez', async () => {
    const { r, cliente } = await esconder({ linha: { papeis: ['agente'] } });
    expect(r).toBe(true);
    expect(chamadasDe(cliente, 'rpc:minha_autorizacao')).toHaveLength(1);
    const trilha = chamadasDe(cliente, 'rpc:registrar_evento_de_acesso');
    expect(trilha).toHaveLength(1);
    expect(trilha[0]![0]).toMatchObject({ p_acao: 'acesso_negado_administracao', p_ip: META.ip, p_id_correlacao: META.idCorrelacao });
  });

  test('o auditor também não vê as telas de pessoas (divergência 3)', async () => {
    expect((await esconder({ linha: { papeis: ['auditor'] } })).r).toBe(true);
  });

  test('administrador: passa, sem trilha', async () => {
    const { r, cliente } = await esconder({ linha: { papeis: ['administrador'] } });
    expect(r).toBe(false);
    expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toHaveLength(0);
  });

  test('sem sessão ou com a conta inativa: a página decide (redireciona para /entrar)', async () => {
    expect((await esconder({}, { logado: false })).r).toBe(false);
    expect((await esconder({ linha: { papeis: ['agente'], ativo: false } })).r).toBe(false);
  });

  test('quem não administra, com a senha pendente ou em aal1 com MFA exigido: o 404 vem antes do redirecionamento (R0201-03)', async () => {
    expect((await esconder({ linha: { papeis: ['agente'], troca_de_senha_pendente: true } })).r).toBe(true);
    expect((await esconder({ linha: { papeis: ['agente'], troca_de_senha_pendente: true, origem: 'convite' } })).r).toBe(true);
    expect((await esconder({ linha: { papeis: ['agente'], mfa_exigido: true } }, { aal: 'aal1' })).r).toBe(true);
    expect((await esconder({ linha: { papeis: ['agente'], mfa_exigido: true } }, { aal: 'aal2' })).r).toBe(true);
  });

  test('administrador com a senha pendente ou em aal1 com MFA exigido: passa, e a página redireciona', async () => {
    for (const linha of [
      { papeis: ['administrador'], troca_de_senha_pendente: true, origem: 'seed' },
      { papeis: ['administrador'], mfa_exigido: true },
    ]) {
      const { r, cliente } = await esconder({ linha }, { aal: 'aal1' });
      expect(r).toBe(false);
      expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toHaveLength(0);
    }
  });

  test('falha na leitura do papel: a página decide (o 404 dela continua)', async () => {
    const { r, cliente } = await esconder({ linha: { papeis: ['agente'] } }, { leituraFalha: true });
    expect(r).toBe(false);
    expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toHaveLength(0);
  });

  test('falha na trilha não muda a resposta: continua escondido', async () => {
    const { r } = await esconder({ linha: { papeis: ['agente'] }, rpcs: { registrar_evento_de_acesso: { data: null, error: { message: 'x' } } } });
    expect(r).toBe(true);
  });
});
