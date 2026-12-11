-- =====================================================================
-- Spec 0017, correção R0017-01 (docs/09-seguranca/revisao-spec-0017.md):
-- o limite de 5 testes por hora por pessoa (RF-Z09, RF-Z10) passa a morar
-- também no banco. Antes só a Server Action contava, e o administrador
-- com sessão aal2 chamava a RPC direto pela Data API sem teto nenhum.
--
-- Migração própria para a Prova 21 (qa/banco/provar-regressao.sh): sem
-- ela, a sexta chamada da hora passa e falham exatamente as LIM12.
--
-- public.enviar_teste_modelo e public.enviar_evento_teste_webhook são
-- cópias inteiras de 20261217100100 com UMA mudança cada (marcada "R0017-01"):
-- a conferência do limite logo depois da entrada na administração. A
-- resposta não muda (R10: o código da 0.16.0 lê por esquema estrito).
-- =====================================================================

-- Conta os dois testes juntos (o mesmo limitador da Server Action), pela
-- trilha ACAO do próprio ator na última hora, com uma trava de transação
-- por pessoa para duas chamadas simultâneas não passarem juntas. A trava
-- é a única que esta transação espera: a do endereço de e-mail nunca
-- espera (20261217100600), então não há ciclo entre as duas.
create or replace function privado.conferir_limite_de_testes(p_ator uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('administracao.testes:' || p_ator::text, 0));
  if (select count(*) from public.auditoria a
       where a.ator_id = p_ator and a.operacao = 'ACAO' and a.acao in ('modelo_testado', 'webhook_testado')
         and a.criado_em > now() - interval '1 hour') >= 5 then
    raise exception 'limite de testes' using errcode = '54000';
  end if;
end;
$$;
revoke execute on function privado.conferir_limite_de_testes(uuid) from public, anon, authenticated;

-- Cópia de 20261217100100 (R0017-01: conferência do limite).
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
  perform privado.conferir_limite_de_testes(v_uid);  -- R0017-01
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


-- Cópia de 20261217100100 (R0017-01: conferência do limite; o ator sai da entrada).
create or replace function public.enviar_evento_teste_webhook(p_id bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  w public.webhooks_saida;
begin
  perform privado.conferir_limite_de_testes(v_uid);  -- R0017-01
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

