// Vínculos entre registros (spec 0004: RF-N12; CT-N08; RN-020, RN-024, RN-025, RN-027).
import { describe, expect, test } from 'vitest';
import { MENSAGENS_DE_VINCULO as M } from '@/lib/dominio/registros/mensagens';
import type { TipoDeRegistro } from '@/lib/dominio/registros/tipos';
import { type PontaDoVinculo, validarVinculo } from '@/lib/dominio/registros/vinculos';

let proximo = 1;
function ponta(tipo: TipoDeRegistro, extra: Partial<PontaDoVinculo> = {}): PontaDoVinculo {
  return { id: proximo++, tipo, estado: tipo === 'mudanca' ? 'em_implementacao' : 'novo', loteDemoId: null, paiPorVinculoId: null, temFilhosPorVinculo: false, duplicadoDeId: null, temProblemaCausador: false, ...extra };
}
function mensagem(r: ReturnType<typeof validarVinculo>) {
  if (r.ok) throw new Error('esperava recusa');
  expect(r.erro.codigo).toBe('regra_violada');
  return r.erro.message;
}

describe('vínculos (CT-N08)', () => {
  test('RN-027: consigo mesmo e demonstração com real', () => {
    const a = ponta('incidente');
    expect(mensagem(validarVinculo('relacionado', a, a))).toBe(M.consigoMesmo);
    expect(mensagem(validarVinculo('relacionado', a, ponta('incidente', { loteDemoId: 'lote' })))).toBe(M.demonstracaoComReal);
  });

  test('causado_por: INC para CHG ou PRB e PRB para CHG, nada mais (CT-PB03)', () => {
    expect(validarVinculo('causado_por', ponta('incidente'), ponta('mudanca')).ok).toBe(true);
    expect(validarVinculo('causado_por', ponta('incidente'), ponta('problema')).ok).toBe(true);
    expect(validarVinculo('causado_por', ponta('problema'), ponta('mudanca')).ok).toBe(true);
    expect(mensagem(validarVinculo('causado_por', ponta('mudanca'), ponta('problema')))).toBe(M.causadoPor);
    expect(mensagem(validarVinculo('causado_por', ponta('problema'), ponta('problema')))).toBe(M.causadoPor);
    expect(mensagem(validarVinculo('causado_por', ponta('problema'), ponta('incidente')))).toBe(M.causadoPor);
    expect(mensagem(validarVinculo('causado_por', ponta('problema'), ponta('mudanca', { estado: 'rascunho' })))).toBe(M.mudancaNaoCausa);
    expect(mensagem(validarVinculo('causado_por', ponta('incidente'), ponta('incidente')))).toBe(M.causadoPor);
  });

  test('RN-021: um INC aponta no máximo um PRB; CHG fora do limite; vários INC para o mesmo PRB', () => {
    const comProblema = ponta('incidente', { temProblemaCausador: true });
    expect(mensagem(validarVinculo('causado_por', comProblema, ponta('problema')))).toBe(M.umProblemaPorIncidente);
    expect(validarVinculo('causado_por', comProblema, ponta('mudanca')).ok).toBe(true);
    expect(validarVinculo('relacionado', comProblema, ponta('problema')).ok).toBe(true);
    const prb = ponta('problema');
    expect(validarVinculo('causado_por', ponta('incidente'), prb).ok).toBe(true);
    expect(validarVinculo('causado_por', ponta('incidente'), prb).ok).toBe(true);
  });

  test('RN-020: resolve só de CHG para PRB', () => {
    expect(validarVinculo('resolve', ponta('mudanca'), ponta('problema')).ok).toBe(true);
    expect(mensagem(validarVinculo('resolve', ponta('incidente'), ponta('problema')))).toBe(M.resolve);
    expect(mensagem(validarVinculo('resolve', ponta('mudanca'), ponta('incidente')))).toBe(M.resolve);
  });

  test('RN-024: duplicado do mesmo tipo, original aberto, sem ciclo', () => {
    const a = ponta('incidente');
    expect(validarVinculo('duplicado_de', a, ponta('incidente', { estado: 'resolvido' })).ok).toBe(true);
    expect(mensagem(validarVinculo('duplicado_de', a, ponta('problema')))).toBe(M.mesmoTipo);
    expect(mensagem(validarVinculo('duplicado_de', a, ponta('incidente', { estado: 'fechado' })))).toBe(M.originalEncerrado);
    expect(mensagem(validarVinculo('duplicado_de', a, ponta('incidente', { duplicadoDeId: a.id })))).toBe(M.ciclo);
  });

  test('RN-025 e RN-027: pai_filho do mesmo tipo, um pai só, sem neto e sem ciclo', () => {
    const pai = ponta('incidente');
    expect(validarVinculo('pai_filho', pai, ponta('incidente')).ok).toBe(true);
    expect(mensagem(validarVinculo('pai_filho', pai, ponta('mudanca')))).toBe(M.mesmoTipo);
    const filho = ponta('incidente');
    expect(mensagem(validarVinculo('pai_filho', { ...pai, paiPorVinculoId: filho.id }, filho))).toBe(M.ciclo);
    expect(mensagem(validarVinculo('pai_filho', pai, ponta('incidente', { paiPorVinculoId: 999 })))).toBe(M.jaTemPai);
    expect(mensagem(validarVinculo('pai_filho', ponta('incidente', { paiPorVinculoId: 998 }), ponta('incidente')))).toBe(M.semNeto);
    expect(mensagem(validarVinculo('pai_filho', pai, ponta('incidente', { temFilhosPorVinculo: true })))).toBe(M.semNeto);
  });

  test('relacionado liga qualquer par', () => {
    expect(validarVinculo('relacionado', ponta('tarefa_incidente'), ponta('mudanca')).ok).toBe(true);
  });
});
