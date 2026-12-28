-- ---------------------------------------------------------------------
-- 20270114100400_tratar_incidente_grave.sql
-- Spec 0024, seção 17, entrega B2 (RF-IN25, TELA-122; D-B4, D-B12):
-- incidente grave só pela declaração do coordenador do grupo, em P1 ou
-- P2, com motivo; a justificativa "sem análise de causa" deixa resolver o
-- grave sem problema vinculado. P1 não nasce grave. A emenda chama este
-- arquivo de 20270104100500; o nome segue a ordem do repositório.
--
-- `privado.guardar_resolucao` é recopiada de 20261229100100 com uma linha
-- mudada (a do grave). As Provas 176 e 177 sabotam as duas cópias. Linhas
-- de forma fixa das provas: AGENTS.md (não se repetem aqui).
--
-- R10: coluna nova com padrão; o código anterior só lê `incidente_grave`.
-- O `update` direto de `incidente_grave` pelo coordenador passa a ser
-- recusado (o código anterior não o faz).
-- ---------------------------------------------------------------------

alter table public.incidentes add column if not exists sem_analise_de_causa boolean not null default false;

-- A gravidade e a justificativa só mudam pelas funções, também para o coordenador.
create or replace function privado.guardar_grave_pela_funcao() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_grave boolean := false;
  v_sem boolean := false;
begin
  if tg_op = 'UPDATE' then
    v_grave := old.incidente_grave;
    v_sem := old.sem_analise_de_causa;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    if new.incidente_grave is distinct from v_grave then
      raise exception 'gravidade só pela função' using errcode = '42501';
    end if;
    if new.sem_analise_de_causa is distinct from v_sem then
      raise exception 'justificativa só pela função' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_grave_pela_funcao() from public, anon, authenticated, service_role;
drop trigger if exists trg_incidentes_grave_pela_funcao on public.incidentes;
create trigger trg_incidentes_grave_pela_funcao before insert or update on public.incidentes
  for each row when (current_user = 'authenticated') execute function privado.guardar_grave_pela_funcao();

create or replace function public.definir_incidente_grave(p_tarefa_id bigint, p_versao integer, p_grave boolean,
                                                          p_motivo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v public.tarefas;
  i public.incidentes;
  v_destinos uuid[];
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_grave is null or char_length(btrim(coalesce(p_motivo, ''))) not between 10 and 500 then
    raise exception 'entrada inválida' using errcode = '22023';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  v := privado.travar_incidente_de_acao(p_tarefa_id);
  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- grave
    raise exception 'só o coordenador do grupo' using errcode = '42501';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado
    raise exception 'estado não permite' using errcode = '23514';
  end if;
  select * into i from public.incidentes x where x.id = v.id;
  if i.incidente_grave = p_grave then -- mesmo valor
    raise exception 'nada mudou' using errcode = '22023';
  end if;
  if p_grave and v.prioridade not in ('P1', 'P2') then -- faixa para declarar
    raise exception 'grave só em P1 ou P2' using errcode = '23514';
  end if;
  if not p_grave and v.prioridade = 'P1' then -- faixa para retirar
    raise exception 'P1 não deixa de ser grave' using errcode = '23514';
  end if;
  update public.incidentes
     set incidente_grave = p_grave, sem_analise_de_causa = p_grave and sem_analise_de_causa
   where id = v.id;
  insert into public.notas_privadas (tarefa_id, autor_id, corpo, lote_demo_id)
  values (v.id, v_uid,
          case when p_grave then 'Incidente grave declarado: ' else 'Incidente grave retirado: ' end || btrim(p_motivo),
          v.lote_demo_id);
  if p_grave then
    if v.responsavel_id is null then
      update public.tarefas set responsavel_id = v_uid where id = v.id;
    end if;
    select coalesce(array_agg(distinct p.id), '{}') into v_destinos
      from (select m.usuario_id as id from public.membros_grupo m
             where m.grupo_id = v.grupo_atribuido_id and m.eh_coordenador
            union
            select m.usuario_id from public.servicos s join public.membros_grupo m on m.grupo_id = s.grupo_suporte_id
             where s.id = v.servico_id and m.eh_coordenador
            union
            select pu.usuario_id from public.papeis_usuario pu where pu.papel = 'administrador') x
      join public.perfis p on p.id = x.id
     where p.ativo and p.anonimizado_em is null
       and p.lote_demo_id is not distinct from v.lote_demo_id -- grave: lote
    ;
    perform privado.avisar_pessoas_com_tipo(v_destinos, v.numero || ' foi declarado incidente grave',
                                            'Acompanhe o atendimento deste incidente grave.', 'incidente.grave');
  end if;
  return jsonb_build_object('id', v.id, 'versao', (select t.versao from public.tarefas t where t.id = v.id),
                            'incidente_grave', p_grave);
end;
$$;
revoke execute on function public.definir_incidente_grave(bigint, integer, boolean, text, uuid) from public, anon, service_role;
grant execute on function public.definir_incidente_grave(bigint, integer, boolean, text, uuid) to authenticated;

create or replace function public.justificar_sem_analise_de_causa(p_tarefa_id bigint, p_versao integer,
                                                                  p_justificativa text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.tarefas;
  i public.incidentes;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_justificativa, ''))) not between 20 and 1000 then
    raise exception 'entrada inválida' using errcode = '22023';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  v := privado.travar_incidente_de_acao(p_tarefa_id);
  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- grave
    raise exception 'só o coordenador do grupo' using errcode = '42501';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado
    raise exception 'estado não permite' using errcode = '23514';
  end if;
  select * into i from public.incidentes x where x.id = v.id;
  if not i.incidente_grave then
    raise exception 'só incidente grave' using errcode = '23514';
  end if;
  if i.sem_analise_de_causa then
    raise exception 'já justificado' using errcode = '22023';
  end if;
  update public.incidentes set sem_analise_de_causa = true where id = v.id;
  insert into public.notas_privadas (tarefa_id, autor_id, corpo, lote_demo_id)
  values (v.id, auth.uid(), 'Sem análise de causa: ' || btrim(p_justificativa), v.lote_demo_id);
  return jsonb_build_object('id', v.id, 'versao', (select t.versao from public.tarefas t where t.id = v.id));
end;
$$;
revoke execute on function public.justificar_sem_analise_de_causa(bigint, integer, text, uuid) from public, anon, service_role;
grant execute on function public.justificar_sem_analise_de_causa(bigint, integer, text, uuid) to authenticated;

-- A reabertura volta a exigir o problema ou uma justificativa nova.
create or replace function privado.zerar_sem_analise_na_reabertura() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce((select i.sem_analise_de_causa from public.incidentes i where i.id = new.id), false) then
    update public.incidentes set sem_analise_de_causa = false where id = new.id; -- reabertura
  end if;
  return null;
end;
$$;
revoke execute on function privado.zerar_sem_analise_na_reabertura() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_zerar_sem_analise on public.tarefas;
create trigger trg_tarefas_zerar_sem_analise after update of estado on public.tarefas
  for each row when (new.tipo = 'incidente' and old.estado = 'resolvido' and new.estado = 'em_atendimento')
  execute function privado.zerar_sem_analise_na_reabertura();

-- Cópia de 20261229100100 com a justificativa na linha do grave.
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
  if i.incidente_grave and not i.sem_analise_de_causa and not exists (
       select 1 from public.vinculos_tarefas v join public.tarefas p on p.id = v.destino_id
        where v.origem_id = t.id and v.tipo = 'causado_por' and p.tipo = 'problema') then
    raise exception 'incidente grave sem problema' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_resolucao() from public, anon, authenticated, service_role;
