-- =====================================================================
-- Spec 0017, parte 4: a guarda das condições da regra de notificação
-- (RF-Z04, RN-471). Migração própria para a Prova 20
-- (qa/banco/provar-regressao.sh): sem ela, o dono do banco grava condição
-- fora do formato e o despacho a interpretaria.
--
-- Vale para toda inserção e mudança das condições, também do dono. A
-- conferência é privado.condicoes_de_regra_invalidas (20261217100000),
-- provada pelas mesmas fixtures da porta TypeScript.
-- =====================================================================
create or replace function privado.conferir_condicoes_de_regra() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text := privado.condicoes_de_regra_invalidas(new.condicoes);
begin
  if v_motivo is not null then
    raise exception 'condição de regra inválida: %', v_motivo using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_condicoes_de_regra() from public, anon, authenticated;
create or replace trigger trg_regras_notificacao_conferir_condicoes before insert or update of condicoes
  on public.regras_notificacao for each row execute function privado.conferir_condicoes_de_regra();
