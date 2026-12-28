-- FeedSM: a central de aprovações lê as notas públicas do item com o formato
-- (PEND-513). A leitura antiga, public.ler_aprovacao_para_decidir, devolve as
-- notas sem o formato e é lida por esquema Zod estrito pelo código da 0.24.0:
-- a chave nova sai por leitura nova (R10), e a antiga continua igual.
--
-- Quem lê: quem lê a aprovação (privado.papel_na_aprovacao), o mesmo
-- predicado da leitura antiga; só notas públicas de item de requisição, sem as
-- ocultas e as excluídas. Qualquer recusa devolve null.

create or replace function public.ler_notas_da_aprovacao(p_numero text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  a     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- notas da aprovacao
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select x.id, x.tarefa_id into a from public.aprovacoes x where x.numero = p_numero;
  if not found or privado.papel_na_aprovacao(a.id, v_uid) is null then -- notas: quem le a aprovacao
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('autor', p.nome, 'em', n.criado_em, 'corpo', n.corpo, 'formato', n.formato)
                     order by n.criado_em, n.id)
      from public.notas_publicas n
      join public.tarefas t on t.id = n.tarefa_id
      left join public.perfis p on p.id = n.autor_id
     where n.tarefa_id = a.tarefa_id and t.tipo = 'item_requisicao'
       and n.oculta_em is null and n.excluida_em is null), '[]'::jsonb); -- notas: sem ocultas
end;
$$;
revoke execute on function public.ler_notas_da_aprovacao(text) from public, anon;
grant execute on function public.ler_notas_da_aprovacao(text) to authenticated;
