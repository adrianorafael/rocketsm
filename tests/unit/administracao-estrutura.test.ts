// Telas de estrutura, grupos, papéis, categorias e serviços (spec 0031):
// CT-M01 a CT-M08. O e2e cobre o resto (`E2E_SO_ADM_ESTRUTURA=1`).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso } from './apoio/supabase-falso';
import { SECOES_DA_ADMINISTRACAO } from '@/components/administracao/secoes';
import {
  acessosAlterados, arvoreEmOrdem, AVISO_DO_SENSIVEL, avisoDeDesativarCategoria, camposOcultosDoGrupo, confirmacaoDoGrupo,
  type GrupoNoFormulario, niveisCompletos, sistemasDoTexto, textoDoUso,
} from '@/lib/dominio/administracao/estrutura-telas';
import { campoCsv, MATRIZ_DE_PERMISSOES, matrizEmCsv } from '@/lib/dominio/administracao/matriz';
import { ROTAS } from '@/lib/rotas';

vi.mock('server-only', () => ({}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

let dados: typeof import('@/lib/dados');
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  dados = await import('@/lib/dados');
});

const raiz = join(__dirname, '..', '..');
function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? arquivos(c) : [c];
  });
}

describe('CT-M01 seções da moldura', () => {
  test('toda seção aponta para uma rota com página, e o Início só marca a própria', () => {
    const paginas = new Set(arquivos(join(raiz, 'app', 'administracao')).filter((a) => a.endsWith('page.tsx'))
      .map((a) => `/${relative(join(raiz, 'app'), a).replace(/\/?page\.tsx$/, '')}`));
    const itens = SECOES_DA_ADMINISTRACAO.flatMap((s) => s.itens);
    for (const i of itens) expect(paginas.has(ROTAS[i.rota]), i.rota).toBe(true);
    expect(new Set(itens.map((i) => i.rota)).size).toBe(itens.length);
    expect(itens[0]).toMatchObject({ rota: 'administracao', exato: true });
    expect(itens.filter((i) => i.exato).map((i) => i.rota)).toEqual(['administracao']);
    for (const r of ['administracao.grupos', 'administracao.papeis', 'administracao.estrutura', 'administracao.categorias', 'administracao.servicos'] as const) {
      expect(itens.some((i) => i.rota === r), r).toBe(true);
    }
  });
});

const GRUPO: GrupoNoFormulario = {
  id: 7, atualizadoEm: '2026-12-20T10:00:00.123456+00:00', nome: 'Rede', descricao: null, finalidade: 'atendimento', email: null,
  paiId: null, visivelParaGrupoPai: false, restrito: false, ativo: true, calendarioId: 3, slaPadraoId: 9, canal: 'teams',
  canalSlackId: null, temFilhos: false, registrosAbertos: 4,
};

describe('CT-M02 os campos que a tela não edita voltam como foram lidos', () => {
  test('edição devolve versão em texto, calendário, SLA e canal', () => {
    expect(camposOcultosDoGrupo(GRUPO)).toEqual({ id: '7', atualizadoEm: GRUPO.atualizadoEm, canal: 'teams', calendarioId: '3', slaPadraoId: '9' });
    expect(camposOcultosDoGrupo({ ...GRUPO, canal: 'slack', canalSlackId: 'C123' })).toMatchObject({ canal: 'slack', canalSlackId: 'C123' });
    expect(camposOcultosDoGrupo(null)).toEqual({ canal: 'nenhum' });
    expect(camposOcultosDoGrupo({ ...GRUPO, calendarioId: null, slaPadraoId: null })).toEqual({ id: '7', atualizadoEm: GRUPO.atualizadoEm, canal: 'teams' });
  });

  test('confirmação só quando muda o restrito ou desativa com registros abertos', () => {
    expect(confirmacaoDoGrupo(GRUPO, false, true)).toBeNull();
    expect(confirmacaoDoGrupo(GRUPO, true, true)).toMatch(/registros sensíveis/);
    expect(confirmacaoDoGrupo({ ...GRUPO, restrito: true }, false, true)).toMatch(/deixará de ser restrito/);
    expect(confirmacaoDoGrupo(GRUPO, false, false)).toMatch(/Há 4 registros abertos/);
    expect(confirmacaoDoGrupo({ ...GRUPO, registrosAbertos: 0 }, false, false)).toBeNull();
    expect(confirmacaoDoGrupo({ ...GRUPO, registrosAbertos: 1 }, false, false)).toMatch(/Há 1 registro aberto atribuído/);
    expect(confirmacaoDoGrupo(null, true, true)).toMatch(/registros sensíveis/);
    expect(confirmacaoDoGrupo(null, false, true)).toBeNull();
    expect(confirmacaoDoGrupo(null, true, true)).toMatch(/registros sensíveis/);
    expect(confirmacaoDoGrupo(null, false, false)).toBeNull();
  });
});

describe('CT-M03 só os níveis alterados', () => {
  test('nada mudou, nada vai; um mudou, só ele vai', () => {
    const lidos = niveisCompletos({ incidente: 'ler_todos', problema: 'nenhum' });
    expect(lidos.requisicao).toBe('atender_atribuidos');
    expect(acessosAlterados(lidos, lidos)).toEqual({});
    expect(acessosAlterados(lidos, { ...lidos, mudanca: 'ler_atribuidos' })).toEqual({ mudanca: 'ler_atribuidos' });
    expect(niveisCompletos({ incidente: 'invalido' }).incidente).toBe('atender_atribuidos');
  });
});

describe('CT-M04 CSV da matriz', () => {
  test('uma linha por funcionalidade mais o cabeçalho, sem fórmula', () => {
    const csv = matrizEmCsv();
    const linhas = csv.trim().split(/\r?\n/);
    expect(linhas.length).toBe(MATRIZ_DE_PERMISSOES.length + 1);
    for (const l of linhas) expect(l).not.toMatch(/^[=+\-@]/);
    expect(campoCsv('=1+1')).not.toMatch(/^=/);
  });
});

describe('CT-M05 texto do uso e a árvore', () => {
  test('número, "Em uso" e "Sem uso"; o aviso diz "ao menos"', () => {
    expect(textoDoUso(1, true)).toBe('1 registro');
    expect(textoDoUso(1200, true)).toBe('1.200 registros');
    expect(textoDoUso(undefined, true)).toBe('Em uso');
    expect(textoDoUso(undefined, false)).toBe('Sem uso');
    expect(avisoDeDesativarCategoria(3)).toBe('Ao menos 3 registros usam esta categoria. Eles não mudam.');
    expect(avisoDeDesativarCategoria(1)).toBe('Ao menos 1 registro usa esta categoria. Eles não mudam.');
    expect(avisoDeDesativarCategoria(undefined)).toMatch(/Eles não mudam/);
    expect(AVISO_DO_SENSIVEL).toBe('Vale para os registros novos. Os que já existem não mudam.');
  });

  test('pai antes dos filhos, irmãos por nome, órfão e ciclo não somem', () => {
    const a = arvoreEmOrdem([
      { id: 3, pai_id: 1, nome: 'Wi-Fi' }, { id: 1, pai_id: null, nome: 'Rede' }, { id: 2, pai_id: null, nome: 'Acesso' },
      { id: 4, pai_id: 1, nome: 'Cabo' }, { id: 5, pai_id: 99, nome: 'Órfã' }, { id: 6, pai_id: 7, nome: 'X' }, { id: 7, pai_id: 6, nome: 'Y' },
    ]);
    expect(a.map((x) => [x.item.id, x.profundidade])).toEqual([[2, 0], [5, 0], [1, 0], [4, 1], [3, 1], [6, 0], [7, 0]]);
  });

  test('sistemas: um por linha, aparados', () => {
    expect(sistemasDoTexto(' ERP \n\nCRM\n')).toEqual(['ERP', 'CRM']);
  });
});

describe('CT-M06 guarda antes dos parâmetros, sem loading.tsx', () => {
  const paginas = ['page.tsx', 'grupos/page.tsx', 'grupos/novo/page.tsx', 'grupos/[grupo]/page.tsx', 'papeis/page.tsx',
    'estrutura-organizacional/page.tsx', 'categorias/page.tsx', 'servicos/page.tsx'].map((p) => join(raiz, 'app', 'administracao', p));
  test('cada função exportada chama sessaoDaAdministracao antes de params, searchParams e leitura', () => {
    for (const p of paginas) {
      const texto = readFileSync(p, 'utf8');
      const funcoes = texto.split(/export (?:default )?async function /).slice(1);
      expect(funcoes.length, p).toBeGreaterThanOrEqual(2);
      for (const f of funcoes) {
        const corpo = f.slice(f.indexOf('{', f.indexOf(')')));
        const guarda = corpo.indexOf('sessaoDaAdministracao()');
        expect(guarda, p).toBeGreaterThan(-1);
        for (const depois of ['await params', 'await searchParams', 'lerComFalha(', 'lerFichaDoGrupo(', 'lerListaDeGrupos(']) {
          const i = corpo.indexOf(depois);
          if (i >= 0) expect(i, `${p}: ${depois}`).toBeGreaterThan(guarda);
        }
      }
    }
  });
  test('nenhum loading.tsx nas pastas novas', () => {
    expect(arquivos(join(raiz, 'app', 'administracao')).filter((a) => /loading\./.test(a))).toEqual([]);
  });
});

describe('CT-M07 a contagem de uso é estrita', () => {
  const ler = async (data: unknown) => {
    cliente = criarClienteFalso({ rpcPor: () => ({ data, error: null }) });
    return dados.criarAcessoDados(cliente as never).configuracao.contarUsoDeCategorias();
  };
  test('aceita a forma, recusa chave a mais e número zero', async () => {
    const r = await ler([{ id: 1, registros: 2 }]);
    expect(r.ok && r.valor).toEqual([{ id: 1, registros: 2 }]);
    expect(chamadasDe(cliente, 'rpc:contar_uso_de_categorias')).toHaveLength(1);
    await expect(ler([{ id: 1, registros: 2, nome: 'x' }])).rejects.toThrow();
    await expect(ler([{ id: 1, registros: 0 }])).rejects.toThrow();
  });
});

describe('CT-M08 nenhum dangerouslySetInnerHTML nas telas da administração', () => {
  test('app e components da administração', () => {
    for (const a of [...arquivos(join(raiz, 'app', 'administracao')), ...arquivos(join(raiz, 'components', 'administracao'))]) {
      expect(readFileSync(a, 'utf8'), a).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });
});
