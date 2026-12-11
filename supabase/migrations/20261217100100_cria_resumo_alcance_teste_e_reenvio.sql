-- =====================================================================
-- Spec 0017, parte 2: o resumo da hora, o alcance das regras no despacho,
-- o filtro por grupo do webhook, o teste, o reenvio e o canal com
-- problema. Só aditiva (R10): as funções recriadas mantêm a assinatura.
--
-- privado.reservar_eventos e privado.enfileirar_webhooks são cópias
-- inteiras da última versão (20261206120000 e 20261214100200) com as
-- mudanças marcadas "spec 0017". Nenhuma função que uma prova sabota é
-- recriada (reservar_envios da Prova 4 fica como está).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. O que conta no limite de 20 e-mails por hora (RF-Z02, RN-463)
-- ---------------------------------------------------------------------
-- Aprovação (pedida, decidida, lembrete), incidente grave (lido no banco
-- pelo registro), o próprio resumo e o teste para mim não contam.
create or replace function privado.email_conta_no_limite(p_tipo_evento text, p_tarefa bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not (
    coalesce(p_tipo_evento, '') in ('notificacao.resumo', 'notificacao.teste')
    or coalesce(p_tipo_evento, '') like 'aprovacao.%'
    or coalesce(p_tipo_evento, '') like '%.aprovacao\_solicitada'
    or coalesce(p_tipo_evento, '') like '%.aprovacao\_decidida'
    or (p_tarefa is not null and exists (select 1 from public.incidentes i where i.id = p_tarefa and i.incidente_grave)));
$$;
revoke execute on function privado.email_conta_no_limite(text, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Resumo da hora (RF-Z03, RN-463, divergências 1 e 4)
-- ---------------------------------------------------------------------
-- Para cada endereço com linhas retidas de uma hora que já acabou: um
-- resumo com id_evento determinístico (endereço e hora; o tique repetido
-- não duplica) e as retidas passam a resumida. Destinatário inativo,
-- anonimizado ou de lote de demonstração: as retidas viram suprimida.
create or replace function privado.gerar_resumos_email(p_agora timestamptz default now(), p_lote integer default 200)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_virada timestamptz := date_trunc('hour', coalesce(p_agora, now()) at time zone 'UTC') at time zone 'UTC';
  g record;
  p record;
  v_ids bigint[];
  v_n integer;
  v_m integer;
  v_lista text;
  v_corpo text;
  v_assunto text;
  v_id_evento uuid;
  v_resumos integer := 0;
  v_suprimidas integer := 0;
  v_resumidas integer := 0;
begin
  for g in
    select lower(f.destino) as dest, date_trunc('hour', f.criado_em at time zone 'UTC') as hora
      from public.fila_envios f
     where f.estado = 'retida' and f.canal = 'email' and f.criado_em < v_virada
     group by 1, 2
     order by 2, 1
     limit greatest(least(coalesce(p_lote, 200), 1000), 1)
  loop
    select array_agg(f.id order by f.id) into v_ids
      from public.fila_envios f
     where f.estado = 'retida' and f.canal = 'email' and lower(f.destino) = g.dest
       and date_trunc('hour', f.criado_em at time zone 'UTC') = g.hora;
    perform 1 from public.fila_envios f where f.id = any (v_ids) for update;
    select x.id, x.ativo, x.anonimizado_em, x.lote_demo_id into p
      from public.perfis x
     where x.id = (select max(f.destinatario_id::text)::uuid from public.fila_envios f where f.id = any (v_ids));
    if p.id is not null and (not p.ativo or p.anonimizado_em is not null or p.lote_demo_id is not null) then
      update public.fila_envios set estado = 'suprimida', motivo_supressao = 'destinatario_inativo'
       where id = any (v_ids) and estado = 'retida';
      get diagnostics v_n = row_count;
      v_suprimidas := v_suprimidas + v_n;
      continue;
    end if;
    v_n := cardinality(v_ids);
    select count(distinct f.tarefa_id) into v_m from public.fila_envios f where f.id = any (v_ids);
    select string_agg('- ' || coalesce(t.numero || ': ', '') || coalesce(nullif(btrim(f.assunto), ''), 'Atualização'),
                      E'\n' order by f.id)
      into v_lista
      from (select * from public.fila_envios x where x.id = any (v_ids) order by x.id limit 50) f
      left join public.tarefas t on t.id = f.tarefa_id;
    v_assunto := 'Você tem ' || v_n || case when v_n = 1 then ' atualização' else ' atualizações' end
                 || case when v_m = 0 then ' do FeedSM'
                         else ' em ' || v_m || case when v_m = 1 then ' registro' else ' registros' end end;
    v_corpo := v_assunto || E'.\n\n' || coalesce(v_lista, '')
               || case when v_n > 50 then E'\n- e mais ' || (v_n - 50) || '.' else '' end
               || E'\n\nVocê recebeu este resumo porque passou de 20 e-mails do FeedSM nesta hora.'
               || E'\n\nMensagem automática do FeedSM.';
    v_id_evento := md5('resumo:' || g.dest || ':' || g.hora::text)::uuid;
    insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo, detalhes)
    select v_id_evento, 'notificacao.resumo', 'email', min(f.destino), p.id, left(v_assunto, 300), left(v_corpo, 50000),
           jsonb_build_object('retidas', v_n)
      from public.fila_envios f where f.id = any (v_ids)
    on conflict (id_evento, canal, destino) do nothing;
    if found then
      v_resumos := v_resumos + 1;
    end if;
    update public.fila_envios
       set estado = 'resumida', detalhes = detalhes || jsonb_build_object('resumo', v_id_evento::text)
     where id = any (v_ids) and estado = 'retida';
    get diagnostics v_n = row_count;
    v_resumidas := v_resumidas + v_n;
  end loop;
  return jsonb_build_object('resumos', v_resumos, 'resumidas', v_resumidas, 'suprimidas', v_suprimidas);
end;
$$;
revoke execute on function privado.gerar_resumos_email(timestamptz, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Reserva de eventos com o alcance das regras (RF-Z05, RF-Z06)
-- ---------------------------------------------------------------------
-- Cópia de 20261206120000 com as mudanças da spec 0017: as regras que não
-- casam com o registro saem do cálculo (também os canais de SLA), e os
-- destinatários extras das regras que casam (pessoas, membros dos grupos,
-- dono do serviço) entram pelos mesmos filtros de perfil, de lote, de
-- permissão e de autor.
create or replace function privado.reservar_eventos(p_lote integer default 100, p_tarefa_id bigint default null)
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e          record;
  t          record;
  v_sla      boolean;
  v_canais_sla text[];
  v_dest     jsonb;
  v_supr     integer;
  d          record;
  v_interno  boolean;
  v_canais   text[];
begin
  for e in
    select ea.* from public.eventos_atividade ea
     where ea.despachado_em is null and (p_tarefa_id is null or ea.tarefa_id = p_tarefa_id)
     order by ea.id
     limit greatest(least(p_lote, 500), 1)
     for update skip locked
  loop
    select x.id, x.numero, x.titulo, x.tipo, x.prioridade, x.sensivel, x.estado, x.solicitante_id,
           x.responsavel_id, x.grupo_atribuido_id, x.servico_id, x.lote_demo_id
      into t from public.tarefas x where x.id = e.tarefa_id;
    v_sla := e.tipo_evento in ('sla_alerta', 'sla_violado');
    v_interno := e.visibilidade = 'interna';
    -- spec 0017: só as regras que casam com o registro.
    select coalesce(array_agg(distinct c), '{app,email}') into v_canais_sla
      from public.regras_notificacao rn, unnest(rn.canais) c
     where rn.ativo and rn.evento = e.tipo_evento and (rn.tipo_registro is null or rn.tipo_registro = t.tipo)
       and privado.regra_casa(rn.condicoes, t.id);
    v_dest := '[]'::jsonb;
    v_supr := 0;
    for d in
      with casadas as (
        select rn.* from public.regras_notificacao rn
         where rn.ativo and rn.evento = e.tipo_evento
           and (rn.tipo_registro is null or rn.tipo_registro = t.tipo)
           and privado.regra_casa(rn.condicoes, t.id)
      ), papeis as (
        select x.papel, v_canais_sla as canais
          from jsonb_array_elements_text(coalesce(e.dados -> 'notificar', '[]'::jsonb)) as x (papel)
         where v_sla
        union all
        select x.papel, rn.canais
          from casadas rn, unnest(rn.destinatarios) as x (papel)
         where not v_sla
      ), coordenadores as (
        select m.usuario_id from public.membros_grupo m
         join public.perfis p on p.id = m.usuario_id
         where m.grupo_id = t.grupo_atribuido_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null
           and p.lote_demo_id is not distinct from t.lote_demo_id
      ), alvo as (
        select t.solicitante_id as uid, pa.canais, false as admin from papeis pa where pa.papel = 'solicitante'
        union all
        select t.responsavel_id, pa.canais, false from papeis pa where pa.papel = 'responsavel'
        union all
        select pt.usuario_id, pa.canais, false from papeis pa
          join public.participantes_tarefa pt on pt.tarefa_id = t.id and pt.papel = pa.papel
         where pa.papel in ('beneficiario', 'observador', 'aprovador')
        union all
        select m.usuario_id, pa.canais, false from papeis pa
          join public.membros_grupo m on m.grupo_id = t.grupo_atribuido_id
         where pa.papel = 'grupo_atribuido'
        union all
        select c.usuario_id, pa.canais, false from papeis pa, coordenadores c where pa.papel = 'coordenador'
        union all
        -- RN-326: grupo sem coordenador ativo, avisa os administradores.
        select pu.usuario_id, pa.canais, true from papeis pa
          join public.papeis_usuario pu on pu.papel = 'administrador'
         where pa.papel = 'coordenador' and not exists (select 1 from coordenadores)
        -- spec 0017 (RN-471): destinatários extras das regras que casam.
        union all
        select x.uid, rn.canais, false from casadas rn, unnest(rn.pessoas) as x (uid)
        union all
        select m.usuario_id, rn.canais, false from casadas rn
          join public.membros_grupo m on m.grupo_id = any (rn.grupos_destino)
        union all
        select s.dono_id, rn.canais, false from casadas rn
          join public.servicos s on s.id = t.servico_id
         where rn.dono_servico
      )
      select a.uid, p.nome, p.email, bool_and(a.admin) as so_admin,
             array(select distinct c from unnest(array_agg(a.canais)) c order by c) as canais,
             (p.id is not null and p.ativo and p.anonimizado_em is null
               and p.lote_demo_id is not distinct from t.lote_demo_id) as perfil_ok
        from alvo a left join public.perfis p on p.id = a.uid
       where a.uid is not null and a.uid is distinct from e.ator_id   -- RN-599: o autor não recebe
       group by a.uid, p.id, p.nome, p.email, p.ativo, p.anonimizado_em, p.lote_demo_id
    loop
      if not d.perfil_ok
         or not privado.destinatario_pode(d.uid, t.id, v_interno and not d.so_admin) then
        v_supr := v_supr + 1;
        continue;
      end if;
      v_canais := d.canais;
      -- RN-580: aviso de nota privada nunca por e-mail.
      if e.tipo_evento = 'nota_privada' then
        v_canais := array_remove(v_canais, 'email');
      end if;
      if cardinality(v_canais) = 0 then
        continue;
      end if;
      v_dest := v_dest || jsonb_build_array(jsonb_build_object(
        'perfil_id', d.uid, 'nome', d.nome, 'email', d.email, 'canais', to_jsonb(v_canais)));
    end loop;
    return next jsonb_build_object(
      'evento', jsonb_build_object('id', e.id, 'id_evento', e.id_evento, 'tarefa_id', e.tarefa_id,
                                   'tipo_evento', e.tipo_evento, 'visibilidade', e.visibilidade,
                                   'resumo', e.resumo, 'dados', e.dados, 'ator_id', e.ator_id,
                                   'criado_em', e.criado_em),
      'registro', jsonb_build_object('id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'tipo', t.tipo,
                                     'prioridade', t.prioridade, 'sensivel', t.sensivel, 'estado', t.estado),
      'destinatarios', v_dest,
      'suprimidos', v_supr);
  end loop;
end;
$$;
revoke execute on function privado.reservar_eventos(integer, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Webhooks com filtro por grupo (RF-Z08, RF-381)
-- ---------------------------------------------------------------------
-- Cópia de 20261214100200 com uma mudança da spec 0017: assinatura com
-- grupos só recebe registro atribuído a um deles.
create or replace function privado.enfileirar_webhooks(p_evento_id bigint) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  e public.eventos_atividade;
  v_tipo text;
  v_grupo bigint;
  v_evento text;
  v_carga jsonb;
  n integer;
begin
  select * into e from public.eventos_atividade x where x.id = p_evento_id;
  if not found or e.tipo_evento = 'nota_privada' or e.lote_demo_id is not null then
    return 0;
  end if;
  select t.tipo, t.grupo_atribuido_id into v_tipo, v_grupo from public.tarefas t where t.id = e.tarefa_id;
  v_evento := privado.evento_de_webhook(v_tipo, e.tipo_evento, e.dados);
  v_carga := privado.carga_webhook(e.tarefa_id);
  if v_evento is null or v_carga is null then
    return 0;
  end if;
  insert into public.entregas_webhook (id_evento, webhook_id, evento, tarefa_id, carga)
  select e.id_evento, w.id, v_evento, e.tarefa_id, v_carga
    from public.webhooks_saida w
   where w.estado = 'ativa' and v_evento = any (w.eventos)
     and (cardinality(w.tipos_registro) = 0 or v_tipo = any (w.tipos_registro))
     and (cardinality(w.grupos) = 0 or v_grupo = any (w.grupos))
  on conflict (id_evento, webhook_id) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function privado.enfileirar_webhooks(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Canal com problema (RF-Z12, RN-470, divergência 8)
-- ---------------------------------------------------------------------
-- Chamada pela etapa envios depois da falha definitiva: só marca linha de
-- e-mail em dead_letter com destinatário. O código vem do adaptador (curto,
-- sem dado pessoal, o mesmo de fila_envios.ultimo_erro).
create or replace function privado.marcar_canal_com_problema(p_envio bigint, p_codigo text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  f public.fila_envios;
begin
  select * into f from public.fila_envios x where x.id = p_envio;
  if not found or f.estado <> 'dead_letter' or f.canal <> 'email' or f.destinatario_id is null then
    return false;
  end if;
  insert into privado.canais_com_problema (usuario_id, canal, codigo)
  values (f.destinatario_id, f.canal, left(coalesce(nullif(btrim(p_codigo), ''), 'falha_definitiva'), 60))
  on conflict (usuario_id, canal) do update set codigo = excluded.codigo, desde = now();
  return true;
end;
$$;
revoke execute on function privado.marcar_canal_com_problema(bigint, text) from public, anon, authenticated;

-- O primeiro envio bem-sucedido ao mesmo destinatário e canal desmarca.
create or replace function privado.desmarcar_canal_com_problema() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from privado.canais_com_problema where usuario_id = new.destinatario_id and canal = new.canal;
  return null;
end;
$$;
revoke execute on function privado.desmarcar_canal_com_problema() from public, anon, authenticated;
create or replace trigger trg_fila_envios_desmarcar_problema after update of estado on public.fila_envios
  for each row when (new.estado = 'enviado' and old.estado is distinct from 'enviado' and new.destinatario_id is not null)
  execute function privado.desmarcar_canal_com_problema();

-- ---------------------------------------------------------------------
-- 6. RPCs da administração (RF-Z07 a RF-Z13)
-- ---------------------------------------------------------------------
create or replace function privado.alcance_em_json(r public.regras_notificacao) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'evento', r.evento, 'condicoes', r.condicoes,
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome) order by p.nome, p.id)
                           from public.perfis p where p.id = any (r.pessoas)), '[]'::jsonb),
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome) order by g.nome, g.id)
                          from public.grupos g where g.id = any (r.grupos_destino)), '[]'::jsonb),
    'dono_servico', r.dono_servico, 'atualizado_em', r.atualizado_em);
$$;
revoke execute on function privado.alcance_em_json(public.regras_notificacao) from public, anon, authenticated;

create or replace function public.ler_alcance_regra_notificacao(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  r public.regras_notificacao;
begin
  perform privado.entrar_na_administracao(null);
  select * into r from public.regras_notificacao x where x.id = p_id;
  if not found then
    raise exception 'regra não encontrada' using errcode = 'P0002';
  end if;
  return privado.alcance_em_json(r);
end;
$$;

-- Grava condições e destinatários extras com a trava. Condição fora do
-- formato e id inexistente: 22023. Extra em regra de nota privada: o check
-- do esquema recusa (23514). O gatilho de 20261217100300 confere de novo.
create or replace function public.definir_alcance_regra_notificacao(
  p_id bigint, p_atualizado_em timestamptz, p_condicoes jsonb, p_pessoas uuid[], p_grupos bigint[],
  p_dono_servico boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.regras_notificacao;
  v_pessoas uuid[] := array(select distinct x from unnest(coalesce(p_pessoas, '{}')) x where x is not null order by x);
  v_grupos bigint[] := array(select distinct x from unnest(coalesce(p_grupos, '{}')) x where x is not null order by x);
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if privado.condicoes_de_regra_invalidas(coalesce(p_condicoes, '{}'::jsonb)) is not null
     or cardinality(v_pessoas) > 50 or cardinality(v_grupos) > 20
     or exists (select 1 from unnest(v_pessoas) x left join public.perfis p on p.id = x
                 where p.id is null or p.anonimizado_em is not null)
     or exists (select 1 from unnest(v_grupos) x left join public.grupos g on g.id = x where g.id is null) then
    raise exception 'alcance inválido' using errcode = '22023';
  end if;
  select * into r from public.regras_notificacao x where x.id = p_id for update;
  if not found then
    raise exception 'regra não encontrada' using errcode = 'P0002';
  end if;
  if r.atualizado_em is distinct from p_atualizado_em then
    raise exception 'regra alterada' using errcode = '40001';
  end if;
  update public.regras_notificacao
     set condicoes = coalesce(p_condicoes, '{}'::jsonb), pessoas = v_pessoas, grupos_destino = v_grupos,
         dono_servico = coalesce(p_dono_servico, false)
   where id = p_id returning * into r;
  return privado.alcance_em_json(r);
end;
$$;

create or replace function public.ler_grupos_webhook_saida(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  w public.webhooks_saida;
begin
  perform privado.entrar_na_administracao(null);
  select * into w from public.webhooks_saida x where x.id = p_id;
  if not found then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', w.id,
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome) order by g.nome, g.id)
                          from public.grupos g where g.id = any (w.grupos)), '[]'::jsonb),
    'atualizado_em', w.atualizado_em);
end;
$$;

create or replace function public.definir_grupos_webhook_saida(p_id bigint, p_grupos bigint[], p_atualizado_em timestamptz,
                                                               p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  w public.webhooks_saida;
  v_grupos bigint[] := array(select distinct x from unnest(coalesce(p_grupos, '{}')) x where x is not null order by x);
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if cardinality(v_grupos) > 50
     or exists (select 1 from unnest(v_grupos) x left join public.grupos g on g.id = x where g.id is null) then
    raise exception 'grupos inválidos' using errcode = '22023';
  end if;
  select * into w from public.webhooks_saida x where x.id = p_id for update;
  if not found then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  if w.atualizado_em is distinct from p_atualizado_em then
    raise exception 'webhook alterado' using errcode = '40001';
  end if;
  update public.webhooks_saida set grupos = v_grupos where id = p_id returning * into w;
  return public.ler_grupos_webhook_saida(p_id);
end;
$$;

-- Teste para mim (RF-Z09): só modelo de e-mail; o endereço sai de perfis,
-- nunca de quem chama; valores de exemplo fixos, sem registro real.
create or replace function public.enviar_teste_modelo(p_id bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  m public.modelos_mensagem;
  v_email text;
  v_valores constant jsonb := jsonb_build_object(
    'registro.numero', 'INC0000000', 'registro.tipo', 'incidente', 'registro.titulo', 'Registro de teste',
    'registro.estado', 'novo', 'registro.prioridade', 'P3', 'evento.frase', 'Este é um envio de teste.',
    'link', 'https://exemplo.invalid/teste', 'pessoa.nome', 'Pessoa de teste',
    'aviso.titulo', 'Aviso de teste', 'aviso.texto', 'Este é um envio de teste.');
  v_assunto text;
  v_corpo text;
begin
  select * into m from public.modelos_mensagem x where x.id = p_id;
  if not found then
    raise exception 'modelo não encontrado' using errcode = 'P0002';
  end if;
  if m.canal <> 'email' then
    raise exception 'modelo sem e-mail' using errcode = '22023';
  end if;
  select p.email into v_email from public.perfis p where p.id = v_uid and p.ativo and p.anonimizado_em is null;
  if char_length(coalesce(v_email, '')) < 3 then
    raise exception 'sem e-mail' using errcode = '22023';
  end if;
  v_assunto := left('[Teste] ' || coalesce(nullif(btrim(privado.renderizar_modelo(m.assunto, v_valores)), ''), m.codigo), 300);
  v_corpo := left(privado.renderizar_modelo(m.corpo, v_valores), 50000);
  if btrim(v_corpo) = '' then
    v_corpo := 'Envio de teste do modelo ' || m.codigo || '.';
  end if;
  insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, modelo_id, assunto, corpo)
  values (gen_random_uuid(), 'notificacao.teste', 'email', v_email, v_uid, m.id, v_assunto, v_corpo);
  perform privado.registrar_acao_de_pessoas('modelo_testado', 'modelos_mensagem', m.id::text, '{}'::jsonb);
  return jsonb_build_object('enfileirado', true);
end;
$$;

-- Evento de teste do webhook (RF-Z10): carga sintética, sem registro.
create or replace function public.enviar_evento_teste_webhook(p_id bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  w public.webhooks_saida;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into w from public.webhooks_saida x where x.id = p_id;
  if not found then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  if w.estado <> 'ativa' then
    raise exception 'webhook inativo' using errcode = '22023';
  end if;
  insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga)
  values (w.id, 'feedsm.teste', null,
          jsonb_build_object('teste', true, 'mensagem', 'Evento de teste do FeedSM.', 'ocorrido_em', now()));
  perform privado.registrar_acao_de_pessoas('webhook_testado', 'webhooks_saida', w.id::text, '{}'::jsonb);
  return jsonb_build_object('enfileirada', true);
end;
$$;

-- Tentar agora (RF-Z11): só falhou e dead_letter; desmarca o canal.
create or replace function public.reenviar_envio(p_id bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  f public.fila_envios;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into f from public.fila_envios x where x.id = p_id for update;
  if not found then
    raise exception 'envio não encontrado' using errcode = 'P0002';
  end if;
  if f.estado not in ('falhou', 'dead_letter') then
    raise exception 'envio não reenviável' using errcode = '22023';
  end if;
  update public.fila_envios set estado = 'pendente', tentativas = 0, proxima_tentativa_em = now() where id = p_id;
  if f.destinatario_id is not null then
    delete from privado.canais_com_problema where usuario_id = f.destinatario_id and canal = f.canal;
  end if;
  perform privado.registrar_acao_de_pessoas('envio_reenviado', 'fila_envios', f.id::text,
                                            jsonb_build_object('canal', f.canal, 'estado_anterior', f.estado));
  return jsonb_build_object('reenviado', true);
end;
$$;

-- Leitura (RF-Z13): administrador ou auditor; sem endereço.
create or replace function public.ler_canais_com_problema() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.exigir_consulta_de_pessoas();
  return coalesce((
    select jsonb_agg(jsonb_build_object('usuario_id', c.usuario_id, 'nome', p.nome, 'canal', c.canal,
                                        'codigo', c.codigo, 'desde', c.desde) order by c.desde desc, p.nome)
      from privado.canais_com_problema c join public.perfis p on p.id = c.usuario_id), '[]'::jsonb);
end;
$$;

do $$
declare
  v_funcao text;
begin
  foreach v_funcao in array array[
    'public.ler_alcance_regra_notificacao(bigint)',
    'public.definir_alcance_regra_notificacao(bigint, timestamptz, jsonb, uuid[], bigint[], boolean, uuid)',
    'public.ler_grupos_webhook_saida(bigint)',
    'public.definir_grupos_webhook_saida(bigint, bigint[], timestamptz, uuid)',
    'public.enviar_teste_modelo(bigint, uuid)',
    'public.enviar_evento_teste_webhook(bigint, uuid)',
    'public.reenviar_envio(bigint, uuid)',
    'public.ler_canais_com_problema()']
  loop
    execute format('revoke execute on function %s from public, anon', v_funcao);
    execute format('grant execute on function %s to authenticated', v_funcao);
  end loop;
end;
$$;
