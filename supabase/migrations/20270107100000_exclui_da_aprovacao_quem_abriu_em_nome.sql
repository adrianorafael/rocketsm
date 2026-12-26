-- ---------------------------------------------------------------------
-- Spec 0028, entrega C (emenda do G1, E6; RN-415): quem abre um pedido em
-- nome de outra pessoa está envolvido no item e não o aprova, nem por
-- delegação. Cópias inteiras, com a mesma assinatura, de
-- privado.envolvido_no_registro (20261209100200),
-- privado.criar_aprovacoes_nivel (20261207100000) e
-- public.informar_nao_atendido (20261207100200). Esta última mantém o
-- alcance de antes (solicitante ou beneficiário): quem abriu não reabre.
--
-- R10: só muda o resultado para item com aberto_por diferente do
-- solicitante, que o código da 0.32.1 não cria.
-- ---------------------------------------------------------------------

create or replace function privado.envolvido_no_registro(p_tarefa_id bigint, p_usuario_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_usuario_id is not null and exists (
    select 1 from public.tarefas t
     where t.id = p_tarefa_id
       and ( t.solicitante_id = p_usuario_id
          or (t.tipo = 'item_requisicao' and t.aberto_por_id = p_usuario_id) -- aberto em nome
          or (t.tipo = 'mudanca' and t.responsavel_id = p_usuario_id)
          or exists (select 1 from public.itens_requisicao ir
                      where ir.id = t.id and ir.beneficiario_id = p_usuario_id)
          or exists (select 1 from public.participantes_tarefa pt
                      where pt.tarefa_id = t.id and pt.usuario_id = p_usuario_id
                        and pt.papel in ('solicitante', 'beneficiario')) ));
$$;

create or replace function privado.criar_aprovacoes_nivel(p_ritm_id bigint, p_nivel smallint) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ritm        record;
  v_nivel       jsonb;
  v_regra       jsonb;
  v_original    uuid;
  v_aprovador   uuid;
  v_aprovadores uuid[] := '{}';
  v_excluidos   uuid[];
  v_obs         text;
  v_tipo        text;
begin
  select t.id, t.numero, t.solicitante_id, t.aberto_por_id, ir.beneficiario_id, ir.item_catalogo_id, i.nome,
         coalesce(ir.fluxo, privado.fluxo_do_item(ir.item_catalogo_id)) as fluxo
    into v_ritm
    from public.tarefas t
    join public.itens_requisicao ir on ir.id = t.id
    join public.itens_catalogo i on i.id = ir.item_catalogo_id
   where t.id = p_ritm_id;
  if not found then
    raise exception 'item de requisição inexistente' using errcode = 'P0002';
  end if;
  select n into v_nivel from jsonb_array_elements(v_ritm.fluxo -> 'niveis') n
   where (n ->> 'nivel')::smallint = p_nivel;
  if v_nivel is null then
    return 0;
  end if;
  v_excluidos := array[v_ritm.solicitante_id, v_ritm.beneficiario_id];
  if v_ritm.aberto_por_id is not null and v_ritm.aberto_por_id <> v_ritm.solicitante_id then
    v_excluidos := v_excluidos || v_ritm.aberto_por_id; -- quem abriu em nome não aprova (D-7)
  end if;
  for v_regra in select r from jsonb_array_elements(v_nivel -> 'regras') r loop
    v_tipo := v_regra ->> 'tipo_aprovador';
    for v_original in
      select distinct x from (
        select (v_regra ->> 'pessoa_id')::uuid as x where v_tipo = 'pessoa_fixa'
        union all
        select m.usuario_id from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
         where v_tipo = 'grupo' and m.grupo_id = (v_regra ->> 'grupo_id')::bigint and p.ativo
        union all
        select p.gestor_id from public.perfis p where v_tipo = 'gestor_beneficiario' and p.id = v_ritm.beneficiario_id
        union all
        select p.gestor_id from public.perfis p where v_tipo = 'gestor_solicitante' and p.id = v_ritm.solicitante_id
        union all
        select s.dono_id from public.servicos s where v_tipo = 'dono_servico' and s.id = (v_regra ->> 'servico_id')::bigint
      ) y where x is not null
    loop
      v_aprovador := v_original;
      v_obs := null;
      if v_original = any (v_excluidos) then
        if v_tipo = 'grupo' then
          continue;  -- RN-416: só sai da lista; grupo vazio cai na substituição abaixo
        end if;
        v_aprovador := privado.substituto_aprovacao(v_original, v_ritm.item_catalogo_id, v_excluidos || v_aprovadores);
        v_obs := case when v_original = v_ritm.solicitante_id then 'Aprovador original é o solicitante'
                      when v_original = v_ritm.beneficiario_id then 'Aprovador original é o beneficiário'
                      else 'Aprovador original abriu o pedido em nome' end;
        if v_aprovador is null then
          raise exception 'item sem aprovador fora do pedido: %', v_ritm.nome using errcode = '22023';
        end if;
      end if;
      if v_aprovador = any (v_aprovadores) then
        continue;
      end if;
      v_aprovadores := v_aprovadores || v_aprovador;
      insert into public.aprovacoes (tarefa_id, aprovador_id, grupo_aprovacao_id, regra_aprovacao_id, tipo_aprovador,
                                     nivel, modo, prazo_em, observacao, exige_justificativa)
      values (p_ritm_id, v_aprovador, case when v_tipo = 'grupo' then (v_regra ->> 'grupo_id')::bigint end,
              (select r.id from public.regras_aprovacao r where r.id = (v_regra ->> 'id')::bigint),
              v_tipo, p_nivel, v_nivel ->> 'modo',
              now() + make_interval(hours => coalesce((v_nivel ->> 'prazo_horas')::integer, 48)), v_obs,
              coalesce((v_nivel ->> 'exige_justificativa')::boolean, false));
    end loop;
  end loop;
  if cardinality(v_aprovadores) = 0 then
    v_aprovador := privado.substituto_aprovacao(null, v_ritm.item_catalogo_id, v_excluidos);
    if v_aprovador is null then
      raise exception 'item sem aprovador resolvido: %', v_ritm.nome using errcode = '22023';
    end if;
    insert into public.aprovacoes (tarefa_id, aprovador_id, tipo_aprovador, nivel, modo, prazo_em, observacao,
                                   exige_justificativa)
    values (p_ritm_id, v_aprovador, 'pessoa_fixa', p_nivel, v_nivel ->> 'modo',
            now() + make_interval(hours => coalesce((v_nivel ->> 'prazo_horas')::integer, 48)),
            'Aprovador substituto do item', coalesce((v_nivel ->> 'exige_justificativa')::boolean, false));
    v_aprovadores := array[v_aprovador];
  end if;
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
  values (p_ritm_id, privado.ator_atual(), 'aprovacao_solicitada', 'publica',
          'Aprovação solicitada para ' || v_ritm.numero || case when p_nivel > 1 then ' (nível ' || p_nivel || ')' else '' end);
  return cardinality(v_aprovadores);
end;
$$;
revoke execute on function privado.criar_aprovacoes_nivel(bigint, smallint) from public, anon, authenticated;

create or replace function public.informar_nao_atendido(
  p_tarefa_id bigint, p_versao integer, p_motivo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'item_requisicao' or not privado.envolvido_no_registro(p_tarefa_id, v_uid)
     or not privado.pode_ver_tarefa(p_tarefa_id)
     or exists (select 1 from public.tarefas a where a.id = p_tarefa_id and a.aberto_por_id = v_uid and a.solicitante_id <> v_uid) -- quem abriu em nome não reabre
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_tarefa_id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado <> 'concluido' then
    raise exception 'o item não está concluído' using errcode = '23514';
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) not between 10 and 2000 then
    raise exception 'motivo obrigatório' using errcode = '22023';
  end if;
  update public.tarefas set estado = 'em_atendimento', responsavel_id = null where id = p_tarefa_id;
  insert into public.notas_publicas (tarefa_id, autor_id, corpo)
  values (p_tarefa_id, v_uid, 'Não fui atendido: ' || btrim(p_motivo));
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'em_atendimento', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.informar_nao_atendido(bigint, integer, text, uuid) from public, anon;
grant execute on function public.informar_nao_atendido(bigint, integer, text, uuid) to authenticated;
