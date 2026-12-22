-- =====================================================================
-- Spec 0024, leva A1 (RF-IN08, RF-IN09, RF-IN40 a RF-IN46): resolução,
-- prioridade, gravidade, fechamento e os campos que são do banco.
--
-- A prioridade elevada acima da matriz (SLA, correlação, dono) vira piso
-- em `tarefas.piso_de_prioridade`, coluna sem grant para a sessão. As
-- linhas de incidente já acima da matriz ganham o piso aqui (a versão
-- delas soma 1).
--
-- A conferência da resolução é um gatilho de restrição adiado porque a
-- normalização de alerta grava o estado antes do código, e
-- `resolver_incidente` grava o código antes do estado.
--
-- R10: coluna nova anulável; o código anterior não a lê. As guardas
-- recusam o que o app anterior já não deixava fazer.
-- =====================================================================

alter table public.tarefas add column if not exists piso_de_prioridade text
  check (piso_de_prioridade in ('P1', 'P2', 'P3', 'P4', 'P5'));
update public.tarefas t set piso_de_prioridade = t.prioridade
 where t.tipo = 'incidente' and t.piso_de_prioridade is null
   and t.prioridade < privado.prioridade_matriz(coalesce(t.impacto, 'baixo'), coalesce(t.urgencia, 'media'));

create or replace function privado.marcar_piso_de_prioridade() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.prioridade < privado.prioridade_matriz(coalesce(new.impacto, 'baixo'), coalesce(new.urgencia, 'media')) then
      new.piso_de_prioridade := new.prioridade;
    end if;
  elsif new.prioridade < old.prioridade then
    new.piso_de_prioridade := new.prioridade;
  end if;
  return new;
end;
$$;
revoke execute on function privado.marcar_piso_de_prioridade() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_marcar_piso on public.tarefas;
create trigger trg_tarefas_marcar_piso before insert or update of prioridade on public.tarefas
  for each row when (current_user <> 'authenticated' and new.tipo = 'incidente')
  execute function privado.marcar_piso_de_prioridade();

create or replace function privado.guardar_prioridade() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_nova text;
  v_permitida text;
begin
  v_nova := privado.prioridade_matriz(coalesce(new.impacto, 'baixo'), coalesce(new.urgencia, 'media'));
  if tg_op = 'INSERT' then
    -- Quem não atende é barrado pela RLS, com o mesmo código de antes.
    if privado.eh_atendente() and new.prioridade is distinct from v_nova then
      raise exception 'prioridade fora da matriz' using errcode = '23514';
    end if;
    return new;
  end if;
  if new.impacto is not distinct from old.impacto and new.urgencia is not distinct from old.urgencia
     and new.prioridade is not distinct from old.prioridade then
    return new;
  end if;
  v_permitida := least(v_nova, coalesce(old.piso_de_prioridade, v_nova));
  if new.prioridade is distinct from v_permitida then
    if new.prioridade is distinct from v_nova
       or not (privado.coordena_grupo(old.grupo_atribuido_id) or privado.tem_papel('administrador')) then
      raise exception 'prioridade só muda pela matriz; a elevada só baixa pelo coordenador' using errcode = '23514';
    end if;
  end if;
  if new.prioridade is not distinct from v_nova and old.piso_de_prioridade < v_nova
     and (privado.coordena_grupo(old.grupo_atribuido_id) or privado.tem_papel('administrador')) then
    new.piso_de_prioridade := null;
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_prioridade() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_guardar_prioridade on public.tarefas;
create trigger trg_tarefas_guardar_prioridade before insert or update of prioridade, impacto, urgencia on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente') execute function privado.guardar_prioridade();

create or replace function privado.guardar_resolucao() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t record;
  i record;
begin
  select * into t from public.tarefas x where x.id = new.id;
  if t.estado not in ('resolvido', 'fechado') then
    return null;
  end if;
  select * into i from public.incidentes x where x.id = new.id;
  if not exists (select 1 from public.codigos_resolucao c
                  where c.codigo = i.codigo_resolucao and c.tipo = 'incidente' and c.ativo and not c.de_sistema) then
    raise exception 'resolução sem código válido' using errcode = '23514';
  end if;
  if char_length(btrim(coalesce(i.notas_resolucao, ''))) not between 20 and 5000 then
    raise exception 'resolução sem solução' using errcode = '23514';
  end if;
  if t.grupo_atribuido_id is null or t.categoria_id is null then
    raise exception 'resolução sem grupo ou categoria' using errcode = '23514';
  end if;
  if privado.filhas_abertas(t.id) > 0 then
    raise exception 'há tarefas abertas' using errcode = '23514';
  end if;
  if i.incidente_grave and not exists (
       select 1 from public.vinculos_tarefas v join public.tarefas p on p.id = v.destino_id
        where v.origem_id = t.id and v.tipo = 'causado_por' and p.tipo = 'problema') then
    raise exception 'incidente grave sem problema' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_resolucao() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_guardar_resolucao on public.tarefas;
create constraint trigger trg_tarefas_guardar_resolucao after update on public.tarefas
  deferrable initially deferred for each row
  when (current_user = 'authenticated' and new.tipo = 'incidente' and new.estado = 'resolvido' and old.estado is distinct from 'resolvido')
  execute function privado.guardar_resolucao();

-- O alerta normalizado não tem categoria nem solução, mas tem de ter código.
create or replace function privado.guardar_resolucao_da_origem() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if privado.origem_atual() is not null and exists (
       select 1 from public.tarefas t join public.incidentes i on i.id = t.id
        where t.id = new.id and t.estado = 'resolvido' and i.codigo_resolucao is null) then
    raise exception 'resolução sem código' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_resolucao_da_origem() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_guardar_resolucao_da_origem on public.tarefas;
create constraint trigger trg_tarefas_guardar_resolucao_da_origem after update on public.tarefas
  deferrable initially deferred for each row
  when (new.tipo = 'incidente' and new.estado = 'resolvido' and old.estado is distinct from 'resolvido')
  execute function privado.guardar_resolucao_da_origem();

create or replace function privado.guardar_incidente() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t record;
begin
  select x.estado, x.grupo_atribuido_id into t from public.tarefas x where x.id = new.id;
  if tg_op = 'INSERT' then
    if new.codigo_resolucao is not null or new.notas_resolucao is not null or new.resolvido_por_id is not null
       or new.confirmacao_prazo_em is not null then
      raise exception 'incidente não nasce com campos de resolução' using errcode = '23514';
    end if;
    if new.incidente_grave and not privado.coordena_grupo(t.grupo_atribuido_id) then
      raise exception 'só o coordenador declara incidente grave' using errcode = '42501';
    end if;
    return new;
  end if;
  -- Prazo e autor são do banco: o que a sessão mandar é descartado.
  new.confirmacao_prazo_em := old.confirmacao_prazo_em;
  new.resolvido_por_id := old.resolvido_por_id;
  if new.incidente_grave is distinct from old.incidente_grave and not privado.coordena_grupo(t.grupo_atribuido_id) then
    raise exception 'só o coordenador muda o incidente grave' using errcode = '42501';
  end if;
  if new.codigo_resolucao is distinct from old.codigo_resolucao or new.notas_resolucao is distinct from old.notas_resolucao then
    if t.estado in ('resolvido', 'fechado', 'cancelado') then
      raise exception 'a resolução não muda depois de resolvido' using errcode = '23514';
    end if;
    if new.codigo_resolucao is distinct from old.codigo_resolucao
       and exists (select 1 from public.codigos_resolucao c where c.codigo = new.codigo_resolucao and c.de_sistema) then
      raise exception 'código de sistema' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_incidente() from public, anon, authenticated, service_role;
drop trigger if exists trg_incidentes_guardar on public.incidentes;
create trigger trg_incidentes_guardar before insert or update on public.incidentes
  for each row when (current_user = 'authenticated') execute function privado.guardar_incidente();

create or replace function privado.guardar_confirmacao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from new.solicitante_id then
    raise exception 'só o solicitante confirma a solução' using errcode = '42501';
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_confirmacao() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_guardar_confirmacao on public.tarefas;
create trigger trg_tarefas_guardar_confirmacao after update of estado on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente' and new.estado = 'fechado' and old.estado = 'resolvido')
  execute function privado.guardar_confirmacao();

create or replace function privado.guardar_resolvido() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.grupo_atribuido_id is null and old.grupo_atribuido_id is not null)
     or (new.categoria_id is null and old.categoria_id is not null) then
    raise exception 'incidente resolvido mantém grupo e categoria' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_resolvido() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_guardar_resolvido on public.tarefas;
create trigger trg_tarefas_guardar_resolvido before update of grupo_atribuido_id, categoria_id on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente' and old.estado in ('resolvido', 'fechado'))
  execute function privado.guardar_resolvido();

-- Primeiro instante em que os dias úteis do calendário do grupo alcançam o parâmetro.
create or replace function privado.prazo_de_confirmacao(p_grupo_id bigint) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cal bigint;
  v_dias integer;
  v_ate timestamptz := now();
begin
  select g.calendario_id into v_cal from public.grupos g where g.id = p_grupo_id;
  v_dias := privado.dias_confirmacao_incidente();
  for k in 1..400 loop
    v_ate := now() + make_interval(days => k);
    exit when privado.dias_uteis_entre(v_cal, now(), v_ate) >= v_dias;
  end loop;
  return v_ate;
end;
$$;
revoke execute on function privado.prazo_de_confirmacao(bigint) from public, anon, authenticated, service_role;

create or replace function privado.carimbar_resolucao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'resolvido' then
    update public.incidentes
       set confirmacao_prazo_em = privado.prazo_de_confirmacao(new.grupo_atribuido_id), resolvido_por_id = auth.uid()
     where id = new.id;
  elsif old.estado = 'resolvido' and new.estado = 'em_atendimento' then
    update public.incidentes
       set confirmacao_prazo_em = null, codigo_resolucao = null, notas_resolucao = null, resolvido_por_id = null
     where id = new.id;
  end if;
  return null;
end;
$$;
revoke execute on function privado.carimbar_resolucao() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_carimbar_resolucao on public.tarefas;
create trigger trg_tarefas_carimbar_resolucao after update of estado on public.tarefas
  for each row when (new.tipo = 'incidente' and new.estado is distinct from old.estado)
  execute function privado.carimbar_resolucao();

-- `resolver_problema` marca o INC sem grupo como pendente em vez de a
-- conferência adiada derrubar a chamada inteira.
create or replace function privado.motivo_incidente_pendente(p_incidente_id bigint) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when t.estado not in ('novo', 'em_atendimento', 'em_espera') then 'estado'
    when not privado.pode_atender_tarefa(t.id) then 'sem_permissao'
    when t.categoria_id is null then 'sem_categoria'
    when privado.filhas_abertas(t.id) > 0 then 'tarefas_abertas'
    when t.grupo_atribuido_id is null then 'falhou'
  end
    from public.tarefas t where t.id = p_incidente_id;
$$;
