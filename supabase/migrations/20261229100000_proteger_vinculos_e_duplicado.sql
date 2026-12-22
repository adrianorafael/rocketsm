-- =====================================================================
-- Spec 0024, leva A1 (RF-IN02, RF-IN05, RF-IN07, RF-IN45, RF-IN47,
-- RF-IN48 e a C16 do G1): o que a sessão pode vincular e fechar como
-- duplicado, e o que o fechamento como duplicado faz.
--
-- "Sessão" é a gravação com o papel `authenticated`: a condição mora na
-- cláusula `when` do gatilho, avaliada no papel de quem roda o comando
-- (dentro da função `security definer` ela diria o dono). O dono, os jobs
-- e as funções `security definer` não passam pelas guardas.
--
-- A guarda do vínculo roda DEPOIS da inclusão, portanto depois do `with
-- check` da RLS: quem não pode vincular recebe 42501 em qualquer estado
-- do alvo e não descobre nada dele. A sessão não tem `update` nem `delete`
-- em `vinculos_tarefas`.
--
-- R10: só acrescenta gatilhos. O código anterior fecha como duplicado por
-- `mudarEstado`, que o domínio só permite com o vínculo já criado.
-- =====================================================================

create or replace function privado.guardar_vinculo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o record;
  d record;
begin
  if new.tipo in ('duplicado_de', 'pai_filho') then
    perform 1 from public.tarefas t where t.id in (new.origem_id, new.destino_id) order by t.id
      for no key update; -- trava do par
  end if;
  select t.tipo, t.estado into o from public.tarefas t where t.id = new.origem_id;
  select t.tipo, t.estado into d from public.tarefas t where t.id = new.destino_id;
  if new.tipo = 'causado_por' and d.tipo = 'mudanca'
     and d.estado not in ('em_implementacao', 'em_revisao', 'fechada') then
    raise exception 'mudança em estado que não causa incidente' using errcode = '23514';
  end if;
  if new.tipo = 'duplicado_de' then
    if privado.estado_terminal(o.tipo, o.estado) or o.estado = 'resolvido' then
      raise exception 'duplicado só de registro aberto' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'duplicado_de' and v.id <> new.id and v.origem_id = new.origem_id) then
      raise exception 'o registro já é duplicado de outro' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'duplicado_de' and v.id <> new.id
                  and (v.origem_id = new.destino_id or v.destino_id = new.origem_id)) then
      raise exception 'duplicado em cadeia' using errcode = '23514';
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_vinculo() from public, anon, authenticated, service_role;
drop trigger if exists trg_vinculos_guardar on public.vinculos_tarefas;
create trigger trg_vinculos_guardar after insert on public.vinculos_tarefas
  for each row when (current_user = 'authenticated') execute function privado.guardar_vinculo();

-- Incidente aberto só fecha pela sessão como duplicado.
create or replace function privado.guardar_duplicado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_original bigint;
  v_estado text;
begin
  select v.destino_id into v_original from public.vinculos_tarefas v
   where v.tipo = 'duplicado_de' and v.origem_id = new.id;
  if v_original is null then
    raise exception 'incidente aberto só fecha como duplicado' using errcode = '23514';
  end if;
  select t.estado into v_estado from public.tarefas t where t.id = v_original for no key update;
  if privado.estado_terminal('incidente', v_estado) then
    raise exception 'o original do duplicado está encerrado' using errcode = '23514';
  end if;
  if old.reaberturas > 0 and not privado.coordena_grupo(old.grupo_atribuido_id) then
    raise exception 'incidente reaberto: só o coordenador fecha como duplicado' using errcode = '42501';
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_duplicado() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_guardar_duplicado on public.tarefas;
create trigger trg_tarefas_guardar_duplicado after update of estado on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente' and new.estado = 'fechado'
                     and old.estado in ('novo', 'em_atendimento', 'em_espera'))
  execute function privado.guardar_duplicado();

-- Efeitos do duplicado, em todo caminho.
create or replace function privado.efeitos_do_duplicado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_original record;
begin
  -- Trava o original antes de ler o estado dele: resolvê-lo em paralelo espera.
  perform 1 from public.tarefas t
    where t.id in (select v.destino_id from public.vinculos_tarefas v where v.tipo = 'duplicado_de' and v.origem_id = new.id)
    for no key update; -- trava do original
  select t.id, t.numero, t.estado into v_original
    from public.vinculos_tarefas v join public.tarefas t on t.id = v.destino_id
   where v.tipo = 'duplicado_de' and v.origem_id = new.id;
  if not found then
    return null;
  end if;
  update public.incidentes set codigo_resolucao = 'duplicado' where id = new.id;
  update public.tarefas f
     set estado = 'cancelada', motivo_espera = null, observacao_cancelamento = 'Duplicada de ' || v_original.numero
   where f.pai_id = new.id and f.tipo = 'tarefa_incidente' and not privado.estado_terminal(f.tipo, f.estado);
  insert into public.notas_publicas (tarefa_id, origem, corpo)
  values (new.id, 'sistema', 'Seu registro foi unificado ao ' || v_original.numero || ', que já trata o mesmo assunto.');
  insert into public.notas_privadas (tarefa_id, origem, corpo)
  values (v_original.id, 'sistema', new.numero || ' foi marcado como duplicado deste registro.');
  if v_original.estado = 'resolvido' then
    perform privado.copiar_solucao(v_original.id, new.id);
  end if;
  return null;
end;
$$;
revoke execute on function privado.efeitos_do_duplicado() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_efeitos_duplicado on public.tarefas;
create trigger trg_tarefas_efeitos_duplicado after update of estado on public.tarefas
  for each row when (new.tipo = 'incidente' and new.estado = 'fechado' and old.estado in ('novo', 'em_atendimento', 'em_espera'))
  execute function privado.efeitos_do_duplicado();

-- Cancelar incidente que já foi reaberto é do coordenador ou do administrador.
create or replace function privado.guardar_cancelamento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (privado.coordena_grupo(old.grupo_atribuido_id) or privado.tem_papel('administrador')) then
    raise exception 'incidente reaberto: só o coordenador cancela' using errcode = '42501';
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_cancelamento() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_guardar_cancelamento on public.tarefas;
create trigger trg_tarefas_guardar_cancelamento after update of estado on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente' and new.estado = 'cancelado'
                     and old.estado is distinct from 'cancelado' and old.reaberturas > 0)
  execute function privado.guardar_cancelamento();
