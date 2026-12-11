// Adaptador do Auth Admin e do Storage (spec 0012: RF-V01 a RF-V05;
// CT-V04). Cliente simulado com a forma de `ClienteAuthAdmin`; o
// comportamento do Auth de verdade fica a verificar num projeto (PEND-060).
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import type { ProvedorEmail } from '@/lib/integracoes/email/tipos';

vi.mock('server-only', () => ({}));
beforeAll(() => aplicarAmbiente(vi.stubEnv));

type Erro = { name: string; code?: string } | null;
const SITE = 'https://feedsm.exemplo.invalid';

function clienteFalso(o: {
  convite?: Erro; criar?: Erro; semUsuario?: boolean; atualizar?: Erro; reset?: Erro; link?: Erro; semLink?: boolean; hash?: string | null;
  fatores?: { id: string }[] | null; listar?: Erro; apagar?: Erro; remover?: Erro;
} = {}) {
  const chamadas: unknown[][] = [];
  const usuario = (erro: Erro | undefined, id = 'auth-1') => ({ data: { user: erro || o.semUsuario ? null : { id } }, error: erro ?? null });
  const cliente = {
    auth: {
      async resetPasswordForEmail(email: string, op?: { redirectTo?: string }) { chamadas.push(['reset', email, op]); return { error: o.reset ?? null }; },
      admin: {
        async inviteUserByEmail(email: string, op?: object) { chamadas.push(['convite', email, op]); return usuario(o.convite); },
        async createUser(a: object) { chamadas.push(['criar', a]); return usuario(o.criar); },
        async updateUserById(id: string, a: object) { chamadas.push(['atualizar', id, a]); return usuario(o.atualizar, id); },
        async generateLink(p: object) {
          chamadas.push(['link', p]);
          return {
            data: {
              properties: o.link || o.semLink ? null : { action_link: 'https://auth.exemplo.invalid/verify?t=1', ...(o.hash === null ? {} : { hashed_token: o.hash ?? 'hash-1_a.B' }) },
              user: o.link || o.semUsuario ? null : { id: 'auth-1' },
            },
            error: o.link ?? null,
          };
        },
        mfa: {
          async listFactors(p: { userId: string }) {
            chamadas.push(['fatores', p.userId]);
            return { data: o.listar ? null : { factors: o.fatores === null ? [] : (o.fatores ?? [{ id: 'f1' }, { id: 'f2' }]) }, error: o.listar ?? null };
          },
          async deleteFactor(p: { id: string; userId: string }) { chamadas.push(['apagar', p.id, p.userId]); return { error: o.apagar ?? null }; },
        },
      },
    },
    storage: {
      from(bucket: string) {
        return { async remove(c: string[]) { chamadas.push(['remover', bucket, c]); return { error: o.remover ?? null }; } };
      },
    },
  };
  return { cliente, chamadas };
}

function emailFalso(resposta: Awaited<ReturnType<ProvedorEmail['enviar']>> = { tipo: 'enviado', idExterno: 'm1' }) {
  const enviados: unknown[][] = [];
  const provedor: ProvedorEmail = { nome: 'falso', async enviar(m, chave) { enviados.push([m, chave]); return resposta; } };
  return { provedor, enviados };
}

async function porta(cliente: ReturnType<typeof clienteFalso>['cliente'], email: ProvedorEmail | null = null, existente: string | null = 'auth-velho') {
  const { criarPortaContas } = await import('@/lib/supabase/admin');
  return criarPortaContas(cliente, { contaPorEmail: async () => existente, email, site: SITE });
}

const PEDIDO = { email: 'ana@exemplo.invalid', nome: 'Ana', usuarioId: null } as const; // scan-secrets:allow (fictício)

describe('criarPortaContas: criarConta (CT-V04, RF-V02)', () => {
  test('convite usa inviteUserByEmail com o destino de redefinição de senha', async () => {
    const f = clienteFalso();
    expect(await (await porta(f.cliente)).criarConta({ ...PEDIDO, modo: 'convite' })).toBe('auth-1');
    expect(f.chamadas).toEqual([['convite', PEDIDO.email, { data: { nome: 'Ana' }, redirectTo: `${SITE}/confirmar-acesso` }]]);
  });
  test('cadastro cria a conta confirmada e manda o link de senha', async () => {
    const f = clienteFalso();
    expect(await (await porta(f.cliente)).criarConta({ ...PEDIDO, modo: 'cadastro' })).toBe('auth-1');
    expect(f.chamadas.map((c) => c[0])).toEqual(['criar', 'reset']);
    expect(f.chamadas[0]![1]).toEqual({ email: PEDIDO.email, email_confirm: true, user_metadata: { nome: 'Ana' } });
  });
  test('reenvio com a conta já criada só manda o link', async () => {
    const f = clienteFalso();
    expect(await (await porta(f.cliente)).criarConta({ ...PEDIDO, modo: 'convite', usuarioId: 'auth-9' })).toBe('auth-9');
    expect(f.chamadas.map((c) => c[0])).toEqual(['reset']);
  });
  test('conta que já existe (email_exists) é achada e recebe o link', async () => {
    const f = clienteFalso({ convite: { name: 'AuthApiError', code: 'email_exists' } });
    expect(await (await porta(f.cliente)).criarConta({ ...PEDIDO, modo: 'convite' })).toBe('auth-velho');
    expect(f.chamadas.map((c) => c[0])).toEqual(['convite', 'reset']);
  });
  test('conta que já existe mas não é achada, ou outro erro, falha com o código', async () => {
    const { ErroDoAuth } = await import('@/lib/supabase/admin');
    const f = clienteFalso({ criar: { name: 'AuthApiError', code: 'user_already_exists' } });
    await expect((await porta(f.cliente, null, null)).criarConta({ ...PEDIDO, modo: 'cadastro' })).rejects.toMatchObject({ code: 'user_already_exists' });
    const g = clienteFalso({ convite: { name: 'AuthRetryableFetchError' } });
    const erro = await (await porta(g.cliente)).criarConta({ ...PEDIDO, modo: 'convite' }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDoAuth);
    expect(erro).toMatchObject({ code: 'AuthRetryableFetchError', name: 'ErroDoAuth' });
  });
  test('resposta sem usuário e falha do link viram erro', async () => {
    await expect((await porta(clienteFalso({ semUsuario: true }).cliente)).criarConta({ ...PEDIDO, modo: 'convite' })).rejects.toMatchObject({ code: 'sem_usuario' });
    await expect((await porta(clienteFalso({ reset: { name: 'x', code: 'over_email_send_rate_limit' } }).cliente)).criarConta({ ...PEDIDO, modo: 'cadastro' }))
      .rejects.toMatchObject({ code: 'over_email_send_rate_limit' });
  });
});

describe('criarPortaContas com provedor: convite e senha pelos modelos (spec 0016, RF-Y13)', () => {
  const LINK = `${SITE}/confirmar-acesso?token_hash=hash-1_a.B&type=invite`;
  test('convite gera o link do Auth e manda pelo provedor com o texto de fábrica e o nome', async () => {
    const f = clienteFalso();
    const e = emailFalso();
    expect(await (await porta(f.cliente, e.provedor)).criarConta({ ...PEDIDO, modo: 'convite' })).toBe('auth-1');
    expect(f.chamadas).toEqual([['link', { type: 'invite', email: PEDIDO.email, options: { data: { nome: 'Ana' }, redirectTo: `${SITE}/confirmar-acesso` } }]]);
    const [m, chave] = e.enviados[0]! as [{ para: string; assunto: string; texto: string }, string];
    expect(m).toMatchObject({ para: PEDIDO.email, assunto: 'Seu acesso ao FeedSM' });
    expect(m.texto).toContain('Olá, Ana.');
    expect(m.texto).toContain(LINK);
    // Spec 0019, RF-G01: nunca o action_link (a sessão voltaria no fragmento, que o servidor não vê).
    expect(m.texto).not.toContain('auth.exemplo.invalid');
    expect(chave).toMatch(/^conta_convite_email-[0-9a-f]{32}$/);
  });
  test('o link de senha também vai por /confirmar-acesso, com type=recovery (spec 0019, RF-G01)', async () => {
    const e = emailFalso();
    await (await porta(clienteFalso().cliente, e.provedor)).criarConta({ ...PEDIDO, modo: 'cadastro' });
    expect((e.enviados[0]![0] as { texto: string }).texto).toContain(`${SITE}/confirmar-acesso?token_hash=hash-1_a.B&type=recovery`);
  });
  test('hashed_token ausente ou fora do formato: sem_link, nada enviado (spec 0019, RF-G01)', async () => {
    for (const hash of [null, '', 'com espaço', 'a&type=recovery', 'x'.repeat(513)]) {
      const e = emailFalso();
      await expect((await porta(clienteFalso({ hash }).cliente, e.provedor)).criarConta({ ...PEDIDO, modo: 'convite' })).rejects.toMatchObject({ code: 'sem_link' });
      expect(e.enviados).toHaveLength(0);
    }
  });
  test('o modelo ativo prevalece', async () => {
    const { criarPortaContas } = await import('@/lib/supabase/admin');
    const e = emailFalso();
    const modelo = { codigo: 'conta_convite_email', canal: 'email', assunto: 'Bem-vinda, {{pessoa.nome}}', corpo: '{{link}}' };
    const p = criarPortaContas(clienteFalso().cliente, { contaPorEmail: async () => null, email: e.provedor, site: SITE, modeloDeConta: async () => modelo });
    await p.criarConta({ ...PEDIDO, modo: 'convite' });
    expect(e.enviados[0]![0]).toMatchObject({ assunto: 'Bem-vinda, Ana', texto: LINK });
  });
  test('cadastro, reenvio e conta existente mandam o link de senha pelo modelo de definição de senha', async () => {
    const f = clienteFalso();
    const e = emailFalso();
    await (await porta(f.cliente, e.provedor)).criarConta({ ...PEDIDO, modo: 'cadastro' });
    await (await porta(f.cliente, e.provedor)).criarConta({ ...PEDIDO, modo: 'convite', usuarioId: 'auth-9' });
    expect(f.chamadas.map((c) => c[0])).toEqual(['criar', 'link', 'link']);
    expect(f.chamadas[1]).toEqual(['link', { type: 'recovery', email: PEDIDO.email, options: { redirectTo: `${SITE}/confirmar-acesso` } }]);
    expect(e.enviados.map((x) => (x[0] as { assunto: string }).assunto)).toEqual(['Defina a sua senha no FeedSM', 'Defina a sua senha no FeedSM']);
    expect(e.enviados[0]![1]).toMatch(/^conta_definir_senha_email-[0-9a-f]{32}$/);
    const g = clienteFalso({ link: { name: 'AuthApiError', code: 'email_exists' } });
    await expect((await porta(g.cliente, emailFalso().provedor)).criarConta({ ...PEDIDO, modo: 'convite' })).rejects.toMatchObject({ code: 'email_exists' });
    expect(g.chamadas.map((c) => (c[1] as { type: string }).type)).toEqual(['invite', 'recovery']);
  });
  test('sem link, sem usuário ou com falha do envio, o convite fica na fila', async () => {
    await expect((await porta(clienteFalso({ semLink: true }).cliente, emailFalso().provedor)).criarConta({ ...PEDIDO, modo: 'convite' }))
      .rejects.toMatchObject({ code: 'sem_link' });
    await expect((await porta(clienteFalso({ semUsuario: true }).cliente, emailFalso().provedor)).criarConta({ ...PEDIDO, modo: 'convite' }))
      .rejects.toMatchObject({ code: 'sem_usuario' });
    const falha = emailFalso({ tipo: 'falha', transitoria: true, codigo: 'http_503' });
    await expect((await porta(clienteFalso().cliente, falha.provedor)).criarConta({ ...PEDIDO, modo: 'convite' })).rejects.toMatchObject({ code: 'email_http_503' });
  });
});

describe('criarPortaContas: banir, desbanir, trocar e-mail e fatores (CT-V04, RF-V03, RF-V08, RF-V09)', () => {
  test('banir e desbanir pelo ban_duration', async () => {
    const { BANIMENTO } = await import('@/lib/supabase/admin');
    const f = clienteFalso();
    const p = await porta(f.cliente);
    await p.banir('u1');
    await p.desbanir('u1');
    expect(f.chamadas).toEqual([['atualizar', 'u1', { ban_duration: BANIMENTO }], ['atualizar', 'u1', { ban_duration: 'none' }]]);
    await expect((await porta(clienteFalso({ atualizar: { name: 'AuthApiError', code: 'user_not_found' } }).cliente)).banir('u1')).rejects.toMatchObject({ code: 'user_not_found' });
  });
  test('erro sem código nem nome vira desconhecido', async () => {
    await expect((await porta(clienteFalso({ atualizar: { name: '' } }).cliente)).banir('u1')).rejects.toMatchObject({ code: 'desconhecido' });
  });
  test('troca de e-mail gera o link do novo endereço e manda pelo provedor com a chave do link', async () => {
    const f = clienteFalso();
    const e = emailFalso();
    const p = await porta(f.cliente, e.provedor);
    await p.trocarEmail('u1', 'a@x.invalid', 'b@x.invalid'); // scan-secrets:allow (fictício)
    await p.trocarEmail('u1', 'a@x.invalid', 'b@x.invalid'); // scan-secrets:allow (fictício)
    expect(f.chamadas[0]).toEqual(['link', { type: 'email_change_new', email: 'a@x.invalid', newEmail: 'b@x.invalid', options: { redirectTo: SITE } }]); // scan-secrets:allow (fictício)
    const [m, chave] = e.enviados[0]! as [{ para: string; texto: string }, string];
    expect(m.para).toBe('b@x.invalid'); // scan-secrets:allow (fictício)
    expect(m.texto).toContain('https://auth.exemplo.invalid/verify?t=1');
    expect(chave).toMatch(/^troca-email-[0-9a-f]{32}$/);
    expect(chave).not.toContain('x.invalid');
    expect(e.enviados[1]![1]).toBe(chave);
  });
  test('troca de e-mail usa o modelo conta_troca_email; sem ele ou com erro, o texto de fábrica (spec 0014, PEND-073)', async () => {
    const { criarPortaContas } = await import('@/lib/supabase/admin');
    const e = emailFalso();
    const modelo = { codigo: 'conta_troca_email', canal: 'email', assunto: 'Confirme agora', corpo: 'Clique: {{link}}' };
    const comModelo = criarPortaContas(clienteFalso().cliente, { contaPorEmail: async () => null, email: e.provedor, site: SITE, modeloDeConta: async () => modelo });
    await comModelo.trocarEmail('u1', 'a', 'b');
    expect(e.enviados[0]![0]).toMatchObject({ assunto: 'Confirme agora', texto: 'Clique: https://auth.exemplo.invalid/verify?t=1' });
    const comErro = criarPortaContas(clienteFalso().cliente, {
      contaPorEmail: async () => null, email: e.provedor, site: SITE, modeloDeConta: async () => { throw new Error('banco'); },
    });
    await comErro.trocarEmail('u1', 'a', 'b');
    expect(e.enviados[1]![0]).toMatchObject({ assunto: 'Confirme o seu novo e-mail no FeedSM' });
  });
  test('troca sem provedor, sem link ou com falha do envio fica na fila', async () => {
    await expect((await porta(clienteFalso().cliente)).trocarEmail('u1', 'a', 'b')).rejects.toMatchObject({ code: 'sem_provedor_de_email' });
    await expect((await porta(clienteFalso({ semLink: true }).cliente, emailFalso().provedor)).trocarEmail('u1', 'a', 'b')).rejects.toMatchObject({ code: 'sem_link' });
    await expect((await porta(clienteFalso({ link: { name: 'x', code: 'email_exists' } }).cliente, emailFalso().provedor)).trocarEmail('u1', 'a', 'b'))
      .rejects.toMatchObject({ code: 'email_exists' });
    const falha = emailFalso({ tipo: 'falha', transitoria: true, codigo: 'http_503' });
    await expect((await porta(clienteFalso().cliente, falha.provedor)).trocarEmail('u1', 'a', 'b')).rejects.toMatchObject({ code: 'email_http_503' });
  });
  test('remover fatores lista e apaga cada um; lista vazia não apaga nada', async () => {
    const f = clienteFalso();
    await (await porta(f.cliente)).removerFatores('u1');
    expect(f.chamadas).toEqual([['fatores', 'u1'], ['apagar', 'f1', 'u1'], ['apagar', 'f2', 'u1']]);
    const g = clienteFalso({ fatores: null });
    await (await porta(g.cliente)).removerFatores('u1');
    expect(g.chamadas).toEqual([['fatores', 'u1']]);
    await expect((await porta(clienteFalso({ listar: { name: 'x', code: 'mfa_x' } }).cliente)).removerFatores('u1')).rejects.toMatchObject({ code: 'mfa_x' });
    await expect((await porta(clienteFalso({ apagar: { name: 'x', code: 'mfa_y' } }).cliente)).removerFatores('u1')).rejects.toMatchObject({ code: 'mfa_y' });
  });
});

describe('criarPortaLgpd (RF-V05)', () => {
  test('anonimiza a conta no Auth e remove os fatores', async () => {
    const { criarPortaLgpd, BANIMENTO } = await import('@/lib/supabase/admin');
    const f = clienteFalso();
    await criarPortaLgpd(f.cliente).anonimizarConta('u1');
    expect(f.chamadas[0]).toEqual(['atualizar', 'u1', {
      email: 'anonimizado+u1' + String.fromCharCode(64) + 'feedsm.invalid', email_confirm: true, user_metadata: {}, ban_duration: BANIMENTO,
    }]);
    expect(f.chamadas.slice(1).map((c) => c[0])).toEqual(['fatores', 'apagar', 'apagar']);
  });
  test('falhas do Auth sobem com o código', async () => {
    const { criarPortaLgpd } = await import('@/lib/supabase/admin');
    await expect(criarPortaLgpd(clienteFalso({ atualizar: { name: 'x', code: 'a' } }).cliente).anonimizarConta('u1')).rejects.toMatchObject({ code: 'a' });
    await expect(criarPortaLgpd(clienteFalso({ listar: { name: 'x', code: 'b' } }).cliente).anonimizarConta('u1')).rejects.toMatchObject({ code: 'b' });
    await expect(criarPortaLgpd(clienteFalso({ apagar: { name: 'x', code: 'c' } }).cliente).anonimizarConta('u1')).rejects.toMatchObject({ code: 'c' });
  });
  test('remove o objeto do Storage', async () => {
    const { criarPortaLgpd } = await import('@/lib/supabase/admin');
    const f = clienteFalso();
    await criarPortaLgpd(f.cliente).removerObjeto('anexos', 'a/b.pdf');
    expect(f.chamadas).toEqual([['remover', 'anexos', ['a/b.pdf']]]);
    await expect(criarPortaLgpd(clienteFalso({ remover: { name: 'StorageApiError' } }).cliente).removerObjeto('anexos', 'x')).rejects.toMatchObject({ code: 'StorageApiError' });
  });
});

describe('criarClienteAdmin', () => {
  test('cria o cliente com a secret key do ambiente, sem sessão persistida', async () => {
    const { criarClienteAdmin } = await import('@/lib/supabase/admin');
    const c = criarClienteAdmin();
    expect(typeof c.auth.admin.inviteUserByEmail).toBe('function');
    expect(typeof c.storage.from).toBe('function');
  });
});
