-- ---------------------------------------------------------------------
-- Spec 0034, seção 19 (PEND-146): a política de privacidade, sem sessão,
-- diz qual empresa trata os dados. O nome e o e-mail do encarregado já são
-- legíveis por anon (grant de colunas da spec 0002, migração 20261205120900);
-- o nome da empresa ganha o mesmo grant. Coluna de texto, sem pessoa nem
-- uuid: a verificação x014p não muda.
--
-- R10: aditiva. Idempotente (grant repetido não muda nada).
-- ---------------------------------------------------------------------
grant select (nome_empresa) on public.instalacao to anon, authenticated;
