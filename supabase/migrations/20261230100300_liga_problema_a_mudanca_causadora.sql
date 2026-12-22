-- =====================================================================
-- Spec 0027 (RF-PB21, decisão 1): `causado_por` passa a aceitar origem
-- problema e destino mudança (a origem é causada pelo destino). Cópia de
-- privado.conferir_vinculo (20261205150000). Os consumidores de
-- `causado_por` filtram origem incidente e não passam a contar o problema.
-- O estado da mudança continua conferido por privado.guardar_vinculo.
-- =====================================================================

create or replace function privado.conferir_vinculo() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  d record;
begin
  select t.id, t.tipo, t.estado, t.lote_demo_id into o from public.tarefas t where t.id = new.origem_id;
  select t.id, t.tipo, t.estado, t.lote_demo_id into d from public.tarefas t where t.id = new.destino_id;
  if o.lote_demo_id is distinct from d.lote_demo_id then
    raise exception 'vínculo entre demonstração e registro real' using errcode = '23514';
  end if;
  if new.tipo = 'causado_por' and not ((o.tipo = 'incidente' and d.tipo in ('mudanca', 'problema')) or (o.tipo = 'problema' and d.tipo = 'mudanca')) then
    raise exception 'causado_por liga incidente a mudança ou problema, e problema a mudança' using errcode = '23514';
  elsif new.tipo = 'resolve' and not (o.tipo = 'mudanca' and d.tipo = 'problema') then
    raise exception 'resolve liga mudança a problema' using errcode = '23514';
  elsif new.tipo in ('duplicado_de', 'pai_filho') and o.tipo <> d.tipo then
    raise exception '% liga registros do mesmo tipo', new.tipo using errcode = '23514';
  end if;
  if new.tipo = 'duplicado_de' then
    if privado.estado_terminal(d.tipo, d.estado) then
      raise exception 'o original do duplicado está encerrado' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'duplicado_de' and v.origem_id = new.destino_id and v.destino_id = new.origem_id
                  and v.id <> new.id) then
      raise exception 'vínculo em ciclo' using errcode = '23514';
    end if;
  elsif new.tipo = 'pai_filho' then
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'pai_filho' and v.origem_id = new.destino_id and v.destino_id = new.origem_id
                  and v.id <> new.id) then
      raise exception 'vínculo em ciclo' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'pai_filho' and v.destino_id = new.destino_id and v.id <> new.id) then
      raise exception 'o registro já tem pai' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'pai_filho' and v.destino_id = new.origem_id and v.id <> new.id)
       or exists (select 1 from public.vinculos_tarefas v
                   where v.tipo = 'pai_filho' and v.origem_id = new.destino_id and v.id <> new.id) then
      raise exception 'filho não tem filhos e pai não é filho' using errcode = '23514';
    end if;
  end if;
  return null;
end;
$$;
