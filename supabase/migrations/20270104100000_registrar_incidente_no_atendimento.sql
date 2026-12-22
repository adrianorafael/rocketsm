-- ---------------------------------------------------------------------
-- 20270104100000_registrar_incidente_no_atendimento.sql
-- Spec 0024, seção 17 (leva B, entrega B1; RF-IN20): o registro do
-- incidente pelo console numa transação só, o canal "presencial" e as
-- guardas que valem também pela Data API (categoria sensível e lote de
-- demonstração no registro e na troca de grupo).
--
-- public.registrar_incidente_atendimento é security invoker: a RLS de
-- tarefas, incidentes e vinculos_tarefas e a guarda do vínculo decidem o
-- que a pessoa grava. A causa (CHG) é vinculada num bloco próprio: o
-- vínculo que falha não perde o incidente.
--
-- A guarda do registro roda depois da RLS (after insert), pela mesma regra
-- da guarda do vínculo (C16): antes, ela diria a quem nem pode inserir se a
-- pessoa ou o grupo é do lote de demonstração.
--
-- As linhas que as Provas 250, 251, 252, 328, 329 e 331 trocam têm forma
-- fixa (AGENTS.md); este cabeçalho não as repete.
--
-- R10: aditiva. O check do canal só aumenta; registrar_incidente continua.
-- Mudam de resultado, de propósito, o insert de incidente pela sessão com
-- categoria sensível ou de outro lote e a troca para grupo de outro lote.
-- ---------------------------------------------------------------------

alter table public.tarefas drop constraint if exists tarefas_canal_abertura_check;
alter table public.tarefas add constraint tarefas_canal_abertura_check
  check (canal_abertura in ('portal', 'agente', 'email', 'api', 'webhook', 'monitoramento', 'chat', 'telefone',
                            'sistema', 'presencial'));

create or replace function privado.guardar_registro_de_incidente() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_dedicada boolean := coalesce((select i.demo_dedicada from public.instalacao i limit 1), false);
begin
  if not new.sensivel and exists (select 1 from public.categorias_registro c where c.id = new.categoria_id and c.sensivel) then
    raise exception 'categoria sensível no registro' using errcode = '23514';
  end if;
  if not v_dedicada and exists (select 1 from public.perfis p
                                 where p.id = new.solicitante_id and p.lote_demo_id is distinct from new.lote_demo_id) then
    raise exception 'solicitante de outro lote no registro' using errcode = '23514';
  end if;
  if not v_dedicada and exists (select 1 from public.grupos g
                                 where g.id = new.grupo_atribuido_id and g.lote_demo_id is distinct from new.lote_demo_id) then
    raise exception 'grupo de outro lote no registro' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_registro_de_incidente() from public, anon, authenticated, service_role;

drop trigger if exists trg_tarefas_registro_guardar on public.tarefas;
create trigger trg_tarefas_registro_guardar after insert on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente')
  execute function privado.guardar_registro_de_incidente();

create or replace function privado.guardar_grupo_no_lote() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false)
     and exists (select 1 from public.grupos g
                  where g.id = new.grupo_atribuido_id and g.lote_demo_id is distinct from new.lote_demo_id) then
    raise exception 'grupo de outro lote no incidente' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_grupo_no_lote() from public, anon, authenticated, service_role;

drop trigger if exists trg_tarefas_grupo_no_lote on public.tarefas;
create trigger trg_tarefas_grupo_no_lote after update of grupo_atribuido_id on public.tarefas
  for each row when (current_user = 'authenticated' and new.tipo = 'incidente'
                     and new.grupo_atribuido_id is distinct from old.grupo_atribuido_id)
  execute function privado.guardar_grupo_no_lote();

create or replace function public.registrar_incidente_atendimento(p_dados jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security invoker set search_path = '' -- registrar_incidente_atendimento
as $$
declare
  v_solicitante uuid;
  v_grupo bigint;
  v_servico bigint;
  v_categoria bigint;
  v_responsavel uuid;
  v_mudanca bigint;
  v_canal text;
  v_titulo text;
  v_id bigint;
  v_causa text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- registrar_incidente_atendimento
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_dados is null or jsonb_typeof(p_dados) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_dados) k
                 where k not in ('solicitante_id', 'canal', 'titulo', 'descricao', 'impacto', 'urgencia', 'grupo_id',
                                 'servico_id', 'categoria_id', 'responsavel_id', 'sistemas_afetados', 'mudanca_id'))
     or exists (select 1 from unnest(array['solicitante_id', 'canal', 'titulo', 'descricao', 'impacto', 'urgencia',
                                           'grupo_id']) obrigatoria
                 where nullif(btrim(p_dados ->> obrigatoria), '') is null) then
    raise exception 'dados do incidente inválidos' using errcode = '22023';
  end if;
  begin
    v_solicitante := (p_dados ->> 'solicitante_id')::uuid;
    v_responsavel := (p_dados ->> 'responsavel_id')::uuid;
    v_grupo := (p_dados ->> 'grupo_id')::bigint;
    v_servico := (p_dados ->> 'servico_id')::bigint;
    v_categoria := (p_dados ->> 'categoria_id')::bigint;
    v_mudanca := (p_dados ->> 'mudanca_id')::bigint;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'dados do incidente inválidos' using errcode = '22023';
  end;
  v_canal := p_dados ->> 'canal';
  v_titulo := btrim(p_dados ->> 'titulo');
  if v_canal not in ('telefone', 'email', 'chat', 'presencial', 'agente')
     or p_dados ->> 'impacto' not in ('alto', 'medio', 'baixo')
     or p_dados ->> 'urgencia' not in ('alta', 'media', 'baixa')
     or char_length(v_titulo) > 200
     or char_length(p_dados ->> 'descricao') > 20000
     or char_length(p_dados ->> 'sistemas_afetados') > 500 then
    raise exception 'dados do incidente inválidos' using errcode = '22023';
  end if;
  if not exists (select 1 from public.perfis p where p.id = v_solicitante and p.ativo and p.anonimizado_em is null) then
    raise exception 'solicitante inválido' using errcode = '22023';
  end if;
  if v_categoria is not null and not exists (select 1 from public.categorias_registro c
                                              where c.id = v_categoria and c.tipo = 'incidente' and c.ativo) then
    raise exception 'categoria inválida' using errcode = '22023';
  end if;
  if v_servico is not null and not exists (select 1 from public.servicos s where s.id = v_servico and s.ativo) then
    raise exception 'serviço inválido' using errcode = '22023';
  end if;
  if v_responsavel is not null and not privado.pessoa_no_grupo(v_grupo, v_responsavel) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
                              canal_abertura)
  values ('incidente', 'novo', v_titulo, p_dados ->> 'descricao', p_dados ->> 'impacto', p_dados ->> 'urgencia',
          v_solicitante, auth.uid(), v_grupo, v_responsavel, v_categoria, v_servico,
          nullif(btrim(p_dados ->> 'sistemas_afetados'), ''), v_canal);
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  insert into public.incidentes (id) values (v_id);
  begin
    if v_mudanca is not null then
      if not exists (select 1 from public.tarefas t where t.id = v_mudanca and t.tipo = 'mudanca') then
        raise exception using errcode = 'no_data_found';
      end if;
      insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (v_id, v_mudanca, 'causado_por');
      v_causa := 'vinculada';
    end if;
  exception when insufficient_privilege or check_violation or foreign_key_violation or no_data_found then
    v_causa := 'falhou';
  end;
  return (select jsonb_build_object('id', t.id, 'numero', t.numero, 'estado', t.estado, 'versao', t.versao,
                                    'prioridade', (select ti.prioridade from public.tarefas_internas ti where ti.id = t.id),
                                    'incidente_grave', (select i.incidente_grave from public.incidentes i where i.id = t.id),
                                    'causa', v_causa)
            from public.tarefas t where t.id = v_id);
end;
$$;
revoke execute on function public.registrar_incidente_atendimento(jsonb, uuid) from public, anon, service_role;
grant execute on function public.registrar_incidente_atendimento(jsonb, uuid) to authenticated;
