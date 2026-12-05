-- ---------------------------------------------------------------------
-- 20261205120600_fecha_privilegios.sql
-- Papel feedsm_integracao e privilégios fechados por padrão (as políticas abrem o necessário).
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seção 24, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 24. Privilégios: tudo fechado; politicas-rls.md abre o necessário
-- ---------------------------------------------------------------------
-- Papel Postgres das rotas de integração (P-021): sem BYPASSRLS, sem
-- herdar outros papéis. Aqui nasce NOLOGIN; no provisionamento o operador
-- dá LOGIN e senha (FEEDSM_INTEGRACAO_POSTGRES_URL). Papel sobrevive ao
-- drop database, por isso a criação é protegida.
do $$ begin
  create role feedsm_integracao nologin noinherit nobypassrls;
exception when duplicate_object then null; end $$;
alter role feedsm_integracao nobypassrls;
grant usage on schema public, privado to feedsm_integracao;
grant execute on function privado.origem_atual(), privado.origem_tem_escopo(text),
  privado.grupos_da_origem(), privado.integracao_alcanca(bigint), privado.integracao_criou(bigint),
  privado.item_disponivel_api(bigint), privado.tipo_tarefa(bigint), privado.origem_tipo()
  to feedsm_integracao;
grant execute on function privado.id_correlacao_atual() to feedsm_integracao;

revoke all on all tables in schema public from anon, authenticated, feedsm_integracao;
revoke all on all sequences in schema public from anon, authenticated, feedsm_integracao;
alter default privileges for role postgres in schema public
  revoke select, insert, update, delete on tables from anon, authenticated;
-- No Supabase, tabela nova em public recebe por padrão grants para anon e
-- authenticated (a verificar no projeto: supabase.com/docs/guides/database/postgres/roles).
-- Por isso toda tabela fica acima deste bloco, e cada migração nova repete o
-- revoke da própria tabela (regra P13 da skill).
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
-- REV-012: privilégio padrão por schema só soma ao global; o EXECUTE de
-- PUBLIC em função nova só sai com o revoke global abaixo. Toda função criada
-- depois daqui precisa de grant explícito para quem a chama.
alter default privileges for role postgres revoke execute on functions from public;

-- Tabelas somente inclusão: nem service_role altera ou apaga.
revoke update, delete, truncate on public.auditoria, public.acessos_dado_pessoal from service_role;
revoke update, delete, truncate on public.auditoria_2026, public.auditoria_2027,
  public.auditoria_2028, public.auditoria_padrao from service_role;
grant select, insert on public.auditoria, public.acessos_dado_pessoal to service_role;
