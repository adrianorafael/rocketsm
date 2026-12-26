\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
-- =====================================================================
-- Harness: cada verificação grava uma linha em teste.r (ok verdadeiro/falso)
-- =====================================================================
create schema teste;
create table teste.r (n serial, nome text, ok boolean, obs text);
grant usage on schema teste to public;
create function teste.ok(p_nome text, p_cond boolean, p_obs text default null) returns void
language sql security definer set search_path = '' as $$
  insert into teste.r (nome, ok, obs) values (p_nome, coalesce(p_cond, false), p_obs);
$$;
-- Executa e espera erro (sqlstate opcional, com like).
create function teste.erro(p_nome text, p_sql text, p_estado text default '42501') returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    perform teste.ok(p_nome, p_estado is null or sqlstate like p_estado, sqlstate || ' ' || sqlerrm);
    return;
  end;
  perform teste.ok(p_nome, false, 'executou sem erro');
end $$;
-- Executa e devolve linhas afetadas; erro vira -1.
create function teste.exec(p_sql text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
exception when others then
  raise notice 'exec erro: % %', sqlstate, sqlerrm;
  return -1;
end $$;
create function teste.como(p_uid text, p_aal text default 'aal1') returns void
language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, false);
$$;
-- Origem de integração com a prova da credencial (REV-008).
create function teste.origem(p_id text, p_prova text) returns void
language sql as $$
  select set_config('feedsm.origem_id', p_id, true), set_config('feedsm.origem_prova', p_prova, true);
$$;
-- Autenticação da chave de API pela função vigente: a genérica
-- `integracao_autenticar(text, text)` saiu na migração 20261206150000
-- (spec 0006); o modo histórico (--docs) ainda só tem ela. Invoker: quem
-- chama precisa do execute na função de verdade.
create function teste.autenticar(p_prefixo text, p_chave text) returns bigint
language plpgsql as $$
begin
  if to_regprocedure('public.integracao_autenticar_api(text, text, inet)') is not null then
    return public.integracao_autenticar_api(p_prefixo, p_chave, null);
  end if;
  return public.integracao_autenticar(p_prefixo, p_chave);
end $$;
grant execute on all functions in schema teste to public;
-- Spec 0034 (C1): a sessão não tem mais o select em public.auditoria, e as
-- verificações que provam a política auditoria_select (a base das leituras
-- por função) o liberam só durante o próprio bloco. fechar devolve o estado
-- de antes: se a revogação sumir, o privilégio continua e a ADG de C1 acusa.
-- Só o dono concede (as funções são invoker).
create function teste.abrir_trilha() returns void language plpgsql as $$
begin
  perform set_config('teste.trilha_tinha', has_table_privilege('authenticated', 'public.auditoria', 'select')::text, false);
  grant select on public.auditoria to authenticated;
end $$;
create function teste.fechar_trilha() returns void language plpgsql as $$
begin
  if current_setting('teste.trilha_tinha') = 'false' then
    revoke select on public.auditoria from authenticated;
  end if;
end $$;
-- REV-031: executa um insert na fila de saída e devolve o estado gravado
-- ('bloqueada_nota_privada', 'pendente'...) ou 'erro <sqlstate>'.
create function teste.bloqueio(p_sql text) returns text
language plpgsql as $$
declare v text;
begin
  execute p_sql || ' returning estado' into v;
  return v;
exception when others then
  return 'erro ' || sqlstate;
end $$;
grant execute on function teste.bloqueio(text) to public;
-- Spec 0021 (R0021-24 e R0021-30): claims de quem acabou de confirmar o
-- código, com o estado do Auth coerente com eles (a reautenticação do banco
-- lê a sessão viva pelo claim session_id, nunca só o amr do JWT). Com
-- p_fator, garante a p_uid um fator TOTP verificado de 30 dias quando a
-- pessoa não tem nenhum, gravado sem disparar o gatilho dos fatores
-- (session_replication_role só durante o insert), e a linha do relógio com
-- a impressão de agora e mudou_em e avisado_em de 25 horas atrás (sem trilha
-- nem marca pendente). Com fatores, não muda nada neles nem no relógio. Cria
-- uma sessão nova em auth.sessions (aal = p_aal; em aal2, o factor_id do
-- TOTP verificado mais antigo), as linhas de auth.mfa_amr_claims dela
-- (password no início e, em aal2, totp de p_idade segundos atrás) e grava os
-- claims com o session_id e o amr dessas linhas. Em plpgsql: a função é
-- criada também quando as migrações da spec 0021 não estão na pasta (Prova
-- 1 e modo histórico) e só falha se for chamada.
create function teste.como_reautenticado(p_uid text, p_aal text default 'aal2', p_idade integer default 0,
                                          p_fator boolean default true) returns void
language plpgsql security definer as $$
declare
  v_uid uuid := p_uid::uuid;
  v_fator uuid;
  v_sessao uuid;
  v_agora double precision := extract(epoch from now());
  v_amr jsonb;
begin
  if p_fator and not exists (select 1 from auth.mfa_factors f where f.user_id = v_uid) then
    perform set_config('session_replication_role', 'replica', false);
    begin
      insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, created_at, updated_at)
      values (v_uid, 'fixture', 'totp', 'verified', now() - interval '30 days', now() - interval '30 days');
    exception when others then
      perform set_config('session_replication_role', 'origin', false);
      raise;
    end;
    perform set_config('session_replication_role', 'origin', false);
    insert into privado.fatores_conhecidos (usuario_id, impressao, mudou_em, avisado_em)
    values (v_uid, privado.impressao_dos_fatores(v_uid), now() - interval '25 hours', now() - interval '25 hours')
    on conflict (usuario_id) do update
      set impressao = excluded.impressao, mudou_em = excluded.mudou_em, avisado_em = excluded.avisado_em;
  end if;
  select f.id into v_fator from auth.mfa_factors f
   where f.user_id = v_uid and f.factor_type = 'totp' and f.status = 'verified'
   order by f.created_at, f.id limit 1;
  insert into auth.sessions (user_id, created_at, aal, factor_id)
  values (v_uid, now(), p_aal, case when p_aal = 'aal2' then v_fator end)
  returning id into v_sessao;
  insert into auth.mfa_amr_claims (session_id, authentication_method, updated_at) values (v_sessao, 'password', now()); -- scan-secrets:allow (nome do método do amr)
  v_amr := jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', v_agora)); -- scan-secrets:allow (nome do método do amr)
  if p_aal = 'aal2' then
    insert into auth.mfa_amr_claims (session_id, authentication_method, updated_at)
    values (v_sessao, 'totp', now() - make_interval(secs => p_idade));
    v_amr := v_amr || jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', v_agora - p_idade));
  end if;
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal, 'session_id', v_sessao, 'amr', v_amr)::text,
    false);
end $$;
grant execute on function teste.como_reautenticado(text, text, integer, boolean) to public;
