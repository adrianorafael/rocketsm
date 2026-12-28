-- =====================================================================
-- Spec 0024, leva C2 (seção 18.3): pessoas em cópia no incidente (RF-IN32,
-- RN-036). A cópia é a linha `observador` de participantes_tarefa, que dá
-- leitura do registro (privado.pode_ver_tarefa); por isso só estas duas
-- RPCs security definer a gravam, nunca a sessão pela Data API. As linhas
-- marcadas por comentário no fim são trocadas pelas provas da leva C
-- (qa/banco/provar-regressao.sh). Idempotente.
-- =====================================================================

create or replace function public.incluir_em_copia(p_tarefa_id bigint, p_usuario_id uuid, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.tarefas;
  v_pessoa public.perfis;
  v_total integer;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- copia: guarda
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select * into v from public.tarefas t where t.id = p_tarefa_id for no key update;
  if not found or not privado.pode_ver_tarefa(v.id) or v.tipo <> 'incidente' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if not privado.pode_atender_tarefa(v.id) then -- copia: atende
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if v.sensivel then -- copia: sensivel
    raise exception 'registro restrito não aceita cópia' using errcode = '23514';
  end if;
  if privado.estado_terminal('incidente', v.estado) then
    raise exception 'registro encerrado' using errcode = '23514';
  end if;
  select * into v_pessoa from public.perfis p
   where p.id = p_usuario_id and p.ativo and p.anonimizado_em is null;
  if not found then
    raise exception 'pessoa inválida' using errcode = '22023', detail = 'pessoa';
  end if;
  if v_pessoa.lote_demo_id is distinct from v.lote_demo_id then -- copia: lote
    raise exception 'pessoa de outro lote' using errcode = '22023', detail = 'lote';
  end if;
  if exists (select 1 from public.participantes_tarefa pt
              where pt.tarefa_id = v.id and pt.usuario_id = p_usuario_id and pt.papel = 'observador') then
    return jsonb_build_object('incluido', false, 'em_copia', (select count(*) from public.participantes_tarefa pt
                                                               where pt.tarefa_id = v.id and pt.papel = 'observador'));
  end if;
  -- O teto é contado depois da trava da linha do registro: duas inclusões
  -- paralelas no mesmo incidente esperam uma pela outra.
  select count(*) into v_total from public.participantes_tarefa pt where pt.tarefa_id = v.id and pt.papel = 'observador';
  if v_total >= 10 then -- copia: teto
    raise exception 'teto de pessoas em cópia' using errcode = '23514', detail = 'teto';
  end if;
  insert into public.participantes_tarefa (tarefa_id, usuario_id, papel) values (v.id, p_usuario_id, 'observador');
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, tarefa_id, operacao, acao, depois, canal, id_correlacao,
                                lote_demo_id)
  values (auth.uid(), 'usuario', 'participantes_tarefa', v.id::text, v.id, 'ACAO', 'copia.incluida',
          jsonb_build_object('pessoa', p_usuario_id), 'app', privado.id_correlacao_atual(), v.lote_demo_id); -- copia: trilha
  insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
  values (p_usuario_id, v.id, 'Você foi incluído em cópia em ' || v.numero, 'Você vai acompanhar as respostas deste incidente.');
  return jsonb_build_object('incluido', true, 'em_copia', v_total + 1);
end;
$$;

create or replace function public.retirar_de_copia(p_tarefa_id bigint, p_usuario_id uuid, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.tarefas;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- copia: guarda
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select * into v from public.tarefas t where t.id = p_tarefa_id for no key update;
  if not found or not privado.pode_ver_tarefa(v.id) or v.tipo <> 'incidente' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if not privado.pode_atender_tarefa(v.id) then -- copia: atende
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  -- Só a linha de observador: solicitante e responsável não saem por aqui.
  delete from public.participantes_tarefa pt
   where pt.tarefa_id = v.id and pt.usuario_id = p_usuario_id and pt.papel = 'observador'; -- copia: so observador
  if not found then
    raise exception 'pessoa não está em cópia' using errcode = 'P0002';
  end if;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, tarefa_id, operacao, acao, depois, canal, id_correlacao,
                                lote_demo_id)
  values (auth.uid(), 'usuario', 'participantes_tarefa', v.id::text, v.id, 'ACAO', 'copia.retirada',
          jsonb_build_object('pessoa', p_usuario_id), 'app', privado.id_correlacao_atual(), v.lote_demo_id);
  return jsonb_build_object('retirado', true);
end;
$$;

revoke execute on function public.incluir_em_copia(bigint, uuid, uuid), public.retirar_de_copia(bigint, uuid, uuid)
  from public, anon, service_role;
grant execute on function public.incluir_em_copia(bigint, uuid, uuid), public.retirar_de_copia(bigint, uuid, uuid)
  to authenticated;
