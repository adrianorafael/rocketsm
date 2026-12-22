-- =====================================================================
-- Spec 0026 (RF-MU39, questão decidida 6; PEND-400 e PEND-401): cópias
-- inteiras de public.conflitos_da_mudanca e public.calendario_mudancas
-- (vigentes só em 20261209100000), com a mesma forma que os esquemas
-- estritos de lib/dados/mudancas.ts leem (R10).
--   - conflitos_da_mudanca: só as CHG que a pessoa vê, pelo predicado
--     "quem vê" da Emenda do G1 (C3): privado.pode_ver_tarefa e, para o
--     perfil isolado, só CHG de lote. A CHG que a pessoa não vê não sai
--     nem pelo número (a contagem só sai pela leitura e pela conferência
--     da spec 0026).
--   - calendario_mudancas: o mesmo predicado; risco nulo e conflito falso
--     para a CHG cuja leitura interna a pessoa não tem; nenhum congelamento
--     para o perfil isolado (a restritiva congelamentos_mudanca_demo_isolado
--     também não lhe dá nenhum).
-- A Prova 158 remove esta migração (AMU12).
-- =====================================================================
create or replace function public.conflitos_da_mudanca(p_tarefa_id bigint) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
                   or not privado.pode_ler_interno(p_tarefa_id) then null
    else coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'estado', t.estado,
                                          'janela_inicio', m.janela_inicio, 'janela_fim', m.janela_fim) order by m.janela_inicio, t.id)
        from public.tarefas t join public.mudancas m on m.id = t.id
       where t.id = any (privado.conflitos_mudanca(p_tarefa_id))
         and privado.pode_ver_tarefa(t.id)
         and (not privado.perfil_demo_isolado() or t.lote_demo_id is not null)), '[]'::jsonb) end;
$$;
revoke execute on function public.conflitos_da_mudanca(bigint) from public, anon;
grant execute on function public.conflitos_da_mudanca(bigint) to authenticated;

create or replace function public.calendario_mudancas(p_de timestamptz, p_ate timestamptz) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    return null;
  end if;
  if p_de is null or p_ate is null or p_ate <= p_de or p_ate - p_de > interval '92 days' then
    raise exception 'intervalo de até 92 dias' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'mudancas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'estado', t.estado, 'variante', m.tipo_mudanca,
               'risco', case when privado.pode_ler_interno(t.id) then m.risco end,
               'janela_inicio', m.janela_inicio, 'janela_fim', m.janela_fim,
               'servicos', to_jsonb(privado.servicos_da_mudanca(t.id)),
               'conflito', privado.pode_ler_interno(t.id) and cardinality(privado.conflitos_mudanca(t.id)) > 0,
               'congelamento', privado.congelamento_da_mudanca(t.id) is not null and not privado.perfil_demo_isolado(),
               'excecao_congelamento', m.excecao_congelamento is not null) order by m.janela_inicio, t.id)
        from public.tarefas t join public.mudancas m on m.id = t.id
       where t.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao', 'em_revisao')
         and privado.janelas_sobrepoem(m.janela_inicio, m.janela_fim, p_de, p_ate)
         and privado.pode_ver_tarefa(t.id)
         and (not privado.perfil_demo_isolado() or t.lote_demo_id is not null)), '[]'::jsonb),
    'congelamentos', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'inicio', c.inicio, 'fim', c.fim,
                                          'todos_servicos', c.todos_servicos) order by c.inicio, c.id)
        from public.congelamentos_mudanca c
       where privado.janelas_sobrepoem(c.inicio, c.fim, p_de, p_ate)
         and not privado.perfil_demo_isolado()), '[]'::jsonb));
end;
$$;
revoke execute on function public.calendario_mudancas(timestamptz, timestamptz) from public, anon;
grant execute on function public.calendario_mudancas(timestamptz, timestamptz) to authenticated;
