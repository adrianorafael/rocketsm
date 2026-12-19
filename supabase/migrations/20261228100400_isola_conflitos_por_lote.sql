-- =====================================================================
-- Spec 0026 (RF-MU40, emenda E1 à RN-262, questão decidida 8): cópia
-- inteira de privado.conflitos_mudanca (vigente só em 20261209100000) que
-- conta só CHG do MESMO lote (tarefas.lote_demo_id igual, nulo com nulo).
-- A CHG do lote de demonstração nunca conflita com CHG real, nem a real com
-- a de demonstração, nem as de lotes diferentes: o conflito entre lotes
-- vazaria a existência da CHG de um lado para o outro. Vale para a guarda
-- do avanço (gatilhos de 20261209100100), para contexto_de_mudanca,
-- salvar_mudanca, conflitos_da_mudanca e os dois calendários, que leem esta
-- função. A Prova 159 remove esta migração (AMU13).
-- =====================================================================
create or replace function privado.conflitos_mudanca(p_mudanca_id bigint) returns bigint[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(o.id order by o.id), '{}')
    from public.mudancas m
    join public.tarefas tm on tm.id = m.id
    join public.mudancas om on om.id <> m.id
    join public.tarefas o on o.id = om.id
   where m.id = p_mudanca_id
     and o.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao')
     and o.lote_demo_id is not distinct from tm.lote_demo_id
     and privado.janelas_sobrepoem(m.janela_inicio, m.janela_fim, om.janela_inicio, om.janela_fim)
     and privado.servicos_da_mudanca(m.id) && privado.servicos_da_mudanca(om.id)
     and (auth.uid() is null or privado.pode_ler_interno(p_mudanca_id));
$$;
revoke execute on function privado.conflitos_mudanca(bigint) from public, anon;
grant execute on function privado.conflitos_mudanca(bigint) to authenticated;
