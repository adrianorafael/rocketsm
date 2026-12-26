// Spec 0030, fase A: regra do nome e do telefone (CT-CP01), cookies da
// aparência (CT-CP04), grade dos avisos (CT-CP05), a conta nos casos de uso e
// no acesso a dados.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const loja = { set: vi.fn(), delete: vi.fn() };
vi.mock('next/headers', () => ({ cookies: async () => loja }));
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));
const logErro = vi.fn();
vi.mock('@/lib/observabilidade', () => ({ log: { erro: logErro }, pilhaSemMensagem: () => '' }));
let sessao: unknown;
vi.mock('@/lib/sessao', () => ({ exigirSessao: async () => sessao }));

const { motivoDoPerfil } = await import('@/lib/dominio/conta/perfil');
const { eventosDesligados, EVENTOS_DESLIGAVEIS, linhasDeAviso, paginaInicial, textoDasExportacoes } = await import('@/lib/dominio/conta/preferencias');
const caso = await import('@/lib/casos-de-uso/conta/conta');
const dados = await import('@/lib/dados/minha-conta');
const { gravarAparencia, sincronizarAparencia } = await import('@/app/_aparencia');
const { FalhaDeDependencia } = await import('@/lib/dominio/erros');
const acoes = await import('@/app/_acoes/conta');

type Fixture = { nome: string; nome_exibicao: string | null; telefone: string | null; campo: string | null };
const { perfil } = JSON.parse(readFileSync('tests/fixtures/conta-casos.json', 'utf8')) as { perfil: Fixture[] };

describe('CT-CP01 nome de exibição e telefone (paridade com o banco)', () => {
  test.each(perfil)('$nome', (c) => {
    expect(motivoDoPerfil(c.nome_exibicao, c.telefone)).toBe(c.campo);
  });
});

describe('CT-CP05 grade dos avisos', () => {
  test('sem linha de nota privada; SLA só para quem atende; aprovação pedida obrigatória', () => {
    const sem = linhasDeAviso(false).map((l) => l.evento);
    const com = linhasDeAviso(true).map((l) => l.evento);
    expect(sem).not.toContain('sla_alerta');
    expect(com).toContain('sla_violado');
    expect(com).not.toContain('nota_privada' as never);
    expect(linhasDeAviso(true).filter((l) => l.obrigatorio).map((l) => l.evento)).toEqual(['aprovacao_solicitada']);
    expect(EVENTOS_DESLIGAVEIS).not.toContain('aprovacao_solicitada' as never);
  });

  test('o desligado é o que ficou desmarcado, e a linha que a pessoa não vê continua', () => {
    expect(eventosDesligados(['criado', 'atribuido', 'nota_publica', 'aprovacao_decidida'], ['sla_alerta'], false))
      .toEqual(['estado_alterado', 'sla_alerta']);
    expect(eventosDesligados([...EVENTOS_DESLIGAVEIS], ['criado'], true)).toEqual([]);
  });

  test('o check da tabela tem os mesmos eventos', () => {
    const sql = readFileSync('supabase/migrations/20270105100100_cria_preferencias_de_notificacao.sql', 'utf8');
    const trecho = sql.slice(sql.indexOf('check (evento in ('), sql.indexOf('canal      text'));
    expect([...trecho.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort()).toEqual([...EVENTOS_DESLIGAVEIS].sort());
  });

  test('página inicial e contador', () => {
    const portais = [{ id: 1, slug: 'ti', nome: 'TI' }];
    expect(paginaInicial('portal', 1, portais)).toEqual({ portal: portais[0], redefinida: false });
    expect(paginaInicial('portal', 2, portais)).toEqual({ portal: null, redefinida: true });
    expect(paginaInicial('portal', null, portais).redefinida).toBe(true);
    expect(paginaInicial('feed', 1, portais)).toEqual({ portal: null, redefinida: false });
    expect(textoDasExportacoes(1, 3)).toBe('Exportações nas últimas 24 horas: 1 de 3');
  });
});

const PERFIL = {
  nome: 'Carla', email: 'c', nome_exibicao: null, telefone: 'ramal 1', cargo: null, departamento: null, localidade: null, gestor: null,
  papeis: ['solicitante'], grupos: [], portais: [],
  preferencias: { pagina_inicial: 'feed', portal_inicial_id: null, tema: 'sistema', densidade: 'confortavel', fuso: null },
};

function conta(mais: Record<string, unknown> = {}) {
  return {
    lerPerfil: vi.fn(async () => PERFIL), listarFusos: vi.fn(async () => ['America/Sao_Paulo', 'Nao/Existe', 'UTC']),
    emailDesligado: vi.fn(async () => ['sla_alerta']), lerAparencia: vi.fn(async () => ({ tema: 'escuro', densidade: 'compacta' })),
    salvarPerfil: vi.fn(async () => ({ ok: true })), salvarPreferencias: vi.fn(async () => ({ ok: true })), ...mais,
  };
}
const contexto = (c: ReturnType<typeof conta>) => ({ dados: { conta: c } as never });

describe('casos de uso da conta', () => {
  test('o telefone antigo não impede salvar o nome; o campo novo inválido é recusado sem gravar', async () => {
    const c = conta();
    expect(await caso.salvarPerfil(contexto(c), { nome_exibicao: 'Cacá', telefone: 'ramal 1' })).toEqual({ ok: true, mensagem: 'Perfil salvo.' });
    const r = await caso.salvarPerfil(contexto(c), { nome_exibicao: '', telefone: 'ramal 2' });
    expect(r).toMatchObject({ ok: false, campos: { telefone: expect.stringContaining('8 dígitos') } });
    expect(c.salvarPerfil).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['sem_permissao', /sessão/], ['limite', /muitas vezes/], [{ campo: 'portal' }, /Confira/], [{ campo: 'outro' }, /Confira/],
  ])('recusa %j do banco vira mensagem', async (recusa, texto) => {
    const c = conta({ salvarPerfil: vi.fn(async () => ({ ok: false, recusa })) });
    const r = await caso.salvarPerfil(contexto(c), { nome_exibicao: 'Cacá', telefone: '' });
    expect(r.ok).toBe(false);
    expect(r.mensagem).toMatch(texto);
  });

  test('preferências: portal só com a página "portal", e o desligado pelo que ficou desmarcado', async () => {
    const c = conta();
    const entrada = { pagina: 'feed' as const, portal: '3', tema: 'claro', densidade: 'compacta', fuso: '', email: ['criado'] };
    await caso.salvarPreferencias(contexto(c), entrada, false);
    expect(c.salvarPreferencias).toHaveBeenLastCalledWith(expect.objectContaining({
      portal: null, emailDesligado: ['estado_alterado', 'atribuido', 'nota_publica', 'aprovacao_decidida', 'sla_alerta'],
    }));
    await caso.salvarPreferencias(contexto(c), { ...entrada, pagina: 'portal' }, true);
    expect(c.salvarPreferencias).toHaveBeenLastCalledWith(expect.objectContaining({ portal: 3 }));
    await caso.salvarPreferencias(contexto(c), { ...entrada, pagina: 'portal', portal: '' }, true);
    expect(c.salvarPreferencias).toHaveBeenLastCalledWith(expect.objectContaining({ portal: null }));
  });

  test('a tela recebe só os fusos que o Intl aceita', async () => {
    const tela = await caso.lerPreferencias(contexto(conta()));
    expect(tela.fusos).toEqual(['America/Sao_Paulo', 'UTC']);
    expect(tela.emailDesligado).toEqual(['sla_alerta']);
  });
});

describe('CT-CP04 cookies da aparência', () => {
  beforeEach(() => {
    loja.set.mockClear();
    loja.delete.mockClear();
  });
  const opcoes = expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });

  test('o valor escolhido grava; o padrão apaga', async () => {
    await gravarAparencia({ tema: 'escuro', densidade: 'compacta' });
    expect(loja.set.mock.calls).toEqual([['feedsm-tema', 'escuro', opcoes], ['feedsm-densidade', 'compacta', opcoes]]);
    await gravarAparencia({ tema: 'sistema', densidade: 'confortavel' });
    expect(loja.delete.mock.calls).toEqual([['feedsm-tema'], ['feedsm-densidade']]);
  });

  test('a entrada sincroniza; falha na leitura apaga; nada lança', async () => {
    await sincronizarAparencia({ conta: conta() } as never);
    expect(loja.set).toHaveBeenCalledTimes(2);
    await sincronizarAparencia({ conta: conta({ lerAparencia: vi.fn(async () => { throw new Error('x'); }) }) } as never);
    expect(loja.delete).toHaveBeenCalledTimes(2);
    loja.delete.mockImplementationOnce(() => { throw new Error('render'); });
    await expect(sincronizarAparencia({} as never)).resolves.toBeUndefined();
  });
});

describe('acesso a dados da conta', () => {
  const cliente = (r: unknown) => ({ rpc: vi.fn(async () => r as { data: unknown; error: unknown }) });

  test('lê pela forma fixa e recusa chave a mais', async () => {
    expect(await dados.lerPerfil(cliente({ data: PERFIL, error: null }))).toEqual(PERFIL);
    await expect(dados.lerPerfil(cliente({ data: { ...PERFIL, id: 'x' }, error: null }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.lerAparencia(cliente({ data: null, error: { code: '42501' } }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(await dados.listarFusos(cliente({ data: { fusos: ['UTC'] }, error: null }))).toEqual(['UTC']);
    expect(await dados.emailDesligado(cliente({ data: { email_desligado: [] }, error: null }))).toEqual([]);
    expect(await dados.exportacoes(cliente({ data: { usadas: 0, limite: 3, libera_em: null }, error: null }))).toMatchObject({ usadas: 0 });
  });

  test('grava e traduz o SQLSTATE; o campo vem do detail', async () => {
    const ok = cliente({ data: { salvo: true }, error: null });
    expect(await dados.salvarPerfil(ok, 'a', 'b')).toEqual({ ok: true });
    expect(ok.rpc).toHaveBeenCalledWith('salvar_meu_perfil', { p_nome_exibicao: 'a', p_telefone: 'b' });
    await dados.salvarPreferencias(ok, { pagina: 'feed', portal: null, tema: 'claro', densidade: 'compacta', fuso: '', emailDesligado: [] });
    expect(ok.rpc).toHaveBeenLastCalledWith('salvar_minhas_preferencias', expect.objectContaining({ p_email_desligado: [] }));
    const erro = (code: string, details?: string) => cliente({ data: null, error: { code, details } });
    expect(await dados.salvarPerfil(erro('42501'), '', '')).toEqual({ ok: false, recusa: 'sem_permissao' });
    expect(await dados.salvarPerfil(erro('54000'), '', '')).toEqual({ ok: false, recusa: 'limite' });
    expect(await dados.salvarPerfil(erro('22023', 'fuso'), '', '')).toEqual({ ok: false, recusa: { campo: 'fuso' } });
    expect(await dados.salvarPerfil(erro('22023'), '', '')).toEqual({ ok: false, recusa: { campo: '' } });
    await expect(dados.salvarPerfil(erro('XX000'), '', '')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.salvarPerfil(cliente({ data: {}, error: null }), '', '')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.salvarPerfil({ rpc: async () => { throw new Error('rede'); } }, '', '')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('Server Actions da conta', () => {
  const formulario = (campos: [string, string][]) => {
    const f = new FormData();
    for (const [k, v] of campos) f.append(k, v);
    return f;
  };
  const entrar = (c: ReturnType<typeof conta>, papeis = ['solicitante']) => {
    sessao = { idCorrelacao: 'id', dados: { conta: c }, autorizacao: { papeis } };
  };
  const PREFERENCIAS: [string, string][] = [
    ['pagina', 'feed'], ['portal', ''], ['tema', 'escuro'], ['densidade', 'compacta'], ['fuso', ''], ['email', 'criado'], ['email', 'atribuido'],
  ];
  beforeEach(() => {
    loja.set.mockClear();
    loja.delete.mockClear();
    revalidatePath.mockClear();
    logErro.mockClear();
  });

  test('perfil: salva, revalida a tela; recusa não revalida', async () => {
    const c = conta();
    entrar(c);
    const f: [string, string][] = [['nome_exibicao', 'Cacá'], ['telefone', 'ramal 1']];
    expect(await acoes.salvarPerfil(null, formulario(f))).toMatchObject({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith('/meu-perfil');
    revalidatePath.mockClear();
    expect(await acoes.salvarPerfil(null, formulario([['nome_exibicao', 'a@b'], ['telefone', 'ramal 1']]))).toMatchObject({ ok: false });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await acoes.salvarPerfil(null, formulario([['nome_exibicao', 'x'.repeat(201)]]))).toMatchObject({ ok: false });
  });

  test('preferências: grava os cookies só no sucesso; entrada fora da forma não chega ao banco', async () => {
    const c = conta();
    entrar(c, ['solicitante', 'agente']);
    expect(await acoes.salvarPreferencias(null, formulario(PREFERENCIAS))).toMatchObject({ ok: true });
    expect(loja.set).toHaveBeenCalledTimes(2);
    expect(c.salvarPreferencias).toHaveBeenCalledWith(expect.objectContaining({
      emailDesligado: ['estado_alterado', 'nota_publica', 'aprovacao_decidida', 'sla_alerta', 'sla_violado'],
    }));
    const recusado = conta({ salvarPreferencias: vi.fn(async () => ({ ok: false, recusa: { campo: 'fuso' } })) });
    entrar(recusado);
    loja.set.mockClear();
    expect(await acoes.salvarPreferencias(null, formulario(PREFERENCIAS))).toMatchObject({ ok: false, campos: { fuso: expect.any(String) } });
    expect(loja.set).not.toHaveBeenCalled();
    expect(await acoes.salvarPreferencias(null, formulario([['tema', 'roxo']]))).toMatchObject({ ok: false });
    expect(recusado.salvarPreferencias).toHaveBeenCalledTimes(1);
  });

  test('banco fora do ar vira mensagem e vai ao log; defeito de código segue', async () => {
    const fora = async () => { throw new FalhaDeDependencia('banco', new Error('x')); };
    entrar(conta({ lerPerfil: vi.fn(fora), emailDesligado: vi.fn(fora) }));
    expect(await acoes.salvarPerfil(null, formulario([]))).toEqual({ ok: false, mensagem: caso.MENSAGENS_DA_CONTA.falha });
    expect(await acoes.salvarPreferencias(null, formulario(PREFERENCIAS))).toEqual({ ok: false, mensagem: caso.MENSAGENS_DA_CONTA.falha });
    expect(logErro.mock.calls.map((c) => c[0])).toEqual(['conta.salvar_perfil_falhou', 'conta.salvar_preferencias_falhou']);
    entrar(conta({ lerPerfil: vi.fn(async () => { throw new TypeError('defeito'); }) }));
    await expect(acoes.salvarPerfil(null, formulario([]))).rejects.toBeInstanceOf(TypeError);
  });
});

describe('CT-CP11 fonte das telas da conta (spec 0030, RF-CP01)', () => {
  const arvore = (pasta: string): string[] => readdirSync(pasta, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? arvore(`${pasta}/${e.name}`) : [`${pasta}/${e.name}`]));
  const arquivos = [...arvore('app/(conta)/meu-perfil'), ...arvore('components/conta')];

  test('sem loading.tsx acima ou dentro, e sem atributo style', () => {
    for (const f of ['app/loading.tsx', 'app/(conta)/loading.tsx', ...arvore('app/(conta)/meu-perfil').filter((a) => a.endsWith('loading.tsx'))]) {
      expect(existsSync(f), f).toBe(false);
    }
    for (const f of arquivos) expect(readFileSync(f, 'utf8'), f).not.toMatch(/\sstyle=/);
  });

  test('toda página confere a sessão antes de ler qualquer coisa', () => {
    const paginas = arvore('app/(conta)/meu-perfil').filter((a) => a.endsWith('page.tsx'));
    expect(paginas).toHaveLength(4);
    for (const f of paginas) {
      const corpo = readFileSync(f, 'utf8').split('export default async function')[1]!;
      expect(corpo.indexOf('await'), f).toBe(corpo.indexOf('await sessaoDaConta()'));
      expect(corpo, f).not.toContain('searchParams');
    }
  });
});
