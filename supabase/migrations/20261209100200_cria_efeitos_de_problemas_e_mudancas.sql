-- ---------------------------------------------------------------------
-- 20261209100200_cria_efeitos_de_problemas_e_mudancas.sql
-- Spec 0009: efeitos por gatilho do PRB e da CHG (RF-P06, RF-P15, RF-P16,
-- RF-P18, RF-P19, RF-P22, RF-P23, RF-P24).
--
--   1. CHG: APR ao entrar em aguardando_aprovacao, janela aprovada,
--      pré-aprovação da padrão, APR pendentes canceladas ao voltar ao
--      rascunho e ao cancelar, CTASK por fase, suspensão do modelo.
--   2. Decisão do conjunto da CHG (trg_aprovacoes_efeito_mudanca), ao lado
--      do efeito do RITM da spec 0007, que continua igual.
--   3. Notas: causa identificada e PRB cancelado nos INC; INC causado por
--      CHG na própria CHG.
--   4. criar_tarefa_filha (mesma assinatura) com a CTASK pendente até a
--      fase; envolvido_no_registro (mesma assinatura) com o responsável da
--      CHG, para que ele não aprove a própria mudança.
--
-- R10: aditiva; as duas funções recriadas mantêm assinatura e retorno, e o
-- código da versão anterior continua funcionando. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Efeitos do avanço da CHG
-- ---------------------------------------------------------------------
create or replace function privado.efeitos_avanco_mudanca() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m          record;
  v_conjunto smallint;
  v_nivel    jsonb;
  v_modelo   record;
  v_falhas   integer;
begin
  if new.estado is not distinct from old.estado then
    return null;
  end if;
  select x.* into m from public.mudancas x where x.id = new.id;
  if not found then
    return null;
  end if;

  if new.estado = 'aguardando_aprovacao' then
    -- Conjunto novo (RN-266); de agendada, é a reprogramação (RN-272).
    select coalesce(max(a.conjunto), 0) + 1 into v_conjunto from public.aprovacoes a where a.tarefa_id = new.id;
    update public.aprovacoes
       set estado = 'cancelada', decidido_em = now(), observacao = 'Conjunto substituído'
     where tarefa_id = new.id and estado = 'pendente';
    if old.estado = 'agendada' then
      update public.mudancas set conjunto_reprogramacao = v_conjunto where id = new.id;
    end if;
    if m.tipo_mudanca = 'emergencial' and privado.congelamento_da_mudanca(new.id) is not null then
      update public.mudancas set aviso_congelamento = 'Janela em período de congelamento: aprovada como emergencial.'
       where id = new.id;
    end if;
    -- Todo nível precisa de alguém antes de abrir o primeiro (RN-265).
    for v_nivel in select n from jsonb_array_elements(privado.plano_aprovacao_mudanca(
                     m.tipo_mudanca, m.risco, old.estado = 'agendada')) n loop
      if coalesce(cardinality(privado.aprovadores_mudanca(new.id, v_nivel ->> 'alvo')), 0) = 0 then
        raise exception 'mudança sem aprovador fora da própria mudança' using errcode = '22023';
      end if;
    end loop;
    perform privado.criar_aprovacoes_mudanca(new.id, v_conjunto, 1::smallint);

  elsif new.estado = 'agendada' then
    update public.mudancas set janela_aprovada_inicio = janela_inicio, janela_aprovada_fim = janela_fim where id = new.id;
    if m.tipo_mudanca = 'padrao' then
      select x.nome, x.ativado_em, p.nome as ativador into v_modelo
        from public.modelos_mudanca x left join public.perfis p on p.id = x.ativado_por_id where x.id = m.modelo_id;
      insert into public.notas_privadas (tarefa_id, autor_id, origem, corpo)
      values (new.id, null, 'sistema',
              left('Pré-aprovada pelo modelo ' || coalesce(v_modelo.nome, '') || ', ativado por '
                   || coalesce(v_modelo.ativador, 'gestor de mudanças') || ' em '
                   || coalesce(to_char(v_modelo.ativado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'), 'data não registrada')
                   || '.', 20000));
    end if;

  elsif new.estado in ('rascunho', 'cancelada') then
    update public.aprovacoes
       set estado = 'cancelada', decidido_em = now(),
           observacao = case when new.estado = 'rascunho' then 'Mudança voltou ao rascunho' else 'Mudança cancelada' end
     where tarefa_id = new.id and estado = 'pendente';

  elsif new.estado = 'em_implementacao' then
    -- RN-276: as CTASK da fase abrem quando a CHG chega a ela.
    update public.tarefas f set estado = 'aberta'
      from public.tarefas_mudanca tm
     where tm.id = f.id and f.pai_id = new.id and f.estado = 'pendente' and tm.fase in ('implementacao', 'teste');

  elsif new.estado = 'em_revisao' then
    update public.tarefas f set estado = 'aberta'
      from public.tarefas_mudanca tm
     where tm.id = f.id and f.pai_id = new.id and f.estado = 'pendente' and tm.fase = 'revisao';

  elsif new.estado = 'fechada' and m.tipo_mudanca = 'padrao' and m.resultado in ('falha', 'revertida') then
    -- RN-254: a segunda falha do modelo em 90 dias o suspende.
    select count(*) into v_falhas
      from public.mudancas x join public.tarefas t on t.id = x.id
     where x.modelo_id = m.modelo_id and x.tipo_mudanca = 'padrao' and t.estado = 'fechada'
       and x.resultado in ('falha', 'revertida') and t.fechado_em > now() - interval '90 days';
    if v_falhas >= 2 then
      update public.modelos_mudanca
         set situacao = 'suspenso', atualizado_em = now(),
             justificativa_situacao = 'Suspenso: duas mudanças com falha ou revertidas em 90 dias'
       where id = m.modelo_id and situacao = 'ativo';
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function privado.efeitos_avanco_mudanca() from public, anon, authenticated;
drop trigger if exists trg_tarefas_efeitos_mudanca on public.tarefas;
create trigger trg_tarefas_efeitos_mudanca after update of estado on public.tarefas
  for each row when (new.tipo = 'mudanca') execute function privado.efeitos_avanco_mudanca();

-- Serviço principal trocado no rascunho ou na avaliação: recalcula o risco
-- pelo gatilho da extensão (RN-258).
create or replace function privado.recalcular_risco_mudanca() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.servico_id is distinct from old.servico_id and new.estado in ('rascunho', 'avaliacao') then
    update public.mudancas set respostas_risco = respostas_risco where id = new.id;
  end if;
  return null;
end;
$$;
revoke execute on function privado.recalcular_risco_mudanca() from public, anon, authenticated;
drop trigger if exists trg_tarefas_risco_mudanca on public.tarefas;
create trigger trg_tarefas_risco_mudanca after update of servico_id on public.tarefas
  for each row when (new.tipo = 'mudanca') execute function privado.recalcular_risco_mudanca();

-- ---------------------------------------------------------------------
-- 2. Decisão do conjunto da CHG (RN-266, RN-270, RN-271)
-- ---------------------------------------------------------------------
create or replace function privado.aplicar_decisao_aprovacao_mudanca() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chg       record;
  v_resultado text;
  v_niveis    integer;
  v_nome      text;
begin
  if old.estado <> 'pendente' or new.estado not in ('aprovada', 'rejeitada') then
    return null;
  end if;
  -- Trava a CHG antes de avaliar: duas decisões simultâneas não avançam o
  -- mesmo nível duas vezes.
  select t.id, t.tipo, t.estado, m.tipo_mudanca, m.risco, m.conjunto_reprogramacao, m.excecao_congelamento
    into v_chg
    from public.tarefas t left join public.mudancas m on m.id = t.id
   where t.id = new.tarefa_id
   for update of t;
  if v_chg.tipo is distinct from 'mudanca' or v_chg.estado <> 'aguardando_aprovacao'
     or new.conjunto <> (select max(a.conjunto) from public.aprovacoes a where a.tarefa_id = new.tarefa_id) then
    return null;
  end if;
  v_resultado := privado.resultado_do_nivel_mudanca(new.tarefa_id, new.conjunto, new.nivel);
  if v_resultado is null then
    return null;
  end if;
  update public.aprovacoes
     set estado = 'cancelada', decidido_em = now(), observacao = 'Decisão do nível já tomada'
   where tarefa_id = new.tarefa_id and conjunto = new.conjunto and nivel = new.nivel and estado = 'pendente';
  if v_resultado = 'aprovado' then
    v_niveis := jsonb_array_length(privado.plano_aprovacao_mudanca(
                  v_chg.tipo_mudanca, v_chg.risco, v_chg.conjunto_reprogramacao is not distinct from new.conjunto));
    if new.nivel < v_niveis then
      perform privado.criar_aprovacoes_mudanca(new.tarefa_id, new.conjunto, (new.nivel + 1)::smallint);
      return null;
    end if;
    -- RN-270: o congelamento é conferido de novo; barrada, a CHG fica
    -- aguardando com a nota para o gestor.
    if privado.congelamento_da_mudanca(new.tarefa_id) is not null and v_chg.tipo_mudanca = 'normal'
       and v_chg.excecao_congelamento is null then
      insert into public.notas_privadas (tarefa_id, autor_id, origem, corpo)
      values (new.tarefa_id, null, 'sistema',
              'Aprovada, mas a janela caiu em período de congelamento. Reprograme ou peça a exceção ao gestor de mudanças.');
      return null;
    end if;
    update public.tarefas set estado = 'agendada' where id = new.tarefa_id;
  else
    select p.nome into v_nome from public.perfis p where p.id = new.aprovador_id;
    update public.aprovacoes
       set estado = 'cancelada', decidido_em = now(), observacao = 'Conjunto rejeitado'
     where tarefa_id = new.tarefa_id and conjunto = new.conjunto and estado = 'pendente';
    update public.tarefas set estado = 'rascunho' where id = new.tarefa_id;
    insert into public.notas_privadas (tarefa_id, autor_id, origem, corpo)
    values (new.tarefa_id, null, 'sistema',
            left('Mudança rejeitada por ' || coalesce(v_nome, 'aprovador') || ': '
                 || coalesce(nullif(btrim(new.comentario), ''), 'sem motivo informado'), 20000));
  end if;
  return null;
end;
$$;
revoke execute on function privado.aplicar_decisao_aprovacao_mudanca() from public, anon, authenticated;
create or replace trigger trg_aprovacoes_efeito_mudanca after update of estado on public.aprovacoes
  for each row execute function privado.aplicar_decisao_aprovacao_mudanca();

-- ---------------------------------------------------------------------
-- 3. Notas automáticas
-- ---------------------------------------------------------------------
-- PRB: causa identificada (RN-205) e cancelado (RN-220) nos INC vinculados.
create or replace function privado.efeitos_avanco_problema() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado is not distinct from old.estado or new.estado not in ('causa_identificada', 'cancelado') then
    return null;
  end if;
  insert into public.notas_privadas (tarefa_id, autor_id, origem, corpo)
  select i, null, 'sistema',
         case when new.estado = 'causa_identificada' then 'Causa identificada no ' || new.numero || '.'
              else 'Problema ' || new.numero || ' cancelado.' end
    from unnest(privado.incidentes_do_problema(new.id)) i;
  return null;
end;
$$;
revoke execute on function privado.efeitos_avanco_problema() from public, anon, authenticated;
drop trigger if exists trg_tarefas_efeitos_problema on public.tarefas;
create trigger trg_tarefas_efeitos_problema after update of estado on public.tarefas
  for each row when (new.tipo = 'problema') execute function privado.efeitos_avanco_problema();

-- INC causado por CHG (RN-282, RF-141).
create or replace function privado.avisar_mudanca_causadora() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inc record;
  v_chg record;
begin
  if new.tipo <> 'causado_por' then
    return null;
  end if;
  select t.numero, t.tipo into v_inc from public.tarefas t where t.id = new.origem_id;
  select t.numero, t.tipo, t.estado, m.resultado into v_chg
    from public.tarefas t join public.mudancas m on m.id = t.id where t.id = new.destino_id;
  if v_inc.tipo is distinct from 'incidente' or v_chg.tipo is distinct from 'mudanca' then
    return null;
  end if;
  if v_chg.estado = 'em_revisao' and v_chg.resultado is not distinct from 'sucesso' then
    insert into public.notas_privadas (tarefa_id, autor_id, origem, corpo)
    values (new.destino_id, null, 'sistema',
            v_chg.numero || ' causou o ' || v_inc.numero || '. Revise o resultado antes de fechar.');
  elsif v_chg.estado = 'em_implementacao' then
    insert into public.notas_privadas (tarefa_id, autor_id, origem, corpo)
    values (new.destino_id, null, 'sistema',
            v_chg.numero || ' causou o ' || v_inc.numero || '. Avalie a reversão.');
  end if;
  return null;
end;
$$;
revoke execute on function privado.avisar_mudanca_causadora() from public, anon, authenticated;
drop trigger if exists trg_vinculos_mudanca_causadora on public.vinculos_tarefas;
create trigger trg_vinculos_mudanca_causadora after insert on public.vinculos_tarefas
  for each row execute function privado.avisar_mudanca_causadora();

-- ---------------------------------------------------------------------
-- 4. Funções recriadas com a mesma assinatura
-- ---------------------------------------------------------------------
-- RN-276: CTASK de implementação, teste e revisão nasce pendente enquanto a
-- CHG não chegou à fase; planejamento sempre aberta. O resto é o da spec 0004.
create or replace function public.criar_tarefa_filha(
  p_pai_id bigint, p_titulo text, p_descricao text, p_grupo_id bigint, p_responsavel_id uuid default null,
  p_fase text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_pai    record;
  v_tipo   text;
  v_id     bigint;
  v_estado text := 'aberta';
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.tipo, t.estado, t.solicitante_id into v_pai from public.tarefas t where t.id = p_pai_id;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  v_tipo := case v_pai.tipo when 'incidente' then 'tarefa_incidente' when 'problema' then 'tarefa_problema'
                            when 'mudanca' then 'tarefa_mudanca' end;
  if v_tipo is null or privado.estado_terminal(v_pai.tipo, v_pai.estado) then
    raise exception 'o registro não aceita tarefa nova' using errcode = '23514';
  end if;
  if v_tipo = 'tarefa_mudanca' and (p_fase is null or p_fase not in ('planejamento', 'implementacao', 'teste', 'revisao')) then
    raise exception 'fase obrigatória' using errcode = '22023';
  end if;
  if p_responsavel_id is not null and not privado.pessoa_no_grupo(p_grupo_id, p_responsavel_id) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  if v_tipo = 'tarefa_mudanca'
     and ((p_fase in ('implementacao', 'teste') and v_pai.estado not in ('em_implementacao', 'em_revisao'))
          or (p_fase = 'revisao' and v_pai.estado <> 'em_revisao')) then
    v_estado := 'pendente';
  end if;
  insert into public.tarefas (tipo, pai_id, estado, titulo, descricao, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, responsavel_id, canal_abertura)
  values (v_tipo, p_pai_id, v_estado, p_titulo, p_descricao, v_pai.solicitante_id, auth.uid(),
          p_grupo_id, p_responsavel_id, 'agente');
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  if v_tipo = 'tarefa_mudanca' then
    insert into public.tarefas_mudanca (id, fase) values (v_id, p_fase);
  end if;
  return jsonb_build_object('id', v_id, 'numero', (select t.numero from public.tarefas t where t.id = v_id),
                            'tipo', v_tipo, 'estado', v_estado, 'versao', 1);
end;
$$;
revoke execute on function public.criar_tarefa_filha(bigint, text, text, bigint, uuid, text, uuid) from public, anon;
grant execute on function public.criar_tarefa_filha(bigint, text, text, bigint, uuid, text, uuid) to authenticated;

-- RN-265: o responsável da CHG também é envolvido; decidir_aprovacao recusa
-- quem passou a responsável depois de o conjunto nascer.
create or replace function privado.envolvido_no_registro(p_tarefa_id bigint, p_usuario_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_usuario_id is not null and exists (
    select 1 from public.tarefas t
     where t.id = p_tarefa_id
       and ( t.solicitante_id = p_usuario_id
          or (t.tipo = 'mudanca' and t.responsavel_id = p_usuario_id)
          or exists (select 1 from public.itens_requisicao ir
                      where ir.id = t.id and ir.beneficiario_id = p_usuario_id)
          or exists (select 1 from public.participantes_tarefa pt
                      where pt.tarefa_id = t.id and pt.usuario_id = p_usuario_id
                        and pt.papel in ('solicitante', 'beneficiario')) ));
$$;
