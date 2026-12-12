-- ---------------------------------------------------------------------
-- 20261219100400_avisa_desbloqueio_pelo_operador.sql
-- Versão 0.19.1, revisão R19 da spec 0020 (R0020-12, PEND-250): o
-- desbloqueio do segundo fator pelo operador depende de engenharia social
-- contra o operador (a função não sabe quem pediu), e a pessoa desbloqueada
-- não ficava sabendo. Se o pedido veio de quem tem a senha dela, a dona da
-- conta precisa do aviso.
--
-- Cópia inteira de privado.desbloquear_segundo_fator_pelo_operador (de
-- 20261219100100) que, depois da trilha, avisa a pessoa por
-- privado.avisar_seguranca_da_conta (conta.seguranca, no app e por
-- e-mail, com o teto de 10 minutos da 0.17.1). Esta migração só CHAMA a
-- função do aviso: as Provas 25 e 30 removem a migração dela, e o PRV09 só
-- roda quando ela existe. As guardas ficam com a mesma forma: a Prova 43
-- tira a recusa com outro administrador desta cópia e da de
-- 20261219100100, e a Prova 46, a recusa de quem não é administrador
-- ativo, também das duas.
--
-- Correção de documentação (R0020-11): o cabeçalho de 20261219100100 cita
-- PRV09e para os grants; eles estão em PRV09f.
--
-- O desbloqueio pelo administrador (public.desbloquear_segundo_fator_usuario,
-- 20261218100800) continua sem aviso: recriá-lo faria a Prova 38 passar sem
-- a correção dela (pendência proposta no relatório da 0.19.1).
--
-- R10: só recria uma função de `privado` sem grant para a sessão, que o
-- código não chama (só o operador, pelo RB-15). A Prova 47 remove esta
-- migração e exige que falhe exatamente PRV09g. Idempotente.
-- ---------------------------------------------------------------------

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
  -- R0020-12: a dona da conta fica sabendo, no app e por e-mail.
  perform privado.avisar_seguranca_da_conta(p_usuario, array[p_usuario],
    'Verificação em duas etapas desbloqueada',
    'O bloqueio da verificação em duas etapas da sua conta foi retirado pelo suporte do FeedSM, a pedido registrado num chamado. Se não foi você quem pediu, troque a senha e fale agora com o contato técnico da sua empresa.');
  return jsonb_build_object('id', p_usuario, 'tentativas_removidas', v_removidas);
end;
$$;

revoke execute on function privado.desbloquear_segundo_fator_pelo_operador(uuid, text)
  from public, anon, authenticated, service_role;
