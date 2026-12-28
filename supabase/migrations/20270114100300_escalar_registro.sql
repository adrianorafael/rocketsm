-- ---------------------------------------------------------------------
-- 20270114100300_escalar_registro.sql
-- Spec 0024, seção 17, entrega B2 (RF-IN24, TELA-120): escalonamento
-- funcional (outro grupo que atende incidente, N2 ou N3) e hierárquico
-- (aviso à coordenação do grupo). A emenda chama este arquivo de
-- 20270104100400; o nome segue a ordem do repositório.
--
-- `public.escalonamentos` só guarda identificadores; o motivo vira nota
-- privada do autor, que a anonimização já apaga. O evento novo `escalado`
-- é sempre interno. Linhas de forma fixa das provas: AGENTS.md (não se
-- repetem aqui). R10: tabela, tipo de evento e função novos.
-- ---------------------------------------------------------------------

create table if not exists public.escalonamentos (
  id            bigint      generated always as identity primary key,
  tarefa_id     bigint      not null references public.tarefas (id) on delete cascade,
  tipo          text        not null check (tipo in ('funcional', 'hierarquico')),
  nivel         text        check (nivel in ('N2', 'N3')),
  grupo_de_id   bigint      references public.grupos (id) on delete set null,
  grupo_para_id bigint      references public.grupos (id) on delete set null,
  autor_id      uuid        references public.perfis (id) on delete set null,
  lote_demo_id  uuid        references public.lotes_demo (id) on delete cascade,
  criado_em     timestamptz not null default now(),
  constraint ck_escalonamentos_nivel check ((tipo = 'funcional') = (nivel is not null))
);
create index if not exists idx_escalonamentos_tarefa on public.escalonamentos (tarefa_id, criado_em desc);
alter table public.escalonamentos enable row level security;
revoke all on public.escalonamentos from public, anon, authenticated, service_role;
grant select on public.escalonamentos to authenticated;
drop policy if exists escalonamentos_select on public.escalonamentos;
drop policy if exists escalonamentos_mfa on public.escalonamentos;
drop policy if exists escalonamentos_demo_isolado on public.escalonamentos;
create policy escalonamentos_select on public.escalonamentos
  for select to authenticated using (privado.pode_ler_interno(tarefa_id)); -- escalonamentos_select
create policy escalonamentos_mfa on public.escalonamentos
  as restrictive for all to authenticated using (privado.mfa_satisfeito()); -- escalonamentos_mfa
create policy escalonamentos_demo_isolado on public.escalonamentos
  as restrictive for all to authenticated
  using (not privado.perfil_demo_isolado() or privado.tarefa_do_lote(tarefa_id))
  with check (not privado.perfil_demo_isolado() or privado.tarefa_do_lote(tarefa_id));
drop trigger if exists trg_auditoria_escalonamentos on public.escalonamentos;
create trigger trg_auditoria_escalonamentos after insert or delete or update on public.escalonamentos
  for each row execute function privado.registrar_auditoria();

alter table public.eventos_atividade drop constraint if exists eventos_atividade_tipo_evento_check;
alter table public.eventos_atividade add constraint eventos_atividade_tipo_evento_check
  check (tipo_evento in ('criado', 'estado_alterado', 'atribuido', 'nota_publica', 'nota_privada', 'anexo',
                         'aprovacao_solicitada', 'aprovacao_decidida', 'sla_alerta', 'sla_violado', 'vinculo',
                         'prioridade_alterada', 'escalado'));
alter table public.eventos_atividade drop constraint if exists ck_eventos_escalado;
alter table public.eventos_atividade add constraint ck_eventos_escalado
  check (tipo_evento <> 'escalado' or visibilidade = 'interna');

create or replace function public.escalar_registro(p_tarefa_id bigint, p_versao integer, p_tipo text, p_motivo text,
                                                   p_grupo_destino_id bigint default null, p_nivel text default null,
                                                   p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v public.tarefas;
  v_cabe boolean;
  v_dedicada boolean;
  v_avisados integer := 0;
  v_escalonamento bigint;
  v_rotulo text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_tipo is null or p_tipo not in ('funcional', 'hierarquico')
     or char_length(btrim(coalesce(p_motivo, ''))) not between 10 and 500
     or (p_tipo = 'funcional' and (p_grupo_destino_id is null or p_nivel is null or p_nivel not in ('N2', 'N3')))
     or (p_tipo = 'hierarquico' and (p_grupo_destino_id is not null or p_nivel is not null)) then
    raise exception 'entrada inválida' using errcode = '22023';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  v := privado.travar_incidente_de_acao(p_tarefa_id);
  if not (privado.pessoa_no_grupo(v.grupo_atribuido_id, v_uid) or privado.coordena_grupo(v.grupo_atribuido_id)) then -- escalar
    raise exception 'só quem é do grupo escala' using errcode = '42501';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado
    raise exception 'estado não permite' using errcode = '23514';
  end if;
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('escalar:' || v_uid::text, 3600, 10, false) l;
  if not v_cabe then
    raise exception 'limite de escalonamentos' using errcode = '54000';
  end if;
  v_dedicada := coalesce((select i.demo_dedicada from public.instalacao i limit 1), false);
  if p_tipo = 'funcional' then
    if v.sensivel then -- funcional
      raise exception 'registro sensível segue pela reatribuição' using errcode = '23514';
    end if;
    if not exists (
      select 1 from public.grupos g
       where g.id = p_grupo_destino_id and g.id is distinct from v.grupo_atribuido_id and g.ativo
         and g.finalidade = 'atendimento' -- destino: finalidade
         and privado.nivel_grupo_tipo(g.id, 'incidente') >= 2 -- destino: atende
         and (v_dedicada or g.lote_demo_id is not distinct from v.lote_demo_id) -- destino: lote
    ) then
      raise exception 'grupo de destino inválido' using errcode = '22023';
    end if;
    perform set_config('feedsm.motivo_reatribuicao', 'escalonamento', true);
    update public.tarefas
       set grupo_atribuido_id = p_grupo_destino_id,
           responsavel_id = case when responsavel_id is not null
                                  and privado.pessoa_no_grupo(p_grupo_destino_id, responsavel_id)
                                 then responsavel_id end
     where id = v.id;
    perform set_config('feedsm.motivo_reatribuicao', '', true);
    insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
    select p.id, v.id, v.numero || ' foi escalado para o seu grupo',
           'O incidente chegou ao grupo por escalonamento (' || p_nivel || ').'
      from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
     where m.grupo_id = p_grupo_destino_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null
       and p.lote_demo_id is not distinct from v.lote_demo_id;
    get diagnostics v_avisados = row_count;
    v_rotulo := 'funcional, ' || p_nivel;
  else
    if not exists (select 1 from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
                    where m.grupo_id = v.grupo_atribuido_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null) then
      raise exception 'grupo sem coordenador' using errcode = '23514';
    end if;
    insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
    select p.id, v.id, v.numero || ' foi escalado para a coordenação', 'Um agente do grupo pediu o apoio da coordenação.'
      from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
     where m.grupo_id = v.grupo_atribuido_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null
       and p.id <> v_uid -- hierárquico: sem o autor
       and p.lote_demo_id is not distinct from v.lote_demo_id -- hierárquico: lote
    ;
    get diagnostics v_avisados = row_count;
    v_rotulo := 'hierárquico';
  end if;
  insert into public.escalonamentos (tarefa_id, tipo, nivel, grupo_de_id, grupo_para_id, autor_id, lote_demo_id)
  values (v.id, p_tipo, case when p_tipo = 'funcional' then p_nivel end, v.grupo_atribuido_id,
          case when p_tipo = 'funcional' then p_grupo_destino_id end, v_uid, v.lote_demo_id)
  returning id into v_escalonamento;
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
  values (v.id, v_uid, 'escalado', 'interna',
          case when p_tipo = 'funcional' then 'Escalado para outro grupo (' || p_nivel || ')' else 'Escalado para a coordenação' end,
          jsonb_build_object('tipo', p_tipo, 'nivel', case when p_tipo = 'funcional' then p_nivel end,
                             'grupo_de', v.grupo_atribuido_id,
                             'grupo_para', case when p_tipo = 'funcional' then p_grupo_destino_id end,
                             'escalonamento_id', v_escalonamento),
          v.lote_demo_id);
  insert into public.notas_privadas (tarefa_id, autor_id, corpo, lote_demo_id)
  values (v.id, v_uid, 'Escalado (' || v_rotulo || '): ' || btrim(p_motivo), v.lote_demo_id);
  return jsonb_build_object('id', v.id, 'versao', (select t.versao from public.tarefas t where t.id = v.id),
                            'escalonamento_id', v_escalonamento, 'avisados', v_avisados,
                            'visivel', privado.pode_ver_tarefa(v.id));
end;
$$;
revoke execute on function public.escalar_registro(bigint, integer, text, text, bigint, text, uuid) from public, anon, service_role;
grant execute on function public.escalar_registro(bigint, integer, text, text, bigint, text, uuid) to authenticated;
