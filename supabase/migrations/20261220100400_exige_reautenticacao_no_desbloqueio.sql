-- ---------------------------------------------------------------------
-- 20261220100400_exige_reautenticacao_no_desbloqueio.sql
-- Versão 0.20.0, spec 0021, migração 5 de 5 (RF-D20 e RF-D23).
--
-- public.desbloquear_segundo_fator_usuario: cópia inteira da última cópia
-- vigente (20261219100500, com o aviso próprio do desbloqueio, PEND-251)
-- que sempre exige a reautenticação recente de quem pede
-- (privado.exigir_reautenticacao, migração 2), logo depois da guarda do
-- administrador em aal2, que fica com a mesma forma de linha.
--
-- Num arquivo só dela por dois motivos (R0021-20): a Prova 38 tira a guarda
-- de todas as cópias do desbloqueio, e a mesma linha é a guarda de
-- redefinir_mfa_usuario na migração 4, que a prova não pode alcançar; e as
-- Provas 47 e 48, que removem 20261219100500, passam a remover também este
-- arquivo, sem levar as outras RPCs junto. Nunca copia
-- privado.desbloquear_segundo_fator_pelo_operador, do mesmo arquivo de
-- origem: as Provas 43 e 46 tiram guardas dela das cópias conhecidas, e uma
-- cópia nova as faria passar sem a correção.
--
-- R10: mesma assinatura, mesma resposta; o único efeito novo é a recusa
-- 28R01 ou 28R02. A Prova 50 tira daqui a chamada. Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.desbloquear_segundo_fator_usuario(p_usuario uuid, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.exigir_administrador_aal2();
  v_removidas integer;
begin
  perform privado.exigir_reautenticacao();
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
