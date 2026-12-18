-- ---------------------------------------------------------------------
-- 20261222100300_avisa_papeis_por_tipo.sql
-- Versão 0.20.3, PEND-296 e PEND-263.
--
-- public.definir_papeis_usuario: cópia inteira da última (20261220100200,
-- com a reautenticação da spec 0021) que avisa por
-- privado.avisar_seguranca_por_tipo (20261222100000) em vez de
-- privado.avisar_seguranca_da_conta: texto fixo, que identifica a conta
-- pelo e-mail do perfil e não mais pelo nome, e a janela de 10 minutos por
-- destinatário, pessoa afetada e tipo em privado.janelas_de_aviso, que o
-- reenvio de um e-mail antigo não move. Os destinatários continuam os
-- administradores ativos menos quem pediu.
--
-- Num arquivo só dela porque as Provas 25 e 30, que removem 20261217101300
-- e 20261220100200, passam a remover também este, e a Prova 50 tira daqui
-- a chamada da reautenticação. R10: mesma assinatura, mesma resposta.
-- Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261220100200 (PEND-296: o aviso por tipo).
create or replace function public.definir_papeis_usuario(
  p_usuario uuid, p_papeis text[], p_confirmacao boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v_novos text[] := privado.papeis_validos(p_papeis);
  v_atuais text[];
  v_admin_mudou boolean;
  v_cortou boolean := false;
begin
  perform privado.perfil_para_gravar(p_usuario);
  select coalesce(array_agg(pu.papel order by pu.papel), '{}') into v_atuais
    from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante';
  -- Spec 0021 (RF-D20): papel privilegiado entra ou sai, a reautenticação recente.
  if (('administrador' = any (v_atuais)) <> ('administrador' = any (v_novos)))
     or (('auditor' = any (v_atuais)) <> ('auditor' = any (v_novos))) then
    perform privado.exigir_reautenticacao();
  end if;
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
    -- R0017-04: aviso de segurança da conta (RN-517), fora do limite por hora.
    -- PEND-296: texto fixo (a conta pelo e-mail, nunca pelo nome) e no máximo
    -- um e-mail por destinatário, pessoa afetada e tipo a cada 10 minutos,
    -- pela janela de privado.janelas_de_aviso; o aviso no app sai sempre.
    perform privado.avisar_seguranca_por_tipo(p_usuario, 'papeis_alterados');
  end if;
  return jsonb_build_object('id', p_usuario, 'papeis', to_jsonb(v_novos), 'sessoes_encerradas', v_cortou);
end;
$$;
