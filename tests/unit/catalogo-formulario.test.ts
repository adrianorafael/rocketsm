// Formulário dinâmico (spec 0007, RF-C04 e RF-C05; CT-C01 a CT-C12).
import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import {
  aparar, codigoDaFalha, CODIGOS_DE_CAMPO, condicaoVerdadeira, esquemaDaVariavel, esquemaDoFormulario, mensagemDeCampo,
  validarRespostas, type Definicao, type Variavel,
} from '@/lib/dominio/catalogo/formulario';

const HOJE = '2026-12-07';
const tipo: Variavel = { nome_tecnico: 'tipo', rotulo: 'Tipo de acesso', tipo: 'escolha_unica', obrigatoria: true,
  opcoes: [{ valor: 'erp', rotulo: 'ERP' }, { valor: 'email', rotulo: 'E-mail' }] };
const modulo: Variavel = { nome_tecnico: 'modulo', rotulo: 'Qual módulo do ERP?', tipo: 'texto', obrigatoria: true,
  condicao_visibilidade: [{ variavel: 'tipo', operador: 'igual', valor: 'erp' }] };

describe('CT-C01 a CT-C03: visibilidade e obrigatoriedade (RN-062 a RN-065)', () => {
  test('critério de aceite RF-C04: módulo oculto é descartado e a linha é aceita', () => {
    expect(validarRespostas([tipo, modulo], { tipo: 'email', modulo: 'financeiro' }, HOJE)).toEqual({ ok: true, respostas: { tipo: 'email' } });
  });

  test('devolve todos os erros por campo, com mensagem em pt-BR', () => {
    const r = validarRespostas([tipo, { nome_tecnico: 'qtd', rotulo: 'Quantidade', tipo: 'numero' }], { qtd: 'x' }, HOJE);
    expect(r).toEqual({ ok: false, erros: [
      { campo: 'tipo', codigo: 'obrigatoria', mensagem: 'Preencha o campo Tipo de acesso.' },
      { campo: 'qtd', codigo: 'tipo', mensagem: 'O valor de Quantidade não está no formato esperado.' },
    ] });
  });

  test('condição nula, ausente ou vazia é verdadeira; fora do formato é falsa', () => {
    expect(condicaoVerdadeira(null, {})).toBe(true);
    expect(condicaoVerdadeira(undefined, {})).toBe(true);
    expect(condicaoVerdadeira([], {})).toBe(true);
    expect(condicaoVerdadeira({ variavel: 'a' }, {})).toBe(false);
    expect(condicaoVerdadeira([null], {})).toBe(false);
    expect(condicaoVerdadeira(['x'], {})).toBe(false);
  });

  test('igual compara listas elemento a elemento; contem só em lista ou texto', () => {
    expect(condicaoVerdadeira([{ variavel: 'l', operador: 'igual', valor: ['a', 'b'] }], { l: ['a', 'b'] })).toBe(true);
    expect(condicaoVerdadeira([{ variavel: 'l', operador: 'igual', valor: ['a', 'c'] }], { l: ['a', 'b'] })).toBe(false);
    expect(condicaoVerdadeira([{ variavel: 'l', operador: 'igual', valor: ['a'] }], { l: ['a', 'b'] })).toBe(false);
    expect(condicaoVerdadeira([{ variavel: 'n', operador: 'contem', valor: 1 }], { n: 10 })).toBe(false);
    expect(condicaoVerdadeira([{ variavel: 'n', operador: 'maior', valor: 'a' }], { n: 10 })).toBe(false);
    expect(condicaoVerdadeira([{ variavel: 't', operador: 'maior', valor: 'a' }], { t: 'b' })).toBe(true);
    expect(condicaoVerdadeira([{ variavel: 'n', operador: 'menor', valor: 11 }], { n: 10 })).toBe(true);
    expect(condicaoVerdadeira([{ variavel: 't', operador: 'diferente', valor: 'a' }], { t: 'a' })).toBe(false);
    expect(condicaoVerdadeira([{ variavel: 't', operador: 'diferente', valor: 'a' }], { t: 'b' })).toBe(true);
    expect(condicaoVerdadeira([{ variavel: 't', operador: 'diferente', valor: 'a' }], {})).toBe(true);
  });
});

describe('CT-C04 a CT-C09: tipos e limites (RN-061)', () => {
  test('cada código tem mensagem com o rótulo', () => {
    const v = { rotulo: 'Campo X', validacao: { minimo: 1, maximo: 9, min_escolhas: 2, max_escolhas: 3 } };
    for (const c of CODIGOS_DE_CAMPO) expect(mensagemDeCampo(c, v)).toMatch(/\S/);
    expect(mensagemDeCampo('abaixo_do_minimo', v)).toBe('Campo X precisa ser no mínimo 1.');
  });

  test('falha sem código da lista vale tipo', () => {
    const r = z.string().safeParse(1);
    expect(r.success).toBe(false);
    if (!r.success) expect(codigoDaFalha(r.error)).toBe('tipo');
  });

  test('aparar tira só espaço, tabulação e quebra de linha', () => {
    expect(aparar(' \t a b \r\n')).toBe('a b');
    expect(aparar(' a')).toBe(' a');
  });

  test('texto sem máximo próprio vai até 255; data e hora aceita segundos', () => {
    expect(esquemaDaVariavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'texto' }, HOJE).safeParse('x'.repeat(256)).success).toBe(false);
    expect(esquemaDaVariavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'texto_longo', validacao: { max_caracteres: 3 } }, HOJE).safeParse('abcd').success).toBe(false);
    expect(esquemaDaVariavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'data_hora' }, HOJE).safeParse('2026-12-10T10:00:59Z').success).toBe(true);
    expect(esquemaDaVariavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'data_hora' }, HOJE).safeParse('2026-12-10T10:60Z').success).toBe(false);
    expect(esquemaDaVariavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'data_hora' }, HOJE).safeParse('2026-12-10T10:00:60Z').success).toBe(false);
    expect(esquemaDaVariavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'data' }, HOJE).safeParse('0000-01-01').success).toBe(false);
  });

  test('escolha sem lista de opções não aceita nada', () => {
    expect(validarRespostas([{ nome_tecnico: 'e', rotulo: 'E', tipo: 'escolha_unica' }], { e: 'a' }, HOJE))
      .toMatchObject({ ok: false, erros: [{ codigo: 'opcao_invalida' }] });
    expect(validarRespostas([{ nome_tecnico: 'e', rotulo: 'E', tipo: 'escolha_multipla', opcoes: null }], { e: ['a'] }, HOJE))
      .toMatchObject({ ok: false, erros: [{ codigo: 'opcao_invalida' }] });
  });

  test('número sem limites aceita qualquer número; data sem limites aceita qualquer data válida', () => {
    expect(validarRespostas([{ nome_tecnico: 'n', rotulo: 'N', tipo: 'numero', validacao: null }], { n: -3.5 }, HOJE)).toEqual({ ok: true, respostas: { n: -3.5 } });
    expect(validarRespostas([{ nome_tecnico: 'd', rotulo: 'D', tipo: 'data' }], { d: '1990-01-01' }, HOJE)).toEqual({ ok: true, respostas: { d: '1990-01-01' } });
  });
});

describe('CT-C10 a CT-C12: esquema Zod gerado da definição (RF-C05)', () => {
  const def: Definicao = [tipo, modulo];

  test('safeParse devolve as respostas saneadas', () => {
    expect(esquemaDoFormulario(def, HOJE).safeParse({ tipo: 'erp', modulo: '  Fiscal ', x: 1 })).toEqual({ success: true, data: { tipo: 'erp', modulo: 'Fiscal' } });
  });

  test('falha com o nome técnico no caminho e a mensagem em pt-BR', () => {
    const r = esquemaDoFormulario(def, HOJE).safeParse({ tipo: 'erp' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => [i.path, i.message])).toEqual([[['modulo'], 'Preencha o campo Qual módulo do ERP?.']]);
  });

  test('recusa o que não é objeto', () => {
    const r = esquemaDoFormulario(def, HOJE).safeParse(['x']);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe('As respostas precisam ser um objeto.');
  });
});
