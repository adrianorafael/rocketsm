// Spec 0029, fase A (CT-CO15 e a parte de unidade de CT-CO02, CT-CO03,
// CT-CO05, CT-CO07 e CT-CO19): a guarda das páginas da base pela fonte, a barra
// de formatação, os números, os filtros da URL, o teto e o limite da prévia, a
// resolução de registro por número e a recusa das ações por papel.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ env: {} }));
const sessao = vi.hoisted(() => ({ papeis: [] as string[] }));
vi.mock('@/lib/sessao', () => ({
  contextoDaRequisicao: vi.fn(),
  exigirSessao: vi.fn(),
  exigirPapel: async (papeis: string[]) => {
    if (!sessao.papeis.some((p) => papeis.includes(p))) throw new Error('403');
    throw new Error('passou da guarda');
  },
}));

const { acharProblema, acharRegistroVinculavel, previaDoTexto } = await import('@/lib/casos-de-uso/conhecimento/telas');
const { consultaDaLista, queryDaLista } = await import('@/lib/dominio/conhecimento/lista');
const { formatar, numeroDeArtigoCanonico, TETO_DA_PREVIA } = await import('@/lib/dominio/conhecimento/telas');
const { MENSAGENS_DE_CONHECIMENTO: M } = await import('@/lib/dominio/conhecimento/mensagens');

const raiz = join(__dirname, '..', '..');
const grupo = join(raiz, 'app', '(consulta)');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? arquivos(c) : [c];
  });
}

const paginas = arquivos(grupo).filter((a) => a.endsWith('page.tsx'));

describe('CT-CO15 guarda das páginas da base', () => {
  test('o grupo tem as páginas das duas fases', () => {
    expect(paginas.map((a) => relative(grupo, a)).sort()).toEqual([
      'buscar/page.tsx',
      'conhecimento/[numero]/editar/page.tsx', 'conhecimento/[numero]/page.tsx',
      'conhecimento/escrever-artigo/page.tsx', 'conhecimento/page.tsx',
    ]);
  });

  test.each(paginas.map((a) => [relative(grupo, a), a]))('%s chama a guarda antes de params e searchParams', (nome, arquivo) => {
    const fonte = readFileSync(arquivo, 'utf8');
    const funcoes = [...fonte.matchAll(/export (?:default )?async function \w+\([^)]*\)[^{]*\{([\s\S]*?)\n\}/g)].map((m) => m[1] ?? '');
    expect(funcoes.length).toBeGreaterThan(0);
    for (const corpo of funcoes) {
      const guarda = corpo.indexOf('await sessaoDaBase()');
      expect(guarda).toBeGreaterThanOrEqual(0);
      for (const leitura of ['params).', 'await params', 'await searchParams']) {
        const i = corpo.indexOf(leitura);
        if (i >= 0) expect(i).toBeGreaterThan(guarda);
      }
      // As telas de escrita recusam o auditor antes de ler qualquer coisa.
      if (nome.includes('editar') || nome.includes('escrever')) {
        expect(corpo.indexOf('exigirPapel(PAPEIS_QUE_ESCREVEM)')).toBeGreaterThan(guarda);
      }
    }
  });

  test('nenhum loading.tsx no grupo', () => {
    expect(arquivos(grupo).filter((a) => /loading\.(t|j)sx?$/.test(a)).map((a) => relative(raiz, a))).toEqual([]);
  });

  test('o layout e a sessão conferem o papel uma vez', () => {
    expect(readFileSync(join(grupo, 'layout.tsx'), 'utf8')).toContain('await sessaoDaBase()');
    const sessao = readFileSync(join(grupo, '_sessao.ts'), 'utf8');
    expect(sessao).toMatch(/exigirPapel\(PAPEIS_DA_BASE\)/);
    expect(sessao).toContain('cache(');
  });

  test('o componente de cliente não importa valor de módulo com Zod', () => {
    for (const a of arquivos(join(raiz, 'components', 'consulta'))) {
      const fonte = readFileSync(a, 'utf8');
      expect(fonte, a).not.toMatch(/^import (?!type)[^;]*from '@\/lib\/(dominio\/conhecimento\/(entradas|versoes)|casos-de-uso|dados)/m);
    }
  });

  test('as ações novas começam pela guarda de papel', () => {
    const fonte = readFileSync(join(raiz, 'app', '_acoes', 'conhecimento.ts'), 'utf8');
    const corpo = (nome: string) => new RegExp(`export async function ${nome}\\([\\s\\S]*?\\n\\}`).exec(fonte)?.[0] ?? '';
    expect(corpo('previaDoArtigo')).toContain('exigirPapel(ATENDIMENTO)');
    expect(corpo('conferirProblemaDoArtigo')).toContain('comPapel(ATENDIMENTO)');
    expect(corpo('vincularArtigoPorNumero')).toContain('comPapel(ATENDIMENTO)');
  });
});

describe('barra de formatação (CT-CO03)', () => {
  test('o título entra como "# " no começo da linha', () => {
    expect(formatar('abc\ndef', 5, 5, 'titulo').texto).toBe('abc\n# def');
  });
  test('lista vale para as linhas inteiras da seleção', () => {
    expect(formatar('a\nb\nc', 2, 5, 'item').texto).toBe('a\n- b\n- c');
    expect(formatar('', 0, 0, 'titulo').texto).toBe('# Título da seção');
  });
  test('negrito envolve a seleção', () => {
    expect(formatar('um dois', 3, 7, 'negrito').texto).toBe('um **dois**');
  });
});

describe('número e filtros (CT-CO02)', () => {
  test('só o número do artigo, em maiúsculas', () => {
    expect(numeroDeArtigoCanonico('kb0000001')).toBe('KB0000001');
    expect(numeroDeArtigoCanonico('INC0000001')).toBeNull();
    expect(numeroDeArtigoCanonico('KB1')).toBeNull();
  });
  test('valor desconhecido na URL é ignorado, e a query volta igual', () => {
    const c = consultaDaLista({ termo: ' senha ', estado: 'xx', categoria: '3', visibilidade: 'portal', erro_conhecido: 'true', pagina: '0' });
    expect(c).toEqual({ termo: 'senha', estado: null, categoriaId: 3, visibilidade: 'portal', erroConhecido: true, revisaoPedida: null, pagina: 1 });
    expect(queryDaLista(c)).toBe('?termo=senha&categoria=3&visibilidade=portal&erro_conhecido=true');
    expect(queryDaLista(consultaDaLista({}))).toBe('');
  });
});

function contexto(reservar: () => Promise<{ cabe: boolean }>, achado: unknown = null) {
  return {
    usuarioId: 'u1', idCorrelacao: 'c1', agora: () => new Date(),
    dados: { limite: { reservar }, conhecimento: { acharRegistroPorNumero: vi.fn(async () => achado) } },
  } as unknown as Parameters<typeof previaDoTexto>[0];
}

describe('prévia (CT-CO19, C7)', () => {
  test('acima do teto não gasta o limite nem renderiza', async () => {
    const reservar = vi.fn(async () => ({ cabe: true }));
    const r = await previaDoTexto(contexto(reservar), 'a'.repeat(TETO_DA_PREVIA + 1), null, () => undefined);
    expect(r.ok).toBe(false);
    expect(reservar).not.toHaveBeenCalled();
  });
  test('sem vez ou sem limitador, recusa e avisa', async () => {
    const avisos: string[] = [];
    const semVez = await previaDoTexto(contexto(async () => ({ cabe: false })), 'oi', null, (e) => avisos.push(e));
    const caiu = await previaDoTexto(contexto(async () => { throw new Error('x'); }), 'oi', null, (e) => avisos.push(e));
    expect([semVez.ok, caiu.ok]).toEqual([false, false]);
    expect(avisos).toEqual(['conhecimento.previa_limitada', 'conhecimento.previa_sem_limite']);
  });
  test('imagem externa vira link e HTML cru sai escapado', async () => {
    const r = await previaDoTexto(contexto(async () => ({ cabe: true })), '![a](https://fora.example/x.png) <img src=x>', 'https://projeto.example', () => undefined);
    expect(r.ok && r.valor).not.toContain('<img');
    expect(r.ok && r.valor).toContain('href="https://fora.example/x.png"');
  });
});

describe('registro pelo número (CT-CO05, CT-CO07)', () => {
  const cabe = async () => ({ cabe: true });
  test('invisível, inexistente e outro tipo respondem igual para o problema', async () => {
    const nada = await acharProblema(contexto(cabe, null), 'PRB0000001');
    const outro = await acharProblema(contexto(cabe, { id: 1, numero: 'INC0000001', titulo: 't', tipo: 'incidente' }), 'INC0000001');
    const forma = await acharProblema(contexto(cabe), 'qualquer coisa');
    for (const r of [nada, outro, forma]) expect(r.ok ? '' : r.erro.message).toBe(M.registroNaoEncontrado);
  });
  test('vincular: o tipo só aparece para registro visível', async () => {
    const nada = await acharRegistroVinculavel(contexto(cabe, null), 'CHG0000001');
    expect(nada.ok ? '' : nada.erro.message).toBe(M.registroNaoEncontrado);
    const tipo = await acharRegistroVinculavel(contexto(cabe, { id: 1, numero: 'CHG0000001', titulo: 't', tipo: 'mudanca' }), 'chg0000001');
    expect(tipo.ok ? '' : tipo.erro.message).toBe(M.tipoNaoVincula);
  });
});

describe('chamada direta das ações (CT-CO19)', () => {
  const escritas = [
    'previaDoArtigo', 'conferirProblemaDoArtigo', 'vincularArtigoPorNumero', 'criarArtigo', 'salvarArtigo',
    'definirVisibilidadeDoArtigo', 'publicarArtigo', 'arquivarArtigo', 'duplicarArtigo', 'restaurarVersaoDoArtigo',
  ] as const;
  test('solicitante e auditora são recusados em toda escrita; quem escreve passa da guarda', async () => {
    const acoes = await import('@/app/_acoes/conhecimento');
    for (const nome of escritas) {
      for (const papeis of [[], ['auditor']]) {
        sessao.papeis = papeis;
        await expect(acoes[nome](null, new FormData()), nome).rejects.toThrow('403');
      }
      sessao.papeis = ['administrador'];
      await expect(acoes[nome](null, new FormData()), nome).rejects.toThrow('passou da guarda');
    }
  });
});
