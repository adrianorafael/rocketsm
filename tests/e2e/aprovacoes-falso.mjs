// A central de aprovações no Supabase falso (spec 0028, entrega A): as quatro
// leituras e a decisão, nos formatos dos esquemas de lib/dados/aprovacoes.ts.
// Sem itens (o estado inicial), o cabeçalho do portal não ganha o link e as
// outras levas não mudam. Não é o banco: as regras reais estão no ensaio
// (qa/banco/requisicoes-atendimento.sql).

const ERRO = (status, code) => ({ status, corpo: { code, message: 'falha simulada', details: null, hint: null } });
const HORA = 3600 * 1000;

/** Uma APR pendente de um RITM, no formato de `ler_aprovacao_para_decidir`. */
export function aprovacaoDeExemplo(n, extra = {}) {
  const agora = Date.now();
  return {
    id: n, numero: `APR000000${n}`, estado: 'pendente', registro: `RITM000000${n}`, tipo: 'item_requisicao',
    titulo: `Acesso ao sistema financeiro ${n}`, nivel: 1, niveis_total: 2,
    prazo_em: new Date(agora + n * 24 * HORA).toISOString(), criado_em: new Date(agora - 24 * HORA).toISOString(),
    decidido_em: null, exige_justificativa: false, delegada_por: null, solicitante: 'Carla Mendes', beneficiario: 'Carla Mendes',
    risco: null, janela_inicio: null, janela_fim: null,
    respostas: [{ rotulo: 'Perfil de acesso', tipo: 'escolha_unica', valor: 'Consulta' }],
    pode_decidir: true, motivo_do_cancelamento: null, decisao: null,
    notas: [{ autor: 'Carla Mendes', em: new Date(agora - 23 * HORA).toISOString(), corpo: 'Preciso até sexta.' }],
    historico: [], mudanca: null,
    ...extra,
  };
}

export function estadoDasAprovacoes() {
  return { itens: [], delegacoes: { concedida: [], recebida: [] }, decisoes: [] };
}

const CHAVES_DO_RESUMO = ['id', 'numero', 'estado', 'registro', 'tipo', 'titulo', 'nivel', 'niveis_total', 'prazo_em', 'criado_em',
  'decidido_em', 'exige_justificativa', 'delegada_por', 'solicitante', 'beneficiario', 'risco', 'janela_inicio', 'janela_fim', 'respostas'];
const resumo = (a) => Object.fromEntries(CHAVES_DO_RESUMO.map((k) => [k, a[k]]));

/** @param {() => ReturnType<typeof estadoDasAprovacoes>} estado */
export function rpcsDasAprovacoes(estado) {
  const contagem = () => {
    const i = estado().itens;
    const pendentes = i.filter((a) => a.estado === 'pendente');
    return { pendentes: pendentes.length, decididas: i.length - pendentes.length, delegadas: pendentes.filter((a) => a.delegada_por).length };
  };
  return {
    contar_minhas_aprovacoes: () => contagem(),
    tenho_aprovacoes: () => { const c = contagem(); return c.pendentes + c.decididas > 0; },
    listar_minhas_aprovacoes: ({ p_aba: aba }) => ({
      itens: estado().itens.filter((a) => (aba === 'decididas' ? a.estado !== 'pendente'
        : a.estado === 'pendente' && (aba !== 'delegadas' || a.delegada_por))).map(resumo),
      proximo: null,
      contagem: contagem(),
    }),
    ler_aprovacao_para_decidir: ({ p_numero: numero }) => {
      const a = estado().itens.find((x) => x.numero === numero);
      if (!a) return null;
      return Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'formatos'));
    },
    // PEND-513: as notas com o formato; `formatos` do item diz o de cada nota (padrão texto).
    ler_notas_da_aprovacao: ({ p_numero: numero }) => {
      const a = estado().itens.find((x) => x.numero === numero);
      return a ? a.notas.map((n, i) => ({ ...n, formato: a.formatos?.[i] ?? 'texto' })) : null;
    },
    ler_minha_delegacao: () => estado().delegacoes,
    decidir_aprovacao: ({ p_aprovacao_id: id, p_decisao: decisao, p_comentario: comentario }) => {
      const a = estado().itens.find((x) => x.id === id);
      if (!a || a.estado !== 'pendente') throw ERRO(400, 'P0002');
      Object.assign(a, { estado: decisao, pode_decidir: false, decidido_em: new Date().toISOString(), decisao: { por: 'Carla Mendes', minha: true, comentario } });
      estado().decisoes.push({ id, decisao, comentario });
      return null;
    },
  };
}
