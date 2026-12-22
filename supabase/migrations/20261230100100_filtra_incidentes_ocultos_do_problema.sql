-- =====================================================================
-- Spec 0027 (RF-PB29; PEND-409 da 0026): o contexto e a resolução do
-- problema deixam de devolver id, número e estado de incidente que a
-- pessoa não vê. Cópias de 20261209100000, com a mesma assinatura e forma
-- de resposta (R10). A nota de sugestão continua indo a todo incidente
-- vinculado que ela não pode resolver.
-- =====================================================================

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
  if v.versao <> p_versao then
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

create or replace function public.contexto_de_problema(p_tarefa_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  p record;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or p_tarefa_id is null or not privado.pode_ler_interno(p_tarefa_id) then
    return null;
  end if;
  select x.* into t from public.tarefas x where x.id = p_tarefa_id and x.tipo = 'problema';
  if not found then
    return null;
  end if;
  select x.* into p from public.problemas x where x.id = p_tarefa_id;
  return jsonb_build_object(
    'id', t.id,
    'servico_preenchido', t.servico_id is not null,
    'causa_raiz_tamanho', char_length(coalesce(btrim(p.causa_raiz), '')),
    'contorno_preenchido', nullif(btrim(p.solucao_contorno), '') is not null,
    'solucao_definitiva_tamanho', char_length(coalesce(btrim(p.solucao_definitiva), '')),
    'justificativa_sem_mudanca', nullif(btrim(p.justificativa_sem_mudanca), '') is not null,
    'artigo_id', p.artigo_erro_conhecido_id,
    'artigo_estado', privado.artigo_erro_conhecido(t.id, p.artigo_erro_conhecido_id),
    'mudanca_resolveu', privado.mudanca_resolveu_problema(t.id),
    'ptask_abertas', privado.filhas_abertas(t.id),
    'dias_uteis_desde_resolucao', case when t.resolvido_em is not null then
        privado.dias_uteis_entre(privado.calendario_do_registro(t.id), t.resolvido_em, now()) end,
    'incidentes', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.id, 'numero', x.numero, 'estado', x.estado,
                                            'motivo_pendente', privado.motivo_incidente_pendente(x.id)) order by x.id)
          from public.tarefas x where x.id = any (privado.incidentes_do_problema(t.id))
        and privado.pode_ver_tarefa(x.id)), '[]'::jsonb)
  );
end;
$$;
