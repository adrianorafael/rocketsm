// O checklist de go-live e a privacidade no Supabase falso (spec 0034,
// entrega A): as RPCs e as tabelas lidas pelas TELAS-201 e 236, nos formatos
// dos esquemas de lib/dados. Não é o banco: as regras reais estão no ensaio
// (qa/banco/administracao-golive.sql e lgpd.sql).

import { BRUNO, pessoasDaAdministracao } from './administracao-falso.mjs';

const ERRO = (status, code, message = code) => ({ status, corpo: { code, message, details: null, hint: null } });
const agoraISO = () => new Date().toISOString();

const AUTOMATICOS = ['nome_da_empresa', 'primeiro_administrador', 'segundo_administrador', 'mfa_administradores',
  'demonstracao_bloqueada', 'politica_de_privacidade', 'chaves_com_validade'];
const MANUAIS = ['backup_agendado', 'restauracao_ensaiada', 'dominio_de_email', 'gancho_de_token', 'retencao_revisada', 'login_revisado'];

export function estadoDoGoLive() {
  return {
    identificacao: { nome_empresa: 'Empresa não configurada', dpo_nome: null, dpo_email: null, atualizado_em: agoraISO() },
    confirmacoes: [],
    concluido_em: null,
    politicas: [
      { categoria: 'auditoria', descricao: 'Trilha de auditoria', acao: 'sinalizar', unidade: 'anos', prazo: 5, minimo: 1, maximo: 20, ativo: true },
      { categoria: 'eventos_limite', descricao: 'Contadores de limite de taxa', acao: 'excluir', unidade: 'dias', prazo: 1, minimo: 1, maximo: 1, ativo: true },
    ],
    finalidades: [
      { codigo: 'prestar_servico', finalidade: 'Prestar o serviço de TI', base_legal_proposta: 'Execução de contrato', base_legal: null, confirmada_em: null },
    ],
    pedidos: [{
      id: 7, titular_id: BRUNO, titular: 'Bruno Alves', tipo: 'eliminacao', estado: 'recebida', campos: null,
      justificativa: 'Saí da empresa.', prazo_em: new Date(Date.now() - 86400000).toISOString(), criado_em: agoraISO(), atrasado: true,
    }],
    anonimizados: [],
    // TELA-235 (entrega B): 60 eventos, do mais recente ao mais antigo, e os pedidos recebidos.
    trilha: Array.from({ length: 60 }, (_, i) => ({
      id: 1000 - i, criado_em: new Date(Date.now() - (i + 1) * 3600_000).toISOString(),
      autor: i % 7 === 0 ? null : 'Renata Farias', ator_tipo: i % 7 === 0 ? 'sistema' : 'usuario',
      tabela: i === 0 ? 'perfis' : 'tarefas', operacao: i === 0 ? 'UPDATE' : 'ACAO', acao: i === 0 ? null : 'estado.mudou',
      alvo: i === 0 ? 'Bruno Alves' : `INC00004${String(i).padStart(2, '0')}`, canal: 'app', ip: '192.0.2.10', demonstracao: false,
    })),
    pedidosDaTrilha: [],
  };
}

/** @param {() => ReturnType<typeof estadoDoGoLive>} estado */
export function rpcsDoGoLive(estado) {
  const ok = (item) => {
    const e = estado();
    if (item === 'nome_da_empresa') return e.identificacao.nome_empresa !== 'Empresa não configurada';
    if (item === 'politica_de_privacidade') return e.identificacao.dpo_nome !== null && e.finalidades.every((f) => f.base_legal);
    if (MANUAIS.includes(item)) return e.confirmacoes.some((c) => c.item === item);
    return true;
  };
  const checklist = () => {
    const itens = [...AUTOMATICOS, ...MANUAIS].map((item) => ({ item, tipo: MANUAIS.includes(item) ? 'manual' : 'automatico', ok: ok(item) }));
    return { itens, concluivel: itens.every((i) => i.ok), confirmacoes: estado().confirmacoes, concluido_em: estado().concluido_em };
  };
  const recente = (claims) => (claims?.amr ?? []).some((m) => m.method === 'totp' && Math.floor(Date.now() / 1000) - m.timestamp < 600);
  return {
    ler_checklist_go_live: () => checklist(),
    confirmar_item_go_live: ({ p_item: item, p_confirmado: confirmado, p_observacao: observacao }) => {
      const e = estado();
      e.confirmacoes = e.confirmacoes.filter((c) => c.item !== item);
      if (confirmado) e.confirmacoes.push({ item, confirmado_em: agoraISO(), observacao, confirmado_por: 'Renata Farias' });
      return { item, confirmado };
    },
    concluir_go_live: () => {
      if (!checklist().concluivel) throw ERRO(400, '23514');
      estado().concluido_em = agoraISO();
      return { concluido_em: estado().concluido_em };
    },
    ler_identificacao_da_instalacao: () => estado().identificacao,
    salvar_identificacao_da_instalacao: (c) => {
      const e = estado();
      if (c.p_atualizado_em !== e.identificacao.atualizado_em) throw ERRO(409, '40001');
      e.identificacao = { nome_empresa: c.p_nome_empresa, dpo_nome: c.p_dpo_nome, dpo_email: c.p_dpo_email, atualizado_em: agoraISO() };
      return e.identificacao;
    },
    ler_regras_notificacao: () => [],
    fila_pedidos_titular: () => estado().pedidos,
    atender_pedido_titular: ({ p_id: id, p_estado: novo }) => {
      const e = estado();
      if (novo === 'em_analise') e.pedidos = e.pedidos.map((p) => (p.id === id ? { ...p, estado: novo } : p));
      else e.pedidos = e.pedidos.filter((p) => p.id !== id);
      return { id, estado: novo };
    },
    anonimizar_titular: ({ p_titular: titular, p_confirmacao: confirmacao, p_pedido_id: pedido }, sub, claims) => {
      const pessoa = pessoasDaAdministracao()[titular];
      if (confirmacao.toLowerCase() !== pessoa.email.toLowerCase()) throw ERRO(400, '22023');
      if (pessoa.papeis.includes('administrador') && !recente(claims)) throw ERRO(403, '28R01');
      estado().anonimizados.push(titular);
      estado().pedidos = estado().pedidos.filter((p) => p.id !== pedido);
      return { pseudonimo: 'Pessoa anonimizada 1' };
    },
    alterar_politica_retencao: ({ p_categoria: categoria, p_prazo: prazo }) => {
      estado().politicas = estado().politicas.map((p) => (p.categoria === categoria ? { ...p, prazo } : p));
      return { categoria, prazo };
    },
    ler_trilha_de_auditoria: ({ p_filtros: f, p_cursor: cursor, p_limite: limite }) => {
      estado().pedidosDaTrilha.push({ filtros: f, cursor });
      const chaves = ['de', 'ate', 'pessoa', 'numero', 'tabela', 'operacao', 'acao', 'demo'];
      if (!f.de || !f.ate || Object.keys(f).some((k) => !chaves.includes(k))) throw ERRO(400, '22023');
      let linhas = estado().trilha.filter((l) => (!f.pessoa || l.alvo === 'Bruno Alves') && (!f.tabela || l.tabela === f.tabela));
      const total = linhas.length;
      if (cursor) linhas = linhas.filter((l) => l.id < cursor.id);
      const pagina = linhas.slice(0, limite);
      const ultima = pagina.at(-1);
      return {
        linhas: pagina, total, total_limitado: false,
        proximo: linhas.length > limite && ultima ? { criado_em: ultima.criado_em, id: ultima.id } : null,
      };
    },
    ler_evento_de_auditoria: ({ p_id: id }) => {
      const l = estado().trilha.find((x) => x.id === id);
      if (!l) return null;
      return l.tabela === 'perfis'
        ? { ...l, antes: { nome: 'Bruno', ativo: true }, depois: { nome: 'Bruno Alves', ativo: true }, campos: ['nome'] }
        : { ...l, antes: null, depois: { estado: 'em_atendimento' }, campos: ['estado'] };
    },
    registrar_base_legal: ({ p_codigo: codigo, p_base_legal: base }) => {
      estado().finalidades = estado().finalidades.map((f) => (f.codigo === codigo ? { ...f, base_legal: base, confirmada_em: agoraISO() } : f));
      return { codigo, base_legal: base };
    },
  };
}

/** @param {() => ReturnType<typeof estadoDoGoLive>} estado */
export function tabelasDoGoLive(estado) {
  return {
    politicas_retencao: () => estado().politicas,
    finalidades_tratamento: () => estado().finalidades,
  };
}
