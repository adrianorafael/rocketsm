-- ---------------------------------------------------------------------
-- 20261223100100_ignora_ip_de_quem_chama_nos_eventos_de_acesso.sql
-- Spec 0022, RF-J02 (PEND-219; revisão da spec 0019, achado 8): as linhas
-- `login`, `acesso_negado_administracao` e `sessoes_encerradas_outros` da
-- trilha gravavam o `p_ip` que vem de quem chama. A Data API aceita
-- qualquer valor: quem tem sessão chamava a RPC direto e punha na trilha o
-- IP de outra pessoa. Agora grava IP nulo, como
-- public.registrar_aceite_da_politica desde 20261218100200.
--
-- O resto é cópia inteira da última versão (20261205140000), com a linha
-- nova marcada "PEND-219". Mesma assinatura e mesmo retorno (R10): o
-- código 0.20.11 continua mandando `p_ip`, que passa a ser ignorado.
-- Idempotente: reaplicar não falha.
--
-- Esta cópia passa a ser a vigente da função. A Prova 1 corta as
-- migrações antes de 20261205140000 e não a alcança; a Prova 80 remove só
-- esta e exige que falhem exatamente CNV10b e CNV10c.
-- ---------------------------------------------------------------------

create or replace function public.registrar_evento_de_acesso(
  p_acao text,
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_claims jsonb := auth.jwt();
  v_sessao text := v_claims ->> 'session_id';
  v_depois jsonb;
begin
  if p_acao is null or p_acao not in ('login', 'acesso_negado_administracao', 'sessoes_encerradas_outros') then
    raise exception 'acao de acesso desconhecida' using errcode = '22023';
  end if;
  if v_uid is null or not privado.usuario_ativo() then
    return false;
  end if;

  if p_acao = 'login' then
    -- RN-519: só administrador e auditor.
    if not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then
      return false;
    end if;
    -- Só logo depois de um login com senha nesta sessão: método 'password'
    -- no amr com timestamp de até 300 s. Aceita os dois formatos do claim.
    if not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(v_claims -> 'amr') = 'array'
                                              then v_claims -> 'amr' else '[]'::jsonb end) e
       where jsonb_typeof(e) = 'object'
         and e ->> 'method' = 'password'
         and (e ->> 'timestamp') ~ '^[0-9]+$'
         and to_timestamp((e ->> 'timestamp')::bigint) > now() - interval '300 seconds'
    ) then
      return false;
    end if;
    -- Uma linha por sessão.
    if v_sessao is not null and exists (
      select 1 from public.auditoria a
       where a.ator_id = v_uid and a.operacao = 'ACAO' and a.acao = 'login' and a.depois ->> 'sessao' = v_sessao
    ) then
      return false;
    end if;
    v_depois := jsonb_build_object('sessao', v_sessao);
  elsif p_acao = 'acesso_negado_administracao' and privado.tem_papel('administrador') then
    -- Quem é administrador não teve acesso negado.
    return false;
  end if;

  -- PEND-219: o `p_ip` vem de quem chama (a Data API aceita qualquer
  -- valor) e não vai à trilha.
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', p_acao, v_depois,
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), null, 'app', p_id_correlacao);
  return true;
end;
$$;
revoke execute on function public.registrar_evento_de_acesso(text, inet, uuid) from public, anon;
grant execute on function public.registrar_evento_de_acesso(text, inet, uuid) to authenticated;
