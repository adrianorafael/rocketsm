-- supabase/seed.sql: roda só no stack local (`supabase start` e
-- `npm run db:reset:local`) e nos branches de preview do Supabase Branching.
-- Vazio de propósito: os dados de referência estão na migração
-- 20261205120700_carrega_dados_de_referencia.sql (P-025), e usuário nunca
-- entra por SQL (o primeiro administrador nasce por convite, ADR 0019).
select 1;
