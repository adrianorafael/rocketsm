-- ---------------------------------------------------------------------
-- 20261218100800_registra_teto_e_desbloqueio_do_segundo_fator.sql
-- Reconferência da spec 0019, achado 6 em parte e achado novo N2
-- (PEND-226; docs/11-design/revisao-telas-0019.md, seção 5): o teto de 50
-- códigos do segundo fator por dia (`segundo_fator_dia:<usuario>`, P-266)
-- prendia a dona por até 24 horas, sem trilha, sem aviso e sem desbloqueio.
-- A tentativa barrada deixa de contar no teto pelo app (a chave do dia
-- passa a usar a reserva que não grava o excedente,
-- lib/casos-de-uso/autenticacao/verificar-segundo-fator.ts). Esta migração
-- traz as duas RPCs que faltavam:
--
--   1. public.registrar_teto_do_segundo_fator(p_id_correlacao), chamada
--      pela sessão da própria pessoa quando a chave do dia barra: o banco
--      confere ele mesmo, em public.eventos_limite, que a chave
--      `segundo_fator_dia:<auth.uid()>` tem 50 tentativas nas últimas 24
--      horas (nada vem de quem chama); grava `segundo_fator_bloqueado` na
--      trilha e avisa a pessoa por privado.avisar_seguranca_da_conta
--      (conta.seguranca, com o teto de e-mail da 0.17.1). Uma vez por
--      bloqueio: outra linha só depois de 24 horas ou de um desbloqueio.
--      Sem a chave cheia: false, sem gravar.
--   2. public.desbloquear_segundo_fator_usuario(p_usuario, p_id_correlacao):
--      administrador ativo em aal2 (privado.exigir_administrador_aal2, como
--      public.redefinir_mfa_usuario), nunca a própria conta; apaga as chaves
--      `segundo_fator:<usuario>` e `segundo_fator_dia:<usuario>` e grava
--      `segundo_fator_desbloqueado_pelo_administrador` na trilha. Runbook:
--      RB-15 em docs/08-processos/operacao-e-runbooks.md.
--
-- Duas portas: o prefixo das chaves, o máximo (50) e a janela (24 horas)
-- também estão em LIMITES (lib/dominio/autenticacao.ts) e em
-- `chaveDeLimite` (lib/dados/limite.ts); tests/unit/segundo-fator-teto.test.ts
-- confere esta migração contra os dois. Mudar um exige mudar o outro.
--
-- R10: aditiva. Duas funções novas, que o código 0.18.1 não chama. Não
-- recria privado.avisar_seguranca_da_conta (as Provas 25 e 30 removem a
-- migração dela): só a chama. Provas 37 (sem a conferência da chave cheia)
-- e 38 (sem a guarda do administrador em aal2), em
-- qa/banco/provar-regressao.sh, sobre ENT04 e ENT05 de qa/banco/entrada.sql.
-- Idempotente: reaplicar não falha.
-- ---------------------------------------------------------------------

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
  perform privado.avisar_seguranca_da_conta(v_uid, array[v_uid],
    'Verificação em duas etapas bloqueada hoje',
    'Houve muitas tentativas de código da verificação em duas etapas na sua conta nas últimas 24 horas, e ela ficou bloqueada. Se não foi você, troque a senha e fale agora com quem administra o FeedSM na sua empresa, que pode desbloquear.');
  return true;
end;
$$;
revoke execute on function public.registrar_teto_do_segundo_fator(uuid) from public, anon;
grant execute on function public.registrar_teto_do_segundo_fator(uuid) to authenticated;

create or replace function public.desbloquear_segundo_fator_usuario(p_usuario uuid, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.exigir_administrador_aal2();
  v_removidas integer;
begin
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
  return jsonb_build_object('id', p_usuario, 'tentativas_removidas', v_removidas);
end;
$$;
revoke execute on function public.desbloquear_segundo_fator_usuario(uuid, uuid) from public, anon;
grant execute on function public.desbloquear_segundo_fator_usuario(uuid, uuid) to authenticated;
