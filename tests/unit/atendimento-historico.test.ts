import { describe, expect, it } from 'vitest';
import { fraseDaMudanca, tituloDoHistorico } from '@/lib/dominio/atendimento/historico';

describe('textos da aba Histórico (spec 0024, RF-IN11)', () => {
  it('o título concorda com o objeto', () => {
    expect(tituloDoHistorico('registro', 'alteracao')).toBe('Registro alterado');
    expect(tituloDoHistorico('vinculo', 'exclusao')).toBe('Vínculo excluído');
    expect(tituloDoHistorico('nota_privada', 'inclusao')).toBe('Nota privada escrita');
    expect(tituloDoHistorico('nota_publica', 'exclusao')).toBe('Nota pública excluída');
  });

  it('a frase traduz os valores de lista fechada e mostra o vazio', () => {
    expect(fraseDaMudanca('registro', { campo: 'estado', de: null, para: 'em_atendimento' })).toBe('Estado: de vazio para Em atendimento');
    expect(fraseDaMudanca('registro', { campo: 'incidente_grave', de: 'false', para: 'true' })).toBe('Incidente grave: de Não para Sim');
    expect(fraseDaMudanca('registro', { campo: 'motivo_espera', de: 'aguardando_fornecedor', para: null }))
      .toBe('Motivo da espera: de aguardando fornecedor para vazio');
    expect(fraseDaMudanca('registro', { campo: 'campo_novo', de: 'a', para: 'b' })).toBe('campo_novo: de a para b');
  });

  it('o vínculo leva o rótulo do sentido em que é visto', () => {
    expect(fraseDaMudanca('vinculo', { campo: 'causado_por', de: null, para: 'PRB0000001' })).toBe('Causado por: PRB0000001');
    expect(fraseDaMudanca('vinculo', { campo: 'duplicado_de_entrada', de: 'INC0000002', para: null })).toBe('Tem duplicado: INC0000002');
    expect(fraseDaMudanca('vinculo', { campo: 'relacionado', de: null, para: null })).toBe('Relacionado a: ');
  });
});
