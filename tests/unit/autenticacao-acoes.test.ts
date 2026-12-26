// Casos de uso e Server Actions de autenticação (spec 0003: RF-A05 a RF-A12;
// CT-A13 a CT-A24; spec 0018: CT-E02 a CT-E04, RF-E06 a RF-E08; spec 0019:
// CT-G01 a CT-G04, RF-G01 a RF-G14; RN-500, RN-504, RN-508, RN-509, RN-510, RN-547, P-043, CTRL-009, CTRL-026).
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { CADASTRO_FALSO, chamadasDe, criarClienteFalso, USUARIO, type ConfiguracaoFalsa } from './apoio/supabase-falso';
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
  reservar: (regra: RegraDeLimite, valor: string) => Promise<{ cabe: boolean; reserva: string | null }>;
  devolver: (regra: RegraDeLimite, valor: string, reserva: string) => Promise<void>;
  /** Reservas devolvidas, na ordem. */
  devolvidas: string[];
  proxima: number;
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
    // Como a função do banco: conta as que ainda esperam o Auth; sem vaga, não grava.
    async reservar(regra, valor) {
      if (l.falhar) throw new Error('banco fora');
      const chave = `${regra.prefixo}:${valor}`;
      const n = (l.contagem.get(chave) ?? 0) + 1;
      if (n > regra.maximo) return { cabe: false, reserva: null };
      l.contagem.set(chave, n);
      return { cabe: true, reserva: String(++l.proxima) };
    },
    async devolver(regra, valor, reserva) {
      if (l.falhar) throw new Error('banco fora');
      const chave = `${regra.prefixo}:${valor}`;
      l.devolvidas.push(reserva);
      const n = (l.contagem.get(chave) ?? 0) - 1;
      if (n > 0) l.contagem.set(chave, n);
      else l.contagem.delete(chave);
    },
    devolvidas: [],
    proxima: 0,
  };
  return l;
}
let limite = criarLimiteFalso();
vi.mock('@/lib/dados/limite', () => ({ limitador: () => limite }));
// Spec 0030: o registro do acesso usa a conexão direta; aqui, um repositório que guarda o que recebeu.
const acessos = { registrados: [] as unknown[], falhar: false };
vi.mock('@/lib/dados/acessos', () => ({
  repositorioAcessos: () => ({
    async registrar(a: unknown) {
      if (acessos.falhar) throw new Error('banco fora');
      acessos.registrados.push(a);
    },
  }),
}));

type Modulos = {
  entrar: typeof import('@/lib/casos-de-uso/autenticacao/entrar');
  recuperar: typeof import('@/lib/casos-de-uso/autenticacao/recuperar-acesso');
  senha: typeof import('@/lib/casos-de-uso/autenticacao/definir-senha');
  sessoes: typeof import('@/lib/casos-de-uso/autenticacao/encerrar-sessoes');
  fator: typeof import('@/lib/casos-de-uso/autenticacao/verificar-segundo-fator');
  cadastro: typeof import('@/lib/casos-de-uso/autenticacao/cadastrar-segundo-fator');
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
    cadastro: await import('@/lib/casos-de-uso/autenticacao/cadastrar-segundo-fator'),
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
      [{ p_acao: 'login', p_ip: null, p_id_correlacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003' }],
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

describe('confirmar o link de recuperação (RF-E08, CT-E04; revisão da 0018, achados 3 a 5)', () => {
  const link = (l: Partial<{ codigo: string | null; tokenHash: string | null; tipo: string | null }>) => ({ codigo: null, tokenHash: null, tipo: null, ...l });
  const AGORA = 2_000_000_000;
  /** Claims da sessão que a troca grava: `recovery` no `amr`, com o horário dado. */
  const deRecuperacao = (quando: number | null = AGORA - 5) => ({
    sub: USUARIO, aal: 'aal1', amr: quando === null ? ['recovery'] : [{ method: 'recovery', timestamp: quando }],
  });

  test('token_hash de recuperação: verifyOtp; código do fluxo de recuperação: exchangeCodeForSession', async () => {
    expect(await m.confirmar.confirmarAcesso(contexto({ claims: deRecuperacao() }), link({ tokenHash: 'abc123', tipo: 'recovery' }), AGORA)).toEqual({ ok: true, destino: 'redefinir-senha' });
    expect(chamadasDe(cliente, 'verifyOtp')).toEqual([[{ token_hash: 'abc123', type: 'recovery' }]]);
    expect(chamadasDe(cliente, 'signOut')).toHaveLength(0);
    expect(await m.confirmar.confirmarAcesso(contexto({ claims: deRecuperacao() }), link({ codigo: 'c0d1g0-x_y.z' }), AGORA)).toEqual({ ok: true, destino: 'redefinir-senha' });
    expect(chamadasDe(cliente, 'exchangeCodeForSession')).toEqual([['c0d1g0-x_y.z']]);
    expect(chamadasDe(cliente, 'signOut')).toHaveLength(0);
  });

  test('código de outro fluxo PKCE (convite, link mágico, OAuth): sessão encerrada e false (achado 3)', async () => {
    for (const tipoDoFluxo of [null, 'signup', 'magiclink', 'invite', 'RECOVERY']) {
      expect(await m.confirmar.confirmarAcesso(contexto({ claims: deRecuperacao(), tipoDoFluxo }), link({ codigo: 'c' }), AGORA), String(tipoDoFluxo)).toEqual({ ok: false, tipo: 'recovery' });
      expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
    }
    expect(saidaDeLog.join('\n')).toContain('outro_fluxo');
  });

  test('sessão sem recovery recente no amr assinado: encerrada e false (achado 5)', async () => {
    for (const claims of [
      { sub: USUARIO, aal: 'aal1', amr: [{ method: 'password', timestamp: AGORA }] },
      deRecuperacao(null),
      deRecuperacao(AGORA - 15 * 60 - 1),
      deRecuperacao(AGORA + 61),
      null,
    ]) {
      expect(await m.confirmar.confirmarAcesso(contexto({ claims }), link({ tokenHash: 'abc123', tipo: 'recovery' }), AGORA)).toEqual({ ok: false, tipo: 'recovery' });
      expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
    }
    expect((await m.confirmar.confirmarAcesso(contexto({ claims: null, erros: { signOut: 'x' } }), link({ codigo: 'c' }), AGORA)).ok).toBe(false);
    expect(saidaDeLog.join('\n')).toContain('sessao_nao_encerrada');
  });

  test('tipo diferente, valor fora do formato, nada no link ou recusa do Auth: false, sem mensagem do Auth', async () => {
    for (const l of [
      link({ tokenHash: 'abc123', tipo: 'magiclink' }),
      link({ tokenHash: 'abc123' }),
      link({ codigo: 'com espaço' }),
      link({ codigo: 'x'.repeat(513) }),
      link({ tokenHash: 'abc123', codigo: 'c', tipo: null }),
      link({}),
    ]) {
      expect(m.confirmar.linkTemFormato(l)).toBe(false);
      expect((await m.confirmar.confirmarAcesso(contexto(), l, AGORA)).ok).toBe(false);
      expect(chamadasDe(cliente, 'verifyOtp')).toHaveLength(0);
      expect(chamadasDe(cliente, 'exchangeCodeForSession')).toHaveLength(0);
    }
    expect(m.confirmar.linkTemFormato(link({ codigo: 'c' }))).toBe(true);
    expect((await m.confirmar.confirmarAcesso(contexto({ erros: { verifyOtp: 'otp_expired' } }), link({ tokenHash: 'abc123', tipo: 'recovery' }), AGORA)).ok).toBe(false);
    expect((await m.confirmar.confirmarAcesso(contexto({ erros: { exchangeCodeForSession: 'flow_state_not_found' } }), link({ codigo: 'c' }), AGORA)).ok).toBe(false);
    expect(saidaDeLog.join('\n')).toContain('flow_state_not_found');
    expect(saidaDeLog.join('\n')).not.toContain('mensagem interna do Auth');
  });

  test('a ação do botão Continuar manda para criar a senha, ou para a recuperação com o aviso (achado 4)', async () => {
    cliente = criarClienteFalso({ claims: deRecuperacao(Math.floor(Date.now() / 1000)) });
    expect(await interrupcaoDe(m.acoes.confirmarAcesso(formulario({ token_hash: 'abc123', type: 'recovery' })))).toMatchObject({ tipo: 'redirect', destino: '/redefinir-senha' });
    cliente = criarClienteFalso({ claims: deRecuperacao(Math.floor(Date.now() / 1000)) });
    expect(await interrupcaoDe(m.acoes.confirmarAcesso(formulario({ type: 'recovery' })))).toMatchObject({ tipo: 'redirect', destino: '/recuperar-acesso?link=invalido' });
    expect(chamadasDe(cliente, 'verifyOtp')).toHaveLength(0);
  });

  test('o GET da página não chama o Auth: link malformado vai ao aviso, o bom desenha o botão (achado 4)', async () => {
    const { default: Pagina } = await import('@/app/(acesso)/confirmar-acesso/page');
    const abrir = (busca: Record<string, string | string[]>) => Pagina({ searchParams: Promise.resolve(busca) });
    /** Textos da árvore de elementos (sem renderizar os componentes). */
    const textos = (no: unknown): string => {
      if (typeof no === 'string') return no;
      if (Array.isArray(no)) return no.map(textos).join(' ');
      const props = (no as { props?: { children?: unknown } } | null)?.props;
      return props ? textos(props.children) : '';
    };
    cliente = criarClienteFalso({ claims: null });
    expect(await interrupcaoDe(abrir({ type: 'recovery' }))).toMatchObject({ tipo: 'redirect', destino: '/recuperar-acesso?link=invalido' });
    expect(await interrupcaoDe(abrir({ code: ['a', 'b'] }))).toMatchObject({ destino: '/recuperar-acesso?link=invalido' });
    const semSessao = textos(await abrir({ token_hash: 'abc123', type: 'recovery' }));
    expect(semSessao).toContain('Continuar');
    expect(semSessao).not.toContain('já está conectado');
    cliente = criarClienteFalso();
    expect(textos(await abrir({ code: 'c0d1g0' }))).toContain('Este navegador já está conectado a uma conta');
    expect(chamadasDe(cliente, 'verifyOtp')).toHaveLength(0);
    expect(chamadasDe(cliente, 'exchangeCodeForSession')).toHaveLength(0);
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

  test('CT-J11 um IP pede para 200 contas, três vezes cada: só as que couberam no IP têm o e-mail contado (spec 0022, RF-J11)', async () => {
    const c = contexto();
    for (let volta = 0; volta < 3; volta++) {
      for (let i = 0; i < 200; i++) expect(await m.recuperar.recuperarAcesso(c, { email: `p${i}@exemplo.com.br` }, destino)).toEqual(neutra);
    }
    expect(limite.contagem.get('recuperar_ip:203.0.113.7')).toBe(600);
    expect(chamadasDe(cliente, 'resetPasswordForEmail')).toHaveLength(20);
    const contados = [...limite.contagem.keys()].filter((k) => k.startsWith('recuperar:'));
    expect(contados).toHaveLength(20);
    for (let i = 0; i < 20; i++) expect(limite.contagem.get(`recuperar:p${i}@exemplo.com.br`)).toBe(1);
    expect(limite.contagem.has('recuperar:p20@exemplo.com.br')).toBe(false);
    expect(saidaDeLog.join('\n')).toContain('limite_ip');
    // A conta além do teto do IP não ficou bloqueada: de outro IP, o link sai.
    expect(await m.recuperar.recuperarAcesso({ ...c, ip: '198.51.100.9' }, { email: 'p199@exemplo.com.br' }, destino)).toEqual(neutra);
    expect(chamadasDe(cliente, 'resetPasswordForEmail')).toHaveLength(21);
    expect(chamadasDe(cliente, 'resetPasswordForEmail')[20]).toEqual(['p199@exemplo.com.br', { redirectTo: destino }]);
  });

  test('CT-J02 IPv6 pelo /64; sem IP, só o limite por e-mail, nenhum balde comum, e o log (spec 0022, RF-J04)', async () => {
    await m.recuperar.recuperarAcesso({ ...contexto(), ip: '2001:db8:0:1::a' }, { email: 'p1@exemplo.com.br' }, destino);
    await m.recuperar.recuperarAcesso({ ...contexto(), ip: '2001:DB8:0:1:ffff::b' }, { email: 'p2@exemplo.com.br' }, destino);
    expect(limite.contagem.get('recuperar_ip:2001:db8:0:1::/64')).toBe(2);
    limite = criarLimiteFalso();
    for (let i = 0; i < 4; i++) {
      expect(await m.recuperar.recuperarAcesso({ ...contexto(), ip: null }, { email: 'ana@exemplo.com.br' }, destino)).toEqual(neutra);
    }
    expect([...limite.contagem.keys()]).toEqual(['recuperar:ana@exemplo.com.br']);
    expect(chamadasDe(cliente, 'resetPasswordForEmail')).toHaveLength(0);
    expect(saidaDeLog.join('\n')).toContain('autenticacao.ip_desconhecido');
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
      { p_motivo: 'convite', p_ip: null, p_id_correlacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003' },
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
      campos: { senha: MENSAGENS.senhaLonga },
    });
    // Achado 11: o teto é de 72 bytes UTF-8, não de 72 letras.
    expect(await m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: 'ã'.repeat(37), confirmacao: 'ã'.repeat(37) }))).toMatchObject({
      mensagem: MENSAGENS.senhaLonga,
    });
    expect(await interrupcaoDe(m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: 'ã'.repeat(36), confirmacao: 'ã'.repeat(36) })))).toMatchObject({ tipo: 'redirect' });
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

  test('redefinir senha: só a sessão do link de recuperação recente (amr recovery há até 15 min); outra recebe 403 (CT-A22, achado 5)', async () => {
    const agora = Math.floor(Date.now() / 1000);
    for (const amr of [
      [{ method: 'password', timestamp: agora }],
      [{ method: 'recovery', timestamp: 1 }],
      [{ method: 'recovery', timestamp: agora - 15 * 60 - 5 }],
      ['recovery'],
    ]) {
      usarSessao({}, { amr });
      expect((await interrupcaoDe(m.acoes.redefinirSenha(null, formulario({ senha: SENHA, confirmacao: SENHA })))).tipo, JSON.stringify(amr)).toBe('forbidden');
      expect(chamadasDe(cliente, 'updateUser')).toHaveLength(0);
    }

    usarSessao({}, { amr: [{ method: 'password', timestamp: 1 }, { method: 'recovery', timestamp: agora - 60 }] });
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

describe('registro do acesso (spec 0030, RF-CP26, CT-CP10)', () => {
  const SESSAO = '11111111-2222-4333-8444-555555555555';
  const claims = { sub: USUARIO, aal: 'aal1', amr: [], session_id: SESSAO };
  const entrada = { email: 'ana' + '@exemplo.invalid', senha: 'qualquer-coisa-12' }; // scan-secrets:allow (senha fictícia do teste)

  test('login certo grava navegador, sistema e rede truncada da sessão do token', async () => {
    acessos.registrados.length = 0;
    const c = { ...contexto({ claims }), ip: '203.0.113.9', agente: 'Mozilla/5.0 (X11; Linux) Gecko Firefox/130.0' }; // scan-secrets:allow (faixa de documentação)
    expect(await m.entrar.entrar(c, entrada)).toEqual({ ok: true });
    expect(acessos.registrados).toEqual([{ usuarioId: USUARIO, sessaoId: SESSAO, navegador: 'Firefox', sistema: 'Linux', rede: '203.0.113.0/24' }]); // scan-secrets:allow (faixa de documentação)
  });

  test('falha do registro não impede o login e não leva dado pessoal ao log; login errado não registra', async () => {
    acessos.registrados.length = 0;
    acessos.falhar = true;
    saidaDeLog.length = 0;
    const c = { ...contexto({ claims }), ip: '203.0.113.9', agente: 'x' }; // scan-secrets:allow (faixa de documentação)
    expect(await m.entrar.entrar(c, entrada)).toEqual({ ok: true });
    acessos.falhar = false;
    expect(saidaDeLog.join()).toContain('autenticacao.acesso_nao_registrado');
    expect(saidaDeLog.join()).not.toContain('203.0.113'); // scan-secrets:allow (faixa de documentação)
    await m.entrar.entrar(contexto({ claims, erros: { signInWithPassword: 'invalid_credentials' } }), entrada);
    expect(acessos.registrados).toEqual([]);
  });

  test('token sem session_id: nada é gravado', async () => {
    acessos.registrados.length = 0;
    expect(await m.entrar.entrar(contexto({ claims: { sub: USUARIO, aal: 'aal1' } }), entrada)).toEqual({ ok: true });
    expect(acessos.registrados).toEqual([]);
  });
});

describe('dois aplicativos (spec 0030, E2, CT-CP09)', () => {
  const dois = ['antigo', 'novo'].map((id, i) => ({ id, factor_type: 'totp', status: 'verified', created_at: `2026-12-0${i + 1}T00:00:00Z` }));

  test('tenta do mais novo ao mais antigo e conta uma tentativa por fator', async () => {
    const c = contexto({ todos: dois, erros: { challengeAndVerify: 'mfa_verification_failed' } });
    expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '000000' })).toEqual({ ok: false, mensagem: MENSAGENS.codigoInvalido });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toEqual([[{ factorId: 'novo', code: '000000' }], [{ factorId: 'antigo', code: '000000' }]]);
    expect(limite.contagem.get(`segundo_fator:${USUARIO}`)).toBe(2);
    expect(limite.contagem.get(`segundo_fator_dia:${USUARIO}`)).toBe(2);
  });

  test('o primeiro que aceita encerra; erro que não é de código para o laço (G0030-18)', async () => {
    expect(await m.fator.verificarSegundoFator(contexto({ todos: dois }), USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toEqual([[{ factorId: 'novo', code: '123456' }]]);
    const c = contexto({ todos: dois, erros: { challengeAndVerify: 'over_request_rate_limit' } });
    expect((await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '123456' })).ok).toBe(false);
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(1);
  });

  test('o limite que barra para o laço; no máximo três fatores', async () => {
    limite.contagem.set(`segundo_fator:${USUARIO}`, 9);
    const c = contexto({ todos: dois, erros: { challengeAndVerify: 'mfa_verification_failed' } });
    expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '000000' })).toMatchObject({ mensagem: MENSAGENS.muitosCodigos });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(1);
    limite.contagem.clear();
    const quatro = [1, 2, 3, 4].map((n) => ({ id: `f${n}`, factor_type: 'totp', status: 'verified', created_at: `2026-12-0${n}T00:00:00Z` }));
    await m.fator.verificarSegundoFator(contexto({ todos: quatro, erros: { challengeAndVerify: 'mfa_verification_failed' } }), USUARIO, { codigo: '000000' });
    expect(chamadasDe(cliente, 'challengeAndVerify').map(([p]) => (p as { factorId: string }).factorId)).toEqual(['f4', 'f3', 'f2']);
  });

  test('lista que falha não confere nada', async () => {
    const c = contexto({ erros: { listFactors: 'x' } });
    expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '123456' })).toEqual({ ok: false, mensagem: MENSAGENS.segundoFatorIndisponivel });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(0);
  });
});

describe('verificar o segundo fator (RN-504, RF-347)', () => {
  test('código certo: ok; errado: mensagem; sem fator: mensagem própria (CT-A24)', async () => {
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toEqual([[{ factorId: 'f1', code: '123456' }]]);
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }], erros: { challengeAndVerify: 'mfa_verification_failed' } }), USUARIO, { codigo: '000000' })).toEqual({
      ok: false,
      mensagem: MENSAGENS.codigoInvalido,
    });
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [] }), USUARIO, { codigo: '123456' })).toEqual({ ok: false, mensagem: MENSAGENS.semFatorCadastrado });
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

// ---------------------------------------------------------------------
// Spec 0019: convite, cadastro do segundo fator e limites de entrada
// ---------------------------------------------------------------------

/** Elementos da árvore (sem renderizar componentes), para achar um pelo tipo. */
function elementos(no: unknown): { type: unknown; props: Record<string, unknown> }[] {
  if (Array.isArray(no)) return no.flatMap(elementos);
  const el = no as { type?: unknown; props?: Record<string, unknown> } | null;
  if (!el || typeof el !== 'object' || !el.props) return [];
  return [el as { type: unknown; props: Record<string, unknown> }, ...elementos(el.props.children), ...elementos(el.props.acao)];
}
function nomeDoTipo(t: unknown): string {
  return typeof t === 'function' ? t.name : String(t);
}
function textos(no: unknown): string {
  if (typeof no === 'string') return no;
  if (Array.isArray(no)) return no.map(textos).join(' ');
  const props = (no as { props?: Record<string, unknown> } | null)?.props;
  return props ? [props.children, props.titulo, props.texto, props.acao].map(textos).join(' ') : '';
}

const agoraS = () => Math.floor(Date.now() / 1000);
const deConvite = (quando = agoraS() - 5) => ({ aal: 'aal1', amr: [{ method: 'invite', timestamp: quando }] });
const CONVIDADA = { troca_de_senha_pendente: true, origem: 'convite' } as const;

describe('link do convite em /confirmar-acesso (spec 0019, RF-G01 a RF-G03, CT-G01)', () => {
  const link = (l: Partial<{ codigo: string | null; tokenHash: string | null; tipo: string | null }>) => ({ codigo: null, tokenHash: null, tipo: null, ...l });
  const AGORA = 2_000_000_000;
  const claimsDe = (metodo: string, quando = AGORA - 5) => ({ sub: USUARIO, aal: 'aal1', amr: [{ method: metodo, timestamp: quando }] });

  test('convite pendente: verifyOtp com type=invite e destino no aceite', async () => {
    const r = await m.confirmar.confirmarAcesso(contexto({ claims: claimsDe('invite'), linha: CONVIDADA }), link({ tokenHash: 'abc123', tipo: 'invite' }), AGORA);
    expect(r).toEqual({ ok: true, destino: 'aceitar-convite' });
    expect(chamadasDe(cliente, 'verifyOtp')).toEqual([[{ token_hash: 'abc123', type: 'invite' }]]);
    expect(chamadasDe(cliente, 'signOut')).toHaveLength(0);
  });

  test('o destino vem da conta, não do link: convidado pendente pelo link de senha vai ao aceite', async () => {
    expect(await m.confirmar.confirmarAcesso(contexto({ claims: claimsDe('recovery'), linha: { troca_de_senha_pendente: true, origem: 'seed' } }), link({ tokenHash: 'abc123', tipo: 'recovery' }), AGORA))
      .toEqual({ ok: true, destino: 'aceitar-convite' });
    // Pendente de origem manual (senha provisória) pelo link de senha: redefinição; pelo link de convite: recusado.
    expect(await m.confirmar.confirmarAcesso(contexto({ claims: claimsDe('recovery'), linha: { troca_de_senha_pendente: true, origem: 'manual' } }), link({ tokenHash: 'abc123', tipo: 'recovery' }), AGORA))
      .toEqual({ ok: true, destino: 'redefinir-senha' });
  });

  test('link de convite para conta que já aceitou, inativa ou sem perfil: sessão encerrada e recusa do tipo convite', async () => {
    for (const linha of [{ troca_de_senha_pendente: false, origem: 'convite' }, { ...CONVIDADA, ativo: false }, null, { troca_de_senha_pendente: true, origem: 'manual' }]) {
      expect(await m.confirmar.confirmarAcesso(contexto({ claims: claimsDe('invite'), linha }), link({ tokenHash: 'abc123', tipo: 'invite' }), AGORA), JSON.stringify(linha))
        .toEqual({ ok: false, tipo: 'invite' });
      expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
    }
    expect(saidaDeLog.join('\n')).toContain('sem_destino');
  });

  test('sem o método invite (ou recovery) recente no amr: recusa (falha fechada, PEND-212 proposta)', async () => {
    for (const claims of [claimsDe('otp'), claimsDe('password'), claimsDe('invite', AGORA - 15 * 60 - 1), { sub: USUARIO, aal: 'aal1', amr: ['invite'] }]) {
      expect(await m.confirmar.confirmarAcesso(contexto({ claims, linha: CONVIDADA }), link({ tokenHash: 'abc123', tipo: 'invite' }), AGORA)).toEqual({ ok: false, tipo: 'invite' });
      expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
    }
  });

  test('autorização ilegível depois da troca: recusa, com o erro no log', async () => {
    const c = contexto({ claims: claimsDe('invite'), rpcs: { minha_autorizacao: { data: null, error: { message: 'x' } } } });
    expect(await m.confirmar.confirmarAcesso(c, link({ tokenHash: 'abc123', tipo: 'invite' }), AGORA)).toEqual({ ok: false, tipo: 'invite' });
    expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
  });

  test('o tipo declarado: invite só com token_hash; o code é sempre de senha', () => {
    expect(m.confirmar.tipoDeclarado(link({ tokenHash: 'a', tipo: 'invite' }))).toBe('invite');
    expect(m.confirmar.tipoDeclarado(link({ codigo: 'c', tipo: 'invite' }))).toBe('recovery');
    expect(m.confirmar.tipoDeclarado(link({ tipo: 'outro' }))).toBe('recovery');
  });

  test('ação: convite aceito vai ao aceite; recusado vai ao aviso do convite, não ao da senha', async () => {
    cliente = criarClienteFalso({ claims: { sub: USUARIO, ...deConvite() }, linha: CONVIDADA });
    expect(await interrupcaoDe(m.acoes.confirmarAcesso(formulario({ token_hash: 'abc123', type: 'invite' })))).toMatchObject({ destino: '/aceitar-convite' });
    cliente = criarClienteFalso({ claims: { sub: USUARIO, ...deConvite() }, linha: CONVIDADA, erros: { verifyOtp: 'otp_expired' } });
    expect(await interrupcaoDe(m.acoes.confirmarAcesso(formulario({ token_hash: 'abc123', type: 'invite' })))).toMatchObject({ destino: '/aceitar-convite?convite=invalido' });
  });

  test('página: convite malformado vai ao aviso do convite; o bom desenha "Aceitar o convite" e leva o type', async () => {
    const { default: Pagina } = await import('@/app/(acesso)/confirmar-acesso/page');
    const abrir = (busca: Record<string, string>) => Pagina({ searchParams: Promise.resolve(busca) });
    cliente = criarClienteFalso({ claims: null });
    expect(await interrupcaoDe(abrir({ token_hash: 'com espaço', type: 'invite' }))).toMatchObject({ destino: '/aceitar-convite?convite=invalido' });
    const arvore = await abrir({ token_hash: 'abc123', type: 'invite' });
    expect(textos(arvore)).toContain('Aceitar o convite');
    expect(elementos(arvore).some((e) => e.type === 'input' && e.props.name === 'type' && e.props.value === 'invite')).toBe(true);
  });
});

describe('aceitar o convite (spec 0019, RF-G04 a RF-G07, CT-G02)', () => {
  const RPCS = { registrar_aceite_da_politica: { data: true, error: null }, concluir_definicao_de_senha: { data: true, error: null } };
  const valido = (extra: Record<string, string> = {}) => formulario({ senha: SENHA, confirmacao: SENHA, politica: 'sim', ...extra });

  test('barreiras: sem a troca pendente, conta de outra origem ou sem link recente: 403 sem gravar nada', async () => {
    for (const [linha, claims] of [
      [{ troca_de_senha_pendente: false, origem: 'convite' }, deConvite()],
      [{ troca_de_senha_pendente: true, origem: 'manual' }, deConvite()],
      [CONVIDADA, { aal: 'aal1', amr: [{ method: 'password', timestamp: agoraS() }] }],
      [CONVIDADA, deConvite(agoraS() - 15 * 60 - 5)],
    ] as const) {
      usarSessao(linha, claims, RPCS);
      expect((await interrupcaoDe(m.acoes.aceitarConvite(null, valido()))).tipo, JSON.stringify([linha, claims])).toBe('forbidden');
      expect(chamadasDe(cliente, 'updateUser')).toHaveLength(0);
      expect(chamadasDe(cliente, 'rpc:registrar_aceite_da_politica')).toHaveLength(0);
    }
  });

  test('achado 1: conta de convite ou seed pendente não define senha por /trocar-senha nem /redefinir-senha; vai ao aceite', async () => {
    const { default: Trocar } = await import('@/app/(acesso)/trocar-senha/page');
    const { default: Redefinir } = await import('@/app/(acesso)/redefinir-senha/page');
    const recuperacao = { aal: 'aal1', amr: [{ method: 'recovery', timestamp: agoraS() - 30 }] };
    for (const origem of ['convite', 'seed'] as const) {
      // A sonda da Letícia: sessão do link do convite (recente, de 20 minutos ou antiga) e a do link de senha.
      for (const claims of [deConvite(), deConvite(agoraS() - 20 * 60), deConvite(agoraS() - 30 * 86_400), recuperacao]) {
        const nome = JSON.stringify([origem, claims]);
        usarSessao({ troca_de_senha_pendente: true, origem }, claims);
        expect(await interrupcaoDe(Trocar({ searchParams: Promise.resolve({}) })), nome).toMatchObject({ tipo: 'redirect', destino: '/aceitar-convite' });
        expect(await interrupcaoDe(Redefinir()), nome).toMatchObject({ tipo: 'redirect', destino: '/aceitar-convite' });
        expect(await interrupcaoDe(m.acoes.trocarSenhaNoPrimeiroAcesso(null, formulario({ senha: SENHA, confirmacao: SENHA }))), nome)
          .toMatchObject({ tipo: 'redirect', destino: '/aceitar-convite' });
        expect(await interrupcaoDe(m.acoes.redefinirSenha(null, formulario({ senha: SENHA, confirmacao: SENHA }))), nome)
          .toMatchObject({ tipo: 'redirect', destino: '/aceitar-convite' });
        expect(chamadasDe(cliente, 'updateUser'), nome).toHaveLength(0);
        expect(chamadasDe(cliente, 'rpc:concluir_definicao_de_senha'), nome).toHaveLength(0);
      }
    }
    // Sem a troca pendente (convite já aceito), a recuperação de senha segue normal.
    usarSessao({ troca_de_senha_pendente: false, origem: 'convite' }, recuperacao);
    expect(await interrupcaoDe(m.acoes.redefinirSenha(null, formulario({ senha: SENHA, confirmacao: SENHA })))).toMatchObject({ destino: '/' });
    expect(chamadasDe(cliente, 'updateUser')).toHaveLength(1);
  });

  test('sem a caixa da política: erro no campo, sem gravar a senha nem o aceite', async () => {
    usarSessao(CONVIDADA, deConvite(), RPCS);
    expect(await m.acoes.aceitarConvite(null, formulario({ senha: SENHA, confirmacao: SENHA }))).toMatchObject({ ok: false, campos: { politica: MENSAGENS.politicaObrigatoria } });
    expect(await m.acoes.aceitarConvite(null, valido({ politica: 'nao' }))).toMatchObject({ campos: { politica: MENSAGENS.politicaObrigatoria } });
    expect(chamadasDe(cliente, 'updateUser')).toHaveLength(0);
    expect(chamadasDe(cliente, 'rpc:registrar_aceite_da_politica')).toHaveLength(0);
  });

  test('o aceite é gravado antes da senha; sem o registro, a senha não é gravada', async () => {
    usarSessao(CONVIDADA, deConvite(), RPCS);
    expect(await interrupcaoDe(m.acoes.aceitarConvite(null, valido()))).toMatchObject({ tipo: 'redirect', destino: '/' });
    const ordem = cliente.chamadas.map((c) => c.metodo).filter((x) => x === 'updateUser' || x.startsWith('rpc:registrar_aceite') || x.startsWith('rpc:concluir'));
    expect(ordem).toEqual(['rpc:registrar_aceite_da_politica', 'updateUser', 'rpc:concluir_definicao_de_senha']);
    expect(chamadasDe(cliente, 'rpc:registrar_aceite_da_politica')[0]).toEqual([{ p_ip: null, p_id_correlacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000002' }]);
    // Achado 8: o IP de quem chama não vai ao aceite (o banco grava nulo; o parâmetro fica por R10).
    expect(chamadasDe(cliente, 'rpc:concluir_definicao_de_senha')[0]).toEqual([expect.objectContaining({ p_motivo: 'convite' })]);

    for (const resposta of [{ data: false, error: null }, { data: null, error: { message: 'interno' } }]) {
      usarSessao(CONVIDADA, deConvite(), { ...RPCS, registrar_aceite_da_politica: resposta });
      expect(await m.acoes.aceitarConvite(null, valido())).toEqual({ ok: false, mensagem: MENSAGENS.aceiteNaoRegistrado, campos: { politica: MENSAGENS.aceiteNaoRegistrado } });
      expect(chamadasDe(cliente, 'updateUser')).toHaveLength(0);
    }
    expect(saidaDeLog.join('\n')).not.toContain('interno');
  });

  test('destino: a volta conferida; com a caixa do segundo fator, o cadastro levando a volta; o primeiro administrador vai ao início (P-263)', async () => {
    usarSessao(CONVIDADA, deConvite(), RPCS);
    expect(await interrupcaoDe(m.acoes.aceitarConvite(null, valido({ voltar: '/portais/ti' })))).toMatchObject({ destino: '/portais/ti' });
    usarSessao({ ...CONVIDADA, origem: 'seed', papeis: ['solicitante', 'administrador'], mfa_exigido: true }, deConvite(), RPCS);
    expect(await interrupcaoDe(m.acoes.aceitarConvite(null, valido({ segundoFator: 'sim', voltar: '/portais/ti' }))))
      .toMatchObject({ destino: '/configurar-segundo-fator?voltar=%2Fportais%2Fti' });
    usarSessao({ ...CONVIDADA, origem: 'seed', papeis: ['solicitante', 'administrador'] }, deConvite(), RPCS);
    expect(await interrupcaoDe(m.acoes.aceitarConvite(null, valido()))).toMatchObject({ destino: '/' });
  });

  test('a sessão do link de senha também aceita o convite (o convidado que pediu "Esqueci minha senha")', async () => {
    usarSessao(CONVIDADA, { aal: 'aal1', amr: [{ method: 'recovery', timestamp: agoraS() - 30 }] }, RPCS);
    expect(await interrupcaoDe(m.acoes.aceitarConvite(null, valido()))).toMatchObject({ tipo: 'redirect', destino: '/' });
  });

  test('página: TELA-005 com o convite lido; TELA-006 para o primeiro administrador; aviso de convite inválido', async () => {
    const { default: Pagina } = await import('@/app/(acesso)/aceitar-convite/page');
    const abrir = (busca: Record<string, string> = {}) => Pagina({ searchParams: Promise.resolve(busca) });
    const convite = (primeiro: boolean, convidadoPor: string | null = 'Marcos Oliveira', instalacao: string | null = 'Central de TI da Aurora Alimentos') => ({
      ler_meu_convite: { data: [{ nome: 'Letícia Souza', email: 'leticia@exemplo.com.br', instalacao, convidado_por: convidadoPor, primeiro_administrador: primeiro }], error: null },
    });

    cliente = criarClienteFalso({ claims: null });
    expect(nomeDoTipo((await abrir({ convite: 'invalido' })).type)).toBe('ConviteInvalido');

    usarSessao(CONVIDADA, deConvite(), convite(false));
    const t005 = await abrir({ voltar: '/portais/ti' });
    expect(textos(t005)).toContain('Boas-vindas, Letícia');
    expect(textos(t005)).toContain('Marcos Oliveira convidou você para a Central de TI da Aurora Alimentos.');
    const form = elementos(t005).find((e) => nomeDoTipo(e.type) === 'FormularioAceitarConvite');
    expect(form?.props).toMatchObject({ email: 'leticia@exemplo.com.br', primeiroAdministrador: false, voltar: '/portais/ti' });

    usarSessao(CONVIDADA, deConvite(), convite(false, null, null));
    expect(textos(await abrir())).toContain('Você recebeu um convite para o FeedSM.');

    usarSessao({ ...CONVIDADA, origem: 'seed' }, deConvite(), convite(true, null));
    const t006 = await abrir();
    expect(textos(t006)).toContain('Configure o acesso de administrador');
    expect(elementos(t006).find((e) => nomeDoTipo(e.type) === 'FormularioAceitarConvite')?.props.primeiroAdministrador).toBe(true);

    // Link vencido, convite que não se lê: o aviso.
    usarSessao(CONVIDADA, deConvite(agoraS() - 3600), convite(false));
    expect(nomeDoTipo((await abrir()).type)).toBe('ConviteInvalido');
    usarSessao(CONVIDADA, deConvite(), { ler_meu_convite: { data: [], error: null } });
    expect(nomeDoTipo((await abrir()).type)).toBe('ConviteInvalido');
    // Sem a troca pendente, segue; pendente de outra origem, a TELA-008.
    usarSessao({ troca_de_senha_pendente: false, origem: 'convite' }, deConvite());
    expect(await interrupcaoDe(abrir({ voltar: '/portais/ti' }))).toMatchObject({ destino: '/portais/ti' });
    usarSessao({ troca_de_senha_pendente: true, origem: 'manual' }, deConvite());
    expect(await interrupcaoDe(abrir())).toMatchObject({ destino: '/trocar-senha' });
  });

  test('leitura do convite: formato estrito, uma linha no máximo', async () => {
    const ler = (data: unknown) => m.dados.criarAcessoDados(criarClienteFalso({ rpcs: { ler_meu_convite: { data, error: null } } })).autenticacao.lerMeuConvite();
    await expect(ler([{ nome: 'a', email: 'b', instalacao: null, convidado_por: null, primeiro_administrador: false, extra: 1 }])).rejects.toThrow();
    await expect(ler([1, 2])).rejects.toThrow();
    await expect(m.dados.criarAcessoDados(criarClienteFalso({ rpcs: { ler_meu_convite: { data: null, error: { message: 'x' } } } })).autenticacao.lerMeuConvite()).rejects.toThrow();
    expect(await ler([])).toBeNull();
  });
});

describe('cadastro do segundo fator (spec 0019, RF-G08 a RF-G11, CT-G03)', () => {
  const NAO_VERIFICADO = (id: string, criado: string) => ({ id, factor_type: 'totp', status: 'unverified', created_at: criado });
  const VERIFICADO = { id: 'f-ok', factor_type: 'totp', status: 'verified', created_at: '2026-12-01T00:00:00Z' };
  const AGORA = new Date('2026-12-11T12:00:00Z');

  test('GET só lê: nenhum cadastro nem remoção; com fator verificado sai; lista em falha é erro (achado 4)', async () => {
    expect(await m.cadastro.prepararCadastro(contexto({ todos: [NAO_VERIFICADO('velho', '2026-12-10T00:00:00Z')] }))).toEqual({ tipo: 'comecar' });
    expect(await m.cadastro.prepararCadastro(contexto({ todos: [VERIFICADO] }))).toEqual({ tipo: 'ja_tem_fator' });
    for (const config of [{ erros: { listFactors: 'x' } }, { todos: null }] as const) {
      expect(await m.cadastro.prepararCadastro(contexto(config))).toEqual({ tipo: 'indisponivel' });
    }
    expect(chamadasDe(cliente, 'enroll')).toHaveLength(0);
    expect(chamadasDe(cliente, 'unenroll')).toHaveLength(0);
  });

  test('"Começar" (POST): remove os não verificados e cadastra com nome único; QR recodificado e a chave', async () => {
    const r = await m.cadastro.iniciarCadastro(contexto({ todos: [NAO_VERIFICADO('velho', '2026-12-10T00:00:00Z')] }), AGORA);
    expect(chamadasDe(cliente, 'unenroll')).toEqual([[{ factorId: 'velho' }]]);
    expect(chamadasDe(cliente, 'enroll')).toEqual([[{ factorType: 'totp', friendlyName: 'Autenticador 2026-12-11T12:00:00.000Z', issuer: 'FeedSM' }]]);
    expect(r).toEqual({ tipo: 'cadastro', qr: `data:image/svg+xml;charset=utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>')}`, chave: CADASTRO_FALSO.totp.secret });
    expect(saidaDeLog.join('\n')).not.toContain(CADASTRO_FALSO.totp.secret);
  });

  test('barreira: com fator verificado não cadastra outro; lista em falha não cadastra (falha fechada)', async () => {
    expect(await m.cadastro.iniciarCadastro(contexto({ todos: [VERIFICADO, NAO_VERIFICADO('n', '2026-12-10T00:00:00Z')] }), AGORA)).toEqual({ tipo: 'ja_tem_fator' });
    expect(chamadasDe(cliente, 'enroll')).toHaveLength(0);
    expect(chamadasDe(cliente, 'unenroll')).toHaveLength(0);
    for (const config of [{ erros: { listFactors: 'x' } }, { todos: null }] as const) {
      expect(await m.cadastro.iniciarCadastro(contexto(config), AGORA)).toEqual({ tipo: 'indisponivel' });
      expect(chamadasDe(cliente, 'enroll')).toHaveLength(0);
    }
  });

  test('cadastro recusado, QR ou chave fora do formato: indisponível; remoção que falha só vai ao log', async () => {
    expect(await m.cadastro.iniciarCadastro(contexto({ erros: { enroll: 'mfa_factor_name_conflict' } }), AGORA)).toEqual({ tipo: 'indisponivel' });
    for (const cadastro of [
      null,
      { id: 'x', totp: { qr_code: '<svg/>', secret: CADASTRO_FALSO.totp.secret } },
      { id: 'x', totp: { qr_code: 'data:image/svg+xml;utf-8,<script>1</script>', secret: CADASTRO_FALSO.totp.secret } },
      { id: 'x', totp: { qr_code: CADASTRO_FALSO.totp.qr_code, secret: 'minúscula e curta' } }, // scan-secrets:allow (chave inválida de teste)
    ]) {
      expect(await m.cadastro.iniciarCadastro(contexto({ cadastro }), AGORA)).toEqual({ tipo: 'indisponivel' });
    }
    const r = await m.cadastro.iniciarCadastro(contexto({ todos: [NAO_VERIFICADO('n', '2026-12-10T00:00:00Z')], erros: { unenroll: 'x' } }), AGORA);
    expect(r.tipo).toBe('cadastro');
    expect(saidaDeLog.join('\n')).toContain('fator_nao_removido');
  });

  test('ação "Começar": devolve o QR; com fator verificado redireciona; falha vira o estado de erro', async () => {
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, todos: [] });
    expect(await m.acoes.comecarCadastroDoSegundoFator(null, formulario({}))).toMatchObject({ tipo: 'cadastro', chave: CADASTRO_FALSO.totp.secret });
    expect(chamadasDe(cliente, 'enroll')).toHaveLength(1);
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, todos: [VERIFICADO] });
    expect(await interrupcaoDe(m.acoes.comecarCadastroDoSegundoFator(null, formulario({ voltar: '/portais/ti' })))).toMatchObject({ destino: '/confirmar-segundo-fator?voltar=%2Fportais%2Fti' });
    cliente = criarClienteFalso({ linha: {}, claims: { sub: USUARIO, aal: 'aal2' }, todos: [VERIFICADO] });
    expect(await interrupcaoDe(m.acoes.comecarCadastroDoSegundoFator(null, formulario({ voltar: '/portais/ti' })))).toMatchObject({ destino: '/portais/ti' });
    cliente = criarClienteFalso({ linha: {}, claims: { sub: USUARIO, aal: 'aal1' }, erros: { listFactors: 'x' } });
    expect(await m.acoes.comecarCadastroDoSegundoFator(null, formulario({}))).toEqual({ tipo: 'erro', mensagem: MENSAGENS.cadastroIndisponivel });
  });

  test('sucesso grava a trilha e o aviso pelo banco; recusa ou falha do registro só vai ao log (achado 5)', async () => {
    const todos = [NAO_VERIFICADO('n', '2026-12-11T00:00:00Z')];
    expect(await m.cadastro.concluirCadastro(contexto({ todos }), USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    expect(chamadasDe(cliente, 'rpc:registrar_segundo_fator_cadastrado')).toEqual([[{ p_id_correlacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003' }]]);
    for (const resposta of [{ data: false, error: null }, { data: null, error: { message: 'interno' } }]) {
      expect(await m.cadastro.concluirCadastro(contexto({ todos, rpcs: { registrar_segundo_fator_cadastrado: resposta } }), USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    }
    expect(saidaDeLog.join('\n')).toContain('cadastro_do_fator_nao_registrado');
    // Código errado: nada é registrado.
    expect((await m.cadastro.concluirCadastro(contexto({ todos, erros: { challengeAndVerify: 'x' } }), USUARIO, { codigo: '000000' })).ok).toBe(false);
    expect(chamadasDe(cliente, 'rpc:registrar_segundo_fator_cadastrado')).toHaveLength(0);
  });

  test('conclusão: o fator é o não verificado mais novo, escolhido no servidor; sucesso zera o limite', async () => {
    limite.contagem.set(`segundo_fator:${USUARIO}`, 3);
    const c = contexto({ todos: [NAO_VERIFICADO('antigo', '2026-12-10T00:00:00Z'), NAO_VERIFICADO('novo', '2026-12-11T00:00:00Z')] });
    expect(await m.cadastro.concluirCadastro(c, USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toEqual([[{ factorId: 'novo', code: '123456' }]]);
    expect(limite.contagem.has(`segundo_fator:${USUARIO}`)).toBe(false);
  });

  test('conclusão sem fator a verificar, com fator verificado, código errado ou lista em falha', async () => {
    expect(await m.cadastro.concluirCadastro(contexto({ todos: [] }), USUARIO, { codigo: '123456' })).toMatchObject({ mensagem: MENSAGENS.cadastroDoFatorExpirou });
    expect(await m.cadastro.concluirCadastro(contexto({ todos: [VERIFICADO, NAO_VERIFICADO('n', '2026-12-11T00:00:00Z')] }), USUARIO, { codigo: '123456' }))
      .toMatchObject({ mensagem: MENSAGENS.cadastroDoFatorExpirou });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(0);
    expect(await m.cadastro.concluirCadastro(contexto({ todos: [NAO_VERIFICADO('n', '2026-12-11T00:00:00Z')], erros: { challengeAndVerify: 'mfa_verification_failed' } }), USUARIO, { codigo: '000000' }))
      .toEqual({ ok: false, mensagem: MENSAGENS.codigoInvalido, campos: { codigo: MENSAGENS.codigoInvalido } });
    expect(await m.cadastro.concluirCadastro(contexto({ erros: { listFactors: 'x' } }), USUARIO, { codigo: '123456' })).toMatchObject({ mensagem: MENSAGENS.segundoFatorIndisponivel });
  });

  test('ação: valida os 6 dígitos e vai à volta; página manda quem já tem fator à confirmação ou ao destino', async () => {
    usarSessao({ mfa_exigido: true }, { aal: 'aal1' });
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, todos: [NAO_VERIFICADO('n', '2026-12-11T00:00:00Z')] });
    expect(await m.acoes.cadastrarSegundoFator(null, formulario({ codigo: 'abc' }))).toMatchObject({ mensagem: MENSAGENS.codigoFormato });
    expect(await interrupcaoDe(m.acoes.cadastrarSegundoFator(null, formulario({ codigo: '123456', voltar: '/portais/ti' })))).toMatchObject({ destino: '/portais/ti' });

    const { default: Pagina } = await import('@/app/(acesso)/configurar-segundo-fator/page');
    const abrir = (busca: Record<string, string> = {}) => Pagina({ searchParams: Promise.resolve(busca) });
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, fatores: [{ id: 'f1' }] });
    expect(await interrupcaoDe(abrir({ voltar: '/portais/ti' }))).toMatchObject({ destino: '/confirmar-segundo-fator?voltar=%2Fportais%2Fti' });
    cliente = criarClienteFalso({ linha: {}, claims: { sub: USUARIO, aal: 'aal2' }, fatores: [{ id: 'f1' }] });
    expect(await interrupcaoDe(abrir())).toMatchObject({ destino: '/' });
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, erros: { listFactors: 'x' } });
    expect(textos(await abrir())).toContain('Não foi possível preparar o cadastro');
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, fatores: [] });
    const pagina = await abrir({ voltar: '/portais/ti' });
    expect(textos(pagina)).toContain('A sua empresa exige um segundo fator');
    expect(elementos(pagina).find((e) => nomeDoTipo(e.type) === 'CadastroDoFator')?.props).toEqual({ voltar: '/portais/ti' });
    // O GET não cadastra nem remove fator (achado 4).
    expect(chamadasDe(cliente, 'enroll')).toHaveLength(0);
    expect(chamadasDe(cliente, 'unenroll')).toHaveLength(0);
    cliente = criarClienteFalso({ linha: {}, claims: { sub: USUARIO, aal: 'aal1' }, fatores: [] });
    expect(textos(await abrir())).toContain('Proteja a sua conta com um segundo fator');
  });

  test('quem tem o segundo fator exigido e nenhum fator não fica preso na confirmação (RF-G11)', async () => {
    const { default: Pagina } = await import('@/app/(acesso)/confirmar-segundo-fator/page');
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, fatores: [] });
    expect(await interrupcaoDe(Pagina({ searchParams: Promise.resolve({ voltar: '/portais/ti' }) }))).toMatchObject({ destino: '/configurar-segundo-fator?voltar=%2Fportais%2Fti' });
  });
});

describe('limites de entrada (spec 0019, RF-G12 e RF-G13, CT-G04; PEND-197)', () => {
  test('regras: 100 falhas por IP e 10 códigos por pessoa em 15 minutos; 50 códigos por dia (revisão da 0019, achados 3 e 6)', () => {
    expect(LIMITES.loginFalhaIp).toEqual({ prefixo: 'login_falha_ip', maximo: 100, janelaSegundos: 900 });
    expect(LIMITES.segundoFator).toEqual({ prefixo: 'segundo_fator', maximo: 10, janelaSegundos: 900 });
    expect(LIMITES.segundoFatorDia).toEqual({ prefixo: 'segundo_fator_dia', maximo: 50, janelaSegundos: 86_400 });
  });

  test('login por IP: 100 falhas com e-mails diferentes bloqueiam o IP, mesmo com a senha certa, sem chamar o Auth', async () => {
    const c = contexto({ erros: { signInWithPassword: 'invalid_credentials' } }); // scan-secrets:allow (código de erro do Auth)
    for (let i = 0; i < 100; i++) expect(await m.entrar.entrar(c, { email: `p${i}@exemplo.com.br`, senha: 'x' })).toEqual({ ok: false, mensagem: MENSAGENS.credenciaisInvalidas });
    expect(limite.contagem.get('login_falha_ip:203.0.113.7')).toBe(100);
    const c2 = contexto();
    expect(await m.entrar.entrar(c2, { email: 'nova@exemplo.com.br', senha: SENHA })).toEqual({ ok: false, mensagem: MENSAGENS.muitasTentativas });
    expect(chamadasDe(cliente, 'signInWithPassword')).toHaveLength(0);
    // A barrada não grava nem gasta a vaga do e-mail.
    expect(limite.contagem.get('login_falha_ip:203.0.113.7')).toBe(100);
    expect(limite.contagem.has('login:nova@exemplo.com.br')).toBe(false);
    expect(saidaDeLog.join('\n')).toContain('limite_ip');
    // Outro IP continua entrando.
    const c3 = { ...contexto(), ip: '203.0.113.8' };
    expect(await m.entrar.entrar(c3, { email: 'nova@exemplo.com.br', senha: SENHA })).toEqual({ ok: true });
  });

  test('a vaga do IP é reservada ANTES do Auth: a rajada paralela não passa do limite (achado 2)', async () => {
    limite.contagem.set('login_falha_ip:203.0.113.7', 95);
    let chamadasAoAuth = 0;
    const c = contexto({ erros: { signInWithPassword: 'invalid_credentials' } }); // scan-secrets:allow (código de erro do Auth)
    const entrarComSenha = c.dados.autenticacao.entrarComSenha;
    c.dados.autenticacao.entrarComSenha = async (email, senha) => {
      chamadasAoAuth++;
      // O Auth demora: todas as requisições da rajada já reservaram antes da primeira resposta.
      await new Promise((r) => setTimeout(r, 5));
      return entrarComSenha(email, senha);
    };
    const respostas = await Promise.all(Array.from({ length: 20 }, (_, i) => m.entrar.entrar(c, { email: `r${i}@exemplo.com.br`, senha: 'x' })));
    expect(chamadasAoAuth).toBe(5);
    expect(respostas.filter((r) => !r.ok && r.mensagem === MENSAGENS.muitasTentativas)).toHaveLength(15);
    expect(limite.contagem.get('login_falha_ip:203.0.113.7')).toBe(100);
  });

  test('o login certo devolve a própria reserva e não apaga as falhas do IP; IPv6 conta pelo /64', async () => {
    limite.contagem.set('login_falha_ip:203.0.113.7', 5);
    expect(await m.entrar.entrar(contexto(), { email: 'ana@exemplo.com.br', senha: SENHA })).toEqual({ ok: true });
    expect(limite.contagem.get('login_falha_ip:203.0.113.7')).toBe(5);
    expect(limite.devolvidas).toEqual(['1']);

    const falha = { erros: { signInWithPassword: 'invalid_credentials' } }; // scan-secrets:allow (código de erro do Auth)
    await m.entrar.entrar({ ...contexto(falha), ip: '2001:db8:0:1::a' }, { email: 'ana@exemplo.com.br', senha: 'x' });
    await m.entrar.entrar({ ...contexto(falha), ip: '2001:db8:0:1:ffff::b' }, { email: 'bia@exemplo.com.br', senha: 'x' });
    expect(limite.contagem.get('login_falha_ip:2001:db8:0:1::/64')).toBe(2);
  });

  test('sem IP conhecido: o limite por IP não se aplica, fica o por e-mail, e o caso vai ao log (achado 3)', async () => {
    const falha = { erros: { signInWithPassword: 'invalid_credentials' } }; // scan-secrets:allow (código de erro do Auth)
    await m.entrar.entrar({ ...contexto(falha), ip: null }, { email: 'ana@exemplo.com.br', senha: 'x' });
    expect([...limite.contagem.keys()]).toEqual(['login:ana@exemplo.com.br']);
    expect(saidaDeLog.join('\n')).toContain('autenticacao.ip_desconhecido');
  });

  test('barrado pelo e-mail: a reserva do IP é devolvida (não chegou ao Auth)', async () => {
    limite.contagem.set('login:ana@exemplo.com.br', 5);
    expect(await m.entrar.entrar(contexto(), { email: 'ana@exemplo.com.br', senha: SENHA })).toEqual({ ok: false, mensagem: MENSAGENS.muitasTentativas });
    expect(limite.contagem.has('login_falha_ip:203.0.113.7')).toBe(false);
    expect(limite.devolvidas).toEqual(['1']);
    expect(saidaDeLog.join('\n')).toContain('limite_de_taxa');
  });

  test('limitador que falha depois da reserva: a reserva é devolvida e a entrada fica indisponível', async () => {
    const permitir = limite.permitir;
    limite.permitir = async () => { throw new Error('banco fora'); };
    expect(await m.entrar.entrar(contexto(), { email: 'ana@exemplo.com.br', senha: SENHA })).toEqual({ ok: false, mensagem: MENSAGENS.entradaIndisponivel });
    expect(limite.devolvidas).toEqual(['1']);
    limite.permitir = permitir;
  });

  test('devolução que falha só vai ao log; a resposta continua a do login', async () => {
    limite.devolver = async () => { throw new Error('banco fora'); };
    expect(await m.entrar.entrar(contexto(), { email: 'ana@exemplo.com.br', senha: SENHA })).toEqual({ ok: true });
    expect(saidaDeLog.join('\n')).toContain('reserva_nao_devolvida');
  });

  test('código do segundo fator: o 11º em 15 minutos é recusado sem chamar o Auth; o certo zera', async () => {
    const c = contexto({ fatores: [{ id: 'f1' }], erros: { challengeAndVerify: 'mfa_verification_failed' } });
    for (let i = 0; i < 10; i++) expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '000000' })).toMatchObject({ mensagem: MENSAGENS.codigoInvalido });
    expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '123456' })).toEqual({ ok: false, mensagem: MENSAGENS.muitosCodigos, campos: { codigo: MENSAGENS.muitosCodigos } });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(10);
    // O limite é da pessoa: o cadastro do fator usa a mesma chave.
    expect(await m.cadastro.concluirCadastro(contexto({ todos: [{ id: 'n', factor_type: 'totp', status: 'unverified', created_at: 'x' }] }), USUARIO, { codigo: '123456' }))
      .toMatchObject({ mensagem: MENSAGENS.muitosCodigos });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(0);
    limite.contagem.set(`segundo_fator:${USUARIO}`, 2);
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    expect(limite.contagem.has(`segundo_fator:${USUARIO}`)).toBe(false);
  });

  test('teto do dia: o 51º código em 24 horas é recusado sem chamar o Auth, mesmo com a janela curta zerada (achado 6)', async () => {
    limite.contagem.set(`segundo_fator_dia:${USUARIO}`, 50);
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' }))
      .toEqual({ ok: false, mensagem: MENSAGENS.muitosCodigosNoDia, campos: { codigo: MENSAGENS.muitosCodigosNoDia } });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(0);
    expect(saidaDeLog.join('\n')).toContain('limite_do_dia');
    // O código certo zera só a janela curta; a conta do dia fica.
    limite.contagem.set(`segundo_fator_dia:${USUARIO}`, 3);
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    expect(limite.contagem.get(`segundo_fator_dia:${USUARIO}`)).toBe(4);
  });

  test('reconferência da 0019 (PEND-226): a tentativa barrada não conta no teto do dia', async () => {
    // Barrada pela janela curta: a chave do dia nem é tocada.
    limite.contagem.set(`segundo_fator:${USUARIO}`, 10);
    limite.contagem.set(`segundo_fator_dia:${USUARIO}`, 7);
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' }))
      .toMatchObject({ mensagem: MENSAGENS.muitosCodigos });
    expect(limite.contagem.get(`segundo_fator_dia:${USUARIO}`)).toBe(7);
    // Barrada pelo teto: insistir não grava o excedente (a dona não fica presa mais tempo).
    limite.contagem.delete(`segundo_fator:${USUARIO}`);
    limite.contagem.set(`segundo_fator_dia:${USUARIO}`, 50);
    for (let i = 0; i < 3; i++) {
      expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' }))
        .toMatchObject({ mensagem: MENSAGENS.muitosCodigosNoDia });
    }
    expect(limite.contagem.get(`segundo_fator_dia:${USUARIO}`)).toBe(50);
  });

  test('reconferência da 0019 (PEND-226): o teto do dia pede ao banco a trilha e o aviso; a falha só vai ao log', async () => {
    limite.contagem.set(`segundo_fator_dia:${USUARIO}`, 50);
    let c = contexto({ fatores: [{ id: 'f1' }] });
    expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '123456' })).toMatchObject({ mensagem: MENSAGENS.muitosCodigosNoDia });
    expect(chamadasDe(cliente, 'rpc:registrar_teto_do_segundo_fator')).toEqual([[{ p_id_correlacao: expect.any(String) }]]);
    expect(saidaDeLog.join('\n')).toContain('segundo_fator_bloqueado');
    // O banco diz que o bloqueio já estava na trilha: nada a registrar no log de bloqueio novo.
    saidaDeLog.length = 0;
    c = contexto({ fatores: [{ id: 'f1' }], rpcs: { registrar_teto_do_segundo_fator: { data: false, error: null } } });
    expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '123456' })).toMatchObject({ mensagem: MENSAGENS.muitosCodigosNoDia });
    expect(saidaDeLog.join('\n')).not.toContain('segundo_fator_bloqueado');
    c = contexto({ fatores: [{ id: 'f1' }], rpcs: { registrar_teto_do_segundo_fator: { data: null, error: { message: 'x' } } } });
    expect(await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '123456' })).toEqual({
      ok: false, mensagem: MENSAGENS.muitosCodigosNoDia, campos: { codigo: MENSAGENS.muitosCodigosNoDia },
    });
    expect(saidaDeLog.join('\n')).toContain('teto_nao_registrado');
    // Abaixo do teto, nada vai ao banco.
    limite.contagem.set(`segundo_fator_dia:${USUARIO}`, 3);
    c = contexto({ fatores: [{ id: 'f1' }] });
    await m.fator.verificarSegundoFator(c, USUARIO, { codigo: '123456' });
    expect(chamadasDe(cliente, 'rpc:registrar_teto_do_segundo_fator')).toHaveLength(0);
  });

  test('limitador fora do ar: o código não é conferido (falha fechada); zerar que falha não muda a resposta', async () => {
    limite.falhar = true;
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' })).toMatchObject({ mensagem: MENSAGENS.segundoFatorIndisponivel });
    expect(chamadasDe(cliente, 'challengeAndVerify')).toHaveLength(0);
    limite.falhar = false;
    limite.zerar = async () => { throw new Error('banco fora'); };
    expect(await m.fator.verificarSegundoFator(contexto({ fatores: [{ id: 'f1' }] }), USUARIO, { codigo: '123456' })).toEqual({ ok: true });
    expect(saidaDeLog.join('\n')).toContain('limite_nao_zerado');
  });

  test('ação: a chave do limite é o sub da sessão, nunca algo do formulário', async () => {
    usarSessao({ mfa_exigido: true }, { aal: 'aal1' }, undefined, [{ id: 'f1' }]);
    await interrupcaoDe(m.acoes.verificarSegundoFator(null, formulario({ codigo: '123456', usuario: 'outra-pessoa' })));
    expect([...limite.contagem.keys()]).toEqual([`segundo_fator_dia:${USUARIO}`]);
    cliente = criarClienteFalso({ linha: { mfa_exigido: true }, claims: { sub: USUARIO, aal: 'aal1' }, fatores: [{ id: 'f1' }], erros: { challengeAndVerify: 'x' } });
    await m.acoes.verificarSegundoFator(null, formulario({ codigo: '123456', usuario: 'outra-pessoa' }));
    expect([...limite.contagem.keys()].sort()).toEqual([`segundo_fator:${USUARIO}`, `segundo_fator_dia:${USUARIO}`]);
  });
});

describe('403 genérico e o da senha (spec 0019, RF-G14, PEND-208)', () => {
  test('o 403 comum não fala de link; o de /redefinir-senha fala e oferece pedir outro', async () => {
    const telas = await import('@/lib/casos-de-uso/portal/telas');
    expect(telas.TEXTO_DO_403).not.toMatch(/link|senha/i);
    const raiz = (await import('@/app/forbidden')).default();
    const entrada = (await import('@/app/(acesso)/forbidden')).default();
    for (const arvore of [raiz, entrada]) {
      expect(textos(arvore)).toContain(telas.TEXTO_DO_403);
      expect(elementos(arvore).some((e) => e.props.href === '/')).toBe(true);
      expect(textos(arvore)).not.toContain('Pedir um novo link');
      expect(elementos(arvore).some((e) => e.props.href === '/recuperar-acesso')).toBe(false);
    }
    const senha = (await import('@/app/(acesso)/redefinir-senha/forbidden')).default();
    expect(textos(senha)).toContain('Este link não vale mais');
    expect(elementos(senha).some((e) => e.props.href === '/recuperar-acesso')).toBe(true);
  });
});

describe('fidelidade da TELA-007 (revisão da spec 0019, achado 7)', () => {
  test('a chave aparece em grupos de quatro; o código aceita o espaço do "000 000"', async () => {
    const { EsquemaCodigoTotp } = await import('@/lib/dominio/autenticacao');
    const { chaveEmGrupos } = await import('@/lib/dominio/chave-do-fator');
    expect(chaveEmGrupos('JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP'); // scan-secrets:allow (chave fictícia de exemplo)
    expect(chaveEmGrupos('ABCDEF')).toBe('ABCD EF');
    expect(chaveEmGrupos('')).toBe('');
    expect(EsquemaCodigoTotp.parse({ codigo: '123 456' })).toEqual({ codigo: '123456' });
    expect(EsquemaCodigoTotp.safeParse({ codigo: '123 45' }).success).toBe(false);
  });

  test('o formulário da TELA-007 (Client Component) não importa valor de módulo com Zod: o Zod 4 testa Function() e a CSP recusa', () => {
    const fonte = readFileSync('components/acesso/formulario-cadastro-fator.tsx', 'utf8');
    expect(fonte).not.toMatch(/^import \{[^}]*\} from '@\/lib\/dominio\/autenticacao'/m);
    expect(readFileSync('lib/dominio/chave-do-fator.ts', 'utf8')).not.toContain('zod');
  });
});

// ---------------------------------------------------------------------
// Spec 0021 (CT-D11): a reconfirmação do código e o plano B
// ---------------------------------------------------------------------

describe('reconfirmar o código (spec 0021, RF-D21, RF-D22 e RF-D24, CT-D11)', () => {
  const ADM = '/administracao/usuarios';

  test('verificarSegundoFator em aal2 com reconfirmar volta à tela com reconfirmado=1', async () => {
    usarSessao({}, { aal: 'aal2' }, undefined, [{ id: 'f1' }]);
    expect(await interrupcaoDe(m.acoes.verificarSegundoFator(null, formulario({ codigo: '123456', voltar: ADM, reconfirmar: '1' }))))
      .toMatchObject({ tipo: 'redirect', destino: `${ADM}?reconfirmado=1` });
  });

  test('reconfirmarSegundoFator devolve o estado sem redirecionar, em aal1 e em aal2, e conta nos limites', async () => {
    usarSessao({}, { aal: 'aal1' }, undefined, [{ id: 'f1' }]);
    expect(await m.acoes.reconfirmarSegundoFator(null, formulario({ codigo: '123456' }))).toEqual({ ok: true });
    usarSessao({}, { aal: 'aal2' }, undefined, [{ id: 'f1' }]);
    expect(await m.acoes.reconfirmarSegundoFator(null, formulario({ codigo: '123456' }))).toEqual({ ok: true });
    expect([...limite.contagem.keys()].some((k) => k.startsWith('segundo_fator'))).toBe(true);
    expect(await m.acoes.reconfirmarSegundoFator(null, formulario({ codigo: '12a456' }))).toMatchObject({ mensagem: MENSAGENS.codigoFormato });
  });

  test('entrar com reconfirmar=1 leva à TELA-002 em modo reconfirmar com a volta conferida', async () => {
    const i = await interrupcaoDe(m.acoes.entrar(null, formulario({ email: 'ana@exemplo.com.br', senha: SENHA, voltar: ADM, reconfirmar: '1' })));
    expect(i).toMatchObject({ tipo: 'redirect', destino: `/confirmar-segundo-fator?voltar=${encodeURIComponent(ADM)}&reconfirmar=1` });
    const ataque = await interrupcaoDe(m.acoes.entrar(null, formulario({ email: 'ana@exemplo.com.br', senha: SENHA, voltar: '//outro.exemplo', reconfirmar: '1' })));
    expect(ataque).toMatchObject({ destino: '/confirmar-segundo-fator?reconfirmar=1' });
  });

  test('entrarDeNovoParaConfirmar sai e leva ao login com reconfirmar=1 e a volta', async () => {
    cliente = criarClienteFalso();
    const i = await interrupcaoDe(m.acoes.entrarDeNovoParaConfirmar(formulario({ voltar: ADM })));
    expect(chamadasDe(cliente, 'signOut')).toEqual([[{ scope: 'local' }]]);
    expect(i).toMatchObject({ tipo: 'redirect', destino: `/entrar?voltar=${encodeURIComponent(ADM)}&reconfirmar=1` });
  });
});
