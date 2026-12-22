-- =====================================================================
-- Spec 0024, leva A1 (RF-IN02 a RF-IN05): marcar como duplicado, desfazer
-- vínculo e o aviso no app da mudança causadora.
--
-- `marcar_duplicado` é `security invoker`: a RLS decide o que se lê e se
-- grava, e os gatilhos de `public.vinculos_tarefas` e `public.tarefas`
-- fazem as recusas e os efeitos. `desfazer_vinculo` é `security definer`
-- porque a sessão não tem `delete`: confere sessão, MFA, lote e posse.
-- As vinculações já saem na leitura da spec 0023
-- (`ler_registro_do_atendimento`), que não muda (R10).
-- =====================================================================

create or replace function public.marcar_duplicado(
  p_tarefa_id bigint, p_versao integer, p_original_numero text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  v record;
  o record;
  v_canceladas integer;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.id, t.numero, t.tipo, t.estado, t.versao into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'incidente' or not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then
    raise exception 'só incidente aberto vira duplicado' using errcode = '23514';
  end if;
  select t.id, t.numero, t.tipo into o from public.tarefas t where t.numero = upper(btrim(p_original_numero));
  if not found or o.tipo <> 'incidente' or o.id = v.id then
    raise exception 'original não encontrado' using errcode = 'P0002';
  end if;
  select count(*)::integer into v_canceladas from public.tarefas f
   where f.pai_id = v.id and f.tipo = 'tarefa_incidente' and not privado.estado_terminal(f.tipo, f.estado);
  insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (v.id, o.id, 'duplicado_de')
  on conflict (origem_id, destino_id, tipo) do nothing;
  update public.tarefas set estado = 'fechado', motivo_espera = null where id = v.id;
  return jsonb_build_object('id', v.id, 'numero', v.numero, 'estado', 'fechado', 'versao', v.versao + 1,
                            'original', jsonb_build_object('numero', o.numero), 'tarefas_canceladas', v_canceladas);
end;
$$;
revoke execute on function public.marcar_duplicado(bigint, integer, text, uuid) from public, anon, service_role;
grant execute on function public.marcar_duplicado(bigint, integer, text, uuid) to authenticated;

create or replace function public.desfazer_vinculo(p_vinculo_id bigint, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v record;
  v_lote uuid;
begin
  if auth.uid() is null or not privado.usuario_ativo() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not privado.mfa_satisfeito() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select x.* into v from public.vinculos_tarefas x where x.id = p_vinculo_id;
  if not found
     or not privado.pode_atender_tarefa(v.origem_id)
     or not privado.pode_ver_tarefa(v.destino_id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v.origem_id)) then
    raise exception 'vínculo não encontrado' using errcode = 'P0002';
  end if;
  perform 1 from public.tarefas t where t.id in (v.origem_id, v.destino_id) order by t.id for no key update;
  if v.tipo not in ('relacionado', 'pai_filho', 'causado_por', 'duplicado_de')
     or (v.tipo = 'duplicado_de' and exists (select 1 from public.tarefas t where t.id = v.origem_id
                                              and t.estado not in ('novo', 'em_atendimento', 'em_espera'))) then
    raise exception 'vínculo que não se desfaz' using errcode = '23514';
  end if;
  if v.tipo = 'causado_por'
     and exists (select 1 from public.incidentes i join public.tarefas t on t.id = i.id
                  where i.id = v.origem_id and i.incidente_grave and t.estado in ('resolvido', 'fechado'))
     and exists (select 1 from public.tarefas p where p.id = v.destino_id and p.tipo = 'problema') then
    raise exception 'incidente grave resolvido mantém o problema' using errcode = '23514';
  end if;
  delete from public.vinculos_tarefas x where x.id = v.id;
  select t.lote_demo_id into v_lote from public.tarefas t where t.id = v.origem_id;
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
  values (v.origem_id, auth.uid(), 'vinculo', 'interna', 'Vínculo desfeito: ' || replace(v.tipo, '_', ' '),
          jsonb_build_object('acao', 'desfeito', 'vinculo_id', v.id, 'tipo', v.tipo, 'destino_id', v.destino_id), v_lote);
  return jsonb_build_object('id', v.id, 'tipo', v.tipo);
end;
$$;
revoke execute on function public.desfazer_vinculo(bigint, uuid) from public, anon, service_role;
grant execute on function public.desfazer_vinculo(bigint, uuid) to authenticated;

-- RF-IN03: aviso no app, só com os dois números.
create or replace function privado.avisar_no_app_mudanca_causadora() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_inc record;
  v_chg record;
begin
  select t.numero, t.tipo, t.lote_demo_id into v_inc from public.tarefas t where t.id = new.origem_id;
  select t.numero, t.tipo, t.estado, t.responsavel_id, t.lote_demo_id into v_chg from public.tarefas t where t.id = new.destino_id;
  if v_inc.tipo is distinct from 'incidente' or v_chg.tipo is distinct from 'mudanca'
     or v_chg.estado not in ('em_implementacao', 'em_revisao') then
    return null;
  end if;
  insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
  select p.id, new.destino_id, v_chg.numero || ' causou o ' || v_inc.numero,
         'Confira o vínculo e avalie a reversão da mudança.'
    from public.perfis p
   where p.ativo and p.lote_demo_id is not distinct from v_chg.lote_demo_id
     and (p.id = v_chg.responsavel_id
          or exists (select 1 from public.papeis_usuario pu where pu.usuario_id = p.id and pu.papel = 'gestor_de_mudancas'));
  return null;
end;
$$;
revoke execute on function privado.avisar_no_app_mudanca_causadora() from public, anon, authenticated, service_role;
drop trigger if exists trg_vinculos_mudanca_causadora_app on public.vinculos_tarefas;
create trigger trg_vinculos_mudanca_causadora_app after insert on public.vinculos_tarefas
  for each row when (new.tipo = 'causado_por') execute function privado.avisar_no_app_mudanca_causadora();
