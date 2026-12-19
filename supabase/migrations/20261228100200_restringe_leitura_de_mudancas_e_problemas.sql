-- =====================================================================
-- Spec 0026 (RF-MU38, Emenda do G1, C4; PEND-402): a linha de
-- public.mudancas e a de public.problemas (planos, justificativas, risco,
-- análise de causa) deixam de sair para quem só VÊ o registro
-- (participante, aprovador designado, agente da tarefa filha de outro
-- grupo). Ficam com:
--   - quem lê o interno do registro (privado.pode_ler_interno);
--   - na CHG, o titular e o delegado do conjunto de aprovação, mesmo depois
--     da decisão do outro (privado.aprova_a_mudanca, nova);
--   - o administrador, que lê tudo pela RLS (para na trava do sensível,
--     como em privado.pode_ver_tarefa).
-- O agente da CTASK de outro grupo perde a linha de mudancas: lê o resumo
-- da CHG pela leitura do registro (regressão declarada; PEND-414).
--
-- R10: nenhum código lê mudancas nem problemas direto pela Data API; as
-- leituras são RPCs security definer, e as invoker que tocam as tabelas já
-- exigem privado.pode_atender_tarefa, contido em pode_ler_interno.
-- As Provas 157 (remove esta migração), 163 (tira o ramo da aprovação) e
-- 169 (tira o ramo do administrador) dependem das linhas das políticas.
-- =====================================================================

-- Titular ou delegado de alguma aprovação da CHG. Lê aprovacoes e
-- delegacoes sem RLS (security definer); só devolve o booleano.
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
             or privado.delegacao_cobre((select auth.uid()), a.aprovador_id, a.id)));
$$;
revoke execute on function privado.aprova_a_mudanca(bigint) from public, anon, service_role;
grant execute on function privado.aprova_a_mudanca(bigint) to authenticated;

drop policy if exists mudancas_select on public.mudancas;
create policy mudancas_select on public.mudancas
  for select to authenticated using (
    privado.pode_ler_interno(id)
    or privado.aprova_a_mudanca(id)
    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))
  );

drop policy if exists problemas_select on public.problemas;
create policy problemas_select on public.problemas
  for select to authenticated using (
    privado.pode_ler_interno(id)
    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))
  );
