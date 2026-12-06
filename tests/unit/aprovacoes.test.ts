// Aprovações (spec 0007, RF-C11 a RF-C13; CT-C31 a CT-C38).
import { describe, expect, test } from 'vitest';
import {
  delegacaoCobre, MENSAGENS_DE_APROVACAO, resultadoDoNivel, validarDecisao, validarDelegacao,
  type EstadoDaAprovacao, type ModoDoNivel, type NovaDelegacao,
} from '@/lib/dominio/aprovacoes/decisao';

const a = (modo: ModoDoNivel, estado: EstadoDaAprovacao) => ({ modo, estado });

describe('CT-C31 e CT-C32: resultado do nível (RN-405, RN-407)', () => {
  test.each([
    [[], null],
    [[a('todos', 'cancelada')], null],
    [[a('todos', 'aprovada'), a('todos', 'pendente')], null],
    [[a('todos', 'aprovada'), a('todos', 'aprovada'), a('todos', 'cancelada')], 'aprovado'],
    [[a('todos', 'rejeitada'), a('todos', 'pendente')], 'rejeitado'],
    [[a('qualquer_um', 'aprovada'), a('qualquer_um', 'pendente')], 'aprovado'],
    [[a('qualquer_um', 'rejeitada'), a('qualquer_um', 'pendente')], null],
    [[a('qualquer_um', 'rejeitada'), a('qualquer_um', 'rejeitada')], 'rejeitado'],
    [[a('qualquer_um', 'aprovada'), a('todos', 'pendente')], null],
    [[a('maioria', 'aprovada'), a('maioria', 'aprovada')], 'aprovado'],
  ] as const)('%j', (lista, esperado) => {
    expect(resultadoDoNivel(lista)).toBe(esperado);
  });
});

describe('CT-C33: decisão (RN-408, RN-426)', () => {
  test('rejeição pede 10 caracteres de motivo', () => {
    const r = validarDecisao('rejeitada', ' curto ', false);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.message).toBe(MENSAGENS_DE_APROVACAO.motivoCurto);
    expect(validarDecisao('rejeitada', null, false).ok).toBe(false);
    expect(validarDecisao('rejeitada', ' sem orçamento ', false)).toEqual({ ok: true, valor: { decisao: 'rejeitada', comentario: 'sem orçamento' } });
  });

  test('aprovação sem comentário; com justificativa exigida, pede texto', () => {
    expect(validarDecisao('aprovada', '  ', false)).toEqual({ ok: true, valor: { decisao: 'aprovada', comentario: null } });
    const r = validarDecisao('aprovada', null, true);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.message).toBe(MENSAGENS_DE_APROVACAO.justificativa);
    expect(validarDecisao('aprovada', 'ok', true).ok).toBe(true);
  });
});

const AGORA = new Date('2026-12-07T12:00:00Z');
const DIA = 86_400_000;
const base: NovaDelegacao = { delegadoId: 'd', inicio: AGORA, fim: new Date(AGORA.getTime() + 7 * DIA), escopo: 'aprovacoes', itens: null, incluiPendentes: true };

describe('CT-C34 e CT-C35: criar delegação (RN-418 a RN-421)', () => {
  test('válida', () => {
    expect(validarDelegacao(base, 'eu', AGORA)).toEqual({ ok: true, valor: base });
  });

  test('não delega para si', () => {
    const r = validarDelegacao(base, 'd', AGORA);
    expect(!r.ok && r.erro.message).toBe(MENSAGENS_DE_APROVACAO.delegadoInvalido);
  });

  test.each([
    ['fim antes do início', { fim: new Date(AGORA.getTime() - 1) }],
    ['fim igual ao início', { fim: AGORA }],
    ['período já terminado', { inicio: new Date(AGORA.getTime() - 3 * DIA), fim: new Date(AGORA.getTime() - DIA) }],
    ['mais de 90 dias', { fim: new Date(AGORA.getTime() + 91 * DIA) }],
  ])('%s', (_, mudanca) => {
    const r = validarDelegacao({ ...base, ...mudanca }, 'eu', AGORA);
    expect(!r.ok && r.erro.message).toBe(MENSAGENS_DE_APROVACAO.periodoInvalido);
  });

  test('escopo itens exige a lista; os demais a descartam', () => {
    expect(validarDelegacao({ ...base, escopo: 'itens', itens: [3] }, 'eu', AGORA).ok).toBe(true);
    for (const d of [{ ...base, escopo: 'itens' as const, itens: [] }, { ...base, escopo: 'itens' as const }, { ...base, itens: [3] }]) {
      const r = validarDelegacao(d, 'eu', AGORA);
      expect(!r.ok && r.erro.message).toBe(MENSAGENS_DE_APROVACAO.escopoInvalido);
    }
  });
});

describe('CT-C36 a CT-C38: a delegação cobre a APR (RN-419, RN-422)', () => {
  const apr = { criadaEm: AGORA, tipoDoRegistro: 'item_requisicao', itemId: 3 };
  const d = { ...base, inicio: new Date(AGORA.getTime() - DIA) };

  test('fora da vigência não cobre', () => {
    expect(delegacaoCobre(d, apr, new Date(d.inicio.getTime() - 1))).toBe(false);
    expect(delegacaoCobre(d, apr, new Date(d.fim.getTime() + 1))).toBe(false);
  });

  test('pendente de antes só com incluiPendentes', () => {
    const antiga = { ...apr, criadaEm: new Date(d.inicio.getTime() - DIA) };
    expect(delegacaoCobre(d, antiga, AGORA)).toBe(true);
    expect(delegacaoCobre({ ...d, incluiPendentes: false }, antiga, AGORA)).toBe(false);
    expect(delegacaoCobre({ ...d, incluiPendentes: false }, apr, AGORA)).toBe(true);
  });

  test.each([
    ['aprovacoes', null, 'mudanca', null, true],
    ['requisicoes', null, 'item_requisicao', 3, true],
    ['requisicoes', null, 'mudanca', null, false],
    ['mudancas', null, 'mudanca', null, true],
    ['mudancas', null, 'item_requisicao', 3, false],
    ['itens', [3, 4], 'item_requisicao', 3, true],
    ['itens', [4], 'item_requisicao', 3, false],
    ['itens', [4], 'mudanca', null, false],
    ['itens', null, 'item_requisicao', 3, false],
  ] as const)('escopo %s %j cobre %s do item %s: %s', (escopo, itens, tipoDoRegistro, itemId, esperado) => {
    expect(delegacaoCobre({ ...d, escopo, itens }, { criadaEm: AGORA, tipoDoRegistro, itemId }, AGORA)).toBe(esperado);
  });
});
