// Falso das RPCs da segurança da conta (spec 0030, fase B), montado no
// Supabase falso (tests/e2e/supabase-falso.mjs): os acessos da própria pessoa
// e a trilha da troca de senha. Formatos de lib/dados/conta-seguranca.ts.

export function estadoDaContaSeguranca() {
  return { trocas: 0 };
}

const ATUAL = { quando: '2026-12-20T12:00:00+00:00', navegador: 'Chrome', sistema: 'Windows', rede: '203.0.113.0/24', situacao: 'atual' };

export function rpcsDaContaSeguranca(estado) {
  return {
    listar_meus_acessos: () => [
      ATUAL,
      { quando: '2026-12-19T09:30:00+00:00', navegador: null, sistema: null, rede: null, situacao: 'aberta' },
      { quando: '2026-12-10T08:00:00+00:00', navegador: 'Firefox', sistema: 'Linux', rede: '2001:db8::/48', situacao: 'encerrada' },
    ],
    exportar_meus_acessos: () => [{ quando: ATUAL.quando, navegador: ATUAL.navegador, sistema: ATUAL.sistema, rede: ATUAL.rede }],
    registrar_troca_de_senha_propria: () => {
      estado().trocas += 1;
      return true;
    },
  };
}
