-- FeedSM: o link "Aprovações" do cabeçalho do portal (spec 0028, RF-RA11)
-- só precisa saber se a pessoa tem alguma aprovação, pendente ou decidida
-- (PEND-553). `contar_minhas_aprovacoes` percorre todo o histórico da pessoa
-- e conferia o papel em cada APR decidida, em toda página do portal; esta
-- função para na primeira que encontra.
--
-- As condições são as de `privado.aprovacoes_da_pessoa` (20261231100100),
-- copiadas em dois `exists`: a ARA25 confere, para toda pessoa do ensaio,
-- que o resultado é o mesmo que `exists` sobre aquela função. Mudar uma exige
-- mudar a outra. `contar_minhas_aprovacoes` continua para a central e para o
-- código anterior (R10).

create or replace function public.tenho_aprovacoes() returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- security definer não passa pela política restritiva de MFA: confere aqui.
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- tenho aprovacoes
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  return exists (
           select 1 from public.aprovacoes a
            where a.estado = 'pendente'
              and (a.aprovador_id = v_uid
                or a.aprovador_id in (select d.delegante_id from public.delegacoes d
                                       where d.delegado_id = v_uid and now() between d.inicio_em and d.fim_em))
              and privado.papel_na_aprovacao(a.id, v_uid) in ('propria', 'delegada') -- pendente: papel
              and privado.nivel_corrente(a.id)
              and not privado.envolvido_no_registro(a.tarefa_id, v_uid)
              and not privado.envolvido_no_registro(a.tarefa_id, a.aprovador_id))
      or exists (
           select 1 from public.aprovacoes a
            where a.aprovador_id = v_uid and a.estado in ('aprovada', 'rejeitada')
              and privado.papel_na_aprovacao(a.id, v_uid) is not null); -- decidida: papel
end;
$$;
revoke execute on function public.tenho_aprovacoes() from public, anon;
grant execute on function public.tenho_aprovacoes() to authenticated;
