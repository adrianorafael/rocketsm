-- ---------------------------------------------------------------------
-- 20261206140000_cria_funcoes_da_api_e_dos_webhooks.sql
-- Spec 0006: API REST pública e webhooks de entrada (RF-I01 a RF-I21).
--
--   1. Autenticação por tipo: a chave de API só vale na API e o token de
--      webhook só no webhook, com IP permitido (RN-556). As duas gravam a
--      origem e a prova na transação (ADR 0008, REV-008), como
--      integracao_autenticar, que continua igual e sem uso.
--   2. Leituras definer pequenas para o papel feedsm_integracao, que não lê
--      origens_integracao, grupos (sem política), perfis nem a instalação:
--      configuração da origem, pessoa ativa pelo e-mail, grupo alcançado
--      pelo nome, nome do grupo, registro alcançado pelo número e
--      intervenção humana (RN-575).
--   3. Operações invoker: gravam como feedsm_integracao, sob a RLS e os
--      grants por coluna de 20261205121000 (a segunda trava). Inserção que a
--      política de leitura não releria usa currval, nunca returning.
--   4. Criação de origem pelo administrador com MFA (definer), recebendo só
--      prefixo e SHA-256: a credencial em claro nunca chega ao banco.
--
-- R10: aditiva. Só funções novas e um grant de execução a mais
-- (privado.prioridade_matriz para feedsm_integracao). Nenhuma tabela,
-- coluna, política ou função existente alterada.
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Autenticação por tipo
-- ---------------------------------------------------------------------
-- IP permitido: lista nula ou vazia aceita qualquer IP; com lista, IP
-- ausente é recusado.
create or replace function privado.ip_permitido(p_lista cidr[], p_ip inet) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_lista is null or cardinality(p_lista) = 0
      or (p_ip is not null and exists (select 1 from unnest(p_lista) as c (rede) where p_ip <<= c.rede));
$$;
revoke execute on function privado.ip_permitido(cidr[], inet) from public, anon, authenticated;

create or replace function public.integracao_autenticar_api(p_prefixo text, p_chave text, p_ip inet)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  select o.id into v_id from public.origens_integracao o
   where o.prefixo = p_prefixo and o.hash_chave = sha256(convert_to(coalesce(p_chave, ''), 'UTF8'))
     and o.tipo = 'api_rest' and o.modo_autenticacao = 'chave_api'
     and o.estado = 'ativa' and (o.validade_ate is null or o.validade_ate > now())
     and privado.ip_permitido(o.ips_permitidos, p_ip);
  if v_id is null then
    perform set_config('feedsm.origem_id', '', true);
    perform set_config('feedsm.origem_prova', '', true);
    return null;
  end if;
  perform set_config('feedsm.origem_id', v_id::text, true);
  perform set_config('feedsm.origem_prova', p_chave, true);
  update public.origens_integracao set ultimo_uso_em = now()
   where id = v_id and (ultimo_uso_em is null or ultimo_uso_em < now() - interval '1 minute');
  return v_id;
end;
$$;

create or replace function public.integracao_autenticar_webhook(p_identificador text, p_token text, p_ip inet)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  select o.id into v_id from public.origens_integracao o
   where o.identificador_publico = p_identificador
     and o.hash_chave = sha256(convert_to(coalesce(p_token, ''), 'UTF8'))
     and o.tipo in ('webhook_generico', 'alertmanager', 'grafana') and o.modo_autenticacao = 'token_cabecalho'
     and o.estado = 'ativa' and (o.validade_ate is null or o.validade_ate > now())
     and privado.ip_permitido(o.ips_permitidos, p_ip);
  if v_id is null then
    perform set_config('feedsm.origem_id', '', true);
    perform set_config('feedsm.origem_prova', '', true);
    return null;
  end if;
  perform set_config('feedsm.origem_id', v_id::text, true);
  perform set_config('feedsm.origem_prova', p_token, true);
  update public.origens_integracao set ultimo_uso_em = now()
   where id = v_id and (ultimo_uso_em is null or ultimo_uso_em < now() - interval '1 minute');
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Leituras definer da origem provada
-- ---------------------------------------------------------------------
create or replace function public.integracao_configuracao() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'origem_id', o.id, 'tipo', o.tipo, 'escopos', to_jsonb(o.escopos), 'auto_resolver', o.auto_resolver,
    'janela_reincidencia_horas', o.janela_reincidencia_horas, 'janela_correlacao_minutos', o.janela_correlacao_minutos,
    'exige_idempotencia', o.exige_idempotencia, 'grupo_padrao_id', o.grupo_padrao_id,
    'solicitante_padrao_id', o.solicitante_padrao_id,
    'fuso', coalesce((select i.fuso from public.instalacao i limit 1), 'America/Sao_Paulo'),
    'mapeamento', (select jsonb_build_object('predefinicao', m.predefinicao, 'regras', m.regras)
                     from public.mapeamentos_integracao m
                    where m.origem_id = o.id and m.ativo order by m.versao desc, m.id desc limit 1))
  from public.origens_integracao o
  where o.id = privado.origem_atual();
$$;

create or replace function privado.integracao_pessoa_ativa(p_email text) returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.perfis p
   where privado.origem_atual() is not null
     and lower(p.email) = lower(btrim(p_email)) and p.ativo and p.anonimizado_em is null
   limit 1;
$$;

create or replace function privado.integracao_grupo_alcancado(p_nome text) returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select g.id from public.grupos g
   where lower(g.nome) = lower(btrim(p_nome)) and g.id = any (privado.grupos_da_origem())
   order by g.id limit 1;
$$;

create or replace function privado.integracao_nome_grupo(p_grupo_id bigint) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select g.nome from public.grupos g where g.id = p_grupo_id and privado.origem_atual() is not null;
$$;

-- INC alcançado pelo número (REV-006, REV-016): criado pela origem ou de
-- grupo alcançado, nunca sensível. Nulo é 404, igual para inexistente.
create or replace function privado.integracao_incidente_alcancado(p_numero text) returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select t.id from public.tarefas t
   where t.numero = upper(btrim(p_numero)) and t.tipo = 'incidente' and privado.integracao_alcanca(t.id);
$$;

-- RN-575: houve ação de pessoa no INC depois da criação. Eventos com ator
-- pessoa (nota, estado, atribuição, vínculo). Só para INC que a própria
-- origem criou; nos demais, nulo (quem chama trata como intervenção).
create or replace function public.integracao_houve_intervencao(p_tarefa_id bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when not privado.integracao_criou(p_tarefa_id) then null
              else exists (select 1 from public.eventos_atividade e
                            where e.tarefa_id = p_tarefa_id and e.ator_id is not null) end;
$$;

-- ---------------------------------------------------------------------
-- 3. Operações sob a RLS do papel (security invoker)
-- ---------------------------------------------------------------------
create or replace function privado.integracao_data(p timestamptz) returns text
language sql
immutable
set search_path = ''
as $$
  select to_char(p at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
$$;

create or replace function public.integracao_ler_incidente(p_numero text) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'numero', t.numero, 'titulo', t.titulo, 'descricao', t.descricao, 'estado', t.estado,
    'motivo_espera', t.motivo_espera, 'impacto', t.impacto, 'urgencia', t.urgencia, 'prioridade', t.prioridade,
    'grupo', privado.integracao_nome_grupo(t.grupo_atribuido_id), 'canal_abertura', t.canal_abertura,
    'criado_em', privado.integracao_data(t.criado_em), 'atualizado_em', privado.integracao_data(t.atualizado_em))
  from public.tarefas t
  where t.id = privado.integracao_incidente_alcancado(p_numero);
$$;

-- Inserção comum à API e ao webhook. Prioridade nula: o gatilho
-- antes_inserir_tarefa aplica a matriz da instalação (RN-300, RN-561).
create or replace function privado.integracao_inserir_incidente(
  p_titulo text, p_descricao text, p_impacto text, p_urgencia text, p_solicitante uuid, p_grupo bigint,
  p_canal text, p_correlacao text)
returns bigint
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, solicitante_id, grupo_atribuido_id,
                              canal_abertura, origem_integracao_id)
  values ('incidente', 'novo', p_titulo, nullif(p_descricao, ''), coalesce(p_impacto, 'medio'), coalesce(p_urgencia, 'media'),
          p_solicitante, p_grupo, p_canal, privado.origem_atual());
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  insert into public.incidentes (id, chave_correlacao) values (v_id, nullif(left(p_correlacao, 200), ''));
  return v_id;
end;
$$;

-- RF-I04. Devolve {"erro": "solicitante_desconhecido"} quando o e-mail não
-- é de pessoa ativa (RN-562), ou o incidente criado.
create or replace function public.integracao_criar_incidente(p jsonb) returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_cfg   jsonb := public.integracao_configuracao();
  v_sol   uuid;
  v_grupo bigint;
  v_id    bigint;
  v_extra text;
begin
  if v_cfg is null then
    raise exception 'origem não provada' using errcode = '42501';
  end if;
  v_sol := privado.integracao_pessoa_ativa(p ->> 'solicitante_email');
  if v_sol is null then
    return jsonb_build_object('erro', 'solicitante_desconhecido');
  end if;
  v_grupo := coalesce(privado.integracao_grupo_alcancado(p ->> 'grupo'), (v_cfg ->> 'grupo_padrao_id')::bigint);
  v_id := privado.integracao_inserir_incidente(p ->> 'titulo', p ->> 'descricao', p ->> 'impacto', p ->> 'urgencia',
                                               v_sol, v_grupo, 'api', null);
  -- Desvio 3 da spec: sem coluna, os dois campos vão para a nota de abertura.
  v_extra := concat_ws(E'\n',
    case when p ? 'servico_afetado' then 'Serviço afetado informado pela integração: ' || (p ->> 'servico_afetado') end,
    case when p ? 'referencia_externa' then 'Referência externa: ' || (p ->> 'referencia_externa') end);
  if v_extra <> '' then
    insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id)
    values (v_id, v_extra, 'sistema', privado.origem_atual());
  end if;
  return public.integracao_ler_incidente((select t.numero from public.tarefas t where t.id = v_id));
end;
$$;

-- RF-I07. Nulo quando o INC não é alcançado. As privadas só aparecem se a
-- política notas_privadas_select_integracao deixar (notas_privadas:ler).
create or replace function public.integracao_listar_notas(p_numero text, p_limite integer) returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_id bigint := privado.integracao_incidente_alcancado(p_numero);
begin
  if v_id is null then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id::text, 'visibilidade', n.visibilidade, 'texto', n.corpo,
                                        'criado_em', privado.integracao_data(n.criado_em))
                     order by n.criado_em desc, n.id desc)
    from (
      select x.id, 'publica' as visibilidade, x.corpo, x.criado_em
        from public.notas_publicas x where x.tarefa_id = v_id and x.excluida_em is null and x.oculta_em is null
      union all
      select y.id, 'privada', y.corpo, y.criado_em
        from public.notas_privadas y where y.tarefa_id = v_id and y.excluida_em is null and y.oculta_em is null
      order by 4 desc, 1 desc
      limit greatest(1, least(coalesce(p_limite, 100), 100))
    ) n), '[]'::jsonb);
end;
$$;

-- RF-I08. Nulo quando o INC não é alcançado; a política da nota confere o
-- escopo de novo (42501 sem ele).
create or replace function public.integracao_adicionar_nota(p_numero text, p_texto text, p_privada boolean) returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id   bigint := privado.integracao_incidente_alcancado(p_numero);
  v_nota bigint;
begin
  if v_id is null then
    return null;
  end if;
  if p_privada then
    insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id)
    values (v_id, p_texto, 'api', privado.origem_atual());
    v_nota := currval(pg_get_serial_sequence('public.notas_privadas', 'id'));
  else
    insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id)
    values (v_id, p_texto, 'api', privado.origem_atual());
    v_nota := currval(pg_get_serial_sequence('public.notas_publicas', 'id'));
  end if;
  return jsonb_build_object('id', v_nota::text, 'visibilidade', case when p_privada then 'privada' else 'publica' end,
                            'texto', p_texto, 'criado_em', privado.integracao_data(now()));
end;
$$;

-- RF-I05 (RN-559). Estados: nova, em_andamento, conflito, concluida. A
-- linha vencida é reaproveitada. Uma requisição concorrente com a mesma
-- chave espera o commit da primeira no índice da chave primária.
create or replace function public.integracao_idempotencia_iniciar(p_chave text, p_hash bytea) returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_origem bigint := privado.origem_atual();
  v_n      integer;
  v_linha  record;
begin
  if v_origem is null then
    raise exception 'origem não provada' using errcode = '42501';
  end if;
  insert into public.chaves_idempotencia as c (origem_id, chave, hash_corpo)
  values (v_origem, p_chave, p_hash)
  on conflict (origem_id, chave) do update
     set hash_corpo = excluded.hash_corpo, estado = 'em_andamento', status_http = null, corpo_resposta = null,
         criado_em = now(), expira_em = now() + interval '24 hours'
   where c.expira_em <= now();
  get diagnostics v_n = row_count;
  if v_n = 1 then
    return jsonb_build_object('estado', 'nova');
  end if;
  select c.hash_corpo, c.estado, c.status_http, c.corpo_resposta into v_linha
    from public.chaves_idempotencia c where c.origem_id = v_origem and c.chave = p_chave;
  if v_linha.hash_corpo <> p_hash then
    return jsonb_build_object('estado', 'conflito');
  end if;
  if v_linha.estado = 'em_andamento' then
    return jsonb_build_object('estado', 'em_andamento');
  end if;
  return jsonb_build_object('estado', 'concluida', 'status', v_linha.status_http, 'corpo', v_linha.corpo_resposta);
end;
$$;

create or replace function public.integracao_idempotencia_concluir(p_chave text, p_status integer, p_corpo jsonb) returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  update public.chaves_idempotencia
     set estado = 'concluida', status_http = p_status, corpo_resposta = p_corpo
   where origem_id = privado.origem_atual() and chave = p_chave;
$$;

-- RF-I13: a entrega nasce 'processando' numa transação própria e termina
-- 'processada' ou 'erro' (com o código, nunca o texto do erro).
create or replace function public.integracao_registrar_entrega(p_corpo jsonb, p_tamanho integer, p_ip inet) returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_id      bigint;
  v_entrega uuid;
begin
  insert into public.entregas_recebidas (origem_id, corpo, tamanho_bytes, ip, estado, tentativas)
  values (privado.origem_atual(), p_corpo, p_tamanho, p_ip, 'processando', 1)
  returning id, id_entrega into v_id, v_entrega;
  return jsonb_build_object('id', v_id, 'id_entrega', v_entrega);
end;
$$;

create or replace function public.integracao_concluir_entrega(p_id bigint, p_estado text, p_erro text) returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  update public.entregas_recebidas
     set estado = p_estado, erro = left(p_erro, 1000), processada_em = now()
   where id = p_id and origem_id = privado.origem_atual() and p_estado in ('processada', 'erro');
$$;

-- RF-I16 a RF-I19: um alerta já mapeado e validado pelo servidor (esquema
-- do payload genérico, 07 seção 3.2). Devolve {"acao": ..., "numero": ...}.
create or replace function public.integracao_processar_alerta(p jsonb, p_entrega_id bigint) returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_cfg      jsonb := public.integracao_configuracao();
  v_origem   bigint := (v_cfg ->> 'origem_id')::bigint;
  v_chave    text := p ->> 'chave_deduplicacao';
  v_corr     text := nullif(p ->> 'chave_correlacao', '');
  v_hora     text;
  v_ev       bigint;
  v_tarefa   bigint;
  v_novo     boolean;
  v_estado   text;
  v_numero   text;
  v_anterior record;
  v_alvo     record;
  v_prio     text;
  v_grupo    bigint;
  v_canal    text;
begin
  if v_origem is null then
    raise exception 'origem não provada' using errcode = '42501';
  end if;
  v_hora := to_char(now() at time zone (v_cfg ->> 'fuso'), 'HH24:MI');

  if p ->> 'status' = 'resolvido' then
    update public.eventos_recebidos
       set estado = 'resolvido', resolvido_em = now(), visto_em = now(), ultima_entrega_id = p_entrega_id
     where origem_id = v_origem and chave_deduplicacao = v_chave and estado = 'disparado'
    returning id, tarefa_id into v_ev, v_tarefa;
    if v_ev is null then
      return jsonb_build_object('acao', 'ignorado');
    end if;
    select t.estado, t.numero into v_estado, v_numero from public.tarefas t where t.id = v_tarefa;
    if v_tarefa is null or v_estado is null then
      return jsonb_build_object('acao', 'resolvido_sem_registro');
    end if;
    if exists (select 1 from public.eventos_recebidos e where e.tarefa_id = v_tarefa and e.estado = 'disparado')
       or v_estado not in ('novo', 'em_atendimento', 'em_espera') then
      return jsonb_build_object('acao', 'resolvido_parcial', 'numero', v_numero);
    end if;
    if (v_cfg ->> 'auto_resolver')::boolean and not coalesce(public.integracao_houve_intervencao(v_tarefa), true) then
      update public.tarefas set estado = 'resolvido', motivo_espera = null where id = v_tarefa;
      update public.incidentes set codigo_resolucao = 'resolvido_pela_origem' where id = v_tarefa;
      insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id)
      values (v_tarefa, 'Alerta normalizado na origem às ' || v_hora || '. Se o problema continuar, responda a esta mensagem.',
              'sistema', v_origem);
      return jsonb_build_object('acao', 'auto_resolvido', 'numero', v_numero);
    end if;
    if privado.integracao_criou(v_tarefa) then
      insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id)
      values (v_tarefa, 'Todos os alertas ligados foram normalizados na origem às ' || v_hora || '. Avalie a resolução.',
              'sistema', v_origem);
    end if;
    return jsonb_build_object('acao', 'resolvido_com_intervencao', 'numero', v_numero);
  end if;

  -- Disparo: o índice único parcial decide quem é o primeiro (RN-571).
  insert into public.eventos_recebidos as e (origem_id, chave_deduplicacao, chave_correlacao, ultimo_payload, ultima_entrega_id)
  values (v_origem, v_chave, v_corr, p -> 'detalhes', p_entrega_id)
  on conflict (origem_id, chave_deduplicacao) where estado = 'disparado' do update
     set ocorrencias = e.ocorrencias + 1, visto_em = now(), ultimo_payload = excluded.ultimo_payload,
         ultima_entrega_id = excluded.ultima_entrega_id
  returning e.id, e.tarefa_id, (e.xmax = 0) into v_ev, v_tarefa, v_novo;

  if not v_novo then
    if v_tarefa is not null then
      update public.incidentes set ocorrencias = ocorrencias + 1, ultima_ocorrencia_em = now() where id = v_tarefa;
      select t.numero into v_numero from public.tarefas t where t.id = v_tarefa;
    end if;
    return jsonb_build_object('acao', 'deduplicado', 'numero', v_numero);
  end if;

  -- Reincidência (RN-572): último evento resolvido da mesma chave.
  select t.id, t.numero, t.estado, t.resolvido_em into v_anterior
    from public.eventos_recebidos e join public.tarefas t on t.id = e.tarefa_id
   where e.origem_id = v_origem and e.chave_deduplicacao = v_chave and e.estado = 'resolvido' and e.id <> v_ev
   order by e.resolvido_em desc, e.id desc limit 1;
  if v_anterior.id is not null and v_anterior.estado = 'resolvido'
     and (v_cfg ->> 'janela_reincidencia_horas')::integer > 0
     and v_anterior.resolvido_em >= now() - make_interval(hours => (v_cfg ->> 'janela_reincidencia_horas')::integer) then
    update public.tarefas set estado = 'em_atendimento' where id = v_anterior.id;
    update public.incidentes set ocorrencias = ocorrencias + 1, ultima_ocorrencia_em = now() where id = v_anterior.id;
    update public.eventos_recebidos set tarefa_id = v_anterior.id where id = v_ev;
    insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id)
    values (v_anterior.id, 'Alerta voltou a disparar às ' || v_hora || '.', 'sistema', v_origem);
    return jsonb_build_object('acao', 'reaberto', 'numero', v_anterior.numero);
  end if;

  -- Correlação (RN-573): INC não terminal da mesma origem, dentro da janela.
  if v_corr is not null and (v_cfg ->> 'janela_correlacao_minutos')::integer > 0 then
    select t.id, t.numero, t.prioridade into v_alvo
      from public.eventos_recebidos e join public.tarefas t on t.id = e.tarefa_id
     where e.origem_id = v_origem and e.chave_correlacao = v_corr and e.id <> v_ev
       and t.estado in ('novo', 'em_atendimento', 'em_espera')
       and t.criado_em >= now() - make_interval(mins => (v_cfg ->> 'janela_correlacao_minutos')::integer)
     order by t.criado_em desc, t.id desc limit 1;
    if v_alvo.id is not null then
      update public.eventos_recebidos set tarefa_id = v_alvo.id where id = v_ev;
      update public.incidentes set ocorrencias = ocorrencias + 1, ultima_ocorrencia_em = now() where id = v_alvo.id;
      insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id)
      values (v_alvo.id, left('Alerta correlacionado às ' || v_hora || ': ' || (p ->> 'titulo')
                              || coalesce(E'\nChave: ' || v_chave, ''), 20000), 'sistema', v_origem);
      -- Sobe, nunca desce: 'P1' < 'P2' < 'P3' < 'P4'.
      v_prio := privado.prioridade_matriz(coalesce(p ->> 'impacto', 'medio'), coalesce(p ->> 'urgencia', 'media'));
      if v_prio < v_alvo.prioridade then
        update public.tarefas set prioridade = v_prio where id = v_alvo.id;
      end if;
      return jsonb_build_object('acao', 'correlacionado', 'numero', v_alvo.numero);
    end if;
  end if;

  -- INC novo.
  v_grupo := coalesce(privado.integracao_grupo_alcancado(p ->> 'grupo'), (v_cfg ->> 'grupo_padrao_id')::bigint);
  v_canal := case when v_cfg ->> 'tipo' in ('alertmanager', 'grafana') then 'monitoramento' else 'webhook' end;
  v_tarefa := privado.integracao_inserir_incidente(p ->> 'titulo', p ->> 'descricao', p ->> 'impacto', p ->> 'urgencia',
                                                   (v_cfg ->> 'solicitante_padrao_id')::uuid, v_grupo, v_canal, v_corr);
  update public.eventos_recebidos set tarefa_id = v_tarefa where id = v_ev;
  insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id)
  values (v_tarefa, left(concat_ws(E'\n',
            'Aberto pelo alerta ' || v_chave || '.',
            'Link da origem: ' || (p ->> 'link_origem'),
            'Serviço afetado: ' || (p ->> 'servico_afetado'),
            'Ocorrido em: ' || (p ->> 'ocorrido_em'),
            'Alerta anterior com a mesma chave: ' || v_anterior.numero,
            'Detalhes: ' || (p -> 'detalhes')::text), 20000), 'sistema', v_origem);
  select t.numero into v_numero from public.tarefas t where t.id = v_tarefa;
  return jsonb_build_object('acao', 'criado', 'numero', v_numero);
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Criação de origem (RF-I21, RN-553, RN-565, RN-551)
-- ---------------------------------------------------------------------
create or replace function public.criar_origem_integracao(
  p_nome text, p_tipo text, p_prefixo text, p_hash bytea, p_identificador text, p_escopos text[],
  p_todos_os_grupos boolean, p_grupos bigint[], p_grupo_padrao bigint, p_solicitante uuid,
  p_validade_dias integer, p_predefinicao text, p_regras jsonb, p_auto_resolver boolean)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if not (privado.usuario_ativo() and privado.tem_papel('administrador') and privado.mfa_satisfeito()) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_tipo not in ('api_rest', 'webhook_generico', 'alertmanager') then
    raise exception 'tipo não suportado' using errcode = '22023';
  end if;
  -- RN-558: escopo sensível exige o segundo administrador, fora desta spec.
  if p_escopos && array['notas_privadas:ler', 'notas_privadas:escrever', 'chat:acoes']::text[] then
    raise exception 'escopo não permitido aqui' using errcode = '22023';
  end if;
  if coalesce(p_validade_dias, 365) not between 1 and 730 then
    raise exception 'validade fora de 1 a 730 dias' using errcode = '22023';
  end if;
  insert into public.origens_integracao (nome, tipo, modo_autenticacao, identificador_publico, prefixo, hash_chave, escopos,
                                         todos_os_grupos, responsavel_id, solicitante_padrao_id, grupo_padrao_id,
                                         auto_resolver, estado, validade_ate, criado_por)
  values (p_nome, p_tipo, case when p_tipo = 'api_rest' then 'chave_api' else 'token_cabecalho' end,
          case when p_tipo = 'api_rest' then null else p_identificador end, p_prefixo, p_hash, p_escopos,
          coalesce(p_todos_os_grupos, false), auth.uid(), p_solicitante, p_grupo_padrao,
          coalesce(p_auto_resolver, false), 'ativa', now() + make_interval(days => coalesce(p_validade_dias, 365)), auth.uid())
  returning id into v_id;
  insert into public.grupos_origem_integracao (origem_id, grupo_id)
  select v_id, g from unnest(coalesce(p_grupos, '{}'::bigint[])) as g on conflict do nothing;
  if p_regras is not null then
    insert into public.mapeamentos_integracao (origem_id, predefinicao, regras) values (v_id, p_predefinicao, p_regras);
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Privilégios
-- ---------------------------------------------------------------------
revoke execute on function public.integracao_autenticar_api(text, text, inet), public.integracao_autenticar_webhook(text, text, inet),
  public.integracao_configuracao(), public.integracao_houve_intervencao(bigint), public.integracao_ler_incidente(text),
  public.integracao_criar_incidente(jsonb), public.integracao_listar_notas(text, integer),
  public.integracao_adicionar_nota(text, text, boolean), public.integracao_idempotencia_iniciar(text, bytea),
  public.integracao_idempotencia_concluir(text, integer, jsonb), public.integracao_registrar_entrega(jsonb, integer, inet),
  public.integracao_concluir_entrega(bigint, text, text), public.integracao_processar_alerta(jsonb, bigint),
  public.criar_origem_integracao(text, text, text, bytea, text, text[], boolean, bigint[], bigint, uuid, integer, text, jsonb, boolean)
  from public, anon, authenticated;
revoke execute on function privado.integracao_pessoa_ativa(text), privado.integracao_grupo_alcancado(text),
  privado.integracao_nome_grupo(bigint), privado.integracao_incidente_alcancado(text), privado.integracao_data(timestamptz),
  privado.integracao_inserir_incidente(text, text, text, text, uuid, bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.integracao_autenticar_api(text, text, inet), public.integracao_autenticar_webhook(text, text, inet),
  public.integracao_configuracao(), public.integracao_houve_intervencao(bigint), public.integracao_ler_incidente(text),
  public.integracao_criar_incidente(jsonb), public.integracao_listar_notas(text, integer),
  public.integracao_adicionar_nota(text, text, boolean), public.integracao_idempotencia_iniciar(text, bytea),
  public.integracao_idempotencia_concluir(text, integer, jsonb), public.integracao_registrar_entrega(jsonb, integer, inet),
  public.integracao_concluir_entrega(bigint, text, text), public.integracao_processar_alerta(jsonb, bigint),
  privado.integracao_pessoa_ativa(text), privado.integracao_grupo_alcancado(text), privado.integracao_nome_grupo(bigint),
  privado.integracao_incidente_alcancado(text), privado.integracao_data(timestamptz),
  privado.integracao_inserir_incidente(text, text, text, text, uuid, bigint, text, text),
  privado.prioridade_matriz(text, text), privado.ip_permitido(cidr[], inet)
  to feedsm_integracao;
grant execute on function public.criar_origem_integracao(text, text, text, bytea, text, text[], boolean, bigint[], bigint, uuid,
  integer, text, jsonb, boolean) to authenticated;
