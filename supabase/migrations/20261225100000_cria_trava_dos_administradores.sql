-- ---------------------------------------------------------------------
-- 20261225100000_cria_trava_dos_administradores.sql
-- PEND-358 (spec 0021, emenda da PEND-358, RF-D12c; revisão da 0.21.2,
-- R0212-01).
--
-- A invariante: depois do bootstrap, sempre ao menos um administrador
-- ativo (RN-517; RF-U05 e RF-U20 da spec 0011). A guarda era só o gatilho
-- `after` que conta os administradores ativos em READ COMMITTED, sem
-- trava: duas transações paralelas que tiram administradores diferentes
-- contavam, cada uma, no próprio instantâneo, e as duas gravavam (zero
-- administradores, sete cenários executados na revisão).
--
-- 1. privado.travar_administradores(): a trava consultiva de transação da
--    constante de duas chaves (21212, 1). Espera. Reentrante na mesma
--    transação. Nenhuma outra função usa a primeira chave 21212.
-- 2. privado.travar_se_administrador(p_usuario): a mesma trava, só quando a
--    pessoa tem o papel de administrador (lido sem trava de linha). As RPCs
--    que podem tirar um administrador ativo a chamam como primeira
--    instrução, antes da guarda de quem age e de qualquer trava de linha
--    (migrações 20261225100100 a 20261225100300).
-- 3. privado.conferir_ultimo_administrador: cópia inteira de
--    20261211100000 (nenhuma prova a remove), com três mudanças:
--    a. na remoção do papel, só conta o administrador que estava valendo
--       (perfil ativo e não anonimizado): a retenção, que só anonimiza
--       perfil desativado, nunca chega à trava;
--    b. fora de READ COMMITTED a remoção é recusada com 25000 (a contagem
--       seguinte usaria o instantâneo do começo da transação);
--    c. antes da contagem, a TENTATIVA da mesma trava: quem já a tem passa
--       (a RPC que a tomou no começo); quem não tem e a acha ocupada é
--       recusado com 55P03, sem esperar, e por isso o gatilho, que segura
--       travas de linha, nunca fecha ciclo com quem espera a trava.
--    A contagem vem num comando seguinte: em READ COMMITTED, instantâneo
--    novo, tirado depois da trava, quando a transação que a segurava já
--    confirmou.
-- As linhas da tentativa e do isolamento são de forma fixa (as Provas 95 e
-- 96 as tiram com sed); este cabeçalho não as repete.
-- R10: os gatilhos continuam os mesmos (só a função muda), mesmo 23514.
-- Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.travar_administradores() returns void
language plpgsql set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(21212, 1);
end;
$$;
revoke execute on function privado.travar_administradores() from public, anon, authenticated;

create or replace function privado.travar_se_administrador(p_usuario uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  if exists (select 1 from public.papeis_usuario pu
              where pu.usuario_id = p_usuario and pu.papel = 'administrador') then
    perform privado.travar_administradores();
  end if;
end;
$$;
revoke execute on function privado.travar_se_administrador(uuid) from public, anon, authenticated;

-- Cópia de 20261211100000 (PEND-358: a tentativa da trava, o isolamento e
-- o administrador que estava valendo).
create or replace function privado.conferir_ultimo_administrador() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_tirou boolean;
begin
  if tg_table_name = 'papeis_usuario' then
    v_tirou := old.papel = 'administrador'
      and (tg_op = 'DELETE' or new.papel <> 'administrador' or new.usuario_id <> old.usuario_id)
      -- Só o administrador que estava valendo. A remoção do perfil (lote de
      -- demonstração) leva os papéis em cascata: o perfil já não existe e
      -- não é revogação.
      and exists (select 1 from public.perfis p
                   where p.id = old.usuario_id and p.ativo and p.anonimizado_em is null);
  else
    v_tirou := old.ativo and old.anonimizado_em is null
      and (not new.ativo or new.anonimizado_em is not null)
      and exists (select 1 from public.papeis_usuario pu where pu.usuario_id = old.id and pu.papel = 'administrador');
  end if;
  if not coalesce(v_tirou, false) then
    return null;
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'tirar administrador exige READ COMMITTED' using errcode = '25000';
  end if;
  if not pg_try_advisory_xact_lock(21212, 1) then
    raise exception 'administradores em mudança por outra transação' using errcode = '55P03';
  end if;
  if privado.administradores_ativos() = 0 then
    raise exception 'último administrador ativo' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_ultimo_administrador() from public, anon, authenticated;
