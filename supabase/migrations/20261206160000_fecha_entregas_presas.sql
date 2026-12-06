-- ---------------------------------------------------------------------
-- 20261206160000_fecha_entregas_presas.sql
-- Spec 0006 (resíduo da entrega 0.5.0): a entrega de webhook que ficou em
-- 'processando' além do prazo (origem suspensa entre as transações, função
-- derrubada no meio) vira 'erro' com o motivo, chamada pelo tique.
--
-- Nunca volta para 'pendente' nem é reprocessada: a prova da origem só vale
-- na transação que autenticou com o token (REV-008), e o token não fica
-- guardado; reprocessar exigiria a conexão privilegiada, o que desfaria a
-- ADR 0008. A origem reenvia; a deduplicação protege contra duplicata.
--
-- R10: aditiva. Uma função nova em privado, sem execução para public, anon,
-- authenticated e feedsm_integracao. Nenhuma tabela, coluna ou valor de
-- check novo ('erro' já é estado final). Idempotente.
-- ---------------------------------------------------------------------

-- Fecha até p_lote entregas em 'processando' recebidas há mais de
-- p_idade_seg segundos e devolve quantas fechou.
create or replace function privado.fechar_entregas_presas(p_idade_seg integer, p_lote integer default 500)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if p_idade_seg is null or p_idade_seg < 600 then
    raise exception 'idade mínima de 600 segundos' using errcode = '22023';
  end if;
  if p_lote is null or p_lote < 1 or p_lote > 5000 then
    raise exception 'lote de 1 a 5000' using errcode = '22023';
  end if;
  update public.entregas_recebidas e
     set estado = 'erro', processada_em = clock_timestamp(),
         erro = 'abandonada: processamento interrompido; a origem precisa reenviar'
   where e.id in (select x.id from public.entregas_recebidas x
                   where x.estado = 'processando'
                     and x.recebida_em < clock_timestamp() - make_interval(secs => p_idade_seg)
                   order by x.recebida_em
                   limit p_lote
                   for update skip locked);
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;
revoke execute on function privado.fechar_entregas_presas(integer, integer) from public, anon, authenticated, feedsm_integracao;
