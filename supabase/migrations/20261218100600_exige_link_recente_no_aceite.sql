-- ---------------------------------------------------------------------
-- 20261218100600_exige_link_recente_no_aceite.sql
-- Reconferência da spec 0019, achado novo N1 (PEND-225;
-- docs/11-design/revisao-telas-0019.md, seção 5): o aceite da política era
-- gravável com a sessão do convite vencida. Quem achasse uma sessão
-- abandonada de 30 dias gravava o consentimento no lugar da pessoa, e o
-- aceite verdadeiro dela, depois, não gravava nada (a linha já existia).
--
-- Agora public.registrar_aceite_da_politica() também exige o método
-- `invite` ou `recovery` no claim `amr` assinado, usado há no máximo 16
-- minutos: a mesma janela e a mesma conferência de
-- public.concluir_definicao_de_senha (20261218100100). A conferência vem
-- depois das guardas da conta e antes da linha já gravada, para a sessão
-- vencida não receber nem o `true` do aceite repetido.
--
-- Cópia inteira da última versão (20261218100200), com as linhas novas
-- marcadas "PEND-225"; as guardas da conta continuam com a mesma forma,
-- porque a Prova 31 (qa/banco/provar-regressao.sh) as tira com `sed`
-- também desta cópia, que passa a ser a vigente. A Prova 35 remove só esta
-- migração e exige que falhem exatamente CNV09a a CNV09c.
--
-- R10: mesma assinatura e mesmo retorno. O código 0.18.1 só chama o aceite
-- pela ação da TELA-005, cuja página já exige o link recente
-- (`sessaoDeLinkRecente`). Idempotente: reaplicar não falha.
-- ---------------------------------------------------------------------

create or replace function public.registrar_aceite_da_politica(
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_lote uuid;
  v_claims jsonb := auth.jwt();
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'sessao sem perfil ativo' using errcode = '42501';
  end if;
  select p.lote_demo_id into v_lote
    from public.perfis p
   where p.id = v_uid and p.ativo and p.troca_de_senha_pendente and p.origem in ('convite', 'seed')
     for update;
  if not found then
    raise exception 'aceite fora do convite' using errcode = '42501';
  end if;
  -- PEND-225: o link do convite (ou de senha) usado há no máximo 16
  -- minutos, a mesma janela de public.concluir_definicao_de_senha.
  if not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(v_claims -> 'amr') = 'array'
                                            then v_claims -> 'amr' else '[]'::jsonb end) e
     where jsonb_typeof(e) = 'object'
       and e ->> 'method' in ('invite', 'recovery')
       and (e ->> 'timestamp') ~ '^[0-9]{1,12}$'
       and to_timestamp((e ->> 'timestamp')::bigint) > now() - interval '960 seconds'
       and to_timestamp((e ->> 'timestamp')::bigint) <= now() + interval '60 seconds'
  ) then
    raise exception 'aceite sem o link recente' using errcode = '42501';
  end if;
  if exists (select 1 from public.auditoria a
              where a.ator_id = v_uid and a.tabela = 'public.perfis' and a.registro_id = v_uid::text
                and a.operacao = 'ACAO' and a.acao = 'politica_aceita') then
    return true;
  end if;
  -- Achado 8: o IP declarado por quem chama não vai à trilha (p_ip ignorado).
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'public.perfis', v_uid::text, 'ACAO', 'politica_aceita',
          jsonb_build_object('documento', 'politica_de_privacidade'), v_lote, null, 'app', p_id_correlacao);
  return true;
end;
$$;
revoke execute on function public.registrar_aceite_da_politica(inet, uuid) from public, anon;
grant execute on function public.registrar_aceite_da_politica(inet, uuid) to authenticated;
