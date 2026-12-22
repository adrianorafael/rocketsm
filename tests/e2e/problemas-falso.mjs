// Os problemas no Supabase falso (spec 0027): a TELA-116, a TELA-107 e a
// TELA-129. Importado por tests/e2e/supabase-falso.mjs depois das mudanças: os
// PRB têm ids próprios (9100+), e o que não é deles segue para o falso
// anterior. Os formatos seguem os esquemas estritos de lib/dados/problemas.ts
// e lib/dados/mudancas.ts. Não é o banco: as regras reais estão no ensaio
// (qa/banco/problemas-atendimento.sql).
import { RAFAELA, registroCompleto } from './atendimento-falso.mjs';
import { RENATA } from './administracao-falso.mjs';
import { JULIANA } from './mudancas-falso.mjs';

const N1 = 31;
const HORA = 3600 * 1000;
const GRUPOS = [{ id: 31, nome: 'Service Desk N1' }, { id: 32, nome: 'Infraestrutura' }];
const SERVICOS = [{ id: 1, nome: 'Impressão corporativa' }, { id: 2, nome: 'Acesso remoto' }];
const ERRO = (status, code, message = code) => ({ status, corpo: { code, message, details: null, hint: null } });
const iso = (ms) => new Date(ms).toISOString();

function problema(o) {
  return {
    descricao: 'Falhas repetidas de impressão no terceiro andar.', estado: 'em_analise', versao: 2, grupo_id: N1, responsavel_id: RAFAELA,
    causa_raiz: null, metodo: null, contorno: null, solucao_definitiva: null, justificativa_sem_mudanca: null, incidentes: ['INC0004512'], coordena: false, artigo: null, artigo_id: null, sensivel: false, rascunho_oculto: false, sem_categorias: false, categoria_extra: false, ...o,
  };
}

export function estadoDosProblemas(agora = Date.now()) {
  return {
    agora, chamadas: [], proximo: 9150, restritos: [], resolucao: null,
    problemas: [problema({ id: 9100, numero: 'PRB0009100', titulo: 'Impressora do 3º andar falha com frequência' })],
    congelamentos: [{
      id: 1, nome: 'Fechamento do mês', inicio: iso(agora + 20 * 24 * HORA), fim: iso(agora + 22 * 24 * HORA), todos_servicos: true,
      motivo: 'Fechamento contábil.', versao: 1, criado_por: 'Juliana Reis', servicos: [],
    }],
    modelos: [{
      id: 1, nome: 'Trocar o toner da impressora central', descricao: 'Troca programada.', servico_id: 1, servico: 'Impressão corporativa', grupo_id: N1,
      grupo: 'Service Desk N1', plano_implementacao: 'Trocar o toner.', plano_teste: 'Imprimir uma página de teste.', plano_reversao: 'Recolocar o toner anterior.',
      tempo_reversao_minutos: 15, janela_maxima_minutos: 120, situacao: 'ativo', justificativa_situacao: null, ativado_por: 'Juliana Reis',
      ativado_em: iso(agora - 30 * 24 * HORA), atualizado_em: '2026-12-01T10:00:00.000001+00:00', usos: 3,
      tarefas: [{ ordem: 1, titulo: 'Avisar os usuários', fase: 'planejamento', grupo_id: N1 }],
    }],
  };
}

const atende = (sub) => sub === RAFAELA;

export function rpcsDosProblemas(doEstado, rpcsAnteriores) {
  const achar = (id) => doEstado().problemas.find((p) => p.id === Number(id));
  const porNumero = (n) => doEstado().problemas.find((p) => p.numero === n);
  const chamada = (nome) => doEstado().chamadas.push(nome);
  const gravado = (p) => ({ id: p.id, numero: p.numero, estado: p.estado, versao: p.versao });

  const completo = (sub, p) => registroCompleto({ agora: doEstado().agora, registros: [] }, sub, {
    ...p, tipo: 'problema', prioridade: 'P3', impacto: 'medio', urgencia: 'media', motivo_espera: null, categoria_id: null, servico_id: 1,
    sistemas_afetados: null, canal_abertura: 'agente', pai_id: null, em_copia: [], codigo_resolucao: null, resolvido_em: null, solicitante_id: sub,
    criado_em: iso(doEstado().agora - 24 * HORA), atualizado_em: iso(doEstado().agora - HORA), prazo: null, alerta: 0, pausado: false, notas: [], eventos: [],
    vinculos: [],
  });

  const incidentes = (p) => p.incidentes.map((numero) => ({
    id: Number(numero.slice(3)), numero, titulo: 'Impressora do 3º andar não imprime', estado: 'em_atendimento', aberto_por: 'Carla Mendes', aberto_em: iso(doEstado().agora - 30 * HORA),
  }));

  return {
    ler_registro_do_atendimento: ({ p_numero }, sub) => {
      const p = porNumero(p_numero);
      if (!p) return rpcsAnteriores.ler_registro_do_atendimento({ p_numero }, sub);
      if (!atende(sub)) return null;
      return { ...completo(sub, p), pode_atender: true, pode_assumir: false, grupo_nome: 'Service Desk N1' };
    },
    ler_atividade_do_registro: (corpo, sub) => (achar(corpo.p_tarefa_id) ? { itens: [], cursor: null } : rpcsAnteriores.ler_atividade_do_registro(corpo, sub)),
    ler_problema_do_atendimento: ({ p_numero }, sub) => {
      const p = porNumero(p_numero);
      if (!p || !atende(sub)) return null;
      return {
        id: p.id, numero: p.numero, estado: p.estado, versao: p.versao, pode_ler_interno: true, sensivel: p.sensivel, pode_atender: true, coordena: p.coordena,
        analise: {
          causa_raiz: p.causa_raiz, metodo: p.metodo, contorno: p.contorno, solucao_definitiva: p.solucao_definitiva,
          justificativa_sem_mudanca: p.justificativa_sem_mudanca, artigo_id: p.artigo_id,
        },
        causa_identificada: null, incidentes: incidentes(p), incidentes_ocultos: 1, mudancas_causadoras: [], mudancas_que_resolvem: [],
        tarefas: [], artigos: p.artigo ? [p.artigo] : [], tem_rascunho_oculto: p.rascunho_oculto, // A categoria extra é a que a tela lista e o banco recusa (sem nível).
        categorias: p.sem_categorias ? [] : [{ id: 1, nome: 'Acessos' }, ...(p.categoria_extra ? [{ id: 2, nome: 'Redes' }] : [])],
      };
    },
    contexto_de_problema: ({ p_tarefa_id }) => {
      const p = achar(p_tarefa_id);
      if (!p) return null;
      return {
        id: p.id, servico_preenchido: true, causa_raiz_tamanho: (p.causa_raiz ?? '').length, contorno_preenchido: Boolean(p.contorno),
        solucao_definitiva_tamanho: (p.solucao_definitiva ?? '').length, justificativa_sem_mudanca: Boolean(p.justificativa_sem_mudanca), artigo_id: p.artigo_id,
        artigo_estado: p.artigo_id ? p.artigo.estado : null, mudanca_resolveu: false, ptask_abertas: 0, dias_uteis_desde_resolucao: null,
        incidentes: p.incidentes.map((numero) => ({ id: Number(numero.slice(3)), numero, estado: 'em_atendimento', motivo_pendente: null })),
      };
    },
    contexto_de_acao: (corpo, sub, claims) => {
      const p = achar(corpo.p_tarefa_id);
      if (!p) return rpcsAnteriores.contexto_de_acao(corpo, sub, claims);
      // O mesmo formato do falso do console, com o tipo e a versão do problema.
      const base = rpcsAnteriores.contexto_de_acao({ ...corpo, p_tarefa_id: 4512 }, sub, claims);
      return { ...base, id: p.id, tipo: 'problema', estado: p.estado, versao: p.versao, filhas_abertas: 0, coordena: p.coordena };
    },
    registrar_analise_problema: (corpo) => {
      chamada('registrar_analise_problema');
      const p = achar(corpo.p_tarefa_id);
      if (!p) throw ERRO(404, 'P0002');
      if (corpo.p_versao !== p.versao) throw ERRO(409, '40001');
      for (const [chave, campo] of [['p_causa_raiz', 'causa_raiz'], ['p_metodo', 'metodo'], ['p_contorno', 'contorno'],
        ['p_solucao_definitiva', 'solucao_definitiva'], ['p_justificativa_sem_mudanca', 'justificativa_sem_mudanca']]) {
        if (corpo[chave] !== null && corpo[chave] !== undefined) p[campo] = corpo[chave] || null;
      }
      p.versao += 1;
      return gravado(p);
    },
    preparar_problema: ({ p_numeros }) => ({
      itens: p_numeros.map((numero) => ({
        numero, id: Number(numero.slice(3)), encontrado: true, estado: 'em_atendimento', ja_tem_problema: false, pode_vincular: true,
        sensivel: doEstado().restritos.includes(numero),
      })),
      // Do incidente restrito o banco não copia nada.
      copia: p_numeros.some((n) => doEstado().restritos.includes(n)) ? null : {
        titulo: 'Impressora do 3º andar não imprime', descricao: 'A impressora mostra papel atolado.', servico_id: 1, impacto: 'alto', urgencia: 'media', grupo_id: N1,
      },
    }),
    resolver_problema: (corpo) => {
      chamada('resolver_problema');
      const p = achar(corpo.p_tarefa_id);
      doEstado().resolucao = corpo;
      Object.assign(p, { estado: 'resolvido', versao: p.versao + 1, solucao_definitiva: corpo.p_solucao });
      return { ...gravado(p), resolvidos: corpo.p_incidentes ?? [], pendentes: [] };
    },
    gerar_erro_conhecido: (corpo) => {
      chamada('gerar_erro_conhecido');
      const p = achar(corpo.p_tarefa_id ?? corpo.p_problema_id);
      p.artigo = {
        id: 9901, numero: 'KB0009901', titulo: p.titulo, estado: 'rascunho', versao: 1, visibilidade: 'interno', categoria_id: null, servico_id: 1,
        resumo: null, palavras_chave: [], corpo: 'Rascunho.', sintomas: null, causa: null, contorno: null, proprio: true, pode_editar: true, pode_publicar: true,
      };
      return { id: 9901, numero: 'KB0009901', versao: 1 };
    },
    salvar_artigo: (corpo, sub, claims) => {
      const p = doEstado().problemas.find((x) => x.artigo?.id === corpo.p_artigo_id);
      if (!p) return rpcsAnteriores.salvar_artigo(corpo, sub, claims);
      chamada('salvar_artigo');
      // O falso recusa categoria sem nível, como o banco.
      if (corpo.p_categoria_id !== 1) throw ERRO(403, '42501');
      Object.assign(p.artigo, {
        categoria_id: corpo.p_categoria_id, sintomas: corpo.p_sintomas, causa: corpo.p_causa, contorno: corpo.p_contorno, versao: p.artigo.versao + 1,
      });
      return { id: p.artigo.id, versao: p.artigo.versao, proxima_versao: null };
    },
    publicar_artigo: (corpo, sub, claims) => {
      const p = doEstado().problemas.find((x) => x.artigo?.id === corpo.p_artigo_id);
      if (!p) return rpcsAnteriores.publicar_artigo(corpo, sub, claims);
      chamada('publicar_artigo');
      if (p.artigo.categoria_id === null) throw ERRO(400, '23514');
      Object.assign(p.artigo, { estado: 'publicado', versao: p.artigo.versao + 1 });
      return { id: p.artigo.id, numero: p.artigo.numero, slug: 'erro-conhecido', versao: p.artigo.versao, versao_publicada: 1 };
    },
    vincular_erro_conhecido: (corpo) => {
      chamada('vincular_erro_conhecido');
      const p = achar(corpo.p_tarefa_id);
      Object.assign(p, { artigo_id: corpo.p_artigo_id, versao: p.versao + 1 });
      return gravado(p);
    },
    mudar_estado_registro: (corpo, sub, claims) => {
      const p = achar(corpo.p_tarefa_id);
      if (!p) return rpcsAnteriores.mudar_estado_registro(corpo, sub, claims);
      chamada('mudar_estado_registro');
      Object.assign(p, { estado: corpo.p_estado, versao: p.versao + 1 });
      return gravado(p);
    },
    fechar_problema: (corpo) => {
      chamada('fechar_problema');
      const p = achar(corpo.p_tarefa_id);
      Object.assign(p, { estado: 'fechado', versao: p.versao + 1 });
      return gravado(p);
    },
    cancelar_registro: (corpo, sub, claims) => {
      const p = achar(corpo.p_tarefa_id);
      if (!p) return rpcsAnteriores.cancelar_registro(corpo, sub, claims);
      chamada('cancelar_registro');
      if (!p.coordena) throw ERRO(403, '42501');
      Object.assign(p, { estado: 'cancelado', versao: p.versao + 1 });
      return gravado(p);
    },
    registrar_problema: (corpo) => {
      chamada('registrar_problema');
      const e = doEstado();
      const p = problema({
        id: e.proximo, numero: `PRB000${e.proximo}`, titulo: corpo.p_titulo, descricao: corpo.p_descricao, estado: 'novo', versao: 1,
        incidentes: (corpo.p_incidentes ?? []).map((id) => `INC000${id}`),
      });
      e.proximo += 1;
      e.problemas.push(p);
      return gravado(p);
    },
    ler_configuracao_de_mudancas: (_c, sub) => {
      const e = doEstado();
      return {
        pode_editar_modelos: sub === JULIANA, pode_gerir_congelamentos: sub === JULIANA || sub === RENATA, modelos: e.modelos, congelamentos: e.congelamentos,
        servicos: SERVICOS, grupos: GRUPOS,
      };
    },
    criar_congelamento: (corpo) => {
      chamada('criar_congelamento');
      const e = doEstado();
      const id = e.congelamentos.length + 1;
      e.congelamentos.push({
        id, nome: corpo.p_nome, inicio: corpo.p_inicio, fim: corpo.p_fim, todos_servicos: (corpo.p_servicos ?? []).length === 0, motivo: corpo.p_motivo,
        versao: 1, criado_por: 'Juliana Reis', servicos: SERVICOS.filter((s) => (corpo.p_servicos ?? []).includes(s.id)),
      });
      return { id };
    },
    alterar_congelamento: (corpo) => {
      chamada('alterar_congelamento');
      const c = doEstado().congelamentos.find((x) => x.id === corpo.p_id);
      if (!c || c.versao !== corpo.p_versao) throw ERRO(409, '40001');
      Object.assign(c, { nome: corpo.p_nome, inicio: corpo.p_inicio, fim: corpo.p_fim, motivo: corpo.p_motivo, versao: c.versao + 1 });
      return { id: c.id };
    },
    remover_congelamento: (corpo) => {
      chamada('remover_congelamento');
      const e = doEstado();
      const c = e.congelamentos.find((x) => x.id === corpo.p_id);
      if (!c || c.versao !== corpo.p_versao) throw ERRO(409, '40001');
      e.congelamentos = e.congelamentos.filter((x) => x !== c);
      return { id: c.id };
    },
    salvar_modelo_conferido: (corpo) => {
      chamada('salvar_modelo_conferido');
      const m = doEstado().modelos.find((x) => x.id === corpo.p_id);
      if (m && m.atualizado_em !== corpo.p_atualizado_em) throw ERRO(409, '40001');
      if (m) Object.assign(m, { nome: corpo.p_dados.nome, atualizado_em: new Date().toISOString() });
      return { id: corpo.p_id ?? 2 };
    },
  };
}

/** As tabelas de referência que o falso anterior não tem. */
export function tabelasDosProblemas(anteriores) {
  const valores = ['alto', 'medio', 'baixo'];
  const motivos = anteriores.motivos_cancelamento;
  return {
    motivos_cancelamento: (f, ...resto) => (f.eq.tipo === 'problema' ? [{ id: 31, rotulo: 'Aberto por engano', uso: 'agente', exige_texto: false }] : motivos(f, ...resto)),
    matriz_prioridade: () => valores.flatMap((impacto) => ['alta', 'media', 'baixa'].map((urgencia) => ({ impacto, urgencia, prioridade: 'P3' }))),
  };
}
