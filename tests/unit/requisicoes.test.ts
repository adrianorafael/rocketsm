// Requisição, itens e tarefas (spec 0007, RF-C15 a RF-C18; CT-C23 a CT-C30).
import { describe, expect, test } from 'vitest';
import {
  dentroDoPrazoDeReabertura, desfechoDoItem, estadoDaRequisicao, ESTADOS_DO_ITEM, etapaQueAbre, itemTerminal,
  notaDePedidoDeCancelamento, solicitanteCancelaSozinho, type TarefaDoItem,
} from '@/lib/dominio/requisicoes/fluxo';

describe('CT-C23: estado derivado da REQ (RN-100 a RN-102)', () => {
  test('sem item, aberta', () => {
    expect(estadoDaRequisicao([])).toBe('aberta');
  });

  // Todas as combinações de dois itens: a mesma tabela de privado.calcular_estado_requisicao.
  const pares = ESTADOS_DO_ITEM.flatMap((a, i) => ESTADOS_DO_ITEM.slice(i).map((b) => [a, b] as const));
  test.each(pares)('%s + %s', (a, b) => {
    const esperado = !itemTerminal(a) || !itemTerminal(b)
      ? 'aberta'
      : [a, b].some((e) => e === 'concluido' || e === 'nao_concluido') ? 'concluida' : 'cancelada';
    expect(estadoDaRequisicao([a, b])).toBe(esperado);
    expect(estadoDaRequisicao([b, a])).toBe(esperado);
  });

  test('terminais do item', () => {
    expect(ESTADOS_DO_ITEM.filter(itemTerminal)).toEqual(['concluido', 'nao_concluido', 'rejeitado', 'cancelado']);
  });
});

const t = (ordem: number, estado: TarefaDoItem['estado'], obrigatoria = true): TarefaDoItem => ({ ordem, estado, obrigatoria });

describe('CT-C24 a CT-C26: SCTASK sequenciais e paralelas (RN-109)', () => {
  test('nada pendente, nada abre', () => {
    expect(etapaQueAbre([])).toBeNull();
    expect(etapaQueAbre([t(1, 'concluida')])).toBeNull();
  });

  test('a primeira etapa abre; as paralelas da mesma ordem abrem juntas', () => {
    expect(etapaQueAbre([t(1, 'pendente'), t(1, 'pendente'), t(2, 'pendente')])).toBe(1);
  });

  test('a próxima espera a obrigatória anterior terminar', () => {
    expect(etapaQueAbre([t(1, 'em_atendimento'), t(2, 'pendente')])).toBeNull();
    expect(etapaQueAbre([t(1, 'concluida'), t(2, 'pendente')])).toBe(2);
    expect(etapaQueAbre([t(1, 'cancelada'), t(2, 'pendente')])).toBe(2);
  });

  test('obrigatória não concluída bloqueia; opcional não', () => {
    expect(etapaQueAbre([t(1, 'nao_concluida'), t(2, 'pendente')])).toBeNull();
    expect(etapaQueAbre([t(1, 'nao_concluida', false), t(1, 'em_atendimento', false), t(2, 'pendente')])).toBe(2);
  });
});

describe('CT-C27: desfecho do RITM (RN-111, RN-113)', () => {
  test.each([
    [[], null],
    [[t(1, 'concluida'), t(2, 'aberta')], null],
    [[t(1, 'concluida'), t(2, 'nao_concluida')], 'nao_concluido'],
    [[t(1, 'concluida'), t(2, 'nao_concluida', false)], 'concluido'],
    [[t(1, 'cancelada'), t(2, 'cancelada')], null],
    [[t(1, 'cancelada'), t(2, 'concluida')], 'concluido'],
  ] as const)('%j', (tarefas, esperado) => {
    expect(desfechoDoItem(tarefas)).toBe(esperado);
  });
});

describe('CT-C28: o solicitante cancela sozinho (RN-118, RN-119)', () => {
  test.each([
    ['aguardando_aprovacao', [t(1, 'em_atendimento')], true],
    ['aberto', [], true],
    ['aberto', [t(1, 'aberta'), t(2, 'pendente')], true],
    ['aberto', [t(1, 'em_atendimento')], false],
    ['aberto', [t(1, 'em_espera')], false],
    ['em_atendimento', [], false],
    ['concluido', [], false],
  ] as const)('%s com %j: %s', (estado, tarefas, esperado) => {
    expect(solicitanteCancelaSozinho(estado, tarefas)).toBe(esperado);
  });
});

describe('CT-C29 e CT-C30: reabertura e pedido de cancelamento', () => {
  test('prazo de 5 dias úteis pelo calendário (PEND-027)', () => {
    expect(dentroDoPrazoDeReabertura(null)).toBe(false);
    expect(dentroDoPrazoDeReabertura(0)).toBe(true);
    expect(dentroDoPrazoDeReabertura(5)).toBe(true);
    expect(dentroDoPrazoDeReabertura(6)).toBe(false);
  });

  test('nota pública do pedido de cancelamento (RN-121)', () => {
    expect(notaDePedidoDeCancelamento('  não preciso mais ')).toBe('Pedido de cancelamento: não preciso mais');
  });
});
