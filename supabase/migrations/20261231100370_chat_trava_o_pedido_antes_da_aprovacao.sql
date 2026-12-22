-- FeedSM: a decisão pelo chat trava o pedido e o registro antes da APR, como
-- public.decidir_aprovacao (R0231-07, PEND-445). Cópia inteira de
-- public.decidir_aprovacao_pelo_chat de 20261231100160; mesma assinatura, mesmo
-- formato e mesmos erros (R10): sem alcance, o P0002 continua vindo da leitura
-- travada.

create or replace function public.decidir_aprovacao_pelo_chat(p_aprovacao_id bigint, p_workspace text,
                                                              p_slack_user_id text, p_decisao text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior  text;
  v_uid       uuid;
  v_a         record;
  v_tarefa    bigint;
  v_pai       bigint;
begin
  v_anterior := privado.chat_preparar(p_workspace, p_slack_user_id);
  v_uid := auth.uid();
  if p_decisao <> 'aprovada' then
    raise exception 'pelo chat só se aprova; rejeição exige comentário no app' using errcode = '22023';
  end if;
  -- Primeiro sem travar, para não travar o registro de quem não decide.
  select t.id, case when t.tipo = 'item_requisicao' then t.pai_id end into v_tarefa, v_pai
    from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
   where a.id = p_aprovacao_id
     and (a.aprovador_id = v_uid or (not t.sensivel and privado.delegacao_cobre(v_uid, a.aprovador_id, a.id)));
  -- Ordem das travas, a de decidir_aprovacao: pedido, registro, aprovação.
  perform 1 from public.tarefas t where t.id = v_pai for no key update; -- chat, pedido
  perform 1 from public.tarefas t where t.id = v_tarefa for no key update; -- chat, registro
  select a.*, t.tipo as tipo_tarefa into v_a
    from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
   where a.id = p_aprovacao_id
     and (a.aprovador_id = v_uid or (not t.sensivel and privado.delegacao_cobre(v_uid, a.aprovador_id, a.id)))
   for update of a;
  if not found then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  if v_a.estado <> 'pendente' then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_decidida', 'numero', v_a.numero, 'estado', v_a.estado,
                              'decidido_em', v_a.decidido_em);
  end if;
  if exists (select 1 from public.aprovacoes b
              where b.tarefa_id = v_a.tarefa_id and b.conjunto = v_a.conjunto
                and b.nivel < v_a.nivel and b.estado = 'pendente') then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415, RN-420 (REV-002): nem o decisor nem o titular podem ser
  -- solicitante ou beneficiário do registro.
  if privado.envolvido_no_registro(v_a.tarefa_id, v_uid)
     or privado.envolvido_no_registro(v_a.tarefa_id, v_a.aprovador_id)
     -- REV-029: perfil do lote em instalação mista só decide APR do lote.
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_a.tarefa_id)) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-426, RN-591: exige justificativa ou mudança emergencial, só pelo app.
  if v_a.exige_justificativa then
    raise exception 'aprovação que exige justificativa só pelo app' using errcode = '42501';
  end if;
  if v_a.tipo_tarefa = 'mudanca'
     and exists (select 1 from public.mudancas m where m.id = v_a.tarefa_id and m.tipo_mudanca = 'emergencial') then
    raise exception 'aprovação de mudança emergencial só pelo app' using errcode = '42501';
  end if;
  update public.aprovacoes
     set estado = 'aprovada', decidido_em = now(), canal_decisao = 'slack',
         delegado_de_id = case when v_a.aprovador_id <> v_uid then v_a.aprovador_id end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
  perform privado.chat_encerrar(v_anterior);
  return jsonb_build_object('resultado', 'aprovada', 'numero', v_a.numero);
end;
$$;
revoke execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) to feedsm_integracao;
