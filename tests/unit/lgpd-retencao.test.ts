// Retenção por categoria, corte, janela das 03:15 e contagens (spec 0008:
// RF-L01, RF-L02, RF-L04, RF-L06; CT-L01 a CT-L06).
import { describe, expect, test } from 'vitest';
import {
  ACOES, corteDaPolitica, cortePara, INICIO_DA_JANELA, itensDe, janelaDeRetencao, LIMITES_DA_RETENCAO, MENSAGENS_DE_RETENCAO,
  NOME_DO_JOB, restantesDe, somarContagens, UNIDADES, validarMudancaDePrazo, type PoliticaDeRetencao,
} from '@/lib/dominio/lgpd/retencao';

const politica: PoliticaDeRetencao = { categoria: 'notificacoes', acao: 'excluir', unidade: 'dias', prazo: 180, minimo: 7, maximo: 730, ativo: true };

describe('CT-L01 corte em dias e anos (RF-L04)', () => {
  test('dias contam 24 h exatas em UTC', () => {
    expect(cortePara(new Date('2026-03-29T12:00:00Z'), 'dias', 1).toISOString()).toBe('2026-03-28T12:00:00.000Z');
  });
  test('anos preservam dia e hora', () => {
    expect(cortePara(new Date('2026-12-06T10:11:12.345Z'), 'anos', 5).toISOString()).toBe('2021-12-06T10:11:12.345Z');
  });
  test('29/02 menos um ano cai em 28/02; menos quatro continua em 29/02', () => {
    expect(cortePara(new Date('2024-02-29T00:00:00Z'), 'anos', 1).toISOString()).toBe('2023-02-28T00:00:00.000Z');
    expect(cortePara(new Date('2028-02-29T00:00:00Z'), 'anos', 4).toISOString()).toBe('2024-02-29T00:00:00.000Z');
  });
  test('31 de um mês qualquer não transborda', () => {
    expect(cortePara(new Date('2026-12-31T23:59:59Z'), 'anos', 2).toISOString()).toBe('2024-12-31T23:59:59.000Z');
  });
});

describe('CT-L02 política (RF-L01)', () => {
  test('categoria desligada não tem corte', () => {
    expect(corteDaPolitica({ ...politica, ativo: false }, new Date())).toBeNull();
    expect(corteDaPolitica(politica, new Date('2026-12-06T00:00:00Z'))?.toISOString()).toBe('2026-06-09T00:00:00.000Z');
  });
  test('listas fechadas e parâmetros da execução', () => {
    expect(UNIDADES).toEqual(['dias', 'anos']);
    expect(ACOES).toEqual(['excluir', 'anonimizar', 'sinalizar']);
    expect(LIMITES_DA_RETENCAO).toMatchObject({ lote: 500, registros: 100, titulares: 50, orcamentoMs: 30_000, idadePresaSeg: 900 });
    expect(NOME_DO_JOB).toBe('retencao_lgpd');
    expect(INICIO_DA_JANELA).toEqual({ hora: 3, minuto: 15 });
  });
});

describe('CT-L03 mudança de prazo (RF-L02)', () => {
  test('dentro dos limites, com motivo aparado', () => {
    expect(validarMudancaDePrazo(politica, 90, '  Reduzir avisos antigos  ')).toEqual({ ok: true, valor: { prazo: 90, motivo: 'Reduzir avisos antigos' } });
    expect(validarMudancaDePrazo(politica, 7, 'Motivo valido')).toMatchObject({ ok: true });
    expect(validarMudancaDePrazo(politica, 730, 'Motivo valido')).toMatchObject({ ok: true });
  });
  test.each([6, 731, 1.5, Number.NaN])('prazo %s recusado', (prazo) => {
    const r = validarMudancaDePrazo(politica, prazo, 'Motivo valido');
    expect(r.ok ? null : [r.erro.codigo, r.erro.message]).toEqual(['entrada_invalida', MENSAGENS_DE_RETENCAO.prazoForaDosLimites]);
  });
  test.each(['curto', ' '.repeat(20), 'x'.repeat(301)])('motivo recusado', (motivo) => {
    const r = validarMudancaDePrazo(politica, 90, motivo);
    expect(r.ok ? null : r.erro.message).toBe(MENSAGENS_DE_RETENCAO.motivoObrigatorio);
  });
});

describe('CT-L04 e CT-L05 janela diária no fuso (RF-L06)', () => {
  test('São Paulo: 03:14 local ainda não; 03:15 já', () => {
    expect(janelaDeRetencao(new Date('2026-12-06T06:14:59Z'), 'America/Sao_Paulo')).toEqual({ chave: '2026-12-06', liberada: false });
    expect(janelaDeRetencao(new Date('2026-12-06T06:15:00Z'), 'America/Sao_Paulo')).toEqual({ chave: '2026-12-06', liberada: true });
  });
  test('a chave é o dia local, não o de UTC', () => {
    expect(janelaDeRetencao(new Date('2026-12-07T01:00:00Z'), 'America/Sao_Paulo')).toEqual({ chave: '2026-12-06', liberada: true });
    expect(janelaDeRetencao(new Date('2026-12-06T23:30:00Z'), 'Asia/Tokyo')).toEqual({ chave: '2026-12-07', liberada: true });
  });
  test('meia-noite local é 00, não 24', () => {
    expect(janelaDeRetencao(new Date('2026-12-06T00:00:00Z'), 'UTC')).toEqual({ chave: '2026-12-06', liberada: false });
  });
  test('fuso inválido lança (a etapa registra o erro)', () => {
    expect(() => janelaDeRetencao(new Date(), 'Lugar/Nenhum')).toThrow(RangeError);
  });
});

describe('CT-L06 contagens das chamadas', () => {
  test('restantes: número positivo, senão zero', () => {
    expect(restantesDe({ restantes: 12 })).toBe(12);
    expect(restantesDe({ restantes: 0 })).toBe(0);
    expect(restantesDe({ restantes: -1 })).toBe(0);
    expect(restantesDe({ restantes: '3' })).toBe(0);
    expect(restantesDe({ restantes: Number.POSITIVE_INFINITY })).toBe(0);
    expect(restantesDe({})).toBe(0);
  });
  test('itens: soma o que andou, sem restantes, acessos vencidos, adiados nem listas', () => {
    expect(itensDe({ eventos_limite: 2, registros_anonimizados: 1, registros_adiados: 9, titulares_adiados: 3, restantes: 7,
      acessos_dado_pessoal_vencidos: 5, auditoria_particoes_vencidas: ['a'] })).toBe(3);
    expect(itensDe({})).toBe(0);
  });
  test('soma números; restantes, acessos vencidos e listas ficam com o último', () => {
    const total: Record<string, unknown> = {};
    somarContagens(total, { eventos_limite: 2, restantes: 10, acessos_dado_pessoal_vencidos: 4, auditoria_particoes_vencidas: ['a'] });
    somarContagens(total, { eventos_limite: 3, restantes: 0, acessos_dado_pessoal_vencidos: 4, auditoria_particoes_vencidas: [], novo: 1 });
    expect(total).toEqual({ eventos_limite: 5, restantes: 0, acessos_dado_pessoal_vencidos: 4, auditoria_particoes_vencidas: [], novo: 1 });
  });
});
