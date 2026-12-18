-- ---------------------------------------------------------------------
-- 20261224100100_trava_teto_sem_a_chave.sql
-- PEND-353 (spec 0021, emenda da PEND-353; revisão da 0.21.0, R0210c-09).
--
-- public.registrar_teto_do_segundo_fator: cópia inteira da última
-- (20261223200100), com a trava da linha da própria pessoa em
-- `for no key update`. Com o modo exclusivo, o teto de um administrador
-- (que avisa os outros administradores, pegando `for key share` na linha
-- deles) fazia deadlock com a troca de papéis de outro administrador e com
-- o teto de outro administrador ao mesmo tempo; o teto perdido ficava só no
-- log (autenticacao.teto_nao_registrado). O modo novo conflita com ele
-- mesmo: duas tentativas barradas da mesma pessoa continuam em série e
-- gravam uma linha.
--
-- A conferência da chave cheia, o aviso à pessoa e o aviso à administração
-- têm a mesma forma de linha da cópia anterior: a Prova 37 troca a
-- conferência também aqui, a 64 remove também este arquivo, a 86 tira
-- também daqui a chamada do aviso à administração, e a 91 devolve a trava
-- ao modo antigo (TAD22c a TAD22e). tests/unit/segundo-fator-teto.test.ts
-- confere esta cópia contra LIMITES. R10: mesma assinatura, mesma resposta,
-- mesmos grants. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261223200100 (PEND-353: a trava sem a chave).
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
  perform 1 from public.perfis p where p.id = v_uid for no key update;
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
  -- PEND-232: e a administração, com o tipo próprio.
  perform privado.avisar_seguranca_por_tipo(v_uid, 'segundo_fator_bloqueado_na_administracao');
  return true;
end;
$$;
revoke execute on function public.registrar_teto_do_segundo_fator(uuid) from public, anon;
grant execute on function public.registrar_teto_do_segundo_fator(uuid) to authenticated;
