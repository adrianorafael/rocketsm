-- ---------------------------------------------------------------------
-- 20270114100000_isola_relogio_com_falha.sql
-- PEND-605 (G1 da spec 0033): cópia inteira de privado.avaliar_slas
-- (20270112100500) em que cada relógio roda num bloco próprio, no recálculo
-- e no marco. A falha de um desfaz só o que ele fez, entra na lista
-- `relogios_com_falha` da resposta (id do relógio e sqlstate, nada mais) e
-- a etapa segue com os outros. Antes, um registro com erro derrubava a
-- etapa de SLA do tique inteira, e nenhum alerta nem violação saía.
-- Relógio que falha no recálculo continua marcado (o marco dele não é
-- avaliado, falha fechada); o que falha no marco volta no tique seguinte.
-- R10: as chaves antigas da resposta continuam; a nova é uma lista, fora
-- da soma de itens do tique. Mudar exige partir desta cópia.
-- ---------------------------------------------------------------------
create or replace function privado.avaliar_slas(p_lote integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r          record;
  v_recalc   integer := 0;
  v_alertas  integer := 0;
  v_violacoes integer := 0;
  v_escal    integer := 0;
  v_esc      jsonb;
  v_cadencia integer;
  v_tique_atrasado boolean;
  v_falhas   jsonb := '[]'::jsonb;
begin
  for r in
    select id from public.relogios_sla
     where precisa_recalculo and concluido_em is null
     order by id limit p_lote
     for update skip locked
  loop
    begin
      perform privado.aplicar_evento_relogio(r.id, 'recalcular', now());
      v_recalc := v_recalc + 1;
    exception when others then -- isola o recalculo
      v_falhas := v_falhas || jsonb_build_object('relogio_id', r.id, 'erro', sqlstate);
    end;
  end loop;
  update public.relogios_sla set precisa_recalculo = false where precisa_recalculo and concluido_em is not null;

  for r in
    select rl.id, rl.tarefa_id, rl.proximo_marco_percentual as p, rl.proximo_marco_em as em, rl.violado_em,
           t.lote_demo_id, d.metrica
      from public.relogios_sla rl
      join public.tarefas t on t.id = rl.tarefa_id
      join public.definicoes_sla d on d.id = rl.definicao_sla_id
     where rl.proximo_marco_em <= now() and rl.concluido_em is null
       and not rl.precisa_recalculo
     order by rl.proximo_marco_em
     limit p_lote
     for update of rl skip locked
  loop
    begin
    if r.p >= 100 and r.violado_em is null then       -- RN-317, RN-325
      update public.relogios_sla set violado_em = r.em, estado = 'violado' where id = r.id;
      perform privado.registrar_violacao_sla(r.id, r.em, true);
      v_esc := privado.escalonar_marco(r.id, r.p);
      update public.eventos_atividade e
         set dados = e.dados || v_esc
       where e.tarefa_id = r.tarefa_id and e.tipo_evento = 'sla_violado'
         and (e.dados ->> 'relogio_id')::bigint = r.id;
      v_violacoes := v_violacoes + 1;
    else
      insert into public.eventos_relogio_sla (relogio_id, evento, motivo, ocorrido_em)
      values (r.id, 'alertar', r.p || '%', r.em);
      v_esc := privado.escalonar_marco(r.id, r.p);
      insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
      values (r.tarefa_id, 'sla_alerta', 'interna', 'SLA de ' || r.metrica || ' em ' || r.p || '%',
              jsonb_build_object('relogio_id', r.id, 'percentual', r.p, 'metrica', r.metrica) || v_esc,
              r.lote_demo_id);
      v_alertas := v_alertas + 1;
    end if;
    v_escal := v_escal + jsonb_array_length(v_esc -> 'acoes');
    update public.relogios_sla set ultimo_alerta_percentual = r.p where id = r.id;
    perform privado.definir_proximo_marco(r.id, now());
    exception when others then -- isola o marco
      v_falhas := v_falhas || jsonb_build_object('relogio_id', r.id, 'erro', sqlstate);
    end;
  end loop;
  -- SD-108: vigia do tique (igual à versão anterior).
  select coalesce((j.detalhes ->> 'cadencia_segundos')::integer, 60) into v_cadencia
    from public.execucoes_job j where j.nome = 'tique' order by j.inicio_em desc limit 1;
  v_tique_atrasado := not exists (
    select 1 from public.execucoes_job j
     where j.nome = 'tique' and j.resultado in ('ok', 'parcial')
       and j.fim_em > now() - make_interval(secs => 3 * coalesce(v_cadencia, 60)));
  return jsonb_build_object('recalculados', v_recalc, 'alertas', v_alertas, 'violacoes', v_violacoes,
                            'escalonamentos', v_escal, 'tique_atrasado', v_tique_atrasado,
                            'relogios_com_falha', v_falhas);
end;
$$;
revoke execute on function privado.avaliar_slas(integer) from public, anon, authenticated;
