-- =====================================================================
-- Spec 0017, correção R0017-12 (docs/09-seguranca/revisao-spec-0017.md,
-- seção 6.3; PEND-189): o aviso de segurança da conta (conta.seguranca,
-- RN-517) continua fora do limite de 20 e-mails por hora, sem atraso, mas
-- sem rajada.
--
-- Antes, um administrador que chamava definir_papeis_usuario em laço pela
-- Data API mandava um e-mail a cada outro administrador por chamada (30
-- chamadas, cerca de 29 e-mails por endereço). Agora, por destinatário e
-- pessoa afetada, sai no máximo um e-mail de conta.seguranca a cada 10
-- minutos: o seguinte da janela é gravado na fila já suprimido, com
-- motivo_supressao = 'seguranca_na_janela' e a pessoa afetada em
-- detalhes.pessoa_afetada (o registro de que houve a mudança), e o aviso
-- no app (notificacoes_app) sai sempre, um por chamada. O e-mail que sai
-- diz que as mudanças seguintes da janela aparecem só nos avisos do app.
--
-- A janela conta só os e-mails que foram para envio (estado fora de
-- suprimida e descartado) com criado_em nos últimos 10 minutos: uma rajada
-- contínua manda um e-mail a cada 10 minutos, nunca zero. O e-mail que sai
-- não passa pela trava nem pela conta do limite por hora
-- (privado.email_conta_no_limite continua isentando conta.seguranca).
-- Duas chamadas simultâneas para a mesma pessoa afetada ficam em série
-- pela trava da linha do perfil (privado.perfil_para_gravar, for update);
-- fora de READ COMMITTED, duas transações simultâneas poderiam mandar um
-- e-mail cada (a Data API roda em READ COMMITTED).
--
-- Novas: privado.avisar_seguranca_da_conta (aviso no app e e-mail com a
-- janela; cópia do corpo de privado.avisar_pessoas_com_tipo e de
-- privado.enfileirar_aviso_por_email, de 20261217100500 e 20261216100200,
-- que ficam como estão). Cópia inteira: public.definir_papeis_usuario de
-- 20261217100500, com a mudança marcada "R0017-12"; mesma assinatura e
-- mesma resposta (R10).
--
-- Migração própria para a Prova 30 (qa/banco/provar-regressao.sh): sem
-- ela, falham exatamente as LIM17. A Prova 25 remove esta e a
-- 20261217100500 juntas (esta recria a função daquela).
-- =====================================================================
create or replace function privado.avisar_seguranca_da_conta(p_afetado uuid, p_destinatarios uuid[],
                                                             p_titulo text, p_texto text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  m public.modelos_mensagem;
  v_texto text := left(coalesce(p_texto, ''), 1000);
  v_valores jsonb;
  v_assunto text;
  v_corpo text;
  n integer;
begin
  -- O aviso no app sai sempre (cópia de privado.avisar_pessoas_com_tipo).
  insert into public.notificacoes_app (destinatario_id, titulo, texto)
  select distinct d, left(p_titulo, 200), v_texto
    from unnest(coalesce(p_destinatarios, '{}')) d
    join public.perfis p on p.id = d and p.ativo and p.anonimizado_em is null;
  -- O e-mail, pelo modelo de aviso (cópia de privado.enfileirar_aviso_por_email).
  v_valores := jsonb_build_object('aviso.titulo', left(coalesce(p_titulo, ''), 200),
                                  'aviso.texto', left(v_texto || ' Outras mudanças nos papéis desta pessoa nos '
                                                      || 'próximos 10 minutos aparecem só nos avisos do FeedSM.', 1000));
  select * into m from public.modelos_mensagem x where x.codigo = 'aviso_conta_email' and x.ativo;
  if found then
    v_assunto := btrim(privado.renderizar_modelo(m.assunto, v_valores));
    v_corpo := privado.renderizar_modelo(m.corpo, v_valores);
  end if;
  if coalesce(v_assunto, '') = '' then
    v_assunto := left(coalesce(p_titulo, ''), 200);
  end if;
  if btrim(coalesce(v_corpo, '')) = '' then
    v_corpo := (v_valores ->> 'aviso.texto') || E'\n\nMensagem automática do FeedSM.';
  end if;
  -- R0017-12: com um e-mail de conta.seguranca da mesma pessoa afetada para
  -- o mesmo destinatário nos últimos 10 minutos, a linha nasce suprimida.
  insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo,
                                  estado, motivo_supressao, detalhes)
  select gen_random_uuid(), 'conta.seguranca', 'email', p.email, p.id, left(v_assunto, 300), left(v_corpo, 50000),
         case when j.na_janela then 'suprimida' else 'pendente' end,
         case when j.na_janela then 'seguranca_na_janela' end,
         jsonb_build_object('pessoa_afetada', p_afetado::text)
    from (select distinct d from unnest(coalesce(p_destinatarios, '{}')) d) x
    join public.perfis p on p.id = x.d
    cross join lateral (
      select exists (select 1 from public.fila_envios g
                      where g.canal = 'email' and g.tipo_evento = 'conta.seguranca'
                        and g.destinatario_id = p.id
                        and g.detalhes ->> 'pessoa_afetada' = p_afetado::text
                        and g.estado not in ('suprimida', 'descartado')
                        and g.criado_em > now() - interval '10 minutes') as na_janela) j
   where p.ativo and p.anonimizado_em is null and p.lote_demo_id is null and char_length(coalesce(p.email, '')) >= 3
  on conflict (id_evento, canal, destino) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function privado.avisar_seguranca_da_conta(uuid, uuid[], text, text) from public, anon, authenticated;

-- Cópia de 20261217100500 (R0017-12: o aviso de segurança passa pela janela).
create or replace function public.definir_papeis_usuario(
  p_usuario uuid, p_papeis text[], p_confirmacao boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v_novos text[] := privado.papeis_validos(p_papeis);
  v_atuais text[];
  v_admin_mudou boolean;
  v_nome text;
  v_cortou boolean := false;
begin
  perform privado.perfil_para_gravar(p_usuario);
  select coalesce(array_agg(pu.papel order by pu.papel), '{}') into v_atuais
    from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante';
  if exists (select 1 from unnest(v_novos) n where n in ('administrador', 'auditor') and not n = any (v_atuais))
     and not coalesce(p_confirmacao, false) then
    raise exception 'confirmação ausente' using errcode = '22023';
  end if;
  delete from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante' and not pu.papel = any (v_novos);
  insert into public.papeis_usuario (usuario_id, papel, concedido_por)
  select p_usuario, n, v_uid from unnest(v_novos) n
  on conflict (usuario_id, papel) do nothing;
  v_admin_mudou := ('administrador' = any (v_atuais)) <> ('administrador' = any (v_novos));
  if v_admin_mudou and p_usuario <> v_uid then
    perform privado.cortar_sessoes(p_usuario);
    v_cortou := true;
  end if;
  if v_admin_mudou or (('auditor' = any (v_atuais)) <> ('auditor' = any (v_novos))) then
    select p.nome into v_nome from public.perfis p where p.id = p_usuario;
    -- R0017-04: aviso de segurança da conta (RN-517), fora do limite por hora.
    -- R0017-12: no máximo um e-mail por destinatário e pessoa afetada a cada
    -- 10 minutos; o aviso no app sai sempre.
    perform privado.avisar_seguranca_da_conta(p_usuario,
      array(select pu.usuario_id from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
             where pu.papel = 'administrador' and p.ativo and pu.usuario_id <> v_uid),
      'Papéis de administração alterados',
      format('Os papéis de %s agora são: %s.', v_nome,
             coalesce(nullif(array_to_string(v_novos, ', '), ''), 'solicitante')));
  end if;
  return jsonb_build_object('id', p_usuario, 'papeis', to_jsonb(v_novos), 'sessoes_encerradas', v_cortou);
end;
$$;
