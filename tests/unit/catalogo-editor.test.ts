import { describe, expect, it } from 'vitest';
import { problemaDaDefinicao } from '@/lib/dominio/catalogo/definicao';
import {
  definicaoDoEditor, ehEscolha, nomeTecnicoSugerido, operadoresPara, operadorSemValor, valorDaComparacao, variavelEditada,
} from '@/lib/dominio/catalogo/editor-do-formulario';

describe('editor do formulário (spec 0032, TELA-211)', () => {
  it('nome técnico sugerido', () => {
    expect(nomeTecnicoSugerido('Número do patrimônio')).toBe('numero_do_patrimonio');
    expect(nomeTecnicoSugerido('2º andar')).toBe('campo_2_andar');
    expect(nomeTecnicoSugerido('')).toBe('campo');
    expect(nomeTecnicoSugerido('a'.repeat(59) + ' b')).toHaveLength(59);
  });
  it('operações por tipo', () => {
    expect(operadoresPara('numero')).toContain('maior');
    expect(operadoresPara('numero')).not.toContain('contem');
    expect(operadoresPara('texto')).toContain('contem');
    expect(operadoresPara(undefined)).toEqual(['igual', 'diferente', 'preenchida', 'nao_preenchida']);
    expect(operadorSemValor('preenchida')).toBe(true);
    expect(ehEscolha('escolha_unica')).toBe(true);
    expect(ehEscolha('texto')).toBe(false);
  });
  it('valor da comparação pelo tipo citado', () => {
    expect(valorDaComparacao('numero', 'igual', ' 3 ')).toBe(3);
    expect(valorDaComparacao('grupo', 'igual', 'x')).toBe('x');
    expect(valorDaComparacao('numero', 'igual', '')).toBe('');
    expect(valorDaComparacao('sim_nao', 'igual', 'true')).toBe(true);
    expect(valorDaComparacao('sim_nao', 'igual', 'false')).toBe(false);
    expect(valorDaComparacao('sim_nao', 'igual', 'talvez')).toBe('talvez');
    expect(valorDaComparacao('escolha_multipla', 'igual', 'a, b,,')).toEqual(['a', 'b']);
    expect(valorDaComparacao('escolha_multipla', 'igual', ' ')).toEqual([]);
    expect(valorDaComparacao('escolha_multipla', 'contem', 'a')).toBe('a');
    expect(valorDaComparacao('texto', 'igual', ' a ')).toBe(' a ');
  });
  it('ida e volta: a definição lida volta igual e é válida', () => {
    const def = [
      { nome_tecnico: 'motivo', rotulo: 'Motivo', tipo: 'escolha_unica', obrigatoria: true,
        opcoes: [{ valor: 'novo', rotulo: 'Novo' }, { valor: 'troca', rotulo: 'Troca', ativa: false }] },
      { nome_tecnico: 'qtd', rotulo: 'Quantidade', tipo: 'numero', ajuda: 'Até 5', validacao: { minimo: 1, maximo: 5, inteiro: true } },
      { nome_tecnico: 'tags', rotulo: 'Tags', tipo: 'escolha_multipla', opcoes: [{ valor: 'a', rotulo: 'A' }], validacao: { max_escolhas: 1 } },
      { nome_tecnico: 'obs', rotulo: 'Observação', tipo: 'texto',
        condicao_visibilidade: [{ variavel: 'motivo', operador: 'igual', valor: 'troca' }, { variavel: 'qtd', operador: 'maior', valor: 2 }],
        obrigatoria_quando: [{ variavel: 'tags', operador: 'igual', valor: ['a'] }, { variavel: 'motivo', operador: 'preenchida' }] },
      { nome_tecnico: 'ok', rotulo: 'Ok', tipo: 'sim_nao' },
      { nome_tecnico: 'fim', rotulo: 'Fim', tipo: 'texto', condicao_visibilidade: [{ variavel: 'ok', operador: 'igual', valor: false }] },
    ];
    const editadas = def.map((v, i) => variavelEditada(v, `v${i}`));
    const volta = definicaoDoEditor(editadas);
    expect(volta).toEqual(def);
    expect(problemaDaDefinicao(volta)).toBeNull();
  });
  it('variável incompleta ou fora do formato vira estado vazio', () => {
    const e = variavelEditada(null, 'x');
    expect(e).toMatchObject({ nomeTecnico: '', rotulo: '', tipo: 'texto', obrigatoria: false, opcoes: [], visibilidade: [] });
    const f = variavelEditada({ tipo: 'outro', opcoes: [{}, 3], condicao_visibilidade: [{}, 'x'], validacao: { max_caracteres: 10 } }, 'y');
    expect(f.tipo).toBe('texto');
    expect(f.opcoes).toEqual([{ valor: '', rotulo: '', ativa: true }]);
    expect(f.visibilidade).toEqual([{ variavel: '', operador: 'igual', valor: '' }]);
    expect(f.validacao).toEqual({ max_caracteres: '10' });
    expect(variavelEditada({ condicao_visibilidade: 'x' }, 'z').visibilidade).toEqual([]);
  });
  it('validação: vazio sai, texto inválido segue para o banco recusar, booleano só verdadeiro', () => {
    const base = variavelEditada({ nome_tecnico: 'n', rotulo: 'N', tipo: 'numero' }, 'a');
    expect(definicaoDoEditor([{ ...base, validacao: { minimo: '', inteiro: 'false' } }])[0]).not.toHaveProperty('validacao');
    expect(definicaoDoEditor([{ ...base, validacao: { minimo: 'abc' } }])[0]!.validacao).toEqual({ minimo: 'abc' });
    const sim = variavelEditada({ nome_tecnico: 's', rotulo: 'S', tipo: 'sim_nao' }, 'b');
    expect(definicaoDoEditor([{ ...sim, validacao: { minimo: '3' } }])[0]).not.toHaveProperty('validacao');
    expect(definicaoDoEditor([{ ...base, ajuda: '  ', rotulo: ' N ' }])[0]).toEqual({ nome_tecnico: 'n', rotulo: 'N', tipo: 'numero' });
  });
});
