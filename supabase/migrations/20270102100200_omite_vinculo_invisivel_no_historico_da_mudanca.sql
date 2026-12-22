-- ---------------------------------------------------------------------
-- 20270102100200_omite_vinculo_invisivel_no_historico_da_mudanca.sql
-- R0290-05 (PEND-458), spec 0026, emenda da revisão: o Histórico da CHG
-- entregava o id interno de registro que a pessoa não vê, ligado por vínculo
-- (origem_id e destino_id). A linha passa a ser omitida, como no Histórico
-- do incidente. Ponta sem id na trilha também omite (falha fechada).
--
-- Cópia inteira de public.ler_historico_de_mudanca (de 20261228100000): a
-- próxima cópia parte daqui. As Provas 143, 152, 155, 161, 162 e 165
-- alcançam as duas; a 317 tira a linha do vínculo. R10: mesma assinatura e
-- mesma forma de resposta. Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.ler_historico_de_mudanca(p_tarefa_id bigint, p_cursor bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_linhas jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_tarefa_id is null or not privado.pode_ler_interno(p_tarefa_id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tarefas x
                  where x.id = p_tarefa_id and x.tipo = 'mudanca'
                    and (not privado.perfil_demo_isolado() or x.lote_demo_id is not null)) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  with alvos as (
    select p_tarefa_id as id
    union all
    select f.id from public.tarefas f
     where f.pai_id = p_tarefa_id and f.tipo = 'tarefa_mudanca' and privado.pode_ver_tarefa(f.id)
  ), linhas as (
    select a.id, a.criado_em, a.ator_id, a.tabela, a.registro_id, a.tarefa_id, a.operacao, a.acao,
           privado.mascarar_carga_auditoria(a.tabela, a.registro_id, a.tarefa_id, a.antes) as antes,
           privado.mascarar_carga_auditoria(a.tabela, a.registro_id, a.tarefa_id, a.depois) as depois
      from public.auditoria a
     where (p_cursor is null or a.id < p_cursor)
       -- R0290-05: a linha de vínculo só sai com as duas pontas visíveis.
       -- Antes do limite, para a página e o cursor não encurtarem.
       and (a.tabela <> 'vinculos_tarefas' or (privado.pode_ver_tarefa((coalesce(a.depois, a.antes) ->> 'origem_id')::bigint) and privado.pode_ver_tarefa((coalesce(a.depois, a.antes) ->> 'destino_id')::bigint)))
       and ( (a.tabela in ('tarefas', 'mudancas', 'aprovacoes', 'vinculos_tarefas')
              and a.tarefa_id in (select x.id from alvos x))
          or (a.tabela = 'vinculos_tarefas'
              and coalesce(a.depois, a.antes) ->> 'destino_id' in (select x.id::text from alvos x)))
     order by a.id desc
     limit 50
  )
  select jsonb_agg(jsonb_build_object(
           'id', l.id, 'criado_em', l.criado_em,
           'ator', case
             when l.ator_id is null then null
             when privado.perfil_demo_isolado() and not privado.perfil_do_lote(l.ator_id) then null
             else (select p.nome from public.perfis p where p.id = l.ator_id) end,
           'tabela', l.tabela, 'operacao', l.operacao, 'acao', l.acao,
           'registro', case when l.tabela = 'tarefas' then (select r.numero from public.tarefas r where r.id = l.tarefa_id) end,
           'campos', coalesce((
             select jsonb_agg(jsonb_build_object('campo', c.campo, 'antes', l.antes -> c.campo, 'depois', l.depois -> c.campo)
                    order by c.ordem)
               from unnest(privado.colunas_do_historico_de_mudanca(l.tabela)) with ordinality as c (campo, ordem)
              where (coalesce(l.antes, '{}'::jsonb) ? c.campo or coalesce(l.depois, '{}'::jsonb) ? c.campo)
                and (l.antes -> c.campo) is distinct from (l.depois -> c.campo)), '[]'::jsonb))
         order by l.id desc)
    into v_linhas
    from linhas l;
  return jsonb_build_object(
    'linhas', coalesce(v_linhas, '[]'::jsonb),
    'proximo_cursor', case when jsonb_array_length(coalesce(v_linhas, '[]'::jsonb)) = 50
                           then (v_linhas -> 49 ->> 'id')::bigint end);
end;
$$;
revoke execute on function public.ler_historico_de_mudanca(bigint, bigint) from public, anon, service_role;
grant execute on function public.ler_historico_de_mudanca(bigint, bigint) to authenticated;
