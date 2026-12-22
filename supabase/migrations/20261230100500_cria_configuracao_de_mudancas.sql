-- =====================================================================
-- Spec 0027 (RF-PB32): a configuração de mudanças pela tela. Leitura para
-- gestor e administrador, gravação do modelo conferida por `atualizado_em`,
-- alteração e remoção de congelamento conferidas por `versao`, perfil de
-- demonstração recusado e trilha nas quatro tabelas. As três RPCs antigas
-- são cópias de 20261209100000 com a mesma assinatura (R10).
-- =====================================================================

alter table public.congelamentos_mudanca add column if not exists versao integer not null default 1;

drop trigger if exists trg_auditoria_modelos_mudanca on public.modelos_mudanca;
create trigger trg_auditoria_modelos_mudanca after insert or update or delete on public.modelos_mudanca
  for each row execute function privado.registrar_auditoria();
drop trigger if exists trg_auditoria_congelamentos_mudanca on public.congelamentos_mudanca;
create trigger trg_auditoria_congelamentos_mudanca after insert or update or delete on public.congelamentos_mudanca
  for each row execute function privado.registrar_auditoria();
drop trigger if exists trg_auditoria_tarefas_modelo_mudanca on public.tarefas_modelo_mudanca;
create trigger trg_auditoria_tarefas_modelo_mudanca after insert or update or delete on public.tarefas_modelo_mudanca
  for each row execute function privado.registrar_auditoria();
drop trigger if exists trg_auditoria_servicos_congelamento on public.servicos_congelamento;
create trigger trg_auditoria_servicos_congelamento after insert or update or delete on public.servicos_congelamento
  for each row execute function privado.registrar_auditoria();

create or replace function public.ler_configuracao_de_mudancas() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid;
  v_gestor boolean;
  v_admin boolean;
begin
  v_uid := privado.exigir_sessao_ativa();
  v_gestor := privado.tem_papel('gestor_de_mudancas');
  v_admin := privado.tem_papel('administrador');
  if not (v_gestor or v_admin) then
    raise exception 'só o gestor de mudanças ou o administrador' using errcode = '42501';
  end if;
  if (select privado.perfil_demo_isolado()) then
    raise exception 'perfil de demonstração não lê a configuração' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'pode_editar_modelos', v_gestor,
    'pode_gerir_congelamentos', true,
    'modelos', coalesce((
      select jsonb_agg(x.linha order by x.nome, x.id) from (
        select m.id, m.nome, jsonb_build_object(
          'id', m.id, 'nome', m.nome, 'descricao', m.descricao, 'servico_id', m.servico_id, 'servico', s.nome,
          'grupo_id', m.grupo_id, 'grupo', g.nome, 'plano_implementacao', m.plano_implementacao,
          'plano_teste', m.plano_teste, 'plano_reversao', m.plano_reversao,
          'tempo_reversao_minutos', m.tempo_reversao_minutos, 'janela_maxima_minutos', m.janela_maxima_minutos,
          'situacao', m.situacao, 'justificativa_situacao', m.justificativa_situacao,
          'ativado_por', q.nome, 'ativado_em', m.ativado_em, 'atualizado_em', m.atualizado_em::text,
          'usos', (select count(*) from public.mudancas u where u.modelo_id = m.id),
          'tarefas', coalesce((select jsonb_agg(jsonb_build_object(
                        'ordem', c.ordem, 'titulo', c.titulo, 'fase', c.fase, 'grupo_id', c.grupo_id) order by c.ordem, c.id)
                       from public.tarefas_modelo_mudanca c where c.modelo_id = m.id), '[]'::jsonb)) as linha
          from public.modelos_mudanca m
          left join public.servicos s on s.id = m.servico_id
          left join public.grupos g on g.id = m.grupo_id
          left join public.perfis q on q.id = m.ativado_por_id
         order by m.nome, m.id limit 100) x), '[]'::jsonb),
    'congelamentos', coalesce((
      select jsonb_agg(x.linha order by x.inicio desc, x.id desc) from (
        select c.id, c.inicio, jsonb_build_object(
          'id', c.id, 'nome', c.nome, 'inicio', c.inicio, 'fim', c.fim, 'todos_servicos', c.todos_servicos,
          'motivo', c.motivo, 'versao', c.versao, 'criado_por', q.nome,
          'servicos', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome) order by s.nome)
                        from public.servicos_congelamento sc join public.servicos s on s.id = sc.servico_id
                       where sc.congelamento_id = c.id), '[]'::jsonb)) as linha
          from public.congelamentos_mudanca c
          left join public.perfis q on q.id = c.criado_por_id
         order by c.inicio desc, c.id desc limit 200) x), '[]'::jsonb),
    'servicos', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome) order by s.nome, s.id)
        from public.servicos s where s.lote_demo_id is null), '[]'::jsonb),
    'grupos', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome) order by g.nome, g.id)
        from public.grupos g where g.ativo and g.lote_demo_id is null), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.ler_configuracao_de_mudancas() from public, anon, service_role;
grant execute on function public.ler_configuracao_de_mudancas() to authenticated;

-- Grava o modelo conferindo que ninguém gravou depois da leitura; delega às
-- duas RPCs da spec 0009.
create or replace function public.salvar_modelo_conferido(
  p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_tarefas jsonb, p_situacao text,
  p_justificativa text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid;
  v_id bigint;
  v_atual timestamptz;
  v_situacao text;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  if privado.perfil_demo_isolado() then
    raise exception 'perfil de demonstração não configura a instalação' using errcode = '42501';
  end if;
  if p_id is not null then
    select m.atualizado_em into v_atual from public.modelos_mudanca m where m.id = p_id for update;
    if not found then
      raise exception 'modelo não encontrado' using errcode = 'P0002';
    end if;
  end if;
  if v_atual is distinct from p_atualizado_em then
    raise exception 'modelo alterado por outra pessoa' using errcode = '40001';
  end if;
  v_id := (public.salvar_modelo_mudanca(p_id, p_dados, p_tarefas) ->> 'id')::bigint;
  select m.situacao into v_situacao from public.modelos_mudanca m where m.id = v_id;
  if p_situacao is not null and p_situacao is distinct from v_situacao then
    perform public.definir_situacao_modelo(v_id, p_situacao, p_justificativa);
  end if;
  return (select jsonb_build_object('id', m.id, 'atualizado_em', m.atualizado_em::text)
            from public.modelos_mudanca m where m.id = v_id);
end;
$$;
revoke execute on function public.salvar_modelo_conferido(bigint, timestamptz, jsonb, jsonb, text, text) from public, anon, service_role;
grant execute on function public.salvar_modelo_conferido(bigint, timestamptz, jsonb, jsonb, text, text) to authenticated;

create or replace function public.alterar_congelamento(
  p_id bigint, p_versao integer, p_nome text, p_inicio timestamptz, p_fim timestamptz, p_servicos bigint[], p_motivo text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid;
  v public.congelamentos_mudanca;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not (privado.tem_papel('gestor_de_mudancas') or privado.tem_papel('administrador')) then
    raise exception 'só o gestor de mudanças ou o administrador' using errcode = '42501';
  end if;
  if privado.perfil_demo_isolado() then
    raise exception 'perfil de demonstração não configura a instalação' using errcode = '42501';
  end if;
  select c.* into v from public.congelamentos_mudanca c where c.id = p_id for update;
  if not found then
    raise exception 'congelamento não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'congelamento alterado por outra pessoa' using errcode = '40001';
  end if;
  if v.fim < now() then
    raise exception 'congelamento encerrado não muda' using errcode = '23514';
  end if;
  if p_inicio is null or p_fim is null or p_fim <= p_inicio or cardinality(coalesce(p_servicos, '{}')) > 50 then
    raise exception 'congelamento inválido' using errcode = '22023';
  end if;
  if p_fim <= now() then
    raise exception 'o fim não vai para o passado' using errcode = '22023';
  end if;
  update public.congelamentos_mudanca
     set nome = btrim(p_nome), inicio = p_inicio, fim = p_fim, motivo = btrim(p_motivo),
         todos_servicos = coalesce(cardinality(p_servicos), 0) = 0, versao = versao + 1
   where id = p_id;
  delete from public.servicos_congelamento where congelamento_id = p_id;
  insert into public.servicos_congelamento (congelamento_id, servico_id)
  select distinct p_id, x from unnest(coalesce(p_servicos, '{}')) x;
  return jsonb_build_object('id', p_id, 'versao', v.versao + 1);
end;
$$;
revoke execute on function public.alterar_congelamento(bigint, integer, text, timestamptz, timestamptz, bigint[], text) from public, anon, service_role;
grant execute on function public.alterar_congelamento(bigint, integer, text, timestamptz, timestamptz, bigint[], text) to authenticated;

create or replace function public.remover_congelamento(p_id bigint, p_versao integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid;
  v public.congelamentos_mudanca;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not (privado.tem_papel('gestor_de_mudancas') or privado.tem_papel('administrador')) then
    raise exception 'só o gestor de mudanças ou o administrador' using errcode = '42501';
  end if;
  if privado.perfil_demo_isolado() then
    raise exception 'perfil de demonstração não configura a instalação' using errcode = '42501';
  end if;
  select c.* into v from public.congelamentos_mudanca c where c.id = p_id for update;
  if not found then
    raise exception 'congelamento não encontrado' using errcode = 'P0002';
  end if;
  if v.versao is distinct from p_versao then
    raise exception 'congelamento alterado por outra pessoa' using errcode = '40001';
  end if;
  if v.fim < now() then
    raise exception 'congelamento encerrado não se remove' using errcode = '23514';
  end if;
  delete from public.congelamentos_mudanca where id = p_id;
  return jsonb_build_object('id', p_id);
end;
$$;
revoke execute on function public.remover_congelamento(bigint, integer) from public, anon, service_role;
grant execute on function public.remover_congelamento(bigint, integer) to authenticated;

create or replace function public.criar_congelamento(
  p_nome text, p_inicio timestamptz, p_fim timestamptz, p_servicos bigint[], p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_id  bigint;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not (privado.tem_papel('gestor_de_mudancas') or privado.tem_papel('administrador')) then
    raise exception 'só o gestor de mudanças ou o administrador' using errcode = '42501';
  end if;
  if privado.perfil_demo_isolado() then
    raise exception 'perfil de demonstração não configura a instalação' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null or p_fim <= p_inicio or cardinality(coalesce(p_servicos, '{}')) > 50 then
    raise exception 'congelamento inválido' using errcode = '22023';
  end if;
  insert into public.congelamentos_mudanca (nome, inicio, fim, todos_servicos, motivo, criado_por_id)
  values (btrim(p_nome), p_inicio, p_fim, coalesce(cardinality(p_servicos), 0) = 0, btrim(p_motivo), v_uid)
  returning id into v_id;
  insert into public.servicos_congelamento (congelamento_id, servico_id)
  select distinct v_id, x from unnest(coalesce(p_servicos, '{}')) x;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke execute on function public.criar_congelamento(text, timestamptz, timestamptz, bigint[], text) from public, anon;
grant execute on function public.criar_congelamento(text, timestamptz, timestamptz, bigint[], text) to authenticated;

create or replace function public.salvar_modelo_mudanca(p_id bigint, p_dados jsonb, p_tarefas jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint := p_id;
  v_uid uuid;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  if privado.perfil_demo_isolado() then
    raise exception 'perfil de demonstração não configura a instalação' using errcode = '42501';
  end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object'
     or (p_tarefas is not null and jsonb_typeof(p_tarefas) <> 'array') then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  begin
    if v_id is null then
      insert into public.modelos_mudanca (nome, descricao, servico_id, grupo_id, plano_implementacao, plano_teste,
                                          plano_reversao, tempo_reversao_minutos, janela_maxima_minutos)
      values (btrim(p_dados ->> 'nome'), p_dados ->> 'descricao', (p_dados ->> 'servico_id')::bigint,
              (p_dados ->> 'grupo_id')::bigint, p_dados ->> 'plano_implementacao', p_dados ->> 'plano_teste',
              p_dados ->> 'plano_reversao', (p_dados ->> 'tempo_reversao_minutos')::integer,
              (p_dados ->> 'janela_maxima_minutos')::integer)
      returning id into v_id;
    else
      update public.modelos_mudanca m
         set nome = coalesce(btrim(p_dados ->> 'nome'), m.nome),
             descricao = coalesce(p_dados ->> 'descricao', m.descricao),
             servico_id = coalesce((p_dados ->> 'servico_id')::bigint, m.servico_id),
             grupo_id = coalesce((p_dados ->> 'grupo_id')::bigint, m.grupo_id),
             plano_implementacao = coalesce(p_dados ->> 'plano_implementacao', m.plano_implementacao),
             plano_teste = coalesce(p_dados ->> 'plano_teste', m.plano_teste),
             plano_reversao = coalesce(p_dados ->> 'plano_reversao', m.plano_reversao),
             tempo_reversao_minutos = coalesce((p_dados ->> 'tempo_reversao_minutos')::integer, m.tempo_reversao_minutos),
             janela_maxima_minutos = coalesce((p_dados ->> 'janela_maxima_minutos')::integer, m.janela_maxima_minutos),
             atualizado_em = now()
       where m.id = v_id;
      if not found then
        raise exception 'modelo não encontrado' using errcode = 'P0002';
      end if;
    end if;
    if p_tarefas is not null then
      if jsonb_array_length(p_tarefas) > 50 then
        raise exception 'até 50 tarefas' using errcode = '22023';
      end if;
      delete from public.tarefas_modelo_mudanca where modelo_id = v_id;
      insert into public.tarefas_modelo_mudanca (modelo_id, ordem, titulo, fase, grupo_id)
      select v_id, ordinality::smallint, btrim(x ->> 'titulo'), x ->> 'fase', (x ->> 'grupo_id')::bigint
        from jsonb_array_elements(p_tarefas) with ordinality as e (x, ordinality);
    end if;
  exception
    when sqlstate 'P0002' then raise;
    when check_violation or not_null_violation or foreign_key_violation or unique_violation
         or invalid_text_representation or numeric_value_out_of_range then
      raise exception 'dados do modelo inválidos' using errcode = '22023';
  end;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke execute on function public.salvar_modelo_mudanca(bigint, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_modelo_mudanca(bigint, jsonb, jsonb) to authenticated;

create or replace function public.definir_situacao_modelo(p_id bigint, p_situacao text, p_justificativa text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid;
  v_atual text;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  if privado.perfil_demo_isolado() then
    raise exception 'perfil de demonstração não configura a instalação' using errcode = '42501';
  end if;
  select m.situacao into v_atual from public.modelos_mudanca m where m.id = p_id for update;
  if not found then
    raise exception 'modelo não encontrado' using errcode = 'P0002';
  end if;
  if p_situacao not in ('ativo', 'suspenso', 'inativo')
     or (v_atual = 'suspenso' and p_situacao = 'ativo'
         and char_length(coalesce(btrim(p_justificativa), '')) not between 10 and 500) then
    raise exception 'situação inválida' using errcode = '22023';
  end if;
  update public.modelos_mudanca
     set situacao = p_situacao, justificativa_situacao = nullif(btrim(p_justificativa), ''), atualizado_em = now(),
         ativado_por_id = case when p_situacao = 'ativo' then v_uid else ativado_por_id end,
         ativado_em = case when p_situacao = 'ativo' then now() else ativado_em end
   where id = p_id;
  return jsonb_build_object('id', p_id, 'situacao', p_situacao);
end;
$$;
revoke execute on function public.definir_situacao_modelo(bigint, text, text) from public, anon;
grant execute on function public.definir_situacao_modelo(bigint, text, text) to authenticated;
