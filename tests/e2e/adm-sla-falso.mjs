// O SLA e os calendários no Supabase falso (spec 0033, parte 3): as RPCs
// lidas e gravadas pelas TELAS-218 a 220, nos formatos de
// lib/dados/configuracao.ts. Não é o banco: as regras reais (versão,
// capacidade, trava) estão no ensaio (qa/banco/administracao-processo.sql).

const ERRO = (status, code, message = code) => ({ status, corpo: { code, message, details: null, hint: null } });
const agoraISO = () => new Date().toISOString();
const SEMANA = [1, 2, 3, 4, 5].map((d) => ({ dia_semana: d, inicio: '08:00', fim: '18:00' }));

export function estadoDoSla() {
  return {
    proximo: 100,
    definicoes: [],
    calendarios: [{
      id: 1, nome: 'Expediente padrão', fuso: 'America/Sao_Paulo', vinte_quatro_sete: false, ativo: true, atualizado_em: agoraISO(),
      horarios: SEMANA, feriados: [], relogios_em_curso: 0, definicoes_ativas: 0,
    }],
    versoes: 0,
    matriz: {
      celulas: [['alto', 'alta', 'P1'], ['alto', 'media', 'P2'], ['alto', 'baixa', 'P3'], ['medio', 'alta', 'P2'], ['medio', 'media', 'P3'],
        ['medio', 'baixa', 'P4'], ['baixo', 'alta', 'P3'], ['baixo', 'media', 'P4'], ['baixo', 'baixa', 'P4']]
        .map(([impacto, urgencia, prioridade]) => ({ impacto, urgencia, prioridade })),
      hash: '0123456789abcdef0123456789abcdef',
      versoes: [],
    },
    fuso: 'America/Sao_Paulo',
    fusoEm: agoraISO(),
    parametros: [
      ['incidente_dias_confirmacao', 3], ['nota_janela_edicao_minutos', 15], ['anexo_tamanho_maximo_mb', 10],
      ['anexo_tipos_permitidos', ['application/pdf', 'image/png']], ['itens_por_pagina', 25], ['carrinho_validade_dias', 30],
    ].map(([chave, valor]) => ({ chave, valor, descricao: null, atualizado_em: agoraISO() })),
    estados: [['incidente', 'novo', 'Novo', false, 1], ['incidente', 'em_atendimento', 'Em atendimento', false, 2], ['incidente', 'fechado', 'Fechado', true, 9],
      ['problema', 'novo', 'Novo', false, 1], ['problema', 'fechado', 'Fechado', true, 9]]
      .map(([tipo, estado, rotulo, terminal, ordem]) => ({ tipo, estado, rotulo, terminal, ordem, atualizado_em: agoraISO() })),
    motivos: [{ codigo: 'aguardando_solicitante', rotulo: 'Aguardando o solicitante', pausa_sla: true, ativo: true, atualizado_em: agoraISO() },
      { codigo: 'aguardando_fornecedor', rotulo: 'Aguardando fornecedor', pausa_sla: false, ativo: true, atualizado_em: agoraISO() }],
  };
}

/** @param {() => ReturnType<typeof estadoDoSla>} estado */
export function rpcsDoSla(estado) {
  const contar = () => {
    const e = estado();
    e.calendarios = e.calendarios.map((c) => ({ ...c, definicoes_ativas: e.definicoes.filter((d) => d.ativo && d.calendario_id === c.id).length }));
  };
  return {
    ler_matriz_prioridade: () => estado().matriz,
    definir_matriz_prioridade: ({ p_celulas: celulas, p_hash: hash }) => {
      const m = estado().matriz;
      if (hash !== m.hash) throw ERRO(409, '40001');
      const alteradas = celulas.filter((c) => !m.celulas.some((x) => x.impacto === c.impacto && x.urgencia === c.urgencia && x.prioridade === c.prioridade)).length;
      m.celulas = celulas;
      m.hash = (BigInt('0x' + m.hash) + 1n).toString(16).padStart(32, '0');
      m.versoes.unshift({ versao: m.versoes.length + 1, celulas, criado_em: agoraISO(), autor: 'Renata Farias' });
      return { alteradas, hash: m.hash, versoes: m.versoes.length };
    },
    ler_parametros: () => ({ parametros: estado().parametros, fuso: estado().fuso, idioma: 'pt-BR', atualizado_em: estado().fusoEm }),
    salvar_parametro: ({ p_chave: chave, p_valor: valor, p_atualizado_em: versao }) => {
      const e = estado();
      const p = e.parametros.find((x) => x.chave === chave);
      if (!p) throw ERRO(404, 'P0002');
      if (p.atualizado_em !== versao) throw ERRO(409, '40001');
      p.valor = valor;
      p.atualizado_em = agoraISO();
      return { chave, valor, atualizado_em: p.atualizado_em };
    },
    salvar_fuso_padrao: ({ p_fuso: fuso, p_atualizado_em: versao }) => {
      const e = estado();
      if (e.fusoEm !== versao) throw ERRO(409, '40001');
      e.fuso = fuso;
      e.fusoEm = agoraISO();
      return { fuso, atualizado_em: e.fusoEm };
    },
    ler_estados_e_motivos: () => ({ estados: estado().estados, motivos_espera: estado().motivos, codigos_resolucao: [], motivos_cancelamento: [] }),
    salvar_motivo_espera: ({ p_codigo: codigo, p_rotulo: rotulo, p_pausa_sla: pausa, p_ativo: ativo, p_atualizado_em: versao }) => {
      const m = estado().motivos.find((x) => x.codigo === codigo);
      if (!m) throw ERRO(404, 'P0002');
      if (m.atualizado_em !== versao) throw ERRO(409, '40001');
      Object.assign(m, { rotulo, pausa_sla: pausa, ativo, atualizado_em: agoraISO() });
      return { codigo, atualizado_em: m.atualizado_em };
    },
    ler_sla_da_administracao: () => ({ fuso_padrao: 'America/Sao_Paulo', definicoes: estado().definicoes, calendarios: estado().calendarios }),
    carregar_sla_padrao: () => {
      const e = estado();
      if (e.definicoes.length > 0) throw ERRO(409, '23505');
      e.calendarios.push({ id: 2, nome: '24x7', fuso: 'America/Sao_Paulo', vinte_quatro_sete: true, ativo: true, atualizado_em: agoraISO(),
        horarios: [], feriados: [], relogios_em_curso: 0, definicoes_ativas: 0 });
      const base = { item_catalogo_id: null, estados_pausa: ['em_espera'], alerta_percentuais: [75], padrao_itil: true,
        reatribuir_coordenador: false, ativo: true, relogios_em_curso: 0, tem_relogios: false };
      e.definicoes = [
        { ...base, id: 1, nome: 'INC P1 resposta', tipo_registro: 'incidente', nivel: 'pedido', metrica: 'resposta', prioridade: 'P1', duracao_minutos: 15, calendario_id: 2, atualizado_em: agoraISO() },
        { ...base, id: 2, nome: 'INC P2 resolução', tipo_registro: 'incidente', nivel: 'pedido', metrica: 'resolucao', prioridade: 'P2', duracao_minutos: 480, calendario_id: 1, atualizado_em: agoraISO(), tem_relogios: true, relogios_em_curso: 3 },
      ];
      e.calendarios[0].feriados = [{ data: '2026-12-25', nome: 'Natal' }];
      e.calendarios[0].relogios_em_curso = 3;
      contar();
      return { definicoes: 28, feriados: 12 };
    },
    salvar_definicao_sla: ({ p_id: id, p_atualizado_em: versao, p_dados: d }) => {
      const e = estado();
      const nova = { item_catalogo_id: null, padrao_itil: false, relogios_em_curso: 0, tem_relogios: false,
        nome: d.nome, tipo_registro: d.tipo_registro, nivel: ['incidente', 'item_requisicao', 'problema'].includes(d.tipo_registro) ? 'pedido' : 'tarefa',
        metrica: d.metrica, prioridade: d.prioridade, duracao_minutos: d.duracao_minutos, calendario_id: d.calendario_id,
        estados_pausa: d.estados_pausa, alerta_percentuais: d.alerta_percentuais, reatribuir_coordenador: d.reatribuir_coordenador,
        ativo: d.ativo, atualizado_em: agoraISO() };
      if (id === null) {
        if (e.definicoes.some((x) => x.ativo && d.ativo && x.tipo_registro === d.tipo_registro && x.metrica === d.metrica && x.prioridade === d.prioridade)) throw ERRO(409, '23505');
        e.definicoes.push({ ...nova, id: e.proximo++ });
        contar();
        return { id: e.proximo - 1, nova_versao: false, atualizado_em: nova.atualizado_em };
      }
      const atual = e.definicoes.find((x) => x.id === id);
      if (!atual) throw ERRO(404, 'P0002');
      if (atual.atualizado_em !== versao) throw ERRO(409, '40001');
      if (atual.tem_relogios && atual.duracao_minutos !== d.duracao_minutos) {
        e.versoes += 1;
        const novaId = e.proximo++;
        e.definicoes = e.definicoes.map((x) => (x.id === id ? { ...nova, id: novaId } : x));
        contar();
        return { id: novaId, nova_versao: true, atualizado_em: nova.atualizado_em };
      }
      e.definicoes = e.definicoes.map((x) => (x.id === id ? { ...x, ...nova, id, tem_relogios: x.tem_relogios, relogios_em_curso: x.relogios_em_curso } : x));
      contar();
      return { id, nova_versao: false, atualizado_em: nova.atualizado_em };
    },
    salvar_calendario: ({ p_id: id, p_atualizado_em: versao, p_dados: c }) => {
      const e = estado();
      if (!c.vinte_quatro_sete && c.horarios.length === 0) throw ERRO(400, '23514');
      const dados = { nome: c.nome, fuso: c.fuso, vinte_quatro_sete: c.vinte_quatro_sete, ativo: c.ativo, horarios: c.horarios, feriados: c.feriados, atualizado_em: agoraISO() };
      if (id === null) {
        const novo = { ...dados, id: e.proximo++, relogios_em_curso: 0, definicoes_ativas: 0 };
        e.calendarios.push(novo);
        return { id: novo.id, relogios_marcados: 0, atualizado_em: novo.atualizado_em };
      }
      const atual = e.calendarios.find((x) => x.id === id);
      if (!atual) throw ERRO(404, 'P0002');
      if (atual.atualizado_em !== versao) throw ERRO(409, '40001');
      if (!c.ativo && atual.definicoes_ativas > 0) throw ERRO(400, '23514');
      e.calendarios = e.calendarios.map((x) => (x.id === id ? { ...x, ...dados } : x));
      return { id, relogios_marcados: atual.relogios_em_curso, atualizado_em: dados.atualizado_em };
    },
  };
}
