-- =====================================================================
-- Spec 0017, correções R0017-02, R0017-03 e R0017-07: a conta do limite de
-- 20 e-mails por hora numa função só, usada pelo gatilho da fila
-- (20261217100800), pelo reenvio (20261217100900) e pela decisão de novo
-- das linhas retidas por trava ocupada (20261217101000).
--
-- Devolve null quando a linha cabe, limite_por_hora quando o endereço já
-- tem 20 linhas que contam na hora de p_quando (hora cheia UTC) e
-- limite_trava_ocupada quando a trava do endereço não veio
-- (privado.travar_endereco_de_email, 20261217100600). p_ignorar tira a
-- própria linha da conta (o reenvio de uma linha que ainda conta).
--
-- Arquivo que nenhuma prova remove: as Provas 19, 23 e 24 trocam o gatilho
-- ou a trava, e o reenvio e o tique continuam chamando esta função.
-- =====================================================================
create or replace function privado.motivo_de_retencao_de_email(p_destino text, p_tipo_evento text, p_tarefa bigint,
                                                               p_quando timestamptz, p_ignorar bigint default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_hora timestamptz;
  n integer;
begin
  if not privado.email_conta_no_limite(p_tipo_evento, p_tarefa) then
    return null;
  end if;
  if not privado.travar_endereco_de_email(p_destino) then
    return 'limite_trava_ocupada';
  end if;
  -- Comando novo depois da trava: em READ COMMITTED, enxerga o que a
  -- transação que a segurava gravou e confirmou.
  v_hora := date_trunc('hour', coalesce(p_quando, now()) at time zone 'UTC') at time zone 'UTC';
  select count(*) into n
    from public.fila_envios f
   where f.canal = 'email' and lower(f.destino) = lower(p_destino)
     and f.criado_em >= v_hora and f.criado_em < v_hora + interval '1 hour'
     and f.estado not in ('retida', 'resumida', 'suprimida', 'descartado', 'bloqueada_nota_privada')
     and f.id is distinct from p_ignorar
     and privado.email_conta_no_limite(f.tipo_evento, f.tarefa_id);
  return case when n >= 20 then 'limite_por_hora' end;
end;
$$;
revoke execute on function privado.motivo_de_retencao_de_email(text, text, bigint, timestamptz, bigint)
  from public, anon, authenticated;
