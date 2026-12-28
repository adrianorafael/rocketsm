-- FeedSM: mudar o estado ou cancelar um RITM pelo console trava o pedido
-- antes do item (PEND-556, R0231-07). Antes, as duas funções travavam o item e
-- a derivação do estado da REQ (trg_tarefas_estado_requisicao) travava o
-- pedido depois, na ordem contrária à de public.decidir_aprovacao (pedido,
-- registro, aprovação): concluir ou cancelar o último item enquanto alguém
-- decidia a aprovação dele fazia deadlock.
--
-- As duas são security invoker, e o atendente do item nem sempre passa pela
-- política de update da REQ (o FOR NO KEY UPDATE pela RLS pularia a linha sem
-- travar). Por isso a trava é a função privado.travar_pedido_do_item, security
-- definer: só age quando quem chama vê o item, não devolve nada e não diz se
-- o pedido existe. Cópias inteiras das duas funções de 20261205150100, com a
-- mesma assinatura, o mesmo formato e os mesmos erros (R10).

create or replace function privado.travar_pedido_do_item(p_item bigint) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.pode_ver_tarefa(p_item) then
    return;
  end if;
  perform 1 from public.tarefas t
   where t.id = (select i.pai_id from public.tarefas i where i.id = p_item and i.tipo = 'item_requisicao')
     for no key update; -- trava do pedido
end;
$$;
revoke execute on function privado.travar_pedido_do_item(bigint) from public, anon, service_role;
grant execute on function privado.travar_pedido_do_item(bigint) to authenticated;

create or replace function public.mudar_estado_registro(
  p_tarefa_id bigint, p_versao integer, p_estado text, p_motivo_espera text default null,
  p_nota text default null, p_nota_publica boolean default false, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  perform privado.travar_pedido_do_item(p_tarefa_id); -- pedido antes do item
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  update public.tarefas
     set estado = p_estado,
         motivo_espera = case when p_estado = 'em_espera' then p_motivo_espera end
   where id = p_tarefa_id;
  if nullif(btrim(p_nota), '') is not null then
    -- Tarefa filha só tem nota privada (RN-368).
    if p_nota_publica and v.tipo not in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') then
      insert into public.notas_publicas (tarefa_id, corpo) values (p_tarefa_id, p_nota);
    else
      insert into public.notas_privadas (tarefa_id, corpo) values (p_tarefa_id, p_nota);
    end if;
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', p_estado, 'versao', p_versao + 1);
end;
$$;

create or replace function public.cancelar_registro(
  p_tarefa_id bigint, p_versao integer, p_motivo_id bigint, p_observacao text default null,
  p_id_correlacao uuid default null)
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
  perform privado.travar_pedido_do_item(p_tarefa_id); -- pedido antes do item
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if not privado.motivo_cancelamento_valido(p_motivo_id, v.tipo, 'agente', p_observacao) then
    raise exception 'motivo de cancelamento inválido' using errcode = '22023';
  end if;
  v_estado := privado.estado_cancelado(v.tipo);
  update public.tarefas
     set estado = v_estado, motivo_espera = null, motivo_cancelamento_id = p_motivo_id,
         observacao_cancelamento = nullif(btrim(p_observacao), '')
   where id = p_tarefa_id;
  if v.tipo in ('incidente', 'problema', 'mudanca') then
    perform privado.cancelar_filhas_abertas(p_tarefa_id);
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1);
end;
$$;
