-- ---------------------------------------------------------------------
-- 20270112100300_cria_rpcs_de_autenticacao_da_administracao.sql
-- Spec 0033, emenda 2 (TELA-234, RF-PS16 e RF-PS17): a leitura da
-- autenticação da instalação e a gravação de
-- instalacao.mfa_obrigatorio_papeis, com a reautenticação da spec 0021
-- (RF-D20) antes de qualquer outra coisa depois da guarda. A sessão não
-- tem escrita na coluna; a trilha é a do gatilho trg_auditoria_instalacao.
--
-- SQLSTATE: 42501 permissão; 28R01 e 28R02 reautenticação; 22023 papel
-- fora da lista, nulo ou repetido; 40001 trava.
-- R10: só funções novas.
-- ---------------------------------------------------------------------
create or replace function public.ler_autenticacao_da_administracao() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null);
  return (select jsonb_build_object('mfa_obrigatorio_papeis', to_jsonb(i.mfa_obrigatorio_papeis),
                                    'login_senha_ativo', i.login_senha_ativo, 'atualizado_em', i.atualizado_em)
            from public.instalacao i);
end;
$$;

create or replace function public.definir_mfa_obrigatorio(p_papeis text[], p_atualizado_em timestamptz,
                                                          p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.instalacao;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  perform privado.exigir_reautenticacao();
  if p_papeis is null or array_position(p_papeis, null) is not null
     or not (p_papeis <@ array['solicitante', 'agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor']::text[])
     or cardinality(p_papeis) <> (select count(distinct x) from unnest(p_papeis) x) then
    raise exception 'papel inválido' using errcode = '22023';
  end if;
  select * into v from public.instalacao i where i.id for update;
  if v.atualizado_em is distinct from p_atualizado_em then
    raise exception 'instalação alterada' using errcode = '40001';
  end if;
  update public.instalacao
     set mfa_obrigatorio_papeis = array(select x from unnest(p_papeis) x order by x)
   where id returning * into v;
  return jsonb_build_object('mfa_obrigatorio_papeis', to_jsonb(v.mfa_obrigatorio_papeis), 'atualizado_em', v.atualizado_em);
end;
$$;

revoke execute on function public.ler_autenticacao_da_administracao() from public, anon, service_role;
grant execute on function public.ler_autenticacao_da_administracao() to authenticated;
revoke execute on function public.definir_mfa_obrigatorio(text[], timestamptz, uuid) from public, anon, service_role;
grant execute on function public.definir_mfa_obrigatorio(text[], timestamptz, uuid) to authenticated;
