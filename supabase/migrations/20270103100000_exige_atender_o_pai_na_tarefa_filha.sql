-- ---------------------------------------------------------------------
-- R0024B-13 / PEND-590: a tarefa filha criada pela sessão (ITASK, PTASK e
-- CTASK) só nasce de quem atende o registro pai, coordena o grupo dele ou é
-- administrador, e no mesmo lote de demonstração do pai.
--
-- Antes, a política tarefas_insert aceitava a linha só porque o grupo da
-- FILHA era atendido; pai_id não era conferido. Pela Data API, um agente de
-- outro grupo punha uma filha sob registro alheio e passava a ver o
-- registro, as notas privadas e o Histórico dele.
--
-- A regra entra como política RESTRITIVA (soma-se à tarefas_insert, que
-- continua como está): quem não era aceito continua recusado. Por isso o
-- administrador sem papel de atendente continua sem criar tarefa. As
-- funções security definer do sistema (carrinho e etapas) não passam por
-- RLS e só criam RITM e SCTASK.
--
-- A trava do registro sensível segue na tarefas_insert: o coordenador é
-- membro direto do grupo do pai e o administrador fora dos grupos da trava
-- é recusado lá.
--
-- Compatível com o código anterior (R10): criar_tarefa_filha é a mesma.
-- Aditiva e idempotente.
-- ---------------------------------------------------------------------

-- Lê o pai sem a RLS de quem pergunta. coordena_grupo e o papel de
-- administrador não passam pela trava do lote: quem a garante é a
-- comparação do lote (o perfil isolado só grava o próprio).
create or replace function privado.pode_abrir_filha(p_pai_id bigint, p_lote uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.tarefas pai
     where pai.id = p_pai_id
       and pai.lote_demo_id is not distinct from p_lote
       and (privado.pode_atender_tarefa(pai.id)
            or privado.coordena_grupo(pai.grupo_atribuido_id)
            or privado.tem_papel('administrador'))
  );
$$;
revoke execute on function privado.pode_abrir_filha(bigint, uuid) from public, anon;
grant execute on function privado.pode_abrir_filha(bigint, uuid) to authenticated;

-- A filha herda o lote do pai quando quem cria não é o perfil isolado (quem
-- é real num registro de demonstração, ou a instalação dedicada à
-- demonstração, em que o carimbo do lote fica nulo). O perfil isolado mantém
-- o próprio lote, que a função acima compara com o do pai.
create or replace function privado.herdar_lote_do_pai() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if privado.meu_lote_demo() is null then
    select pai.lote_demo_id into new.lote_demo_id from public.tarefas pai where pai.id = new.pai_id;
  end if;
  return new;
end;
$$;
revoke execute on function privado.herdar_lote_do_pai() from public, anon, authenticated;
drop trigger if exists trg_tarefas_filha_lote on public.tarefas;
create trigger trg_tarefas_filha_lote before insert on public.tarefas
  for each row when (new.pai_id is not null and new.lote_demo_id is null and current_user = 'authenticated')
  execute function privado.herdar_lote_do_pai();

drop policy if exists tarefas_filha_exige_o_pai on public.tarefas;
create policy tarefas_filha_exige_o_pai on public.tarefas
  as restrictive
  for insert to authenticated
  with check (pai_id is null or privado.pode_abrir_filha(pai_id, lote_demo_id));
