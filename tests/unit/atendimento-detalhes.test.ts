// Edição dos campos do incidente (spec 0023, CT-Q14; R0231-01): o salvamento
// manda só o que a pessoa mudou, e o conflito avança a base sem perder o que
// ela digitou nem devolver o valor antigo dos campos que ela não tocou.
import { describe, expect, test } from 'vitest';
import { camposTocados, iniciarEdicao, rebasear, valoresDosDetalhes } from '@/lib/dominio/atendimento/detalhes';
import { EsquemaClassificar } from '@/lib/dominio/atendimento/entradas';

const inicial = valoresDosDetalhes({ titulo: 'Impressora parada', descricao: 'Uma linha\r\noutra', categoria: { id: 1 }, servico: null, sistemasAfetados: null });

describe('só o que a pessoa mudou', () => {
  test('sem digitar nada, nenhum campo; a quebra de linha do textarea não conta', () => {
    const e = iniciarEdicao(6, inicial);
    expect(camposTocados(e)).toEqual([]);
    expect(camposTocados({ ...e, valores: { ...e.valores, descricao: 'Uma linha\noutra' } })).toEqual([]);
  });

  test('o conflito atualiza o que não foi tocado e guarda o que foi', () => {
    const e = iniciarEdicao(6, inicial);
    const digitado = { ...e, valores: { ...e.valores, sistemasAfetados: 'SAP' } };
    const depois = rebasear(digitado, 7, { ...inicial, titulo: 'Título da Joana', descricao: 'Descrição da Joana' });
    expect(depois.versao).toBe(7);
    expect(depois.valores).toMatchObject({ titulo: 'Título da Joana', descricao: 'Descrição da Joana', sistemasAfetados: 'SAP' });
    expect(depois.mudados).toEqual(['titulo', 'descricao']);
    expect(camposTocados(depois)).toEqual(['sistemasAfetados']);
  });

  test('o campo que os dois mudaram fica com o digitado, avisado; duas releituras somam os mudados', () => {
    const e = iniciarEdicao(6, inicial);
    const digitado = { ...e, valores: { ...e.valores, titulo: 'O meu título' } };
    const um = rebasear(digitado, 7, { ...inicial, titulo: 'Título da Joana' });
    const dois = rebasear(um, 8, { ...inicial, titulo: 'Título da Joana', servicoId: '2' });
    expect(dois.valores).toMatchObject({ titulo: 'O meu título', servicoId: '2' });
    expect(dois.mudados).toEqual(['titulo', 'servicoId']);
    expect(camposTocados(dois)).toEqual(['titulo']);
  });
});

describe('entrada da classificação', () => {
  const base = { tarefaId: '4512', numero: 'INC0004512', versao: '6' };

  test('campo ausente fica indefinido (não mudou); vazio é nulo (apagar)', () => {
    const r = EsquemaClassificar.parse({ ...base, sistemasAfetados: 'SAP', categoriaId: '' });
    expect(r.titulo).toBeUndefined();
    expect(r.descricao).toBeUndefined();
    expect(r.servicoId).toBeUndefined();
    expect(r.categoriaId).toBeNull();
    expect(r.sistemasAfetados).toBe('SAP');
    expect(EsquemaClassificar.parse({ ...base, descricao: '' }).descricao).toBeNull();
  });

  test('título vazio mandado é recusado', () => {
    expect(EsquemaClassificar.safeParse({ ...base, titulo: '' }).success).toBe(false);
  });
});
