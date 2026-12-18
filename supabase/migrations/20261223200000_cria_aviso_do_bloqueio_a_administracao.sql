-- ---------------------------------------------------------------------
-- 20261223200000_cria_aviso_do_bloqueio_a_administracao.sql
-- PEND-232 (spec 0019, emenda da PEND-232): aviso à administração quando o
-- teto do dia dos códigos do segundo fator estoura.
--
-- privado.avisar_seguranca_por_tipo: cópia inteira da última
-- (20261222100000) com um tipo a mais,
-- segundo_fator_bloqueado_na_administracao: destinatários são os
-- administradores ativos menos a própria pessoa bloqueada; a conta vem
-- pelo e-mail do perfil, nunca pelo nome; o texto é fixo, no case, como os
-- outros; a janela de 10 minutos é a mesma, por destinatário, pessoa
-- afetada e tipo, com a chave do tipo novo (um aviso da administração não
-- segura o da pessoa, nem o contrário). Quem chama é a cópia nova de
-- public.registrar_teto_do_segundo_fator (20261223200100), uma vez por
-- bloqueio, como o aviso à pessoa.
--
-- A linha da janela e a da vez têm a mesma forma da cópia anterior: as
-- Provas 65, 66 e 70 as trocam nas duas cópias. Este cabeçalho não repete
-- essas linhas. R10: mesma assinatura; os tipos antigos têm o mesmo texto e
-- os mesmos destinatários; nenhuma tabela, coluna ou check muda.
-- Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261222100000 (PEND-232: o tipo da administração).
create or replace function privado.avisar_seguranca_por_tipo(p_afetado uuid, p_aviso text, p_com_email boolean default true)
returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_tipo text;
  v_email text;
  v_papeis text;
  v_titulo text;
  v_texto text;
  v_complemento text;
  v_destinatarios uuid[];
  v_vez boolean;
  v_enviados integer := 0;
  r record;
begin
  if p_aviso is null or p_aviso not in ('papeis_alterados', 'segundo_fator_cadastrado', 'segundo_fator_bloqueado',
                                        'segundo_fator_desbloqueado', 'segundo_fator_desbloqueado_pelo_suporte',
                                        'segundo_fator_bloqueado_na_administracao') then
    raise exception 'aviso desconhecido' using errcode = '22023';
  end if;
  v_tipo := case when p_aviso = 'segundo_fator_desbloqueado_pelo_suporte' then 'segundo_fator_desbloqueado' else p_aviso end;
  select p.email into v_email from public.perfis p where p.id = p_afetado;
  if p_aviso = 'papeis_alterados' then
    select coalesce(string_agg(pu.papel, ', ' order by pu.papel), 'solicitante') into v_papeis
      from public.papeis_usuario pu where pu.usuario_id = p_afetado and pu.papel <> 'solicitante';
    v_destinatarios := array(select pu.usuario_id from public.papeis_usuario pu
                               join public.perfis p on p.id = pu.usuario_id
                              where pu.papel = 'administrador' and p.ativo
                                and pu.usuario_id is distinct from (select auth.uid()));
  elsif p_aviso = 'segundo_fator_bloqueado_na_administracao' then
    -- PEND-232: cada administrador ativo menos a própria pessoa bloqueada.
    v_destinatarios := array(select pu.usuario_id from public.papeis_usuario pu
                               join public.perfis p on p.id = pu.usuario_id
                              where pu.papel = 'administrador' and p.ativo
                                and pu.usuario_id <> p_afetado);
  else
    v_destinatarios := array[p_afetado];
  end if;
  case p_aviso
    when 'papeis_alterados' then
      v_titulo := 'Papéis de administração alterados';
      v_texto := 'Os papéis da conta ' || coalesce(v_email, 'sem e-mail') || ' agora são: ' || v_papeis || '.';
      v_complemento := 'Outras mudanças nos papéis desta conta nos próximos 10 minutos aparecem só nos avisos do FeedSM.';
    when 'segundo_fator_cadastrado' then
      v_titulo := 'Verificação em duas etapas ativada';
      v_texto := 'Um aplicativo autenticador foi cadastrado na sua conta. Se não foi você, fale agora com quem administra o FeedSM na sua empresa.';
      v_complemento := 'Outros avisos iguais a este nos próximos 10 minutos aparecem só nos avisos do FeedSM.';
    when 'segundo_fator_bloqueado' then
      v_titulo := 'Verificação em duas etapas bloqueada hoje';
      v_texto := 'Houve muitas tentativas de código da verificação em duas etapas na sua conta nas últimas 24 horas, e ela ficou bloqueada. Se não foi você, troque a senha e fale agora com quem administra o FeedSM na sua empresa, que pode desbloquear.';
      v_complemento := 'Outros avisos iguais a este nos próximos 10 minutos aparecem só nos avisos do FeedSM.';
    when 'segundo_fator_bloqueado_na_administracao' then
      v_titulo := 'Verificação em duas etapas bloqueada numa conta';
      v_texto := 'A verificação em duas etapas da conta ' || coalesce(v_email, 'sem e-mail')
                 || ' ficou bloqueada hoje por excesso de tentativas de código nas últimas 24 horas. Antes de desbloquear, '
                 || 'confirme com a pessoa por outro canal; se não foi ela, siga o RB-15: encerre as sessões da conta e '
                 || 'peça a troca da senha antes do desbloqueio.';
      v_complemento := 'Outros avisos iguais a este para esta conta nos próximos 10 minutos aparecem só nos avisos do FeedSM.';
    when 'segundo_fator_desbloqueado' then
      v_titulo := 'Verificação em duas etapas desbloqueada';
      v_texto := 'O bloqueio da verificação em duas etapas da sua conta foi retirado por quem administra o FeedSM na sua empresa. Se não foi você quem pediu, troque a senha e fale agora com a administração do FeedSM.';
      v_complemento := 'Outros desbloqueios da verificação em duas etapas desta conta nos próximos 10 minutos aparecem só nos avisos do FeedSM.';
    else
      v_titulo := 'Verificação em duas etapas desbloqueada';
      v_texto := 'O bloqueio da verificação em duas etapas da sua conta foi retirado pelo suporte do FeedSM, a pedido registrado num chamado. Se não foi você quem pediu, troque a senha e fale agora com o contato técnico da sua empresa.';
      v_complemento := 'Outros desbloqueios da verificação em duas etapas desta conta nos próximos 10 minutos aparecem só nos avisos do FeedSM.';
  end case;
  -- O aviso no app sai sempre, um por chamada e destinatário.
  insert into public.notificacoes_app (destinatario_id, titulo, texto)
  select p.id, left(v_titulo, 200), left(v_texto, 1000)
    from public.perfis p
   where p.id = any (v_destinatarios) and p.ativo and p.anonimizado_em is null;
  if not coalesce(p_com_email, true) then
    return 0;
  end if;
  for r in
    select p.id, p.email
      from public.perfis p
     where p.id = any (v_destinatarios)
       and p.ativo and p.anonimizado_em is null and p.lote_demo_id is null
       and char_length(coalesce(p.email, '')) >= 3
     order by p.id
  loop
    -- A vez do destinatário: grava a janela só se ela está fechada.
    v_vez := null;
    insert into privado.janelas_de_aviso as j (destinatario_id, afetado_id, aviso, ultimo_email_em)
    values (r.id, p_afetado, v_tipo, now())
    on conflict (destinatario_id, afetado_id, aviso) do update set ultimo_email_em = excluded.ultimo_email_em
       where j.ultimo_email_em <= now() - interval '10 minutes'
    returning true into v_vez;
    insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo,
                                    estado, motivo_supressao, detalhes)
    values (gen_random_uuid(), 'conta.seguranca', 'email', r.email, r.id, left(v_titulo, 300),
            left(v_texto || ' ' || v_complemento || E'\n\nMensagem automática do FeedSM.', 50000),
            case when v_vez then 'pendente' else 'suprimida' end,
            case when v_vez then null else 'seguranca_na_janela' end,
            jsonb_build_object('pessoa_afetada', p_afetado::text, 'aviso', v_tipo));
    if v_vez then
      v_enviados := v_enviados + 1;
    end if;
  end loop;
  return v_enviados;
end;
$$;
revoke execute on function privado.avisar_seguranca_por_tipo(uuid, text, boolean)
  from public, anon, authenticated, service_role;
