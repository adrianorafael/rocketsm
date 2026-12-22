// As mudanças no Supabase falso (spec 0026, CT-MU10 a CT-MU18). Importado por
// tests/e2e/supabase-falso.mjs, depois do console do atendimento: as CHG têm
// ids próprios (8400+), CTASK (8500+) e APR (8600+), e as RPCs que já existem
// só vêm para cá quando o id ou o número é desta lista (o resto segue no falso
// do atendimento e no do portal). As janelas são relativas ao relógio. Os
// formatos seguem os esquemas estritos de lib/dados/mudancas.ts. Não é o
// banco: as regras reais estão no ensaio (qa/banco/atendimento-mudancas.sql).
import { JOANA, OTAVIO, RAFAELA, registroCompleto } from './atendimento-falso.mjs';

export const JULIANA = 'e2e00000-0000-4000-8000-000000000033';
export const pessoasDasMudancas = () => ({
  [JULIANA]: { email: 'juliana\u0040e2e.invalid', perfil: { nome: 'Juliana Reis', nome_exibicao: null }, mfa: false, fator: false, origem: 'manual', papeis: ['solicitante', 'gestor_de_mudancas'] },
});

const N1 = 31;
const INFRA = 32;
const DADOS = 34;
const NOMES = { [RAFAELA]: 'Rafaela Costa', [JOANA]: 'Joana Prado', [OTAVIO]: 'Otávio Lima', [JULIANA]: 'Juliana Reis' };
const NOMES_DOS_GRUPOS = { [N1]: 'Service Desk N1', [INFRA]: 'Infraestrutura', [DADOS]: 'Banco de dados' };
const MEMBROS = { [N1]: [RAFAELA, JOANA], [INFRA]: [OTAVIO] };
const SERVICOS = [{ id: 1, nome: 'Impressão corporativa', criticidade: 'media' }, { id: 2, nome: 'Acesso remoto', criticidade: 'alta' }];
const MODELOS = [{
  id: 1, nome: 'Trocar o toner da impressora central', descricao: 'Troca programada.', servico_id: 1, grupo_id: N1,
  plano_implementacao: 'Trocar o toner.', plano_teste: 'Imprimir uma página de teste.', plano_reversao: 'Recolocar o toner anterior.',
  tempo_reversao_minutos: 15, janela_maxima_minutos: 120,
}];
const MOTIVOS = [
  { id: 11, rotulo: 'Cancelada pelo negócio', exige_texto: false, tipo: 'mudanca' },
  { id: 12, rotulo: 'Tarefa desnecessária', exige_texto: false, tipo: 'tarefa_mudanca' },
];
const HORA = 3600 * 1000;
const DIA = 24 * HORA;
const ERRO = (status, code, message = code) => ({ status, corpo: { code, message, details: null, hint: null } });
const ATIVOS = ['avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao'];
const iso = (ms) => new Date(ms).toISOString();

const PLANOS = { plano_implementacao: 'Atualizar o servidor.', plano_teste: 'Imprimir de três estações.', plano_reversao: 'Restaurar a imagem.' };
const RESPOSTAS = { usuarios: 'de_50_a_500', indisponibilidade: true, historico: 'sucesso', reversao: 'testada' };

function mudanca(agora, o) {
  return {
    tipo_mudanca: 'normal', titulo: 'Mudança', estado: 'rascunho', versao: 1, grupo_id: N1, responsavel_id: RAFAELA, solicitante_id: RAFAELA,
    servico_id: 1, afetados: [], inicio: agora + 10 * DIA, duracao: 2 * HORA, risco: 'medio', pontuacao: 8, respostas: RESPOSTAS,
    justificativa: 'Falha recorrente de impressão.', ...PLANOS, tempo_reversao_minutos: 30, justificativa_conflito: null, aberta: false,
    resultado: null, licoes: null, inicio_real: null, fim_real: null, revisao: null, emergencia: null, dias_uteis: 7, aprovacoes: [], vinculos: [],
    ...o,
  };
}

export function estadoDasMudancas(agora = Date.now()) {
  const base = agora + 10 * DIA;
  return {
    agora, chamadas: [], modelos: [...MODELOS], falharGravacoes: new Map(), proximaId: 8450, proximaTarefa: 8520, proximaApr: 8650,
    mudancas: [
      mudanca(agora, { id: 8409, numero: 'CHG0000409', titulo: 'Troca de nobreak', estado: 'agendada', grupo_id: INFRA, responsavel_id: OTAVIO, solicitante_id: OTAVIO, inicio: base, aberta: true }),
      mudanca(agora, { id: 8410, numero: 'CHG0000410', titulo: 'Manutenção reservada do armazenamento', estado: 'agendada', grupo_id: INFRA, responsavel_id: OTAVIO, solicitante_id: OTAVIO, inicio: base + HORA / 2 }),
      // Par só com conflito oculto (CT-MU13): vinte dias depois, longe da semana das outras.
      mudanca(agora, { id: 8418, numero: 'CHG0000418', titulo: 'Trocar o servidor de digitalização', estado: 'rascunho', inicio: base + 20 * DIA }),
      mudanca(agora, { id: 8419, numero: 'CHG0000419', titulo: 'Janela reservada da infraestrutura', estado: 'agendada', grupo_id: INFRA, responsavel_id: OTAVIO, solicitante_id: OTAVIO, inicio: base + 20 * DIA }),
      mudanca(agora, { id: 8412, numero: 'CHG0000412', titulo: 'Atualizar o servidor de impressão', estado: 'rascunho', inicio: base + HORA }),
      mudanca(agora, {
        id: 8413, numero: 'CHG0000413', titulo: 'Atualizar o banco do ERP', estado: 'aguardando_aprovacao', grupo_id: DADOS, responsavel_id: null,
        solicitante_id: OTAVIO, servico_id: 2, inicio: base + 5 * DIA,
        aprovacoes: [
          { id: 8601, nivel: 1, aprovador_id: JOANA, estado: 'pendente', comentario: null, decidido_em: null, exige: false },
          { id: 8602, nivel: 2, aprovador_id: JULIANA, estado: 'pendente', comentario: null, decidido_em: null, exige: false },
        ],
      }),
      mudanca(agora, { id: 8414, numero: 'CHG0000414', titulo: 'Reiniciar o concentrador de VPN', tipo_mudanca: 'emergencial', estado: 'agendada', servico_id: 2, inicio: agora + 2 * DIA, emergencia: 'Falha em produção.' }),
      mudanca(agora, { id: 8415, numero: 'CHG0000415', titulo: 'Trocar o certificado da impressão', estado: 'avaliacao', inicio: agora + DIA, dias_uteis: 1 }),
      mudanca(agora, { id: 8416, numero: 'CHG0000416', titulo: 'Atualizar o firmware das impressoras', estado: 'em_revisao', inicio: agora - 2 * DIA }),
      mudanca(agora, { id: 8417, numero: 'CHG0000417', titulo: 'Migrar a fila de impressão', estado: 'em_implementacao', inicio: agora - HORA }),
    ],
    tarefas: [
      { id: 8501, numero: 'CTASK0000501', pai: 8417, titulo: 'Avisar os usuários', estado: 'aberta', versao: 1, fase: 'planejamento', grupo_id: N1, responsavel_id: RAFAELA },
      { id: 8502, numero: 'CTASK0000502', pai: 8417, titulo: 'Trocar o driver', estado: 'em_atendimento', versao: 2, fase: 'implementacao', grupo_id: N1, responsavel_id: RAFAELA },
    ],
  };
}

const gestor = (sub) => sub === JULIANA;
const membro = (sub, g) => (MEMBROS[g] ?? []).includes(sub);
const atende = (sub, r) => membro(sub, r.grupo_id) || r.responsavel_id === sub;
const aprova = (sub, r) => r.aprovacoes.some((a) => a.aprovador_id === sub);
const interno = (sub, r) => atende(sub, r) || gestor(sub) || r.solicitante_id === sub;
const ve = (sub, r) => interno(sub, r) || aprova(sub, r) || r.aberta === true;
const servicosDe = (r) => [...new Set([r.servico_id, ...r.afetados])];
const fim = (r) => r.inicio + r.duracao;
const sobrepoe = (a, b) => a.inicio < fim(b) && b.inicio < fim(a);
const conflitos = (e, r) => (r.inicio ? e.mudancas.filter((o) => o.id !== r.id && ATIVOS.includes(o.estado) && sobrepoe(r, o) && servicosDe(o).some((s) => servicosDe(r).includes(s))) : []);
const terminal = (estado) => ['fechada', 'cancelada', 'concluida', 'nao_concluida'].includes(estado);

function linhaDaMudanca(r) {
  return {
    tipo_mudanca: r.tipo_mudanca, risco: r.risco, pontuacao_risco: r.pontuacao, risco_elevado: null, respostas_risco: r.respostas, modelo_id: r.tipo_mudanca === 'padrao' ? 1 : null,
    justificativa: r.justificativa, justificativa_risco: null, plano_implementacao: r.plano_implementacao, plano_teste: r.plano_teste, plano_reversao: r.plano_reversao,
    tempo_reversao_minutos: r.tempo_reversao_minutos, justificativa_sem_teste: null, justificativa_emergencia: r.emergencia, justificativa_conflito: r.justificativa_conflito,
    justificativa_fora_do_prazo: null, justificativa_inicio: null, janela_inicio: iso(r.inicio), janela_fim: iso(fim(r)), janela_aprovada_inicio: null, janela_aprovada_fim: null,
    excecao_congelamento: null, resultado: r.resultado, motivo_reversao: null, licoes: r.licoes, inicio_real: r.inicio_real, fim_real: r.fim_real, revisao_pos_implementacao: r.revisao,
  };
}

const sobreposicao = (a, b) => Math.round((Math.min(fim(a), fim(b)) - Math.max(a.inicio, b.inicio)) / 60000);

export function rpcsDasMudancas(doEstado, doAtendimento, rpcsAnteriores) {
  const achar = (id) => doEstado().mudancas.find((r) => r.id === Number(id));
  const acharTarefa = (id) => doEstado().tarefas.find((t) => t.id === Number(id));
  const gravar = (nome) => {
    const e = doEstado();
    e.chamadas.push(nome);
    const codigo = e.falharGravacoes.get(nome);
    if (codigo === undefined) return;
    e.falharGravacoes.delete(nome);
    throw ERRO(400, codigo, 'falha simulada');
  };
  const doRegistro = (id, sub, versao) => {
    const r = achar(id) ?? acharTarefa(id);
    if (!r) throw ERRO(404, 'P0002', 'registro');
    if (achar(id) && !interno(sub, r)) throw ERRO(403, '42501', 'sem permissão');
    if (versao !== undefined && versao !== r.versao) throw ERRO(409, '40001', 'versao');
    return r;
  };
  const gravado = (r) => ({ id: r.id, numero: r.numero, estado: r.estado, versao: r.versao });
  const tarefaDaLista = (sub, t) => ({
    id: t.id, numero: t.numero, titulo: t.titulo, estado: t.estado, versao: t.versao, fase: t.fase, grupo_id: t.grupo_id, responsavel_id: t.responsavel_id,
    pode_atender: membro(sub, t.grupo_id) || t.responsavel_id === sub,
  });
  const aprovacoes = (sub, r) => r.aprovacoes.map((a) => ({
    id: a.id, numero: `APR000${a.id}`, conjunto: 1, nivel: a.nivel, modo: 'qualquer', estado: a.estado, tipo_aprovador: 'pessoa', aprovador_id: a.aprovador_id,
    aprovador_nome: NOMES[a.aprovador_id], comentario: a.comentario, decidido_em: a.decidido_em, prazo_em: null, exige_justificativa: a.exige,
    pode_decidir: a.estado === 'pendente' && a.aprovador_id === sub && !r.aprovacoes.some((b) => b.nivel < a.nivel && b.estado === 'pendente')
      && r.solicitante_id !== sub && r.responsavel_id !== sub,
  }));
  const servicos = (r) => servicosDe(r).map((id) => ({ ...SERVICOS.find((s) => s.id === id), principal: id === r.servico_id }));
  const cabecalho = (sub, r) => ({
    id: r.id, numero: r.numero, titulo: r.titulo, descricao: r.descricao ?? null, estado: r.estado, versao: r.versao, grupo_id: r.grupo_id,
    responsavel_id: r.responsavel_id, mudanca: linhaDaMudanca(r), servicos: servicos(r), aprovacoes: aprovacoes(sub, r),
  });
  const registroBase = (e, sub, r, tipo) => ({
    ...r, tipo, descricao: r.descricao ?? null, prioridade: null, impacto: null, urgencia: null, motivo_espera: null, categoria_id: null,
    sistemas_afetados: null, canal_abertura: 'agente', pai_id: null, em_copia: [], codigo_resolucao: null, resolvido_em: null,
    criado_em: iso(e.agora - DIA), atualizado_em: iso(e.agora - HORA), prazo: null, alerta: 0, pausado: false, notas: [], eventos: [],
    // Os vínculos das CHG já vêm no formato da resposta: o console não os remonta.
    vinculos: [],
  });

  const nova = {
    ler_registro_do_atendimento: ({ p_numero }, sub) => {
      const e = doEstado();
      const r = e.mudancas.find((x) => x.numero === p_numero) ?? e.tarefas.find((x) => x.numero === p_numero);
      if (!r) return rpcsAnteriores.ler_registro_do_atendimento({ p_numero }, sub);
      const eMudanca = 'tipo_mudanca' in r;
      const dono = eMudanca ? r : achar(r.pai);
      if (!ve(sub, dono)) return null;
      const tipo = eMudanca ? 'mudanca' : 'tarefa_mudanca';
      if (!interno(sub, dono)) return { pode_ler_interno: false, id: r.id, numero: r.numero, tipo, titulo: r.titulo, estado: r.estado, eh_solicitante: false };
      const completo = registroCompleto({ agora: e.agora, registros: [] }, sub, registroBase(e, sub, r, tipo));
      return {
        ...completo, terminal: terminal(r.estado), grupo_nome: NOMES_DOS_GRUPOS[r.grupo_id], responsavel_nome: NOMES[r.responsavel_id] ?? null,
        pode_atender: atende(sub, r), pode_assumir: false, vinculos: r.vinculos ?? [],
      };
    },
    ler_mudanca_do_atendimento: ({ p_tarefa_id }, sub) => {
      const e = doEstado();
      const r = achar(p_tarefa_id);
      if (!r) return null;
      if (!interno(sub, r)) {
        return aprova(sub, r) ? { visao: 'aprovador', ...cabecalho(sub, r) } : { visao: 'resumo', id: r.id, numero: r.numero };
      }
      const todos = conflitos(e, r);
      const visiveis = todos.filter((o) => ve(sub, o));
      return {
        visao: 'completa', ...cabecalho(sub, r), solicitante_id: r.solicitante_id, criado_em: iso(e.agora - DIA),
        modelo: r.tipo_mudanca === 'padrao' ? { id: 1, nome: MODELOS[0].nome, situacao: 'ativo' } : null,
        tarefas: e.tarefas.filter((t) => t.pai === r.id).map((t) => tarefaDaLista(sub, t)),
        conflitos: visiveis.map((o) => ({ id: o.id, numero: o.numero, titulo: o.titulo, estado: o.estado, janela_inicio: iso(o.inicio), janela_fim: iso(fim(o)), sobreposicao_minutos: sobreposicao(r, o) })),
        conflitos_ocultos: todos.length - visiveis.length,
      };
    },
    contexto_de_mudanca: ({ p_tarefa_id }, sub) => {
      const e = doEstado();
      const r = achar(p_tarefa_id);
      if (!r || !interno(sub, r)) return null;
      const filhas = e.tarefas.filter((t) => t.pai === r.id && !terminal(t.estado));
      return {
        id: r.id, variante: r.tipo_mudanca, risco: r.risco, pontuacao_risco: r.pontuacao, risco_elevado: null,
        campos_faltando: [...(r.respostas ? [] : ['respostas_risco']), ...(r.plano_teste ? [] : ['plano_teste'])],
        janela_inicio: iso(r.inicio), janela_fim: iso(fim(r)), janela_aprovada: r.estado === 'agendada', modelo_situacao: r.tipo_mudanca === 'padrao' ? 'ativo' : null,
        modelo_janela_maxima_minutos: r.tipo_mudanca === 'padrao' ? 120 : null, conflitos: conflitos(e, r).filter((o) => ve(sub, o)).map((o) => o.id),
        justificativa_conflito: r.justificativa_conflito !== null, congelamento: null, excecao_congelamento: false, dias_uteis_ate_janela: r.dias_uteis,
        justificativa_fora_do_prazo: false, ctask_planejamento_abertas: filhas.filter((t) => t.fase === 'planejamento').length,
        ctask_implementacao_abertas: filhas.filter((t) => ['implementacao', 'teste'].includes(t.fase)).length, ctask_abertas: filhas.length,
        aprovacoes_pendentes: r.aprovacoes.filter((a) => a.estado === 'pendente').length, aprovacao_concluida: r.estado === 'agendada',
        resultado: r.resultado, licoes_tamanho: (r.licoes ?? '').length, revisao_preenchida: r.revisao !== null, incidentes_causados: 0,
      };
    },
    contexto_de_acao: ({ p_tarefa_id }, sub) => {
      const r = achar(p_tarefa_id) ?? acharTarefa(p_tarefa_id);
      if (!r) return rpcsAnteriores.contexto_de_acao({ p_tarefa_id }, sub);
      const eMudanca = 'tipo_mudanca' in r;
      return {
        id: r.id, numero: r.numero, tipo: eMudanca ? 'mudanca' : 'tarefa_mudanca', estado: r.estado, versao: r.versao, motivo_espera: null,
        variante: eMudanca ? r.tipo_mudanca : null, pai_id: eMudanca ? null : r.pai, pai_terminal: eMudanca ? null : false, lote_demo_id: null,
        categoria_preenchida: false, termino_em: null, dias_uteis_desde_termino: null, eh_solicitante: r.solicitante_id === sub, eh_beneficiario: false,
        pode_atender: atende(sub, r), coordena: false, gestor_de_mudancas: gestor(sub), eh_responsavel: r.responsavel_id === sub,
        pode_ler_interno: interno(sub, r), pode_escrever_interno: atende(sub, r), grupo_atribuido_id: r.grupo_id, responsavel_id: r.responsavel_id,
        filhas_abertas: doEstado().tarefas.filter((t) => t.pai === r.id && !terminal(t.estado)).length, incidente_grave: false,
        tem_problema_vinculado: false, vinculo_pai_id: null, tem_filhos_por_vinculo: false, duplicado_de_id: null,
      };
    },
    ler_atividade_do_registro: (p, sub) => (achar(p.p_tarefa_id) ? { itens: [], cursor: null } : rpcsAnteriores.ler_atividade_do_registro(p, sub)),
    conferir_janela_de_mudanca: ({ p_servicos, p_inicio, p_fim, p_mudanca_id }, sub) => {
      const e = doEstado();
      e.chamadas.push('conferir_janela_de_mudanca');
      const alvo = { id: p_mudanca_id ?? 0, inicio: Date.parse(p_inicio), duracao: Date.parse(p_fim) - Date.parse(p_inicio), servico_id: p_servicos[0], afetados: p_servicos.slice(1) };
      const todos = conflitos(e, alvo);
      const visiveis = todos.filter((o) => ve(sub, o));
      return {
        conflitos: visiveis.map((o) => ({ id: o.id, numero: o.numero, titulo: o.titulo, estado: o.estado, janela_inicio: iso(o.inicio), janela_fim: iso(fim(o)), sobreposicao_minutos: sobreposicao(alvo, o) })),
        conflitos_ocultos: todos.length - visiveis.length, congelamentos: [], excecao: false,
      };
    },
    calendario_de_mudancas_do_atendimento: ({ p_de, p_ate, p_filtros }, sub) => {
      const e = doEstado();
      const [de, ate] = [Date.parse(p_de), Date.parse(p_ate)];
      const linhas = e.mudancas.filter((r) => ve(sub, r) && ATIVOS.concat('em_revisao').includes(r.estado) && r.inicio < ate && fim(r) > de
        && (!p_filtros?.grupos?.length || p_filtros.grupos.includes(r.grupo_id))
        && (!p_filtros?.servicos?.length || servicosDe(r).some((s) => p_filtros.servicos.includes(s))));
      const pares = [];
      for (const a of linhas) for (const b of linhas) if (a.id < b.id && (interno(sub, a) || interno(sub, b)) && conflitos(e, a).includes(b)) pares.push({ a: a.id, b: b.id });
      return {
        mudancas: linhas.map((r) => ({
          id: r.id, numero: r.numero, titulo: r.titulo, estado: r.estado, variante: r.tipo_mudanca, grupo_id: r.grupo_id, janela_inicio: iso(r.inicio), janela_fim: iso(fim(r)),
          servicos: servicosDe(r), risco: interno(sub, r) ? r.risco : null, conflito: interno(sub, r) ? conflitos(e, r).length > 0 : null,
          conflito_oculto: interno(sub, r) ? conflitos(e, r).some((o) => !ve(sub, o)) : null,
        })),
        pares, congelamentos: [],
      };
    },
    ler_historico_de_mudanca: ({ p_tarefa_id }) => ({
      linhas: [{ id: 1, criado_em: iso(doEstado().agora - DIA), ator: 'Rafaela Costa', tabela: 'tarefas', operacao: 'INSERT', acao: null, registro: achar(p_tarefa_id)?.numero ?? null, campos: [] }],
      proximo_cursor: null,
    }),
    registrar_mudanca_completa: ({ p_dados, p_enviar }, sub) => {
      gravar('registrar_mudanca_completa');
      const e = doEstado();
      if (p_enviar && !p_dados.respostas_risco) throw ERRO(400, '23514', 'campos');
      const id = e.proximaId++;
      const inicio = p_dados.janela_inicio ? Date.parse(p_dados.janela_inicio) : e.agora + 20 * DIA;
      const r = mudanca(e.agora, {
        id, numero: `CHG000${id}`, tipo_mudanca: p_dados.variante, titulo: p_dados.titulo, descricao: p_dados.descricao, estado: p_enviar ? 'aguardando_aprovacao' : 'rascunho',
        grupo_id: p_dados.grupo_id, responsavel_id: p_dados.responsavel_id ?? null, solicitante_id: sub, servico_id: p_dados.servico_id ?? 1,
        afetados: p_dados.servicos_afetados ?? [], inicio, duracao: p_dados.janela_fim ? Date.parse(p_dados.janela_fim) - inicio : 2 * HORA,
        respostas: p_dados.respostas_risco ?? null, justificativa: p_dados.justificativa ?? null, plano_teste: p_dados.plano_teste ?? null,
        justificativa_conflito: p_dados.justificativa_conflito ?? null, emergencia: p_dados.justificativa_emergencia ?? null,
        vinculos: p_dados.incidente ? [{ id: 1, tipo: 'relacionado', sentido: 'saida', numero: p_dados.incidente, titulo: 'Incidente vinculado', estado: 'em_atendimento' }] : [],
      });
      e.mudancas.push(r);
      return gravado(r);
    },
    salvar_mudanca: ({ p_tarefa_id, p_versao, p_campos }, sub) => {
      gravar('salvar_mudanca');
      const r = doRegistro(p_tarefa_id, sub, p_versao);
      if ('plano_teste' in p_campos) r.plano_teste = p_campos.plano_teste;
      if (p_campos.respostas_risco) r.respostas = p_campos.respostas_risco;
      r.versao += 1;
      return { ...gravado(r), conflitos: [] };
    },
    avancar_mudanca: (p, sub) => {
      gravar('avancar_mudanca');
      const r = doRegistro(p.p_tarefa_id, sub, p.p_versao);
      const pede = ['avaliacao', 'aguardando_aprovacao'].includes(p.p_para) && !r.justificativa_conflito && conflitos(doEstado(), r).length > 0;
      if (pede && !p.p_justificativa_conflito) throw ERRO(400, '23514', 'conflito');
      r.justificativa_conflito = p.p_justificativa_conflito ?? r.justificativa_conflito;
      r.estado = p.p_para;
      r.versao += 1;
      return gravado(r);
    },
    registrar_resultado_mudanca: (p, sub) => {
      gravar('registrar_resultado_mudanca');
      const r = doRegistro(p.p_tarefa_id, sub, p.p_versao);
      Object.assign(r, { resultado: p.p_resultado, licoes: p.p_licoes, inicio_real: p.p_inicio_real, fim_real: p.p_fim_real });
      r.versao += 1;
      return gravado(r);
    },
    decidir_aprovacao: (p, sub) => {
      const r = doEstado().mudancas.find((m) => m.aprovacoes.some((a) => a.id === p.p_aprovacao_id));
      if (!r) return rpcsAnteriores.decidir_aprovacao(p, sub);
      gravar('decidir_aprovacao');
      const a = r.aprovacoes.find((x) => x.id === p.p_aprovacao_id);
      Object.assign(a, { estado: p.p_decisao, comentario: p.p_comentario ?? null, decidido_em: iso(Date.now()) });
      return { id: a.id };
    },
    mudar_estado_registro: (p, sub) => {
      const t = acharTarefa(p.p_tarefa_id);
      if (!t) return rpcsAnteriores.mudar_estado_registro(p, sub);
      gravar('mudar_estado_registro');
      if (p.p_versao !== t.versao) throw ERRO(409, '40001', 'versao');
      t.estado = p.p_estado;
      t.nota = p.p_nota ?? null;
      t.versao += 1;
      return { ...gravado(t), visivel: true };
    },
    cancelar_registro: (p, sub) => {
      const t = acharTarefa(p.p_tarefa_id) ?? achar(p.p_tarefa_id);
      if (!t) return rpcsAnteriores.cancelar_registro(p, sub);
      gravar('cancelar_registro');
      if (p.p_versao !== t.versao) throw ERRO(409, '40001', 'versao');
      t.estado = 'tipo_mudanca' in t ? 'cancelada' : 'cancelada';
      t.versao += 1;
      return { ...gravado(t), visivel: true };
    },
    criar_tarefa_filha: (p, sub) => {
      if (!achar(p.p_pai_id)) return rpcsAnteriores.criar_tarefa_filha(p, sub);
      gravar('criar_tarefa_filha');
      const e = doEstado();
      const id = e.proximaTarefa++;
      e.tarefas.push({ id, numero: `CTASK000${id}`, pai: p.p_pai_id, titulo: p.p_titulo, estado: 'aberta', versao: 1, fase: p.p_fase, grupo_id: p.p_grupo_id, responsavel_id: p.p_responsavel_id ?? null });
      return { id, numero: `CTASK000${id}`, estado: 'aberta', versao: 1 };
    },
    vincular_registros: (p, sub) => {
      const r = achar(p.p_origem_id);
      if (!r) return rpcsAnteriores.vincular_registros(p, sub);
      gravar('vincular_registros');
      const alvo = doAtendimento().registros.find((x) => x.id === p.p_destino_id);
      r.vinculos.push({ id: r.vinculos.length + 2, tipo: p.p_tipo, sentido: 'saida', numero: alvo.numero, titulo: alvo.titulo, estado: alvo.estado });
      return { id: r.id };
    },
  };
  return nova;
}

/** As tabelas de referência das telas de mudança (Data API); só o que o falso do console não dá. */
export function tabelasDasMudancas(doEstado, anteriores, doConsole) {
  const so = (nome, quando, linhas) => {
    const antes = anteriores[nome];
    return (f, corpo, sub) => (doConsole(sub) && quando(f) ? linhas(f, sub) : antes(f, corpo, sub));
  };
  return {
    modelos_mudanca: () => doEstado().modelos,
    acessos_grupo_tipo: () => [],
    servicos: so('servicos', (f) => f.select.includes('criticidade'), () => SERVICOS),
    motivos_cancelamento: so('motivos_cancelamento', (f) => f.select.includes('tipo'), () => MOTIVOS),
    membros_grupo: so('membros_grupo', (f) => f.eq.usuario_id !== undefined, (f) => Object.entries(MEMBROS)
      .filter(([, m]) => m.includes(f.eq.usuario_id)).map(([g]) => ({ grupo_id: Number(g) }))),
  };
}

export const nomesDasMudancas = NOMES;

/** Outra sessão muda a CHG: sobe a versão (o conflito do RF-MU29). */
export function mudarMudancaPorOutraSessao(estado, numero) {
  estado.mudancas.find((r) => r.numero === numero).versao += 1;
}

export const mudancaDoFalso = (estado, numero) => estado.mudancas.find((r) => r.numero === numero);
export const tarefaDoFalso = (estado, numero) => estado.tarefas.find((t) => t.numero === numero);
