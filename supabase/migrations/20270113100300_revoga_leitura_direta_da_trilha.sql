-- ---------------------------------------------------------------------
-- Spec 0034, condição C1 (G0034-01): a sessão deixa de ler public.auditoria
-- pela Data API. O select direto devolvia `antes` e `depois` sem a máscara
-- da anonimização (ADR 0033) e dispensava o registro de acesso (RN-627),
-- os tetos e a reautenticação. Toda leitura passa por função security
-- definer; a política auditoria_select continua, como o predicado que a
-- função aplica. A tela da trilha (entrega B) traz as funções.
--
-- R10: nada em lib/, app/ ou scripts/ lê a tabela pela sessão. O grant
-- antigo vem de 20261205120900; numa reaplicação, esta migração roda depois
-- e revoga de novo. Idempotente.
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    with recursive t as (
      select 'public.auditoria'::regclass::oid as oid
      union all
      select h.inhrelid from pg_catalog.pg_inherits h join t on h.inhparent = t.oid)
    select oid::regclass::text as nome from t
  loop
    execute format('revoke select on table %s from public, anon, authenticated', r.nome);
  end loop;
end $$;
