-- =====================================================================
-- Spec 0024, leva A1 (RF-IN06): a solução do original vai aos duplicados
-- que FECHARAM como duplicado, como nota pública de sistema. O texto só vai
-- quando o original não é sensível e tem solução; senão vai o aviso fixo.
-- Definer: quem resolve pode não ler o duplicado. Nada é devolvido dele.
-- =====================================================================

create or replace function privado.copiar_solucao(p_original bigint, p_duplicado bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o record;
begin
  select t.sensivel, i.notas_resolucao into o
    from public.tarefas t join public.incidentes i on i.id = t.id
   where t.id = p_original;
  insert into public.notas_publicas (tarefa_id, origem, corpo)
  values (p_duplicado, 'sistema',
          case when not o.sensivel
                and nullif(btrim(o.notas_resolucao), '') is not null
               then left('Solução: ' || o.notas_resolucao, 20000)
               else 'O registro que trata este assunto foi resolvido.' end);
end;
$$;
revoke execute on function privado.copiar_solucao(bigint, bigint) from public, anon, authenticated, service_role;

create or replace function privado.propagar_aos_duplicados() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  if not exists (select 1 from public.tarefas t where t.id = new.id and t.estado in ('resolvido', 'fechado')) then
    return null;
  end if;
  for r in
    select v.origem_id
      from public.vinculos_tarefas v
      join public.tarefas t on t.id = v.origem_id
      join public.incidentes i on i.id = t.id
     where v.tipo = 'duplicado_de' and v.destino_id = new.id
       and t.estado = 'fechado' and i.codigo_resolucao = 'duplicado'
     order by v.origem_id limit 100
  loop
    perform privado.copiar_solucao(new.id, r.origem_id);
  end loop;
  return null;
end;
$$;
revoke execute on function privado.propagar_aos_duplicados() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_propagar_aos_duplicados on public.tarefas;
create constraint trigger trg_tarefas_propagar_aos_duplicados after update on public.tarefas
  deferrable initially deferred for each row
  when (new.tipo = 'incidente' and new.estado = 'resolvido' and old.estado is distinct from 'resolvido')
  execute function privado.propagar_aos_duplicados();
