// Spec 0033, emenda 2 (TELA-234): a lista de papéis da segunda etapa, o
// texto da confirmação, o acesso a dados, o caso de uso com a
// reautenticação e a Server Action, com o cliente do Supabase simulado.
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO } from './apoio/supabase-falso';
import type { ContextoConfiguracao } from '@/lib/casos-de-uso/administracao/configuracao';
import { confirmacaoDoMfa, PAPEIS_DE_MFA } from '@/lib/dominio/configuracao/autenticacao';
import { EsquemaDefinirMfa } from '@/lib/dominio/configuracao/entradas';
import { SECOES_DA_ADMINISTRACAO } from '@/components/administracao/secoes';
import { rota } from '@/lib/rotas';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  redirect: () => { throw new Error('redirect'); },
  forbidden: () => { throw new Error('forbidden'); },
  notFound: () => { throw new Error('notFound'); },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }),
}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  caso: typeof import('@/lib/casos-de-uso/administracao/configuracao');
  acoes: typeof import('@/app/_acoes/configuracao');
};
let m: Modulos;
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  m = {
    dados: await import('@/lib/dados'),
    caso: await import('@/lib/casos-de-uso/administracao/configuracao'),
    acoes: await import('@/app/_acoes/configuracao'),
  };
});

const AGORA = Date.parse('2026-12-11T12:00:00Z') / 1000;
const V = '2026-12-11T10:00:00.123456+00:00';
const ok = (data: unknown) => ({ data, error: null });
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco' } });
const fator = { id: 'f1', factor_type: 'totp', status: 'verified', created_at: '2026-01-01T00:00:00Z' };

function contexto(respostas: Record<string, { data: unknown; error: unknown }> = {}, totp: number | null = AGORA): ContextoConfiguracao {
  cliente = criarClienteFalso({
    todos: [fator],
    rpcPor: (nome) => respostas[nome] ?? {
      meu_relogio_de_fatores: ok({ mudou_em: '2026-01-01T00:00:00Z' }),
      ler_autenticacao_da_administracao: ok({ mfa_obrigatorio_papeis: ['agente'], login_senha_ativo: true, atualizado_em: V }),
      ler_modo_de_cadastro: ok({ convites_ativos: false }),
      definir_mfa_obrigatorio: ok({ mfa_obrigatorio_papeis: ['administrador'], atualizado_em: V }),
    }[nome],
  });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003', agora: () => new Date(AGORA * 1000),
    usuarioId: USUARIO, papeis: ['administrador'], segundoFatorEm: totp, permiteDemo: false,
    cifrar: () => ({ cifrado: new Uint8Array(), nonce: new Uint8Array(), versao: 1 }), conferirDestino: async () => ({ ok: true }),
  };
}

describe('confirmação da segunda etapa (RF-PS17)', () => {
  test('sem mudança não há confirmação', () => {
    expect(confirmacaoDoMfa(['agente'], ['agente'])).toBeNull();
  });
  test('ligar um papel avisa do efeito na próxima página', () => {
    const c = confirmacaoDoMfa([], ['administrador']);
    expect(c?.ligados).toEqual(['administrador']);
    expect(c?.textos[0]).toContain('próxima página');
  });
  test('ligar solicitante tem texto próprio, e desligar também avisa', () => {
    const c = confirmacaoDoMfa(['agente'], ['solicitante']);
    expect(c?.textos[0]).toContain('Todas as pessoas');
    expect(c?.textos[1]).toContain('deixa de ser exigido');
  });
  test('só desligar: apenas o aviso de desligado', () => {
    expect(confirmacaoDoMfa(['agente'], [])).toMatchObject({ ligados: [], desligados: ['agente'], textos: [expect.stringContaining('deixa de ser')] });
  });
  test('a entrada recusa papel fora da lista, repetido e não lista', () => {
    expect(EsquemaDefinirMfa.safeParse({ papeis: [...PAPEIS_DE_MFA], atualizadoEm: V }).success).toBe(true);
    expect(EsquemaDefinirMfa.safeParse({ papeis: [], atualizadoEm: V }).success).toBe(true);
    for (const papeis of [['gerente'], ['agente', 'agente'], 'agente', null]) {
      expect(EsquemaDefinirMfa.safeParse({ papeis, atualizadoEm: V }).success).toBe(false);
    }
  });
});

describe('casos de uso da autenticação', () => {
  test('a leitura leva o modo de cadastro, nulo quando ele falha', async () => {
    expect(await m.caso.lerAutenticacao(contexto())).toMatchObject({ ok: true, valor: { mfa_obrigatorio_papeis: ['agente'], convitesAtivos: false } });
    expect(await m.caso.lerAutenticacao(contexto({ ler_modo_de_cadastro: erroDb('42501') })))
      .toMatchObject({ ok: true, valor: { convitesAtivos: null } });
    expect((await m.caso.lerAutenticacao(contexto({ ler_autenticacao_da_administracao: erroDb('42501') }))).ok).toBe(false);
  });
  test('grava com a confirmação recente; sem ela nem chega ao banco', async () => {
    const e = { papeis: ['administrador' as const], atualizadoEm: V };
    expect((await m.caso.definirMfaObrigatorio(contexto(), e)).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:definir_mfa_obrigatorio')).toHaveLength(1);
    const r = await m.caso.definirMfaObrigatorio(contexto({}, AGORA - 700), e);
    expect(r.ok ? null : r.erro.codigo).toBe('reautenticacao_exigida');
    expect(chamadasDe(cliente, 'rpc:definir_mfa_obrigatorio')).toHaveLength(0);
  });
  test('a recusa do banco vira mensagem do domínio', async () => {
    const e = { papeis: [], atualizadoEm: V };
    for (const [sql, codigo] of [['28R01', 'reautenticacao_exigida'], ['40001', 'conflito_de_versao'], ['42501', 'sem_permissao'], ['22023', 'entrada_invalida']] as const) {
      const r = await m.caso.definirMfaObrigatorio(contexto({ definir_mfa_obrigatorio: erroDb(sql) }), e);
      expect(r.ok ? null : r.erro.codigo).toBe(codigo);
      expect(r.ok ? '' : r.erro.message).not.toContain('interna');
    }
  });
});

describe('a Server Action (RF-D20)', () => {
  const sessao = (totp: number, respostas: Record<string, { data: unknown; error: unknown }> = {}) => {
    cliente = criarClienteFalso({
      claims: { sub: USUARIO, aal: 'aal2', role: 'authenticated', amr: [{ method: 'totp', timestamp: totp }] },
      linha: { papeis: ['administrador'] }, todos: [fator],
      rpcPor: (nome) => respostas[nome] ?? {
        meu_relogio_de_fatores: ok({ mudou_em: '2026-01-01T00:00:00Z' }),
        definir_mfa_obrigatorio: ok({ mfa_obrigatorio_papeis: ['administrador'], atualizado_em: V }),
      }[nome],
    });
  };
  const formulario = () => {
    const f = new FormData();
    f.append('papel', 'administrador');
    f.append('papel', 'agente');
    f.set('atualizadoEm', V);
    return f;
  };
  const agora = () => Math.floor(Date.now() / 1000);

  test('leva os papéis repetidos e a trava', async () => {
    sessao(agora());
    expect((await m.acoes.definirMfaObrigatorio(null, formulario())).ok).toBe(true);
    expect(chamadasDe(cliente, 'rpc:definir_mfa_obrigatorio')[0]?.[0]).toMatchObject({ p_papeis: ['administrador', 'agente'], p_atualizado_em: V });
  });
  test('sem código recente devolve o pedido de reconfirmação', async () => {
    sessao(agora() - 3600);
    expect(await m.acoes.definirMfaObrigatorio(null, formulario())).toMatchObject({ ok: false, reautenticacao: 'codigo' });
  });
});

test('a moldura só lista telas que têm rota', () => {
  const rotas = SECOES_DA_ADMINISTRACAO.flatMap((s) => s.itens.map((i) => rota(i.rota)));
  expect(rotas).toContain('/administracao/autenticacao');
  expect(new Set(rotas).size).toBe(rotas.length);
});
