// Estrutura, grupos, papéis, categorias e serviços no Supabase falso (spec
// 0031): as RPCs das TELAS-206 a 208 e 241 a 243, nos formatos de
// lib/dados/administracao.ts e lib/dados/configuracao.ts. Os grupos 1 a 4
// têm os nomes dos da administração (administracao-falso.mjs), e os membros
// continuam nos perfis dela: `listar_grupos`, `incluir_membro_grupo` e
// `retirar_membro_grupo` daqui substituem as de lá com o mesmo efeito. Não
// é o banco: as regras reais estão no ensaio (qa/banco/administracao-estrutura.sql).

const ERRO = (status, code, message = code, details = null) => ({ status, corpo: { code, message, details, hint: null } });
const TIPOS = ['requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente', 'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca', 'artigo'];
let relogio = Date.UTC(2026, 11, 20, 10, 0, 0);
const marca = () => new Date((relogio += 1000)).toISOString();

function grupo(id, nome, p = {}) {
  return {
    id, nome, descricao: null, finalidade: 'atendimento', email: null, pai_id: null, visivel_para_grupo_pai: false, restrito: false,
    ativo: true, calendario_id: 1, definicao_sla_padrao_id: null, canal_chat: 'nenhum', canal_slack_id: null, atualizado_em: marca(),
    registros_abertos: 0, niveis: {}, itens_sensiveis: [], ...p,
  };
}

/** O estado inicial (reiniciado com o do falso). */
export function estadoDaEstrutura() {
  return {
    proximo: 100,
    falharGrupos: false,
    falharContagem: false,
    grupos: [
      grupo(1, 'Rede', { canal_chat: 'teams', registros_abertos: 3, niveis: { problema: 'ler_todos' } }),
      grupo(2, 'Servidores', { pai_id: 1, visivel_para_grupo_pai: true }),
      grupo(3, 'Service Desk', { email: JSON.parse('"servicedesk\\u0040e2e.invalid"'), itens_sensiveis: [{ id: 9, nome: 'Acesso à folha de pagamento' }] }),
      grupo(4, 'Legado', { ativo: false }),
      grupo(5, 'Comitê de mudanças', { finalidade: 'cab' }),
    ],
    estrutura: {
      departamentos: [
        { id: 1, nome: 'Tecnologia', ativo: true, atualizado_em: marca(), gestor: null, pessoas: 10 },
        { id: 2, nome: 'Financeiro', ativo: true, atualizado_em: marca(), gestor: null, pessoas: 5 },
      ],
      localizacoes: [{ id: 1, nome: 'Matriz', ativo: true, atualizado_em: marca(), pessoas: 15 }],
    },
    categorias: [
      { id: 1, tipo: 'incidente', nome: 'Rede', pai_id: null, sensivel: false, grupo_restrito_id: null, ativo: true, atualizado_em: marca(), em_uso: true },
      { id: 2, tipo: 'incidente', nome: 'Wi-Fi', pai_id: 1, sensivel: false, grupo_restrito_id: null, ativo: true, atualizado_em: marca(), em_uso: true },
      { id: 3, tipo: 'incidente', nome: 'Assédio', pai_id: null, sensivel: true, grupo_restrito_id: 3, ativo: true, atualizado_em: marca(), em_uso: true },
      { id: 4, tipo: 'problema', nome: 'Capacidade', pai_id: null, sensivel: false, grupo_restrito_id: null, ativo: true, atualizado_em: marca(), em_uso: false },
    ],
    uso: [{ id: 1, registros: 12 }, { id: 2, registros: 4 }],
    servicos: [
      { id: 1, nome: 'E-mail', descricao: null, criticidade: 'alta', grupo_suporte_id: 2, dono_id: null, janela_manutencao: 'Domingo, 2h às 4h', sistemas: ['Exchange'], ativo: true, atualizado_em: marca() },
    ],
  };
}

const niveisCompletos = (n) => Object.fromEntries(TIPOS.map((t) => [t, n[t] ?? 'atender_atribuidos']));

/**
 * @param {() => ReturnType<typeof estadoDaEstrutura>} doEstado
 * @param {() => { perfis: { id: string, nome: string, estado: string, papeis: string[], grupos: { id: number, coordenador: boolean }[] }[] }} daAdministracao
 */
export function rpcsDaEstrutura(doEstado, daAdministracao) {
  const exigirGrupo = (id) => {
    const g = doEstado().grupos.find((x) => x.id === id);
    if (!g) throw ERRO(404, 'P0002', 'grupo');
    return g;
  };
  const membros = (id) => daAdministracao().perfis.filter((p) => p.grupos.some((g) => g.id === id));
  const nomeDaPessoa = (id) => daAdministracao().perfis.find((p) => p.id === id)?.nome ?? null;
  const versao = (atual, pedido) => {
    if (atual !== pedido) throw ERRO(409, '40001', 'versao');
  };
  const nomeRepetido = (lista, nome, id) => {
    if (lista.some((x) => x.id !== id && x.nome.toLowerCase() === String(nome).trim().toLowerCase())) throw ERRO(409, '23505', 'nome');
  };
  return {
    listar_grupos: () => {
      if (doEstado().falharGrupos) throw ERRO(500, 'XX000', 'falha simulada');
      return doEstado().grupos.map((g) => ({
        id: g.id, nome: g.nome, finalidade: g.finalidade, pai_id: g.pai_id, visivel_para_grupo_pai: g.visivel_para_grupo_pai, restrito: g.restrito,
        ativo: g.ativo, membros: membros(g.id).length, coordenadores: membros(g.id).filter((p) => p.grupos.some((x) => x.id === g.id && x.coordenador)).length,
      }));
    },
    ler_grupo: ({ p_grupo }) => {
      const g = exigirGrupo(p_grupo);
      const { niveis, ...resto } = g;
      return {
        ...resto, tem_filhos: doEstado().grupos.some((x) => x.pai_id === g.id),
        membros: membros(g.id).map((p) => ({ id: p.id, nome: p.nome, ativo: p.estado === 'ativo', coordenador: p.grupos.some((x) => x.id === g.id && x.coordenador) })),
        niveis: niveisCompletos(niveis),
      };
    },
    salvar_grupo: (a) => {
      const e = doEstado();
      nomeRepetido(e.grupos, a.p_nome, a.p_id);
      if (a.p_pai_id !== null) {
        const pai = e.grupos.find((x) => x.id === a.p_pai_id);
        if (!pai || !pai.ativo || pai.pai_id !== null || pai.id === a.p_id || e.grupos.some((x) => x.pai_id === a.p_id)) throw ERRO(400, '23514', 'hierarquia');
      }
      let g = a.p_id === null ? null : exigirGrupo(a.p_id);
      if (g) versao(g.atualizado_em, a.p_atualizado_em);
      if (a.p_restrito && !(g?.restrito ?? false) && !a.p_confirmacao) throw ERRO(400, '22023', 'confirme');
      if (g && g.ativo && !a.p_ativo && g.registros_abertos > 0 && !a.p_confirmacao) throw ERRO(400, '22023', 'confirme');
      if (!g) { g = grupo(e.proximo++, a.p_nome); e.grupos.push(g); }
      Object.assign(g, {
        nome: a.p_nome.trim(), descricao: a.p_descricao, finalidade: a.p_finalidade, email: a.p_email, pai_id: a.p_pai_id,
        visivel_para_grupo_pai: a.p_pai_id !== null && a.p_visivel_para_grupo_pai, restrito: a.p_restrito, ativo: a.p_ativo,
        calendario_id: a.p_calendario_id, definicao_sla_padrao_id: a.p_definicao_sla_padrao_id, canal_chat: a.p_canal_chat,
        canal_slack_id: a.p_canal_slack_id, atualizado_em: marca(),
      });
      return { id: g.id, atualizado_em: g.atualizado_em, registros_abertos: g.registros_abertos };
    },
    incluir_membro_grupo: ({ p_grupo, p_usuario, p_coordenador }) => {
      const g = exigirGrupo(p_grupo);
      if (!g.ativo) throw ERRO(400, '22023', 'grupo inativo');
      const p = daAdministracao().perfis.find((x) => x.id === p_usuario);
      if (!p) throw ERRO(404, 'P0002', 'pessoa');
      p.grupos = [...p.grupos.filter((x) => x.id !== p_grupo), { id: p_grupo, coordenador: Boolean(p_coordenador) }];
      return { grupo_id: p_grupo, usuario_id: p.id, coordenador: Boolean(p_coordenador) };
    },
    retirar_membro_grupo: ({ p_grupo, p_usuario }) => {
      const p = daAdministracao().perfis.find((x) => x.id === p_usuario);
      if (!p || !p.grupos.some((x) => x.id === p_grupo)) throw ERRO(404, 'P0002', 'membro');
      p.grupos = p.grupos.filter((x) => x.id !== p_grupo);
      return { grupo_id: p_grupo, usuario_id: p.id };
    },
    definir_acessos_grupo: ({ p_grupo, p_acessos }) => {
      const g = exigirGrupo(p_grupo);
      const chaves = Object.keys(p_acessos ?? {});
      if (chaves.length === 0 || chaves.some((k) => !TIPOS.includes(k))) throw ERRO(400, '22023', 'niveis');
      doEstado().ultimosAcessos = p_acessos;
      g.niveis = { ...g.niveis, ...p_acessos };
      return { grupo_id: g.id, niveis: niveisCompletos(g.niveis) };
    },
    matriz_de_acessos: () => doEstado().grupos.filter((g) => g.finalidade === 'atendimento')
      .map((g) => ({ id: g.id, nome: g.nome, ativo: g.ativo, niveis: niveisCompletos(g.niveis) })),
    contagem_por_papel: () => {
      const c = { agente: 0, coordenador: 0, gestor_de_mudancas: 0, administrador: 0, auditor: 0 };
      for (const p of daAdministracao().perfis) if (p.estado === 'ativo') for (const r of p.papeis) if (r in c) c[r] += 1;
      return c;
    },
    explicar_acesso: ({ p_pessoa, p_numero }) => {
      if (!daAdministracao().perfis.some((p) => p.id === p_pessoa)) throw ERRO(404, 'P0002', 'pessoa');
      if (p_numero === 'INC0000777') throw ERRO(403, '28S01', 'sensivel');
      if (p_numero !== 'INC0000123') throw ERRO(404, 'P0002', 'registro');
      return {
        numero: 'INC0000123', tipo: 'incidente', estado: 'em_atendimento', sensivel: false, titulo: 'Impressora do 3º andar sem rede',
        ve: true, atende: true, motivos: [{ regra: 'grupo', grupo: 'Rede', nivel: 'atender_atribuidos' }],
      };
    },
    listar_estrutura: () => doEstado().estrutura,
    salvar_departamento: (a) => {
      const lista = doEstado().estrutura.departamentos;
      nomeRepetido(lista, a.p_nome, a.p_id);
      let d = a.p_id === null ? null : lista.find((x) => x.id === a.p_id);
      if (a.p_id !== null && !d) throw ERRO(404, 'P0002', 'departamento');
      if (d) versao(d.atualizado_em, a.p_atualizado_em);
      if (!d) { d = { id: doEstado().proximo++, pessoas: 0 }; lista.push(d); }
      Object.assign(d, { nome: a.p_nome.trim(), ativo: a.p_ativo, atualizado_em: marca(), gestor: a.p_gestor_id ? { id: a.p_gestor_id, nome: nomeDaPessoa(a.p_gestor_id) } : null });
      return { id: d.id, atualizado_em: d.atualizado_em };
    },
    salvar_localizacao: (a) => {
      const lista = doEstado().estrutura.localizacoes;
      nomeRepetido(lista, a.p_nome, a.p_id);
      let l = a.p_id === null ? null : lista.find((x) => x.id === a.p_id);
      if (a.p_id !== null && !l) throw ERRO(404, 'P0002', 'localizacao');
      if (l) versao(l.atualizado_em, a.p_atualizado_em);
      if (!l) { l = { id: doEstado().proximo++, pessoas: 0 }; lista.push(l); }
      Object.assign(l, { nome: a.p_nome.trim(), ativo: a.p_ativo, atualizado_em: marca() });
      return { id: l.id, atualizado_em: l.atualizado_em };
    },
    ler_categorias_e_servicos: () => {
      const e = doEstado();
      const nivel = (c) => (c.pai_id === null ? 1 : 1 + nivel(e.categorias.find((x) => x.id === c.pai_id) ?? { pai_id: null }));
      return {
        categorias: e.categorias.map((c) => ({ ...c, nivel: nivel(c) })),
        servicos: e.servicos.map((s) => ({
          ...s, grupo_suporte: e.grupos.find((g) => g.id === s.grupo_suporte_id)?.nome ?? null, dono: s.dono_id ? nomeDaPessoa(s.dono_id) : null,
        })),
      };
    },
    contar_uso_de_categorias: () => {
      if (doEstado().falharContagem) throw ERRO(500, 'XX000', 'falha simulada');
      return doEstado().uso;
    },
    salvar_categoria: (a) => {
      const e = doEstado();
      if (e.categorias.some((c) => c.id !== a.p_id && c.tipo === a.p_tipo && c.pai_id === a.p_pai_id && c.nome.toLowerCase() === a.p_nome.trim().toLowerCase())) throw ERRO(409, '23505', 'nome');
      if (a.p_sensivel && !e.grupos.some((g) => g.id === a.p_grupo_restrito_id && g.ativo)) throw ERRO(400, '23514', 'grupo');
      let c = a.p_id === null ? null : e.categorias.find((x) => x.id === a.p_id);
      if (a.p_id !== null && !c) throw ERRO(404, 'P0002', 'categoria');
      if (c) versao(c.atualizado_em, a.p_atualizado_em);
      if (!c) { c = { id: e.proximo++, tipo: a.p_tipo, em_uso: false }; e.categorias.push(c); }
      Object.assign(c, { nome: a.p_nome.trim(), pai_id: a.p_pai_id, sensivel: a.p_sensivel, grupo_restrito_id: a.p_sensivel ? a.p_grupo_restrito_id : null, ativo: a.p_ativo, atualizado_em: marca() });
      return { id: c.id, atualizado_em: c.atualizado_em };
    },
    salvar_servico: (a) => {
      const e = doEstado();
      nomeRepetido(e.servicos, a.p_nome, a.p_id);
      let s = a.p_id === null ? null : e.servicos.find((x) => x.id === a.p_id);
      if (a.p_id !== null && !s) throw ERRO(404, 'P0002', 'servico');
      if (s) versao(s.atualizado_em, a.p_atualizado_em);
      if (!s) { s = { id: e.proximo++ }; e.servicos.push(s); }
      Object.assign(s, {
        nome: a.p_nome.trim(), descricao: a.p_descricao, criticidade: a.p_criticidade, grupo_suporte_id: a.p_grupo_suporte_id, dono_id: a.p_dono_id,
        janela_manutencao: a.p_janela_manutencao, sistemas: a.p_sistemas, ativo: a.p_ativo, atualizado_em: marca(),
      });
      return { id: s.id, atualizado_em: s.atualizado_em };
    },
  };
}
