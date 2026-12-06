-- ---------------------------------------------------------------------
-- 20261206130000_fecha_execucoes_presas.sql
-- PEND-029: fecho automático da execução que ficou em 'em_execucao' além do
-- prazo (SD-107; filas-jobs-e-sla.md, seção 4: "linha em_execucao mais velha
-- que 3 vezes a duração máxima do job vira erro com erro = 'abandonada' no
-- início da próxima execução, que então prossegue").
--
-- R10: aditiva. Uma função nova em privado, sem execução para public, anon e
-- authenticated. Nenhuma tabela, coluna ou valor de check novo: 'erro' com
-- erro = 'abandonada' já é o registro previsto no comentário da tabela.
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- Fecha as execuções do job que estão abertas há mais de p_idade_seg
-- segundos e devolve quantas fechou. O fim fica no instante do fecho
-- (ck_execucoes_job_fim exige fim_em fora de 'em_execucao'); a duração real
-- é desconhecida, e detalhes ganha a marca para o painel distinguir.
create or replace function privado.fechar_execucoes_presas(p_nome text, p_idade_seg integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  if p_idade_seg is null or p_idade_seg < 60 then
    raise exception 'idade mínima de 60 segundos' using errcode = '22023';
  end if;
  update public.execucoes_job
     set resultado = 'erro', erro = 'abandonada', fim_em = clock_timestamp(),
         detalhes = detalhes || jsonb_build_object('fechada_automaticamente', true)
   where nome = p_nome and resultado = 'em_execucao'
     and inicio_em < clock_timestamp() - make_interval(secs => p_idade_seg);
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;
revoke execute on function privado.fechar_execucoes_presas(text, integer) from public, anon, authenticated;
