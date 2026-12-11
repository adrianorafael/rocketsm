-- =====================================================================
-- Spec 0017, correções R0017-05 e R0017-03 (docs/09-seguranca/
-- revisao-spec-0017.md): o resumo da hora (RF-Z03).
--
-- R0017-05: antes, a retida gravada depois do resumo da hora dela (a
-- criado_em é o início da transação: o despacho que começou antes da
-- virada e terminou depois do tique) caía no on conflict do id
-- determinístico e mesmo assim passava a resumida, sem estar no corpo de
-- resumo nenhum: a notificação sumia. Agora a retida só vira resumida
-- quando está num resumo gravado:
-- - a retida que já tem detalhes.resumo (o tique repetido, a linha que
--   voltou) não entra de novo: só volta a resumida;
-- - as novas vão ao resumo do endereço e da hora; se esse já existe, a um
--   resumo complementar com id por endereço, hora e menor id das novas;
--   se nem esse puder ser gravado, ficam retidas para o próximo tique.
--
-- R0017-03: antes de resumir, a linha retida por trava ocupada
-- (limite_trava_ocupada, 20261217100600) é decidida de novo pela conta
-- comum, na hora da própria criado_em: cabe, volta a pendente e sai no
-- envio seguinte; não cabe, passa a limite_por_hora e entra no resumo
-- quando a hora fecha; trava ainda ocupada, espera o próximo tique. Nunca
-- entra no resumo como se tivesse passado de 20.
--
-- Cópia inteira de 20261217100100 com as mudanças marcadas "R0017-05" e
-- "R0017-03". Mesma assinatura e mesmas chaves na resposta (R10: o tique
-- da 0.16.0 lê {resumos, resumidas, suprimidas} por esquema estrito).
-- =====================================================================
create or replace function privado.gerar_resumos_email(p_agora timestamptz default now(), p_lote integer default 200)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_virada timestamptz := date_trunc('hour', coalesce(p_agora, now()) at time zone 'UTC') at time zone 'UTC';
  g record;
  p record;
  r record;
  v_ids bigint[];
  v_novas bigint[];
  v_n integer;
  v_m integer;
  v_lista text;
  v_corpo text;
  v_assunto text;
  v_id_evento uuid;
  v_motivo text;
  v_gravou boolean;
  v_resumos integer := 0;
  v_suprimidas integer := 0;
  v_resumidas integer := 0;
begin
  -- R0017-03: as retidas por trava ocupada, decididas de novo.
  for r in
    select f.id, f.destino, f.tipo_evento, f.tarefa_id, f.criado_em
      from public.fila_envios f
     where f.estado = 'retida' and f.canal = 'email' and f.motivo_supressao = 'limite_trava_ocupada'
     order by f.id
     limit greatest(least(coalesce(p_lote, 200), 1000), 1) * 5
     for update skip locked
  loop
    v_motivo := privado.motivo_de_retencao_de_email(r.destino, r.tipo_evento, r.tarefa_id, r.criado_em, r.id);
    if v_motivo is null then
      update public.fila_envios set estado = 'pendente', motivo_supressao = null, proxima_tentativa_em = now()
       where id = r.id;
    elsif v_motivo = 'limite_por_hora' then
      update public.fila_envios set motivo_supressao = v_motivo where id = r.id;
    end if;
  end loop;

  for g in
    select lower(f.destino) as dest, date_trunc('hour', f.criado_em at time zone 'UTC') as hora
      from public.fila_envios f
     where f.estado = 'retida' and f.canal = 'email' and f.criado_em < v_virada
       and f.motivo_supressao is distinct from 'limite_trava_ocupada'
     group by 1, 2
     order by 2, 1
     limit greatest(least(coalesce(p_lote, 200), 1000), 1)
  loop
    select array_agg(f.id order by f.id) into v_ids
      from public.fila_envios f
     where f.estado = 'retida' and f.canal = 'email' and lower(f.destino) = g.dest
       and f.motivo_supressao is distinct from 'limite_trava_ocupada'
       and date_trunc('hour', f.criado_em at time zone 'UTC') = g.hora;
    perform 1 from public.fila_envios f where f.id = any (v_ids) for update;
    select x.id, x.ativo, x.anonimizado_em, x.lote_demo_id into p
      from public.perfis x
     where x.id = (select max(f.destinatario_id::text)::uuid from public.fila_envios f where f.id = any (v_ids));
    if p.id is not null and (not p.ativo or p.anonimizado_em is not null or p.lote_demo_id is not null) then
      update public.fila_envios set estado = 'suprimida', motivo_supressao = 'destinatario_inativo'
       where id = any (v_ids) and estado = 'retida';
      get diagnostics v_n = row_count;
      v_suprimidas := v_suprimidas + v_n;
      continue;
    end if;
    -- R0017-05: a retida que já esteve num resumo só volta a resumida.
    update public.fila_envios set estado = 'resumida'
     where id = any (v_ids) and estado = 'retida' and detalhes ? 'resumo';
    get diagnostics v_n = row_count;
    v_resumidas := v_resumidas + v_n;
    select array_agg(f.id order by f.id) into v_novas
      from public.fila_envios f where f.id = any (v_ids) and not (f.detalhes ? 'resumo');
    if v_novas is null then
      continue;
    end if;
    v_n := cardinality(v_novas);
    select count(distinct f.tarefa_id) into v_m from public.fila_envios f where f.id = any (v_novas);
    select string_agg('- ' || coalesce(t.numero || ': ', '') || coalesce(nullif(btrim(f.assunto), ''), 'Atualização'),
                      E'\n' order by f.id)
      into v_lista
      from (select * from public.fila_envios x where x.id = any (v_novas) order by x.id limit 50) f
      left join public.tarefas t on t.id = f.tarefa_id;
    v_assunto := 'Você tem ' || v_n || case when v_n = 1 then ' atualização' else ' atualizações' end
                 || case when v_m = 0 then ' do FeedSM'
                         else ' em ' || v_m || case when v_m = 1 then ' registro' else ' registros' end end;
    v_corpo := v_assunto || E'.\n\n' || coalesce(v_lista, '')
               || case when v_n > 50 then E'\n- e mais ' || (v_n - 50) || '.' else '' end
               || E'\n\nVocê recebeu este resumo porque passou de 20 e-mails do FeedSM nesta hora.'
               || E'\n\nMensagem automática do FeedSM.';
    -- R0017-05: o resumo da hora; se já existe, o complementar.
    v_gravou := false;
    foreach v_id_evento in array array[
      md5('resumo:' || g.dest || ':' || g.hora::text)::uuid,
      md5('resumo:' || g.dest || ':' || g.hora::text || ':' || v_novas[1]::text)::uuid]
    loop
      insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo, detalhes)
      select v_id_evento, 'notificacao.resumo', 'email', min(f.destino), p.id, left(v_assunto, 300), left(v_corpo, 50000),
             jsonb_build_object('retidas', v_n)
        from public.fila_envios f where f.id = any (v_novas)
      on conflict (id_evento, canal, destino) do nothing;
      if found then
        v_gravou := true;
        exit;
      end if;
    end loop;
    if not v_gravou then
      continue;
    end if;
    v_resumos := v_resumos + 1;
    update public.fila_envios
       set estado = 'resumida', detalhes = detalhes || jsonb_build_object('resumo', v_id_evento::text)
     where id = any (v_novas) and estado = 'retida';
    get diagnostics v_n = row_count;
    v_resumidas := v_resumidas + v_n;
  end loop;
  return jsonb_build_object('resumos', v_resumos, 'resumidas', v_resumidas, 'suprimidas', v_suprimidas);
end;
$$;
revoke execute on function privado.gerar_resumos_email(timestamptz, integer) from public, anon, authenticated;
