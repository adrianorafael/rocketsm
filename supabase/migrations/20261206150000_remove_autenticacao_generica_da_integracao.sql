-- Spec 0006 (resíduo da entrega 0.5.0): remove `public.integracao_autenticar(text, text)`
-- da migração 20261205121000. Ela aceitava qualquer tipo de origem, inclusive
-- token de webhook como chave de API; as funções por tipo
-- (`integracao_autenticar_api` e `integracao_autenticar_webhook`, migração
-- 20261206140000) a substituem e nenhum código a chama.
--
-- Aditiva no sentido de R10: não edita a migração antiga, só tira o objeto.
-- Idempotente: revoga se existir e remove com `if exists`. Nenhuma tabela,
-- coluna ou política muda.
do $$
begin
  if to_regprocedure('public.integracao_autenticar(text, text)') is not null then
    revoke execute on function public.integracao_autenticar(text, text) from public, anon, authenticated, feedsm_integracao;
  end if;
end $$;
drop function if exists public.integracao_autenticar(text, text);
