-- =====================================================================
-- Spec 0027 (RF-PB30; PEND-404 da 0026): registrar problema não copia
-- título, descrição nem serviço de incidente restrito, nunca copia a
-- categoria do incidente e recusa categoria restrita. Cópia de
-- public.registrar_problema (20261209100000), mesma assinatura (R10).
-- =====================================================================

create or replace function public.registrar_problema(
  p_titulo text, p_descricao text, p_impacto text, p_urgencia text, p_grupo_id bigint,
  p_servico_id bigint default null, p_categoria_id bigint default null, p_sistemas_afetados text default null,
  p_responsavel_id uuid default null, p_incidentes bigint[] default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id   bigint;
  v_inc  record;
  v_i    bigint;
  v_sensivel boolean;
  v_titulo text := nullif(btrim(p_titulo), '');
  v_descricao text := nullif(btrim(p_descricao), '');
  v_servico bigint := p_servico_id;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_incidentes is not null and cardinality(p_incidentes) not between 1 and 50 then
    raise exception 'de 1 a 50 incidentes' using errcode = '22023';
  end if;
  if p_responsavel_id is not null and not privado.pessoa_no_grupo(p_grupo_id, p_responsavel_id) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  if exists (select 1 from public.categorias_registro c where c.id = p_categoria_id and c.sensivel) then
    raise exception 'categoria restrita não vale em problema' using errcode = '22023';
  end if;
  select null::text as titulo, null::text as descricao, null::bigint as servico_id, false as sensivel
    into v_inc;
  if p_incidentes is not null then
    -- Pela RLS: incidente que a pessoa não vê é "não encontrado".
    foreach v_i in array p_incidentes loop
      if not exists (select 1 from public.tarefas t where t.id = v_i and t.tipo = 'incidente') then
        raise exception 'incidente não encontrado' using errcode = 'P0002';
      end if;
    end loop;
    select t.titulo, t.descricao, t.servico_id, t.sensivel into v_inc
      from public.tarefas t where t.id = p_incidentes[1];
  end if;
  -- O texto de incidente restrito não passa para o problema, e a categoria
  -- do incidente nunca passa (RN-200, divergência 17 da spec 0027).
  v_sensivel := coalesce(v_inc.sensivel, false);
  if not v_sensivel then
    v_titulo := coalesce(v_titulo, v_inc.titulo);
    v_descricao := coalesce(v_descricao, v_inc.descricao);
    v_servico := coalesce(v_servico, v_inc.servico_id);
  end if;
  if v_titulo is null then
    raise exception 'título obrigatório' using errcode = '22023';
  end if;
  insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
                              canal_abertura)
  values ('problema', 'novo', v_titulo, v_descricao, p_impacto, p_urgencia, auth.uid(), auth.uid(),
          p_grupo_id, p_responsavel_id, p_categoria_id, v_servico, p_sistemas_afetados, 'agente');
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  insert into public.problemas (id, origem_problema)
  values (v_id, case when p_incidentes is null then 'proativo' else 'reativo' end);
  if p_incidentes is not null then
    insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
    select distinct x, v_id, 'causado_por' from unnest(p_incidentes) x;
  end if;
  return (select jsonb_build_object('id', t.id, 'numero', t.numero, 'estado', t.estado, 'versao', t.versao)
            from public.tarefas t where t.id = v_id);
end;
$$;
