-- ---------------------------------------------------------------------
-- 20270112100200_retoma_relogio_pausado.sql
-- Spec 0033, emenda 1 (C3; G0033-04 e 05). Cópia inteira de
-- privado.sla_ao_alterar_tarefa (20261205120200) com duas mudanças:
--   1. pausar e retomar decidem pelo relógio (pausado_desde), só quando o
--      estado ou o motivo de espera muda, e não pelo valor atual do motivo
--      antigo: mudar "Pausa o SLA" durante uma espera deixava o relógio
--      preso (pausado para sempre ou correndo num motivo que pausa);
--   2. a resposta do problema é cumprida ao sair de 'novo' (RN-303), pois
--      problema não tem 'em_atendimento'.
-- R10: a função nova vale para o código anterior. Mudar exige partir desta.
-- ---------------------------------------------------------------------
create or replace function privado.sla_ao_alterar_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agora       timestamptz := now();
  v_parou_novo  boolean := privado.estado_para_sla(new.tipo, new.estado);
  v_parou_velho boolean := privado.estado_para_sla(old.tipo, old.estado);
  v_pausa_novo  boolean;
  v_mudou_espera boolean;
  v_def_nova    bigint;
  r             record;
begin
  if new.estado is not distinct from old.estado and new.motivo_espera is not distinct from old.motivo_espera
     and new.prioridade is not distinct from old.prioridade then
    return null;
  end if;
  if privado.estado_inicia_sla(new.tipo, new.estado) and not v_parou_novo
     and (new.estado is distinct from old.estado) then
    perform privado.iniciar_relogios(new.id, v_agora);
  end if;
  v_mudou_espera := new.estado is distinct from old.estado or new.motivo_espera is distinct from old.motivo_espera;
  for r in
    select rl.id, rl.definicao_sla_id, rl.concluido_em, rl.estado, rl.pausado_desde, d.metrica, d.estados_pausa
      from public.relogios_sla rl join public.definicoes_sla d on d.id = rl.definicao_sla_id
     where rl.tarefa_id = new.id
  loop
    if r.metrica = 'resposta' then                    -- RN-312: não pausa
      if r.concluido_em is null and (new.estado = 'em_atendimento' or v_parou_novo
          or (new.tipo = 'problema' and old.estado = 'novo' and new.estado <> 'novo')) then
        perform privado.aplicar_evento_relogio(r.id,
          case when v_parou_novo and new.estado like 'cancel%' then 'cancelar' else 'cumprir' end, v_agora);
      end if;
    elsif r.concluido_em is null then
      if v_parou_novo then
        perform privado.aplicar_evento_relogio(r.id,
          case when new.estado like 'cancel%' then 'cancelar' else 'cumprir' end, v_agora);
      elsif v_mudou_espera then
        v_pausa_novo := new.estado = any (r.estados_pausa)
          and coalesce((select m.pausa_sla from public.motivos_espera m where m.codigo = new.motivo_espera), true);
        if v_pausa_novo and r.pausado_desde is null then
          perform privado.aplicar_evento_relogio(r.id, 'pausar', v_agora);
        elsif not v_pausa_novo and r.pausado_desde is not null then
          perform privado.aplicar_evento_relogio(r.id, 'retomar', v_agora);
        end if;
      end if;
    elsif v_parou_velho and not v_parou_novo then     -- RN-316
      perform privado.aplicar_evento_relogio(r.id, 'reabrir', v_agora);
    end if;
    -- RN-321: prioridade nova reavalia a definição dos relógios em curso.
    if new.prioridade is distinct from old.prioridade then
      v_def_nova := privado.definicao_sla_aplicavel(new.id, r.metrica);
      if v_def_nova is not null and v_def_nova <> r.definicao_sla_id
         and (select rl.concluido_em from public.relogios_sla rl where rl.id = r.id) is null then
        perform privado.aplicar_evento_relogio(r.id, 'reclassificar', v_agora, v_def_nova);
      end if;
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function privado.sla_ao_alterar_tarefa() from public, anon, authenticated;
