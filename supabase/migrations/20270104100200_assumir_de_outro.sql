-- ---------------------------------------------------------------------
-- 20270104100200_assumir_de_outro.sql
-- Spec 0024, seção 17 (RF-IN22, PEND-382): a tomada confirmada de um
-- registro que está com outra pessoa, e o aviso no app a quem estava com
-- ele. public.tomar_registro repete as guardas e a ordem de
-- assumir_registro (que não muda) e só grava quando o responsável ainda é o
-- que a pessoa viu na confirmação. O aviso vale por qualquer caminho em que
-- alguém toma o registro para si.
--
-- As linhas que as Provas 255, 256 e 257 trocam têm forma fixa
-- (AGENTS.md); este cabeçalho não as repete. R10: só funções e gatilho
-- novos.
-- ---------------------------------------------------------------------
create or replace function public.tomar_registro(p_tarefa_id bigint, p_responsavel_esperado uuid,
                                                 p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security invoker set search_path = '' -- tomar_registro
as $$
declare
  v_uid uuid := auth.uid();
  v record;
  v_estado text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- tomar_registro
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.id, t.numero, t.tipo, t.estado, t.versao, t.grupo_atribuido_id, t.responsavel_id into v
    from public.tarefas t
   where t.id = p_tarefa_id for no key update;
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
  if not privado.pessoa_no_grupo(v.grupo_atribuido_id, v_uid) then -- tomar_registro
    raise exception 'só quem é do grupo assume' using errcode = '42501';
  end if;
  if v.responsavel_id = v_uid then
    return jsonb_build_object('resultado', 'ja_responsavel', 'id', v.id, 'numero', v.numero, 'versao', v.versao);
  end if;
  if v.responsavel_id is distinct from p_responsavel_esperado then -- tomar_registro
    return jsonb_build_object('resultado', 'ja_assumido', 'id', v.id, 'numero', v.numero, 'versao', v.versao,
                              'responsavel_id', v.responsavel_id,
                              'responsavel_nome', (select p.nome from public.perfis p where p.id = v.responsavel_id));
  end if;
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
revoke execute on function public.tomar_registro(bigint, uuid, uuid) from public, anon, service_role;
grant execute on function public.tomar_registro(bigint, uuid, uuid) to authenticated;

create or replace function privado.avisar_responsavel_substituido() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.responsavel_id is distinct from auth.uid() then
    return null;
  end if;
  insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
  select p.id, new.id, new.numero || ' foi assumido por outra pessoa',
         coalesce((select n.nome from public.perfis n where n.id = new.responsavel_id), 'Alguém')
           || ' assumiu o registro que estava com você.'
    from public.perfis p
   where p.id = old.responsavel_id and p.ativo; -- aviso ao substituído
  return null;
end;
$$;
revoke execute on function privado.avisar_responsavel_substituido() from public, anon, authenticated, service_role;

drop trigger if exists trg_tarefas_avisar_substituido on public.tarefas;
create trigger trg_tarefas_avisar_substituido after update of responsavel_id on public.tarefas
  for each row when (old.responsavel_id is not null and new.responsavel_id is not null
                     and new.responsavel_id is distinct from old.responsavel_id)
  execute function privado.avisar_responsavel_substituido();
