-- =====================================================================
-- Spec 0023 (console do atendimento), emenda do G1 (G0023-01) e revisão da
-- 0.24.0 (R0231-04, PEND-443): a categoria sensível não entra num registro
-- que não é sensível por nenhum update, nem pela Data API.
--
-- `classificar_registro` já recusa, mas o grant de update por coluna de
-- `public.tarefas` (20261205120900) deixa o PATCH direto em `categoria_id`,
-- e o registro ficava com categoria sensível e visível a quem já o via. A
-- regra passa a morar num gatilho, que vale para todo papel, o dono também.
--
-- Recusa em vez de tornar sensível: a marcação leva junto o grupo restrito,
-- a lista de grupos sensíveis e as tarefas filhas, e é o que a
-- reclassificação pelo coordenador (PEND-379) vai fazer. Ela grava a marca
-- e a categoria no mesmo update, e passa.
--
-- Só update. O registro criado já com categoria sensível
-- (`registrar_incidente`, PEND-380) não muda aqui.
--
-- Compatível com o código anterior (R10): nenhum caminho dele grava
-- categoria sensível por update num registro que não é sensível.
-- =====================================================================

create or replace function privado.recusar_categoria_sensivel() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- security definer: a leitura da categoria não pode depender de quem chama.
  if exists (select 1 from public.categorias_registro c where c.id = new.categoria_id and c.sensivel) then
    raise exception 'categoria sensível' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.recusar_categoria_sensivel() from public, anon, authenticated, service_role;

drop trigger if exists trg_tarefas_categoria_sensivel on public.tarefas;
create trigger trg_tarefas_categoria_sensivel before update of categoria_id on public.tarefas
  for each row
  when (new.categoria_id is distinct from old.categoria_id and not new.sensivel)
  execute function privado.recusar_categoria_sensivel();
