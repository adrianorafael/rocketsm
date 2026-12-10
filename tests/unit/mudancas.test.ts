// Domínio da mudança (spec 0009, RF-P10 a RF-P21; CT-P06 a CT-P14): risco,
// janela, guardas de avanço, entradas e mensagens.
import { describe, expect, test } from 'vitest';
import {
  camposDaMudanca, EsquemaAvancarMudanca, EsquemaCalendario, EsquemaCriarCongelamento, EsquemaElevarRisco,
  EsquemaRegistrarMudanca, EsquemaReprogramarMudanca, EsquemaResultadoMudanca, EsquemaRevisaoPosImplementacao,
  EsquemaSalvarMudanca, EsquemaSalvarModelo, EsquemaSituacaoModelo,
} from '@/lib/dominio/mudancas/entradas';
import { conferirAvancoDeMudanca, type ContextoDeMudanca, type PedidoDeAvanco } from '@/lib/dominio/mudancas/guardas';
import { conferirJanela, duracaoEmMinutos, intervaloDeCalendarioValido, momentoDeInicio } from '@/lib/dominio/mudancas/janela';
import { MENSAGENS_DE_MUDANCA as M } from '@/lib/dominio/mudancas/mensagens';
import { ordemDoRisco, podeElevar, riscoEfetivo } from '@/lib/dominio/mudancas/risco';

const H = 3_600_000;
const AGORA = new Date('2026-12-20T12:00:00Z');
const em = (horas: number) => new Date(AGORA.getTime() + horas * H);

function contexto(c: Partial<ContextoDeMudanca> = {}): ContextoDeMudanca {
  return {
    id: 7, variante: 'normal', risco: 'baixo', pontuacaoRisco: 0, riscoElevado: null, camposFaltando: [],
    janelaInicio: em(2), janelaFim: em(4), janelaAprovada: true, modeloSituacao: null, modeloJanelaMaximaMinutos: null,
    conflitos: [], justificativaConflito: false, congelamento: null, excecaoCongelamento: false, diasUteisAteJanela: 5,
    justificativaForaDoPrazo: false, ctaskPlanejamentoAbertas: 0, ctaskImplementacaoAbertas: 0, ctaskAbertas: 0,
    aprovacoesPendentes: 0, aprovacaoConcluida: true, resultado: null, licoesTamanho: 0, revisaoPreenchida: false,
    incidentesCausados: 0, ...c,
  };
}
const pedido = (de: string, para: string, c: Partial<ContextoDeMudanca> = {}, p: Partial<PedidoDeAvanco> = {}): PedidoDeAvanco => ({
  contexto: contexto(c), de, para, gestor: false, agora: AGORA, ...p,
});
const padrao = { variante: 'padrao' as const, modeloSituacao: 'ativo', modeloJanelaMaximaMinutos: 180 };
const CONGELADO = { nome: 'Fim de ano', inicio: em(0), fim: em(48) };

describe('risco', () => {
  test('ordem e elevação só para cima', () => {
    expect(ordemDoRisco(null)).toBe(0);
    expect(ordemDoRisco('desconhecido')).toBe(0);
    expect(ordemDoRisco('alto')).toBe(3);
    expect(podeElevar('medio', 'alto')).toBe(true);
    expect(podeElevar('alto', 'medio')).toBe(false);
    expect(podeElevar(null, 'baixo')).toBe(true);
  });
  test('risco efetivo: padrão baixo, elevado acima do calculado, médio sem cálculo', () => {
    expect(riscoEfetivo('padrao', 'alto', 'alto')).toBe('baixo');
    expect(riscoEfetivo('normal', 'baixo', 'alto')).toBe('alto');
    expect(riscoEfetivo('normal', 'alto', 'medio')).toBe('alto');
    expect(riscoEfetivo('normal', null, null)).toBe('medio');
    expect(riscoEfetivo('emergencial', null, 'alto')).toBe('alto');
  });
});

describe('janela', () => {
  test('duração e conferência', () => {
    expect(duracaoEmMinutos({ inicio: null, fim: em(1) })).toBeNull();
    expect(duracaoEmMinutos({ inicio: em(0), fim: em(1) })).toBe(60);
    expect(conferirJanela({ inicio: em(0), fim: null })).toBe('incompleta');
    expect(conferirJanela({ inicio: em(1), fim: em(1) })).toBe('fim_antes_do_inicio');
    expect(conferirJanela({ inicio: em(0), fim: em(73) })).toBe('longa_demais');
    expect(conferirJanela({ inicio: em(0), fim: em(72) })).toBeNull();
  });
  test('momento de início: 15 minutos antes até o fim; antes só antecipando; depois nunca', () => {
    const j = { inicio: em(1), fim: em(3) };
    expect(momentoDeInicio(j, new Date(em(1).getTime() - 15 * 60_000), false)).toBe('permitido');
    expect(momentoDeInicio(j, AGORA, false)).toBe('cedo');
    expect(momentoDeInicio(j, AGORA, true)).toBe('antecipado');
    expect(momentoDeInicio(j, em(4), true)).toBe('expirada');
    expect(momentoDeInicio({ inicio: null, fim: null }, AGORA, true)).toBe('expirada');
  });
  test('intervalo do calendário até 92 dias', () => {
    expect(intervaloDeCalendarioValido(AGORA, em(92 * 24))).toBe(true);
    expect(intervaloDeCalendarioValido(AGORA, em(92 * 24 + 1))).toBe(false);
    expect(intervaloDeCalendarioValido(AGORA, AGORA)).toBe(false);
  });
});

describe('guardas de avanço (CT-P06 a CT-P14)', () => {
  test('sair do rascunho com campos faltando lista os rótulos', () => {
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'avaliacao', { camposFaltando: ['janela', 'questionario', 'novo'] })))
      .toBe('Preencha antes de avançar: janela, questionário de risco, novo.');
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'cancelada', { camposFaltando: ['janela'] }))).toBeNull();
  });
  test('conflito pede justificativa gravada ou enviada', () => {
    const c = { conflitos: [9] };
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'avaliacao', c))).toBe(M.conflito);
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'avaliacao', c, { justificativaConflito: 'curta' }))).toBe(M.conflito);
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'avaliacao', c, { justificativaConflito: 'ciente do conflito' }))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'avaliacao', { ...c, justificativaConflito: true }))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', { ...padrao, ...c }))).toBe(M.conflito);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', { ...c, janelaInicio: em(0), janelaFim: em(1) }))).toBeNull();
  });
  test('congelamento barra padrão e normal sem exceção; a emergencial passa', () => {
    const c = { congelamento: CONGELADO };
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', { ...padrao, ...c }))).toBe(M.congelamento('Fim de ano'));
    expect(conferirAvancoDeMudanca(pedido('avaliacao', 'aguardando_aprovacao', c))).toBe(M.congelamento('Fim de ano'));
    expect(conferirAvancoDeMudanca(pedido('avaliacao', 'aguardando_aprovacao', { ...c, excecaoCongelamento: true }))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'aguardando_aprovacao', { ...c, variante: 'emergencial' }))).toBeNull();
  });
  test('3 dias úteis até a janela ou aceite fora do prazo', () => {
    expect(conferirAvancoDeMudanca(pedido('avaliacao', 'aguardando_aprovacao', { diasUteisAteJanela: 2 }))).toBe(M.foraDoPrazo);
    expect(conferirAvancoDeMudanca(pedido('avaliacao', 'aguardando_aprovacao', { diasUteisAteJanela: null }))).toBe(M.foraDoPrazo);
    expect(conferirAvancoDeMudanca(pedido('avaliacao', 'aguardando_aprovacao', { diasUteisAteJanela: 2 }, { justificativaForaDoPrazo: 'aceite fora do prazo' }))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('avaliacao', 'aguardando_aprovacao', { diasUteisAteJanela: 2, justificativaForaDoPrazo: true }))).toBeNull();
  });
  test('planejamento aberto barra a aprovação e a padrão; a reprogramação não', () => {
    const c = { ctaskPlanejamentoAbertas: 1 };
    expect(conferirAvancoDeMudanca(pedido('avaliacao', 'aguardando_aprovacao', c))).toBe(M.planejamentoAberto);
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', { ...padrao, ...c }))).toBe(M.planejamentoAberto);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'aguardando_aprovacao', c))).toBeNull();
  });
  test('agendada: a padrão pelo modelo e pelo máximo; as outras com a aprovação concluída', () => {
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', padrao))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', { ...padrao, modeloSituacao: 'suspenso' }))).toBe(M.modeloInvalido);
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', { ...padrao, modeloJanelaMaximaMinutos: 60 }))).toBe(M.modeloInvalido);
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', { ...padrao, modeloJanelaMaximaMinutos: null }))).toBe(M.modeloInvalido);
    expect(conferirAvancoDeMudanca(pedido('rascunho', 'agendada', { ...padrao, janelaFim: null }))).toBe(M.modeloInvalido);
    expect(conferirAvancoDeMudanca(pedido('aguardando_aprovacao', 'agendada', { aprovacaoConcluida: false }))).toBe(M.semAprovacao);
    expect(conferirAvancoDeMudanca(pedido('aguardando_aprovacao', 'agendada'))).toBeNull();
  });
  test('início: expirada, cedo, antecipação do gestor, janela aprovada e modelo da padrão', () => {
    const agora = { janelaInicio: em(-1), janelaFim: em(1) };
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', { janelaInicio: em(-3), janelaFim: em(-1) }))).toBe(M.janelaExpirada);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao'))).toBe(M.inicioCedo);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', {}, { gestor: true }))).toBe(M.inicioCedo);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', {}, { justificativaInicio: 'parada antecipada' }))).toBe(M.inicioCedo);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', {}, { gestor: true, justificativaInicio: 'parada antecipada' }))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', { ...agora, janelaAprovada: false }))).toBe(M.janelaNaoAprovada);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', { ...padrao, ...agora, janelaAprovada: false }))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', { ...padrao, ...agora, congelamento: CONGELADO }))).toBe(M.modeloOuCongelamento);
    expect(conferirAvancoDeMudanca(pedido('agendada', 'em_implementacao', { ...padrao, ...agora, modeloSituacao: 'inativo' }))).toBe(M.modeloOuCongelamento);
  });
  test('revisão com implementação e teste terminados', () => {
    expect(conferirAvancoDeMudanca(pedido('em_implementacao', 'em_revisao', { ctaskImplementacaoAbertas: 1 }))).toBe(M.implementacaoAberta);
    expect(conferirAvancoDeMudanca(pedido('em_implementacao', 'em_revisao'))).toBeNull();
  });
  test('fechar: resultado, lições, tarefas e revisão da emergencial', () => {
    expect(conferirAvancoDeMudanca(pedido('em_revisao', 'fechada'))).toBe(M.semResultado);
    expect(conferirAvancoDeMudanca(pedido('em_revisao', 'fechada', { resultado: 'falha', licoesTamanho: 29 }))).toBe(M.semLicoes);
    expect(conferirAvancoDeMudanca(pedido('em_revisao', 'fechada', { resultado: 'falha', licoesTamanho: 30, ctaskAbertas: 1 }))).toBe(M.tarefasAbertas);
    expect(conferirAvancoDeMudanca(pedido('em_revisao', 'fechada', { resultado: 'sucesso', variante: 'emergencial' }))).toBe(M.semRevisao);
    expect(conferirAvancoDeMudanca(pedido('em_revisao', 'fechada', { resultado: 'sucesso', variante: 'emergencial', revisaoPreenchida: true }))).toBeNull();
    expect(conferirAvancoDeMudanca(pedido('em_revisao', 'fechada', { resultado: 'sucesso' }))).toBeNull();
  });
});

const REG = { tarefaId: '7', versao: '3' };

describe('entradas', () => {
  test('registrar: modelo só e sempre na padrão', () => {
    const base = { titulo: 'Trocar o certificado', grupoId: '2', descricao: '' };
    expect(EsquemaRegistrarMudanca.safeParse({ ...base, variante: 'padrao', modeloId: '4' }).success).toBe(true);
    expect(EsquemaRegistrarMudanca.safeParse({ ...base, variante: 'padrao' }).success).toBe(false);
    expect(EsquemaRegistrarMudanca.safeParse({ ...base, variante: 'normal', modeloId: '4' }).success).toBe(false);
    expect(EsquemaRegistrarMudanca.safeParse({ ...base, variante: 'normal' }).success).toBe(true);
  });
  test('salvar: só o que veio vai a p_campos; vazio limpa; questionário inteiro', () => {
    const r = EsquemaSalvarMudanca.parse({
      ...REG, justificativa: '', planoTeste: 'Teste de fumaça', tempoReversaoMinutos: '30', servicosAfetados: '3, 4,',
      janelaInicio: '2026-12-20T10:00:00Z', janelaFim: '2026-12-20T12:00:00Z',
      usuarios: 'menos_de_50', indisponibilidade: 'false', historico: 'sucesso', reversao: 'testada',
    });
    expect(camposDaMudanca(r)).toEqual({
      justificativa: null, plano_teste: 'Teste de fumaça', tempo_reversao_minutos: 30, servicos_afetados: [3, 4],
      janela_inicio: '2026-12-20T10:00:00.000Z', janela_fim: '2026-12-20T12:00:00.000Z',
      respostas_risco: { usuarios: 'menos_de_50', indisponibilidade: false, historico: 'sucesso', reversao: 'testada' },
    });
    expect(camposDaMudanca(EsquemaSalvarMudanca.parse({ ...REG, janelaInicio: '', janelaFim: '', indisponibilidade: true, usuarios: 'de_50_a_500', historico: 'nunca', reversao: 'impossivel' })))
      .toMatchObject({ janela_inicio: null, janela_fim: null, respostas_risco: { indisponibilidade: true } });
    expect(camposDaMudanca(EsquemaSalvarMudanca.parse({ ...REG, servicosAfetados: [5] }))).toEqual({ servicos_afetados: [5] });
    expect(EsquemaSalvarMudanca.safeParse({ ...REG, usuarios: 'menos_de_50' }).success).toBe(false);
    expect(EsquemaSalvarMudanca.parse({ ...REG, usuarios: 'menos_de_50', indisponibilidade: 'true', historico: 'nunca', reversao: 'testada' }).indisponibilidade).toBe(true);
    expect(EsquemaSalvarMudanca.safeParse({ ...REG, janelaFim: '2026-12-20T10:00:00Z' }).success).toBe(false);
    expect(EsquemaSalvarMudanca.safeParse({ ...REG, indisponibilidade: 'talvez', usuarios: 'menos_de_50', historico: 'nunca', reversao: 'testada' }).success).toBe(false);
  });
  test('salvar e reprogramar conferem a janela', () => {
    const erro = (e: { success: boolean; error?: { issues: { message: string }[] } }) => e.error?.issues[0]?.message;
    expect(erro(EsquemaSalvarMudanca.safeParse({ ...REG, janelaInicio: '2026-12-20T10:00:00Z' }))).toBe(M.janelaIncompleta);
    expect(erro(EsquemaSalvarMudanca.safeParse({ ...REG, janelaInicio: '2026-12-20T10:00:00Z', janelaFim: '2026-12-20T09:00:00Z' }))).toBe(M.janelaInvertida);
    expect(erro(EsquemaReprogramarMudanca.safeParse({ ...REG, janelaInicio: '2026-12-20T10:00:00Z', janelaFim: '2026-12-24T10:00:00Z' }))).toBe(M.janelaLonga);
    expect(EsquemaReprogramarMudanca.safeParse({ ...REG, janelaInicio: '2026-12-20T10:00:00Z', janelaFim: '2026-12-20T11:00:00Z' }).success).toBe(true);
    expect(EsquemaReprogramarMudanca.safeParse({ ...REG, janelaInicio: 'ontem', janelaFim: '2026-12-20T11:00:00Z' }).success).toBe(false);
  });
  test('avançar, elevar, resultado e revisão', () => {
    expect(EsquemaAvancarMudanca.safeParse({ ...REG, para: 'avaliacao' }).success).toBe(true);
    expect(EsquemaAvancarMudanca.safeParse({ ...REG, para: 'resolvido' }).success).toBe(false);
    expect(EsquemaAvancarMudanca.safeParse({ ...REG, para: 'avaliacao', justificativaConflito: 'curta' }).success).toBe(false);
    expect(EsquemaElevarRisco.safeParse({ ...REG, risco: 'alto', justificativa: 'curta' }).success).toBe(false);
    expect(EsquemaResultadoMudanca.safeParse({ ...REG, resultado: 'sucesso' }).success).toBe(true);
    expect(EsquemaResultadoMudanca.safeParse({ ...REG, resultado: 'falha', licoes: 'pouco' }).success).toBe(false);
    expect(EsquemaResultadoMudanca.safeParse({ ...REG, resultado: 'revertida' }).success).toBe(false);
    expect(EsquemaResultadoMudanca.safeParse({ ...REG, resultado: 'sucesso', inicioReal: '2026-12-20T10:00:00Z', fimReal: '2026-12-20T09:00:00Z' }).success).toBe(false);
    expect(EsquemaResultadoMudanca.safeParse({ ...REG, resultado: 'sucesso', inicioReal: '2026-12-20T10:00:00Z', fimReal: '2026-12-20T11:00:00Z' }).success).toBe(true);
    expect(EsquemaRevisaoPosImplementacao.safeParse({ ...REG, texto: 'x'.repeat(29) }).success).toBe(false);
  });
  test('congelamento, modelo, situação e calendário', () => {
    const cong = { nome: 'Fim de ano', inicio: '2026-12-20T00:00:00Z', fim: '2026-12-31T00:00:00Z', motivo: 'Fechamento contábil' };
    expect(EsquemaCriarCongelamento.parse(cong).servicos).toEqual([]);
    expect(EsquemaCriarCongelamento.safeParse({ ...cong, fim: cong.inicio }).success).toBe(false);
    const modelo = { nome: 'Certificado', planoImplementacao: 'a', planoTeste: 'b', planoReversao: 'c', tempoReversaoMinutos: '30', janelaMaximaMinutos: '120' };
    expect(EsquemaSalvarModelo.parse(modelo).tarefas).toBeUndefined();
    expect(EsquemaSalvarModelo.parse({ ...modelo, tarefas: '[{"titulo":"Renovar","fase":"implementacao","grupoId":2}]' }).tarefas).toEqual([{ titulo: 'Renovar', fase: 'implementacao', grupoId: 2 }]);
    expect(EsquemaSalvarModelo.safeParse({ ...modelo, tarefas: '[{' }).success).toBe(false);
    expect(EsquemaSalvarModelo.safeParse({ ...modelo, tarefas: [{ titulo: 'Rn', fase: 'implementacao', grupoId: 2 }] }).success).toBe(false);
    expect(EsquemaSituacaoModelo.safeParse({ id: '1', situacao: 'ativo' }).success).toBe(true);
    expect(EsquemaCalendario.safeParse({ de: '2026-12-01T00:00:00Z', ate: '2027-04-01T00:00:00Z' }).success).toBe(false);
    expect(EsquemaCalendario.safeParse({ de: '2026-12-01T00:00:00Z', ate: '2026-12-31T00:00:00Z' }).success).toBe(true);
  });
});
