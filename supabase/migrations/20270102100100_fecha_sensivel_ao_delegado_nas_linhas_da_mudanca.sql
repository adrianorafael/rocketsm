-- ---------------------------------------------------------------------
-- 20270102100100_fecha_sensivel_ao_delegado_nas_linhas_da_mudanca.sql
-- R0290-04 (PEND-458), spec 0026, emenda da revisão: pela delegação, a pessoa
-- lia justificativa e planos de CHG sensível em public.mudancas (política
-- mudancas_select). Vale a regra da PEND-549: registro sensível nunca à
-- pessoa delegada. O titular (aprovador) e quem foi substituído continuam
-- lendo, e quem já decidiu como delegado é o aprovador da linha.
--
-- Cópia inteira de privado.aprova_a_mudanca (de 20261228100000): a próxima
-- cópia parte daqui. A Prova 316 tira a linha do sensível. R10: mesma
-- assinatura; os grants ficam. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.aprova_a_mudanca(p_tarefa_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and privado.usuario_ativo()
     and exists (
       select 1 from public.aprovacoes a
        where a.tarefa_id = p_tarefa_id
          and ( a.aprovador_id = (select auth.uid())
             or a.delegado_de_id = (select auth.uid())
             or (privado.delegacao_cobre((select auth.uid()), a.aprovador_id, a.id)
                 and not exists (select 1 from public.tarefas s where s.id = a.tarefa_id and s.sensivel))));
$$;
revoke execute on function privado.aprova_a_mudanca(bigint) from public, anon, service_role;
grant execute on function privado.aprova_a_mudanca(bigint) to authenticated;
