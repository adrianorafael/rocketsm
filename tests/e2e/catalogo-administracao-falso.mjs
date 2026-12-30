// O catálogo, os modelos de tarefas e os portais no Supabase falso (spec
// 0032, entrega A): as RPCs lidas e gravadas pelas TELAS-209 a 215, nos
// formatos de lib/dados/catalogo-administracao.ts (a forma real está em
// tests/fixtures/catalogo-administracao-formatos.json). Não é o banco: as
// regras reais (guarda, lote, versão do pai, confirmações, definição) estão
// no ensaio (qa/banco/catalogo-administracao.sql). Aqui só o que as telas
// precisam para mostrar o caminho e as recusas.

const ERRO = (status, code, details = null) => ({ status, corpo: { code, message: code, details, hint: null } });
const agora = () => new Date().toISOString();

const GRUPOS = [
  { id: 1, nome: 'Service Desk', finalidade: 'atendimento' },
  { id: 2, nome: 'Infraestrutura', finalidade: 'atendimento' },
  { id: 3, nome: 'Gestores de TI', finalidade: 'aprovacao' },
];

export function estadoDoCatalogo() {
  return {
    proximo: 100,
    portais: [
      { id: 1, nome: 'Portal de TI', slug: 'ti', descricao: null, publico: false, ativo: true, padrao: true, grupos: [], atualizado_em: agora() },
      { id: 2, nome: 'Portal de RH', slug: 'rh', descricao: null, publico: false, ativo: true, padrao: false, grupos: [2], atualizado_em: agora() },
    ],
    // Spec 0032, seção 17: a cor e o texto de cada portal e a marca da instalação.
    identidade: { 1: { cor_primaria: null, texto_boas_vindas: null }, 2: { cor_primaria: null, texto_boas_vindas: null } },
    marca: { cor_primaria: '#1F4E79', atualizado_em: agora() },
    categorias: [
      { id: 1, portal_id: 1, nome: 'Equipamentos', descricao: null, icone: 'laptop', ordem: 1, ativo: true, atualizado_em: agora() },
      { id: 2, portal_id: 1, nome: 'Acessos', descricao: null, icone: 'key-round', ordem: 2, ativo: true, atualizado_em: agora() },
    ],
    itens: [
      {
        id: 1, nome: 'Notebook', descricao_curta: 'Notebook padrão', descricao: null, categoria_id: 1, grupo_padrao_id: 1, modelo_tarefas_id: 1,
        por_pessoa: false, aceita_outra_pessoa: true, quantidade_maxima: 1, sensivel: false, grupo_restrito_id: null, publico_anonimo: false,
        publicado: true, acessos: [], grupos_sensiveis: [], rascunho: null, versao: 1, substituto: null, atualizado_em: agora(),
        definicao: [{ nome_tecnico: 'motivo', rotulo: 'Motivo', tipo: 'escolha_unica', obrigatoria: true, opcoes: [{ valor: 'novo', rotulo: 'Novo' }, { valor: 'troca', rotulo: 'Troca' }] }],
        niveis: [{ id: 1, nivel: 1, modo: 'todos', prazo_horas: 24, exige_justificativa: true, regras: [{ tipo_aprovador: 'gestor_beneficiario', grupo_id: null, pessoa_id: null, pessoa: null, servico_id: null }] }],
      },
      {
        id: 2, nome: 'Acesso à VPN', descricao_curta: null, descricao: null, categoria_id: 2, grupo_padrao_id: null, modelo_tarefas_id: null,
        por_pessoa: false, aceita_outra_pessoa: true, quantidade_maxima: 1, sensivel: false, grupo_restrito_id: null, publico_anonimo: false,
        publicado: false, acessos: [], grupos_sensiveis: [], rascunho: null, versao: null, substituto: null, atualizado_em: agora(), definicao: [], niveis: [],
      },
    ],
    modelos: [{
      id: 1, nome: 'Entrega de notebook', descricao: null, ativo: true, atualizado_em: agora(),
      etapas: [{ id: 1, ordem: 1, titulo: 'Separar o equipamento', descricao: null, grupo_id: 2, condicao: null },
        { id: 2, ordem: 2, titulo: 'Entregar', descricao: null, grupo_id: 1, condicao: [{ variavel: 'motivo', operador: 'igual', valor: 'novo' }] }],
    }],
    trilha: [],
  };
}

/** A razão de contraste do branco sobre a cor (WCAG 2.2), a mesma de `lib/dominio/catalogo/marca.ts`. */
export function contrasteComBranco(cor) {
  const c = [1, 3, 5].map((k) => Number.parseInt(cor.slice(k, k + 2), 16) / 255).map((s) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] + 0.05);
}
function corDaMarca(cor) {
  const v = (cor ?? '').trim();
  if (!v) return null;
  if (!/^#[0-9A-Fa-f]{6}$/.test(v)) throw ERRO(400, '22023', 'cor');
  if (contrasteComBranco(v) < 4.5) throw ERRO(400, '23514', 'contraste');
  return v.toUpperCase();
}

/** @param {() => ReturnType<typeof estadoDoCatalogo>} estado */
export function rpcsDoCatalogo(estado) {
  const portal = (id) => estado().portais.find((p) => p.id === id);
  const categoria = (id) => estado().categorias.find((c) => c.id === id);
  const conferirVersao = (x, v) => { if (x.atualizado_em !== v) throw ERRO(409, '40001', 'versao'); };
  const tocar = (x) => { x.atualizado_em = new Date(Date.parse(x.atualizado_em) + 1000 + Math.floor(Math.random() * 1000)).toISOString(); };
  const faltas = (i) => [
    ...(!categoria(i.categoria_id)?.ativo ? ['categoria'] : []), ...(i.grupo_padrao_id ? [] : ['grupo_padrao']),
    ...(i.versao ? [] : ['formulario']), ...(i.sensivel && !i.grupo_restrito_id ? ['restrito'] : []),
  ];
  const itemDaLeitura = (i) => {
    const c = categoria(i.categoria_id);
    return {
      id: i.id, nome: i.nome, descricao_curta: i.descricao_curta, descricao: i.descricao, categoria_id: i.categoria_id, grupo_padrao_id: i.grupo_padrao_id,
      modelo_tarefas_id: i.modelo_tarefas_id, por_pessoa: i.por_pessoa, aceita_outra_pessoa: i.aceita_outra_pessoa, quantidade_maxima: i.quantidade_maxima,
      sensivel: i.sensivel, grupo_restrito_id: i.grupo_restrito_id, publico_anonimo: i.publico_anonimo, publicado: i.publicado, demonstracao: false,
      atualizado_em: i.atualizado_em, portal_id: c?.portal_id ?? null,
      acessos: i.acessos.map((a) => ({ grupo_id: a.grupo_id, nome: GRUPOS.find((g) => g.id === a.grupo_id)?.nome ?? '', pode_solicitar: a.pode_solicitar })),
      grupos_sensiveis: i.grupos_sensiveis, tem_rascunho: i.rascunho !== null, rascunho: i.rascunho ?? i.definicao,
      versao_atual: i.versao ? { versao: i.versao, publicado_em: '2026-12-01T12:00:00+00:00' } : null, substituto: i.substituto, niveis: i.niveis,
    };
  };
  const opcoes = () => ({
    categorias: estado().categorias.map((c) => ({ id: c.id, nome: c.nome, portal_id: c.portal_id, portal: portal(c.portal_id)?.nome ?? '', ativo: c.ativo })),
    grupos: GRUPOS, modelos: estado().modelos.filter((m) => m.ativo).map((m) => ({ id: m.id, nome: m.nome })),
    servicos: [{ id: 1, nome: 'E-mail corporativo' }],
  });
  const gruposDoModelo = () => GRUPOS;
  const listaDePortais = () => estado().portais.map((p) => ({ id: p.id, nome: p.nome, slug: p.slug, publico: p.publico, ativo: p.ativo, padrao: p.padrao, restrito: p.grupos.length > 0, demonstracao: false }));

  return {
    ler_catalogo_da_administracao: ({ p_busca: busca, p_situacao: situacao, p_portal_id: portalId, p_pagina: pagina = 1 }) => {
      const e = estado();
      const lista = e.itens
        .filter((i) => !busca || i.nome.toLowerCase().includes(String(busca).toLowerCase()))
        .filter((i) => !situacao || (situacao === 'publicado') === i.publicado)
        .filter((i) => !portalId || categoria(i.categoria_id)?.portal_id === portalId)
        .sort((a, b) => a.nome.localeCompare(b.nome));
      return {
        itens: lista.slice((pagina - 1) * 25, pagina * 25).map((i) => {
          const c = categoria(i.categoria_id);
          return { id: i.id, nome: i.nome, categoria: c?.nome ?? null, portal: c ? portal(c.portal_id)?.nome ?? null : null, portal_id: c?.portal_id ?? null,
            publicado: i.publicado, publico_anonimo: i.publico_anonimo, sensivel: i.sensivel, versao: i.versao, tem_rascunho: i.rascunho !== null, demonstracao: false };
        }),
        total: lista.length, pagina,
        categorias: [...e.categorias].sort((a, b) => a.portal_id - b.portal_id || a.ordem - b.ordem).map((c) => ({
          id: c.id, portal_id: c.portal_id, nome: c.nome, descricao: c.descricao, icone: c.icone, ordem: c.ordem, ativo: c.ativo,
          atualizado_em: c.atualizado_em, itens: e.itens.filter((i) => i.categoria_id === c.id).length,
        })),
        portais: e.portais.map((p) => ({ id: p.id, nome: p.nome, slug: p.slug, ativo: p.ativo, publico: p.publico, padrao: p.padrao })),
      };
    },
    ler_item_da_administracao: ({ p_item_id: id }) => {
      if (id === null || id === undefined) return { item: null, ...opcoes() };
      const i = estado().itens.find((x) => x.id === id);
      return i ? { item: itemDaLeitura(i), ...opcoes() } : null;
    },
    ler_modelos_de_tarefas_da_administracao: ({ p_id: id }) => {
      const e = estado();
      if (id === null || id === undefined) {
        return {
          modelos: e.modelos.map((m) => ({ id: m.id, nome: m.nome, ativo: m.ativo, etapas: new Set(m.etapas.map((x) => x.ordem)).size, tarefas: m.etapas.length,
            itens: e.itens.filter((i) => i.modelo_tarefas_id === m.id).length })),
          modelo: null, grupos: gruposDoModelo(),
        };
      }
      const m = e.modelos.find((x) => x.id === id);
      if (!m) return null;
      return {
        modelos: [], grupos: gruposDoModelo(),
        modelo: { id: m.id, nome: m.nome, descricao: m.descricao, ativo: m.ativo, atualizado_em: m.atualizado_em,
          etapas: m.etapas.map((x) => ({ ...x, grupo: GRUPOS.find((g) => g.id === x.grupo_id)?.nome ?? null })),
          itens: e.itens.filter((i) => i.modelo_tarefas_id === m.id).map((i) => ({ id: i.id, nome: i.nome, variaveis: i.definicao.map((v) => v.nome_tecnico) })) },
      };
    },
    ler_portais_da_administracao: ({ p_slug: slug }) => {
      if (slug === null || slug === undefined) return { portais: listaDePortais(), portal: null, grupos: GRUPOS };
      const p = estado().portais.find((x) => x.slug === slug);
      if (!p) return null;
      const e = estado();
      return {
        portais: e.portais.map((x) => ({ id: x.id, nome: x.nome, slug: x.slug, ativo: x.ativo, padrao: x.padrao })), grupos: GRUPOS,
        portal: { id: p.id, nome: p.nome, slug: p.slug, descricao: p.descricao, publico: p.publico, ativo: p.ativo, padrao: p.padrao, demonstracao: false,
          atualizado_em: p.atualizado_em, grupos: p.grupos.map((g) => ({ id: g, nome: GRUPOS.find((x) => x.id === g)?.nome ?? '' })),
          itens_publicos: e.itens.filter((i) => i.publico_anonimo && categoria(i.categoria_id)?.portal_id === p.id).map((i) => ({ id: i.id, nome: i.nome })),
          artigos_publicos: [] },
      };
    },
    salvar_categoria_do_catalogo: ({ p_id: id, p_atualizado_em: v, p_dados: d }) => {
      const e = estado();
      if (id === null) {
        const nova = { id: ++e.proximo, portal_id: d.portal_id, nome: d.nome, descricao: d.descricao, icone: d.icone, ativo: d.ativo,
          ordem: Math.max(0, ...e.categorias.filter((c) => c.portal_id === d.portal_id).map((c) => c.ordem)) + 1, atualizado_em: agora() };
        e.categorias.push(nova);
        return { id: nova.id, atualizado_em: nova.atualizado_em };
      }
      const c = categoria(id);
      if (!c) throw ERRO(404, 'P0002', 'categoria');
      conferirVersao(c, v);
      Object.assign(c, { nome: d.nome, descricao: d.descricao, icone: d.icone, ativo: d.ativo });
      tocar(c);
      return { id: c.id, atualizado_em: c.atualizado_em };
    },
    mover_categoria_do_catalogo: ({ p_id: id, p_atualizado_em: v, p_direcao: direcao }) => {
      const c = categoria(id);
      conferirVersao(c, v);
      const irmas = estado().categorias.filter((x) => x.portal_id === c.portal_id).sort((a, b) => a.ordem - b.ordem);
      const vizinha = irmas[irmas.indexOf(c) + (direcao === 'subir' ? -1 : 1)];
      if (vizinha) { [c.ordem, vizinha.ordem] = [vizinha.ordem, c.ordem]; tocar(c); tocar(vizinha); }
      return { id: c.id, atualizado_em: c.atualizado_em, movida: Boolean(vizinha) };
    },
    salvar_item_do_catalogo: ({ p_id: id, p_atualizado_em: v, p_dados: d }) => {
      const e = estado();
      if (d.publico.modo === 'grupos' && d.publico_anonimo) throw ERRO(400, '23514', 'publico_restrito');
      let i = id === null ? null : e.itens.find((x) => x.id === id);
      if (id !== null && !i) throw ERRO(404, 'P0002', 'item');
      if (i) conferirVersao(i, v);
      if (d.publico_anonimo && !i?.publicado) throw ERRO(400, '23514', 'publico_sem_publicar');
      if (d.publico_anonimo && !i?.publico_anonimo && !d.confirma_publico) throw ERRO(400, '23514', 'confirmacao_publico');
      if (d.publico.modo === 'todos' && (i?.acessos.length ?? 0) > 0 && !d.confirma_todos) throw ERRO(400, '23514', 'confirmacao_todos');
      const campos = {
        nome: d.nome, descricao_curta: d.descricao_curta, descricao: d.descricao, categoria_id: d.categoria_id, grupo_padrao_id: d.grupo_padrao_id,
        modelo_tarefas_id: d.modelo_tarefas_id, por_pessoa: d.por_pessoa, aceita_outra_pessoa: d.aceita_outra_pessoa, quantidade_maxima: d.quantidade_maxima,
        sensivel: d.sensivel, grupo_restrito_id: d.grupo_restrito_id, grupos_sensiveis: d.sensivel ? d.grupos_sensiveis : [], publico_anonimo: d.publico_anonimo,
        acessos: d.publico.modo === 'grupos' ? d.publico.grupos : [],
      };
      if (!i) {
        i = { id: ++e.proximo, publicado: false, rascunho: null, versao: null, substituto: null, definicao: [], niveis: [], atualizado_em: agora(), ...campos };
        e.itens.push(i);
        return { id: i.id, atualizado_em: i.atualizado_em };
      }
      Object.assign(i, campos);
      if (i.publicado && faltas(i).length) throw ERRO(400, '23514', `requisitos:${faltas(i).join(',')}`);
      tocar(i);
      if (d.publico_anonimo) e.trilha.push('item_tornado_publico');
      return { id: i.id, atualizado_em: i.atualizado_em };
    },
    publicar_item_do_catalogo: ({ p_id: id, p_atualizado_em: v, p_publicado: publicado }) => {
      const i = estado().itens.find((x) => x.id === id);
      conferirVersao(i, v);
      if (publicado && faltas(i).length) throw ERRO(400, '23514', `requisitos:${faltas(i).join(',')}`);
      i.publicado = publicado;
      if (!publicado) i.publico_anonimo = false;
      tocar(i);
      return { id: i.id, atualizado_em: i.atualizado_em, publicado };
    },
    salvar_rascunho_do_formulario: ({ p_item_id: id, p_atualizado_em: v, p_variaveis: variaveis }) => {
      const i = estado().itens.find((x) => x.id === id);
      conferirVersao(i, v);
      const nomes = variaveis.map((x) => x.nome_tecnico);
      if (new Set(nomes).size !== nomes.length) throw ERRO(400, '22023', 'nome_repetido');
      i.rascunho = variaveis;
      tocar(i);
      return { id: i.id, atualizado_em: i.atualizado_em };
    },
    publicar_formulario_do_item: ({ p_item_id: id, p_atualizado_em: v }) => {
      const i = estado().itens.find((x) => x.id === id);
      conferirVersao(i, v);
      if (i.rascunho === null) throw ERRO(400, '23514', 'sem_rascunho');
      i.definicao = i.rascunho;
      i.rascunho = null;
      i.versao = (i.versao ?? 0) + 1;
      tocar(i);
      const avisos = i.definicao.some((x) => x.obrigatoria && (x.tipo === 'usuario' || x.tipo === 'grupo')) ? ['pessoa_ou_grupo_obrigatorio'] : [];
      return { id: i.id, atualizado_em: i.atualizado_em, versao: i.versao, carrinhos: 0, avisos };
    },
    salvar_aprovacoes_do_item: ({ p_item_id: id, p_atualizado_em: v, p_niveis: niveis, p_substituto_id: substituto, p_confirma_sem_aprovacao: confirma }) => {
      const i = estado().itens.find((x) => x.id === id);
      conferirVersao(i, v);
      if (niveis.length === 0 && i.niveis.length > 0 && !confirma) throw ERRO(400, '23514', 'confirmacao_sem_aprovacao');
      i.niveis = niveis.map((n, k) => ({
        id: 500 + k, nivel: k + 1, modo: n.modo, prazo_horas: n.prazo_horas, exige_justificativa: n.exige_justificativa,
        regras: n.regras.map((r) => ({ tipo_aprovador: r.tipo_aprovador, grupo_id: r.grupo_id ?? null, pessoa_id: r.pessoa_id ?? null, pessoa: r.pessoa_id ? 'Pessoa escolhida' : null, servico_id: r.servico_id ?? null })),
      }));
      i.substituto = substituto ? { id: substituto, nome: 'Substituto' } : null;
      tocar(i);
      return { id: i.id, atualizado_em: i.atualizado_em, niveis: niveis.length };
    },
    salvar_modelo_de_tarefas: ({ p_id: id, p_atualizado_em: v, p_dados: d }) => {
      const e = estado();
      const ordens = [...new Set(d.etapas.map((x) => x.ordem))].sort((a, b) => a - b);
      if (ordens.some((o, k) => o !== k + 1)) throw ERRO(400, '22023', 'etapas');
      let m = id === null ? null : e.modelos.find((x) => x.id === id);
      if (m) conferirVersao(m, v);
      const etapas = d.etapas.map((x) => ({ id: x.id ?? ++e.proximo, ordem: x.ordem, titulo: x.titulo, descricao: x.descricao, grupo_id: x.grupo_id, condicao: x.condicao }));
      if (!m) {
        m = { id: ++e.proximo, nome: d.nome, descricao: d.descricao, ativo: d.ativo, atualizado_em: agora(), etapas };
        e.modelos.push(m);
      } else {
        Object.assign(m, { nome: d.nome, descricao: d.descricao, ativo: d.ativo, etapas });
        tocar(m);
      }
      return { id: m.id, atualizado_em: m.atualizado_em };
    },
    salvar_portal: ({ p_id: id, p_atualizado_em: v, p_dados: d }) => {
      const e = estado();
      if (d.acesso.modo === 'grupos' && d.publico) throw ERRO(400, '23514', 'publico_restrito');
      if (e.portais.some((x) => x.slug === d.slug && x.id !== id)) throw ERRO(409, '23505', 'slug');
      let p = id === null ? null : e.portais.find((x) => x.id === id);
      if (p) conferirVersao(p, v);
      if (d.publico && d.ativo && !(p?.publico && p.ativo) && !d.confirma_publico) throw ERRO(400, '23514', 'confirmacao_publico');
      if (d.acesso.modo === 'todos' && (p?.grupos.length ?? 0) > 0 && !d.confirma_todos) throw ERRO(400, '23514', 'confirmacao_todos');
      if (p?.padrao && !d.padrao) throw ERRO(400, '23514', 'padrao');
      const campos = { nome: d.nome, slug: d.slug, descricao: d.descricao, publico: d.publico, ativo: d.ativo, padrao: d.padrao, grupos: d.acesso.modo === 'grupos' ? d.acesso.grupos : [] };
      if (d.padrao) for (const x of e.portais) x.padrao = false;
      if (!p) {
        p = { id: ++e.proximo, atualizado_em: agora(), ...campos };
        e.portais.push(p);
      } else {
        Object.assign(p, campos);
        tocar(p);
      }
      if (d.publico) e.trilha.push('portal_tornado_publico');
      return { id: p.id, slug: p.slug, atualizado_em: p.atualizado_em };
    },
    // Spec 0032, seção 17: as mesmas recusas do banco (formato 22023, contraste 23514).
    ler_identidade_do_portal: ({ p_id: id }) => {
      const p = portal(id);
      if (!p) return null;
      const i = estado().identidade[id] ?? { cor_primaria: null, texto_boas_vindas: null };
      return { ...i, atualizado_em: p.atualizado_em, cor_da_instalacao: estado().marca.cor_primaria };
    },
    salvar_identidade_do_portal: ({ p_id: id, p_atualizado_em: v, p_cor: cor, p_texto: texto }) => {
      const p = portal(id);
      if (!p) throw ERRO(404, 'P0002', 'portal');
      conferirVersao(p, v);
      estado().identidade[id] = { cor_primaria: corDaMarca(cor), texto_boas_vindas: texto?.trim() || null };
      tocar(p);
      return { atualizado_em: p.atualizado_em };
    },
    ler_marca_da_instalacao: () => ({ ...estado().marca }),
    salvar_marca_da_instalacao: ({ p_atualizado_em: v, p_dados: d }) => {
      const m = estado().marca;
      conferirVersao(m, v);
      m.cor_primaria = corDaMarca(d.cor_primaria) ?? '#1F4E79';
      tocar(m);
      return { atualizado_em: m.atualizado_em };
    },
  };
}
