-- ---------------------------------------------------------------------
-- 20270104100100_criar_leitura_de_mudanca_recente.sql
-- Spec 0024, seção 17 (RF-IN21, D-B1): as mudanças recentes do serviço,
-- para "Marcar como causa" no registro do incidente. security invoker de
-- propósito: a RLS decide o que a pessoa lê (nunca definer, decisão da
-- spec 0023). Em implementação ou revisão, e fechadas há até 48 horas.
-- Do mesmo lote que o registro teria; CHG ilegível não aparece e não é
-- contada.
--
-- As linhas que as Provas 253, 254 e 330 trocam têm forma fixa
-- (AGENTS.md); este cabeçalho não as repete. R10: só função nova.
-- ---------------------------------------------------------------------
create or replace function public.ler_mudancas_recentes_do_servico(p_servico_id bigint)
returns jsonb
language plpgsql stable security invoker set search_path = '' -- ler_mudancas_recentes
as $$
declare
  v_lote uuid;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- ler_mudancas_recentes
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  v_lote := (select p.lote_demo_id from public.perfis p where p.id = auth.uid() and privado.perfil_demo_isolado());
  return jsonb_build_object('mudancas', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'numero', c.numero, 'titulo', c.titulo, 'estado', c.estado,
                                        'fechada_em', c.fechado_em) order by c.ordem)
      from (select t.id, t.numero, t.titulo, t.estado, t.fechado_em,
                   row_number() over (order by coalesce(t.fechado_em, t.atualizado_em) desc, t.id desc) as ordem
              from public.tarefas t
             where t.tipo = 'mudanca'
               and (t.servico_id = p_servico_id
                    or exists (select 1 from public.servicos_mudanca s
                                where s.mudanca_id = t.id and s.servico_id = p_servico_id))
               and (t.estado in ('em_implementacao', 'em_revisao')
      or (t.estado = 'fechada' and t.fechado_em >= now() - interval '48 hours'))
       and t.lote_demo_id is not distinct from v_lote -- lote da leitura
             order by ordem
             limit 5) c), '[]'::jsonb));
end;
$$;
revoke execute on function public.ler_mudancas_recentes_do_servico(bigint) from public, anon, service_role;
grant execute on function public.ler_mudancas_recentes_do_servico(bigint) to authenticated;
