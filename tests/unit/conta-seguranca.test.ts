/**
 * Spec 0030, fase B: os casos de uso e as ações da segurança da conta
 * (CT-CP08, CT-CP09, CT-CP09b, CT-CP09c) sobre um `dados` falso.
 */
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { MENSAGENS } from '@/lib/dominio/autenticacao';
import { MENSAGENS_DA_CONTA, estadoDoSegundoFator } from '@/lib/dominio/conta/seguranca';
import type { ContextoDaConta } from '@/lib/casos-de-uso/conta/seguranca';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));
// O log lê o ambiente ao carregar: o ambiente entra antes e os casos de uso vêm depois.
let casos: typeof import('@/lib/casos-de-uso/conta/seguranca');
const sessaoFalsa = vi.hoisted(() => ({ atual: null as unknown }));
vi.mock('@/lib/sessao', () => ({
  exigirSessao: async () => sessaoFalsa.atual,
  contextoDaSessao: (s: { dados: unknown; idCorrelacao: string }) => ({ dados: s.dados, idCorrelacao: s.idCorrelacao, ip: null }),
}));

const AGORA = 1_800_000_000;
const fator = (id: string, dia: number) => ({ id, criadoEm: `2026-12-0${dia}T00:00:00Z` });

type Cenario = {
  aal?: 'aal1' | 'aal2';
  totpEm?: number | null;
  verificados?: { id: string; criadoEm: string }[];
  naoVerificados?: { id: string; criadoEm: string }[];
  falhas?: Partial<Record<string, string>>;
  /** Fatores que aceitam o código. */
  aceitam?: string[];
  cabe?: boolean;
  email?: string | null;
};

function montar(c: Cenario = {}) {
  const feitas: unknown[][] = [];
  const r = (nome: string, ...args: unknown[]) => { feitas.push([nome, ...args]); return Promise.resolve(c.falhas?.[nome] ? { ok: false as const, codigo: c.falhas[nome]! } : { ok: true as const }); };
  const lancar = (nome: string) => { if (c.falhas?.[nome]) throw new FalhaDeDependencia('banco'); };
  const verificados = c.verificados ?? [];
  const contagem = new Map<string, number>();
  const dados = {
    autenticacao: {
      lerIdentidade: async () => ({
        usuarioId: 'u', aal: c.aal ?? 'aal2', segundoFatorEm: c.totpEm === undefined ? AGORA - 60 : c.totpEm,
        email: c.email === undefined ? 'ana' : c.email, sessaoId: null,
      }),
      listarFatores: async () => c.falhas?.listarFatores
        ? { ok: false as const, codigo: c.falhas.listarFatores }
        : { ok: true as const, verificados: verificados.length, totpVerificados: verificados, totpNaoVerificados: c.naoVerificados ?? [] },
      conferirSenhaAtual: (_e: string, s: string) => r('conferirSenhaAtual', s),
      gravarSenha: (s: string, a?: string) => r('gravarSenha', s, a),
      renovarSessao: () => r('renovarSessao'),
      encerrarSessoes: (e: string) => r('encerrarSessoes', e),
      removerFator: (id: string) => r(`removerFator`, id),
      cadastrarFatorTotp: async (nome: string) => {
        feitas.push(['cadastrarFatorTotp', nome]);
        return c.falhas?.cadastrarFatorTotp ? { ok: false as const, codigo: 'x' } : { ok: true as const, fatorId: 'n', qr: 'q', chave: 'k' };
      },
      verificarCodigoDoFator: async (id: string) => {
        feitas.push(['verificar', id]);
        if (c.falhas?.verificar) return { ok: false as const, codigo: c.falhas.verificar };
        return (c.aceitam ?? []).includes(id) ? { ok: true as const } : { ok: false as const, codigo: 'mfa_verification_failed' };
      },
      registrarSegundoFatorCadastrado: async () => { lancar('registrar'); feitas.push(['registrar']); return true; },
      registrarTetoDoSegundoFator: async () => true,
    },
    contaSeguranca: {
      listarMeusAcessos: async () => { lancar('listarAcessos'); return []; },
      exportarMeusAcessos: async () => [],
      registrarTrocaDeSenhaPropria: async () => { lancar('trilha'); feitas.push(['trilha']); return true; },
    },
    portal: { lerFusoDaPessoa: async () => { if (c.falhas?.fuso) throw new Error('x'); return 'America/Sao_Paulo'; } },
    limite: {
      permitir: async (regra: { prefixo: string; maximo: number }) => {
        lancar('limite');
        const n = (contagem.get(regra.prefixo) ?? 0) + 1;
        contagem.set(regra.prefixo, n);
        return c.cabe ?? n <= regra.maximo;
      },
      zerar: async () => { lancar('zerar'); },
      reservar: async () => ({ cabe: true, reserva: '1' }),
      devolver: async () => {},
    },
  };
  const contexto = { dados, idCorrelacao: 'c', ip: null, usuarioId: 'u', agora: () => new Date(AGORA * 1000) } as unknown as ContextoDaConta;
  const chamadas = (nome: string) => feitas.filter((f) => f[0] === nome).map((f) => f.slice(1));
  return { contexto, dados, feitas, chamadas, contagem };
}

const saida: string[] = [];
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv, { FEEDSM_LOG_NIVEL: 'debug' });
  vi.spyOn(console, 'log').mockImplementation((l: string) => void saida.push(l));
  vi.spyOn(console, 'error').mockImplementation((l: string) => void saida.push(l));
  casos = await import('@/lib/casos-de-uso/conta/seguranca');
});
beforeEach(() => { saida.length = 0; });

const SENHA = { senhaAtual: 'a'.repeat(12), senha: 'b'.repeat(12) };

describe('troca de senha (CT-CP08)', () => {
  test('sem fator: confere a atual, grava, encerra as outras e registra', async () => {
    const m = montar();
    expect(await casos.trocarSenha(m.contexto, SENHA)).toEqual({ ok: true, valor: {} });
    expect(m.feitas.map((f) => f[0])).toEqual(['conferirSenhaAtual', 'gravarSenha', 'renovarSessao', 'encerrarSessoes', 'trilha']); // scan-secrets:allow (nomes das chamadas)
    expect(m.chamadas('gravarSenha')).toEqual([[SENHA.senha, SENHA.senhaAtual]]);
    expect(m.chamadas('encerrarSessoes')).toEqual([['others']]);
  });

  test('guarda: lista que falha e aal1 ou totp antigo com fator não mudam nada', async () => {
    const lista = montar({ falhas: { listarFatores: 'x' } });
    expect(await casos.trocarSenha(lista.contexto, SENHA)).toMatchObject({ ok: false, mensagem: MENSAGENS_DA_CONTA.naoConferido });
    for (const c of [{ aal: 'aal1' as const, verificados: [fator('a', 1)] }, { totpEm: AGORA - 700, verificados: [fator('a', 1)] }]) {
      const m = montar(c);
      expect(await casos.trocarSenha(m.contexto, SENHA)).toMatchObject({ reautenticacao: 'codigo' });
      expect(m.feitas).toEqual([]);
      expect(m.contagem.size).toBe(0);
    }
    expect(lista.feitas).toEqual([]);
  });

  test('limite antes da conferência, falhando fechado; senha errada com uma só mensagem', async () => {
    const barrado = montar({ cabe: false });
    expect(await casos.trocarSenha(barrado.contexto, SENHA)).toMatchObject({ codigo: 'limite_de_taxa' });
    expect(barrado.feitas).toEqual([]);
    expect(await casos.trocarSenha(montar({ falhas: { limite: 'x' } }).contexto, SENHA)).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.naoConferido });
    expect(await casos.trocarSenha(montar({ email: null }).contexto, SENHA)).toMatchObject({ ok: false });
    const errada = montar({ falhas: { conferirSenhaAtual: 'invalid_credentials' } });
    expect(await casos.trocarSenha(errada.contexto, SENHA)).toMatchObject({ campos: { senhaAtual: MENSAGENS_DA_CONTA.senhaAtualIncorreta } });
    expect(errada.chamadas('gravarSenha')).toEqual([]);
    expect(await casos.trocarSenha(montar({ falhas: { conferirSenhaAtual: 'x' } }).contexto, SENHA)).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.naoConferido });
  });

  test.each([['same_password', MENSAGENS.senhaIgualAnterior], ['weak_password', MENSAGENS.senhaRecusada], ['outro', MENSAGENS.senhaNaoSalva]])('erro do Auth %s', async (codigo, mensagem) => {
    const m = montar({ falhas: { gravarSenha: codigo } });
    expect(await casos.trocarSenha(m.contexto, SENHA)).toMatchObject({ mensagem });
    expect(m.chamadas('trilha')).toEqual([]);
  });

  test('depois de gravada, falhas só vão ao log, sem a senha', async () => {
    const m = montar({ falhas: { renovarSessao: 'x', encerrarSessoes: 'x', trilha: 'x', zerar: 'x' } });
    expect(await casos.trocarSenha(m.contexto, SENHA)).toEqual({ ok: true, valor: {} });
    expect(saida.join()).toContain('conta.troca_de_senha_sem_trilha');
    expect(saida.join()).not.toContain(SENHA.senha);
  });
});

describe('troca de aplicativo (CT-CP09)', () => {
  const um = { verificados: [fator('antigo', 1)] };

  test('"Começar" remove os não verificados e devolve o QR; só com um verificado', async () => {
    const m = montar({ ...um, naoVerificados: [fator('x', 2)] });
    expect(await casos.iniciarTrocaDeAplicativo(m.contexto)).toEqual({ ok: true, valor: { qr: 'q', chave: 'k' } });
    expect(m.chamadas('removerFator')).toEqual([['x']]);
    expect(await casos.iniciarTrocaDeAplicativo(montar().contexto)).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.estadoMudou });
    expect(await casos.iniciarTrocaDeAplicativo(montar({ ...um, falhas: { cadastrarFatorTotp: 'x' } }).contexto)).toMatchObject({ ok: false });
    expect(await casos.iniciarTrocaDeAplicativo(montar({ ...um, aal: 'aal1' }).contexto)).toMatchObject({ reautenticacao: 'codigo' });
  });

  test('código novo certo remove o antigo, registra e não devolve aviso', async () => {
    const m = montar({ ...um, naoVerificados: [fator('n', 3), fator('velho', 2)], aceitam: ['n'] });
    expect(await casos.concluirTrocaDeAplicativo(m.contexto, { codigo: '123456' })).toEqual({ ok: true, valor: { aviso: null } });
    expect(m.feitas.map((f) => f[0])).toEqual(['verificar', 'removerFator', 'registrar', 'renovarSessao']);
    expect(m.chamadas('removerFator')).toEqual([['antigo']]);
  });

  test('antigo que não sai e trilha que falha: a troca vale, com aviso', async () => {
    const m = montar({ ...um, naoVerificados: [fator('n', 3)], aceitam: ['n'], falhas: { removerFator: 'x', registrar: 'x' } });
    expect(await casos.concluirTrocaDeAplicativo(m.contexto, { codigo: '123456' })).toEqual({ ok: true, valor: { aviso: MENSAGENS_DA_CONTA.antigoNaoSaiu } });
  });

  test('código errado não remove; sem não verificado, estado mudou; limite barra antes', async () => {
    const m = montar({ ...um, naoVerificados: [fator('n', 3)] });
    expect(await casos.concluirTrocaDeAplicativo(m.contexto, { codigo: '000000' })).toMatchObject({ mensagem: MENSAGENS.codigoInvalido });
    expect(m.chamadas('removerFator')).toEqual([]);
    expect(await casos.concluirTrocaDeAplicativo(montar(um).contexto, { codigo: '000000' })).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.estadoMudou });
    const barrado = montar({ ...um, naoVerificados: [fator('n', 3)], cabe: false });
    expect(await casos.concluirTrocaDeAplicativo(barrado.contexto, { codigo: '000000' })).toMatchObject({ codigo: 'limite_de_taxa' });
    expect(barrado.chamadas('verificar')).toEqual([]);
    expect(await casos.concluirTrocaDeAplicativo(montar({ ...um, falhas: { listarFatores: 'x' } }).contexto, { codigo: '0' })).toMatchObject({ ok: false });
  });

  test('descartar o cadastro incompleto', async () => {
    const m = montar({ ...um, naoVerificados: [fator('n', 3)] });
    expect(await casos.descartarCadastroIncompleto(m.contexto)).toEqual({ ok: true, valor: {} });
    expect(m.chamadas('removerFator')).toEqual([['n']]);
    expect(await casos.descartarCadastroIncompleto(montar({ ...um, naoVerificados: [fator('n', 3)], falhas: { removerFator: 'x' } }).contexto))
      .toMatchObject({ mensagem: MENSAGENS_DA_CONTA.naoRemovido });
    expect(await casos.descartarCadastroIncompleto(montar({ ...um, aal: 'aal1' }).contexto)).toMatchObject({ reautenticacao: 'codigo' });
  });
});

describe('remover (CT-CP09b, CT-CP09c)', () => {
  test('"Remover verificação": recusada com MFA exigido; em aal1 pede o código; remove e encerra as outras', async () => {
    const um = { verificados: [fator('a', 1)], naoVerificados: [fator('n', 2)] };
    const exigido = montar(um);
    expect(await casos.removerVerificacao(exigido.contexto, true)).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.mfaObrigatorio });
    expect(exigido.feitas).toEqual([]);
    expect(await casos.removerVerificacao(montar({ ...um, aal: 'aal1' }).contexto, false)).toMatchObject({ reautenticacao: 'codigo' });
    const m = montar(um);
    expect(await casos.removerVerificacao(m.contexto, false)).toEqual({ ok: true, valor: {} });
    expect(m.chamadas('removerFator')).toEqual([['n'], ['a']]);
    expect(m.chamadas('encerrarSessoes')).toEqual([['others']]);
    expect(await casos.removerVerificacao(montar({ verificados: [fator('a', 1), fator('b', 2)] }).contexto, false)).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.estadoMudou });
    expect(await casos.removerVerificacao(montar({ ...um, falhas: { removerFator: 'x' } }).contexto, false)).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.naoRemovido });
    expect(await casos.removerVerificacao(montar({ ...um, falhas: { encerrarSessoes: 'x' } }).contexto, false)).toEqual({ ok: true, valor: {} });
  });

  const dois = [fator('velho', 1), fator('novo', 2)];

  test('com dois, o código é o do que FICA', async () => {
    const m = montar({ verificados: dois, aceitam: ['novo'] });
    expect(await casos.removerAplicativo(m.contexto, { posicao: 0, codigo: '123456' })).toEqual({ ok: true, valor: {} });
    expect(m.chamadas('verificar')).toEqual([['novo']]);
    expect(m.chamadas('removerFator')).toEqual([['velho']]);
    const errado = montar({ verificados: dois, aceitam: ['novo'] });
    expect(await casos.removerAplicativo(errado.contexto, { posicao: 1, codigo: '123456' })).toMatchObject({ mensagem: MENSAGENS.codigoInvalido });
    expect(errado.chamadas('verificar')).toEqual([['velho']]);
    expect(errado.chamadas('removerFator')).toEqual([]);
  });

  test('com três ou mais: tenta os que ficam, do mais novo ao mais antigo, até o aceite (G0030-18)', async () => {
    const tres = [fator('a', 1), fator('b', 2), fator('c', 3)];
    const m = montar({ verificados: tres, aceitam: ['a'] });
    expect(await casos.removerAplicativo(m.contexto, { posicao: 1, codigo: '123456' })).toEqual({ ok: true, valor: {} });
    expect(m.chamadas('verificar')).toEqual([['c'], ['a']]);
    expect(m.chamadas('removerFator')).toEqual([['b']]);
    const falha = montar({ verificados: tres, falhas: { verificar: 'over_request_rate_limit' } });
    await casos.removerAplicativo(falha.contexto, { posicao: 0, codigo: '123456' });
    expect(falha.chamadas('verificar')).toHaveLength(1);
  });

  test('posição fora, um só, limite e remoção que falha', async () => {
    expect(await casos.removerAplicativo(montar({ verificados: dois }).contexto, { posicao: 5, codigo: '1' })).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.estadoMudou });
    expect(await casos.removerAplicativo(montar({ verificados: [dois[0]!] }).contexto, { posicao: 0, codigo: '1' })).toMatchObject({ ok: false });
    expect(await casos.removerAplicativo(montar({ verificados: dois, cabe: false }).contexto, { posicao: 0, codigo: '1' })).toMatchObject({ codigo: 'limite_de_taxa' });
    expect(await casos.removerAplicativo(montar({ verificados: dois, aceitam: ['novo'], falhas: { removerFator: 'x' } }).contexto, { posicao: 0, codigo: '1' }))
      .toMatchObject({ mensagem: MENSAGENS_DA_CONTA.naoRemovido });
    expect(await casos.removerAplicativo(montar({ verificados: dois, aal: 'aal1' }).contexto, { posicao: 0, codigo: '1' })).toMatchObject({ reautenticacao: 'codigo' });
  });
});

describe('leitura da tela', () => {
  test('estado do segundo fator', () => {
    expect(estadoDoSegundoFator([], 1)).toEqual({ tipo: 'sem_fator' });
    expect(estadoDoSegundoFator([fator('a', 1)], 1)).toEqual({ tipo: 'um', ativadoEm: fator('a', 1).criadoEm, incompleto: true });
    expect(estadoDoSegundoFator([fator('b', 2), fator('a', 1)], 0)).toEqual({
      tipo: 'varios', aplicativos: [{ posicao: 0, ativadoEm: fator('a', 1).criadoEm }, { posicao: 1, ativadoEm: fator('b', 2).criadoEm }],
    });
  });

  test('falha da lista e dos acessos vira estado, não erro', async () => {
    const m = montar({ falhas: { listarFatores: 'x', listarAcessos: 'x', fuso: 'x' } });
    expect(await casos.lerSegurancaDaConta(m.contexto)).toEqual({ fator: { tipo: 'indisponivel' }, acessos: null, fuso: null });
    expect(await casos.lerSegurancaDaConta(montar().contexto)).toEqual({ fator: { tipo: 'sem_fator' }, acessos: [], fuso: 'America/Sao_Paulo' });
  });
});

describe('ações e dados', () => {
  const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

  test('as ações validam o formulário e passam o MFA exigido da sessão', async () => {
    const m = montar();
    sessaoFalsa.atual = { dados: m.dados, idCorrelacao: 'c', usuarioId: 'u', autorizacao: { mfaExigido: true } };
    const a = await import('@/app/_acoes/conta-seguranca');
    expect(await a.trocarSenhaDaConta(null, form({ senhaAtual: '', senha: 'curta', confirmacao: 'curta' }))).toMatchObject({ codigo: 'entrada_invalida' });
    const certa = { senhaAtual: SENHA.senhaAtual, senha: SENHA.senha, confirmacao: SENHA.senha };
    expect((await a.trocarSenhaDaConta(null, form(certa))).ok).toBe(true);
    expect((await a.iniciarTrocaDeAplicativo()).ok).toBe(false);
    expect(await a.concluirTrocaDeAplicativo(null, form({ codigo: 'x' }))).toMatchObject({ codigo: 'entrada_invalida' });
    expect((await a.concluirTrocaDeAplicativo(null, form({ codigo: '123456' }))).ok).toBe(false);
    expect((await a.descartarCadastro()).ok).toBe(true);
    expect(await a.removerVerificacaoEmDuasEtapas()).toMatchObject({ mensagem: MENSAGENS_DA_CONTA.mfaObrigatorio });
    expect(await a.removerAplicativo(null, form({ codigo: 'x', posicao: '0' }))).toMatchObject({ codigo: 'entrada_invalida' });
    expect(await a.removerAplicativo(null, form({ codigo: '123456', posicao: '99' }))).toMatchObject({ codigo: 'entrada_invalida' });
    expect((await a.removerAplicativo(null, form({ codigo: '123456', posicao: '0' }))).ok).toBe(false);
    m.dados.autenticacao.lerIdentidade = async () => { throw new FalhaDeDependencia('banco'); };
    expect(await a.descartarCadastro()).toMatchObject({ codigo: 'falha_de_dependencia' });
    m.dados.autenticacao.lerIdentidade = async () => { throw new TypeError('defeito'); };
    await expect(a.descartarCadastro()).rejects.toBeInstanceOf(TypeError);
  });

  test('RPCs da conta: esquema estrito e falha de dependência', async () => {
    const dados = await import('@/lib/dados/conta-seguranca');
    const cliente = (data: unknown, error: unknown = null) => ({ rpc: async () => ({ data, error }) });
    const linha = { quando: 'q', navegador: null, sistema: null, rede: null, situacao: 'atual' };
    expect(await dados.listarMeusAcessos(cliente([linha]))).toEqual([linha]);
    await expect(dados.listarMeusAcessos(cliente([{ ...linha, extra: 1 }]))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.exportarMeusAcessos(cliente(null, { code: '42501' }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.registrarTrocaDeSenhaPropria({ rpc: () => { throw new Error('x'); } }, 'c')).rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(await dados.registrarTrocaDeSenhaPropria(cliente(true), 'c')).toBe(true);
  });

  test('a senha atual é conferida e a sessão descartável encerrada (local)', async () => {
    const { conferirSenhaAtual, gravarSenha } = await import('@/lib/dados/autenticacao');
    const feitas: unknown[] = [];
    const cliente = (erro: unknown) => ({ auth: {
      signInWithPassword: async (x: unknown) => { feitas.push(x); return { error: erro }; },
      signOut: async (x: unknown) => { feitas.push(x); return { error: null }; },
      updateUser: async (x: unknown) => { feitas.push(x); return { error: null }; },
    } }) as never;
    expect(await conferirSenhaAtual(cliente(null), 'e', 's')).toEqual({ ok: true });
    expect(feitas).toEqual([{ email: 'e', password: 's' }, { scope: 'local' }]);
    feitas.length = 0;
    expect(await conferirSenhaAtual(cliente({ code: 'invalid_credentials' }), 'e', 's')).toEqual({ ok: false, codigo: 'invalid_credentials' });
    expect(feitas).toHaveLength(1);
    await gravarSenha(cliente(null), 'n', 'a');
    await gravarSenha(cliente(null), 'n');
    expect(feitas.slice(1)).toEqual([{ password: 'n', current_password: 'a' }, { password: 'n' }]);
    const { criarClienteDescartavel } = await import('@/lib/supabase/descartavel');
    expect(criarClienteDescartavel().auth).toBeDefined();
  });
});

describe('textos da tela (TELA-026)', () => {
  test('data no fuso da pessoa, com reserva; descrição do acesso; rótulo do aplicativo', async () => {
    const d = await import('@/lib/dominio/conta/seguranca');
    const iso = '2026-12-07T12:05:00Z';
    expect(d.dataEHora(iso, 'UTC')).toBe('07/12/2026, 12:05');
    expect(d.dataEHora(iso, null)).toBe('07/12/2026, 09:05');
    expect(d.dataEHora(iso, 'Nao/Existe')).toBe('07/12/2026, 09:05');
    expect(d.descricaoDoAcesso({ navegador: null, sistema: null })).toBe('Acesso sem detalhe');
    expect(d.descricaoDoAcesso({ navegador: 'Firefox', sistema: null })).toBe('Firefox no Outro');
    expect(d.descricaoDoAcesso({ navegador: null, sistema: 'Linux' })).toBe('Outro no Linux');
    expect([0, 1, 2].map((p) => d.rotuloDoAplicativo(p, 3))).toEqual(['Mais antigo', 'Aplicativo 2', 'Mais novo']);
    expect(d.SITUACOES_DO_ACESSO.atual).toBe('Esta sessão');
    expect([2, 3].map(d.tituloDosAplicativos)).toEqual(['Há dois aplicativos', 'Há 3 aplicativos']);
    expect([0, 1].map((p) => d.rotuloDeRemover(p, 2))).toEqual(['Remover o aplicativo antigo', 'Remover o aplicativo novo']);
    expect([0, 1, 2].map((p) => d.rotuloDeRemover(p, 3))).toEqual(['Remover o aplicativo mais antigo', 'Remover o aplicativo 2', 'Remover o aplicativo mais novo']);
  });
});
