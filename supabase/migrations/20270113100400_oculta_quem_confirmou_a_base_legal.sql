-- ---------------------------------------------------------------------
-- Spec 0034, condição C3 (G0034-07): finalidades_tratamento é legível sem
-- login (a política de privacidade), e `confirmada_por` é o uuid de um
-- perfil. anon e authenticated passam a ler coluna a coluna, sem ele.
--
-- R10: nada em lib/ ou app/ lê a tabela. Idempotente.
-- ---------------------------------------------------------------------
revoke select on table public.finalidades_tratamento from anon, authenticated;
grant select (codigo, finalidade, base_legal_proposta, base_legal, confirmada_em, atualizado_em)
  on public.finalidades_tratamento to anon, authenticated;
