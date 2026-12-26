// As RPCs da conta da pessoa no Supabase falso (spec 0030, fase A), com o
// formato dos esquemas estritos de lib/dados/minha-conta.ts. A regra do
// perfil é uma versão curta da do banco, só para a tela ter o que recusar.

export function estadoDaConta() {
  return {
    perfil: { nome_exibicao: null, telefone: null },
    preferencias: { pagina_inicial: 'feed', portal_inicial_id: null, tema: 'sistema', densidade: 'confortavel', fuso: null },
    desligados: [], exportacoes: 0,
  };
}

const PORTAIS_DA_CONTA = [{ id: 1, slug: 'ti', nome: 'Portal de TI' }, { id: 2, slug: 'rh', nome: 'Portal de RH' }];

const recusar = (campo) => {
  throw { status: 400, corpo: { code: '22023', message: 'recusado', details: campo, hint: null } };
};

export function rpcsDaConta(estado, pessoas) {
  const nomeDe = (sub) => pessoas[sub]?.perfil.nome ?? 'Pessoa';
  const emailDe = (sub) => (pessoas[sub] ? JSON.parse(`"${pessoas[sub].email}"`) : '');
  return {
    ler_meu_perfil: (_c, sub) => ({
      nome: nomeDe(sub), email: emailDe(sub), ...estado().perfil, cargo: 'Analista', departamento: 'Financeiro', localidade: null,
      gestor: 'Marcos Oliveira', papeis: pessoas[sub]?.papeis ?? ['solicitante'], grupos: [{ nome: 'Service Desk N1', coordenador: false }],
      preferencias: { ...estado().preferencias }, portais: PORTAIS_DA_CONTA,
    }),
    ler_minha_aparencia: () => ({ tema: estado().preferencias.tema, densidade: estado().preferencias.densidade }),
    listar_fusos: () => ({ fusos: ['America/Sao_Paulo', 'America/Manaus', 'Europe/Lisbon', 'UTC'] }),
    minhas_preferencias_de_notificacao: () => ({ email_desligado: [...estado().desligados] }),
    minhas_exportacoes: () => ({ usadas: estado().exportacoes, limite: 3, libera_em: estado().exportacoes >= 3 ? '2026-12-24T12:00:00+00:00' : null }),
    salvar_meu_perfil: (c) => {
      if (c.p_telefone && c.p_telefone.replace(/\D/g, '').length < 8) recusar('telefone');
      if (c.p_nome_exibicao?.includes('@')) recusar('nome_exibicao');
      estado().perfil = { nome_exibicao: c.p_nome_exibicao || null, telefone: c.p_telefone || null };
      return { salvo: true };
    },
    salvar_minhas_preferencias: (c) => {
      estado().preferencias = { pagina_inicial: c.p_pagina, portal_inicial_id: c.p_portal, tema: c.p_tema, densidade: c.p_densidade, fuso: c.p_fuso || null };
      estado().desligados = [...c.p_email_desligado];
      return { salvo: true };
    },
    exportar_meus_dados: (_c, sub) => {
      estado().exportacoes += 1;
      return {
        formato: 'feedsm.meus-dados.v1', gerado_em: '2026-12-23T12:00:00+00:00',
        perfil: {
          id: sub, nome: nomeDe(sub), email: emailDe(sub), telefone: estado().perfil.telefone, cargo: null, departamento: null, localidade: null,
          nome_exibicao: estado().perfil.nome_exibicao, tem_gestor: true, vip: false, criado_em: '2026-01-01T00:00:00+00:00',
        },
        preferencias: { pagina_inicial: null, painel_inicial: null, tema: null, densidade: null, fuso: null },
        papeis: ['solicitante'], grupos: [], registros: [], pedidos: [], acessos_de_terceiros: [],
      };
    },
  };
}
