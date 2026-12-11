-- =====================================================================
-- Spec 0017, parte 3: o limite de 20 e-mails por hora (RF-Z01, RN-463,
-- PEND-142). Migração própria para a Prova 19 (qa/banco/provar-regressao.sh):
-- sem ela, a 21ª linha de e-mail da hora sai pendente.
--
-- O gatilho vale para toda inserção em fila_envios, também do dono: é o
-- único ponto por onde todo e-mail passa (despacho, avisos da
-- administração, webhook desativado, teste). Roda depois do gatilho de
-- nota privada (ordem alfabética: "vigiar" vem depois de "sem"), então só
-- olha linha que continua pendente. A conta é por endereço (sem diferença
-- de maiúsculas) e hora cheia UTC da criação, com uma trava de transação
-- por endereço para duas inserções simultâneas não passarem juntas.
-- =====================================================================
create or replace function privado.vigiar_limite_de_email() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_hora timestamptz;
  n integer;
begin
  if new.canal <> 'email' or new.estado <> 'pendente'
     or not privado.email_conta_no_limite(new.tipo_evento, new.tarefa_id) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('fila_envios.email:' || lower(new.destino), 0));
  v_hora := date_trunc('hour', coalesce(new.criado_em, now()) at time zone 'UTC') at time zone 'UTC';
  select count(*) into n
    from public.fila_envios f
   where f.canal = 'email' and lower(f.destino) = lower(new.destino)
     and f.criado_em >= v_hora and f.criado_em < v_hora + interval '1 hour'
     and f.estado not in ('retida', 'resumida', 'suprimida', 'descartado', 'bloqueada_nota_privada')
     and privado.email_conta_no_limite(f.tipo_evento, f.tarefa_id);
  if n >= 20 then
    new.estado := 'retida';
    new.motivo_supressao := 'limite_por_hora';
  end if;
  return new;
end;
$$;
revoke execute on function privado.vigiar_limite_de_email() from public, anon, authenticated;
create or replace trigger trg_fila_envios_vigiar_limite_de_email before insert on public.fila_envios
  for each row execute function privado.vigiar_limite_de_email();
