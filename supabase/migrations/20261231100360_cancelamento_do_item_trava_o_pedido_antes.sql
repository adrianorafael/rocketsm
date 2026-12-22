-- FeedSM: o cancelamento do próprio item trava o pedido antes do item (R0231-07,
-- PEND-445). Antes, ele travava o item e a derivação travava o pedido depois,
-- na ordem contrária à de public.decidir_aprovacao: decidir e cancelar o último
-- item ao mesmo tempo fazia deadlock. Cópia inteira de public.cancelar_meu_item
-- de 20261207100200; mesma assinatura, mesmo formato e mesmos erros (R10).
-- cancelar_minha_requisicao e cancelar_pedido_pelo_agente já travam o pedido
-- primeiro.

create or replace function public.cancelar_meu_item(
  p_tarefa_id bigint, p_versao integer, p_motivo_id bigint, p_observacao text default null,
  p_id_correlacao uuid default null)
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
  -- Ordem das travas, a de decidir_aprovacao: pedido, registro, aprovação.
  -- Só o pedido de quem cancela é travado.
  perform 1 from public.tarefas t where t.id = (select i.pai_id from public.tarefas i where i.id = p_tarefa_id and i.tipo = 'item_requisicao' and i.solicitante_id = v_uid) for no key update; -- pedido antes do item
  select t.versao, t.tipo, t.solicitante_id into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'item_requisicao' or v.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(p_tarefa_id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_tarefa_id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if not privado.solicitante_cancela_item(p_tarefa_id) then
    raise exception 'o item não pode mais ser cancelado pelo solicitante' using errcode = '23514';
  end if;
  if not privado.motivo_cancelamento_valido(p_motivo_id, 'item_requisicao', 'solicitante', p_observacao) then
    raise exception 'motivo de cancelamento inválido' using errcode = '22023';
  end if;
  update public.tarefas
     set estado = 'cancelado', motivo_espera = null, motivo_cancelamento_id = p_motivo_id,
         observacao_cancelamento = nullif(btrim(p_observacao), '')
   where id = p_tarefa_id;
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'cancelado', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.cancelar_meu_item(bigint, integer, bigint, text, uuid) from public, anon;
grant execute on function public.cancelar_meu_item(bigint, integer, bigint, text, uuid) to authenticated;
