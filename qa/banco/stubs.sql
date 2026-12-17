do $$ begin create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role supabase_auth_admin nologin; exception when duplicate_object then null; end $$;
grant anon, authenticated, service_role to postgres;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, encrypted_password varchar(255), raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}', invited_at timestamptz, last_sign_in_at timestamptz, created_at timestamptz default now());
-- Sessões do Auth (spec 0011): o corte de sessões apaga as linhas da pessoa e
-- lê created_at pelo claim session_id quando o JWT não traz amr.
-- Spec 0021 (R0021-14 e R0021-30): not_after, refreshed_at, aal e factor_id,
-- as colunas que as leituras da administração e a sessão viva leem. No Auth,
-- aal é o enum aal_level e factor_id não tem chave estrangeira; aqui, texto
-- e uuid, nulos por padrão (as linhas antigas do ensaio continuam válidas).
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, created_at timestamptz default now(), not_after timestamptz, refreshed_at timestamp, aal text, factor_id uuid);
-- Fatores do segundo fator (reconferência da 0019, PEND-218): só as colunas
-- que public.registrar_segundo_fator_cadastrado lê, com os nomes do tipo
-- `Factor` do auth-js; no Auth real `factor_type` e `status` são enums e a
-- tabela tem mais colunas (a verificar num projeto, PEND-230 proposta).
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null, friendly_name text, factor_type text not null, status text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
-- Métodos de autenticação de cada sessão (spec 0021, R0021-30): só as colunas
-- que privado.sessao_reautenticada lê, mais a chave e a unicidade por sessão
-- e método (código do GoTrue, master; a verificar no projeto, CT-D13). No
-- Auth, authentication_method é enum; aqui, texto.
create table auth.mfa_amr_claims (id uuid primary key default gen_random_uuid(), session_id uuid not null references auth.sessions (id) on delete cascade, authentication_method text not null, updated_at timestamptz not null default now(), unique (session_id, authentication_method));
create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub','')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated; grant select on storage.objects to anon;
create schema realtime;
create table realtime.messages (id bigint generated always as identity primary key, topic text, extension text, payload jsonb);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
grant usage on schema realtime to authenticated; grant select, insert on realtime.messages to authenticated;
grant execute on function realtime.topic() to authenticated;
-- Spec 0005: pg_cron de mentira. O Postgres do ensaio não tem a extensão; a
-- migração 20261206120000 agenda o job só se cron.schedule existir. Mesma
-- semântica de upsert pelo nome (supabase.com/docs/guides/cron/quickstart).
create schema cron;
create table cron.job (jobid bigint generated always as identity primary key, jobname text unique, schedule text not null, command text not null);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
  returning jobid $$;
