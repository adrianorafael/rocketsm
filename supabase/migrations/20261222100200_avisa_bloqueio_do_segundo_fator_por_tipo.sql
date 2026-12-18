-- ---------------------------------------------------------------------
-- 20261222100200_avisa_bloqueio_do_segundo_fator_por_tipo.sql
-- Versão 0.20.3, PEND-296 e PEND-263.
--
-- public.registrar_teto_do_segundo_fator: cópia inteira da última
-- (20261218100800, só esta função; o desbloqueio daquele arquivo tem cópias
-- mais novas) que avisa por privado.avisar_seguranca_por_tipo
-- (20261222100000) em vez de privado.avisar_seguranca_da_conta. O título e
-- o texto do aviso são os mesmos, agora constantes na função nova; um
-- desbloqueio recente da pessoa não suprime mais o e-mail do bloqueio
-- seguinte (PEND-263).
--
-- A conferência da chave cheia tem a mesma forma de linha: a Prova 37 a
-- troca também aqui, e tests/unit/segundo-fator-teto.test.ts confere esta
-- cópia contra LIMITES. R10: mesma assinatura, mesma resposta.
-- Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261218100800 (PEND-296: o aviso por tipo).
create or replace function public.registrar_teto_do_segundo_fator(p_id_correlacao uuid default null)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_total integer;
  v_desbloqueio timestamptz;
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'sessao sem perfil ativo' using errcode = '42501';
  end if;
  -- Em série por pessoa: duas tentativas barradas ao mesmo tempo gravam uma linha.
  perform 1 from public.perfis p where p.id = v_uid for update;
  select count(*) into v_total
    from public.eventos_limite e
   where e.chave = 'segundo_fator_dia:' || v_uid::text
     and e.criado_em > now() - interval '24 hours';
  if v_total < 50 then
    return false;
  end if;
  select max(a.criado_em) into v_desbloqueio
    from public.auditoria a
   where a.tabela = 'public.perfis' and a.registro_id = v_uid::text and a.operacao = 'ACAO'
     and a.acao = 'segundo_fator_desbloqueado_pelo_administrador';
  if exists (select 1 from public.auditoria a
              where a.ator_id = v_uid and a.registro_id = v_uid::text and a.operacao = 'ACAO'
                and a.acao = 'segundo_fator_bloqueado'
                and a.criado_em > now() - interval '24 hours'
                and a.criado_em > coalesce(v_desbloqueio, '-infinity'::timestamptz)) then
    return false;
  end if;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'public.perfis', v_uid::text, 'ACAO', 'segundo_fator_bloqueado',
          jsonb_build_object('tentativas', v_total),
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), null, 'app', p_id_correlacao);
  -- PEND-296: texto fixo e janela própria do tipo.
  perform privado.avisar_seguranca_por_tipo(v_uid, 'segundo_fator_bloqueado');
  return true;
end;
$$;
revoke execute on function public.registrar_teto_do_segundo_fator(uuid) from public, anon;
grant execute on function public.registrar_teto_do_segundo_fator(uuid) to authenticated;
