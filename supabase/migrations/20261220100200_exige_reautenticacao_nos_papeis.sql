-- ---------------------------------------------------------------------
-- 20261220100200_exige_reautenticacao_nos_papeis.sql
-- Versão 0.20.0, spec 0021, migração 3 de 5 (RF-D20 e RF-D23).
--
-- public.definir_papeis_usuario: cópia inteira da última cópia vigente
-- (20261217101300, com a janela do aviso de segurança da conta) que, quando
-- `administrador` ou `auditor` entra ou sai, exige a reautenticação recente
-- de quem pede (privado.exigir_reautenticacao, migração 2) depois da guarda
-- do administrador e antes de qualquer gravação: 28R02 sem o fator
-- estabelecido, 28R01 sem a prova recente do código na própria sessão.
-- Trocar só agente, coordenador ou gestor de mudanças não muda.
--
-- Num arquivo só dela porque as Provas 25 e 30, que removem 20261217101300,
-- passam a remover também este (sem isso, a cópia daqui faria as duas
-- passarem sem a correção que testam); a Prova 50 tira daqui a chamada.
-- R10: mesma assinatura, mesmos parâmetros, mesma resposta; o único efeito
-- novo é a recusa 28R01 ou 28R02 no caso privilegiado. Idempotente.
-- ---------------------------------------------------------------------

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
