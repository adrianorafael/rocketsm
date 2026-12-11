-- =====================================================================
-- Spec 0014: notificações e integrações de saída, parte 3 (funções dos
-- jobs: webhooks de saída, modelos no despacho e recifragem).
--
-- Só para a conexão dos jobs (POSTGRES_URL, lib/dados/filas.ts): nenhuma
-- é executável por public, anon ou authenticated. Nenhuma função
-- existente é recriada.
--
-- Carga e enfileiramento (RF-X06): a projeção pública montada aqui, nunca
-- texto de nota (RN-580, divergência 8), nunca registro sensível nem de
-- lote de demonstração (divergência 7). Reserva e conclusão (RF-X07,
-- RF-X08) seguem o desenho de privado.reservar_envios (SD-109): reserva num
-- comando confirmado antes do HTTP, conclusão só de linha em 'enviando'.
-- =====================================================================

-- Projeção pública do registro para o webhook; nula quando não pode sair.
create or replace function privado.carga_webhook(p_tarefa bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
           'numero', t.numero, 'tipo', t.tipo, 'titulo', t.titulo, 'estado', t.estado, 'prioridade', t.prioridade,
           'grupo', g.nome, 'codigo_resolucao', i.codigo_resolucao, 'atualizado_em', t.atualizado_em)
    from public.tarefas t
    left join public.grupos g on g.id = t.grupo_atribuido_id
    left join public.incidentes i on i.id = t.id
   where t.id = p_tarefa and not t.sensivel and t.lote_demo_id is null;
$$;
revoke execute on function privado.carga_webhook(bigint) from public, anon, authenticated;

-- Mapa do evento do outbox para o catálogo de webhooks (divergência 6).
create or replace function privado.evento_de_webhook(p_tipo text, p_evento text, p_dados jsonb) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_evento = 'nota_publica' then 'nota_publica.criada'
    when p_evento = 'aprovacao_decidida' then 'aprovacao.decidida'
    when p_tipo = 'incidente' and p_evento = 'criado' then 'incidente.criado'
    when p_tipo = 'incidente' and p_evento = 'estado_alterado' then
      case p_dados ->> 'para' when 'resolvido' then 'incidente.resolvido' when 'fechado' then 'incidente.fechado'
                              else 'incidente.atualizado' end
    when p_tipo = 'incidente' and p_evento in ('atribuido', 'prioridade_alterada') then 'incidente.atualizado'
    when p_tipo = 'requisicao' and p_evento = 'criado' then 'requisicao.criada'
    when p_tipo = 'item_requisicao' and p_evento = 'estado_alterado' then 'item_requisicao.atualizado'
    when p_tipo = 'mudanca' and p_evento = 'estado_alterado' then
      case p_dados ->> 'para' when 'agendada' then 'mudanca.agendada' when 'fechada' then 'mudanca.fechada' end
  end;
$$;
revoke execute on function privado.evento_de_webhook(text, text, jsonb) from public, anon, authenticated;

-- Uma linha por assinatura ativa que assina o evento e o tipo (RN-581,
-- RN-582). Chamada pelo despacho na mesma transação; reexecutar não
-- duplica (unique (id_evento, webhook_id)). Assinatura desativada não
-- ganha linha (RN-597).
create or replace function privado.enfileirar_webhooks(p_evento_id bigint) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  e public.eventos_atividade;
  v_tipo text;
  v_evento text;
  v_carga jsonb;
  n integer;
begin
  select * into e from public.eventos_atividade x where x.id = p_evento_id;
  if not found or e.tipo_evento = 'nota_privada' or e.lote_demo_id is not null then
    return 0;
  end if;
  select t.tipo into v_tipo from public.tarefas t where t.id = e.tarefa_id;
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
  on conflict (id_evento, webhook_id) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function privado.enfileirar_webhooks(bigint) from public, anon, authenticated;

-- Reserva (SD-109): só de assinatura ativa; soma a tentativa e segura a
-- linha por p_reserva_seg. Devolve o que a entrega precisa, inclusive o
-- segredo cifrado (decifrado só no servidor, lib/cifragem.ts) e o
-- anterior enquanto vale (CTRL-019).
create or replace function privado.reservar_entregas_webhook(p_lote integer default 25, p_reserva_seg integer default 120)
returns table (id bigint, id_evento uuid, evento text, carga jsonb, tentativas smallint, ocorrido_em timestamptz,
               webhook_id bigint, url text, identificador uuid, segredo_cifrado bytea, segredo_nonce bytea,
               anterior_cifrado bytea, anterior_nonce bytea)
language plpgsql security definer set search_path = ''
as $$
begin
  return query
  with alvo as (
    select x.id from public.entregas_webhook x
      join public.webhooks_saida w on w.id = x.webhook_id
     where x.estado in ('pendente', 'falhou', 'enviando') and x.proxima_tentativa_em <= now() and w.estado = 'ativa'
     order by x.proxima_tentativa_em, x.id
     limit greatest(least(p_lote, 100), 1)
     for update of x skip locked
  ), reservada as (
    update public.entregas_webhook e
       set estado = 'enviando', tentativas = e.tentativas + 1,
           proxima_tentativa_em = now() + make_interval(secs => greatest(p_reserva_seg, 30))
      from alvo where e.id = alvo.id
    returning e.*
  )
  select r.id, r.id_evento, r.evento, r.carga, r.tentativas,
         coalesce((select a.criado_em from public.eventos_atividade a where a.id_evento = r.id_evento), r.criado_em),
         w.id, w.url, w.identificador, w.segredo_cifrado, w.segredo_nonce,
         case when w.segredo_anterior_ate > now() then w.segredo_anterior_cifrado end,
         case when w.segredo_anterior_ate > now() then w.segredo_anterior_nonce end
    from reservada r join public.webhooks_saida w on w.id = r.webhook_id;
end;
$$;
revoke execute on function privado.reservar_entregas_webhook(integer, integer) from public, anon, authenticated;

-- Desativa a assinatura por falhas (RN-597) e avisa os administradores
-- ativos no app e por e-mail (tipo webhook.desativado da fila).
create or replace function privado.desativar_webhook_por_falhas(p_webhook bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_nome text;
  v_id_evento uuid := gen_random_uuid();
  v_admins uuid[];
  v_texto text;
begin
  update public.webhooks_saida set estado = 'desativada_por_falhas'
   where id = p_webhook and estado = 'ativa' returning nome into v_nome;
  if not found then
    return;
  end if;
  select coalesce(array_agg(distinct p.id), '{}') into v_admins
    from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
   where pu.papel = 'administrador' and p.ativo and p.anonimizado_em is null and p.lote_demo_id is null;
  v_texto := 'O webhook de saída "' || v_nome || '" foi desativado depois de falhas seguidas na entrega. '
             || 'Confira o destino e reative em Integrações.';
  perform privado.avisar_pessoas(v_admins, 'Webhook de saída desativado', v_texto);
  insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo)
  select v_id_evento, 'webhook.desativado', 'email', p.email, p.id, 'Webhook de saída desativado: ' || left(v_nome, 120),
         v_texto || E'\n\nMensagem automática do FeedSM.'
    from public.perfis p
   where p.id = any (v_admins) and p.email is not null
  on conflict (id_evento, canal, destino) do nothing;
end;
$$;
revoke execute on function privado.desativar_webhook_por_falhas(bigint) from public, anon, authenticated;

-- Conclusão (RF-X07, RF-X08): só de linha em 'enviando' (RF-S08). 'entregue'
-- zera as falhas; 'dead_letter' soma uma falha seguida; 'falhou' agenda a
-- próxima. 20 falhas seguidas, ou 72 horas sem sucesso desde o último ou
-- desde a ativação com esta entrega falhando, desativam a assinatura.
-- 'devolvida' (o prazo da execução não alcançou a linha) volta a
-- 'pendente' sem gastar a tentativa e sem contar como falha.
create or replace function privado.concluir_entrega_webhook(p_id bigint, p_resultado text, p_status_http integer,
                                                           p_erro text, p_proxima timestamptz) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  e public.entregas_webhook;
  w public.webhooks_saida;
  v_desativou boolean := false;
begin
  if p_resultado not in ('entregue', 'falhou', 'dead_letter', 'devolvida') then
    raise exception 'resultado inválido' using errcode = '22023';
  end if;
  if p_resultado = 'devolvida' then
    update public.entregas_webhook x
       set estado = 'pendente', tentativas = greatest(x.tentativas - 1, 0), proxima_tentativa_em = now()
     where x.id = p_id and x.estado = 'enviando';
    return jsonb_build_object('concluiu', found, 'desativou', false);
  end if;
  update public.entregas_webhook x
     set estado = p_resultado,
         status_http = case when p_status_http between 100 and 599 then p_status_http::smallint end,
         ultimo_erro = case when p_resultado = 'entregue' then null else left(p_erro, 1000) end,
         entregue_em = case when p_resultado = 'entregue' then now() end,
         proxima_tentativa_em = case when p_resultado = 'falhou' then coalesce(p_proxima, now() + interval '1 minute')
                                     else x.proxima_tentativa_em end
   where x.id = p_id and x.estado = 'enviando'
   returning * into e;
  if not found then
    return jsonb_build_object('concluiu', false, 'desativou', false);
  end if;
  if p_resultado = 'entregue' then
    update public.webhooks_saida set ultimo_sucesso_em = now(), falhas_consecutivas = 0 where id = e.webhook_id;
  else
    update public.webhooks_saida
       set falhas_consecutivas = falhas_consecutivas + case when p_resultado = 'dead_letter' then 1 else 0 end
     where id = e.webhook_id returning * into w;
    if w.estado = 'ativa' and (w.falhas_consecutivas >= 20
        or greatest(coalesce(w.ultimo_sucesso_em, '-infinity'::timestamptz), w.ativado_em) < now() - interval '72 hours') then
      perform privado.desativar_webhook_por_falhas(w.id);
      v_desativou := true;
    end if;
  end if;
  return jsonb_build_object('concluiu', true, 'desativou', v_desativou);
end;
$$;
revoke execute on function privado.concluir_entrega_webhook(bigint, text, integer, text, timestamptz)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Modelos no despacho e no e-mail de conta (RF-X13, PEND-073)
-- ---------------------------------------------------------------------
create or replace function privado.modelos_ativos() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('codigo', m.codigo, 'canal', m.canal, 'assunto', m.assunto,
                                               'corpo', m.corpo) order by m.codigo), '[]'::jsonb)
    from public.modelos_mensagem m where m.ativo and m.codigo not like 'conta\_%';
$$;
revoke execute on function privado.modelos_ativos() from public, anon, authenticated;

create or replace function privado.modelo_de_conta(p_codigo text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('codigo', m.codigo, 'canal', m.canal, 'assunto', m.assunto, 'corpo', m.corpo)
    from public.modelos_mensagem m where m.codigo = p_codigo and m.codigo like 'conta\_%' and m.ativo;
$$;
revoke execute on function privado.modelo_de_conta(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Recifragem (RF-X11, ADR 0023 item 4, PEND-093)
-- ---------------------------------------------------------------------
-- Lista fechada de colunas cifradas; o TypeScript tem o mesmo switch
-- exaustivo (lib/casos-de-uso/jobs/segredos.ts). A chave é o que compõe o
-- AAD: o id do grupo, o identificador do webhook.
create or replace function privado.segredos_a_recifrar(p_versao integer, p_lote integer default 50) returns setof jsonb
language sql stable security definer set search_path = ''
as $$
  select s from (
    select jsonb_build_object('tabela', 'grupos', 'coluna', 'canal_teams_url_cifrada', 'chave', g.id::text,
                              'cifrado', encode(g.canal_teams_url_cifrada, 'hex'), 'nonce', encode(g.canal_teams_url_nonce, 'hex'),
                              'versao', g.canal_teams_versao_chave) as s
      from public.grupos g
     where g.canal_teams_url_cifrada is not null and g.canal_teams_versao_chave < p_versao
    union all
    select jsonb_build_object('tabela', 'webhooks_saida', 'coluna', 'segredo_cifrado', 'chave', w.identificador::text,
                              'cifrado', encode(w.segredo_cifrado, 'hex'), 'nonce', encode(w.segredo_nonce, 'hex'),
                              'versao', w.versao_chave)
      from public.webhooks_saida w where w.versao_chave < p_versao
    union all
    select jsonb_build_object('tabela', 'webhooks_saida', 'coluna', 'segredo_anterior_cifrado', 'chave', w.identificador::text,
                              'cifrado', encode(w.segredo_anterior_cifrado, 'hex'), 'nonce', encode(w.segredo_anterior_nonce, 'hex'),
                              'versao', w.segredo_anterior_versao)
      from public.webhooks_saida w
     where w.segredo_anterior_cifrado is not null and w.segredo_anterior_ate > now() and w.segredo_anterior_versao < p_versao
  ) x limit greatest(least(p_lote, 500), 1);
$$;
revoke execute on function privado.segredos_a_recifrar(integer, integer) from public, anon, authenticated;

-- Grava o texto recifrado só se o nonce antigo ainda é o da linha: uma
-- troca de segredo no meio do caminho vence a recifragem.
create or replace function privado.regravar_segredo(p_tabela text, p_coluna text, p_chave text, p_nonce_antigo bytea,
                                                    p_cifrado bytea, p_nonce bytea, p_versao integer) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_cifrado is null or octet_length(p_nonce) is distinct from 12 or coalesce(p_versao, 0) < 1 then
    raise exception 'segredo inválido' using errcode = '22023';
  end if;
  case p_tabela || '.' || p_coluna
    when 'grupos.canal_teams_url_cifrada' then
      update public.grupos set canal_teams_url_cifrada = p_cifrado, canal_teams_url_nonce = p_nonce,
                               canal_teams_versao_chave = p_versao
       where id = p_chave::bigint and canal_teams_url_nonce = p_nonce_antigo;
    when 'webhooks_saida.segredo_cifrado' then
      update public.webhooks_saida set segredo_cifrado = p_cifrado, segredo_nonce = p_nonce, versao_chave = p_versao
       where identificador = p_chave::uuid and segredo_nonce = p_nonce_antigo;
    when 'webhooks_saida.segredo_anterior_cifrado' then
      update public.webhooks_saida set segredo_anterior_cifrado = p_cifrado, segredo_anterior_nonce = p_nonce,
                                       segredo_anterior_versao = p_versao
       where identificador = p_chave::uuid and segredo_anterior_nonce = p_nonce_antigo;
    else
      raise exception 'coluna cifrada desconhecida' using errcode = '22023';
  end case;
  return found;
end;
$$;
revoke execute on function privado.regravar_segredo(text, text, text, bytea, bytea, bytea, integer)
  from public, anon, authenticated;
