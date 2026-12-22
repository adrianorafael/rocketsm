-- =====================================================================
-- Spec 0026 (Emenda do G1, C2, G0026-02, saída a): cópias inteiras de
-- public.salvar_mudanca e public.contexto_de_mudanca (vigentes só em
-- 20261209100000) em que a chave conflitos traz só os ids das CHG que a
-- pessoa vê (privado.pode_ver_tarefa e, para o perfil isolado, só CHG de
-- lote). A forma continua number[] (R10: os esquemas estritos de
-- lib/dados/mudancas.ts não mudam). A guarda do avanço (gatilho de
-- 20261209100100) continua contando todas as CHG em conflito do mesmo
-- lote: o avanço sem a justificativa recusa também com conflito só oculto
-- (residual declarado, PEND-412). As Provas 167 e 168 tiram o filtro de
-- uma cópia cada.
-- =====================================================================

-- Editar (RF-P10): cópia de 20261209100000 com os conflitos filtrados.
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
  if v.versao <> p_versao then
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
revoke execute on function public.salvar_mudanca(bigint, integer, jsonb, uuid) from public, anon;
grant execute on function public.salvar_mudanca(bigint, integer, jsonb, uuid) to authenticated;

-- Sinais das guardas da CHG (RF-P26): cópia de 20261209100000 com os
-- conflitos filtrados.
create or replace function public.contexto_de_mudanca(p_tarefa_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  m record;
  c record;
  v_conjunto smallint;
  v_modelo record;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or p_tarefa_id is null or not privado.pode_ler_interno(p_tarefa_id) then
    return null;
  end if;
  select x.* into t from public.tarefas x where x.id = p_tarefa_id and x.tipo = 'mudanca';
  if not found then
    return null;
  end if;
  select x.* into m from public.mudancas x where x.id = p_tarefa_id;
  select x.nome, x.inicio, x.fim into c from public.congelamentos_mudanca x where x.id = privado.congelamento_da_mudanca(t.id);
  select max(a.conjunto) into v_conjunto from public.aprovacoes a where a.tarefa_id = t.id;
  select x.situacao, x.janela_maxima_minutos into v_modelo from public.modelos_mudanca x where x.id = m.modelo_id;
  return jsonb_build_object(
    'id', t.id,
    'variante', m.tipo_mudanca,
    'risco', m.risco,
    'pontuacao_risco', m.pontuacao_risco,
    'risco_elevado', m.risco_elevado,
    'campos_faltando', to_jsonb(privado.campos_faltando_mudanca(t.id)),
    'janela_inicio', m.janela_inicio,
    'janela_fim', m.janela_fim,
    'janela_aprovada', m.janela_aprovada_inicio is not distinct from m.janela_inicio
                       and m.janela_aprovada_fim is not distinct from m.janela_fim and m.janela_aprovada_inicio is not null,
    'modelo_situacao', v_modelo.situacao,
    'modelo_janela_maxima_minutos', v_modelo.janela_maxima_minutos,
    'conflitos', to_jsonb(array(
      select cf.id from unnest(privado.conflitos_mudanca(t.id)) as cf (id)
     where privado.pode_ver_tarefa(cf.id)
       and (not privado.perfil_demo_isolado() or privado.tarefa_do_lote(cf.id))
     order by cf.id)),
    'justificativa_conflito', nullif(btrim(m.justificativa_conflito), '') is not null,
    'congelamento', case when c.nome is null then null
                         else jsonb_build_object('nome', c.nome, 'inicio', c.inicio, 'fim', c.fim) end,
    'excecao_congelamento', m.excecao_congelamento is not null,
    'dias_uteis_ate_janela', case when m.janela_inicio is not null then
        privado.dias_uteis_entre(privado.calendario_do_registro(t.id), now(), m.janela_inicio) end,
    'justificativa_fora_do_prazo', nullif(btrim(m.justificativa_fora_do_prazo), '') is not null,
    'ctask_planejamento_abertas', privado.ctask_abertas(t.id, array['planejamento']),
    'ctask_implementacao_abertas', privado.ctask_abertas(t.id, array['implementacao', 'teste']),
    'ctask_abertas', privado.ctask_abertas(t.id, null),
    'aprovacoes_pendentes', (select count(*) from public.aprovacoes a
                              where a.tarefa_id = t.id and a.conjunto = v_conjunto and a.estado = 'pendente'),
    'aprovacao_concluida', privado.aprovacao_mudanca_concluida(t.id),
    'resultado', m.resultado,
    'licoes_tamanho', char_length(coalesce(btrim(m.licoes), '')),
    'revisao_preenchida', m.revisao_pos_implementacao is not null,
    'incidentes_causados', (select count(*) from public.vinculos_tarefas v join public.tarefas i on i.id = v.origem_id
                             where v.destino_id = t.id and v.tipo = 'causado_por' and i.tipo = 'incidente')
  );
end;
$$;
revoke execute on function public.contexto_de_mudanca(bigint) from public, anon;
grant execute on function public.contexto_de_mudanca(bigint) to authenticated;
