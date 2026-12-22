-- Spec 0028, entrega B (RF-RA23 a RA26, E5 e E8): cancelamento do pedido pelo
-- agente. Os itens atendidos pela pessoa e não terminais são cancelados numa
-- transação, com a resposta como nota pública; os demais não terminais ganham a
-- nota de texto fixo, sem que nada deles volte. O estado da REQ não sai.
-- Compatível com o código anterior (R10): só cria funções.

create or replace function public.previa_do_cancelamento_pelo_agente(p_numero text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
begin
  if auth.uid() is null or not privado.usuario_ativo() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not privado.mfa_satisfeito() then -- cancelamento
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select t.id, t.pai_id into v from public.tarefas t where t.numero = p_numero and t.tipo = 'item_requisicao';
  if not found or not privado.pode_atender_tarefa(v.id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v.id)) then
    return null;
  end if;
  return jsonb_build_object(
    'requisicao', (select t.numero from public.tarefas t where t.id = v.pai_id),
    'itens', coalesce((
        select jsonb_agg(jsonb_build_object('numero', t.numero, 'estado', t.estado, 'versao', t.versao,
                 'beneficiario', (select p.nome from public.itens_requisicao ir join public.perfis p on p.id = ir.beneficiario_id
                                   where ir.id = t.id)) order by t.id)
          from privado.itens_cancelaveis_pelo_agente(v.pai_id) c join public.tarefas t on t.id = c.id), '[]'::jsonb));
end;
$$;
revoke execute on function public.previa_do_cancelamento_pelo_agente(text) from public, anon;
grant execute on function public.previa_do_cancelamento_pelo_agente(text) to authenticated;

create or replace function public.cancelar_pedido_pelo_agente(
  p_numero text, p_itens jsonb, p_motivo_id bigint, p_resposta text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v            record;
  r            record;
  v_resposta   text := btrim(coalesce(p_resposta, ''));
  v_ids        bigint[];
  v_atuais     jsonb;
  v_pedidos    jsonb;
  v_cancelados jsonb := '[]'::jsonb;
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not privado.mfa_satisfeito() then -- cancelamento
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select t.id, t.pai_id into v from public.tarefas t where t.numero = p_numero and t.tipo = 'item_requisicao';
  if not found or not privado.pode_atender_tarefa(v.id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v.id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  -- O pedido primeiro, depois os itens em ordem de id (E2 e E5).
  perform 1 from public.tarefas t where t.id = v.pai_id for no key update;
  perform 1 from public.tarefas t where t.pai_id = v.pai_id and t.tipo = 'item_requisicao' order by t.id for no key update;
  select coalesce(array_agg(c.id order by c.id), '{}'),
         coalesce(jsonb_agg(jsonb_build_object('numero', t.numero, 'versao', t.versao::text) order by t.numero), '[]'::jsonb)
    into v_ids, v_atuais
    from privado.itens_cancelaveis_pelo_agente(v.pai_id) c join public.tarefas t on t.id = c.id;
  if v_atuais = '[]'::jsonb then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'nenhum item informado' using errcode = '22023';
  end if;
  select jsonb_agg(jsonb_build_object('numero', e ->> 'numero', 'versao', e ->> 'versao') order by e ->> 'numero')
    into v_pedidos from jsonb_array_elements(p_itens) e;
  if v_pedidos is distinct from v_atuais then
    raise exception 'o conjunto de itens mudou' using errcode = '40001';
  end if;
  if char_length(v_resposta) < 10 or char_length(v_resposta) > 2000
     or not privado.motivo_cancelamento_valido(p_motivo_id, 'item_requisicao', 'agente', v_resposta) then
    raise exception 'motivo ou resposta inválidos' using errcode = '22023';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  for r in select t.id, t.numero from public.tarefas t where t.id = any (v_ids) order by t.id
  loop
    insert into public.notas_publicas (tarefa_id, autor_id, corpo) values (r.id, v_uid, v_resposta);
    update public.tarefas
       set estado = 'cancelado', motivo_espera = null, motivo_cancelamento_id = p_motivo_id,
           observacao_cancelamento = left(v_resposta, 1000)
     where id = r.id;
    v_cancelados := v_cancelados || to_jsonb(r.numero);
  end loop;
  insert into public.notas_publicas (tarefa_id, autor_id, corpo)
  select t.id, v_uid, 'Pedido de cancelamento registrado pela equipe de atendimento.'
    from public.tarefas t
   where t.pai_id = v.pai_id and t.tipo = 'item_requisicao' and not (t.id = any (v_ids))
     and not privado.estado_terminal(t.tipo, t.estado);
  return jsonb_build_object('requisicao', (select t.numero from public.tarefas t where t.id = v.pai_id),
                            'cancelados', v_cancelados);
end;
$$;
revoke execute on function public.cancelar_pedido_pelo_agente(text, jsonb, bigint, text, uuid) from public, anon;
grant execute on function public.cancelar_pedido_pelo_agente(text, jsonb, bigint, text, uuid) to authenticated;
