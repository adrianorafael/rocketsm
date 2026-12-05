-- ---------------------------------------------------------------------
-- 20261205121100_cria_politicas_do_realtime.sql
-- Autorização do Realtime por broadcast privado (ADR 0015).
--
-- Origem: docs/05-dados/politicas-rls.md, bloco sql 20 (seção 9), copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

drop policy if exists realtime_assinar on realtime.messages;
create policy realtime_assinar on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (
      ( (select realtime.topic()) like 'tarefa:%'
        and split_part((select realtime.topic()), ':', 2) ~ '^[0-9]{1,18}$'
        and privado.pode_ver_tarefa(split_part((select realtime.topic()), ':', 2)::bigint) )
      or ( (select realtime.topic()) like 'fila:%'
        and split_part((select realtime.topic()), ':', 2) ~ '^[0-9]{1,18}$'
        and privado.eh_membro_do_grupo(split_part((select realtime.topic()), ':', 2)::bigint) )
      or ( (select realtime.topic()) like 'interno:%'
        and split_part((select realtime.topic()), ':', 2) ~ '^[0-9]{1,18}$'
        and privado.pode_ler_interno(split_part((select realtime.topic()), ':', 2)::bigint) )
      or (select realtime.topic()) = 'usuario:' || (select auth.uid())::text
    )
    -- MFA por papel também no Realtime (REV-024): a política restritiva da
    -- seção 5.1 só cobre tabelas de public.
    and (select privado.mfa_satisfeito())
  );
-- Nenhuma política de insert: cliente não publica. Quem envia é o servidor.
