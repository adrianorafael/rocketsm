// Telas do console do atendimento (spec 0023, CT-Q07): a guarda pela fonte.
// Toda página de app/(atendimento)/ chama `sessaoDoAtendimento()` antes de
// ler `params` ou `searchParams`; nenhum `loading.tsx` no grupo nem acima
// dele; as Server Actions de app/_acoes/atendimento.ts começam por
// `exigirPapel(ATENDENTES)`; os componentes do cliente não importam valor de
// módulo com Zod nem usam atributo `style`. O e2e confere o resto (CT-Q15).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';

const raiz = join(__dirname, '..', '..');
const grupo = join(raiz, 'app', '(atendimento)');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? arquivos(c) : [c];
  });
}

const paginas = arquivos(grupo).filter((a) => a.endsWith('page.tsx'));

describe('CT-Q07 guarda das páginas do console', () => {
  test('o grupo tem as páginas da spec', () => {
    expect(paginas.map((a) => relative(grupo, a)).sort()).toEqual([
      'atendimento/page.tsx', 'filas/atribuidos-a-mim/page.tsx', 'filas/do-meu-grupo/page.tsx', 'filas/grupos/[grupo]/page.tsx',
      'filas/minhas-tarefas/page.tsx', 'filas/page.tsx', 'incidentes/[numero]/assumir/page.tsx', 'incidentes/[numero]/page.tsx',
      'incidentes/registrar-incidente/page.tsx', 'mudancas/[numero]/page.tsx',
      'mudancas/calendario/page.tsx', 'mudancas/registrar-mudanca/page.tsx',
      'problemas/[numero]/page.tsx', 'problemas/registrar-problema/page.tsx', 'registros/[numero]/page.tsx', 'requisicoes/[numero]/page.tsx', 'requisicoes/registrar-pedido/page.tsx',
      'tarefas/[numero]/page.tsx',
    ]);
  });

  test.each(paginas.map((a) => [relative(grupo, a), a]))('%s chama a guarda antes de params e searchParams', (_nome, arquivo) => {
    const fonte = readFileSync(arquivo, 'utf8');
    // Cada função exportada (a página e generateMetadata) começa pela guarda.
    const funcoes = [...fonte.matchAll(/export (?:default )?async function \w+\([^)]*\)[^{]*\{([\s\S]*?)\n\}/g)].map((m) => m[1] ?? '');
    expect(funcoes.length).toBeGreaterThan(0);
    for (const corpo of funcoes) {
      const guarda = corpo.indexOf('sessaoDoAtendimento()');
      expect(guarda).toBeGreaterThanOrEqual(0);
      for (const leitura of ['await params', 'await searchParams', 'searchParams,', 'params)']) {
        const i = corpo.indexOf(leitura);
        if (i >= 0) expect(i).toBeGreaterThan(guarda);
      }
    }
  });

  test('nenhum loading.tsx no grupo, nem na raiz de app/', () => {
    expect(readdirSync(join(raiz, 'app'))).not.toContain('loading.tsx');
    expect(arquivos(grupo).filter((a) => /loading\.(t|j)sx?$/.test(a)).map((a) => relative(raiz, a))).toEqual([]);
  });

  test('o 404 do grupo existe e não põe um segundo <main> na moldura (R0231-03)', () => {
    const fonte = readFileSync(join(grupo, 'not-found.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(fonte).not.toContain('<main');
    expect(fonte).toContain('Voltar para a fila');
    expect(fonte).toContain('nivel={1}');
  });

  test('o layout confere o papel pela mesma sessão em cache', () => {
    const layout = readFileSync(join(grupo, 'layout.tsx'), 'utf8');
    expect(layout).toContain('await sessaoDoAtendimento()');
    const sessao = readFileSync(join(grupo, '_sessao.ts'), 'utf8');
    expect(sessao).toMatch(/exigirPapel\(PAPEIS_DO_ATENDIMENTO\)/);
    expect(sessao).toContain('cache(');
  });

  test('toda Server Action de atendimento.ts começa por exigirPapel(ATENDENTES)', () => {
    const fonte = readFileSync(join(raiz, 'app', '_acoes', 'atendimento.ts'), 'utf8');
    const exportadas = [...fonte.matchAll(/export async function (\w+)\([^)]*\)[^\n]*\{\n([^\n]*)/g)];
    expect(exportadas.map((m) => m[1]).sort()).toEqual([
      'ajustarPrioridadeNoConsole', 'alterarImpactoNoConsole',
      'assumir', 'assumirPelaTela', 'atribuirNoConsole', 'buscarSolicitantes', 'cancelarNoConsole', 'cancelarPedidoNoConsole', 'classificarRegistro', 'colocarEmEspera',
      'desfazerVinculoNoConsole', 'editarNotaNoConsole', 'escalarNoConsole', 'excluirNotaNoConsole', 'incidenteGraveNoConsole', 'justificarNoConsole',
      'lerMaisAtividade', 'lerMaisDaFila',
      'lerMembrosDoGrupo', 'lerMudancasDoServico', 'lerPreviaDoPedido', 'marcarDuplicadoNoConsole', 'moverNoConsole', 'mudarCopiaNoConsole', 'naoConcluirNoConsole',
      'notaNoConsole', 'novaTarefaNoConsole', 'reabrirNoConsole', 'registrarIncidenteNoConsole', 'resolverFilhosNoConsole', 'resolverNoConsole',
      'responderAosFilhosNoConsole', 'vincularErroConhecido', 'vincularNoConsole',
      'voltarPrioridadeNoConsole',
    ]);
    for (const m of exportadas) {
      const primeira = m[2] ?? '';
      // As da spec 0004 delegam a `daSpec0004`, e as da B2 a `daB2`, que começam pela mesma guarda.
      expect(primeira.includes('exigirPapel(ATENDENTES)') || primeira.includes('daSpec0004(') || primeira.includes('daB2(')).toBe(true);
    }
    expect(fonte).toMatch(/async function daSpec0004[\s\S]*?\{\n\s+const sessao = await exigirPapel\(ATENDENTES\);/);
    expect(fonte).toMatch(/async function daB2[\s\S]*?\{\n\s+const sessao = await exigirPapel\(ATENDENTES\);/);
  });
});

describe('CSP e Zod nos componentes do console', () => {
  const componentes = arquivos(join(raiz, 'components', 'atendimento')).concat(arquivos(grupo));

  test.each(componentes.map((a) => [relative(raiz, a), a]))('%s sem atributo style', (_nome, arquivo) => {
    expect(readFileSync(arquivo, 'utf8')).not.toMatch(/\sstyle=\{/);
  });

  test('Client Component não importa valor de módulo com Zod', () => {
    const comZod = new Set(['@/lib/dominio/atendimento/entradas', '@/lib/dominio/registros/entradas', '@/lib/dominio/autenticacao', '@/lib/dados/atendimento',
      '@/lib/dominio/mudancas/entradas', '@/lib/dados/mudancas', '@/lib/dados/referencias-de-mudanca']);
    for (const arquivo of componentes) {
      const fonte = readFileSync(arquivo, 'utf8');
      if (!fonte.startsWith("'use client'")) continue;
      for (const m of fonte.matchAll(/^import (type )?[^;]*from '([^']+)';/gm)) {
        if (m[1]) continue;
        expect(comZod.has(m[2] ?? ''), `${relative(raiz, arquivo)} importa ${m[2]}`).toBe(false);
      }
    }
  });
});
