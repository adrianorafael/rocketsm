-- ---------------------------------------------------------------------
-- 20261219100500_avisa_desbloqueio_do_segundo_fator.sql
-- Versão 0.19.2, spec 0020 seção 16 (PEND-251 e PEND-252; observação O3
-- da reconferência da 0.19.1).
--
-- 1. privado.avisar_desbloqueio_do_segundo_fator(afetado, titulo, texto),
--    nova: o aviso de que o bloqueio do segundo fator foi retirado, no app
--    (sempre) e por e-mail. Cópia do corpo de privado.avisar_seguranca_da_conta
--    (20261217101300, que fica como está: as Provas 25 e 30 removem aquela
--    migração, e recriar a função lá faria as duas passarem sem a correção)
--    com duas diferenças:
--      a. o texto do e-mail não fala de "mudanças nos papéis" (PEND-252);
--      b. a janela de 10 minutos é própria: o e-mail só nasce suprimido
--         (seguranca_na_janela) quando já saiu outro e-mail de DESBLOQUEIO
--         da mesma pessoa afetada para o mesmo destinatário nos últimos 10
--         minutos. O e-mail do bloqueio (ou de papéis) não o suprime: o
--         desbloqueio vem quase sempre minutos depois do bloqueio e é o
--         momento em que a dona precisa saber. O teto continua (quem
--         desbloqueia pode repetir em laço: R0017-12).
--    O e-mail continua `conta.seguranca` (isento do limite por hora em
--    privado.email_conta_no_limite) e leva detalhes.pessoa_afetada e
--    detalhes.aviso = 'segundo_fator_desbloqueado'. Sentido inverso,
--    aceito: este e-mail entra na janela de avisar_seguranca_da_conta e
--    pode suprimir o e-mail de um bloqueio novo nos 10 minutos seguintes
--    (o aviso no app sai sempre, e a trilha grava). Duas chamadas
--    simultâneas para a mesma pessoa ficam em série pela linha do perfil.
-- 2. public.desbloquear_segundo_fator_usuario: cópia inteira de
--    20261218100800 que, depois da trilha, avisa a pessoa (PEND-251).
--    Mesma assinatura, mesma resposta (R10). A guarda do administrador em
--    aal2 tem a mesma forma de linha: a Prova 38 a tira das duas cópias.
-- 3. privado.desbloquear_segundo_fator_pelo_operador: cópia inteira de
--    20261219100400 com o aviso novo no lugar de avisar_seguranca_da_conta
--    (PEND-252). As guardas têm a mesma forma de linha: as Provas 43 e 46
--    as tiram das três cópias (20261219100100, 20261219100400 e esta).
--
-- R10: uma função nova de `privado` sem grant para a sessão e duas
-- recriadas com a mesma assinatura e a mesma resposta; nenhuma tabela,
-- coluna ou check muda. A Prova 47 remove 20261219100400 e esta; a Prova
-- 48 remove só esta (falham ENT06a a ENT06c e PRV09h). Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.avisar_desbloqueio_do_segundo_fator(p_afetado uuid, p_titulo text, p_texto text)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m public.modelos_mensagem;
  v_texto text := left(coalesce(p_texto, ''), 1000);
  v_valores jsonb;
  v_assunto text;
  v_corpo text;
  n integer;
begin
  -- Em série por pessoa afetada: duas chamadas ao mesmo tempo não mandam um e-mail cada.
  perform 1 from public.perfis p where p.id = p_afetado for update;
  -- O aviso no app sai sempre.
  insert into public.notificacoes_app (destinatario_id, titulo, texto)
  select p.id, left(p_titulo, 200), v_texto
    from public.perfis p
   where p.id = p_afetado and p.ativo and p.anonimizado_em is null;
  -- O e-mail, pelo modelo de aviso, com texto próprio (PEND-252).
  v_valores := jsonb_build_object('aviso.titulo', left(coalesce(p_titulo, ''), 200),
                                  'aviso.texto', left(v_texto || ' Outros desbloqueios da verificação em duas etapas desta conta nos '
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
  -- Janela própria: só outro e-mail de desbloqueio da mesma pessoa suprime este.
  insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo,
                                  estado, motivo_supressao, detalhes)
  select gen_random_uuid(), 'conta.seguranca', 'email', p.email, p.id, left(v_assunto, 300), left(v_corpo, 50000),
         case when j.na_janela then 'suprimida' else 'pendente' end,
         case when j.na_janela then 'seguranca_na_janela' end,
         jsonb_build_object('pessoa_afetada', p_afetado::text, 'aviso', 'segundo_fator_desbloqueado')
    from public.perfis p
    cross join lateral (
      select exists (select 1 from public.fila_envios g
                      where g.canal = 'email' and g.tipo_evento = 'conta.seguranca'
                        and g.destinatario_id = p.id
                        and g.detalhes ->> 'pessoa_afetada' = p_afetado::text
                        and g.detalhes ->> 'aviso' = 'segundo_fator_desbloqueado'
                        and g.estado not in ('suprimida', 'descartado')
                        and g.criado_em > now() - interval '10 minutes') as na_janela) j
   where p.id = p_afetado and p.ativo and p.anonimizado_em is null and p.lote_demo_id is null
     and char_length(coalesce(p.email, '')) >= 3
  on conflict (id_evento, canal, destino) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function privado.avisar_desbloqueio_do_segundo_fator(uuid, text, text)
  from public, anon, authenticated, service_role;

-- Cópia de 20261218100800 (PEND-251: avisa a pessoa desbloqueada).
create or replace function public.desbloquear_segundo_fator_usuario(p_usuario uuid, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.exigir_administrador_aal2();
  v_removidas integer;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_usuario = v_uid then
    raise exception 'a própria conta' using errcode = '42501';
  end if;
  perform privado.perfil_para_gravar(p_usuario);
  delete from public.eventos_limite e
   where e.chave in ('segundo_fator:' || p_usuario::text, 'segundo_fator_dia:' || p_usuario::text);
  get diagnostics v_removidas = row_count;
  perform privado.registrar_acao_de_pessoas('segundo_fator_desbloqueado_pelo_administrador', 'public.perfis', p_usuario::text,
                                            jsonb_build_object('tentativas_removidas', v_removidas));
  -- PEND-251: a dona da conta fica sabendo, no app e por e-mail.
  perform privado.avisar_desbloqueio_do_segundo_fator(p_usuario,
    'Verificação em duas etapas desbloqueada',
    'O bloqueio da verificação em duas etapas da sua conta foi retirado por quem administra o FeedSM na sua empresa. Se não foi você quem pediu, troque a senha e fale agora com a administração do FeedSM.');
  return jsonb_build_object('id', p_usuario, 'tentativas_removidas', v_removidas);
end;
$$;
revoke execute on function public.desbloquear_segundo_fator_usuario(uuid, uuid) from public, anon;
grant execute on function public.desbloquear_segundo_fator_usuario(uuid, uuid) to authenticated;

-- Cópia de 20261219100400 (PEND-252: o aviso com texto e janela próprios).
create or replace function privado.desbloquear_segundo_fator_pelo_operador(p_usuario uuid, p_referencia text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_referencia text := btrim(coalesce(p_referencia, ''));
  v_removidas integer;
begin
  if char_length(v_referencia) not between 3 and 120 then
    raise exception 'referência do pedido fora do formato' using errcode = '22023';
  end if;
  if not exists (select 1
                   from public.perfis p
                   join public.papeis_usuario pu on pu.usuario_id = p.id and pu.papel = 'administrador'
                  where p.id = p_usuario and p.ativo and p.anonimizado_em is null) then
    raise exception 'só para administrador ativo; demais pessoas pelo RB-15' using errcode = '42501';
  end if;
  if privado.outros_administradores(p_usuario) > 0 then
    raise exception 'há outro administrador ativo: use o RB-15' using errcode = '42501';
  end if;
  delete from public.eventos_limite e
   where e.chave in ('segundo_fator:' || p_usuario::text, 'segundo_fator_dia:' || p_usuario::text);
  get diagnostics v_removidas = row_count;
  perform privado.registrar_acao_de_pessoas('segundo_fator_desbloqueado_pelo_operador', 'public.perfis', p_usuario::text,
                                            jsonb_build_object('tentativas_removidas', v_removidas, 'referencia', v_referencia));
  -- R0020-12 e PEND-252: a dona da conta fica sabendo, no app e por e-mail.
  perform privado.avisar_desbloqueio_do_segundo_fator(p_usuario,
    'Verificação em duas etapas desbloqueada',
    'O bloqueio da verificação em duas etapas da sua conta foi retirado pelo suporte do FeedSM, a pedido registrado num chamado. Se não foi você quem pediu, troque a senha e fale agora com o contato técnico da sua empresa.');
  return jsonb_build_object('id', p_usuario, 'tentativas_removidas', v_removidas);
end;
$$;

revoke execute on function privado.desbloquear_segundo_fator_pelo_operador(uuid, text)
  from public, anon, authenticated, service_role;
