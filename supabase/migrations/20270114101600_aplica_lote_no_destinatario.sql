-- ---------------------------------------------------------------------
-- PEND-603: o despacho decide quem recebe o aviso (no app e por e-mail)
-- por privado.destinatario_pode. Até aqui ele olhava só pode_ver_tarefa ou
-- pode_ler_interno, sem a restritiva tarefas_demo_isolado: o perfil isolado
-- de demonstração recebia o e-mail de registro do lote com grupo,
-- solicitante ou responsável de fora (o sino e a Data API já escondiam o
-- aviso no app desde a 0.36.0). Cópia de 20261206120000 com a mesma
-- assinatura; a condição a mais é a de privado.passa_restritiva_do_lote,
-- avaliada com os claims do destinatário, como as outras.
--
-- R10: mesma assinatura e mesmo retorno. Idempotente.
-- ---------------------------------------------------------------------
create or replace function privado.destinatario_pode(p_usuario_id uuid, p_tarefa_id bigint, p_interno boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes text := current_setting('request.jwt.claims', true);
  v_pode  boolean;
begin
  perform set_config('request.jwt.claims',
                     jsonb_build_object('sub', p_usuario_id, 'role', 'authenticated')::text, true);
  v_pode := case when p_interno then privado.pode_ler_interno(p_tarefa_id)
                 else privado.pode_ver_tarefa(p_tarefa_id) end;
  v_pode := v_pode and (not privado.perfil_demo_isolado() or privado.passa_restritiva_do_lote(p_tarefa_id)); -- despacho: lote
  perform set_config('request.jwt.claims', coalesce(v_antes, ''), true);
  return coalesce(v_pode, false);
exception when others then
  perform set_config('request.jwt.claims', coalesce(v_antes, ''), true);
  raise;
end;
$$;
revoke execute on function privado.destinatario_pode(uuid, bigint, boolean) from public, anon, authenticated;
