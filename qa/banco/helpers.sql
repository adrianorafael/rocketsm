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
