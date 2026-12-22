-- =====================================================================
-- PEND-596 (R0311-04): versão nula não pula mais a conferência de
-- concorrência nas RPCs das specs 0009 e 0027. `versao <> null` dá nulo, o
-- `if` não entrava e a gravação seguia sem conferir (só pela Data API: o
-- código sempre manda a versão). Cópias das versões vigentes, trocando só
-- `<>` por `is distinct from`; privado.travar_registro cobre as demais RPCs
-- de mudança. Os grants ficam como estavam (create or replace). R10: nenhuma
-- assinatura muda. Idempotente.
-- =====================================================================

create or replace function privado.travar_registro(p_tarefa_id bigint, p_tipo text, p_versao integer) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select t.tipo, t.estado, t.versao into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> p_tipo or not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  return v.estado;
end;
$$;

create or replace function public.registrar_analise_problema(
  p_tarefa_id bigint, p_versao integer, p_causa_raiz text default null, p_metodo text default null,
  p_contorno text default null, p_solucao_definitiva text default null, p_justificativa_sem_mudanca text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  update public.problemas
     set causa_raiz = case when p_causa_raiz is null then causa_raiz else nullif(btrim(p_causa_raiz), '') end,
         metodo_analise = case when p_metodo is null then metodo_analise else nullif(p_metodo, '') end,
         solucao_contorno = case when p_contorno is null then solucao_contorno else nullif(btrim(p_contorno), '') end,
         solucao_definitiva = case when p_solucao_definitiva is null then solucao_definitiva
                                   else nullif(btrim(p_solucao_definitiva), '') end,
         justificativa_sem_mudanca = case when p_justificativa_sem_mudanca is null then justificativa_sem_mudanca
                                          else nullif(btrim(p_justificativa_sem_mudanca), '') end
   where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v.estado, 'versao', p_versao + 1);
end;
$$;

create or replace function public.vincular_erro_conhecido(
  p_tarefa_id bigint, p_versao integer, p_artigo_id bigint, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if privado.artigo_erro_conhecido(p_tarefa_id, p_artigo_id) is null then
    raise exception 'artigo não é o erro conhecido deste problema' using errcode = '22023';
  end if;
  update public.problemas set artigo_erro_conhecido_id = p_artigo_id where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v.estado, 'versao', p_versao + 1);
end;
$$;

create or replace function public.resolver_problema(
  p_tarefa_id bigint, p_versao integer, p_solucao text, p_justificativa_sem_mudanca text default null,
  p_incidentes bigint[] default null, p_texto text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v           record;
  v_vinculados bigint[];
  v_i         bigint;
  v_motivo    text;
  v_versao    integer;
  v_resolvidos jsonb := '[]'::jsonb;
  v_pendentes  jsonb := '[]'::jsonb;
  v_texto     text := coalesce(nullif(btrim(p_texto), ''),
    'O problema que causava este incidente foi corrigido. Se ainda tiver dificuldade, clique em Não foi resolvido.');
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if char_length(v_texto) not between 20 and 5000 then
    raise exception 'texto da resolução dos incidentes inválido' using errcode = '22023';
  end if;
  update public.problemas
     set solucao_definitiva = coalesce(nullif(btrim(p_solucao), ''), solucao_definitiva),
         justificativa_sem_mudanca = coalesce(nullif(btrim(p_justificativa_sem_mudanca), ''), justificativa_sem_mudanca)
   where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  update public.tarefas set estado = 'resolvido', motivo_espera = null where id = p_tarefa_id;
  v_vinculados := privado.incidentes_do_problema(p_tarefa_id);
  -- A sugestão vale para todos os vinculados, com ou sem lista, e o id do
  -- que a pessoa não vê não volta.
  foreach v_i in array v_vinculados loop
    if privado.motivo_incidente_pendente(v_i) = 'sem_permissao' then
      perform privado.sugerir_resolucao_incidente(v_i, p_tarefa_id);
    end if;
  end loop;
  foreach v_i in array coalesce(p_incidentes, v_vinculados) loop
    -- O oculto pedido pelo id responde como o não vinculado; na lista
    -- implícita, não aparece.
    if not privado.pode_ver_tarefa(v_i) then
      if p_incidentes is not null then
        v_pendentes := v_pendentes || jsonb_build_object('id', v_i, 'motivo', 'nao_vinculado');
      end if;
      continue;
    end if;
    if not (v_i = any (v_vinculados)) then
      v_pendentes := v_pendentes || jsonb_build_object('id', v_i, 'motivo', 'nao_vinculado');
      continue;
    end if;
    v_motivo := privado.motivo_incidente_pendente(v_i);
    if v_motivo is null then
      begin
        select t.versao into v_versao from public.tarefas t where t.id = v_i;
        perform public.resolver_incidente(v_i, v_versao, 'resolvido_definitivo', v_texto, p_id_correlacao);
        v_resolvidos := v_resolvidos || to_jsonb(v_i);
      exception when others then
        v_pendentes := v_pendentes || jsonb_build_object('id', v_i, 'motivo', 'falhou');
      end;
    else
      if v_motivo <> 'estado' then
        v_pendentes := v_pendentes || jsonb_build_object('id', v_i, 'motivo', v_motivo);
      end if;
    end if;
  end loop;
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'resolvido', 'versao', p_versao + 1,
                            'resolvidos', v_resolvidos, 'pendentes', v_pendentes);
end;
$$;

create or replace function public.fechar_problema(
  p_tarefa_id bigint, p_versao integer, p_justificativa text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if nullif(btrim(p_justificativa), '') is not null then
    update public.problemas set justificativa_fechamento = btrim(p_justificativa) where id = p_tarefa_id;
  end if;
  update public.tarefas set estado = 'fechado' where id = p_tarefa_id;
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'fechado', 'versao', p_versao + 1);
end;
$$;

create or replace function public.salvar_mudanca(
  p_tarefa_id bigint, p_versao integer, p_campos jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v       record;
  v_ini   timestamptz;
  v_fim   timestamptz;
  v_serv  bigint[];
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'mudanca' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'campos inválidos' using errcode = '22023';
  end if;
  begin
    v_ini := (p_campos ->> 'janela_inicio')::timestamptz;
    v_fim := (p_campos ->> 'janela_fim')::timestamptz;
    v_serv := case when p_campos ? 'servicos_afetados'
                   then (select coalesce(array_agg(x::bigint), '{}') from jsonb_array_elements_text(p_campos -> 'servicos_afetados') x)
              end;
  exception when others then
    raise exception 'campos inválidos' using errcode = '22023';
  end;
  update public.mudancas m
     set justificativa = case when p_campos ? 'justificativa' then nullif(btrim(p_campos ->> 'justificativa'), '') else m.justificativa end,
         plano_implementacao = case when p_campos ? 'plano_implementacao' then nullif(btrim(p_campos ->> 'plano_implementacao'), '') else m.plano_implementacao end,
         plano_teste = case when p_campos ? 'plano_teste' then nullif(btrim(p_campos ->> 'plano_teste'), '') else m.plano_teste end,
         plano_reversao = case when p_campos ? 'plano_reversao' then nullif(btrim(p_campos ->> 'plano_reversao'), '') else m.plano_reversao end,
         tempo_reversao_minutos = case when p_campos ? 'tempo_reversao_minutos' then (p_campos ->> 'tempo_reversao_minutos')::integer else m.tempo_reversao_minutos end,
         justificativa_sem_teste = case when p_campos ? 'justificativa_sem_teste' then nullif(btrim(p_campos ->> 'justificativa_sem_teste'), '') else m.justificativa_sem_teste end,
         justificativa_emergencia = case when p_campos ? 'justificativa_emergencia' then nullif(btrim(p_campos ->> 'justificativa_emergencia'), '') else m.justificativa_emergencia end,
         janela_inicio = case when p_campos ? 'janela_inicio' then v_ini else m.janela_inicio end,
         janela_fim = case when p_campos ? 'janela_fim' then v_fim else m.janela_fim end,
         respostas_risco = case when p_campos ? 'respostas_risco' then p_campos -> 'respostas_risco' else m.respostas_risco end
   where m.id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if v_serv is not null then
    if cardinality(v_serv) > 20 then
      raise exception 'até 20 serviços afetados' using errcode = '22023';
    end if;
    delete from public.servicos_mudanca sm where sm.mudanca_id = p_tarefa_id and not (sm.servico_id = any (v_serv));
    insert into public.servicos_mudanca (mudanca_id, servico_id)
    select p_tarefa_id, x from unnest(v_serv) x on conflict do nothing;
  end if;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v.estado, 'versao', p_versao + 1,
                            'conflitos', to_jsonb(array(
                              select cf.id from unnest(privado.conflitos_mudanca(p_tarefa_id)) as cf (id)
     where privado.pode_ver_tarefa(cf.id)
       and (not privado.perfil_demo_isolado() or privado.tarefa_do_lote(cf.id))
     order by cf.id)));
end;
$$;

create or replace function public.avancar_mudanca(
  p_tarefa_id bigint, p_versao integer, p_para text, p_nota text default null,
  p_justificativa_conflito text default null, p_justificativa_fora_do_prazo text default null,
  p_justificativa_inicio text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'mudanca' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if coalesce(p_justificativa_conflito, p_justificativa_fora_do_prazo, p_justificativa_inicio) is not null then
    update public.mudancas m
       set justificativa_conflito = coalesce(nullif(btrim(p_justificativa_conflito), ''), m.justificativa_conflito),
           justificativa_fora_do_prazo = coalesce(nullif(btrim(p_justificativa_fora_do_prazo), ''), m.justificativa_fora_do_prazo),
           justificativa_inicio = coalesce(nullif(btrim(p_justificativa_inicio), ''), m.justificativa_inicio)
     where m.id = p_tarefa_id;
  end if;
  update public.tarefas set estado = p_para where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if nullif(btrim(p_nota), '') is not null then
    insert into public.notas_privadas (tarefa_id, corpo) values (p_tarefa_id, btrim(p_nota));
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', p_para, 'versao', p_versao + 1);
end;
$$;

create or replace function public.reprogramar_mudanca(
  p_tarefa_id bigint, p_versao integer, p_inicio timestamptz, p_fim timestamptz,
  p_justificativa_conflito text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
  v_estado text;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado, m.tipo_mudanca into v
    from public.tarefas t join public.mudancas m on m.id = t.id where t.id = p_tarefa_id for update of t;
  if not found or v.tipo <> 'mudanca' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado <> 'agendada' then
    raise exception 'só a mudança agendada se reprograma' using errcode = '23514';
  end if;
  update public.mudancas m
     set janela_inicio = p_inicio, janela_fim = p_fim,
         justificativa_conflito = coalesce(nullif(btrim(p_justificativa_conflito), ''), m.justificativa_conflito)
   where m.id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if v.tipo_mudanca = 'padrao' then
    perform privado.tocar_registro(p_tarefa_id);
    v_estado := 'agendada';
  else
    update public.tarefas set estado = 'aguardando_aprovacao' where id = p_tarefa_id;
    v_estado := 'aguardando_aprovacao';
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1);
end;
$$;
