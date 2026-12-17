// Autorização no servidor (spec 0003: RF-A02 a RF-A04; CT-A01 a CT-A12; ADR 0007,
// RN-504, RN-506, RN-532, RN-666, P-035, P-039, P-051).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO, type ConfiguracaoFalsa } from './apoio/supabase-falso';
import { decidirAcesso, nivelDoClaim, PRAZO_DA_RECUPERACAO_SEGUNDOS, recuperacaoRecente, type Autorizacao } from '@/lib/dominio/autenticacao';

vi.mock('server-only', () => ({}));

/** O que o Next lança em redirect(), forbidden() e notFound(), simulado. */
class Interrupcao extends Error {
  constructor(readonly tipo: 'redirect' | 'forbidden' | 'notFound', readonly destino?: string) {
    super(`${tipo}${destino ? ` ${destino}` : ''}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (destino: string) => {
    throw new Interrupcao('redirect', destino);
  },
  forbidden: () => {
    throw new Interrupcao('forbidden');
  },
  notFound: () => {
    throw new Interrupcao('notFound');
  },
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000001', 'x-vercel-forwarded-for': '203.0.113.7' }),
}));

let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

let sessao: typeof import('@/lib/sessao');
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  sessao = await import('@/lib/sessao');
});
beforeEach(() => {
  cliente = criarClienteFalso();
});

function usar(config: ConfiguracaoFalsa) {
  cliente = criarClienteFalso(config);
  return cliente;
}

async function interrupcaoDe(promessa: Promise<unknown>): Promise<Interrupcao> {
  try {
    await promessa;
  } catch (e) {
    if (e instanceof Interrupcao) return e;
    throw e;
  }
  throw new Error('não interrompeu');
}

const AUTORIZACAO: Autorizacao = {
  usuarioId: USUARIO,
  ativo: true,
  papeis: ['solicitante'],
  loteDemoId: null,
  demoIsolado: false,
  mfaExigido: false,
  trocaDeSenhaPendente: false,
  origem: 'manual',
};

describe('papel lido do banco, nunca do JWT (ADR 0007, RN-506)', () => {
  test('claim forjado com administrador e auditor não vale: banco diz solicitante, 403 (CT-A01)', async () => {
    usar({
      claims: { sub: USUARIO, aal: 'aal2', app_metadata: { papeis: ['administrador', 'auditor'] }, user_metadata: { papel: 'administrador' } },
      linha: { papeis: ['solicitante'] },
    });
    const i = await interrupcaoDe(sessao.exigirPapel(['administrador']));
    expect(i.tipo).toBe('forbidden');
  });

  test('claim sem papel não nega: banco diz administrador, acesso permitido (CT-A02)', async () => {
    usar({ claims: { sub: USUARIO, aal: 'aal1', app_metadata: { papeis: [] } }, linha: { papeis: ['solicitante', 'administrador'] } });
    const s = await sessao.exigirAdministracao();
    expect(s.autorizacao.papeis).toContain('administrador');
    expect(chamadasDe(cliente, 'rpc:minha_autorizacao')).toHaveLength(1);
  });

  test('papel desconhecido vindo do banco é descartado, nunca promovido (CT-A03)', async () => {
    usar({ linha: { papeis: ['solicitante', 'superusuario'] } });
    const s = await sessao.exigirSessao();
    expect(s.autorizacao.papeis).toEqual(['solicitante']);
  });

  test('nenhum código de app/ e lib/ lê app_metadata ou user_metadata (CT-A04)', () => {
    const arquivos = (pasta: string): string[] =>
      readdirSync(pasta).flatMap((n) => {
        const c = join(pasta, n);
        return statSync(c).isDirectory() ? arquivos(c) : /\.(ts|tsx)$/.test(n) ? [c] : [];
      });
    const leitura = /\.(app_metadata|user_metadata)\b|\[\s*['"](app_metadata|user_metadata)['"]\s*\]/;
    const achados = [...arquivos('app'), ...arquivos('lib'), 'proxy.ts'].filter((f) => leitura.test(readFileSync(f, 'utf8')));
    expect(achados).toEqual([]);
  });
});

describe('perfil do lote de demonstração (RN-666, P-039)', () => {
  test('instalação mista: o banco já tira administrador; /administracao responde 404 (CT-A05)', async () => {
    // A linha é o que privado.papeis_atuais() devolve para o perfil isolado
    // (provado em qa/banco/autenticacao.sql, AUT06 e AUT07), mesmo com o
    // claim do gancho de token dizendo outra coisa.
    usar({
      claims: { sub: USUARIO, aal: 'aal2', app_metadata: { papeis: ['administrador', 'agente'] } },
      linha: { papeis: ['solicitante', 'agente'], lote_demo_id: 'a0000000-0000-0000-0000-0000000000d0', demo_isolado: true },
    });
    const i = await interrupcaoDe(sessao.exigirAdministracao());
    expect(i.tipo).toBe('notFound');
    const s = await sessao.exigirPapel(['agente']);
    expect(s.autorizacao.demoIsolado).toBe(true);
    expect(s.autorizacao.loteDemoId).toBe('a0000000-0000-0000-0000-0000000000d0');
  });
});

describe('segundo fator (RN-504)', () => {
  test('aal1 recusado onde a política exige aal2: com fator, vai confirmar (CT-A06)', async () => {
    usar({ claims: { sub: USUARIO, aal: 'aal1' }, linha: { papeis: ['solicitante', 'administrador'], mfa_exigido: true }, fatores: [{ id: 'f1' }] });
    const i = await interrupcaoDe(sessao.exigirAdministracao());
    expect(i).toMatchObject({ tipo: 'redirect', destino: '/confirmar-segundo-fator' });
  });

  test('aal1 sem fator cadastrado vai configurar (CT-A07)', async () => {
    usar({ claims: { sub: USUARIO, aal: 'aal1' }, linha: { mfa_exigido: true }, fatores: [] });
    const i = await interrupcaoDe(sessao.exigirSessao());
    expect(i).toMatchObject({ tipo: 'redirect', destino: '/configurar-segundo-fator' });
  });

  test('aal2 passa; e a tela de segundo fator aceita aal1 (CT-A08)', async () => {
    usar({ claims: { sub: USUARIO, aal: 'aal2' }, linha: { mfa_exigido: true } });
    await expect(sessao.exigirSessao()).resolves.toMatchObject({ aal: 'aal2' });
    usar({ claims: { sub: USUARIO, aal: 'aal1' }, linha: { mfa_exigido: true } });
    await expect(sessao.exigirSessao({ aceitaAal1: true })).resolves.toMatchObject({ aal: 'aal1' });
  });

  test('exigirNivelMfa recusa a sessão aal1 aceita antes (CT-A08)', async () => {
    usar({ claims: { sub: USUARIO, aal: 'aal1' }, linha: { mfa_exigido: true }, fatores: [{ id: 'f1' }] });
    const s = await sessao.exigirSessao({ aceitaAal1: true });
    const i = await interrupcaoDe(sessao.exigirNivelMfa(s));
    expect(i).toMatchObject({ tipo: 'redirect', destino: '/confirmar-segundo-fator' });
  });

  test('claim aal estranho conta como aal1 (falha segura)', () => {
    expect(nivelDoClaim('aal2')).toBe('aal2');
    for (const v of ['AAL2', 'aal3', undefined, null, 2]) expect(nivelDoClaim(v)).toBe('aal1');
  });
});

describe('redirecionamento, 403 e o 404 de /administracao (P-035, P-051, RN-532)', () => {
  test('sem sessão: /entrar (CT-A09)', async () => {
    usar({ claims: null });
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ tipo: 'redirect', destino: '/entrar' });
  });

  test('conta desativada ou sem perfil: /entrar (CT-A09)', async () => {
    usar({ linha: { ativo: false, papeis: [] } });
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ tipo: 'redirect', destino: '/entrar' });
    usar({ linha: null });
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ tipo: 'redirect', destino: '/entrar' });
  });

  test('papel ausente fora da administração: 403 na própria rota, sem auditoria (CT-A10)', async () => {
    usar({ linha: { papeis: ['solicitante'] } });
    expect((await interrupcaoDe(sessao.exigirPapel(['agente']))).tipo).toBe('forbidden');
    expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toHaveLength(0);
  });

  test('/administracao sem o papel: 404 e a tentativa vai para a auditoria (CT-A11)', async () => {
    usar({ linha: { papeis: ['solicitante', 'agente', 'coordenador'] } });
    expect((await interrupcaoDe(sessao.exigirAdministracao())).tipo).toBe('notFound');
    expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toEqual([
      [{ p_acao: 'acesso_negado_administracao', p_ip: '203.0.113.7', p_id_correlacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000001' }],
    ]);
  });

  test('/administracao: auditoria fora do ar continua 404 (CT-A11)', async () => {
    usar({ linha: { papeis: ['solicitante'] }, rpcs: { registrar_evento_de_acesso: { data: null, error: { message: 'falhou' } } } });
    expect((await interrupcaoDe(sessao.exigirAdministracao())).tipo).toBe('notFound');
  });

  test('auditor só nas telas que o aceitam (RN-532) (CT-A11)', async () => {
    usar({ linha: { papeis: ['solicitante', 'auditor'] } });
    expect((await interrupcaoDe(sessao.exigirAdministracao())).tipo).toBe('notFound');
    await expect(sessao.exigirAdministracao(['administrador', 'auditor'])).resolves.toBeTruthy();
  });

  test('troca de senha pendente: convite vai a /aceitar-convite; senha provisória a /trocar-senha (CT-A12)', async () => {
    usar({ linha: { troca_de_senha_pendente: true, origem: 'convite' } });
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ destino: '/aceitar-convite' });
    usar({ linha: { troca_de_senha_pendente: true, origem: 'manual' } });
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ destino: '/trocar-senha' });
    await expect(sessao.exigirSessao({ aceitaTrocaPendente: true })).resolves.toBeTruthy();
  });

  test('a senha pendente vem antes do segundo fator (RN-508, RN-547)', () => {
    const d = decidirAcesso({ ...AUTORIZACAO, trocaDeSenhaPendente: true, origem: 'seed', mfaExigido: true }, 'aal1', false);
    expect(d).toEqual({ tipo: 'redirecionar', destino: 'aceitar-convite' });
  });
});

describe('sessão do link de recuperação recente (revisão da spec 0018, achado 5; P-247)', () => {
  const AGORA = 2_000_000_000;

  test('vale só com o horário do recovery dentro de 15 minutos, com folga de 60 s para o relógio adiantado', () => {
    expect(PRAZO_DA_RECUPERACAO_SEGUNDOS).toBe(900);
    expect(recuperacaoRecente(AGORA, AGORA)).toBe(true);
    expect(recuperacaoRecente(AGORA - 900, AGORA)).toBe(true);
    expect(recuperacaoRecente(AGORA - 901, AGORA)).toBe(false);
    expect(recuperacaoRecente(AGORA + 60, AGORA)).toBe(true);
    expect(recuperacaoRecente(AGORA + 61, AGORA)).toBe(false);
    expect(recuperacaoRecente(null, AGORA)).toBe(false);
  });

  test('o horário vem do amr com horário; o formato só com nomes e entradas estranhas não valem', async () => {
    const { recuperacaoDoClaim } = await import('@/lib/dados/autenticacao');
    expect(recuperacaoDoClaim([{ method: 'password', timestamp: 5 }, { method: 'recovery', timestamp: 7 }, { method: 'recovery', timestamp: 9 }])).toBe(9);
    expect(recuperacaoDoClaim(['recovery'])).toBeNull();
    expect(recuperacaoDoClaim([{ method: 'recovery', timestamp: '9' }, { method: 'recovery', timestamp: Number.NaN }, null, 3])).toBeNull();
    expect(recuperacaoDoClaim('recovery')).toBeNull();
    expect(recuperacaoDoClaim([{ method: 'recovery', timestamp: 4 }, { method: 'recovery', timestamp: 2 }])).toBe(4);
  });
});

describe('sessão da administração de pessoas (spec 0021, CT-D02)', () => {
  // A deduplicação por requisição vem do `cache` do React, que só vale no
  // servidor do Next; aqui cada chamada confere de novo. O e2e conta a trilha
  // uma vez por requisição (sondaDoAdministracao404).
  const carregar = async () => (await import('@/app/administracao/_sessao')).sessaoDaAdministracao();

  test('agente e auditor: 404 com uma trilha por chamada', async () => {
    for (const papeis of [['solicitante', 'agente'], ['solicitante', 'auditor']]) {
      usar({ linha: { papeis } });
      expect((await interrupcaoDe(carregar())).tipo).toBe('notFound');
      expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toHaveLength(1);
    }
  });

  test('administrador em aal1 com MFA exigido vai ao segundo fator; em aal2 recebe o contexto', async () => {
    usar({ claims: { sub: USUARIO, aal: 'aal1' }, linha: { papeis: ['solicitante', 'administrador'], mfa_exigido: true }, fatores: [{ id: 'f1' }] });
    expect(await interrupcaoDe(carregar())).toMatchObject({ tipo: 'redirect', destino: '/confirmar-segundo-fator' });
    usar({ claims: { sub: USUARIO, aal: 'aal2' }, linha: { papeis: ['solicitante', 'administrador'], mfa_exigido: true } });
    const s = await carregar();
    expect(s.contexto).toMatchObject({ usuarioId: USUARIO, papeis: ['solicitante', 'administrador'] });
    expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toHaveLength(0);
  });
});
