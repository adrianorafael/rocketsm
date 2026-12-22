-- FeedSM: segundo fator em cabecalho_requisicao e resumo_tarefas_irmas
-- (spec 0028, RF-RA e emenda do G1; achado confirmado em E1 do parecer).
-- As duas são security definer: a política restritiva de MFA não vale nelas,
-- e uma sessão aal1 de papel com segundo fator obrigatório lia o cabeçalho
-- do pedido e as tarefas irmãs pela Data API. Cópia das funções de
-- 20261205120900 com as duas conferências a mais; mesma assinatura (R10).

create or replace function public.cabecalho_requisicao(p_requisicao_id bigint)
returns table (numero text, solicitante_id uuid, solicitante_nome text, criado_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.numero, r.solicitante_id, p.nome, r.criado_em
  from public.tarefas r
  left join public.perfis p on p.id = r.solicitante_id
  where r.id = p_requisicao_id and r.tipo = 'requisicao'
    and privado.usuario_ativo() and privado.mfa_satisfeito()
    and ( privado.pode_ver_tarefa(r.id)
       or exists (select 1 from public.tarefas i
                   where i.pai_id = r.id and i.tipo = 'item_requisicao' and privado.pode_ver_tarefa(i.id)) );
$$;

create or replace function public.resumo_tarefas_irmas(p_tarefa_id bigint)
returns table (numero text, titulo text, grupo_nome text, estado text, etapa smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select s.numero, s.titulo, g.nome, s.estado, tc.ordem
  from public.tarefas eu_t
  join public.tarefas s on s.pai_id = eu_t.pai_id and s.tipo = 'tarefa_catalogo' and s.id <> eu_t.id
  join public.tarefas_catalogo tc on tc.id = s.id
  left join public.grupos g on g.id = s.grupo_atribuido_id
  where eu_t.id = p_tarefa_id and eu_t.tipo = 'tarefa_catalogo'
    and privado.usuario_ativo() and privado.mfa_satisfeito()
    and privado.pode_ver_tarefa(eu_t.id)
  order by tc.ordem, s.numero;
$$;

revoke execute on function public.cabecalho_requisicao(bigint), public.resumo_tarefas_irmas(bigint) from public, anon;
grant execute on function public.cabecalho_requisicao(bigint), public.resumo_tarefas_irmas(bigint) to authenticated;
