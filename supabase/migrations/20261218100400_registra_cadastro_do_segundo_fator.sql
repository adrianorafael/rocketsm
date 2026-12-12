-- ---------------------------------------------------------------------
-- 20261218100400_registra_cadastro_do_segundo_fator.sql
-- Revisão da spec 0019, achado 5 (docs/11-design/revisao-telas-0019.md):
-- o cadastro do segundo fator não deixava rastro nem avisava a dona da
-- conta. Quem tem só a senha de uma conta com MFA exigido e ainda sem
-- fator cadastra o próprio aplicativo e sobe a aal2; o Auth encerra as
-- outras sessões, e ela não sabia por quê.
--
-- public.registrar_segundo_fator_cadastrado(p_id_correlacao), chamada pela
-- ação da TELA-007 depois do `verify` que deu certo:
--   1. só a sessão ativa (privado.usuario_ativo()) em aal2 e com o método
--      `totp` (ou `mfa/totp`, os dois nomes do `AMRMethods` do auth-js
--      2.120.0; o que o Auth grava fica a verificar, PEND-212 proposta) no
--      claim `amr` assinado usado há no máximo 300 s, o mesmo
--      critério do login verossímil de registrar_evento_de_acesso (o
--      `verify` do cadastro acabou de pôr o método no token); senão false,
--      sem gravar;
--   2. uma vez por sessão (claim `session_id`): repetir pela Data API não
--      grava outra linha nem outro aviso;
--   3. grava `segundo_fator_cadastrado` na trilha (ator e registro da
--      sessão, IP nulo: o IP de quem chama não é confiável, achado 8);
--   4. avisa a dona por privado.avisar_seguranca_da_conta (conta.seguranca,
--      RN-517): o aviso no app sempre e o e-mail com a janela de 10 minutos
--      por destinatário e pessoa afetada (R0017-12).
-- O que o banco não confere: que o `totp` recente seja de um fator novo e
-- não de uma confirmação comum (a ação só chama depois do cadastro). Ler
-- auth.mfa_factors para isso fica a verificar num projeto (PEND-218
-- proposta).
--
-- R10: aditiva. Uma função nova, que o código 0.18.0 não chama. Não recria
-- privado.avisar_seguranca_da_conta (de 20261217101300, que as Provas 25 e
-- 30 removem): só a chama. Idempotente: reaplicar não falha.
-- Prova: qa/banco/entrada.sql (ENT03), que só roda com o aviso presente.
-- ---------------------------------------------------------------------

create or replace function public.registrar_segundo_fator_cadastrado(p_id_correlacao uuid default null)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_claims jsonb := auth.jwt();
  v_sessao text := v_claims ->> 'session_id';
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
  -- Uma linha (e um aviso) por sessão.
  perform 1 from public.perfis p where p.id = v_uid for update;
  if exists (select 1 from public.auditoria a
              where a.ator_id = v_uid and a.operacao = 'ACAO' and a.acao = 'segundo_fator_cadastrado'
                and a.depois ->> 'sessao' = v_sessao) then
    return false;
  end if;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', 'segundo_fator_cadastrado',
          jsonb_build_object('sessao', v_sessao),
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), null, 'app', p_id_correlacao);
  perform privado.avisar_seguranca_da_conta(v_uid, array[v_uid],
    'Verificação em duas etapas ativada',
    'Um aplicativo autenticador foi cadastrado na sua conta. Se não foi você, fale agora com quem administra o FeedSM na sua empresa.');
  return true;
end;
$$;
revoke execute on function public.registrar_segundo_fator_cadastrado(uuid) from public, anon;
grant execute on function public.registrar_segundo_fator_cadastrado(uuid) to authenticated;
