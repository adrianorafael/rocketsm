-- ---------------------------------------------------------------------
-- 20261205120000_cria_extensoes_e_esquemas.sql
-- Extensões (pgcrypto, unaccent condicional), schemas e funções utilitárias sem tabela.
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seções 0 e 1, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 0. Extensões e schemas
-- ---------------------------------------------------------------------
-- pgcrypto fornece digest() para o hash dos tokens de integração.
-- No Supabase ela já vem instalada no schema "extensions" (a verificar no
-- projeto: supabase.com/docs/guides/database/extensions).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Busca sem acento (ADR 0024, SD-133): configuração public.feedsm_portugues,
-- cópia de portuguese com o dicionário unaccent antes de portuguese_stem.
-- Criada de forma condicional: se a extensão unaccent não estiver disponível
-- (disponibilidade no Supabase a verificar em
-- supabase.com/docs/guides/database/extensions), a configuração nasce igual
-- a portuguese, sem tirar acento, e as colunas geradas continuam válidas; a
-- migração seguinte acrescenta o mapeamento quando a extensão existir. O
-- dicionário é procurado pelo schema em que a extensão o criou.
do $$
declare
  v_schema_dic text;
begin
  if exists (select 1 from pg_available_extensions where name = 'unaccent') then
    create extension if not exists unaccent with schema extensions;
  end if;
  if not exists (select 1 from pg_ts_config c join pg_namespace n on n.oid = c.cfgnamespace
                  where c.cfgname = 'feedsm_portugues' and n.nspname = 'public') then
    create text search configuration public.feedsm_portugues (copy = pg_catalog.portuguese);
  end if;
  select n.nspname into v_schema_dic
    from pg_ts_dict d join pg_namespace n on n.oid = d.dictnamespace
   where d.dictname = 'unaccent' limit 1;
  if v_schema_dic is not null then
    execute format('alter text search configuration public.feedsm_portugues '
                   'alter mapping for hword, hword_part, word with %I.unaccent, pg_catalog.portuguese_stem',
                   v_schema_dic);
  end if;
end $$;

-- Schema privado: funções auxiliares de RLS, gatilhos e sequências.
-- Não entra na lista de schemas expostos da Data API.
create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, anon, service_role;

-- ---------------------------------------------------------------------
-- 1. Funções utilitárias sem dependência de tabela
-- ---------------------------------------------------------------------
-- Identificador de correlação da requisição (SD-081, observabilidade): a
-- camada de dados grava set_config('feedsm.id_correlacao', <uuid>, true) na
-- transação; colunas id_correlacao usam esta função como padrão. Valor
-- ausente ou malformado vira nulo, sem erro.
create or replace function privado.id_correlacao_atual() returns uuid
language plpgsql stable
set search_path = ''
as $$
declare
  v_txt text := nullif(btrim(current_setting('feedsm.id_correlacao', true)), '');
begin
  if v_txt is null or v_txt !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  return v_txt::uuid;
end;
$$;
grant execute on function privado.id_correlacao_atual() to authenticated, anon, service_role;

create or replace function privado.definir_atualizado_em() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;
