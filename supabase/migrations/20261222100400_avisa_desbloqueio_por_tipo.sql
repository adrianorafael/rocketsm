-- ---------------------------------------------------------------------
-- 20261222100400_avisa_desbloqueio_por_tipo.sql
-- Versão 0.20.3, PEND-296, PEND-263 e PEND-285 (R0020-17).
--
-- Cópias inteiras das últimas versões dos dois desbloqueios do segundo
-- fator, que avisam por privado.avisar_seguranca_por_tipo (20261222100000)
-- em vez de privado.avisar_desbloqueio_do_segundo_fator:
--   1. public.desbloquear_segundo_fator_usuario, de 20261220100400 (com a
--      reautenticação da spec 0021);
--   2. privado.desbloquear_segundo_fator_pelo_operador, de 20261219100500.
-- O e-mail tem texto fixo e janela própria do desbloqueio, que não segura
-- o aviso de bloqueio nem o de cadastro seguinte da pessoa (PEND-263); sem
-- tentativa removida, só a trilha e o aviso no app, sem e-mail e sem
-- janela (PEND-285): nenhum administrador abre janela sobre quem não está
-- bloqueado. Os textos são os mesmos.
--
-- As guardas têm a mesma forma de linha das cópias anteriores: as Provas
-- 38 e 50 as trocam também aqui (a do administrador em aal2 e a da
-- reautenticação), e as 43 e 46, as duas recusas do operador; as Provas 47
-- e 48 removem também este arquivo. R10: mesmas assinaturas, mesmas
-- respostas. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261220100400 (PEND-296 e PEND-285: o aviso por tipo).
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
  -- PEND-251: a dona da conta fica sabendo, no app e, quando alguma
  -- tentativa foi removida, por e-mail (PEND-285); texto fixo e janela
  -- própria do desbloqueio (PEND-296, PEND-263).
  perform privado.avisar_seguranca_por_tipo(p_usuario, 'segundo_fator_desbloqueado', v_removidas > 0);
  return jsonb_build_object('id', p_usuario, 'tentativas_removidas', v_removidas);
end;
$$;
revoke execute on function public.desbloquear_segundo_fator_usuario(uuid, uuid) from public, anon;
grant execute on function public.desbloquear_segundo_fator_usuario(uuid, uuid) to authenticated;

-- Cópia de 20261219100500 (PEND-296 e PEND-285: o aviso por tipo).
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
  -- R0020-12 e PEND-252: a dona da conta fica sabendo, no app e, quando
  -- alguma tentativa foi removida, por e-mail (PEND-285); texto fixo e
  -- janela própria do desbloqueio (PEND-296, PEND-263).
  perform privado.avisar_seguranca_por_tipo(p_usuario, 'segundo_fator_desbloqueado_pelo_suporte', v_removidas > 0);
  return jsonb_build_object('id', p_usuario, 'tentativas_removidas', v_removidas);
end;
$$;

revoke execute on function privado.desbloquear_segundo_fator_pelo_operador(uuid, text)
  from public, anon, authenticated, service_role;
