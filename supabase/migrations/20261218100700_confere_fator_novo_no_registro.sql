-- ---------------------------------------------------------------------
-- 20261218100700_confere_fator_novo_no_registro.sql
-- Reconferência da spec 0019, achado 5 com ressalva (PEND-218;
-- docs/11-design/revisao-telas-0019.md, seção 5): quem já tinha o segundo
-- fator e entrava com ele gravava, pela Data API, um "segundo fator
-- cadastrado" que não aconteceu, uma vez por sessão, com aviso a si mesma.
--
-- Agora public.registrar_segundo_fator_cadastrado() também exige, além do
-- token em aal2 com `totp` recente (20261218100400), um fator TOTP
-- verificado da própria pessoa em auth.mfa_factors criado na última hora
-- (P-275 proposta), e grava uma linha por fator: o id do fator vai em
-- `depois.fator`, e outra sessão com o mesmo fator não grava de novo.
-- Sem fator novo: false, sem gravar nem avisar.
--
-- auth.mfa_factors: as colunas usadas (`user_id`, `factor_type`, `status`,
-- `created_at`) seguem o tipo `Factor` do auth-js 2.120.0
-- (node_modules/@supabase/auth-js/dist/module/lib/types.d.ts: `factor_type`,
-- `status`, `created_at`) e a tabela do Auth; `factor_type` e `status` são
-- comparados como texto (no Auth real são enums). O nome da coluna
-- `user_id` e a leitura da tabela pelo dono das migrações num projeto
-- hospedado ficam a verificar (PEND-230 proposta); sem a leitura, a função
-- falha com 42501 e a ação da TELA-007 só registra no log (o cadastro não
-- muda). O ensaio usa o stub de qa/banco/stubs.sql.
--
-- Cópia inteira da última versão (20261218100400), com as linhas novas
-- marcadas "PEND-218". Mesma assinatura e mesmo retorno (R10).
-- Não recria privado.avisar_seguranca_da_conta (as Provas 25 e 30 removem
-- a migração dela): só a chama. A Prova 36 (qa/banco/provar-regressao.sh)
-- remove só esta migração e exige que falhem exatamente ENT03e a ENT03g.
-- Idempotente: reaplicar não falha.
-- ---------------------------------------------------------------------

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
  perform privado.avisar_seguranca_da_conta(v_uid, array[v_uid],
    'Verificação em duas etapas ativada',
    'Um aplicativo autenticador foi cadastrado na sua conta. Se não foi você, fale agora com quem administra o FeedSM na sua empresa.');
  return true;
end;
$$;
revoke execute on function public.registrar_segundo_fator_cadastrado(uuid) from public, anon;
grant execute on function public.registrar_segundo_fator_cadastrado(uuid) to authenticated;
