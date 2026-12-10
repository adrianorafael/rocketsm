-- ---------------------------------------------------------------------
-- 20261209100100_protege_avanco_de_problemas_e_mudancas.sql
-- Spec 0009: guardas de dados do PRB e da CHG no banco (RF-P04, RF-P10 a
-- RF-P21). Gatilhos que leem os dados, não quem chama: valem para a RPC,
-- para a Data API e para as funções do sistema. A passagem de
-- aguardando_aprovacao para agendada sem o conjunto corrente aprovado é
-- recusada para todo papel (Prova 11 de qa/banco/provar-regressao.sh).
--
-- As mesmas regras ficam no domínio (lib/dominio/problemas e
-- lib/dominio/mudancas), que devolve a mensagem; aqui a recusa é 23514.
--
-- R10: aditiva. Funções e gatilhos novos. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. PRB
-- ---------------------------------------------------------------------
create or replace function privado.conferir_avanco_problema() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  if new.tipo <> 'problema' or new.estado is not distinct from old.estado then
    return new;
  end if;
  select x.* into p from public.problemas x where x.id = new.id;
  -- RN-202: a análise começa com o serviço.
  if new.estado = 'em_analise' and old.estado = 'novo' and new.servico_id is null then
    raise exception 'problema sem serviço não vai a em_analise' using errcode = '23514';
  end if;
  -- RN-205: causa raiz descrita.
  if new.estado in ('causa_identificada', 'erro_conhecido')
     and char_length(coalesce(btrim(p.causa_raiz), '')) < 30 then
    raise exception 'problema sem causa raiz descrita' using errcode = '23514';
  end if;
  -- RN-207: contorno e artigo de erro conhecido publicado do próprio PRB.
  if new.estado = 'erro_conhecido'
     and (nullif(btrim(p.solucao_contorno), '') is null
          or privado.artigo_erro_conhecido(new.id, p.artigo_erro_conhecido_id) is distinct from 'publicado') then
    raise exception 'erro conhecido exige contorno e artigo publicado' using errcode = '23514';
  end if;
  -- RN-212, RN-213: solução definitiva, evidência e nenhuma PTASK aberta.
  if new.estado = 'resolvido'
     and (char_length(coalesce(btrim(p.solucao_definitiva), '')) < 30
          or not (privado.mudanca_resolveu_problema(new.id)
                  or char_length(coalesce(btrim(p.justificativa_sem_mudanca), '')) >= 10)
          or privado.filhas_abertas(new.id) > 0) then
    raise exception 'problema sem solução definitiva, evidência ou com tarefa aberta' using errcode = '23514';
  end if;
  -- RN-217: 10 dias úteis de observação ou justificativa.
  if new.estado = 'fechado' and old.estado = 'resolvido'
     and coalesce(privado.dias_uteis_entre(privado.calendario_do_registro(new.id), old.resolvido_em, now()), 0) < 10
     and char_length(coalesce(btrim(p.justificativa_fechamento), '')) < 10 then
    raise exception 'problema em observação: aguarde 10 dias úteis ou justifique' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_avanco_problema() from public, anon, authenticated;
drop trigger if exists trg_tarefas_avanco_problema on public.tarefas;
create trigger trg_tarefas_avanco_problema before update of estado on public.tarefas
  for each row when (new.tipo = 'problema') execute function privado.conferir_avanco_problema();

-- Extensão do PRB: congelada no registro terminal (RF-P03), fora a
-- anonimização da spec 0008.
create or replace function privado.conferir_dados_problema() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
begin
  select x.estado, x.anonimizado_em into t from public.tarefas x where x.id = new.id;
  if t.anonimizado_em is null and t.estado in ('fechado', 'cancelado')
     and (new.causa_raiz, new.solucao_contorno, new.artigo_erro_conhecido_id, new.metodo_analise,
          new.solucao_definitiva, new.justificativa_sem_mudanca, new.justificativa_fechamento)
         is distinct from
         (old.causa_raiz, old.solucao_contorno, old.artigo_erro_conhecido_id, old.metodo_analise,
          old.solucao_definitiva, old.justificativa_sem_mudanca, old.justificativa_fechamento) then
    raise exception 'problema encerrado não muda' using errcode = '23514';
  end if;
  if new.origem_problema is distinct from old.origem_problema then
    raise exception 'a origem do problema não muda' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_dados_problema() from public, anon, authenticated;
drop trigger if exists trg_problemas_dados on public.problemas;
create trigger trg_problemas_dados before update on public.problemas
  for each row execute function privado.conferir_dados_problema();

-- ---------------------------------------------------------------------
-- 2. CHG: dados por estado (RF-P10, RF-P11, RF-P18, RF-P21)
-- ---------------------------------------------------------------------
-- Antes de gravar a extensão: zera o protegido na inserção, confere o que
-- muda em qual estado e recalcula a pontuação e o risco.
create or replace function privado.conferir_dados_mudanca() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  t        record;
  v_estado text;
  v_crit   text;
  v_faixa  text;
begin
  select x.estado, x.servico_id, x.anonimizado_em into t from public.tarefas x where x.id = new.id;
  v_estado := t.estado;
  if tg_op = 'INSERT' then
    -- RN-252: padrão só de modelo ativo; modelo só na padrão.
    if (new.tipo_mudanca = 'padrao') is distinct from (new.modelo_id is not null)
       or (new.tipo_mudanca = 'padrao' and not exists (
             select 1 from public.modelos_mudanca m where m.id = new.modelo_id and m.situacao = 'ativo')) then
      raise exception 'mudança padrão só de modelo ativo' using errcode = '23514';
    end if;
    new.risco_elevado := null;
    new.justificativa_risco := null;
    new.resultado := null;
    new.licoes := null;
    new.motivo_reversao := null;
    new.inicio_real := null;
    new.fim_real := null;
    new.revisao_pos_implementacao := null;
    new.revisado_por_id := null;
    new.revisado_em := null;
    new.excecao_congelamento := null;
    new.excecao_congelamento_por_id := null;
    new.aviso_congelamento := null;
    new.janela_aprovada_inicio := null;
    new.janela_aprovada_fim := null;
    new.conjunto_reprogramacao := null;
    if new.tipo_mudanca = 'padrao' then
      new.respostas_risco := null;
    end if;
  else
    if t.anonimizado_em is not null then
      return new;
    end if;
    if v_estado in ('fechada', 'cancelada') and new is distinct from old then
      raise exception 'mudança encerrada não muda' using errcode = '23514';
    end if;
    -- RN-250, RN-253: só de padrão para normal, no rascunho; o modelo fica.
    if new.tipo_mudanca is distinct from old.tipo_mudanca
       and not (old.tipo_mudanca = 'padrao' and new.tipo_mudanca = 'normal' and v_estado = 'rascunho') then
      raise exception 'o tipo da mudança não muda' using errcode = '23514';
    end if;
    if new.modelo_id is distinct from old.modelo_id then
      raise exception 'o modelo da mudança não muda' using errcode = '23514';
    end if;
    -- RN-251, RN-253: textos e planos só no rascunho; da padrão, nunca.
    if (new.justificativa, new.plano_implementacao, new.plano_teste, new.plano_reversao, new.tempo_reversao_minutos,
        new.justificativa_sem_teste, new.justificativa_emergencia)
       is distinct from
       (old.justificativa, old.plano_implementacao, old.plano_teste, old.plano_reversao, old.tempo_reversao_minutos,
        old.justificativa_sem_teste, old.justificativa_emergencia)
       and (v_estado <> 'rascunho' or new.tipo_mudanca = 'padrao') then
      raise exception 'planos e justificativas só no rascunho' using errcode = '23514';
    end if;
    -- RN-260: questionário no rascunho e na avaliação; a padrão não tem.
    if new.respostas_risco is distinct from old.respostas_risco
       and (v_estado not in ('rascunho', 'avaliacao') or new.tipo_mudanca = 'padrao') then
      raise exception 'questionário só no rascunho e na avaliação' using errcode = '23514';
    end if;
    -- RN-255, RN-272: janela no rascunho, na avaliação e na agendada.
    if (new.janela_inicio, new.janela_fim) is distinct from (old.janela_inicio, old.janela_fim)
       and v_estado not in ('rascunho', 'avaliacao', 'agendada') then
      raise exception 'janela só no rascunho, na avaliação ou ao reprogramar' using errcode = '23514';
    end if;
    -- RN-259: o risco só sobe, na avaliação.
    if new.risco_elevado is distinct from old.risco_elevado
       and (v_estado <> 'avaliacao' or new.risco_elevado is null
            or privado.ordem_risco(new.risco_elevado) <= privado.ordem_risco(old.risco)) then
      raise exception 'o risco só sobe, na avaliação' using errcode = '23514';
    end if;
    -- RN-278, RN-283: resultado na revisão; revertida também na implementação.
    if (new.resultado, new.licoes, new.inicio_real, new.fim_real)
       is distinct from (old.resultado, old.licoes, old.inicio_real, old.fim_real)
       and not (v_estado = 'em_revisao'
                or (v_estado = 'em_implementacao' and new.resultado is not distinct from 'revertida'
                    and new.licoes is not distinct from old.licoes)) then
      raise exception 'resultado só na revisão' using errcode = '23514';
    end if;
    if new.motivo_reversao is distinct from old.motivo_reversao and v_estado <> 'em_implementacao' then
      raise exception 'reversão só na implementação' using errcode = '23514';
    end if;
    -- RN-269: revisão pós-implementação da emergencial em revisão.
    if (new.revisao_pos_implementacao, new.revisado_por_id, new.revisado_em)
       is distinct from (old.revisao_pos_implementacao, old.revisado_por_id, old.revisado_em)
       and (v_estado <> 'em_revisao' or new.tipo_mudanca <> 'emergencial') then
      raise exception 'revisão pós-implementação só da emergencial em revisão' using errcode = '23514';
    end if;
    -- RN-264: exceção ao congelamento só na normal, antes de agendar.
    if (new.excecao_congelamento, new.excecao_congelamento_por_id)
       is distinct from (old.excecao_congelamento, old.excecao_congelamento_por_id)
       and (new.tipo_mudanca <> 'normal' or v_estado not in ('rascunho', 'avaliacao', 'aguardando_aprovacao')) then
      raise exception 'exceção ao congelamento só na normal antes de agendar' using errcode = '23514';
    end if;
    -- Janela aprovada: só a cópia da janela, na agendada.
    if (new.janela_aprovada_inicio, new.janela_aprovada_fim)
       is distinct from (old.janela_aprovada_inicio, old.janela_aprovada_fim)
       and not (v_estado = 'agendada' and new.janela_aprovada_inicio = new.janela_inicio
                and new.janela_aprovada_fim = new.janela_fim) then
      raise exception 'a janela aprovada é a da agendada' using errcode = '23514';
    end if;
  end if;
  -- RN-255: no máximo 72 horas.
  if new.janela_inicio is not null and new.janela_fim is not null
     and new.janela_fim - new.janela_inicio > interval '72 hours' then
    raise exception 'janela de no máximo 72 horas' using errcode = '23514';
  end if;
  -- RN-258, RN-259: pontuação recalculada no rascunho e na avaliação; risco
  -- o maior entre o calculado e o elevado; a padrão é sempre baixo. Depois
  -- da avaliação o risco fica o que foi aprovado.
  if tg_op = 'INSERT' or v_estado in ('rascunho', 'avaliacao') or new.tipo_mudanca is distinct from old.tipo_mudanca then
    select s.criticidade into v_crit from public.servicos s where s.id = t.servico_id;
    new.pontuacao_risco := case when new.tipo_mudanca = 'padrao' then null
                                else privado.pontuar_risco(new.respostas_risco, v_crit) end;
    v_faixa := privado.faixa_risco(new.pontuacao_risco);
    new.risco := case
      when new.tipo_mudanca = 'padrao' then 'baixo'
      when privado.ordem_risco(new.risco_elevado) > privado.ordem_risco(v_faixa) then new.risco_elevado
      else coalesce(v_faixa, 'medio') end;
  else
    new.pontuacao_risco := old.pontuacao_risco;
    new.risco := old.risco;
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_dados_mudanca() from public, anon, authenticated;
drop trigger if exists trg_mudancas_dados on public.mudancas;
create trigger trg_mudancas_dados before insert or update on public.mudancas
  for each row execute function privado.conferir_dados_mudanca();

-- Serviços afetados só no rascunho (RN-251), fora a anonimização.
create or replace function privado.conferir_servicos_mudanca() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint := case when tg_op = 'DELETE' then old.mudanca_id else new.mudanca_id end;
begin
  if not exists (select 1 from public.tarefas t where t.id = v_id and (t.estado = 'rascunho' or t.anonimizado_em is not null)) then
    raise exception 'serviços afetados só no rascunho' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_servicos_mudanca() from public, anon, authenticated;
drop trigger if exists trg_servicos_mudanca_estado on public.servicos_mudanca;
create trigger trg_servicos_mudanca_estado after insert or update or delete on public.servicos_mudanca
  for each row execute function privado.conferir_servicos_mudanca();

-- ---------------------------------------------------------------------
-- 3. CHG: avanço (RF-P12 a RF-P21)
-- ---------------------------------------------------------------------
create or replace function privado.conferir_avanco_mudanca() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m          record;
  v_variante text;
  v_modelo   record;
begin
  if new.tipo <> 'mudanca' or new.estado is not distinct from old.estado then
    return new;
  end if;
  select x.* into m from public.mudancas x where x.id = new.id;
  if not found then
    return new;
  end if;
  v_variante := m.tipo_mudanca;

  -- RN-251, RN-268: tudo preenchido para sair do rascunho.
  if old.estado = 'rascunho' and new.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada')
     and cardinality(privado.campos_faltando_mudanca(new.id)) > 0 then
    raise exception 'mudança incompleta: %', array_to_string(privado.campos_faltando_mudanca(new.id), ', ')
      using errcode = '23514';
  end if;

  -- RN-262: conflito pede a justificativa "ciente do conflito" ao entrar em
  -- avaliação, em aprovação e na agendada da padrão.
  if (new.estado in ('avaliacao', 'aguardando_aprovacao') or (new.estado = 'agendada' and v_variante = 'padrao'))
     and cardinality(privado.conflitos_mudanca(new.id)) > 0
     and char_length(coalesce(btrim(m.justificativa_conflito), '')) < 10 then
    raise exception 'mudança em conflito sem justificativa' using errcode = '23514';
  end if;

  -- RN-263, RN-264: congelamento barra a padrão e a normal sem exceção. A
  -- emergencial passa (o aviso é gravado pelo efeito).
  if new.estado in ('aguardando_aprovacao', 'agendada')
     and privado.congelamento_da_mudanca(new.id) is not null
     and (v_variante = 'padrao' or (v_variante = 'normal' and m.excecao_congelamento is null)) then
    raise exception 'janela em período de congelamento' using errcode = '23514';
  end if;

  -- RN-256: a normal vai à aprovação pelo gestor, com 3 dias úteis de
  -- antecedência ou o aceite fora do prazo. RN-277: planejamento terminado.
  if old.estado = 'avaliacao' and new.estado = 'aguardando_aprovacao' then
    if auth.uid() is not null and not privado.tem_papel('gestor_de_mudancas') then
      raise exception 'só o gestor de mudanças envia para aprovação' using errcode = '42501';
    end if;
    if coalesce(privado.dias_uteis_entre(privado.calendario_do_registro(new.id), now(), m.janela_inicio), 0) < 3
       and char_length(coalesce(btrim(m.justificativa_fora_do_prazo), '')) < 10 then
      raise exception 'menos de 3 dias úteis até a janela sem justificativa' using errcode = '23514';
    end if;
  end if;
  if (new.estado = 'aguardando_aprovacao' and old.estado <> 'agendada')
     or (new.estado = 'agendada' and v_variante = 'padrao') then
    if privado.ctask_abertas(new.id, array['planejamento']) > 0 then
      raise exception 'tarefas de planejamento abertas' using errcode = '23514';
    end if;
  end if;

  -- RN-270: agendada só com o conjunto corrente aprovado (normal e
  -- emergencial); a padrão, do rascunho, com o modelo ativo e a janela
  -- dentro da duração máxima (RN-252, RN-253).
  if new.estado = 'agendada' then
    if v_variante = 'padrao' then
      select x.situacao, x.janela_maxima_minutos into v_modelo from public.modelos_mudanca x where x.id = m.modelo_id;
      if v_modelo.situacao is distinct from 'ativo'
         or m.janela_fim - m.janela_inicio > make_interval(mins => v_modelo.janela_maxima_minutos) then
        raise exception 'modelo inativo ou janela acima do máximo do modelo' using errcode = '23514';
      end if;
    elsif not privado.aprovacao_mudanca_concluida(new.id) then
      raise exception 'mudança sem aprovação concluída' using errcode = '23514';
    end if;
  end if;

  -- RN-273, RN-274: de 15 minutos antes do início até o fim; antes, só o
  -- gestor com justificativa; depois do fim, nunca. Normal e emergencial com
  -- a janela que foi aprovada.
  if old.estado = 'agendada' and new.estado = 'em_implementacao' then
    if now() > m.janela_fim then
      raise exception 'janela expirada: reprograme ou cancele' using errcode = '23514';
    end if;
    if now() < m.janela_inicio - interval '15 minutes'
       and not ((auth.uid() is null or privado.tem_papel('gestor_de_mudancas'))
                and char_length(coalesce(btrim(m.justificativa_inicio), '')) >= 10) then
      raise exception 'implementação antes da janela' using errcode = '23514';
    end if;
    if v_variante <> 'padrao'
       and (m.janela_aprovada_inicio is distinct from m.janela_inicio or m.janela_aprovada_fim is distinct from m.janela_fim) then
      raise exception 'janela diferente da aprovada' using errcode = '23514';
    end if;
    -- A padrão não tem janela aprovada: modelo, máximo e congelamento de novo.
    if v_variante = 'padrao' then
      select x.situacao, x.janela_maxima_minutos into v_modelo from public.modelos_mudanca x where x.id = m.modelo_id;
      if v_modelo.situacao is distinct from 'ativo'
         or m.janela_fim - m.janela_inicio > make_interval(mins => v_modelo.janela_maxima_minutos)
         or privado.congelamento_da_mudanca(new.id) is not null then
        raise exception 'modelo inativo, janela acima do máximo ou em congelamento' using errcode = '23514';
      end if;
    end if;
  end if;

  -- RN-277: implementação e teste terminados para ir à revisão.
  if old.estado = 'em_implementacao' and new.estado = 'em_revisao'
     and privado.ctask_abertas(new.id, array['implementacao', 'teste']) > 0 then
    raise exception 'tarefas de implementação ou teste abertas' using errcode = '23514';
  end if;

  -- RN-278, RN-279, RN-269: fechar com resultado, lições, tudo terminado e,
  -- na emergencial, a revisão pós-implementação.
  if new.estado = 'fechada'
     and (m.resultado is null
          or (m.resultado <> 'sucesso' and char_length(coalesce(btrim(m.licoes), '')) < 30)
          or privado.ctask_abertas(new.id, null) > 0
          or (v_variante = 'emergencial' and m.revisao_pos_implementacao is null)) then
    raise exception 'mudança sem resultado, lições, revisão ou com tarefa aberta' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_avanco_mudanca() from public, anon, authenticated;
drop trigger if exists trg_tarefas_avanco_mudanca on public.tarefas;
create trigger trg_tarefas_avanco_mudanca before update of estado on public.tarefas
  for each row when (new.tipo = 'mudanca') execute function privado.conferir_avanco_mudanca();

-- RF-P17: a padrão agendada que muda de janela (reprogramar ou salvar)
-- confere de novo o modelo, o máximo, o congelamento e o conflito. Depois
-- do update, para ler a janela nova nas funções.
create or replace function privado.conferir_janela_padrao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_modelo record;
begin
  if new.tipo_mudanca <> 'padrao'
     or (new.janela_inicio, new.janela_fim) is not distinct from (old.janela_inicio, old.janela_fim)
     or not exists (select 1 from public.tarefas t where t.id = new.id and t.estado = 'agendada') then
    return null;
  end if;
  select x.situacao, x.janela_maxima_minutos into v_modelo from public.modelos_mudanca x where x.id = new.modelo_id;
  if v_modelo.situacao is distinct from 'ativo'
     or new.janela_fim - new.janela_inicio > make_interval(mins => v_modelo.janela_maxima_minutos)
     or privado.congelamento_da_mudanca(new.id) is not null then
    raise exception 'modelo inativo, janela acima do máximo ou em congelamento' using errcode = '23514';
  end if;
  if cardinality(privado.conflitos_mudanca(new.id)) > 0
     and char_length(coalesce(btrim(new.justificativa_conflito), '')) < 10 then
    raise exception 'mudança em conflito sem justificativa' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_janela_padrao() from public, anon, authenticated;
drop trigger if exists trg_mudancas_janela_padrao on public.mudancas;
create trigger trg_mudancas_janela_padrao after update of janela_inicio, janela_fim on public.mudancas
  for each row execute function privado.conferir_janela_padrao();

-- O serviço principal decide risco, aprovadores, conflito e congelamento:
-- da CHG, só muda no rascunho e na avaliação (fora a anonimização).
create or replace function privado.conferir_servico_mudanca() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.servico_id is distinct from old.servico_id and old.estado not in ('rascunho', 'avaliacao')
     and new.anonimizado_em is null then
    raise exception 'o serviço da mudança só muda no rascunho e na avaliação' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_servico_mudanca() from public, anon, authenticated;
drop trigger if exists trg_tarefas_servico_mudanca on public.tarefas;
create trigger trg_tarefas_servico_mudanca before update of servico_id on public.tarefas
  for each row when (new.tipo = 'mudanca') execute function privado.conferir_servico_mudanca();
