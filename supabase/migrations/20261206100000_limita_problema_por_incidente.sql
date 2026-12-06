-- =====================================================================
-- Spec 0004, RN-021: um incidente aponta no máximo um problema.
-- O vínculo INC para PRB é o `causado_por` (P-052); um segundo
-- `causado_por` do mesmo INC para outro PRB é recusado com 23514. INC
-- causado por CHG não entra no limite, e um PRB continua com quantos INC
-- forem necessários.
--
-- Por gatilho, não por índice: `vinculos_tarefas` não guarda o tipo do
-- destino, e um índice parcial não enxerga a outra tabela. O gatilho
-- trava a linha do INC antes de conferir, para duas gravações
-- simultâneas não passarem juntas.
--
-- Aditiva e idempotente. Não mexe em vínculos já gravados.
-- =====================================================================

create or replace function privado.conferir_problema_unico() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tipo <> 'causado_por' then
    return null;
  end if;
  if not exists (select 1 from public.tarefas d where d.id = new.destino_id and d.tipo = 'problema') then
    return null;
  end if;
  -- Serializa por incidente: a segunda gravação espera a primeira e, com
  -- um novo instantâneo nesta consulta, enxerga o vínculo já confirmado.
  perform 1 from public.tarefas o where o.id = new.origem_id for no key update;
  if exists (select 1
               from public.vinculos_tarefas v
               join public.tarefas d on d.id = v.destino_id
              where v.origem_id = new.origem_id
                and v.tipo = 'causado_por'
                and d.tipo = 'problema'
                and v.id <> new.id) then
    raise exception 'o incidente já está vinculado a um problema' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_problema_unico() from public, anon, authenticated;

create or replace trigger trg_vinculos_problema_unico
  after insert or update of origem_id, destino_id, tipo on public.vinculos_tarefas
  for each row execute function privado.conferir_problema_unico();
