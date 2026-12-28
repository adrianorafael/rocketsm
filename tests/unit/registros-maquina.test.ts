// Máquina de estados por tipo (spec 0004: RF-N01 a RF-N03; CT-N01 a CT-N05;
// workflows-por-tipo.md; RN-005, RN-012, RN-110, RN-114, RN-123, RN-155,
// RN-160, RN-162, RN-177).
import { describe, expect, test } from 'vitest';
import {
  acharTransicao,
  aceitaTarefaFilha,
  decidirTransicao,
  destinosPossiveis,
  diasUteisEntre,
  motivoDeEsperaApos,
  type PedidoDeTransicao,
  type Quem,
  TRANSICOES,
} from '@/lib/dominio/registros/maquina';
import { MENSAGENS_DE_TRANSICAO as M } from '@/lib/dominio/registros/mensagens';
import { ESTADOS, ehTarefa, ehTerminal, TERMINAIS, TIPOS_DE_REGISTRO, VARIANTES_DE_MUDANCA, type TipoDeRegistro } from '@/lib/dominio/registros/tipos';

const todos = (...q: Quem[]) => new Set<Quem>(q);
const AGENTE = todos('agente_do_grupo');

function pedido(p: Partial<PedidoDeTransicao> & Pick<PedidoDeTransicao, 'tipo' | 'de' | 'para'>): PedidoDeTransicao {
  return { variante: null, quem: AGENTE, grupoPreenchido: true, ...p };
}

function erroDe(p: PedidoDeTransicao) {
  const r = decidirTransicao(p);
  if (r.ok) throw new Error('esperava recusa');
  return r.erro;
}

describe('grafo (CT-N01)', () => {
  test('todo estado de cada aresta existe no tipo; nenhuma aresta sai de estado terminal sem ser reabertura', () => {
    for (const t of TRANSICOES) {
      expect(ESTADOS[t.tipo], `${t.tipo} ${t.para}`).toContain(t.para);
      if (t.de !== null) expect(ESTADOS[t.tipo]).toContain(t.de);
      if (t.de !== null && ehTerminal(t.tipo, t.de)) {
        // REQ volta a aberta por derivação, sem ser reabertura de pessoa (RN-101).
        expect(t.reabertura || (t.tipo === 'requisicao' && t.para === 'aberta'), `${t.tipo} ${t.de}`).toBe(true);
      }
      expect(t.quem.length).toBeGreaterThan(0);
    }
  });

  test('sem arestas repetidas', () => {
    const chaves = TRANSICOES.map((t) => `${t.tipo}|${t.variante}|${t.de}|${t.para}`);
    expect(new Set(chaves).size).toBe(chaves.length);
  });

  test('cada par (tipo, de, para) possível é permitido pelo grafo se e só se a aresta existe', () => {
    let pares = 0;
    for (const tipo of TIPOS_DE_REGISTRO) {
      const variantes = tipo === 'mudanca' ? VARIANTES_DE_MUDANCA : [null];
      for (const variante of variantes) {
        for (const de of [null, ...ESTADOS[tipo]]) {
          for (const para of ESTADOS[tipo]) {
            pares += 1;
            const existe = TRANSICOES.some((t) => t.tipo === tipo && t.variante === variante && t.de === de && t.para === para);
            const r = decidirTransicao({ tipo, variante, de, para, quem: todos('sistema', 'solicitante', 'beneficiario', 'agente_do_grupo', 'coordenador', 'gestor_de_mudancas', 'responsavel', 'aprovador') });
            if (!existe) {
              expect(r.ok, `${tipo} ${variante} ${de} ${para}`).toBe(false);
              if (!r.ok) expect(r.erro.codigo).toBe('transicao_invalida');
            } else if (!r.ok) {
              expect(r.erro.codigo, `${tipo} ${variante} ${de} ${para}`).toBe('regra_violada');
            }
          }
        }
      }
    }
    expect(pares).toBe(642);
  });

  test('saídas de estado terminal: só as reaberturas de RN-012 (CT-N04)', () => {
    const reaberturas = TRANSICOES.filter((t) => t.reabertura).map((t) => `${t.tipo}:${t.de}>${t.para}`);
    expect(reaberturas.sort()).toEqual(
      [
        'incidente:resolvido>em_atendimento',
        'item_requisicao:concluido>em_atendimento',
        'item_requisicao:nao_concluido>em_atendimento',
        'problema:resolvido>em_analise',
        ...['tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca'].flatMap((t) => [
          `${t}:concluida>em_atendimento`,
          `${t}:nao_concluida>em_atendimento`,
        ]),
      ].sort(),
    );
    for (const tipo of ['incidente', 'problema', 'mudanca', 'aprovacao'] as TipoDeRegistro[]) {
      for (const de of TERMINAIS[tipo]) {
        const variantes = tipo === 'mudanca' ? VARIANTES_DE_MUDANCA : [null];
        for (const v of variantes) expect(destinosPossiveis(tipo, v, de), `${tipo} ${de}`).toEqual([]);
      }
    }
  });

  test('ITASK e PTASK não têm pendente; SCTASK e CTASK têm (RN-108, RN-159, RN-211, RN-276)', () => {
    expect(acharTransicao('tarefa_incidente', null, null, 'pendente')).toBeUndefined();
    expect(acharTransicao('tarefa_problema', null, null, 'pendente')).toBeUndefined();
    expect(acharTransicao('tarefa_catalogo', null, null, 'pendente')).toBeDefined();
    expect(acharTransicao('tarefa_mudanca', null, 'pendente', 'aberta')).toBeDefined();
  });

  test('mudança: a variante decide o caminho; nos outros tipos ela é ignorada (RN-250)', () => {
    expect(acharTransicao('mudanca', 'padrao', 'rascunho', 'agendada')).toBeDefined();
    expect(acharTransicao('mudanca', 'normal', 'rascunho', 'agendada')).toBeUndefined();
    expect(acharTransicao('mudanca', 'normal', 'rascunho', 'avaliacao')).toBeDefined();
    expect(acharTransicao('mudanca', 'emergencial', 'rascunho', 'aguardando_aprovacao')).toBeDefined();
    expect(acharTransicao('mudanca', null, 'rascunho', 'avaliacao')).toBeUndefined();
    expect(acharTransicao('incidente', 'normal', 'novo', 'em_atendimento')).toBeDefined();
    expect(destinosPossiveis('incidente', null, 'novo').sort()).toEqual(['cancelado', 'em_atendimento', 'em_espera', 'fechado', 'resolvido']);
    expect(destinosPossiveis('mudanca', 'padrao', 'rascunho').sort()).toEqual(['agendada', 'cancelada']);
  });

  test('RF-081: novo direto a fechado sem duplicado é recusado; fora do grafo traz a mensagem do requisito', () => {
    expect(erroDe(pedido({ tipo: 'incidente', de: 'novo', para: 'resolvido', quem: todos('solicitante') })).codigo).toBe('sem_permissao');
    const e = erroDe(pedido({ tipo: 'incidente', de: 'fechado', para: 'em_atendimento' }));
    expect(e.codigo).toBe('transicao_invalida');
    expect(e.message).toBe('Transição de fechado para em_atendimento não permitida.');
    expect(erroDe(pedido({ tipo: 'incidente', de: null, para: 'resolvido' })).message).toBe('O registro não pode nascer em resolvido.');
    expect(erroDe(pedido({ tipo: 'incidente', de: 'novo', para: 'fechado' })).message).toBe(M.duplicadoSemOriginal);
    expect(decidirTransicao(pedido({ tipo: 'incidente', de: 'novo', para: 'fechado', duplicadoDeAberto: true })).ok).toBe(true);
  });
});

describe('quem pode (CT-N02)', () => {
  test('transições do sistema são recusadas a pessoas', () => {
    expect(erroDe(pedido({ tipo: 'requisicao', de: 'aberta', para: 'concluida', quem: todos('agente_do_grupo', 'coordenador') })).codigo).toBe('sem_permissao');
    expect(erroDe(pedido({ tipo: 'item_requisicao', de: 'aguardando_aprovacao', para: 'aberto' })).codigo).toBe('sem_permissao');
    expect(erroDe(pedido({ tipo: 'tarefa_catalogo', de: 'pendente', para: 'aberta' })).codigo).toBe('sem_permissao');
    expect(decidirTransicao(pedido({ tipo: 'requisicao', de: 'aberta', para: 'concluida', quem: todos('sistema') })).ok).toBe(true);
  });

  test('quem só lê (sem relação) não muda nada', () => {
    expect(erroDe(pedido({ tipo: 'incidente', de: 'novo', para: 'em_atendimento', quem: new Set() })).codigo).toBe('sem_permissao');
  });

  test('solicitante: confirma, reabre e cancela o próprio INC; não resolve nem assume', () => {
    const s = todos('solicitante');
    expect(decidirTransicao(pedido({ tipo: 'incidente', de: 'resolvido', para: 'fechado', quem: s })).ok).toBe(true);
    expect(decidirTransicao(pedido({ tipo: 'incidente', de: 'resolvido', para: 'em_atendimento', quem: s, nota: 'Voltou a falhar' })).ok).toBe(true);
    expect(decidirTransicao(pedido({ tipo: 'incidente', de: 'em_espera', para: 'cancelado', quem: s, motivoCancelamentoId: 3 })).ok).toBe(true);
    expect(erroDe(pedido({ tipo: 'incidente', de: 'resolvido', para: 'cancelado', quem: s, motivoCancelamentoId: 3 })).codigo).toBe('transicao_invalida');
    expect(erroDe(pedido({ tipo: 'incidente', de: 'novo', para: 'em_atendimento', quem: s })).codigo).toBe('sem_permissao');
    expect(erroDe(pedido({ tipo: 'incidente', de: 'resolvido', para: 'fechado', quem: AGENTE })).codigo).toBe('sem_permissao');
  });

  test('reabertura de tarefa e de PRB só pelo coordenador; RITM não concluído só pelo coordenador', () => {
    const base = { nota: 'motivo', paiTerminal: false };
    expect(erroDe(pedido({ tipo: 'tarefa_incidente', de: 'concluida', para: 'em_atendimento', ...base })).codigo).toBe('sem_permissao');
    expect(decidirTransicao(pedido({ tipo: 'tarefa_incidente', de: 'concluida', para: 'em_atendimento', quem: todos('coordenador'), ...base })).ok).toBe(true);
    expect(erroDe(pedido({ tipo: 'problema', de: 'resolvido', para: 'em_analise', nota: 'recorreu' })).codigo).toBe('sem_permissao');
    expect(erroDe(pedido({ tipo: 'item_requisicao', de: 'nao_concluido', para: 'em_atendimento', nota: 'x' })).codigo).toBe('sem_permissao');
  });

  test('mudança: responsável e gestor conduzem; o agente só cria', () => {
    expect(erroDe(pedido({ tipo: 'mudanca', variante: 'normal', de: 'avaliacao', para: 'aguardando_aprovacao' })).codigo).toBe('sem_permissao');
    expect(decidirTransicao(pedido({ tipo: 'mudanca', variante: 'normal', de: 'avaliacao', para: 'aguardando_aprovacao', quem: todos('gestor_de_mudancas') })).ok).toBe(true);
    expect(decidirTransicao(pedido({ tipo: 'mudanca', variante: 'padrao', de: 'rascunho', para: 'agendada', quem: todos('responsavel') })).ok).toBe(true);
  });

  test('aprovação: só o aprovador decide; cancelar é do sistema', () => {
    expect(decidirTransicao(pedido({ tipo: 'aprovacao', de: 'pendente', para: 'aprovada', quem: todos('aprovador') })).ok).toBe(true);
    expect(erroDe(pedido({ tipo: 'aprovacao', de: 'pendente', para: 'rejeitada', quem: todos('aprovador') })).message).toBe(M.notaObrigatoria);
    expect(erroDe(pedido({ tipo: 'aprovacao', de: 'pendente', para: 'cancelada', quem: todos('aprovador') })).codigo).toBe('sem_permissao');
  });
});

describe('guardas (CT-N03, CT-N05)', () => {
  test('RN-005: sair do estado inicial exige grupo', () => {
    expect(erroDe(pedido({ tipo: 'incidente', de: 'novo', para: 'em_atendimento', grupoPreenchido: false })).message).toBe(M.grupoObrigatorio);
  });

  test('RF-N02: em_espera exige um dos cinco motivos; o motivo só fica em em_espera', () => {
    expect(erroDe(pedido({ tipo: 'incidente', de: 'em_atendimento', para: 'em_espera' })).message).toBe(M.motivoDeEspera);
    expect(erroDe(pedido({ tipo: 'incidente', de: 'em_atendimento', para: 'em_espera', motivoEspera: 'ferias' })).message).toBe(M.motivoDeEspera);
    expect(decidirTransicao(pedido({ tipo: 'incidente', de: 'em_atendimento', para: 'em_espera', motivoEspera: 'aguardando_usuario' })).ok).toBe(true);
    expect(motivoDeEsperaApos('em_espera', 'aguardando_fornecedor')).toBe('aguardando_fornecedor');
    expect(motivoDeEsperaApos('em_espera', 'qualquer')).toBeNull();
    expect(motivoDeEsperaApos('em_atendimento', 'aguardando_usuario')).toBeNull();
    expect(motivoDeEsperaApos('em_espera', undefined)).toBeNull();
  });

  test('RN-114 e RN-113: concluir ou não concluir tarefa exige nota; cancelar exige motivo', () => {
    expect(erroDe(pedido({ tipo: 'tarefa_mudanca', de: 'aberta', para: 'concluida', nota: '   ' })).message).toBe(M.notaObrigatoria);
    expect(decidirTransicao(pedido({ tipo: 'tarefa_mudanca', de: 'aberta', para: 'concluida', nota: 'feito' })).ok).toBe(true);
    expect(erroDe(pedido({ tipo: 'tarefa_mudanca', de: 'aberta', para: 'cancelada', motivoCancelamentoId: 0 })).message).toBe(M.motivoDeCancelamento);
    expect(decidirTransicao(pedido({ tipo: 'tarefa_mudanca', de: 'aberta', para: 'cancelada', motivoCancelamentoId: 7 })).ok).toBe(true);
  });

  describe('resolução do incidente (RN-155, RN-160, RN-162, RN-177)', () => {
    const ok = {
      tipo: 'incidente' as const,
      de: 'em_atendimento',
      para: 'resolvido',
      codigoResolucao: 'resolvido_definitivo',
      solucao: 'Certificado da VPN renovado e cliente reinstalado.',
      categoriaPreenchida: true,
      filhasAbertas: 0,
    };
    test('caminho feliz, inclusive do novo (primeiro contato) e do em_espera', () => {
      for (const de of ['novo', 'em_atendimento', 'em_espera']) expect(decidirTransicao(pedido({ ...ok, de })).ok).toBe(true);
    });
    test('código e solução', () => {
      expect(erroDe(pedido({ ...ok, codigoResolucao: null })).message).toBe(M.codigoESolucao);
      expect(erroDe(pedido({ ...ok, codigoResolucao: 'duplicado' })).message).toBe(M.codigoESolucao);
      expect(erroDe(pedido({ ...ok, codigoResolucao: 'resolvido_pela_origem' })).message).toBe(M.codigoESolucao);
      expect(erroDe(pedido({ ...ok, codigoResolucao: 'Com Espaco' })).message).toBe(M.codigoESolucao);
      expect(erroDe(pedido({ ...ok, solucao: 'curta demais' })).message).toBe(M.codigoESolucao);
      expect(erroDe(pedido({ ...ok, solucao: null })).message).toBe(M.codigoESolucao);
      expect(erroDe(pedido({ ...ok, solucao: 'x'.repeat(5001) })).message).toBe(M.codigoESolucao);
    });
    test('categoria', () => {
      expect(erroDe(pedido({ ...ok, categoriaPreenchida: false })).message).toBe(M.categoriaObrigatoria);
    });
    test('ITASK aberta impede', () => {
      expect(erroDe(pedido({ ...ok, filhasAbertas: 1 })).message).toBe(M.filhasAbertasAoResolver);
      expect(decidirTransicao(pedido({ ...ok, filhasAbertas: undefined })).ok).toBe(true);
    });
    test('grave e contorno exigem PRB vinculado', () => {
      expect(erroDe(pedido({ ...ok, incidenteGrave: true })).message).toBe(M.graveSemProblema);
      expect(erroDe(pedido({ ...ok, codigoResolucao: 'solucao_contorno' })).message).toBe(M.contornoSemProblema);
      expect(decidirTransicao(pedido({ ...ok, codigoResolucao: 'solucao_contorno', incidenteGrave: true, temProblemaVinculado: true })).ok).toBe(true);
    });
    test('grave justificado sem análise de causa resolve; o contorno continua exigindo o PRB (spec 0024, B2)', () => {
      expect(decidirTransicao(pedido({ ...ok, incidenteGrave: true, semAnaliseDeCausa: true })).ok).toBe(true);
      expect(erroDe(pedido({ ...ok, semAnaliseDeCausa: true, codigoResolucao: 'solucao_contorno' })).message).toBe(M.contornoSemProblema);
    });
  });

  test('RITM: concluir com tarefa aberta é recusado com a mensagem de conclusão', () => {
    expect(erroDe(pedido({ tipo: 'item_requisicao', de: 'em_atendimento', para: 'concluido', filhasAbertas: 2 })).message).toBe(M.filhasAbertasAoConcluir);
  });

  test('RN-012: RITM reabre em até 5 dias úteis da conclusão', () => {
    // Concluído na segunda 07/12/2026 às 16h de Brasília (19h UTC).
    const conclusao = new Date('2026-12-07T19:00:00Z');
    const base = { tipo: 'item_requisicao' as const, de: 'concluido', para: 'em_atendimento', quem: todos('beneficiario'), nota: 'O acesso ao ERP não funciona', terminoEm: conclusao };
    expect(decidirTransicao(pedido({ ...base, agora: new Date('2026-12-11T15:00:00Z') })).ok).toBe(true);
    expect(decidirTransicao(pedido({ ...base, agora: new Date('2026-12-14T15:00:00Z') })).ok).toBe(true);
    expect(erroDe(pedido({ ...base, agora: new Date('2026-12-15T15:00:00Z') })).message).toBe(M.prazoDeReaberturaEsgotado);
    expect(erroDe(pedido({ ...base, terminoEm: null })).message).toBe(M.prazoDeReaberturaEsgotado);
    expect(decidirTransicao(pedido({ ...base, terminoEm: new Date() })).ok).toBe(true);
  });

  test('PEND-027: com a contagem do banco pelo calendário (feriados), a guarda usa a contagem', () => {
    const base = { tipo: 'item_requisicao' as const, de: 'concluido', para: 'em_atendimento', quem: todos('beneficiario'), nota: 'O acesso ao ERP não funciona', terminoEm: new Date('2026-12-07T19:00:00Z'), agora: new Date('2026-12-15T15:00:00Z') };
    expect(decidirTransicao(pedido({ ...base, diasUteisDesdeTermino: 5 })).ok).toBe(true);
    expect(erroDe(pedido({ ...base, diasUteisDesdeTermino: 6 })).message).toBe(M.prazoDeReaberturaEsgotado);
  });

  test('RN-123: tarefa só reabre com o pai aberto', () => {
    const base = { tipo: 'tarefa_problema' as const, de: 'nao_concluida', para: 'em_atendimento', quem: todos('coordenador'), nota: 'refazer' };
    expect(erroDe(pedido({ ...base, paiTerminal: true })).message).toBe(M.paiEncerrado);
    expect(erroDe(pedido({ ...base })).message).toBe(M.paiEncerrado);
    expect(decidirTransicao(pedido({ ...base, paiTerminal: false })).ok).toBe(true);
  });
});

describe('apoios', () => {
  test('dias úteis no fuso de Brasília', () => {
    // Sexta 04/12/2026 16h a quarta 09/12/2026: segunda, terça e quarta.
    expect(diasUteisEntre(new Date('2026-12-04T19:00:00Z'), new Date('2026-12-09T19:00:00Z'))).toBe(3);
    // 23h de sábado em Brasília ainda é sábado (02h UTC de domingo).
    expect(diasUteisEntre(new Date('2026-12-05T12:00:00Z'), new Date('2026-12-06T02:00:00Z'))).toBe(0);
    expect(diasUteisEntre(new Date('2026-12-07T12:00:00Z'), new Date('2026-12-07T20:00:00Z'))).toBe(0);
    expect(diasUteisEntre(new Date('2026-12-07T12:00:00Z'), new Date('2026-12-08T12:00:00Z'), 'UTC')).toBe(1);
  });

  test('tarefa filha só em pai não terminal de tipo que aceita', () => {
    expect(aceitaTarefaFilha('incidente', 'em_atendimento')).toBe(true);
    expect(aceitaTarefaFilha('incidente', 'resolvido')).toBe(true);
    expect(aceitaTarefaFilha('incidente', 'fechado')).toBe(false);
    expect(aceitaTarefaFilha('mudanca', 'cancelada')).toBe(false);
    expect(aceitaTarefaFilha('tarefa_incidente', 'aberta')).toBe(false);
    expect(aceitaTarefaFilha('requisicao', 'aberta')).toBe(false);
    expect(aceitaTarefaFilha('aprovacao', 'pendente')).toBe(false);
  });

  test('tipos de tarefa', () => {
    expect(ehTarefa('tarefa_mudanca')).toBe(true);
    expect(ehTarefa('incidente')).toBe(false);
  });
});
