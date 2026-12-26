-- ---------------------------------------------------------------------
-- 20270105300100_restringe_leitura_de_notificacoes.sql
-- Spec 0030, fase C (RF-CP31, E11): quem lê notificacoes_app pela Data API
-- precisa de sessão ativa, ver o registro pela própria RLS de
-- public.tarefas (a regra e a restritiva de demonstração) e, no aviso
-- interno, ler o interno. Antes, sessão cortada ainda lia. As restritivas
-- notificacoes_app_mfa e _demo_isolado continuam.
--
-- O nome da tabela na subconsulta é obrigatório, para a coluna não ser lida
-- de tarefas. As Provas 394, 397 e 398 (provar-regressao.sh) trocam linhas
-- inteiras deste arquivo. R10: só a sessão lê; o código anterior não lê a
-- tabela. Idempotente.
-- ---------------------------------------------------------------------

drop policy if exists notificacoes_app_select on public.notificacoes_app;
create policy notificacoes_app_select on public.notificacoes_app
  for select to authenticated
  using (destinatario_id = (select auth.uid())
    and (select privado.usuario_ativo()) -- sessao
    and (tarefa_id is null or exists (select 1 from public.tarefas t where t.id = notificacoes_app.tarefa_id)) -- visivel
    and (tarefa_id is null or not interna or privado.pode_ler_interno(tarefa_id)) -- interno
  );

drop policy if exists notificacoes_app_update on public.notificacoes_app;
create policy notificacoes_app_update on public.notificacoes_app
  for update to authenticated
  using (destinatario_id = (select auth.uid())
    and (select privado.usuario_ativo()) -- sessao
    and (tarefa_id is null or exists (select 1 from public.tarefas t where t.id = notificacoes_app.tarefa_id)) -- visivel
    and (tarefa_id is null or not interna or privado.pode_ler_interno(tarefa_id)) -- interno
  )
  with check (destinatario_id = (select auth.uid()));
