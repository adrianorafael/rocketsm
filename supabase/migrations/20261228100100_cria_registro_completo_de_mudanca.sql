-- =====================================================================
-- Spec 0026 (RF-MU36, Emenda do G1, G0026-08): registro da mudança numa
-- transação só, pela TELA-117. Encadeia registrar_mudanca, salvar_mudanca,
-- os vínculos pedidos (relacionado com o INC, resolve com o PRB) e, na
-- emergencial com p_enviar, o avanço para aguardando_aprovacao com a
-- justificativa do conflito. security invoker: a RLS e as guardas de cada
-- etapa valem para quem chama; qualquer recusa desfaz tudo e volta com o
-- SQLSTATE da etapa (nenhum exception when others engolindo erro).
-- Antes de qualquer insert: a lista fechada das chaves de p_dados (22023)
-- e o grupo pedido, que a pessoa atende ou é gestora de mudanças (42501).
-- Provas 147, 148 e 166.
-- =====================================================================
create or replace function public.registrar_mudanca_completa(
  p_dados jsonb, p_enviar boolean default false, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_variante  text;
  v_grupo     bigint;
  v_resp      uuid;
  v_servico   bigint;
  v_modelo    bigint;
  v_reg       jsonb;
  v_id        bigint;
  v_versao    integer;
  v_campos    jsonb;
  v_conflito  text;
  v_alvo      bigint;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p_dados) as k (chave) where k.chave not in (
       'variante', 'titulo', 'descricao', 'grupo_id', 'responsavel_id', 'servico_id', 'modelo_id',
       'justificativa', 'plano_implementacao', 'plano_teste', 'plano_reversao', 'tempo_reversao_minutos',
       'justificativa_sem_teste', 'justificativa_emergencia', 'janela_inicio', 'janela_fim', 'respostas_risco',
       'servicos_afetados', 'justificativa_conflito', 'incidente', 'problema')) then
    raise exception 'chave fora da lista' using errcode = '22023';
  end if;
  begin
    v_variante := p_dados ->> 'variante';
    v_grupo := (p_dados ->> 'grupo_id')::bigint;
    v_resp := (p_dados ->> 'responsavel_id')::uuid;
    v_servico := (p_dados ->> 'servico_id')::bigint;
    v_modelo := (p_dados ->> 'modelo_id')::bigint;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'dados inválidos' using errcode = '22023';
  end;
  -- O grupo pedido: só quem atende mudança nele, ou o gestor de mudanças.
  if v_grupo is null
     or not ((v_grupo::text || ':mudanca') = any (privado.acessos_atribuidos('atender'))
             or privado.tem_papel('gestor_de_mudancas')) then
    raise exception 'grupo fora do alcance' using errcode = '42501';
  end if;
  if coalesce(p_enviar, false) and v_variante is distinct from 'emergencial' then
    raise exception 'só a emergencial é enviada no registro' using errcode = '22023';
  end if;
  v_reg := public.registrar_mudanca(v_variante, p_dados ->> 'titulo', p_dados ->> 'descricao', v_grupo, v_resp,
                                    v_servico, v_modelo, p_id_correlacao);
  v_id := (v_reg ->> 'id')::bigint;
  v_campos := p_dados - array['variante', 'titulo', 'descricao', 'grupo_id', 'responsavel_id', 'servico_id',
                              'modelo_id', 'justificativa_conflito', 'incidente', 'problema'];
  if v_campos <> '{}'::jsonb then
    select x.versao into v_versao from public.tarefas x where x.id = v_id;
    perform public.salvar_mudanca(v_id, v_versao, v_campos, p_id_correlacao);
  end if;
  -- Vínculos pelo número, com a RLS de quem chama: número que a pessoa não
  -- vê recebe a mesma recusa do inexistente.
  if p_dados ? 'incidente' then
    select x.id into v_alvo from public.tarefas x where x.numero = p_dados ->> 'incidente' and x.tipo = 'incidente';
    if not found then
      raise exception 'incidente não encontrado' using errcode = 'P0002';
    end if;
    insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (v_id, v_alvo, 'relacionado');
  end if;
  if p_dados ? 'problema' then
    select x.id into v_alvo from public.tarefas x where x.numero = p_dados ->> 'problema' and x.tipo = 'problema';
    if not found then
      raise exception 'problema não encontrado' using errcode = 'P0002';
    end if;
    insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (v_id, v_alvo, 'resolve');
  end if;
  if coalesce(p_enviar, false) then
    v_conflito := nullif(btrim(p_dados ->> 'justificativa_conflito'), '');
    select x.versao into v_versao from public.tarefas x where x.id = v_id;
    perform public.avancar_mudanca(v_id, v_versao, 'aguardando_aprovacao', null, v_conflito, null, null, p_id_correlacao);
  end if;
  return (select jsonb_build_object('id', x.id, 'numero', x.numero, 'estado', x.estado, 'versao', x.versao)
            from public.tarefas x where x.id = v_id);
end;
$$;
revoke execute on function public.registrar_mudanca_completa(jsonb, boolean, uuid) from public, anon, service_role;
grant execute on function public.registrar_mudanca_completa(jsonb, boolean, uuid) to authenticated;
