-- =====================================================================
-- Spec 0014: notificações e integrações de saída, parte 2 (RPCs públicas).
--
-- Todas security definer, só para authenticated, e todas começam por
-- privado.entrar_na_administracao (administrador ativo com MFA, correlação).
-- A sessão continua sem grant em webhooks_saida, entregas_webhook,
-- modelos_mensagem, regras_notificacao, fila_envios e entregas_recebidas.
--
-- Nenhuma RPC recebe ou devolve segredo em claro: o segredo do webhook
-- chega cifrado pela Server Action (lib/cifragem.ts, AAD com o
-- identificador, ADR 0023) e só os quatro últimos caracteres voltam. As
-- guardas de dado são gatilhos que valem também para o dono: o modelo
-- (20261214100000) e o destino (20261214100300). Estado, falhas, eventos e
-- carga nunca vêm de quem chama.
-- =====================================================================

-- Tipos de registro aceitos no filtro da assinatura (tarefas.tipo).
create or replace function privado.tipos_de_webhook_validos(p_tipos text[]) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(p_tipos, '{}') <@ array['requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente',
    'tarefa_incidente', 'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca']::text[]
    and cardinality(coalesce(p_tipos, '{}')) = cardinality(array(select distinct x from unnest(coalesce(p_tipos, '{}')) x));
$$;
revoke execute on function privado.tipos_de_webhook_validos(text[]) from public, anon, authenticated;

-- Nome, eventos e tipos de uma assinatura; 22023 quando não servem.
create or replace function privado.conferir_assinatura_webhook(p_nome text, p_eventos text[], p_tipos text[]) returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_nome, ''))) not between 1 and 120
     or cardinality(coalesce(p_eventos, '{}')) = 0
     or not (p_eventos <@ array['incidente.criado', 'incidente.atualizado', 'incidente.resolvido', 'incidente.fechado',
                                'nota_publica.criada', 'requisicao.criada', 'item_requisicao.atualizado',
                                'aprovacao.decidida', 'mudanca.agendada', 'mudanca.fechada']::text[])
     or not privado.tipos_de_webhook_validos(p_tipos) then
    raise exception 'assinatura inválida' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function privado.conferir_assinatura_webhook(text, text[], text[]) from public, anon, authenticated;

-- Segredo cifrado: whsec_ + 43 caracteres (49 bytes) mais a etiqueta de 16.
create or replace function privado.conferir_segredo_cifrado(p_cifrado bytea, p_nonce bytea, p_versao smallint, p_final text)
returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if p_cifrado is null or octet_length(p_cifrado) not between 32 and 512 or octet_length(p_nonce) is distinct from 12
     or coalesce(p_versao, 0) < 1 or coalesce(p_final, '') !~ '^[!-~]{4}$' then
    raise exception 'segredo inválido' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function privado.conferir_segredo_cifrado(bytea, bytea, smallint, text) from public, anon, authenticated;

create or replace function privado.webhook_em_json(w public.webhooks_saida) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', w.id, 'identificador', w.identificador, 'nome', w.nome, 'url', w.url, 'eventos', to_jsonb(w.eventos),
    'tipos_registro', to_jsonb(w.tipos_registro), 'estado', w.estado, 'falhas_consecutivas', w.falhas_consecutivas,
    'ultimo_sucesso_em', w.ultimo_sucesso_em, 'segredo_final', w.segredo_final, 'versao_chave', w.versao_chave,
    'segredo_anterior_ate', case when w.segredo_anterior_ate > now() then w.segredo_anterior_ate end,
    'criado_em', w.criado_em, 'atualizado_em', w.atualizado_em);
$$;
revoke execute on function privado.webhook_em_json(public.webhooks_saida) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Webhooks de saída (RF-X03 a RF-X05, RF-X16)
-- ---------------------------------------------------------------------
create or replace function public.criar_webhook_saida(
  p_identificador uuid, p_nome text, p_url text, p_eventos text[], p_tipos_registro text[], p_cifrado bytea,
  p_nonce bytea, p_versao_chave smallint, p_final text, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  w public.webhooks_saida;
begin
  perform privado.conferir_assinatura_webhook(p_nome, p_eventos, p_tipos_registro);
  perform privado.conferir_segredo_cifrado(p_cifrado, p_nonce, p_versao_chave, p_final);
  if p_identificador is null then
    raise exception 'identificador ausente' using errcode = '22023';
  end if;
  insert into public.webhooks_saida (identificador, nome, url, eventos, tipos_registro, segredo_cifrado, segredo_nonce,
                                     versao_chave, segredo_final, criado_por)
  values (p_identificador, btrim(p_nome), p_url, p_eventos, coalesce(p_tipos_registro, '{}'), p_cifrado, p_nonce,
          p_versao_chave, p_final, v_uid)
  returning * into w;
  return privado.webhook_em_json(w);
end;
$$;

create or replace function public.salvar_webhook_saida(
  p_id bigint, p_atualizado_em timestamptz, p_nome text, p_url text, p_eventos text[], p_tipos_registro text[],
  p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  w public.webhooks_saida;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  perform privado.conferir_assinatura_webhook(p_nome, p_eventos, p_tipos_registro);
  select * into w from public.webhooks_saida x where x.id = p_id for update;
  if not found then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  if w.atualizado_em is distinct from p_atualizado_em then
    raise exception 'webhook alterado' using errcode = '40001';
  end if;
  update public.webhooks_saida
     set nome = btrim(p_nome), url = p_url, eventos = p_eventos, tipos_registro = coalesce(p_tipos_registro, '{}')
   where id = p_id returning * into w;
  return privado.webhook_em_json(w);
end;
$$;

-- Ativar ou desativar (RF-X04). Reativar zera as falhas e recomeça as
-- 72 horas da RN-597.
create or replace function public.definir_situacao_webhook(p_id bigint, p_atualizado_em timestamptz, p_ativa boolean,
                                                           p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  w public.webhooks_saida;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if p_ativa is null then
    raise exception 'situação ausente' using errcode = '22023';
  end if;
  select * into w from public.webhooks_saida x where x.id = p_id for update;
  if not found then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  if w.atualizado_em is distinct from p_atualizado_em then
    raise exception 'webhook alterado' using errcode = '40001';
  end if;
  if p_ativa and w.estado <> 'ativa' then
    update public.webhooks_saida set estado = 'ativa', falhas_consecutivas = 0, ativado_em = now()
     where id = p_id returning * into w;
  elsif not p_ativa and w.estado <> 'desativada' then
    update public.webhooks_saida set estado = 'desativada' where id = p_id returning * into w;
  end if;
  return privado.webhook_em_json(w);
end;
$$;

-- "Gerar novo segredo" (RF-X05): o vigente vira o anterior por 24 horas
-- e continua decifrando com o AAD com que nasceu (divergência 4). O
-- identificador confirma que a Server Action cifrou para esta linha.
create or replace function public.trocar_segredo_webhook(
  p_id bigint, p_atualizado_em timestamptz, p_identificador uuid, p_cifrado bytea, p_nonce bytea,
  p_versao_chave smallint, p_final text, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  w public.webhooks_saida;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  perform privado.conferir_segredo_cifrado(p_cifrado, p_nonce, p_versao_chave, p_final);
  select * into w from public.webhooks_saida x where x.id = p_id for update;
  if not found then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  if w.atualizado_em is distinct from p_atualizado_em then
    raise exception 'webhook alterado' using errcode = '40001';
  end if;
  if w.identificador is distinct from p_identificador then
    raise exception 'segredo de outra linha' using errcode = '22023';
  end if;
  update public.webhooks_saida
     set segredo_anterior_cifrado = w.segredo_cifrado, segredo_anterior_nonce = w.segredo_nonce,
         segredo_anterior_versao = w.versao_chave, segredo_anterior_ate = now() + interval '24 hours',
         segredo_cifrado = p_cifrado, segredo_nonce = p_nonce, versao_chave = p_versao_chave, segredo_final = p_final
   where id = p_id returning * into w;
  perform privado.registrar_acao_de_pessoas('segredo_de_webhook_trocado', 'webhooks_saida', w.id::text,
                                            jsonb_build_object('versao_chave', p_versao_chave));
  return privado.webhook_em_json(w);
end;
$$;

create or replace function public.ler_webhooks_saida() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return coalesce((select jsonb_agg(privado.webhook_em_json(w) order by w.nome, w.id) from public.webhooks_saida w),
                  '[]'::jsonb);
end;
$$;

-- Últimas entregas de uma assinatura (RF-X17, RN-598): sem carga nem resposta.
create or replace function public.ler_entregas_webhook(p_webhook bigint, p_estado text default null,
                                                       p_limite integer default 50) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  if not exists (select 1 from public.webhooks_saida w where w.id = p_webhook) then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', e.id, 'id_evento', e.id_evento, 'evento', e.evento, 'numero', t.numero, 'estado', e.estado,
             'tentativas', e.tentativas, 'status_http', e.status_http, 'ultimo_erro', left(e.ultimo_erro, 200),
             'criado_em', e.criado_em, 'proxima_tentativa_em', e.proxima_tentativa_em, 'entregue_em', e.entregue_em)
           order by e.id desc)
      from (select * from public.entregas_webhook x
             where x.webhook_id = p_webhook and (p_estado is null or x.estado = p_estado)
             order by x.id desc limit least(greatest(coalesce(p_limite, 50), 1), 200)) e
      left join public.tarefas t on t.id = e.tarefa_id), '[]'::jsonb);
end;
$$;

-- Volta uma entrega à fila com a carga atual da projeção e o mesmo
-- id_evento (RN-598). A carga sai do banco, nunca de quem chama.
create or replace function privado.reabrir_entrega_webhook(p_id bigint) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  e public.entregas_webhook;
  v_carga jsonb;
begin
  select * into e from public.entregas_webhook x where x.id = p_id for update;
  if not found or e.estado not in ('dead_letter', 'falhou', 'entregue') then
    return false;
  end if;
  v_carga := privado.carga_webhook(e.tarefa_id);
  if v_carga is null then
    return false;
  end if;
  update public.entregas_webhook
     set estado = 'pendente', carga = v_carga, proxima_tentativa_em = now(), ultimo_erro = null
   where id = p_id;
  return true;
end;
$$;
revoke execute on function privado.reabrir_entrega_webhook(bigint) from public, anon, authenticated;

create or replace function public.reenviar_entrega_webhook(p_entrega bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_estado text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select e.estado into v_estado from public.entregas_webhook e where e.id = p_entrega;
  if not found then
    raise exception 'entrega não encontrada' using errcode = 'P0002';
  end if;
  if not privado.reabrir_entrega_webhook(p_entrega) then
    raise exception 'entrega não reenviável' using errcode = '23514';
  end if;
  perform privado.registrar_acao_de_pessoas('entrega_de_webhook_reenviada', 'entregas_webhook', p_entrega::text,
                                            jsonb_build_object('estado_anterior', v_estado));
  return jsonb_build_object('id', p_entrega, 'estado', 'pendente');
end;
$$;

create or replace function public.reenviar_dead_letter_webhook(p_webhook bigint, p_desde timestamptz, p_ate timestamptz,
                                                               p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_id bigint;
  n integer := 0;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if p_desde is null or p_ate is null or p_ate < p_desde or p_ate - p_desde > interval '30 days' then
    raise exception 'intervalo inválido' using errcode = '22023';
  end if;
  if not exists (select 1 from public.webhooks_saida w where w.id = p_webhook) then
    raise exception 'webhook não encontrado' using errcode = 'P0002';
  end if;
  for v_id in
    select e.id from public.entregas_webhook e
     where e.webhook_id = p_webhook and e.estado = 'dead_letter' and e.criado_em between p_desde and p_ate
     order by e.id limit 500
  loop
    if privado.reabrir_entrega_webhook(v_id) then
      n := n + 1;
    end if;
  end loop;
  perform privado.registrar_acao_de_pessoas('dead_letter_de_webhook_reenviadas', 'webhooks_saida', p_webhook::text,
                                            jsonb_build_object('quantidade', n));
  return jsonb_build_object('reenviadas', n);
end;
$$;

-- ---------------------------------------------------------------------
-- Modelos de mensagem (RF-X12, RF-X20)
-- ---------------------------------------------------------------------
create or replace function privado.modelo_em_json(m public.modelos_mensagem) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', m.id, 'codigo', m.codigo, 'canal', m.canal, 'assunto', m.assunto, 'corpo', m.corpo, 'ativo', m.ativo,
    'de_fabrica', m.corpo_fabrica is not null and m.assunto is not distinct from m.assunto_fabrica
                  and m.corpo = m.corpo_fabrica,
    'restauravel', m.corpo_fabrica is not null, 'atualizado_em', m.atualizado_em);
$$;
revoke execute on function privado.modelo_em_json(public.modelos_mensagem) from public, anon, authenticated;

create or replace function public.ler_modelos_mensagem() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return jsonb_build_object(
    'modelos', coalesce((select jsonb_agg(privado.modelo_em_json(m) order by m.codigo) from public.modelos_mensagem m),
                        '[]'::jsonb),
    'variaveis', to_jsonb(array['registro.numero', 'registro.tipo', 'registro.titulo', 'registro.estado',
                                'registro.prioridade', 'evento.frase', 'link']));
end;
$$;

-- Código e canal não mudam; o gatilho trg_modelos_mensagem_conferir
-- confere variáveis, chaves e tamanhos (23514).
create or replace function public.salvar_modelo_mensagem(p_id bigint, p_atualizado_em timestamptz, p_assunto text,
                                                         p_corpo text, p_ativo boolean,
                                                         p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  m public.modelos_mensagem;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into m from public.modelos_mensagem x where x.id = p_id for update;
  if not found then
    raise exception 'modelo não encontrado' using errcode = 'P0002';
  end if;
  if m.atualizado_em is distinct from p_atualizado_em then
    raise exception 'modelo alterado' using errcode = '40001';
  end if;
  update public.modelos_mensagem
     set assunto = nullif(p_assunto, ''), corpo = coalesce(p_corpo, ''), ativo = coalesce(p_ativo, m.ativo)
   where id = p_id returning * into m;
  return privado.modelo_em_json(m);
end;
$$;

create or replace function public.restaurar_modelo_mensagem(p_id bigint, p_atualizado_em timestamptz,
                                                            p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  m public.modelos_mensagem;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into m from public.modelos_mensagem x where x.id = p_id for update;
  if not found then
    raise exception 'modelo não encontrado' using errcode = 'P0002';
  end if;
  if m.atualizado_em is distinct from p_atualizado_em then
    raise exception 'modelo alterado' using errcode = '40001';
  end if;
  if m.corpo_fabrica is null then
    raise exception 'modelo sem texto de fábrica' using errcode = '22023';
  end if;
  update public.modelos_mensagem set assunto = m.assunto_fabrica, corpo = m.corpo_fabrica
   where id = p_id returning * into m;
  return privado.modelo_em_json(m);
end;
$$;

-- ---------------------------------------------------------------------
-- Regras de notificação (RF-X14, RF-X20)
-- ---------------------------------------------------------------------
create or replace function privado.regra_em_json(r public.regras_notificacao) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'nome', r.nome, 'tipo_registro', r.tipo_registro, 'evento', r.evento,
    'destinatarios', to_jsonb(r.destinatarios), 'canais', to_jsonb(r.canais), 'ativo', r.ativo,
    'desativada_em', r.desativada_em,
    'desativada_por', (select p.nome from public.perfis p where p.id = r.desativada_por),
    'atualizado_em', r.atualizado_em);
$$;
revoke execute on function privado.regra_em_json(public.regras_notificacao) from public, anon, authenticated;

create or replace function public.ler_regras_notificacao() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return coalesce((select jsonb_agg(privado.regra_em_json(r) order by r.evento, r.nome, r.id)
                     from public.regras_notificacao r), '[]'::jsonb);
end;
$$;

-- Cria (p_id nulo) ou edita. As restrições do esquema (nota privada só
-- para quem atende e nunca por e-mail; tarefa filha sem solicitante)
-- recusam com 23514; nada é apagado.
create or replace function public.salvar_regra_notificacao(
  p_id bigint, p_atualizado_em timestamptz, p_nome text, p_tipo_registro text, p_evento text, p_destinatarios text[],
  p_canais text[], p_ativo boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  r public.regras_notificacao;
  v_ativo boolean := coalesce(p_ativo, true);
begin
  if char_length(btrim(coalesce(p_nome, ''))) not between 1 and 120 or cardinality(coalesce(p_destinatarios, '{}')) = 0
     or cardinality(coalesce(p_canais, '{}')) = 0 then
    raise exception 'regra inválida' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.regras_notificacao (nome, tipo_registro, evento, destinatarios, canais, ativo, desativada_em,
                                           desativada_por)
    values (btrim(p_nome), p_tipo_registro, p_evento, p_destinatarios, p_canais, v_ativo,
            case when not v_ativo then now() end, case when not v_ativo then v_uid end)
    returning * into r;
    return privado.regra_em_json(r);
  end if;
  select * into r from public.regras_notificacao x where x.id = p_id for update;
  if not found then
    raise exception 'regra não encontrada' using errcode = 'P0002';
  end if;
  if r.atualizado_em is distinct from p_atualizado_em then
    raise exception 'regra alterada' using errcode = '40001';
  end if;
  update public.regras_notificacao
     set nome = btrim(p_nome), tipo_registro = p_tipo_registro, evento = p_evento, destinatarios = p_destinatarios,
         canais = p_canais, ativo = v_ativo,
         desativada_em = case when v_ativo then null when r.ativo then now() else r.desativada_em end,
         desativada_por = case when v_ativo then null when r.ativo then v_uid else r.desativada_por end
   where id = p_id returning * into r;
  return privado.regra_em_json(r);
end;
$$;

-- ---------------------------------------------------------------------
-- Registro de entregas e de chamadas (RF-X18, RF-X19)
-- ---------------------------------------------------------------------
-- Sem assunto, corpo nem endereço (RF-258): o nome de quem recebeu.
create or replace function public.ler_registro_de_entregas(p_canal text default null, p_estado text default null,
                                                           p_limite integer default 50) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', f.id, 'tipo_evento', f.tipo_evento, 'canal', f.canal, 'estado', f.estado,
             'tentativas', f.tentativas, 'ultimo_erro', left(f.ultimo_erro, 200),
             'motivo_supressao', f.motivo_supressao, 'numero', t.numero, 'destinatario', p.nome,
             'criado_em', f.criado_em, 'enviado_em', f.enviado_em, 'proxima_tentativa_em', f.proxima_tentativa_em)
           order by f.id desc)
      from (select * from public.fila_envios x
             where (p_canal is null or x.canal = p_canal) and (p_estado is null or x.estado = p_estado)
             order by x.id desc limit least(greatest(coalesce(p_limite, 50), 1), 200)) f
      left join public.tarefas t on t.id = f.tarefa_id
      left join public.perfis p on p.id = f.destinatario_id), '[]'::jsonb);
end;
$$;

-- Chamadas recebidas de uma origem (RF-385): sem corpo nem IP.
create or replace function public.ler_chamadas_de_origem(p_origem bigint, p_so_falhas boolean default false,
                                                         p_limite integer default 50) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  if not exists (select 1 from public.origens_integracao o where o.id = p_origem) then
    raise exception 'origem não encontrada' using errcode = 'P0002';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id_entrega', e.id_entrega, 'estado', e.estado, 'tentativas', e.tentativas, 'erro', left(e.erro, 200),
             'tamanho_bytes', e.tamanho_bytes, 'recebida_em', e.recebida_em, 'processada_em', e.processada_em)
           order by e.id desc)
      from (select * from public.entregas_recebidas x
             where x.origem_id = p_origem and (not coalesce(p_so_falhas, false) or x.estado in ('erro', 'descartada'))
             order by x.id desc limit least(greatest(coalesce(p_limite, 50), 1), 200)) e), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------
-- Execução: só authenticated (o banco confere o administrador dentro).
-- ---------------------------------------------------------------------
do $$
declare
  v_funcao text;
begin
  foreach v_funcao in array array[
    'public.criar_webhook_saida(uuid, text, text, text[], text[], bytea, bytea, smallint, text, uuid)',
    'public.salvar_webhook_saida(bigint, timestamptz, text, text, text[], text[], uuid)',
    'public.definir_situacao_webhook(bigint, timestamptz, boolean, uuid)',
    'public.trocar_segredo_webhook(bigint, timestamptz, uuid, bytea, bytea, smallint, text, uuid)',
    'public.ler_webhooks_saida()',
    'public.ler_entregas_webhook(bigint, text, integer)',
    'public.reenviar_entrega_webhook(bigint, uuid)',
    'public.reenviar_dead_letter_webhook(bigint, timestamptz, timestamptz, uuid)',
    'public.ler_modelos_mensagem()',
    'public.salvar_modelo_mensagem(bigint, timestamptz, text, text, boolean, uuid)',
    'public.restaurar_modelo_mensagem(bigint, timestamptz, uuid)',
    'public.ler_regras_notificacao()',
    'public.salvar_regra_notificacao(bigint, timestamptz, text, text, text, text[], text[], boolean, uuid)',
    'public.ler_registro_de_entregas(text, text, integer)',
    'public.ler_chamadas_de_origem(bigint, boolean, integer)']
  loop
    execute format('revoke execute on function %s from public, anon', v_funcao);
    execute format('grant execute on function %s to authenticated', v_funcao);
  end loop;
end;
$$;
