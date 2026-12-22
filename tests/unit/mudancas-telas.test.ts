// Telas de mudança do atendimento (spec 0026, CT-MU01, 03, 04, 08 e 09): as
// rotas, as ações do cabeçalho por estado, a soma do questionário contra as
// fixtures do SQL e a guarda, a CSP e o Zod pela fonte. O resto é do e2e.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, test } from 'vitest';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import type { ContextoDeMudanca } from '@/lib/dominio/mudancas/guardas';
import { LIMITES_DE_MUDANCA } from '@/lib/dominio/mudancas/entradas';
import { MENSAGENS_DE_MUDANCA as M } from '@/lib/dominio/mudancas/mensagens';
import {
  acoesDaMudanca, campoDeBrasilia, instanteDeBrasilia, JUSTIFICATIVA_DA_TELA, justificativasDoAvanco, respostasDoFormulario, somaDoRisco, textoDaSobreposicao,
  type PedidoDeAcoes, type QuemNaMudanca,
} from '@/lib/dominio/mudancas/tela';
import { destinosPossiveis } from '@/lib/dominio/registros/maquina';
import { rota } from '@/lib/rotas';

const raiz = join(__dirname, '..', '..');

describe('CT-MU01 rotas', () => {
  test('as telas novas têm rota própria e o detalhe é a rota `mudanca`', () => {
    expect(rota('mudancas.calendario')).toBe('/mudancas/calendario');
    expect(rota('mudancas.registrar')).toBe('/mudancas/registrar-mudanca');
    expect(rota('mudanca', { numero: 'CHG0000412' })).toBe('/mudancas/CHG0000412');
  });

  test('número fora do padrão não vira rota de detalhe', () => {
    expect(numeroCanonico('chg0000412')).toBe('CHG0000412');
    expect(numeroCanonico('chg1')).toBeNull();
    expect(rotaDoNumero('CHG0000412')).toBe('mudanca');
    expect(rotaDoNumero('INC0000001')).not.toBe('mudanca');
  });
});

const AGORA = new Date('2026-12-01T12:00:00Z');
const contexto = (o: Partial<ContextoDeMudanca> = {}): ContextoDeMudanca => ({
  id: 1, variante: 'normal', risco: 'medio', pontuacaoRisco: 8, riscoElevado: null, camposFaltando: [],
  janelaInicio: new Date('2026-12-10T00:00:00Z'), janelaFim: new Date('2026-12-10T02:00:00Z'), janelaAprovada: true,
  modeloSituacao: 'ativo', modeloJanelaMaximaMinutos: 240, conflitos: [], justificativaConflito: false, congelamento: null,
  excecaoCongelamento: false, diasUteisAteJanela: 7, justificativaForaDoPrazo: false, ctaskPlanejamentoAbertas: 0,
  ctaskImplementacaoAbertas: 0, ctaskAbertas: 0, aprovacoesPendentes: 0, aprovacaoConcluida: true, resultado: null,
  licoesTamanho: 0, revisaoPreenchida: false, incidentesCausados: 0, ...o,
});
const NINGUEM: QuemNaMudanca = { atende: false, gestor: false, responsavel: false, solicitante: false };
const pedido = (o: Omit<Partial<PedidoDeAcoes>, 'quem'> & { quem?: Partial<QuemNaMudanca> }): PedidoDeAcoes => ({
  estado: 'rascunho', variante: 'normal', contexto: contexto(), agora: AGORA, ...o, quem: { ...NINGUEM, ...o.quem },
});
const ids = (p: PedidoDeAcoes) => acoesDaMudanca(p).map((a) => a.id);

describe('CT-MU03 ações do cabeçalho', () => {
  test('rascunho normal: o responsável envia para avaliação e cancela; quem só lê não age', () => {
    expect(ids(pedido({ quem: { atende: true, responsavel: true } }))).toEqual(['avaliar', 'cancelar']);
    expect(ids(pedido({}))).toEqual([]);
  });

  test('avaliação: aprovar o envio é do gestor; a responsável não vê o botão', () => {
    expect(ids(pedido({ estado: 'avaliacao', quem: { atende: true, responsavel: true } }))).not.toContain('enviar_aprovacao');
    expect(ids(pedido({ estado: 'avaliacao', quem: { gestor: true } }))).toEqual(['enviar_aprovacao', 'devolver', 'elevar', 'cancelar']);
  });

  test('toda ação oferecida leva a um destino do grafo', () => {
    const alvo: Record<string, string> = { avaliar: 'avaliacao', enviar_aprovacao: 'aguardando_aprovacao', agendar: 'agendada', iniciar: 'em_implementacao', devolver: 'rascunho', revisar: 'em_revisao', fechar: 'fechada', cancelar: 'cancelada' };
    const todos: QuemNaMudanca = { atende: true, gestor: true, responsavel: true, solicitante: true };
    for (const variante of ['normal', 'padrao', 'emergencial'] as const) {
      for (const estado of ['rascunho', 'avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao', 'em_revisao', 'fechada', 'cancelada']) {
        const destinos = destinosPossiveis('mudanca', variante, estado);
        for (const id of ids(pedido({ estado, variante, quem: todos }))) {
          if (alvo[id]) expect(destinos, `${variante} ${estado} ${id}`).toContain(alvo[id]);
        }
        if (estado === 'fechada' || estado === 'cancelada') expect(ids(pedido({ estado, variante, quem: todos }))).toEqual([]);
      }
    }
  });

  test('início antes da tolerância: desabilitado para o responsável, com justificativa para o gestor; depois do fim, expirada', () => {
    const agendada = (quem: Partial<QuemNaMudanca>, agora = AGORA) => acoesDaMudanca(pedido({ estado: 'agendada', quem, agora })).find((a) => a.id === 'iniciar')!;
    expect(agendada({ responsavel: true }).habilitada).toBe(false);
    expect(agendada({ responsavel: true }).motivo).toContain(M.inicioCedo);
    expect(agendada({ gestor: true })).toMatchObject({ habilitada: true, pedeJustificativaDeInicio: true });
    expect(agendada({ gestor: true }, new Date('2026-12-11T00:00:00Z'))).toMatchObject({ habilitada: false, motivo: M.janelaExpirada });
  });

  test('guarda que falta aparece como botão desabilitado com o motivo', () => {
    const [avaliar] = acoesDaMudanca(pedido({ contexto: contexto({ camposFaltando: ['plano_teste'] }), quem: { atende: true, responsavel: true } }));
    expect(avaliar).toMatchObject({ id: 'avaliar', habilitada: false });
    expect(avaliar!.motivo).not.toBeNull();
  });

  test('o avanço pede a justificativa também com conflito só oculto, e fora do prazo só na avaliação', () => {
    expect(justificativasDoAvanco(contexto(), 'rascunho', 'avaliacao', 0, 1)).toEqual({ conflito: true, foraDoPrazo: false });
    expect(justificativasDoAvanco(contexto({ justificativaConflito: true }), 'rascunho', 'avaliacao', 1, 1).conflito).toBe(false);
    expect(justificativasDoAvanco(contexto({ diasUteisAteJanela: 1 }), 'avaliacao', 'aguardando_aprovacao', 0, 0).foraDoPrazo).toBe(true);
    expect(justificativasDoAvanco(contexto({ diasUteisAteJanela: 1 }), 'rascunho', 'avaliacao', 0, 0).foraDoPrazo).toBe(false);
  });

  test('os limites da justificativa na tela são os do servidor', () => {
    expect(JUSTIFICATIVA_DA_TELA).toEqual({ minima: LIMITES_DE_MUDANCA.justificativaCurtaMinima, maxima: LIMITES_DE_MUDANCA.justificativaCurtaMaxima });
  });
});

type CasoDeRisco = { nome: string; respostas: Record<string, unknown>; criticidade: string | null; pontos: number | null };
const casos = (JSON.parse(readFileSync(join(raiz, 'tests/fixtures/mudancas-casos.json'), 'utf8')) as { risco: CasoDeRisco[] }).risco;

describe('CT-MU04 a soma do questionário é a do banco', () => {
  test.each(casos)('$nome', (c) => {
    const texto = somaDoRisco(c.respostas, c.criticidade);
    // Sem serviço o banco não pontua; a tela mostra a soma parcial e avisa (RF-MU07, G0026-09).
    if (c.pontos === null && c.criticidade === null) expect(texto).toContain('a soma muda com o serviço');
    else if (c.pontos === null) expect(texto).toBeNull();
    else expect(texto).toMatch(new RegExp(`^${c.pontos} de 18 pontos, risco `));
  });

  test('o formulário entrega texto e o domínio recebe a forma do banco; sem serviço, a tela avisa', () => {
    const r = respostasDoFormulario({ usuarios: 'de_50_a_500', indisponibilidade: 'true', historico: 'sucesso', reversao: 'testada' });
    expect(r).toEqual({ usuarios: 'de_50_a_500', indisponibilidade: true, historico: 'sucesso', reversao: 'testada' });
    expect(somaDoRisco(r, null)).toContain('a soma muda com o serviço');
    expect(somaDoRisco({}, 'alta')).toBeNull();
  });

  test('datas da tela são de Brasília e voltam iguais', () => {
    expect(instanteDeBrasilia('2026-12-09T21:00')).toBe('2026-12-10T00:00:00.000Z');
    expect(campoDeBrasilia(new Date('2026-12-10T00:00:00Z'))).toBe('2026-12-09T21:00');
    expect(instanteDeBrasilia('')).toBeNull();
    expect(textoDaSobreposicao(60)).toBe('se sobrepõem por 1 hora');
  });
});

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? arquivos(c) : [c];
  });
}

const paginas = arquivos(join(raiz, 'app', '(atendimento)', 'mudancas')).filter((a) => a.endsWith('page.tsx'));
const componentes = arquivos(join(raiz, 'components', 'atendimento', 'mudancas'));

describe('CT-MU08 guarda antes dos parâmetros', () => {
  test('são as três telas', () => {
    expect(paginas.map((a) => relative(raiz, a)).sort()).toEqual([
      'app/(atendimento)/mudancas/[numero]/page.tsx', 'app/(atendimento)/mudancas/calendario/page.tsx', 'app/(atendimento)/mudancas/registrar-mudanca/page.tsx',
    ]);
  });

  test.each(paginas.map((a) => [relative(raiz, a), a]))('%s', (_nome, arquivo) => {
    const fonte = readFileSync(arquivo, 'utf8');
    const pagina = /export default async function \w+\([\s\S]*?\{\n([\s\S]*?)\n\}/.exec(fonte)?.[1] ?? '';
    const primeira = pagina.indexOf('await sessaoDoAtendimento()');
    expect(primeira).toBeGreaterThanOrEqual(0);
    for (const leitura of ['await params', 'await searchParams']) {
      if (pagina.includes(leitura)) expect(pagina.indexOf(leitura)).toBeGreaterThan(primeira);
    }
  });
});

describe('CT-MU09 CSP e Zod', () => {
  const comZod = ['@/lib/dominio/mudancas/entradas', '@/lib/dominio/registros/entradas', '@/lib/dominio/catalogo/entradas', '@/lib/dados/'];

  test.each(componentes.concat(paginas).map((a) => [relative(raiz, a), a]))('%s', (_nome, arquivo) => {
    const fonte = readFileSync(arquivo, 'utf8');
    expect(fonte).not.toMatch(/\sstyle=\{|next\/image|next\/font|dangerouslySetInnerHTML/);
    if (!fonte.startsWith("'use client'")) return;
    for (const m of fonte.matchAll(/^import (type )?[^;]*?from '([^']+)';/gm)) {
      if (!m[1]) expect(comZod.some((z) => (m[2] ?? '').startsWith(z)), `importa o valor de ${m[2]}`).toBe(false);
    }
  });
});
