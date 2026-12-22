-- ---------------------------------------------------------------------
-- PEND-591: a sessão não abre tarefa filha (ITASK, PTASK e CTASK) sob
-- registro em estado terminal. Só public.criar_tarefa_filha conferia o
-- estado do pai; o insert direto pela Data API passava.
--
-- O gatilho é AFTER insert de propósito: roda depois do WITH CHECK da RLS,
-- então quem não pode abrir filha continua recebendo 42501 e não descobre
-- se o registro alheio está encerrado. Só vale para a sessão
-- (current_user = 'authenticated'): o carrinho e as etapas do sistema são
-- security definer e ficam de fora.
--
-- Compatível com o código anterior (R10): criar_tarefa_filha já recusava
-- com o mesmo 23514. Aditiva e idempotente.
-- ---------------------------------------------------------------------
create or replace function privado.recusar_filha_sob_pai_encerrado() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.tarefas pai
              where pai.id = new.pai_id and privado.estado_terminal(pai.tipo, pai.estado)) then
    raise exception 'o registro não aceita tarefa nova' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.recusar_filha_sob_pai_encerrado() from public, anon, authenticated;

drop trigger if exists trg_tarefas_filha_pai_aberto on public.tarefas;
create trigger trg_tarefas_filha_pai_aberto after insert on public.tarefas
  for each row when (new.pai_id is not null and current_user = 'authenticated')
  execute function privado.recusar_filha_sob_pai_encerrado();
