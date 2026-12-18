-- ---------------------------------------------------------------------
-- 20261222100100_avisa_cadastro_do_segundo_fator_por_tipo.sql
-- Versão 0.20.3, PEND-296 e PEND-263.
--
-- public.registrar_segundo_fator_cadastrado: cópia inteira da última
-- (20261218100700) que avisa por privado.avisar_seguranca_por_tipo
-- (20261222100000: texto fixo, janela própria do tipo, sem ler
-- modelos_mensagem nem fila_envios.criado_em) em vez de
-- privado.avisar_seguranca_da_conta. O título e o texto do aviso são os
-- mesmos, agora constantes na função nova.
--
-- Num arquivo só dela porque a Prova 36, que remove 20261218100700, passa
-- a remover também este (sem isso, a cópia daqui faria a prova passar sem
-- a correção que testa). R10: mesma assinatura, mesma resposta.
-- Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261218100700 (PEND-296: o aviso por tipo).
create or replace function public.registrar_segundo_fator_cadastrado(p_id_correlacao uuid default null)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_claims jsonb := auth.jwt();
  v_sessao text := v_claims ->> 'session_id';
  v_fator text;
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'sessao sem perfil ativo' using errcode = '42501';
  end if;
  if coalesce(v_claims ->> 'aal', '') <> 'aal2' or v_sessao is null or not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(v_claims -> 'amr') = 'array'
                                            then v_claims -> 'amr' else '[]'::jsonb end) e
     where jsonb_typeof(e) = 'object'
       and e ->> 'method' in ('totp', 'mfa/totp')
       and (e ->> 'timestamp') ~ '^[0-9]{1,12}$'
       and to_timestamp((e ->> 'timestamp')::bigint) > now() - interval '300 seconds'
       and to_timestamp((e ->> 'timestamp')::bigint) <= now() + interval '60 seconds'
  ) then
    return false;
  end if;
  perform 1 from public.perfis p where p.id = v_uid for update;
  -- PEND-218: o fator TOTP verificado da própria pessoa criado na última
  -- hora (o "Começar" da TELA-007 cria o fator; o `verify` o verifica).
  -- Login comum de quem já tinha fator não acha fator novo: false.
  select f.id::text into v_fator
    from auth.mfa_factors f
   where f.user_id = v_uid
     and f.factor_type::text = 'totp'
     and f.status::text = 'verified'
     and f.created_at > now() - interval '1 hour'
   order by f.created_at desc
   limit 1;
  if v_fator is null then
    return false;
  end if;
  -- Uma linha (e um aviso) por sessão e por fator: outra sessão com o mesmo
  -- fator não grava de novo (PEND-218).
  if exists (select 1 from public.auditoria a
              where a.ator_id = v_uid and a.operacao = 'ACAO' and a.acao = 'segundo_fator_cadastrado'
                and (a.depois ->> 'sessao' = v_sessao or a.depois ->> 'fator' = v_fator)) then
    return false;
  end if;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', 'segundo_fator_cadastrado',
          jsonb_build_object('sessao', v_sessao, 'fator', v_fator),
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), null, 'app', p_id_correlacao);
  -- PEND-296: texto fixo e janela própria do tipo.
  perform privado.avisar_seguranca_por_tipo(v_uid, 'segundo_fator_cadastrado');
  return true;
end;
$$;
revoke execute on function public.registrar_segundo_fator_cadastrado(uuid) from public, anon;
grant execute on function public.registrar_segundo_fator_cadastrado(uuid) to authenticated;
