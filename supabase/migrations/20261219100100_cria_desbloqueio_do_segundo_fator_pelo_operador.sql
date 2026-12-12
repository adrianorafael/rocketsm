-- ---------------------------------------------------------------------
-- 20261219100100_cria_desbloqueio_do_segundo_fator_pelo_operador.sql
-- Spec 0020 (RF-H13; PEND-150): o caminho do RB-15 quando a pessoa
-- bloqueada no segundo fator é o ÚNICO administrador ativo da instalação
-- (o caso da primeira administradora `seed` com MFA exigido). Sem outro
-- administrador em aal2, `public.desbloquear_segundo_fator_usuario` não
-- tem quem a chame, e a própria conta não se desbloqueia (20261218100800).
--
--   privado.desbloquear_segundo_fator_pelo_operador(usuario, referencia):
--     chamada só pelo operador, com a conexão do dono das migrações
--     (POSTGRES_URL_NON_POOLING, como o seed), nunca pela sessão nem pela
--     Data API. Apaga as duas chaves do segundo fator da pessoa
--     (`segundo_fator:` e `segundo_fator_dia:`) e grava
--     `segundo_fator_desbloqueado_pelo_operador` na trilha, como sistema,
--     com a referência do pedido (número do chamado ou do contato
--     técnico, 3 a 120 caracteres) e quantas tentativas saíram.
--     Recusa (42501) quando a pessoa não é administradora ativa (vale o
--     RB-15 com o administrador) e quando existe OUTRO administrador
--     ativo (vale o RB-15: quem tem aal2 desbloqueia, com trilha de quem
--     foi); recusa (22023) a referência fora do formato.
--
-- Não afrouxa nenhuma barreira: a função não mexe no fator, na senha, no
-- aal nem nos papéis; só zera o contador que a própria pessoa (ou quem
-- tem a senha dela) encheu. Se as tentativas não eram dela, o RB-09 vem
-- antes (docs/08-processos/operacao-e-runbooks.md, RB-15).
--
-- Nenhuma execução para public, anon, authenticated nem service_role
-- (PRV09e). R10: só uma função nova, que o código 0.18.2 não chama.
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
  return jsonb_build_object('id', p_usuario, 'tentativas_removidas', v_removidas);
end;
$$;

revoke execute on function privado.desbloquear_segundo_fator_pelo_operador(uuid, text)
  from public, anon, authenticated, service_role;
