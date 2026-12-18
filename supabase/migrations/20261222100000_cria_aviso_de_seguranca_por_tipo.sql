-- ---------------------------------------------------------------------
-- 20261222100000_cria_aviso_de_seguranca_por_tipo.sql
-- Versão 0.20.3, PEND-296, PEND-263 e PEND-285 (revisão da spec 0020,
-- R0020-17; conferências da spec 0021, R0021-37 e R0021-46).
--
-- privado.avisar_seguranca_por_tipo(afetado, aviso, com_email), nova: o
-- aviso de segurança da conta que as RPCs da sessão e do operador mandam
-- (papéis de administração, segundo fator cadastrado, bloqueado e
-- desbloqueado), no lugar de privado.avisar_seguranca_da_conta e de
-- privado.avisar_desbloqueio_do_segundo_fator, que ficam como estão e sem
-- chamador vigente (as Provas 25, 30, 47 e 48 removem as migrações delas, e
-- recriá-las faria aquelas provas passarem sem a correção que testam):
--
-- 1. Texto fixo. Título, texto e complemento são constantes desta função,
--    escolhidos pelo tipo num case; nenhum modelo de modelos_mensagem
--    participa (o aviso_conta_email, que a administração edita sem
--    reautenticação, não é lido), e quem chama passa só a pessoa afetada e
--    o tipo. Os únicos valores variáveis são o e-mail da conta
--    (perfis.email, que a sessão não grava) e, no aviso dos papéis, a lista
--    de papéis gravada em papeis_usuario; nunca o nome.
-- 2. Janela de 10 minutos por destinatário, pessoa afetada e tipo, em
--    privado.janelas_de_aviso (a tabela da 0.20.0, sem grant para ninguém),
--    gravada só por esta função e por privado.avisar_seguranca_em_texto_fixo,
--    cada uma com os próprios tipos. Nunca lê fila_envios.criado_em, que
--    public.reenviar_envio regrava: o reenvio de um e-mail antigo não move
--    a janela. A vez é tomada num comando só (insert com on conflict do
--    update condicionado), sem decidir e gravar em dois passos: duas
--    chamadas simultâneas para o mesmo destinatário, pessoa e tipo mandam
--    um e-mail só. Dentro da janela, a linha da fila nasce suprimida com
--    seguranca_na_janela, como na 0.17.1; o aviso no app sai sempre.
-- 3. Um tipo não segura outro: o desbloqueio não suprime o próximo aviso
--    de bloqueio ou de cadastro da pessoa, nem o contrário (PEND-263).
-- 4. Com p_com_email falso (o desbloqueio sem tentativas removidas), só o
--    aviso no app: nenhum e-mail e nenhuma janela (PEND-285).
--
-- Tipos (detalhes.aviso e chave da janela): papeis_alterados,
-- segundo_fator_cadastrado, segundo_fator_bloqueado e
-- segundo_fator_desbloqueado; o desbloqueio pelo suporte
-- (segundo_fator_desbloqueado_pelo_suporte) usa outro texto e a janela do
-- desbloqueio. Outro valor: 22023. Destinatários: nos papéis, cada
-- administrador ativo menos quem pediu (como a 0.17.1); nos outros, a
-- própria pessoa. conta.seguranca continua isento do limite por hora em
-- privado.email_conta_no_limite.
--
-- A janela é lida numa linha de forma fixa (a que começa com
-- "where j.ultimo_email_em <=", depois do "do update"), que as Provas 65 e
-- 66 trocam. R10: uma função nova de privado, sem grant para a sessão;
-- nenhuma tabela, coluna ou check muda. Idempotente.
-- ---------------------------------------------------------------------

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
                                        'segundo_fator_desbloqueado', 'segundo_fator_desbloqueado_pelo_suporte') then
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
