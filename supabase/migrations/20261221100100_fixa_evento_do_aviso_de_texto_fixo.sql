-- ---------------------------------------------------------------------
-- 20261221100100_fixa_evento_do_aviso_de_texto_fixo.sql
-- Versão 0.20.1, correção do R020A-05 (docs/09-seguranca/revisao-0.20.0-banco.md).
--
-- O id_evento do aviso de texto fixo (privado.avisar_seguranca_em_texto_fixo)
-- era o md5 do aviso, da pessoa e do TEXTO da marca (timestamptz::text), que
-- sai no TimeZone da conexão: a mesma marca dava id_evento diferente em
-- conexões com fusos diferentes, e o `on conflict (id_evento, canal,
-- destino) do nothing` deixava de deduplicar entre elas. A barreira que
-- sobrava era o avisado_em gravado na mesma transação.
--
-- Correção: a marca entra no md5 pelos segundos desde a época Unix
-- (extract(epoch from ...), numeric com microssegundos), que não dependem
-- do fuso. Nada mais muda na função.
--
-- Cópia inteira de 20261220100100, com a mesma linha da janela que a Prova
-- 60 troca nas duas cópias. A Prova 62 remove este arquivo e espera
-- exatamente TAD19a.
--
-- R10: mesma assinatura e mesma resposta. Uma marca já avisada pelo código
-- 0.20.0 não é avisada de novo (o avisado_em continua decidindo); só o
-- id_evento de um aviso novo muda de forma. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261220100100, com o id_evento independente do fuso.
create or replace function privado.avisar_seguranca_em_texto_fixo(p_afetado uuid, p_aviso text, p_desde timestamptz)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_ultimo timestamptz;
  v_marca timestamptz;
  v_email text;
  v_privilegiada boolean;
  v_fuso text;
  v_quando text;
  v_evento uuid;
  v_titulo text;
  v_texto text;
  v_destinatarios integer := 0;
  v_id bigint;
  r record;
begin
  if p_aviso is null or p_aviso not in ('fatores_mudaram', 'senha_trocada') then
    raise exception 'aviso desconhecido' using errcode = '22023';
  end if;
  v_ultimo := privado.ultimo_email_de_aviso(p_afetado, p_aviso);
  if v_ultimo is not null and v_ultimo > now() - interval '10 minutes' then
    return 'na_janela';
  end if;
  if p_aviso = 'fatores_mudaram' then
    select k.mudou_em into v_marca from privado.fatores_conhecidos k where k.usuario_id = p_afetado;
  else
    select s.trocada_em into v_marca from privado.senhas_trocadas s where s.usuario_id = p_afetado;
  end if;
  select p.email into v_email from public.perfis p where p.id = p_afetado;
  v_privilegiada := exists (select 1 from public.papeis_usuario pu
                             where pu.usuario_id = p_afetado and pu.papel in ('administrador', 'auditor'));
  select coalesce(nullif(btrim(i.fuso), ''), 'America/Sao_Paulo') into v_fuso from public.instalacao i limit 1;
  v_quando := to_char(coalesce(p_desde, v_marca, now()) at time zone coalesce(v_fuso, 'America/Sao_Paulo'),
                      'DD/MM/YYYY "às" HH24:MI');
  v_evento := md5(p_aviso || ':' || p_afetado::text || ':'
                  || extract(epoch from coalesce(v_marca, p_desde, now()))::text)::uuid;
  for r in
    select p.id, p.email, (p.id = p_afetado) as e_a_pessoa
      from public.perfis p
     where p.ativo and p.anonimizado_em is null and p.lote_demo_id is null
       and char_length(coalesce(p.email, '')) >= 3
       and (p.id = p_afetado
            or (v_privilegiada and v_email is not null and p.id <> p_afetado
                and exists (select 1 from public.papeis_usuario pu
                             where pu.usuario_id = p.id and pu.papel = 'administrador')))
     order by p.id
  loop
    v_destinatarios := v_destinatarios + 1;
    if p_aviso = 'fatores_mudaram' and r.e_a_pessoa then
      v_titulo := 'Verificação em duas etapas alterada';
      v_texto := 'Os fatores da verificação em duas etapas da sua conta mudaram desde ' || v_quando
                 || ': um aplicativo foi cadastrado, confirmado ou removido. Se não foi você, avise agora a '
                 || 'administração, porque alguém pode estar usando a sua sessão.';
    elsif p_aviso = 'fatores_mudaram' then
      v_titulo := 'Verificação em duas etapas da conta ' || v_email || ' alterada';
      v_texto := 'Os fatores da verificação em duas etapas da conta ' || v_email
                 || ', que tem acesso de administração ou de auditoria, mudaram desde ' || v_quando
                 || '. Se a pessoa não confirmar que foi ela, siga o RB-15: desative a conta e redefina o segundo '
                 || 'fator dela, reative a conta quando os dois forem concluídos e peça a ela que troque a senha '
                 || 'pelo link do e-mail logo em seguida.';
    elsif r.e_a_pessoa then
      v_titulo := 'Senha da sua conta alterada';
      v_texto := 'A senha da sua conta do FeedSM foi definida ou alterada desde ' || v_quando
                 || '. Se não foi você, avise agora a administração. Depois, use o ''Esqueci minha senha'' da '
                 || 'tela de entrada; se a tela pedir o código e você não tiver o aplicativo, espere a administração.';
    else
      v_titulo := 'Senha da conta ' || v_email || ' alterada';
      v_texto := 'A senha da conta ' || v_email || ', que tem acesso de administração ou de auditoria, foi '
                 || 'definida ou alterada desde ' || v_quando
                 || '. Se a pessoa não confirmar que foi ela, siga o RB-15.';
    end if;
    -- O e-mail é o sinal; conta.seguranca é isento do limite por hora.
    insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo, detalhes)
    values (v_evento, 'conta.seguranca', 'email', r.email, r.id, left(v_titulo, 300),
            left(v_texto || E'\n\nMensagem automática do FeedSM.', 50000),
            jsonb_build_object('pessoa_afetada', p_afetado::text, 'aviso', p_aviso,
                               'desde', coalesce(p_desde, v_marca)))
    on conflict (id_evento, canal, destino) do nothing
    returning id into v_id;
    if v_id is not null then
      insert into public.notificacoes_app (destinatario_id, titulo, texto)
      values (r.id, left(v_titulo, 200), left(v_texto, 1000));
      insert into privado.janelas_de_aviso as j (destinatario_id, afetado_id, aviso, ultimo_email_em)
      values (r.id, p_afetado, p_aviso, now())
      on conflict (destinatario_id, afetado_id, aviso) do update set ultimo_email_em = excluded.ultimo_email_em;
    end if;
    v_id := null;
  end loop;
  return case when v_destinatarios = 0 then 'sem_destinatario' else 'enviado' end;
end;
$$;

revoke execute on function privado.avisar_seguranca_em_texto_fixo(uuid, text, timestamptz) from public, anon, authenticated, service_role;
