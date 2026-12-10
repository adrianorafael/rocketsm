-- ---------------------------------------------------------------------
-- 20261211100200_corta_sessoes_encerradas.sql
-- Spec 0011, RF-U04 (RF-349, RN-510, PEND-039): a sessão autenticada antes
-- de perfis.sessoes_encerradas_em deixa de valer na próxima consulta.
--
-- A barreira fica em privado.usuario_ativo(), a mesma função que já tira
-- tudo da conta desativada (RN-510): papeis_atuais, meus_grupos,
-- pode_ver_tarefa e as políticas dependem dela. A assinatura não muda.
--
-- O começo da sessão é o menor instante do claim `amr` (AMREntry de
-- @supabase/auth-js: { method, timestamp } em segundos), gravado na
-- autenticação e repetido em cada renovação; o `iat` muda na renovação e
-- devolveria o acesso. Quando o `amr` vem sem instante (formato RFC 8176),
-- vale a criação da sessão em auth.sessions pelo claim `session_id`. Sem
-- nenhum dos dois e com corte gravado, a sessão é recusada (falha fechada).
-- Formato do claim no projeto hospedado: a verificar (spec 0011, questão 4).
--
-- Migração própria para a Prova 13 (qa/banco/provar-regressao.sh).
-- R10: mesma assinatura; idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.inicio_da_sessao() returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_jwt jsonb := auth.jwt();
  v timestamptz;
begin
  select to_timestamp(min((e ->> 'timestamp')::double precision)) into v
    from jsonb_array_elements(case when jsonb_typeof(v_jwt -> 'amr') = 'array' then v_jwt -> 'amr' else '[]'::jsonb end) e
   where jsonb_typeof(e) = 'object' and jsonb_typeof(e -> 'timestamp') = 'number';
  if v is null and to_regclass('auth.sessions') is not null
     and coalesce(v_jwt ->> 'session_id', '') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    execute 'select s.created_at from auth.sessions s where s.id = $1' into v using (v_jwt ->> 'session_id')::uuid;
  end if;
  return v;
end;
$$;
revoke execute on function privado.inicio_da_sessao() from public, anon;
grant execute on function privado.inicio_da_sessao() to authenticated;

create or replace function privado.usuario_ativo() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
    where p.id = (select auth.uid()) and p.ativo and p.anonimizado_em is null
      and case when p.sessoes_encerradas_em is null then true
               else coalesce(privado.inicio_da_sessao() > p.sessoes_encerradas_em, false) end
  );
$$;
