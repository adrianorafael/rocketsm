-- =====================================================================
-- Spec 0023 (console do atendimento), RF-Q24, RF-Q25 e a emenda do G1:
-- assumir pela sessão web e classificar o incidente.
--
-- As duas são `security invoker`, no modelo de `atribuir_registro`
-- (20261205150100): `for update` na linha, o grant de update por coluna
-- de `tarefas` (que já cobre `responsavel_id`, `estado`, `titulo`,
-- `descricao`, `categoria_id`, `servico_id` e `sistemas_afetados`) e a RLS
-- `tarefas_update` decidindo quem grava. Os efeitos saem pelos gatilhos de
-- `public.tarefas` que já existem (a aresta da transição, o evento, o
-- relógio e a trilha). Revogadas de public, anon e service_role.
--
-- assumir_registro (RF-202, RN-010 parcial, G0023-03 e G0023-07): só
-- quem é membro do grupo atribuído; registro sem grupo, 22023; encerrado,
-- 23514; já com responsável, devolve sem alterar (a tomada com
-- confirmação e aviso é da 0024, PEND-382 proposta). A corrida decide pelo
-- `for update`: vale o primeiro (ATD06).
--
-- classificar_registro (G0023-01 e G0023-09): só incidente; versão
-- conferida (40001); encerrado, 23514; nulo apaga, salvo o título;
-- categoria e serviço ativos e do tipo; categoria sensível recusada com
-- 22023 (a reclassificação sensível é da PEND-379 proposta).
--
-- As linhas que as Provas 104 a 106, 115 e 116 trocam têm forma fixa
-- (AGENTS.md); este cabeçalho não as repete.
-- =====================================================================

create or replace function public.assumir_registro(p_tarefa_id bigint, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security invoker set search_path = '' -- assumir_registro
as $$
declare
  v_uid uuid := auth.uid();
  v record;
  v_estado text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.id, t.numero, t.tipo, t.estado, t.versao, t.grupo_atribuido_id, t.responsavel_id into v
    from public.tarefas t
   where t.id = p_tarefa_id for update; -- assumir_registro
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'sem permissão para assumir' using errcode = '42501';
  end if;
  if privado.estado_terminal(v.tipo, v.estado) then
    raise exception 'registro encerrado' using errcode = '23514';
  end if;
  if v.grupo_atribuido_id is null then
    raise exception 'registro sem grupo' using errcode = '22023';
  end if;
  if not privado.pessoa_no_grupo(v.grupo_atribuido_id, auth.uid()) then
    raise exception 'só quem é do grupo assume' using errcode = '42501';
  end if;
  if v.responsavel_id = v_uid then
    return jsonb_build_object('resultado', 'ja_responsavel', 'id', v.id, 'numero', v.numero, 'versao', v.versao);
  end if;
  if v.responsavel_id is not null then -- assumir_registro
    return jsonb_build_object('resultado', 'ja_assumido', 'id', v.id, 'numero', v.numero, 'versao', v.versao,
                              'responsavel_id', v.responsavel_id,
                              'responsavel_nome', (select p.nome from public.perfis p where p.id = v.responsavel_id));
  end if;
  -- RF-081: só os tipos com a aresta para `em_atendimento` (problema e
  -- mudança têm fluxo próprio e ficam no estado em que estão).
  v_estado := case
    when (v.tipo = 'incidente' and v.estado = 'novo')
      or (v.tipo = 'item_requisicao' and v.estado = 'aberto')
      or (v.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') and v.estado = 'aberta')
    then 'em_atendimento' else v.estado end;
  update public.tarefas set responsavel_id = v_uid, estado = v_estado where id = p_tarefa_id;
  return jsonb_build_object('resultado', 'assumido', 'id', v.id, 'numero', v.numero, 'versao', v.versao + 1,
                            'estado', v_estado);
end;
$$;
revoke execute on function public.assumir_registro(bigint, uuid) from public, anon, service_role;
grant execute on function public.assumir_registro(bigint, uuid) to authenticated;

create or replace function public.classificar_registro(
  p_tarefa_id bigint,
  p_versao integer,
  p_titulo text,
  p_descricao text,
  p_categoria_id bigint,
  p_servico_id bigint,
  p_sistemas_afetados text,
  p_id_correlacao uuid default null
) returns jsonb
language plpgsql volatile security invoker set search_path = '' -- classificar_registro
as $$
declare
  v record;
  v_categoria record;
  v_titulo text := nullif(btrim(p_titulo), '');
  v_descricao text := nullif(btrim(p_descricao), '');
  v_sistemas text := nullif(btrim(p_sistemas_afetados), '');
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.id, t.tipo, t.estado, t.versao, t.titulo, t.descricao, t.categoria_id, t.servico_id, t.sistemas_afetados into v
    from public.tarefas t
   where t.id = p_tarefa_id for update;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.tipo <> 'incidente' then
    raise exception 'só incidente nesta versão' using errcode = '22023';
  end if;
  if v.versao <> p_versao then -- classificar_registro
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if privado.estado_terminal(v.tipo, v.estado) then
    raise exception 'registro encerrado' using errcode = '23514';
  end if;
  if v_titulo is null or char_length(v_titulo) > 200 then
    raise exception 'título obrigatório, até 200 caracteres' using errcode = '22023';
  end if;
  if char_length(coalesce(v_descricao, '')) > 20000 or char_length(coalesce(v_sistemas, '')) > 500 then
    raise exception 'texto longo demais' using errcode = '22023';
  end if;
  -- Categoria e serviço só se conferem quando mudam: o incidente que já tem
  -- uma categoria desativada continua editável no título.
  if p_categoria_id is not null and p_categoria_id is distinct from v.categoria_id then
    select c.id, c.sensivel into v_categoria
      from public.categorias_registro c
     where c.id = p_categoria_id and c.tipo = v.tipo and c.ativo;
    if not found then
      raise exception 'categoria inválida' using errcode = '22023';
    end if;
    if v_categoria.sensivel then
      raise exception 'categoria sensível' using errcode = '22023';
    end if;
  end if;
  if p_servico_id is not null and p_servico_id is distinct from v.servico_id
     and not exists (select 1 from public.servicos s where s.id = p_servico_id and s.ativo) then
    raise exception 'serviço inválido' using errcode = '22023';
  end if;
  if v_titulo = v.titulo and v_descricao is not distinct from v.descricao
     and p_categoria_id is not distinct from v.categoria_id and p_servico_id is not distinct from v.servico_id
     and v_sistemas is not distinct from v.sistemas_afetados then
    raise exception 'nada mudou' using errcode = '22023';
  end if;
  update public.tarefas
     set titulo = v_titulo, descricao = v_descricao, categoria_id = p_categoria_id,
         servico_id = p_servico_id, sistemas_afetados = v_sistemas
   where id = p_tarefa_id;
  return jsonb_build_object('id', v.id, 'versao', v.versao + 1);
end;
$$;
revoke execute on function public.classificar_registro(bigint, integer, text, text, bigint, bigint, text, uuid)
  from public, anon, service_role;
grant execute on function public.classificar_registro(bigint, integer, text, text, bigint, bigint, text, uuid) to authenticated;
