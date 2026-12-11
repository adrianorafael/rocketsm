-- =====================================================================
-- Spec 0017, correções R0017-03, R0017-06 e R0017-07: o gatilho do limite
-- de 20 e-mails por hora (RF-Z01) passa a usar a conta comum
-- (privado.motivo_de_retencao_de_email, 20261217100700), com a trava que
-- não espera (20261217100600), e vale também para a linha que nasce
-- falhou (que privado.reservar_envios pega como pendente).
--
-- Recria a função e o gatilho de 20261217100200 (mesmo nome, mesma
-- ordem: "vigiar" roda depois de "sem_nota_privada"). A Prova 19 remove as
-- duas migrações juntas (qa/banco/provar-regressao.sh).
--
-- O que a guarda garante, também para o dono: toda linha de e-mail
-- inserida em pendente ou falhou passa pela conta da hora da própria
-- criado_em. O que ela não cobre: o dono que grava criado_em retroativo
-- coloca a linha numa hora que já passou (nenhuma função faz isso; o
-- ensaio usa para fixar as horas), e linha inserida já retida, resumida
-- ou enviada não é conferida.
-- =====================================================================
create or replace function privado.vigiar_limite_de_email() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text;
begin
  if new.canal <> 'email' or new.estado not in ('pendente', 'falhou') then
    return new;
  end if;
  v_motivo := privado.motivo_de_retencao_de_email(new.destino, new.tipo_evento, new.tarefa_id,
                                                  coalesce(new.criado_em, now()));
  if v_motivo is not null then
    new.estado := 'retida';
    new.motivo_supressao := v_motivo;
  end if;
  return new;
end;
$$;
revoke execute on function privado.vigiar_limite_de_email() from public, anon, authenticated;
create or replace trigger trg_fila_envios_vigiar_limite_de_email before insert on public.fila_envios
  for each row execute function privado.vigiar_limite_de_email();
