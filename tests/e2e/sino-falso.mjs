// Falso das RPCs do sino (spec 0030, fase C), montado no Supabase falso
// (tests/e2e/supabase-falso.mjs). Formatos de lib/dados/notificacoes-do-app.ts.
// Sem avisos por padrão, para o sino não mudar as outras levas; o e2e do sino
// põe os avisos de uma pessoa com `supabase.sino().avisos[sub] = [...]`.

export function estadoDoSino() {
  return { avisos: {}, marcacoes: 0 };
}

const daPessoa = (estado, sub) => estado().avisos[sub] ?? [];

export function rpcsDoSino(estado) {
  return {
    contar_minhas_notificacoes: (_corpo, sub) => ({ nao_lidas: daPessoa(estado, sub).filter((a) => !a.lida).length }),
    listar_minhas_notificacoes: (_corpo, sub) => {
      const itens = [...daPessoa(estado, sub)].sort((a, b) => b.id - a.id);
      return {
        nao_lidas: itens.filter((a) => !a.lida).length,
        ate: itens.length ? itens[0].id : null,
        itens: itens.map(({ id, titulo, texto, criado_em, lida }) => ({ id, titulo, texto, criado_em, lida })),
      };
    },
    abrir_notificacao: (corpo, sub) => {
      const aviso = daPessoa(estado, sub).find((a) => a.id === Number(corpo?.p_id));
      if (!aviso) throw { status: 404, corpo: { code: 'P0002', message: 'aviso inexistente', details: null, hint: null } };
      aviso.lida = true;
      return { destino: aviso.destino ?? null, motivo: aviso.destino ? null : 'sem_tela' };
    },
    marcar_notificacoes_lidas: (corpo, sub) => {
      for (const a of daPessoa(estado, sub)) if (a.id <= Number(corpo?.p_ate)) a.lida = true;
      estado().marcacoes += 1;
      return {};
    },
  };
}
