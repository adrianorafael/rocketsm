// Spec 0032, C3 (CT-CA01): a porta TypeScript da definição do formulário e
// da condição da etapa contra as fixtures que o ensaio (ADC01) também lê.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  CODIGOS_DA_DEFINICAO, mensagemDoProblema, problemaDaCondicao, problemaDaDefinicao, type ProblemaDaDefinicao,
} from '@/lib/dominio/catalogo/definicao';

type Caso = { nome: string; definicao?: unknown; grande?: number; esperado: ProblemaDaDefinicao | null };
type CasoDeCondicao = { nome: string; condicao: unknown; esperado: string | null };
const fixtures = JSON.parse(readFileSync('tests/fixtures/definicao-casos.json', 'utf8')) as { casos: Caso[]; condicoes: CasoDeCondicao[] };

const montar = (c: Caso) => (c.grande ? [{ nome_tecnico: 'a', rotulo: 'A', tipo: 'texto', ajuda: 'x'.repeat(c.grande) }] : c.definicao);

describe('CT-CA01 definição', () => {
  test.each(fixtures.casos.map((c) => [c.nome, c] as const))('%s', (_nome, c) => {
    expect(problemaDaDefinicao(montar(c))).toEqual(c.esperado);
  });
});

describe('CT-CA01 condição da etapa', () => {
  test.each(fixtures.condicoes.map((c) => [c.nome, c] as const))('%s', (_nome, c) => {
    expect(problemaDaCondicao(c.condicao)).toBe(c.esperado);
  });
  test('ausente vale', () => expect(problemaDaCondicao(undefined)).toBeNull());
});

describe('mensagens', () => {
  test('todo código tem mensagem com e sem rótulo', () => {
    for (const codigo of CODIGOS_DA_DEFINICAO) {
      for (const posicao of [0, 2]) {
        const com = mensagemDoProblema({ posicao, codigo }, 'Centro de custo');
        const sem = mensagemDoProblema({ posicao, codigo }, null);
        expect(com.length).toBeGreaterThan(10);
        expect(sem.length).toBeGreaterThan(10);
      }
    }
    expect(mensagemDoProblema({ posicao: 3, codigo: 'referencia' }, 'Centro de custo')).toContain('"Centro de custo"');
  });
});
