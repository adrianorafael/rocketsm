// Casos de uso e Server Actions de autenticação (spec 0003: RF-A05 a RF-A12;
// CT-A13 a CT-A24; spec 0018: CT-E02 a CT-E04, RF-E06 a RF-E08; RN-500, RN-504, RN-508, RN-509, RN-510, RN-547, P-043, CTRL-009, CTRL-026).
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO, type ConfiguracaoFalsa } from './apoio/supabase-falso';
import { LIMITES, MENSAGENS, type RegraDeLimite } from '@/lib/dominio/autenticacao';
import type { ContextoAutenticacao } from '@/lib/casos-de-uso/autenticacao/contexto';

vi.mock('server-only', () => ({}));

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
/** Caminho que o proxy gravaria em x-feedsm-caminho (spec 0018, RF-E06); null sem o cabeçalho. */
let caminhoPedido: string | null = null;
vi.mock('next/headers', () => ({
  headers: async () => {
    const h = new Headers({ 'x-feedsm-correlacao': '0b9e6c1e-1f2a-4c3d-8e4f-000000000002', 'x-vercel-forwarded-for': '198.51.100.9' });
    if (caminhoPedido !== null) h.set('x-feedsm-caminho', caminhoPedido);
    return h;
  },
}));

let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

/** Limitador falso: conta por chave em memória do teste (a regra real está em limite.test.ts). */
type LimiteFalso = {
  contagem: Map<string, number>;
  falhar: boolean;
  permitir: (regra: RegraDeLimite, valor: string) => Promise<boolean>;
  zerar: (regra: RegraDeLimite, valor: string) => Promise<void>;
};
function criarLimiteFalso(): LimiteFalso {
  const l: LimiteFalso = {
    contagem: new Map(),
    falhar: false,
    async permitir(regra, valor) {
      if (l.falhar) throw new Error('banco fora');
      const chave = `${regra.prefixo}:${valor}`;
      const n = (l.contagem.get(chave) ?? 0) + 1;
      l.contagem.set(chave, n);
      return n <= regra.maximo;
    },
    async zerar(regra, valor) {
      if (l.falhar) throw new Error('banco fora');
      l.contagem.delete(`${regra.prefixo}:${valor}`);
    },
  };
  return l;
}
let limite = criarLimiteFalso();
vi.mock('@/lib/dados/limite', () => ({ limitador: () => limite }));

type Modulos = {
  entrar: typeof import('@/lib/casos-de-uso/autenticacao/entrar');
  recuperar: typeof import('@/lib/casos-de-uso/autenticacao/recuperar-acesso');
  senha: typeof import('@/lib/casos-de-uso/autenticacao/definir-senha');
  sessoes: typeof import('@/lib/casos-de-uso/autenticacao/encerrar-sessoes');
  fator: typeof import('@/lib/casos-de-uso/autenticacao/verificar-segundo-fator');
  confirmar: typeof import('@/lib/casos-de-uso/autenticacao/confirmar-acesso');
  dados: typeof import('@/lib/dados');
  acoes: typeof import('@/app/_acoes/autenticacao');
};
let m: Modulos;
const saidaDeLog: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saidaDeLog.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saidaDeLog.push(l));
  m = {
    entrar: await import('@/lib/casos-de-uso/autenticacao/entrar'),
    recuperar: await import('@/lib/casos-de-uso/autenticacao/recuperar-acesso'),
    senha: await import('@/lib/casos-de-uso/autenticacao/definir-senha'),
    sessoes: await import('@/lib/casos-de-uso/autenticacao/encerrar-sessoes'),
    fator: await import('@/lib/casos-de-uso/autenticacao/verificar-segundo-fator'),
    confirmar: await import('@/lib/casos-de-uso/autenticacao/confirmar-acesso'),
    dados: await import('@/lib/dados'),
    acoes: await import('@/app/_acoes/autenticacao'),
  };
});
beforeEach(() => {
  cliente = criarClienteFalso();
  limite = criarLimiteFalso();
  caminhoPedido = null;
  saidaDeLog.length = 0;
});

function contexto(config: ConfiguracaoFalsa = {}): ContextoAutenticacao {
  cliente = criarClienteFalso(config);
  return { dados: m.dados.criarAcessoDados(cliente), idCorrelacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003', ip: '203.0.113.7' };
}

function formulario(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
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

const SENHA = 'uma senha longa o bastante'; // scan-secrets:allow (fictícia, só no teste)

describe('entrar (RN-500, RF-345, CTRL-009)', () => {
  test('credencial certa: ok, zera o contador e pede auditoria (o banco decide se grava) (CT-A13)', async () => {
    const c = contexto();
    limite.contagem.set('login:ana@exemplo.com.br', 3);
    expect(await m.entrar.entrar(c, { email: 'ana@exemplo.com.br', senha: SENHA })).toEqual({ ok: true });
    expect(limite.contagem.has('login:ana@exemplo.com.br')).toBe(false);
    expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')).toEqual([
      [{ p_acao: 'login', p_ip: '203.0.113.7', p_id_correlacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003' }],
    ]);
  });

  test('qualquer falha do Auth: a mesma mensagem, sem código nem texto do provedor (CT-A14)', async () => {
    for (const codigo of ['invalid_credentials', 'email_not_confirmed', 'user_banned', 'over_request_rate_limit']) {
      const r = await m.entrar.entrar(contexto({ erros: { signInWithPassword: codigo } }), { email: 'ana@exemplo.com.br', senha: 'x' });
      expect(r).toEqual({ ok: false, mensagem: MENSAGENS.credenciaisInvalidas });
    }
    expect(saidaDeLog.join('\n')).not.toContain('ana@exemplo.com.br');
    expect(saidaDeLog.join('\n')).not.toContain('mensagem interna do Auth');
  });

  test('limite: 5 tentativas em 15 minutos; a sexta é recusada sem chamar o Auth, mesmo com a senha certa (CT-A15)', async () => {
    expect(LIMITES.login).toEqual({ prefixo: 'login', maximo: 5, janelaSegundos: 900 });
    const c = contexto({ erros: { signInWithPassword: 'invalid_credentials' } }); // scan-secrets:allow (código de erro do Auth)
    for (let i = 0; i < 5; i++) expect((await m.entrar.entrar(c, { email: 'bia@exemplo.com.br', senha: 'x' })).ok).toBe(false);
    const c2 = contexto();
    expect(await m.entrar.entrar(c2, { email: 'bia@exemplo.com.br', senha: SENHA })).toEqual({ ok: false, mensagem: MENSAGENS.muitasTentativas });
    expect(chamadasDe(cliente, 'signInWithPassword')).toHaveLength(0);
  });

  test('limitador fora do ar: falha fechada, sem chamar o Auth (CT-A15)', async () => {
    limite.falhar = true;
    const c = contexto();
    expect(await m.entrar.entrar(c, { email: 'ana@exemplo.com.br', senha: SENHA })).toEqual({ ok: false, mensagem: MENSAGENS.entradaIndisponivel });
    expect(chamadasDe(cliente, 'signInWithPassword')).toHaveLength(0);
  });

  test('ação: formato inválido recebe a mensagem de credencial errada; sucesso vai ao início (CT-A16, RF-E07)', async () => {
    expect(await m.acoes.entrar(null, formulario({ email: 'nao-e-email', senha: 'x' }))).toEqual({ ok: false, mensagem: MENSAGENS.credenciaisInvalidas });
    expect(await m.acoes.entrar(null, formulario({ email: 'ana@exemplo.com.br' }))).toEqual({ ok: false, mensagem: MENSAGENS.credenciaisInvalidas });
    const i = await interrupcaoDe(m.acoes.entrar(null, formulario({ email: '  Ana@Exemplo.com.br ', senha: SENHA })));
    expect(i).toMatchObject({ tipo: 'redirect', destino: '/' });
    expect(chamadasDe(cliente, 'signInWithPassword')).toEqual([[{ email: 'ana@exemplo.com.br', password: SENHA }]]);
    expect(limite.contagem.size).toBe(0);
  });

  test('ação: volta ao endereço de origem só quando é caminho interno (RF-004, RF-E06, CT-E02)', async () => {
    const entrarCom = (voltar: string) => interrupcaoDe(m.acoes.entrar(null, formulario({ email: 'ana@exemplo.com.br', senha: SENHA, voltar })));
    expect(await entrarCom('/portais/ti/carrinho')).toMatchObject({ tipo: 'redirect', destino: '/portais/ti/carrinho' });
    expect(await entrarCom('/portais/ti/minhas-solicitacoes?filtro=todas')).toMatchObject({ destino: '/portais/ti/minhas-solicitacoes?filtro=todas' });
    for (const ataque of ['//outro.exemplo/x', '/\\outro.exemplo', 'https://outro.exemplo/', 'javascript:alert(1)', '/entrar', '/a/../entrar']) {
      expect(await entrarCom(ataque)).toMatchObject({ tipo: 'redirect', destino: '/' });
    }
  });

  test('mensagem de credencial é a do quadro 33:274 e não diz qual campo (CT-E02, CTRL-026)', () => {
    expect(MENSAGENS.credenciaisInvalidas).toBe('E-mail ou senha não conferem. Confira os dois campos ou redefina a senha.');
    expect(MENSAGENS.codigoInvalido).toBe('Código incorreto ou vencido. Digite o código que aparece agora no aplicativo.');
  });
});

describe('exigirSessao leva o caminho atual em ?voltar= (RF-004, RF-E06, CT-E03)', () => {
  test('sem sessão: /entrar com a volta; caminho de entrada ou ausente não vira volta', async () => {
    const sessao = await import('@/lib/sessao');
    cliente = criarClienteFalso({ claims: null });
    caminhoPedido = '/portais/ti/carrinho';
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ tipo: 'redirect', destino: '/entrar?voltar=%2Fportais%2Fti%2Fcarrinho' });
    caminhoPedido = '/entrar?voltar=%2Fx';
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ destino: '/entrar' });
    caminhoPedido = null;
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ destino: '/entrar' });
  });

  test('segundo fator e troca de senha também levam a volta', async () => {
    const sessao = await import('@/lib/sessao');
    caminhoPedido = '/portais/ti';
    usarSessao({ mfa_exigido: true }, { aal: 'aal1' }, undefined, [{ id: 'f1' }]);
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ destino: '/confirmar-segundo-fator?voltar=%2Fportais%2Fti' });
    usarSessao({ troca_de_senha_pendente: true, origem: 'manual' });
    expect(await interrupcaoDe(sessao.exigirSessao())).toMatchObject({ destino: '/trocar-senha?voltar=%2Fportais%2Fti' });
  });
});

describe('confirmar o link de recuperação (RF-E08, CT-E04)', () => {
  const link = (l: Partial<{ codigo: string | null; tokenHash: string | null; tipo: string | null }>) => ({ codigo: null, tokenHash: null, tipo: null, ...l });

  test('token_hash de recuperação: verifyOtp; código: exchangeCodeForSession', async () => {
    expect(await m.confirmar.confirmarAcesso(contexto(), link({ tokenHash: 'abc123', tipo: 'recovery' }))).toBe(true);
    expect(chamadasDe(cliente, 'verifyOtp')).toEqual([[{ token_hash: 'abc123', type: 'recovery' }]]);
    expect(await m.confirmar.confirmarAcesso(contexto(), link({ codigo: 'c0d1g0-x_y.z' }))).toBe(true);
    expect(chamadasDe(cliente, 'exchangeCodeForSession')).toEqual([['c0d1g0-x_y.z']]);
  });

  test('tipo diferente, valor fora do formato, nada no link ou recusa do Auth: false, sem mensagem do Auth', async () => {
    for (const l of [
      link({ tokenHash: 'abc123', tipo: 'invite' }),
      link({ tokenHash: 'abc123' }),
      link({ codigo: 'com espaço' }),
      link({ codigo: 'x'.repeat(513) }),
      link({ tokenHash: 'abc123', codigo: 'c', tipo: null }),
      link({}),
    ]) {
      expect(await m.confirmar.confirmarAcesso(contexto(), l)).toBe(false);
      expect(chamadasDe(cliente, 'verifyOtp')).toHaveLength(0);
      expect(chamadasDe(cliente, 'exchangeCodeForSession')).toHaveLength(0);
    }
    expect(await m.confirmar.confirmarAcesso(contexto({ erros: { verifyOtp: 'otp_expired' } }), link({ tokenHash: 'abc123', tipo: 'recovery' }))).toBe(false);
    expect(await m.confirmar.confirmarAcesso(contexto({ erros: { exchangeCodeForSession: 'flow_state_not_found' } }), link({ codigo: 'c' }))).toBe(false);
    expect(saidaDeLog.join('\n')).toContain('flow_state_not_found');
  });

  test('a rota manda para criar a senha, ou para a recuperação com o aviso', async () => {
    const { GET } = await import('@/app/(acesso)/confirmar-acesso/route');
    const pedir = (busca: string) => interrupcaoDe(GET({ nextUrl: new URL(`http://app.exemplo/confirmar-acesso${busca}`) } as never));
    expect(await pedir('?token_hash=abc123&type=recovery')).toMatchObject({ tipo: 'redirect', destino: '/redefinir-senha' });
    expect(await pedir('?type=recovery')).toMatchObject({ tipo: 'redirect', destino: '/recuperar-acesso?link=invalido' });
  });
});

describe('recuperar acesso: resposta neutra (RN-509, CTRL-026)', () => {
  const destino = 'https://seu-dominio.com.br/redefinir-senha';
  const neutra = { ok: true, mensagem: 'Se o e-mail estiver cadastrado, enviamos um link.' };

  test('a mesma resposta com e sem conta, com Auth falhando e com o limite estourado (CT-A17)', async () => {
    const respostas = [
      await m.recuperar.recuperarAcesso(contexto(), { email: 'existe@exemplo.com.br' }, destino),
      await m.recuperar.recuperarAcesso(contexto({ erros: { resetPasswordForEmail: 'user_not_found' } }), { email: 'nao@exemplo.com.br' }, destino),
      await m.recuperar.recuperarAcesso(contexto({ erros: { resetPasswordForEmail: 'over_email_send_rate_limit' } }), { email: 'x@exemplo.com.br' }, destino),
    ];
    limite.falhar = true;
    respostas.push(await m.recuperar.recuperarAcesso(contexto(), { email: 'existe@exemplo.com.br' }, destino));
    for (const r of respostas) expect(r).toEqual(neutra);
  });

  test('3 por hora por e-mail: o quarto pedido não chega ao Auth, e a resposta é a mesma (CT-A18)', async () => {
    const c = contexto();
    for (let i = 0; i < 4; i++) expect(await m.recuperar.recuperarAcesso(c, { email: 'ana@exemplo.com.br' }, destino)).toEqual(neutra);
    expect(chamadasDe(cliente, 'resetPasswordForEmail')).toHaveLength(3);
    expect(chamadasDe(cliente, 'resetPasswordForEmail')[0]).toEqual(['ana@exemplo.com.br', { redirectTo: destino }]);
  });

  test('20 por hora por IP, com e-mails diferentes (CT-A18)', async () => {
    const c = contexto();
    for (let i = 0; i < 21; i++) await m.recuperar.recuperarAcesso(c, { email: `p${i}@exemplo.com.br` }, destino);
    expect(chamadasDe(cliente, 'resetPasswordForEmail')).toHaveLength(20);
    expect(limite.contagem.get('recuperar_ip:203.0.113.7')).toBe(21);
  });

  test('ação: e-mail inválido é recusado pelo Zod; válido devolve a neutra com o destino absoluto (CT-A18)', async () => {
    expect(await m.acoes.recuperarAcesso(null, formulario({ email: 'x' }))).toMatchObject({ ok: false, mensagem: MENSAGENS.emailInvalido });
    expect(await m.acoes.recuperarAcesso(null, formulario({ email: 'ana@exemplo.com.br' }))).toEqual(neutra);
    const [, opcoes] = chamadasDe(cliente, 'resetPasswordForEmail')[0] as [string, { redirectTo: string }];
    expect(new URL(opcoes.redirectTo).pathname).toBe('/confirmar-acesso');
  });
});

describe('definir senha (RN-547, RN-508, RN-509, P-043)', () => {
  test('grava, renova, encerra as outras sessões e conclui no banco (CT-A19)', async () => {
    const c = contexto({ rpcs: { concluir_definicao_de_senha: { data: true, error: null } } });
    expect(await m.senha.definirSenha(c, { senha: SENHA }, 'convite')).toEqual({ ok: true, bootstrapConcluido: true });
    expect(cliente.chamadas.map((x) => x.metodo)).toEqual(['updateUser', 'refreshSession', 'signOut', 'rpc:concluir_definicao_de_senha']);
    expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'others' }]]);
    expect(chamadasDe(cliente, 'rpc:concluir_definicao_de_senha')[0]).toEqual([
      { p_motivo: 'convite', p_ip: '203.0.113.7', p_id_correlacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003' },
    ]);
  });

  test('senha igual, senha recusada e falha do banco viram mensagens em pt-BR (CT-A19)', async () => {
    expect(await m.senha.definirSenha(contexto({ erros: { updateUser: 'same_password' } }), { senha: SENHA }, 'primeiro_acesso')).toEqual({
      ok: false,
      mensagem: MENSAGENS.senhaIgualAnterior,
    });
    expect(await m.senha.definirSenha(contexto({ erros: { updateUser: 'weak_password' } }), { senha: SENHA }, 'recuperacao')).toEqual({
      ok: false,
      mensagem: MENSAGENS.senhaRecusada,
    });
    const c = contexto({ rpcs: { concluir_definicao_de_senha: { data: null, error: { message: 'erro interno' } } } });
    expect(await m.senha.definirSenha(c, { senha: SENHA }, 'convite')).toEqual({ ok: false, mensagem: MENSAGENS.senhaNaoSalva });
  });

  test('esquema da senha nova: 12 a 72 caracteres e confirmação igual (CT-A19)', async () => {
    usarSessao({ troca_de_senha_pendente: true, origem: 'manual' });
    expect(await m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: 'curta', confirmacao: 'curta' }))).toMatchObject({
      mensagem: MENSAGENS.senhaCurta,
    });
    expect(await m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: 'a'.repeat(73), confirmacao: 'a'.repeat(73) }))).toMatchObject({
      mensagem: MENSAGENS.senhaLonga,
    });
    expect(await m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: SENHA, confirmacao: `${SENHA}!` }))).toMatchObject({
      mensagem: MENSAGENS.senhasDiferentes,
    });
  });

  test('troca no primeiro acesso sem a senha atual: só com a marca pendente; senão 403 (CT-A20)', async () => {
    usarSessao({ troca_de_senha_pendente: true, origem: 'manual' }, { aal: 'aal1' });
    const i = await interrupcaoDe(m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: SENHA, confirmacao: SENHA, voltar: '/portais/ti' })));
    expect(i).toMatchObject({ tipo: 'redirect', destino: '/portais/ti' });
    expect(chamadasDe(cliente, 'updateUser')).toEqual([[{ password: SENHA }]]);

    usarSessao({ troca_de_senha_pendente: false });
    expect((await interrupcaoDe(m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: SENHA, confirmacao: SENHA })))).tipo).toBe('forbidden');
    expect(chamadasDe(cliente, 'updateUser')).toHaveLength(0);
  });

  test('aceitar convite: sem a marca, 403; o primeiro administrador segue para /administracao (CT-A21)', async () => {
    usarSessao({ troca_de_senha_pendente: false });
    expect((await interrupcaoDe(m.acoes.aceitarConvite(null, formulario({ senha: SENHA, confirmacao: SENHA })))).tipo).toBe('forbidden');

    usarSessao({ troca_de_senha_pendente: true, origem: 'convite', papeis: ['solicitante', 'administrador'], mfa_exigido: true }, { aal: 'aal1' });
    const i = await interrupcaoDe(m.acoes.aceitarConvite(null, formulario({ senha: SENHA, confirmacao: SENHA })));
    expect(i).toMatchObject({ tipo: 'redirect', destino: '/administracao' });

    usarSessao({ troca_de_senha_pendente: true, origem: 'convite' }, {}, { concluir_definicao_de_senha: { data: false, error: null } });
    expect(await interrupcaoDe(m.acoes.aceitarConvite(null, formulario({ senha: SENHA, confirmacao: SENHA })))).toMatchObject({ destino: '/' });
  });

  test('redefinir senha: só a sessão do link de recuperação (amr recovery); outra recebe 403 (CT-A22)', async () => {
    usarSessao({}, { amr: [{ method: 'password', timestamp: 1 }] });
    expect((await interrupcaoDe(m.acoes.redefinirSenha(null, formulario({ senha: SENHA, confirmacao: SENHA })))).tipo).toBe('forbidden');
    expect(chamadasDe(cliente, 'updateUser')).toHaveLength(0);

    usarSessao({}, { amr: [{ method: 'recovery', timestamp: 1 }] });
    expect(await interrupcaoDe(m.acoes.redefinirSenha(null, formulario({ senha: SENHA, confirmacao: SENHA })))).toMatchObject({ destino: '/' });
    expect(chamadasDe(cliente, 'rpc:concluir_definicao_de_senha')[0]).toEqual([expect.objectContaining({ p_motivo: 'recuperacao' })]);
  });
});

describe('sair e sair dos outros dispositivos (RN-510, RF-429)', () => {
  test('sair encerra só esta sessão e vai a /entrar, mesmo com falha do Auth (CT-A23)', async () => {
    await m.sessoes.sair(contexto());
    expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
    cliente = criarClienteFalso({ erros: { signOut: 'session_not_found' } });
    expect(await interrupcaoDe(m.acoes.sair())).toMatchObject({ tipo: 'redirect', destino: '/entrar' });
    expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
  });

  test('sair dos outros: escopo others, auditado; falha do Auth vira mensagem (CT-A23)', async () => {
    expect(await m.sessoes.sairDosOutrosDispositivos(contexto())).toEqual({ ok: true });
    expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'others' }]]);
    expect(chamadasDe(cliente, 'rpc:registrar_evento_de_acesso')[0]).toEqual([expect.objectContaining({ p_acao: 'sessoes_encerradas_outros' })]);
    expect(await m.sessoes.sairDosOutrosDispositivos(contexto({ erros: { signOut: 'x' } }))).toEqual({ ok: false, mensagem: MENSAGENS.sessoesNaoEncerradas });
  });

  test('ação: sair dos outros exige sessão (CT-A23)', async () => {
    cliente = criarClienteFalso({ claims: null });
    expect(await interrupcaoDe(m.acoes.sairDosOutrosDispositivos())).toMatchObject({ destino: '/entrar' });
  });
});

describe('verificar o segundo fator (RN-504, RF-347)', () => {
  test('código certo: ok; errado: mensagem; sem fator: mensagem própria (CT-A24)', async () => {
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), { codigo: '123456' })).toEqual({ ok: true });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toEqual([[{ factorId: 'f1', code: '123456' }]]);
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }], erros: { challengeAndVerify: 'mfa_verification_failed' } }), { codigo: '000000' })).toEqual({
      ok: false,
      mensagem: MENSAGENS.codigoInvalido,
    });
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [] }), { codigo: '123456' })).toEqual({ ok: false, mensagem: MENSAGENS.semFatorCadastrado });
  });

  test('ação: aceita aal1 com MFA exigido, valida 6 dígitos e vai à volta ou ao início (CT-A24, RF-E06)', async () => {
    usarSessao({ mfa_exigido: true }, { aal: 'aal1' }, undefined, [{ id: 'f1' }]);
    expect(await m.acoes.verificarSegundoFator(null, formulario({ codigo: '12a456' }))).toMatchObject({ mensagem: MENSAGENS.codigoFormato });
    expect(await interrupcaoDe(m.acoes.verificarSegundoFator(null, formulario({ codigo: ' 123456 ' })))).toMatchObject({ destino: '/' });
    expect(await interrupcaoDe(m.acoes.verificarSegundoFator(null, formulario({ codigo: '123456', voltar: '/portais/ti' })))).toMatchObject({ destino: '/portais/ti' });
  });
});

/** Prepara o cliente que lib/sessao.ts vai receber pelo mock de criarClienteServidor. */
function usarSessao(
  linha: ConfiguracaoFalsa['linha'],
  claims: Record<string, unknown> = {},
  rpcs?: ConfiguracaoFalsa['rpcs'],
  fatores?: ConfiguracaoFalsa['fatores'],
) {
  cliente = criarClienteFalso({ linha, claims: { sub: USUARIO, aal: 'aal2', ...claims }, rpcs, fatores });
}
