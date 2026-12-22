// Domínio do console do atendimento (spec 0023): CT-Q01 a CT-Q04 e CT-Q08.
import { describe, expect, test } from 'vitest';
import { textoDoConflito } from '@/lib/dominio/atendimento/conflito';
import { avisoDoDestino, respostaDisponivel, textoDoBotao } from '@/lib/dominio/atendimento/editor';
import {
  EsquemaClassificar, EsquemaEspera, EsquemaLerMaisAtividade, EsquemaLerMaisDaFila, EsquemaReabrir, EsquemaResolucao,
} from '@/lib/dominio/atendimento/entradas';
import {
  ariaSort, CONSULTA_PADRAO, fichasDaConsulta, filtrosParaRpc, idDoGrupo, lerConsultaDaFila, ordenarPor, queryDaFila, semFiltros,
  textoDeCarregados, textoDoTotal,
} from '@/lib/dominio/atendimento/fila';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { destinosDoMover } from '@/lib/dominio/atendimento/mover';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { duracaoCurta, duracaoUtil, emRisco, textoDoRelogio, type RelogioDaTela } from '@/lib/dominio/atendimento/relogio';
import { PAPEIS_DO_ATENDIMENTO, temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import type { ContextoDeAcao } from '@/lib/dominio/registros/contexto';
import type { Calendario } from '@/lib/dominio/sla/calendario';

describe('consulta da fila (CT-Q01)', () => {
  test('valores conhecidos entram, desconhecidos saem sem erro; ordenação fora da lista volta ao padrão', () => {
    const c = lerConsultaDaFila({ ordenar: 'senha_hash', sentido: 'lado', tipo: 'incidente,banana', prioridade: ['P1', 'P9', 'P1'], sla: 'em-risco,x', estado: 'z' });
    expect(c).toEqual({ ...CONSULTA_PADRAO, tipos: ['incidente'], prioridades: ['P1'], sla: ['em-risco'] });
    expect(lerConsultaDaFila({})).toEqual(CONSULTA_PADRAO);
    expect(lerConsultaDaFila({ ordenar: 'numero', sentido: 'desc', estado: 'todos', tipo: undefined })).toMatchObject({ ordem: 'numero', sentido: 'desc', estado: 'todos' });
    expect(lerConsultaDaFila({ prioridade: ' , P2 ' }).prioridades).toEqual(['P2']);
  });

  test('filtros para a RPC, query string sem padrões e fichas removíveis', () => {
    const c = lerConsultaDaFila({ tipo: 'tarefa', prioridade: 'P2', sla: 'sem-prazo', estado: 'encerrados', ordenar: 'estado', sentido: 'desc' });
    expect(filtrosParaRpc(c)).toEqual({ estado: 'encerrados', tipos: ['tarefa'], prioridades: ['P2'], sla: ['sem_prazo'] });
    expect(filtrosParaRpc(CONSULTA_PADRAO)).toEqual({ estado: 'abertos' });
    expect(queryDaFila(CONSULTA_PADRAO)).toBe('');
    expect(queryDaFila(CONSULTA_PADRAO, { responsavel: 'nenhum' })).toBe('?responsavel=nenhum');
    expect(queryDaFila(c)).toBe('?tipo=tarefa&estado=encerrados&prioridade=P2&sla=sem-prazo&ordenar=estado&sentido=desc');
    const fichas = fichasDaConsulta(c);
    expect(fichas.map((f) => f.rotulo)).toEqual(['Tarefas', 'Encerrados', 'P2', 'Sem prazo']);
    for (const f of fichas) expect(fichasDaConsulta(f.semEla)).toHaveLength(3);
    expect(semFiltros(c)).toEqual({ ...CONSULTA_PADRAO, ordem: 'estado', sentido: 'desc' });
  });

  test('ordenação pelo cabeçalho, aria-sort, totais e id do grupo', () => {
    expect(ordenarPor(CONSULTA_PADRAO, 'prazo').sentido).toBe('desc');
    expect(ordenarPor({ ...CONSULTA_PADRAO, sentido: 'desc' }, 'prazo').sentido).toBe('asc');
    expect(ordenarPor(CONSULTA_PADRAO, 'numero')).toMatchObject({ ordem: 'numero', sentido: 'asc' });
    expect(ariaSort(CONSULTA_PADRAO, 'prazo')).toBe('ascending');
    expect(ariaSort({ ...CONSULTA_PADRAO, sentido: 'desc' }, 'prazo')).toBe('descending');
    expect(ariaSort(CONSULTA_PADRAO, 'numero')).toBe('none');
    expect(textoDoTotal(50, 132, false)).toBe('Mostrando 50 de 132 registros');
    expect(textoDoTotal(1, 1, false)).toBe('Mostrando 1 de 1 registro');
    expect(textoDoTotal(50, 1000, true)).toBe('Mostrando 50 de mais de 1.000 registros');
    expect(textoDeCarregados(50)).toBe('50 registros carregados');
    expect(textoDeCarregados(1)).toBe('1 registro carregado');
    expect(idDoGrupo('12')).toBe(12);
    expect(idDoGrupo('012')).toBeNull();
    expect(idDoGrupo('abc')).toBeNull();
    expect(idDoGrupo('9999999999999999')).toBeNull();
  });
});

const VINTE_E_QUATRO: Calendario = { fuso: 'America/Sao_Paulo', vinteQuatroSete: true, horarios: [], feriados: [] };
const COMERCIAL: Calendario = {
  fuso: 'America/Sao_Paulo', vinteQuatroSete: false, feriados: [],
  horarios: [1, 2, 3, 4, 5].map((d) => ({ diaSemana: d, inicio: '08:00', fim: '12:00' }))
    .concat([1, 2, 3, 4, 5].map((d) => ({ diaSemana: d, inicio: '13:00', fim: '17:00' }))),
};
const AGORA = new Date('2026-12-16T13:00:00Z'); // quarta, 10:00 em São Paulo
const min = (n: number) => new Date(AGORA.getTime() + n * 60_000).toISOString();
const relogio = (r: Partial<RelogioDaTela>): RelogioDaTela => ({
  estado: 'em_curso', prazo_em: min(42), pausado_desde: null, consumido_minutos: 0, meta_minutos: 240, calendario_id: 1, ...r,
});

describe('texto do relógio (CT-Q02)', () => {
  test('vence em, em risco a partir de 75%, atrasado há, em horas e dias úteis', () => {
    expect(textoDoRelogio(relogio({}), VINTE_E_QUATRO, AGORA)).toEqual({ situacao: 'em_risco', texto: 'Vence em 42 min', tom: 'alerta', icone: 'triangle-alert' });
    expect(textoDoRelogio(relogio({ prazo_em: min(185) }), VINTE_E_QUATRO, AGORA)).toEqual({ situacao: 'em_dia', texto: 'Vence em 3 h 5 min', tom: 'informacao', icone: 'clock' });
    expect(textoDoRelogio(relogio({ prazo_em: min(-25) }), VINTE_E_QUATRO, AGORA)).toMatchObject({ situacao: 'atrasado', texto: 'Atrasado há 25 min' });
    expect(textoDoRelogio(relogio({ prazo_em: min(3 * 24 * 60), meta_minutos: 10_000 }), VINTE_E_QUATRO, AGORA).texto).toBe('Vence em 3 dias úteis');
    // Comercial: 8 h úteis por dia; de quarta 10:00 a sexta 10:00 são 16 h úteis, abaixo de 24 h.
    expect(textoDoRelogio(relogio({ prazo_em: min(2 * 24 * 60), meta_minutos: 10_000 }), COMERCIAL, AGORA).texto).toBe('Vence em 16 h');
    // Uma semana depois: 40 h úteis, 5 dias úteis.
    expect(textoDoRelogio(relogio({ prazo_em: min(7 * 24 * 60), meta_minutos: 10_000 }), COMERCIAL, AGORA).texto).toBe('Vence em 5 dias úteis');
    // Sem calendário: minutos corridos.
    expect(textoDoRelogio(relogio({ prazo_em: min(60) }), null, AGORA).texto).toBe('Vence em 1 h');
  });

  test('pausa, cumprido, violado, sem prazo e estado desconhecido', () => {
    expect(textoDoRelogio(relogio({ estado: 'pausado', pausado_desde: min(-30) }), VINTE_E_QUATRO, AGORA).texto).toBe('Em pausa desde 09:30');
    expect(textoDoRelogio(relogio({ estado: 'pausado' }), VINTE_E_QUATRO, AGORA, 'Aguardando usuário').texto).toBe('Em pausa: Aguardando usuário');
    expect(textoDoRelogio(relogio({ estado: 'pausado' }), VINTE_E_QUATRO, AGORA).texto).toBe('Em pausa');
    expect(textoDoRelogio(relogio({ estado: 'cumprido' }), null, AGORA).texto).toBe('Cumprido no prazo');
    expect(textoDoRelogio(relogio({ estado: 'violado', prazo_em: min(-90) }), VINTE_E_QUATRO, AGORA).texto).toBe('Atrasado há 1 h 30 min');
    expect(textoDoRelogio(relogio({ estado: 'violado', concluido_em: min(-1) }), VINTE_E_QUATRO, AGORA)).toMatchObject({ situacao: 'violado', texto: 'Violado' });
    expect(textoDoRelogio(relogio({ estado: 'violado', prazo_em: null }), VINTE_E_QUATRO, AGORA).texto).toBe('Violado');
    expect(textoDoRelogio(relogio({ prazo_em: null }), VINTE_E_QUATRO, AGORA).texto).toBe('Sem prazo');
    expect(textoDoRelogio(null, null, AGORA).texto).toBe('Sem prazo');
    expect(textoDoRelogio(relogio({ estado: 'cancelado' }), null, AGORA).texto).toBe('Sem prazo');
  });

  test('durações e o limiar de risco', () => {
    expect(duracaoCurta(-3)).toBe('0 min');
    expect(duracaoCurta(120)).toBe('2 h');
    expect(duracaoUtil(24 * 60 + 1, VINTE_E_QUATRO)).toBe('1 dia útil');
    expect(duracaoUtil(24 * 60 + 1, { ...COMERCIAL, horarios: [] })).toBe('1 dia útil');
    expect(emRisco(0, 0)).toBe(false);
    expect(emRisco(100, 25)).toBe(true);
    expect(emRisco(100, 26)).toBe(false);
  });
});

const CONTEXTO: ContextoDeAcao = {
  id: 1, numero: 'INC0004512', tipo: 'incidente', estado: 'em_atendimento', versao: 6, motivoEspera: null, variante: null,
  paiId: null, paiTerminal: null, loteDemoId: null, categoriaPreenchida: false, terminoEm: null, diasUteisDesdeTermino: null,
  ehSolicitante: false, ehBeneficiario: false, podeAtender: true, coordena: false, gestorDeMudancas: false, ehResponsavel: true,
  podeLerInterno: true, podeEscreverInterno: true, grupoAtribuidoId: 10, responsavelId: 'x', filhasAbertas: 1, incidenteGrave: false,
  temProblemaVinculado: false, vinculoPaiId: null, temFilhosPorVinculo: false, duplicadoDeId: null,
};

describe('Mover para (CT-Q03)', () => {
  test('destinos do incidente em atendimento, com o diálogo de cada um e o fechado desabilitado', () => {
    const d = destinosDoMover(CONTEXTO, AGORA);
    expect(d.map((x) => [x.para, x.habilitado, x.dialogo])).toEqual([
      ['em_espera', true, 'espera'], ['resolvido', true, 'resolucao'], ['fechado', false, 'nenhum'], ['cancelado', true, 'cancelar'],
    ]);
    expect(d.find((x) => x.para === 'fechado')?.motivo).toBe(A.fechadoComoDuplicado);
    expect(d.find((x) => x.para === 'resolvido')?.rotulo).toBe('Resolvido');
  });

  test('incidente grave sem problema: a resolução fica desabilitada com o motivo', () => {
    const d = destinosDoMover({ ...CONTEXTO, incidenteGrave: true }, AGORA);
    expect(d.find((x) => x.para === 'resolvido')).toMatchObject({ habilitado: false, motivo: expect.stringContaining('problema') });
  });

  test('em espera volta direto; resolvido reabre com diálogo; quem não atende vê tudo desabilitado', () => {
    expect(destinosDoMover({ ...CONTEXTO, estado: 'em_espera' }, AGORA)[0]).toMatchObject({ para: 'em_atendimento', habilitado: true, dialogo: 'nenhum' });
    const resolvido = destinosDoMover({ ...CONTEXTO, estado: 'resolvido' }, AGORA);
    expect(resolvido.find((x) => x.para === 'em_atendimento')).toMatchObject({ habilitado: true, dialogo: 'reabrir' });
    expect(resolvido.find((x) => x.para === 'fechado')?.habilitado).toBe(false);
    const leitor = destinosDoMover({ ...CONTEXTO, podeAtender: false, ehResponsavel: false }, AGORA);
    expect(leitor.every((x) => !x.habilitado)).toBe(true);
    const tarefa = destinosDoMover({ ...CONTEXTO, tipo: 'tarefa_incidente', estado: 'aberta' }, AGORA);
    expect(tarefa.find((x) => x.para === 'cancelada')?.dialogo).toBe('cancelar');
  });
});

describe('editor de nota (CT-Q04)', () => {
  test('texto do botão por destino e quantas pessoas em cópia', () => {
    expect(textoDoBotao('privada', 'Carla Mendes', 1)).toBe('Salvar nota privada');
    expect(textoDoBotao('publica', 'Carla Mendes', 1)).toBe('Enviar resposta para Carla Mendes e 1 pessoa em cópia');
    expect(textoDoBotao('publica', 'Carla Mendes', 2)).toBe('Enviar resposta para Carla Mendes e 2 pessoas em cópia');
    expect(textoDoBotao('publica', null, 0)).toBe('Enviar resposta para o solicitante');
    expect(avisoDoDestino('privada')).toMatch(/O solicitante não recebe/);
    expect(avisoDoDestino('publica')).toMatch(/recebem esta resposta/);
    expect(respostaDisponivel(true)).toBe(false);
    expect(respostaDisponivel(false)).toBe(true);
  });
});

describe('número e rota (CT-Q08)', () => {
  test('o prefixo decide a rota; minúsculas viram a forma canônica; fora do padrão, nada', () => {
    expect(rotaDoNumero('INC0004512')).toBe('incidente');
    expect(rotaDoNumero('RITM0001311')).toBe('requisicao');
    expect(rotaDoNumero('REQ0000001')).toBe('requisicao');
    expect(rotaDoNumero('SCTASK0002047')).toBe('tarefa');
    expect(rotaDoNumero('ITASK0000733')).toBe('tarefa');
    expect(rotaDoNumero('PRB0000001')).toBe('problema');
    expect(rotaDoNumero('CHG0000001')).toBe('mudanca');
    expect(rotaDoNumero('ABC0000001')).toBeNull();
    expect(rotaDoNumero('inc0004512')).toBeNull();
    expect(numeroCanonico('inc0004512')).toBe('INC0004512');
    expect(numeroCanonico('INC12')).toBeNull();
  });
});

describe('conflito, papéis e mensagens', () => {
  test('a faixa do conflito com e sem autor (RF-Q23, G0023-08)', () => {
    const quando = '2026-12-19T13:42:00Z';
    expect(textoDoConflito('INC0004512', quando, { criado_em: quando, ator_nome: 'Juliana Prado' }))
      .toBe('INC0004512 foi alterado por Juliana Prado às 10:42. Confira e tente de novo.');
    expect(textoDoConflito('INC0004512', '2026-12-19T13:47:00Z', { criado_em: quando, ator_nome: 'Juliana Prado' }))
      .toBe('INC0004512 foi alterado às 10:47. Confira e tente de novo.');
    expect(textoDoConflito('INC0004512', quando, null)).toBe('INC0004512 foi alterado às 10:42. Confira e tente de novo.');
    expect(textoDoConflito('INC0004512', quando, { criado_em: quando, ator_nome: null })).toMatch(/alterado às/);
  });

  test('papéis de atendimento e textos com parâmetro', () => {
    expect(PAPEIS_DO_ATENDIMENTO).toEqual(['agente', 'coordenador', 'gestor_de_mudancas']);
    expect(temPapelDeAtendimento(['solicitante', 'coordenador'])).toBe(true);
    expect(temPapelDeAtendimento(['solicitante', 'administrador'])).toBe(false);
    expect(A.assumirForaDoGrupo('Service Desk N1')).toBe('Só quem é do grupo Service Desk N1 pode assumir este incidente. Nada mudou.');
    expect(A.jaAssumido('Rafael Souza')).toBe('Já assumido por Rafael Souza.');
    expect(A.assumido('INC1')).toBe('INC1 agora é seu.');
    expect(A.categoriaSemResolucao('x.')).toBe('A categoria foi gravada. O incidente não foi resolvido: x.');
    expect(A.foiParaOutroGrupo('INC1', 'Redes')).toBe('INC1 foi para Redes.');
  });
});

describe('entradas das ações do console', () => {
  const base = { tarefaId: '1', numero: 'INC0004512', versao: '6' };
  test('espera: o Outro pede texto; a pergunta é opcional', () => {
    expect(EsquemaEspera.safeParse({ ...base, motivoEspera: 'outro', outro: 'curto' }).success).toBe(false);
    expect(EsquemaEspera.safeParse({ ...base, motivoEspera: 'outro', outro: 'texto com mais de dez' }).success).toBe(true);
    expect(EsquemaEspera.safeParse({ ...base, motivoEspera: 'aguardando_usuario', pergunta: 'Funciona?' }).data?.pergunta).toBe('Funciona?');
    expect(EsquemaEspera.safeParse({ ...base, numero: 'inc1', motivoEspera: 'outro' }).success).toBe(false);
  });

  test('reabrir, resolução e classificação', () => {
    expect(EsquemaReabrir.safeParse({ ...base, motivo: 'curto' }).success).toBe(false);
    expect(EsquemaReabrir.safeParse({ ...base, motivo: 'voltou a falhar hoje' }).success).toBe(true);
    expect(EsquemaResolucao.safeParse({ ...base, codigo: 'resolvido_definitivo', solucao: 'Troquei o toner da impressora.', categoriaId: '' }).data?.categoriaId).toBeNull();
    expect(EsquemaClassificar.safeParse({ ...base, titulo: 'Impressora parada', servicoId: '3', categoriaId: '' }).data).toMatchObject({ servicoId: 3, categoriaId: null });
  });

  test('leituras por POST: cursor como JSON da forma certa', () => {
    expect(EsquemaLerMaisDaFila.safeParse({ fila: 'do_meu_grupo', consulta: '', cursor: '["a","b","c","d"]' }).success).toBe(true);
    expect(EsquemaLerMaisDaFila.safeParse({ fila: 'do_meu_grupo', consulta: '', cursor: '' }).data?.cursor).toBeNull();
    expect(EsquemaLerMaisDaFila.safeParse({ fila: 'do_meu_grupo', consulta: '', cursor: '{quebrado' }).success).toBe(false);
    expect(EsquemaLerMaisDaFila.safeParse({ fila: 'outra', consulta: '' }).success).toBe(false);
    expect(EsquemaLerMaisAtividade.safeParse({ tarefaId: '1', filtro: 'notas', cursor: '["a","b","c"]' }).success).toBe(true);
    expect(EsquemaLerMaisAtividade.safeParse({ tarefaId: '1', filtro: 'notas', cursor: '["a"]' }).success).toBe(false);
  });
});
