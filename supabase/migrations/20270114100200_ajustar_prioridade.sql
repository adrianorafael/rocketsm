-- ---------------------------------------------------------------------
-- 20270114100200_ajustar_prioridade.sql
-- Spec 0024, seção 17, entrega B2 (RF-IN23, TELA-119): o coordenador do
-- grupo ajusta a prioridade fora da matriz, com motivo, e volta à
-- calculada; quem atende muda impacto e urgência sem perder o piso nem o
-- ajuste. O nome do arquivo segue a ordem do repositório, não o da emenda
-- (20270104100300), que ficaria antes das migrações já aplicadas.
--
-- `privado.travar_incidente_de_acao` concentra a parte comum das funções
-- de ação da B2 (permissão antes e depois da trava, lote, tipo), na ordem
-- da 17.2. Cada função repete a guarda de sessão, o papel, a versão e o
-- estado, que as Provas 258, 269 e 334 trocam.
--
-- As linhas de forma fixa das provas (AGENTS.md) não se repetem neste
-- cabeçalho. R10: só funções e gatilhos novos; o `PATCH` da prioridade de
-- um registro ajustado passa a ser recusado (o código anterior não o faz).
-- ---------------------------------------------------------------------

create or replace function privado.travar_incidente_de_acao(p_tarefa_id bigint) returns public.tarefas
language plpgsql security definer set search_path = ''
as $$
declare
  v public.tarefas;
begin
  if not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  select * into v from public.tarefas t where t.id = p_tarefa_id for no key update;
  if not found or not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.tipo <> 'incidente' then
    raise exception 'só incidente' using errcode = '22023';
  end if;
  return v;
end;
$$;
revoke execute on function privado.travar_incidente_de_acao(bigint) from public, anon, authenticated, service_role;

-- O evento da mudança de prioridade, sem o motivo (que fica na coluna redigível).
create or replace function privado.registrar_prioridade_alterada(p_tarefa public.tarefas, p_para text, p_ajuste boolean)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
  values (p_tarefa.id, auth.uid(), 'prioridade_alterada', 'interna',
          case when p_ajuste then 'Prioridade ajustada de ' || p_tarefa.prioridade || ' para ' || p_para
               else 'Prioridade alterada de ' || p_tarefa.prioridade || ' para ' || p_para end,
          jsonb_build_object('de', p_tarefa.prioridade, 'para', p_para, 'ajuste', p_ajuste),
          p_tarefa.lote_demo_id);
$$;
revoke execute on function privado.registrar_prioridade_alterada(public.tarefas, text, boolean)
  from public, anon, authenticated, service_role;

create or replace function privado.resposta_da_prioridade(p_tarefa_id bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', t.id, 'versao', t.versao, 'prioridade', t.prioridade,
                            'calculada', privado.prioridade_matriz(coalesce(t.impacto, 'baixo'), coalesce(t.urgencia, 'media')))
    from public.tarefas t where t.id = p_tarefa_id;
$$;
revoke execute on function privado.resposta_da_prioridade(bigint) from public, anon, authenticated, service_role;

create or replace function public.ajustar_prioridade(p_tarefa_id bigint, p_versao integer, p_prioridade text,
                                                     p_motivo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.tarefas;
  v_matriz text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_prioridade is null or p_prioridade not in ('P1', 'P2', 'P3', 'P4')
     or char_length(btrim(coalesce(p_motivo, ''))) not between 10 and 500 then
    raise exception 'entrada inválida' using errcode = '22023';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  v := privado.travar_incidente_de_acao(p_tarefa_id);
  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- prioridade
    raise exception 'só o coordenador ajusta a prioridade' using errcode = '42501';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado
    raise exception 'estado não permite' using errcode = '23514';
  end if;
  v_matriz := privado.prioridade_matriz(coalesce(v.impacto, 'baixo'), coalesce(v.urgencia, 'media'));
  if p_prioridade = v_matriz or (v.prioridade_ajustada and p_prioridade = v.prioridade) then
    raise exception 'nada a ajustar' using errcode = '22023';
  end if;
  perform set_config('feedsm.ajuste_prioridade', '1', true);
  update public.tarefas set prioridade = p_prioridade, prioridade_ajustada = true,
         motivo_ajuste_prioridade = btrim(p_motivo)
   where id = v.id;
  update public.tarefas set piso_de_prioridade = null where id = v.id;
  perform set_config('feedsm.ajuste_prioridade', '', true);
  perform privado.registrar_prioridade_alterada(v, p_prioridade, true);
  return privado.resposta_da_prioridade(v.id);
end;
$$;
revoke execute on function public.ajustar_prioridade(bigint, integer, text, text, uuid) from public, anon, service_role;
grant execute on function public.ajustar_prioridade(bigint, integer, text, text, uuid) to authenticated;

create or replace function public.voltar_prioridade_calculada(p_tarefa_id bigint, p_versao integer,
                                                              p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.tarefas;
  v_matriz text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  v := privado.travar_incidente_de_acao(p_tarefa_id);
  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- prioridade
    raise exception 'só o coordenador ajusta a prioridade' using errcode = '42501';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado
    raise exception 'estado não permite' using errcode = '23514';
  end if;
  if not v.prioridade_ajustada then
    raise exception 'prioridade não ajustada' using errcode = '22023';
  end if;
  v_matriz := privado.prioridade_matriz(coalesce(v.impacto, 'baixo'), coalesce(v.urgencia, 'media'));
  perform set_config('feedsm.ajuste_prioridade', '1', true);
  update public.tarefas set prioridade = v_matriz, prioridade_ajustada = false, motivo_ajuste_prioridade = null
   where id = v.id;
  update public.tarefas set piso_de_prioridade = null where id = v.id;
  perform set_config('feedsm.ajuste_prioridade', '', true);
  perform privado.registrar_prioridade_alterada(v, v_matriz, false);
  return privado.resposta_da_prioridade(v.id);
end;
$$;
revoke execute on function public.voltar_prioridade_calculada(bigint, integer, uuid) from public, anon, service_role;
grant execute on function public.voltar_prioridade_calculada(bigint, integer, uuid) to authenticated;

create or replace function public.alterar_impacto_e_urgencia(p_tarefa_id bigint, p_versao integer, p_impacto text,
                                                            p_urgencia text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.tarefas;
  v_matriz text;
  v_nova text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_impacto is null or p_impacto not in ('alto', 'medio', 'baixo')
     or p_urgencia is null or p_urgencia not in ('alta', 'media', 'baixa') then
    raise exception 'entrada inválida' using errcode = '22023';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  v := privado.travar_incidente_de_acao(p_tarefa_id);
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado
    raise exception 'estado não permite' using errcode = '23514';
  end if;
  if v.impacto is not distinct from p_impacto and v.urgencia is not distinct from p_urgencia then
    raise exception 'nada mudou' using errcode = '22023';
  end if;
  v_matriz := privado.prioridade_matriz(p_impacto, p_urgencia);
  if v.prioridade_ajustada then
    v_nova := v.prioridade;
  else
    v_nova := least(v_matriz, coalesce(v.piso_de_prioridade, v_matriz)); -- piso
  end if;
  update public.tarefas set impacto = p_impacto, urgencia = p_urgencia, prioridade = v_nova where id = v.id;
  update public.tarefas set piso_de_prioridade = v.piso_de_prioridade where id = v.id; -- repõe o piso
  if v_nova is distinct from v.prioridade then
    perform privado.registrar_prioridade_alterada(v, v_nova, false);
  end if;
  return privado.resposta_da_prioridade(v.id);
end;
$$;
revoke execute on function public.alterar_impacto_e_urgencia(bigint, integer, text, text, uuid) from public, anon, service_role;
grant execute on function public.alterar_impacto_e_urgencia(bigint, integer, text, text, uuid) to authenticated;

-- (a) Pela sessão, a prioridade de um registro ajustado só muda pela função.
create or replace function privado.guardar_prioridade_ajustada() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.prioridade is distinct from old.prioridade then
    raise exception 'prioridade ajustada só muda pela função' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_prioridade_ajustada() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_prioridade_ajustada on public.tarefas;
create trigger trg_tarefas_prioridade_ajustada before update of prioridade on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente' and old.prioridade_ajustada)
  execute function privado.guardar_prioridade_ajustada();

-- (b) Fora da sessão e sem a marca das funções de ajuste (SLA, correlação,
-- dono), a prioridade que muda num registro ajustado apaga a marca e o motivo.
create or replace function privado.soltar_ajuste_de_prioridade() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('feedsm.ajuste_prioridade', true), '') <> '1' then
    new.prioridade_ajustada := false; new.motivo_ajuste_prioridade := null; -- fora da sessão
  end if;
  return new;
end;
$$;
revoke execute on function privado.soltar_ajuste_de_prioridade() from public, anon, authenticated, service_role;
drop trigger if exists trg_tarefas_soltar_ajuste on public.tarefas;
create trigger trg_tarefas_soltar_ajuste before update of prioridade on public.tarefas
  for each row when (current_user <> 'authenticated' and new.tipo = 'incidente' and old.prioridade_ajustada
                     and new.prioridade is distinct from old.prioridade)
  execute function privado.soltar_ajuste_de_prioridade();
