-- Spec 0033, RF-PS08 e RF-PS10: colunas e trilha para a administração do SLA.
-- Aditiva (R10): coluna com padrão, coluna nula e gatilhos de auditoria.

-- Trava otimista do calendário.
alter table public.calendarios add column if not exists atualizado_em timestamptz not null default now();
create or replace trigger trg_calendarios_atualizado_em before update on public.calendarios
  for each row execute function privado.definir_atualizado_em();

-- Versão substituída de uma definição (os relógios existentes ficam nela).
alter table public.definicoes_sla add column if not exists substituida_por bigint
  references public.definicoes_sla (id) on delete set null;
create index if not exists idx_definicoes_sla_substituida on public.definicoes_sla (substituida_por);

create or replace trigger trg_auditoria_horarios_expediente after insert or update or delete on public.horarios_expediente
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_regras_escalonamento after insert or update or delete on public.regras_escalonamento
  for each row execute function privado.registrar_auditoria();
