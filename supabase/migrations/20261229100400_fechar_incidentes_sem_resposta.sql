-- =====================================================================
-- Spec 0024, leva A1 (RF-IN08 e RF-IN09): o incidente resolvido sem
-- resposta fecha quando o prazo de confirmação vence, e a segunda
-- reabertura avisa o coordenador no app.
--
-- `privado.fechar_incidentes_confirmados` é chamada pelo tique (etapa
-- `fechamento`) pela conexão direta, sem grant para a sessão. A lista de
-- candidatos é lida sem trava; cada um roda num bloco próprio e é relido
-- sob a trava antes de fechar. No primeiro tique depois do deploy os
-- resolvidos antigos já vencidos fecham (RN-170).
-- =====================================================================

create or replace function privado.fechar_incidentes_confirmados(p_lote integer default 200) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_fechados integer := 0;
  v_falhas integer := 0;
begin
  for r in
    select t.id from public.tarefas t join public.incidentes i on i.id = t.id
     where t.tipo = 'incidente' and t.estado = 'resolvido' and i.confirmacao_prazo_em <= now() -- candidatos
     order by i.confirmacao_prazo_em
     limit greatest(1, least(p_lote, 500))
  loop
    begin
      perform 1 from public.tarefas t join public.incidentes i on i.id = t.id
       where t.id = r.id and t.estado = 'resolvido' and i.confirmacao_prazo_em <= now() -- releitura
         for no key update of t skip locked;
      if found then
        update public.tarefas set estado = 'fechado' where id = r.id;
        v_fechados := v_fechados + 1;
      end if;
    exception when others then
      v_falhas := v_falhas + 1;
    end;
  end loop;
  return jsonb_build_object('fechados', v_fechados, 'falhas', v_falhas);
end;
$$;
revoke execute on function privado.fechar_incidentes_confirmados(integer) from public, anon, authenticated;

create or replace function privado.avisar_reincidencia() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
  select p.id, new.id, new.numero || ' foi reaberto pela segunda vez',
         'Acompanhe o atendimento deste incidente reincidente.'
    from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
   where m.grupo_id = new.grupo_atribuido_id and m.eh_coordenador and p.ativo
     and p.lote_demo_id is not distinct from new.lote_demo_id;
  return null;
end;
$$;
revoke execute on function privado.avisar_reincidencia() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_avisar_reincidencia on public.tarefas;
create trigger trg_tarefas_avisar_reincidencia after update of estado on public.tarefas
  for each row when (new.tipo = 'incidente' and old.reaberturas = 1 and new.reaberturas = 2)
  execute function privado.avisar_reincidencia();
