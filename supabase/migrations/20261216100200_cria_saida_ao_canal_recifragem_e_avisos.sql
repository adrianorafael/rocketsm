-- =====================================================================
-- Spec 0016: canal do Teams pelo despacho, recifragem da chave de dados e
-- avisos de conta pelos modelos, parte 3 (funções do despacho, do envio,
-- da recifragem e dos avisos).
--
-- Só aditiva (R10): funções novas e três recriadas com a mesma assinatura
-- (privado.avisar_pessoas, privado.desativar_webhook_por_falhas,
-- public.desativar_usuario). Nenhuma das três é sabotada nem removida por
-- uma prova anterior. privado.reservar_envios NÃO é recriada (Prova 4).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Destinos do canal de um evento (RF-Y06, divergências 1 a 4)
-- ---------------------------------------------------------------------
-- Decide no banco que grupo recebe o evento no canal do Teams: o grupo
-- atribuído do registro, ativo, fora do lote de demonstração, com o canal
-- ligado e algum dos eventos do canal na lista dele. Nunca nota privada nem
-- registro do lote. O texto é do TypeScript; aqui só os fatos.
create or replace function privado.destinos_de_canal(p_evento_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  e record;
  t record;
  g record;
  v_eventos text[] := '{}';
begin
  select ea.id, ea.tarefa_id, ea.tipo_evento, ea.lote_demo_id into e from public.eventos_atividade ea where ea.id = p_evento_id;
  if not found or e.lote_demo_id is not null or e.tipo_evento = 'nota_privada' then
    return '[]'::jsonb;
  end if;
  select x.id, x.tipo, x.responsavel_id, x.grupo_atribuido_id, x.lote_demo_id into t from public.tarefas x where x.id = e.tarefa_id;
  if not found or t.lote_demo_id is not null or t.grupo_atribuido_id is null then
    return '[]'::jsonb;
  end if;
  if e.tipo_evento = 'criado' then
    v_eventos := v_eventos || 'registro_criado'::text;
  end if;
  if e.tipo_evento = 'atribuido' and t.responsavel_id is null then
    v_eventos := v_eventos || 'atribuido_sem_responsavel'::text;
  end if;
  if e.tipo_evento in ('sla_alerta', 'sla_violado') then
    v_eventos := v_eventos || e.tipo_evento::text;
  end if;
  if e.tipo_evento in ('criado', 'estado_alterado', 'atribuido', 'prioridade_alterada') and t.tipo = 'incidente'
     and exists (select 1 from public.incidentes i where i.id = t.id and i.incidente_grave) then
    v_eventos := v_eventos || 'incidente_grave'::text;
  end if;
  select gr.id, gr.canal_eventos into g from public.grupos gr
   where gr.id = t.grupo_atribuido_id and gr.ativo and gr.lote_demo_id is null and gr.canal_chat = 'teams'
     and gr.canal_teams_url_cifrada is not null and gr.canal_eventos && v_eventos;
  if not found then
    return '[]'::jsonb;
  end if;
  return jsonb_build_array(jsonb_build_object(
    'grupo_id', g.id,
    'eventos', to_jsonb(array(select x from unnest(v_eventos) x where x = any (g.canal_eventos) order by x))));
end;
$$;
revoke execute on function privado.destinos_de_canal(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Canal no envio (RF-Y07): o texto cifrado só de grupo que ainda tem o
-- canal ligado. A URL nunca sai do banco em claro (o banco não a tem).
-- ---------------------------------------------------------------------
create or replace function privado.canal_teams_para_envio(p_grupo bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('cifrado', encode(g.canal_teams_url_cifrada, 'hex'), 'nonce', encode(g.canal_teams_url_nonce, 'hex'))
    from public.grupos g
   where g.id = p_grupo and g.ativo and g.lote_demo_id is null and g.canal_chat = 'teams'
     and g.canal_teams_url_cifrada is not null;
$$;
revoke execute on function privado.canal_teams_para_envio(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Recifragem da chave de dados (RF-Y03, PEND-103, divergência 14)
-- ---------------------------------------------------------------------
-- Lista fechada de colunas cifradas com FEEDSM_CHAVE_DADOS; o TypeScript
-- tem o mesmo switch exaustivo (lib/casos-de-uso/jobs/dados-cifrados.ts).
-- A chave é o que compõe o AAD: <item_requisicao_id>:<nome_tecnico>.
create or replace function privado.dados_a_recifrar(p_versao integer, p_lote integer default 50) returns setof jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('tabela', 'respostas_sensiveis', 'coluna', 'valor_cifrado',
                            'chave', r.item_requisicao_id::text || ':' || r.nome_tecnico,
                            'cifrado', encode(r.valor_cifrado, 'hex'), 'nonce', encode(r.nonce, 'hex'),
                            'versao', r.versao_chave)
    from public.respostas_sensiveis r
   where r.versao_chave < p_versao
   order by r.item_requisicao_id, r.nome_tecnico
   limit greatest(least(p_lote, 500), 1);
$$;
revoke execute on function privado.dados_a_recifrar(integer, integer) from public, anon, authenticated;

-- Grava o texto recifrado só se o nonce antigo ainda é o da linha.
create or replace function privado.regravar_dado_cifrado(p_tabela text, p_coluna text, p_chave text, p_nonce_antigo bytea,
                                                         p_cifrado bytea, p_nonce bytea, p_versao integer) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_cifrado is null or octet_length(p_nonce) is distinct from 12 or coalesce(p_versao, 0) < 1 then
    raise exception 'dado cifrado inválido' using errcode = '22023';
  end if;
  case p_tabela || '.' || p_coluna
    when 'respostas_sensiveis.valor_cifrado' then
      if coalesce(p_chave, '') !~ '^[1-9][0-9]{0,18}:[a-z][a-z0-9_]{0,59}$' then
        raise exception 'chave inválida' using errcode = '22023';
      end if;
      update public.respostas_sensiveis set valor_cifrado = p_cifrado, nonce = p_nonce, versao_chave = p_versao
       where item_requisicao_id = split_part(p_chave, ':', 1)::bigint and nome_tecnico = split_part(p_chave, ':', 2)
         and nonce = p_nonce_antigo;
    else
      raise exception 'coluna cifrada desconhecida' using errcode = '22023';
  end case;
  return found;
end;
$$;
revoke execute on function privado.regravar_dado_cifrado(text, text, text, bytea, bytea, bytea, integer)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Avisos por e-mail pelo modelo (RF-Y10, RF-Y11, PEND-061)
-- ---------------------------------------------------------------------
-- Uma linha de e-mail por destinatário ativo, não anonimizado, fora do lote
-- de demonstração e com e-mail. Assunto e corpo do modelo aviso_conta_email
-- (renderizado em passada única) ou, com o modelo inativo, o texto fixo.
create or replace function privado.enfileirar_aviso_por_email(p_destinatarios uuid[], p_titulo text, p_texto text,
                                                              p_tipo text default 'conta.aviso') returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  m public.modelos_mensagem;
  v_valores jsonb := jsonb_build_object('aviso.titulo', left(coalesce(p_titulo, ''), 200),
                                        'aviso.texto', left(coalesce(p_texto, ''), 1000));
  v_assunto text;
  v_corpo text;
  n integer;
begin
  select * into m from public.modelos_mensagem x where x.codigo = 'aviso_conta_email' and x.ativo;
  if found then
    v_assunto := btrim(privado.renderizar_modelo(m.assunto, v_valores));
    v_corpo := privado.renderizar_modelo(m.corpo, v_valores);
  end if;
  if coalesce(v_assunto, '') = '' then
    v_assunto := left(coalesce(p_titulo, ''), 200);
  end if;
  if btrim(coalesce(v_corpo, '')) = '' then
    v_corpo := left(coalesce(p_texto, ''), 1000) || E'\n\nMensagem automática do FeedSM.';
  end if;
  insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo)
  select gen_random_uuid(), p_tipo, 'email', p.email, p.id, left(v_assunto, 300), left(v_corpo, 50000)
    from (select distinct d from unnest(coalesce(p_destinatarios, '{}')) d) x
    join public.perfis p on p.id = x.d
   where p.ativo and p.anonimizado_em is null and p.lote_demo_id is null and char_length(coalesce(p.email, '')) >= 3
  on conflict (id_evento, canal, destino) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function privado.enfileirar_aviso_por_email(uuid[], text, text, text) from public, anon, authenticated;

-- Cópia de 20261211100100 com UMA mudança: o aviso vai também por e-mail.
create or replace function privado.avisar_pessoas(p_destinatarios uuid[], p_titulo text, p_texto text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notificacoes_app (destinatario_id, titulo, texto)
  select distinct d, left(p_titulo, 200), left(p_texto, 1000)
    from unnest(coalesce(p_destinatarios, '{}')) d
    join public.perfis p on p.id = d and p.ativo and p.anonimizado_em is null;
  perform privado.enfileirar_aviso_por_email(p_destinatarios, p_titulo, p_texto, 'conta.aviso');
end;
$$;
revoke execute on function privado.avisar_pessoas(uuid[], text, text) from public, anon, authenticated;

-- Cópia de 20261214100200 com UMA mudança: o e-mail sai pelo modelo de
-- aviso (tipo webhook.desativado), sem o insert próprio que duplicaria.
create or replace function privado.desativar_webhook_por_falhas(p_webhook bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_nome text;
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
  insert into public.notificacoes_app (destinatario_id, titulo, texto)
  select d, 'Webhook de saída desativado', left(v_texto, 1000) from unnest(v_admins) d;
  perform privado.enfileirar_aviso_por_email(v_admins, 'Webhook de saída desativado: ' || left(v_nome, 120), v_texto,
                                             'webhook.desativado');
end;
$$;
revoke execute on function privado.desativar_webhook_por_falhas(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Aviso de desativação (RF-Y12, RN-511, divergência 9)
-- ---------------------------------------------------------------------
-- Um aviso por grupo em que a pessoa responde por registros abertos: aos
-- coordenadores ativos do grupo ou, sem coordenador, aos administradores.
-- A pessoa desativada não recebe (RN-042).
create or replace function privado.avisar_desativacao(p_usuario uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  v_nome text;
  v_dest uuid[];
  n integer := 0;
begin
  select p.nome into v_nome from public.perfis p where p.id = p_usuario;
  for r in
    select t.grupo_atribuido_id as grupo_id, g.nome as grupo, count(*) as qtd
      from public.tarefas t join public.grupos g on g.id = t.grupo_atribuido_id
     where t.responsavel_id = p_usuario and t.lote_demo_id is null and not privado.estado_terminal(t.tipo, t.estado)
     group by t.grupo_atribuido_id, g.nome
     order by g.nome
  loop
    select array_agg(m.usuario_id) into v_dest
      from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
     where m.grupo_id = r.grupo_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null
       and m.usuario_id <> p_usuario;
    if v_dest is null then
      select array_agg(pu.usuario_id) into v_dest
        from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
       where pu.papel = 'administrador' and p.ativo and p.anonimizado_em is null and pu.usuario_id <> p_usuario;
    end if;
    perform privado.avisar_pessoas(v_dest, 'Registros abertos de pessoa desativada',
      format('O acesso de %s foi desativado e ficaram %s registro(s) aberto(s) com essa pessoa no grupo %s. Redistribua.',
             coalesce(v_nome, 'uma pessoa'), r.qtd, r.grupo));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function privado.avisar_desativacao(uuid) from public, anon, authenticated;

-- Cópia de 20261212100100 com UMA mudança: na primeira desativação, os
-- coordenadores dos grupos com registros abertos da pessoa são avisados.
create or replace function public.desativar_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v public.perfis;
  v_repasse jsonb := jsonb_build_object('aprovacoes_repassadas', 0, 'aprovacoes_sem_substituto', 0);
begin
  if p_usuario = v_uid then
    raise exception 'a própria conta' using errcode = '42501';
  end if;
  v := privado.perfil_para_gravar(p_usuario);
  if v.ativo then
    -- O gatilho trg_perfis_ultimo_administrador recusa o último administrador (23514).
    update public.perfis set ativo = false, desativado_em = now() where id = p_usuario;
    perform privado.cortar_sessoes(p_usuario);
    insert into public.pendencias_contas (tipo, usuario_id) values ('banir', p_usuario);
    perform privado.avisar_desativacao(p_usuario);
  end if;
  -- Também na repetição: APR criada para a pessoa depois da desativação.
  v_repasse := privado.repassar_aprovacoes(p_usuario);
  return jsonb_build_object('id', p_usuario, 'ativo', false) || privado.pendencias_da_pessoa(p_usuario) || v_repasse;
end;
$$;
revoke execute on function public.desativar_usuario(uuid, uuid) from public, anon;
grant execute on function public.desativar_usuario(uuid, uuid) to authenticated;
