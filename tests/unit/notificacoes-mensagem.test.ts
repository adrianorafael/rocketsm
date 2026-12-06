// Texto das notificações (spec 0005, CT-S26 a CT-S30): sem título em
// registro sensível (RN-331) e sem corpo de nota (REV-031).
import { describe, expect, test } from 'vitest';
import { fraseDoEvento, montarMensagem } from '@/lib/dominio/notificacoes/mensagem';

const aberto = { numero: 'INC-000042', titulo: '  Impressora do 3º andar  ', sensivel: false };
const sensivel = { numero: 'INC-000043', titulo: 'Assédio na equipe X', sensivel: true };

describe('montarMensagem', () => {
  test('CT-S26 registro comum leva número e título, e o link quando houver', () => {
    const m = montarMensagem({ tipo_evento: 'estado_alterado', resumo: ' Estado alterado para em andamento ', dados: {} }, aberto, 'https://exemplo.test/r/42');
    expect(m.assunto).toBe('[INC-000042] Estado alterado para em andamento');
    expect(m.corpo).toContain('Registro: INC-000042 (Impressora do 3º andar)');
    expect(m.corpo).toContain('Abrir: https://exemplo.test/r/42');
  });

  test('CT-S27 registro sensível nunca mostra o título, nem no assunto nem no corpo', () => {
    const m = montarMensagem({ tipo_evento: 'atribuido', resumo: 'Atribuído a você', dados: {} }, sensivel);
    expect(`${m.assunto}\n${m.corpo}`).not.toContain('Assédio');
    expect(m.corpo).toContain('Registro: INC-000043\n');
    expect(m.corpo).not.toContain('Abrir:');
  });

  test('CT-S28 nota privada tem texto fixo: o resumo não sai', () => {
    const m = montarMensagem({ tipo_evento: 'nota_privada', resumo: 'texto que não deveria sair', dados: { corpo: 'segredo' } }, aberto);
    expect(m.assunto).toBe('[INC-000042] Nova nota interna');
    expect(`${m.assunto}${m.corpo}`).not.toMatch(/não deveria|segredo/);
  });

  test('CT-S29 SLA: alerta com percentual, alerta sem percentual, violação e métrica desconhecida', () => {
    expect(fraseDoEvento({ tipo_evento: 'sla_alerta', resumo: '', dados: { metrica: 'resolucao', percentual: 75 } })).toBe('SLA de resolução em 75% do prazo');
    expect(fraseDoEvento({ tipo_evento: 'sla_alerta', resumo: '', dados: { metrica: 'resposta' } })).toBe('Alerta de SLA de primeira resposta');
    expect(fraseDoEvento({ tipo_evento: 'sla_violado', resumo: '', dados: { metrica: 'resposta' } })).toBe('SLA de primeira resposta violado');
    expect(fraseDoEvento({ tipo_evento: 'sla_violado', resumo: '', dados: { metrica: 7 } })).toBe('SLA de atendimento violado');
  });

  test('CT-S30 assunto limitado a 300 caracteres (coluna de fila_envios)', () => {
    const m = montarMensagem({ tipo_evento: 'nota_publica', resumo: 'x'.repeat(400), dados: {} }, aberto);
    expect(m.assunto).toHaveLength(300);
  });
});
