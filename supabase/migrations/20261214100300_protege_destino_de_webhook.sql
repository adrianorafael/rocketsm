-- =====================================================================
-- Spec 0014: guarda do destino do webhook de saída (RF-X01; RN-595,
-- CTRL-016). Migração própria para a Prova 17 (qa/banco/provar-regressao.sh):
-- sem ela, a RPC e o dono do banco gravam destino http, IP literal
-- privado e porta fora da 443, e falham exatamente as SAI05.
--
-- A regra é privado.url_de_saida_invalida (20261214100000), a mesma de
-- motivoDaUrlDeSaida pelas fixtures comuns. A guarda vale também para o
-- dono; a conferência de DNS fica com a Server Action e com cada entrega.
-- =====================================================================
create or replace function privado.conferir_destino_webhook() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_motivo text := privado.url_de_saida_invalida(new.url);
begin
  if v_motivo is not null then
    raise exception 'destino inválido: %', v_motivo using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_destino_webhook() from public, anon, authenticated;
create or replace trigger trg_webhooks_saida_conferir before insert or update of url on public.webhooks_saida
  for each row execute function privado.conferir_destino_webhook();
