-- ---------------------------------------------------------------------
-- 20261225100100_trava_administradores_nos_papeis.sql
-- PEND-358 (spec 0021, emenda da PEND-358, RF-D12c; revisão da 0.21.2,
-- R0212-01).
--
-- public.definir_papeis_usuario: cópia inteira da última
-- (20261222100300), com a trava dos administradores
-- (privado.travar_se_administrador, 20261225100000) como primeira
-- instrução, quando a lista nova não tem administrador: antes da guarda de
-- quem age (que saiu do `declare` para o corpo, para ser lida depois da
-- espera) e antes da trava da linha do perfil. Quem perdeu o papel enquanto
-- esperava recebe 42501; a contagem do gatilho vê o que a outra transação
-- gravou. A ordem da guarda e da validação dos papéis não muda (a guarda
-- primeiro). Troca que mantém o administrador não toma a trava.
--
-- Num arquivo só dela: as Provas 25, 30 e 64, que removem a cópia
-- anterior, removem também esta; a 50 tira daqui a reautenticação; a 94
-- tira a linha da trava. R10: mesma assinatura, mesma resposta, sem grant
-- novo. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261222100300 (PEND-358: a trava dos administradores no começo).
create or replace function public.definir_papeis_usuario(
  p_usuario uuid, p_papeis text[], p_confirmacao boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid;
  v_novos text[];
  v_atuais text[];
  v_admin_mudou boolean;
  v_cortou boolean := false;
begin
  -- PEND-358: a lista nova sem administrador pode tirar um administrador
  -- ativo; a trava vem antes da guarda e de qualquer trava de linha.
  if not coalesce('administrador' = any (p_papeis), false) then
    perform privado.travar_se_administrador(p_usuario);
  end if;
  v_uid := privado.entrar_na_administracao(p_id_correlacao);
  v_novos := privado.papeis_validos(p_papeis);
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
