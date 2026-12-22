-- FeedSM: a decisão da aprovação trava o pedido e o registro antes da APR, e
-- a pessoa delegada não decide registro sensível (spec 0028, emenda do G1,
-- E1 e E2). Cópia inteira de public.decidir_aprovacao de 20261207100200;
-- mesma assinatura e mesmos erros (R10). Antes, a decisão travava a APR e o
-- gatilho travava o RITM: duas decisões no mesmo nível "qualquer um", que
-- cancelam uma à outra, faziam deadlock.

create or replace function public.decidir_aprovacao(p_aprovacao_id bigint, p_decisao text, p_comentario text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_aprovador uuid;
  v_tarefa bigint;
  v_pai bigint;
  v_justificativa boolean;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_decisao not in ('aprovada', 'rejeitada') then
    raise exception 'decisão inválida' using errcode = '22023';
  end if;
  -- RN-408: rejeição com motivo de pelo menos 10 caracteres.
  if p_decisao = 'rejeitada' and char_length(coalesce(btrim(p_comentario), '')) < 10 then
    raise exception 'rejeição exige motivo de pelo menos 10 caracteres' using errcode = '22023';
  end if;
  -- Primeiro sem travar, para não travar o registro de quem não decide.
  select t.id, case when t.tipo = 'item_requisicao' then t.pai_id end into v_tarefa, v_pai
    from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
   where a.id = p_aprovacao_id and a.estado = 'pendente'
     and (a.aprovador_id = v_uid or (not t.sensivel and privado.delegacao_cobre(v_uid, a.aprovador_id, a.id)));
  if not found then
    -- Mesmo erro para "não existe", "não é sua", "já decidida" e "nível futuro".
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- Ordem das travas: pedido, registro, aprovação.
  perform 1 from public.tarefas t where t.id = v_pai for no key update;
  perform 1 from public.tarefas t where t.id = v_tarefa for no key update;
  select a.aprovador_id, a.exige_justificativa into v_aprovador, v_justificativa
    from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
   where a.id = p_aprovacao_id and a.estado = 'pendente'
     and (a.aprovador_id = v_uid or (not t.sensivel and privado.delegacao_cobre(v_uid, a.aprovador_id, a.id)))
     -- Só o nível corrente do conjunto decide (série, RN-401).
     and not exists (select 1 from public.aprovacoes b
                      where b.tarefa_id = a.tarefa_id and b.conjunto = a.conjunto
                        and b.nivel < a.nivel and b.estado = 'pendente')
   for update of a;
  if not found then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415 e RN-420 (REV-002): quem decide e o titular nunca são solicitante
  -- nem beneficiário do registro. Mesmo erro, para não revelar nada.
  if privado.envolvido_no_registro(v_tarefa, v_uid) or privado.envolvido_no_registro(v_tarefa, v_aprovador) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- REV-029, RN-666: perfil do lote em instalação mista só decide APR de
  -- registro do lote (a função lê sem RLS).
  if privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_tarefa) then
    raise exception 'aprovação fora do lote de demonstração' using errcode = '42501';
  end if;
  if v_justificativa and coalesce(btrim(p_comentario), '') = '' then
    raise exception 'esta aprovação exige justificativa' using errcode = '22023';
  end if;
  update public.aprovacoes
     set estado = p_decisao, comentario = left(btrim(p_comentario), 2000), decidido_em = now(),
         canal_decisao = 'app',
         delegado_de_id = case when v_aprovador <> v_uid then v_aprovador end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
end;
$$;
revoke execute on function public.decidir_aprovacao(bigint, text, text) from public, anon;
grant execute on function public.decidir_aprovacao(bigint, text, text) to authenticated;
