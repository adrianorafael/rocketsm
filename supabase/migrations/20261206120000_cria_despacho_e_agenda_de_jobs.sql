-- ---------------------------------------------------------------------
-- 20261206120000_cria_despacho_e_agenda_de_jobs.sql
-- Spec 0005: escalonamento automático do SLA, funções do despachante e do
-- envio (outbox, ADR 0020, SD-100 a SD-121), controle de execução dos jobs
-- (SD-107) e agenda do pg_cron (SD-103, SD-132).
--
-- Compatível com a versão anterior do código (R10): só funções novas e
-- privado.avaliar_slas substituída com a mesma assinatura e o mesmo retorno
-- (as chaves de contagem antigas continuam; entra 'escalonamentos').
-- Nenhuma tabela nem coluna nova. Idempotente: reaplicar não falha nem
-- duplica o job do pg_cron (qa/banco/rodar.sh aplica duas vezes).
-- Todas as funções em privado, security definer, sem execução para public,
-- anon e authenticated: só o dono (a conexão POSTGRES_URL dos jobs) e o
-- pg_cron as chamam.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Escalonamento por marco (RN-323 a RN-327, RF-231, RF-232, RF-235)
-- ---------------------------------------------------------------------
-- Devolve {notificar: [papéis], acoes: [ações aplicadas]}. O padrão de
-- fábrica vem das regras; regras_escalonamento ativas no percentual somam
-- papéis e aplicam as mutações aqui, na transação do marco, para valer com a
-- Vercel parada (spec 0005, desvio 2). Chamada só por avaliar_slas, uma vez
-- por marco (o marco só dispara se maior que ultimo_alerta_percentual).
create or replace function privado.escalonar_marco(p_relogio_id bigint, p_percentual smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v          record;
  r          record;
  v_notificar text[] := '{}';
  v_acoes    text[] := '{}';
  v_atual    text;
  v_nova     text;
  v_resp     uuid;
begin
  select rl.tarefa_id, rl.definicao_sla_id, d.metrica, t.responsavel_id, t.grupo_atribuido_id, t.lote_demo_id
    into v
    from public.relogios_sla rl
    join public.definicoes_sla d on d.id = rl.definicao_sla_id
    join public.tarefas t on t.id = rl.tarefa_id
   where rl.id = p_relogio_id;
  if not found then
    raise exception 'relógio inexistente' using errcode = 'P0002';
  end if;

  if v.metrica = 'resposta' then
    -- RN-327: o relógio de resposta só escalona em 100%, ao coordenador.
    if p_percentual = 100 then
      v_notificar := array['coordenador'];
    end if;
  elsif p_percentual = 75 then                      -- RN-324
    v_notificar := array['coordenador', 'responsavel'];
  elsif p_percentual = 100 then                     -- RN-325, RN-326
    v_notificar := array['coordenador'];
  elsif p_percentual < 100 then                     -- RN-323 e marcos extras
    v_notificar := case when v.responsavel_id is null then array['grupo_atribuido'] else array['responsavel'] end;
  end if;

  for r in
    select e.acao, e.grupo_alvo_id from public.regras_escalonamento e
     where e.definicao_sla_id = v.definicao_sla_id and e.ativo and e.percentual = p_percentual
     order by e.id
  loop
    if r.acao = 'notificar_responsavel' then
      v_notificar := array_append(v_notificar, 'responsavel');
    elsif r.acao = 'notificar_coordenador' then
      v_notificar := array_append(v_notificar, 'coordenador');
    elsif r.acao = 'notificar_grupo' then
      v_notificar := array_append(v_notificar, 'grupo_atribuido');
    elsif r.acao = 'reatribuir_grupo' then
      select t.grupo_atribuido_id, t.responsavel_id into v.grupo_atribuido_id, v_resp
        from public.tarefas t where t.id = v.tarefa_id;
      if r.grupo_alvo_id is not null and r.grupo_alvo_id is distinct from v.grupo_atribuido_id then
        -- RN-008: o responsável que não é membro do grupo novo sai. O evento
        -- 'atribuido' vem do gatilho trg_tarefas_eventos com este motivo.
        perform set_config('feedsm.motivo_reatribuicao', 'sla_escalonamento', true);
        update public.tarefas t
           set grupo_atribuido_id = r.grupo_alvo_id,
               responsavel_id = case when exists (select 1 from public.membros_grupo m
                                                   where m.grupo_id = r.grupo_alvo_id and m.usuario_id = v_resp)
                                     then v_resp end
         where t.id = v.tarefa_id;
        perform set_config('feedsm.motivo_reatribuicao', '', true);
        v_acoes := array_append(v_acoes, 'reatribuir_grupo');
      end if;
    elsif r.acao = 'subir_prioridade' then
      select t.prioridade into v_atual from public.tarefas t where t.id = v.tarefa_id;
      v_nova := case v_atual when 'P4' then 'P3' when 'P3' then 'P2' when 'P2' then 'P1' end;
      if v_nova is not null then
        -- O gatilho trg_tarefas_sla_alterar reclassifica os relógios (RN-321).
        update public.tarefas set prioridade = v_nova where id = v.tarefa_id;
        insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
        values (v.tarefa_id, 'prioridade_alterada', 'interna',
                'Prioridade elevada de ' || v_atual || ' para ' || v_nova || ' por escalonamento de SLA',
                jsonb_build_object('de', v_atual, 'para', v_nova, 'motivo', 'sla_escalonamento',
                                   'relogio_id', p_relogio_id, 'percentual', p_percentual),
                v.lote_demo_id);
        v_acoes := array_append(v_acoes, 'subir_prioridade');
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'notificar', coalesce((select jsonb_agg(distinct x) from unnest(v_notificar) x), '[]'::jsonb),
    'acoes', to_jsonb(v_acoes));
end;
$$;
revoke execute on function privado.escalonar_marco(bigint, smallint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. avaliar_slas com escalonamento (SD-115)
-- ---------------------------------------------------------------------
-- Cópia de 20261205120200 com duas mudanças: cada marco chama
-- escalonar_marco e grava {notificar, acoes} nos dados do evento
-- (sla_alerta ou sla_violado), e o retorno ganha 'escalonamentos'.
create or replace function privado.avaliar_slas(p_lote integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r          record;
  v_recalc   integer := 0;
  v_alertas  integer := 0;
  v_violacoes integer := 0;
  v_escal    integer := 0;
  v_esc      jsonb;
  v_cadencia integer;
  v_tique_atrasado boolean;
begin
  for r in
    select id from public.relogios_sla
     where precisa_recalculo and concluido_em is null
     order by id limit p_lote
     for update skip locked
  loop
    perform privado.aplicar_evento_relogio(r.id, 'recalcular', now());
    v_recalc := v_recalc + 1;
  end loop;
  update public.relogios_sla set precisa_recalculo = false where precisa_recalculo and concluido_em is not null;

  for r in
    select rl.id, rl.tarefa_id, rl.proximo_marco_percentual as p, rl.proximo_marco_em as em, rl.violado_em,
           t.lote_demo_id, d.metrica
      from public.relogios_sla rl
      join public.tarefas t on t.id = rl.tarefa_id
      join public.definicoes_sla d on d.id = rl.definicao_sla_id
     where rl.proximo_marco_em <= now() and rl.concluido_em is null
     order by rl.proximo_marco_em
     limit p_lote
     for update of rl skip locked
  loop
    if r.p >= 100 and r.violado_em is null then       -- RN-317, RN-325
      update public.relogios_sla set violado_em = r.em, estado = 'violado' where id = r.id;
      perform privado.registrar_violacao_sla(r.id, r.em, true);
      v_esc := privado.escalonar_marco(r.id, r.p);
      update public.eventos_atividade e
         set dados = e.dados || v_esc
       where e.tarefa_id = r.tarefa_id and e.tipo_evento = 'sla_violado'
         and (e.dados ->> 'relogio_id')::bigint = r.id;
      v_violacoes := v_violacoes + 1;
    else
      insert into public.eventos_relogio_sla (relogio_id, evento, motivo, ocorrido_em)
      values (r.id, 'alertar', r.p || '%', r.em);
      v_esc := privado.escalonar_marco(r.id, r.p);
      insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
      values (r.tarefa_id, 'sla_alerta', 'interna', 'SLA de ' || r.metrica || ' em ' || r.p || '%',
              jsonb_build_object('relogio_id', r.id, 'percentual', r.p, 'metrica', r.metrica) || v_esc,
              r.lote_demo_id);
      v_alertas := v_alertas + 1;
    end if;
    v_escal := v_escal + jsonb_array_length(v_esc -> 'acoes');
    update public.relogios_sla set ultimo_alerta_percentual = r.p where id = r.id;
    perform privado.definir_proximo_marco(r.id, now());
  end loop;
  -- SD-108: vigia do tique (igual à versão anterior).
  select coalesce((j.detalhes ->> 'cadencia_segundos')::integer, 60) into v_cadencia
    from public.execucoes_job j where j.nome = 'tique' order by j.inicio_em desc limit 1;
  v_tique_atrasado := not exists (
    select 1 from public.execucoes_job j
     where j.nome = 'tique' and j.resultado in ('ok', 'parcial')
       and j.fim_em > now() - make_interval(secs => 3 * coalesce(v_cadencia, 60)));
  return jsonb_build_object('recalculados', v_recalc, 'alertas', v_alertas, 'violacoes', v_violacoes,
                            'escalonamentos', v_escal, 'tique_atrasado', v_tique_atrasado);
end;
$$;
revoke execute on function privado.avaliar_slas(integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Permissão do destinatário no momento do despacho (RN-583)
-- ---------------------------------------------------------------------
-- Avalia as mesmas funções da RLS como o destinatário: troca as claims só
-- nesta transação (is_local) e restaura o valor anterior, inclusive em erro.
create or replace function privado.destinatario_pode(p_usuario_id uuid, p_tarefa_id bigint, p_interno boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes text := current_setting('request.jwt.claims', true);
  v_pode  boolean;
begin
  perform set_config('request.jwt.claims',
                     jsonb_build_object('sub', p_usuario_id, 'role', 'authenticated')::text, true);
  v_pode := case when p_interno then privado.pode_ler_interno(p_tarefa_id)
                 else privado.pode_ver_tarefa(p_tarefa_id) end;
  perform set_config('request.jwt.claims', coalesce(v_antes, ''), true);
  return coalesce(v_pode, false);
exception when others then
  perform set_config('request.jwt.claims', coalesce(v_antes, ''), true);
  raise;
end;
$$;
revoke execute on function privado.destinatario_pode(uuid, bigint, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Reserva de eventos para o despacho (SD-119, RF-S05)
-- ---------------------------------------------------------------------
-- Reserva até p_lote eventos não despachados (for update skip locked, na
-- transação de quem chama, que grava o despacho antes do commit) e devolve,
-- por evento, o registro e os destinatários já filtrados. O texto da
-- mensagem é montado em TypeScript (lib/dominio/notificacoes), nunca aqui.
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
           x.responsavel_id, x.grupo_atribuido_id, x.lote_demo_id
      into t from public.tarefas x where x.id = e.tarefa_id;
    v_sla := e.tipo_evento in ('sla_alerta', 'sla_violado');
    v_interno := e.visibilidade = 'interna';
    select coalesce(array_agg(distinct c), '{app,email}') into v_canais_sla
      from public.regras_notificacao rn, unnest(rn.canais) c
     where rn.ativo and rn.evento = e.tipo_evento and (rn.tipo_registro is null or rn.tipo_registro = t.tipo);
    v_dest := '[]'::jsonb;
    v_supr := 0;
    for d in
      with papeis as (
        select x.papel, v_canais_sla as canais
          from jsonb_array_elements_text(coalesce(e.dados -> 'notificar', '[]'::jsonb)) as x (papel)
         where v_sla
        union all
        select x.papel, rn.canais
          from public.regras_notificacao rn, unnest(rn.destinatarios) as x (papel)
         where not v_sla and rn.ativo and rn.evento = e.tipo_evento
           and (rn.tipo_registro is null or rn.tipo_registro = t.tipo)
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
-- 5. Gravação do despacho (RF-S05, RF-S06, RN-599)
-- ---------------------------------------------------------------------
-- p_linhas: [{canal, destino, destinatario_id, assunto, corpo, imediato}]
-- p_avisos: [{destinatario_id, titulo, texto}]
-- Linha não imediata é absorvida por outra pendente, ainda não tentada, do
-- mesmo registro, canal e destino (agrupamento de 2 minutos). A unicidade
-- (id_evento, canal, destino) torna o reenvio do mesmo evento inócuo. O
-- gatilho de nota privada (REV-031) confere toda linha inserida ou alterada.
create or replace function privado.gravar_despacho(p_evento_id bigint, p_linhas jsonb, p_avisos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev         record;
  l          jsonb;
  a          jsonb;
  v_existente_id  bigint;
  v_existente_det jsonb;
  v_numero   text;
  v_tipo     text;
  v_novas    integer := 0;
  v_agrupadas integer := 0;
  v_app      integer := 0;
  v_n        integer;
begin
  select x.id, x.id_evento, x.tarefa_id, x.tipo_evento, x.lote_demo_id, x.despachado_em
    into ev from public.eventos_atividade x where x.id = p_evento_id;
  if not found then
    raise exception 'evento inexistente' using errcode = 'P0002';
  end if;
  if ev.despachado_em is not null then
    return jsonb_build_object('novas', 0, 'agrupadas', 0, 'app', 0, 'ja_despachado', true);
  end if;
  select t.numero, t.tipo into v_numero, v_tipo from public.tarefas t where t.id = ev.tarefa_id;

  for a in select * from jsonb_array_elements(coalesce(p_avisos, '[]'::jsonb)) loop
    insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
    values ((a ->> 'destinatario_id')::uuid, ev.tarefa_id, left(a ->> 'titulo', 200), left(a ->> 'texto', 1000));
    v_app := v_app + 1;
  end loop;

  for l in select * from jsonb_array_elements(coalesce(p_linhas, '[]'::jsonb)) loop
    v_existente_id := null;
    v_existente_det := null;
    if not coalesce((l ->> 'imediato')::boolean, false) then
      select f.id, f.detalhes into v_existente_id, v_existente_det
        from public.fila_envios f
       where f.tarefa_id = ev.tarefa_id and f.canal = l ->> 'canal' and f.destino = l ->> 'destino'
         and f.estado = 'pendente' and f.tentativas = 0 and f.proxima_tentativa_em > now()
       order by f.id limit 1
       for update skip locked;
    end if;
    if v_existente_id is not null then
      v_n := coalesce(jsonb_array_length(v_existente_det -> 'eventos'), 1) + 1;
      update public.fila_envios f
         set detalhes = jsonb_set(f.detalhes, '{eventos}',
                                  coalesce(f.detalhes -> 'eventos', '[]'::jsonb) || to_jsonb(ev.id_evento::text)),
             assunto = left(v_n || ' atualizações em ' || coalesce(v_numero, 'registro'), 300),
             corpo = left(f.corpo || E'\n\n---\n\n' || (l ->> 'corpo'), 50000)
       where f.id = v_existente_id;
      v_agrupadas := v_agrupadas + 1;
    else
      insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, tarefa_id,
                                      assunto, corpo, proxima_tentativa_em, lote_demo_id, detalhes)
      values (ev.id_evento, v_tipo || '.' || ev.tipo_evento, l ->> 'canal', l ->> 'destino',
              (l ->> 'destinatario_id')::uuid, ev.tarefa_id, left(l ->> 'assunto', 300), left(l ->> 'corpo', 50000),
              case when coalesce((l ->> 'imediato')::boolean, false) then now() else now() + interval '2 minutes' end,
              ev.lote_demo_id, jsonb_build_object('eventos', jsonb_build_array(ev.id_evento::text)))
      on conflict (id_evento, canal, destino) do nothing;
      if found then
        v_novas := v_novas + 1;
      end if;
    end if;
  end loop;

  update public.eventos_atividade set despachado_em = now() where id = p_evento_id;
  return jsonb_build_object('novas', v_novas, 'agrupadas', v_agrupadas, 'app', v_app, 'ja_despachado', false);
end;
$$;
revoke execute on function privado.gravar_despacho(bigint, jsonb, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Reserva e conclusão do envio (SD-109, SD-120, RF-S07 a RF-S09)
-- ---------------------------------------------------------------------
-- Um único comando, confirmado por quem chama antes de qualquer HTTP. Só os
-- estados elegíveis: bloqueada_nota_privada, suprimida, descartado,
-- dead_letter e enviado nunca voltam (REV-031). 'enviando' com a reserva
-- vencida (instância caiu no meio) volta a ser elegível.
create or replace function privado.reservar_envios(
  p_lote integer default 50, p_reserva_seg integer default 120, p_tarefa_id bigint default null)
returns table (id bigint, id_evento uuid, canal text, destino text, destinatario_id uuid, tarefa_id bigint,
               assunto text, corpo text, tentativas smallint)
language sql
security definer
set search_path = ''
as $$
  update public.fila_envios f
     set estado = 'enviando',
         tentativas = f.tentativas + 1,
         proxima_tentativa_em = now() + make_interval(secs => greatest(p_reserva_seg, 10))
   where f.id in (
     select x.id from public.fila_envios x
      where x.estado in ('pendente', 'falhou', 'enviando')
        and x.proxima_tentativa_em <= now()
        and (p_tarefa_id is null or x.tarefa_id = p_tarefa_id)
      order by x.proxima_tentativa_em
      limit greatest(least(p_lote, 200), 1)
      for update skip locked)
     and f.estado in ('pendente', 'falhou', 'enviando')
  returning f.id, f.id_evento, f.canal, f.destino, f.destinatario_id, f.tarefa_id, f.assunto, f.corpo, f.tentativas;
$$;
revoke execute on function privado.reservar_envios(integer, integer, bigint) from public, anon, authenticated;

-- p_resultado: enviado | falhou | dead_letter | sem_provedor. Só altera linha
-- em 'enviando' (outra instância ou o painel não são sobrescritos). Sem
-- provedor, a linha volta a 'pendente' sem gastar a tentativa.
create or replace function privado.concluir_envio(
  p_id bigint, p_resultado text, p_id_externo text default null, p_erro text default null,
  p_proxima timestamptz default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_resultado not in ('enviado', 'falhou', 'dead_letter', 'sem_provedor') then
    raise exception 'resultado de envio inválido: %', p_resultado using errcode = '22023';
  end if;
  update public.fila_envios f
     set estado = case p_resultado when 'sem_provedor' then 'pendente' else p_resultado end,
         enviado_em = case when p_resultado = 'enviado' then now() else f.enviado_em end,
         id_externo = coalesce(left(p_id_externo, 300), f.id_externo),
         ultimo_erro = case when p_resultado = 'enviado' then f.ultimo_erro else left(p_erro, 1000) end,
         tentativas = case when p_resultado = 'sem_provedor' then greatest(f.tentativas - 1, 0) else f.tentativas end,
         proxima_tentativa_em = case when p_resultado in ('falhou', 'sem_provedor')
                                     then coalesce(p_proxima, now() + interval '1 minute')
                                     else f.proxima_tentativa_em end
   where f.id = p_id and f.estado = 'enviando';
  return found;
end;
$$;
revoke execute on function privado.concluir_envio(bigint, text, text, text, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Controle de execução (SD-107, RF-S10)
-- ---------------------------------------------------------------------
-- Início com a chave da ocorrência: sem linha devolvida, a mesma ocorrência
-- já rodou (reentrega do executionId pelo Schedules) e quem chama sai.
create or replace function privado.iniciar_execucao(p_nome text, p_gatilho text, p_chave text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.execucoes_job (nome, gatilho, chave_execucao, resultado)
  values (p_nome, p_gatilho, nullif(left(p_chave, 200), ''), 'em_execucao')
  on conflict (nome, chave_execucao) where chave_execucao is not null do nothing
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function privado.iniciar_execucao(text, text, text) from public, anon, authenticated;

create or replace function privado.concluir_execucao(
  p_id bigint, p_resultado text, p_itens integer, p_detalhes jsonb, p_erro text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.execucoes_job
     set fim_em = clock_timestamp(), resultado = p_resultado, itens_processados = greatest(coalesce(p_itens, 0), 0),
         detalhes = coalesce(p_detalhes, '{}'::jsonb), erro = left(p_erro, 2000)
   where id = p_id and resultado = 'em_execucao';
$$;
revoke execute on function privado.concluir_execucao(bigint, text, integer, jsonb, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 8. Agenda do pg_cron (SD-103, SD-132, RF-S04)
-- ---------------------------------------------------------------------
-- A extensão é ligada só se estiver disponível no servidor (no Supabase, a
-- verificar no plano Free) e o job só é agendado se o schema cron existir.
-- No ensaio local, qa/banco/stubs.sql cria um cron.schedule de mentira.
-- cron.schedule com o mesmo nome substitui o job (upsert, conferido em
-- supabase.com/docs/guides/cron/quickstart, 2026-12-06): reaplicar não
-- duplica. O pg_cron usa o fuso do servidor (GMT no Supabase, a verificar);
-- '* * * * *' não depende de fuso.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'cron' and p.proname = 'schedule') then
    perform cron.schedule('feedsm_sla', '* * * * *', 'select privado.executar_job_sql(''sla'')');
  end if;
end $$;
