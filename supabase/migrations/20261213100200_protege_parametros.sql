-- ---------------------------------------------------------------------
-- 20261213100200_protege_parametros.sql
-- Spec 0013 (RF-W01, RF-344): o valor de cada parâmetro geral é conferido
-- pelo banco, para a RPC public.salvar_parametro e para o dono. A regra é
-- privado.parametro_invalido (20261213100000), com a porta TypeScript em
-- lib/dominio/configuracao/parametros.ts e as fixtures comuns.
--
-- Chave nova em public.parametros exige a chave em
-- privado.parametro_invalido na mesma migração: a desconhecida é recusada.
--
-- Migração própria para a Prova 15 (qa/banco/provar-regressao.sh): sem
-- ela, o anexo de 100 MB e as outras faixas passam e falham exatamente as
-- verificações CFG03.
--
-- R10: só função e gatilho novos. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.conferir_parametro() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text;
begin
  if tg_op = 'UPDATE' and new.chave <> old.chave then
    raise exception 'a chave do parâmetro não muda' using errcode = '23514';
  end if;
  v_motivo := privado.parametro_invalido(new.chave, new.valor);
  if v_motivo is not null then
    raise exception 'parâmetro %: %', new.chave, v_motivo using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_parametro() from public, anon, authenticated;
drop trigger if exists trg_parametros_conferir on public.parametros;
create trigger trg_parametros_conferir before insert or update on public.parametros
  for each row execute function privado.conferir_parametro();
