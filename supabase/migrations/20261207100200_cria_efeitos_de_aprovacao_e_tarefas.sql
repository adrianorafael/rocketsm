-- ---------------------------------------------------------------------
-- 20261207100200_cria_efeitos_de_aprovacao_e_tarefas.sql
-- Spec 0007: efeitos das decisões, avanço das etapas, cancelamento em
-- cascata e reabertura com calendário (RF-C12, RF-C13, RF-C15, RF-C17 a
-- RF-C19).
--
--   1. Gatilhos security definer, para valerem em todo caminho (app, chat,
--      agente, sistema): efeito da decisão de aprovação no nível e no RITM;
--      avanço das SCTASK e desfecho do RITM; RITM cancelado ou rejeitado
--      cancela o que está aberto abaixo dele; reabertura do RITM só até 5
--      dias úteis pelo calendário (PEND-027).
--   2. decidir_aprovacao (mesma assinatura) e decidir_aprovacao_pelo_chat
--      (mesma assinatura) com o escopo da delegação; rejeição pede motivo
--      de pelo menos 10 caracteres (RN-408).
--   3. Ações do solicitante e do aprovador, security definer no molde da
--      ADR 0029 (ADR 0032 proposta): criar delegação, minhas aprovações,
--      cancelar o próprio item, cancelar a própria REQ e informar que não
--      foi atendido.
--   4. contexto_de_acao (mesma assinatura) com dias_uteis_desde_termino.
--
-- R10: aditiva. Funções novas, gatilhos novos e três funções recriadas com a
-- mesma assinatura e o mesmo contrato, mais restritivo só na rejeição sem
-- motivo de 10 caracteres. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Efeito da decisão (RF-C12)
-- ---------------------------------------------------------------------
-- Resultado do nível: todos aprova com todas aprovadas e rejeita com uma
-- rejeição; qualquer_um aprova com uma e rejeita com todas rejeitadas.
-- Modos misturados e maioria: todos (desvio 8). Nulo: ainda indeciso.
create or replace function privado.resultado_do_nivel(p_tarefa_id bigint, p_conjunto smallint, p_nivel smallint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when bool_and(a.modo = 'qualquer_um') then
      case when count(*) filter (where a.estado = 'aprovada') > 0 then 'aprovado'
           when count(*) filter (where a.estado = 'pendente') = 0 and count(*) filter (where a.estado = 'rejeitada') > 0
             then 'rejeitado' end
    else
      case when count(*) filter (where a.estado = 'rejeitada') > 0 then 'rejeitado'
           when count(*) filter (where a.estado = 'pendente') = 0 and count(*) filter (where a.estado = 'aprovada') > 0
             then 'aprovado' end
  end
  from public.aprovacoes a
  where a.tarefa_id = p_tarefa_id and a.conjunto = p_conjunto and a.nivel = p_nivel and a.estado <> 'cancelada';
$$;
revoke execute on function privado.resultado_do_nivel(bigint, smallint, smallint) from public, anon, authenticated;

create or replace function privado.aplicar_decisao_aprovacao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ritm      record;
  v_resultado text;
  v_proximo   smallint;
  v_nome      text;
begin
  if old.estado <> 'pendente' or new.estado not in ('aprovada', 'rejeitada') then
    return null;
  end if;
  -- Trava o RITM antes de avaliar o nível: duas decisões simultâneas não
  -- avançam o mesmo nível duas vezes.
  select t.id, t.tipo, t.estado, coalesce(ir.fluxo, privado.fluxo_do_item(ir.item_catalogo_id)) as fluxo
    into v_ritm
    from public.tarefas t left join public.itens_requisicao ir on ir.id = t.id
   where t.id = new.tarefa_id
   for update of t;
  if v_ritm.tipo is distinct from 'item_requisicao' or v_ritm.estado <> 'aguardando_aprovacao' then
    return null;
  end if;
  v_resultado := privado.resultado_do_nivel(new.tarefa_id, new.conjunto, new.nivel);
  if v_resultado is null then
    return null;
  end if;
  update public.aprovacoes
     set estado = 'cancelada', decidido_em = now(), observacao = 'Decisão do nível já tomada'
   where tarefa_id = new.tarefa_id and conjunto = new.conjunto and nivel = new.nivel and estado = 'pendente';
  if v_resultado = 'aprovado' then
    select min((n ->> 'nivel')::smallint) into v_proximo
      from jsonb_array_elements(coalesce(v_ritm.fluxo -> 'niveis', '[]'::jsonb)) n
     where (n ->> 'nivel')::smallint > new.nivel;
    if v_proximo is not null and privado.criar_aprovacoes_nivel(new.tarefa_id, v_proximo) > 0 then
      return null;
    end if;
    update public.tarefas set estado = 'aberto' where id = new.tarefa_id;
    perform privado.criar_tarefas_item(new.tarefa_id);
  else
    select p.nome into v_nome from public.perfis p where p.id = new.aprovador_id;
    update public.tarefas set estado = 'rejeitado' where id = new.tarefa_id;
    -- RN-105: o solicitante vê quem rejeitou e por quê.
    insert into public.notas_publicas (tarefa_id, autor_id, origem, corpo)
    values (new.tarefa_id, null, 'sistema',
            left('Seu pedido foi rejeitado por ' || coalesce(v_nome, 'aprovador') || ': '
                 || coalesce(nullif(btrim(new.comentario), ''), 'sem motivo informado'), 20000));
  end if;
  return null;
end;
$$;
revoke execute on function privado.aplicar_decisao_aprovacao() from public, anon, authenticated;
create or replace trigger trg_aprovacoes_efeito after update of estado on public.aprovacoes
  for each row execute function privado.aplicar_decisao_aprovacao();

-- ---------------------------------------------------------------------
-- 2. Avanço das SCTASK e desfecho do RITM (RF-C15)
-- ---------------------------------------------------------------------
create or replace function privado.avancar_item_requisicao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ritm    record;
  v_ordem   smallint;
  v_obrig   boolean;
  v_min     smallint;
  v_abertas integer;
begin
  if new.tipo <> 'tarefa_catalogo' or new.estado is not distinct from old.estado then
    return null;
  end if;
  select t.id, t.estado into v_ritm from public.tarefas t
   where t.id = new.pai_id and t.tipo = 'item_requisicao' for update;
  if not found or privado.estado_terminal('item_requisicao', v_ritm.estado) or v_ritm.estado = 'aguardando_aprovacao' then
    return null;
  end if;
  select tc.ordem, tc.obrigatoria into v_ordem, v_obrig from public.tarefas_catalogo tc where tc.id = new.id;
  -- RN-108: a primeira SCTASK em atendimento leva o RITM junto.
  if new.estado = 'em_atendimento' and v_ritm.estado = 'aberto' then
    update public.tarefas set estado = 'em_atendimento' where id = v_ritm.id;
  end if;
  -- RN-112: obrigatória não concluída cancela as pendentes seguintes.
  if new.estado = 'nao_concluida' and v_obrig then
    update public.tarefas s
       set estado = 'cancelada', observacao_cancelamento = 'Etapa anterior não concluída: ' || new.numero
      from public.tarefas_catalogo tc
     where tc.id = s.id and s.pai_id = v_ritm.id and s.estado = 'pendente' and tc.ordem > v_ordem;
  end if;
  -- RN-109: abre a próxima etapa quando as obrigatórias anteriores terminaram
  -- sem não concluída.
  select min(tc.ordem) into v_min
    from public.tarefas s join public.tarefas_catalogo tc on tc.id = s.id
   where s.pai_id = v_ritm.id and s.estado = 'pendente';
  if v_min is not null and not exists (
       select 1 from public.tarefas s join public.tarefas_catalogo tc on tc.id = s.id
        where s.pai_id = v_ritm.id and tc.ordem < v_min and tc.obrigatoria
          and (s.estado = 'nao_concluida' or not privado.estado_terminal(s.tipo, s.estado))) then
    update public.tarefas s set estado = 'aberta'
      from public.tarefas_catalogo tc
     where tc.id = s.id and s.pai_id = v_ritm.id and s.estado = 'pendente' and tc.ordem = v_min;
  end if;
  -- RN-111, RN-113: com todas terminais, o desfecho do RITM. Relê o RITM:
  -- uma atualização acima pode já ter decidido.
  select t.estado into v_ritm.estado from public.tarefas t where t.id = v_ritm.id;
  if privado.estado_terminal('item_requisicao', v_ritm.estado) then
    return null;
  end if;
  select count(*) filter (where not privado.estado_terminal(s.tipo, s.estado)) into v_abertas
    from public.tarefas s where s.pai_id = v_ritm.id and s.tipo = 'tarefa_catalogo';
  if v_abertas > 0 then
    return null;
  end if;
  if exists (select 1 from public.tarefas s join public.tarefas_catalogo tc on tc.id = s.id
              where s.pai_id = v_ritm.id and tc.obrigatoria and s.estado = 'nao_concluida') then
    update public.tarefas set estado = 'nao_concluido' where id = v_ritm.id;
  elsif exists (select 1 from public.tarefas s where s.pai_id = v_ritm.id and s.tipo = 'tarefa_catalogo'
                   and s.estado = 'concluida') then
    update public.tarefas set estado = 'concluido' where id = v_ritm.id;
    insert into public.notas_publicas (tarefa_id, autor_id, origem, corpo)
    values (v_ritm.id, null, 'sistema', 'Seu pedido foi atendido.');
  end if;
  return null;
end;
$$;
revoke execute on function privado.avancar_item_requisicao() from public, anon, authenticated;
create or replace trigger trg_tarefas_catalogo_avanco after update of estado on public.tarefas
  for each row when (new.tipo = 'tarefa_catalogo')
  execute function privado.avancar_item_requisicao();

-- ---------------------------------------------------------------------
-- 3. RITM cancelado ou rejeitado (RF-C17)
-- ---------------------------------------------------------------------
create or replace function privado.encerrar_abaixo_do_item() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado is not distinct from old.estado then
    return null;
  end if;
  update public.tarefas s
     set estado = 'cancelada', motivo_espera = null,
         observacao_cancelamento = case when new.estado = 'rejeitado' then 'Item rejeitado' else 'Item cancelado' end
   where s.pai_id = new.id and s.tipo = 'tarefa_catalogo' and not privado.estado_terminal(s.tipo, s.estado);
  update public.aprovacoes
     set estado = 'cancelada', decidido_em = now(),
         observacao = case when new.estado = 'rejeitado' then 'Item rejeitado' else 'Item cancelado' end
   where tarefa_id = new.id and estado = 'pendente';
  return null;
end;
$$;
revoke execute on function privado.encerrar_abaixo_do_item() from public, anon, authenticated;
create or replace trigger trg_itens_requisicao_encerrado after update of estado on public.tarefas
  for each row when (new.tipo = 'item_requisicao' and new.estado in ('cancelado', 'rejeitado'))
  execute function privado.encerrar_abaixo_do_item();

-- ---------------------------------------------------------------------
-- 4. Reabertura do RITM pelo calendário (RF-C18, RF-C19, PEND-027)
-- ---------------------------------------------------------------------
-- Vale para o agente e para o solicitante: a aresta de reabertura só passa
-- até 5 dias úteis depois do término (RN-012, RN-122).
create or replace function privado.conferir_prazo_reabertura() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.fechado_em is not null
     and privado.dias_uteis_entre(privado.calendario_do_registro(old.id), old.fechado_em, now()) > 5 then
    raise exception 'prazo de reabertura esgotado' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_prazo_reabertura() from public, anon, authenticated;
create or replace trigger trg_itens_requisicao_reabertura before update of estado on public.tarefas
  for each row when (new.tipo = 'item_requisicao' and old.estado in ('concluido', 'nao_concluido')
                     and new.estado = 'em_atendimento')
  execute function privado.conferir_prazo_reabertura();

-- ---------------------------------------------------------------------
-- 5. Delegação e decisão (RF-C12, RF-C13)
-- ---------------------------------------------------------------------
-- A delegação vigente do titular para o delegado cobre a APR (RN-419,
-- RN-422): escopo (todas, requisições, mudanças ou lista de itens) e, sem
-- inclui_pendentes, só as APR criadas depois do início.
create or replace function privado.delegacao_cobre(p_delegado uuid, p_titular uuid, p_aprovacao_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_delegado is not null and exists (
    select 1 from public.delegacoes d
      join public.aprovacoes a on a.id = p_aprovacao_id
      join public.tarefas t on t.id = a.tarefa_id
     where d.delegado_id = p_delegado and d.delegante_id = p_titular
       and now() between d.inicio_em and d.fim_em
       and (d.inclui_pendentes or a.criado_em >= d.inicio_em)
       and ( d.escopo = 'aprovacoes'
          or (d.escopo = 'requisicoes' and t.tipo = 'item_requisicao')
          or (d.escopo = 'mudancas' and t.tipo = 'mudanca')
          or (d.escopo = 'itens' and exists (select 1 from public.itens_requisicao ir
                                              where ir.id = t.id and ir.item_catalogo_id = any (d.itens_catalogo_ids)))));
$$;
revoke execute on function privado.delegacao_cobre(uuid, uuid, bigint) from public, anon, authenticated;

create or replace function public.decidir_aprovacao(p_aprovacao_id bigint, p_decisao text, p_comentario text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_aprovador uuid;
  v_tarefa bigint;
  v_justificativa boolean;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_decisao not in ('aprovada', 'rejeitada') then
    raise exception 'decisão inválida' using errcode = '22023';
  end if;
  -- RN-408: rejeição com motivo de pelo menos 10 caracteres.
  if p_decisao = 'rejeitada' and char_length(coalesce(btrim(p_comentario), '')) < 10 then
    raise exception 'rejeição exige motivo de pelo menos 10 caracteres' using errcode = '22023';
  end if;
  select a.aprovador_id, a.tarefa_id, a.exige_justificativa into v_aprovador, v_tarefa, v_justificativa
    from public.aprovacoes a
   where a.id = p_aprovacao_id and a.estado = 'pendente'
     and (a.aprovador_id = v_uid or privado.delegacao_cobre(v_uid, a.aprovador_id, a.id))
     -- Só o nível corrente do conjunto decide (série, RN-401).
     and not exists (select 1 from public.aprovacoes b
                      where b.tarefa_id = a.tarefa_id and b.conjunto = a.conjunto
                        and b.nivel < a.nivel and b.estado = 'pendente')
   for update;
  if not found then
    -- Mesmo erro para "não existe", "não é sua", "já decidida" e "nível futuro".
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415 e RN-420 (REV-002): quem decide e o titular nunca são solicitante
  -- nem beneficiário do registro. Mesmo erro, para não revelar nada.
  if privado.envolvido_no_registro(v_tarefa, v_uid) or privado.envolvido_no_registro(v_tarefa, v_aprovador) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- REV-029, RN-666: perfil do lote em instalação mista só decide APR de
  -- registro do lote (a função lê sem RLS).
  if privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_tarefa) then
    raise exception 'aprovação fora do lote de demonstração' using errcode = '42501';
  end if;
  if v_justificativa and coalesce(btrim(p_comentario), '') = '' then
    raise exception 'esta aprovação exige justificativa' using errcode = '22023';
  end if;
  update public.aprovacoes
     set estado = p_decisao, comentario = left(btrim(p_comentario), 2000), decidido_em = now(),
         canal_decisao = 'app',
         delegado_de_id = case when v_aprovador <> v_uid then v_aprovador end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
end;
$$;
revoke execute on function public.decidir_aprovacao(bigint, text, text) from public, anon;
grant execute on function public.decidir_aprovacao(bigint, text, text) to authenticated;

-- Pelo chat (esboço da Fase 2, 20261205120800): o mesmo escopo de delegação.
create or replace function public.decidir_aprovacao_pelo_chat(p_aprovacao_id bigint, p_workspace text,
                                                              p_slack_user_id text, p_decisao text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior  text;
  v_uid       uuid;
  v_a         record;
begin
  v_anterior := privado.chat_preparar(p_workspace, p_slack_user_id);
  v_uid := auth.uid();
  if p_decisao <> 'aprovada' then
    raise exception 'pelo chat só se aprova; rejeição exige comentário no app' using errcode = '22023';
  end if;
  select a.*, t.tipo as tipo_tarefa into v_a
    from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
   where a.id = p_aprovacao_id
     and (a.aprovador_id = v_uid or privado.delegacao_cobre(v_uid, a.aprovador_id, a.id))
   for update of a;
  if not found then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  if v_a.estado <> 'pendente' then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_decidida', 'numero', v_a.numero, 'estado', v_a.estado,
                              'decidido_em', v_a.decidido_em);
  end if;
  if exists (select 1 from public.aprovacoes b
              where b.tarefa_id = v_a.tarefa_id and b.conjunto = v_a.conjunto
                and b.nivel < v_a.nivel and b.estado = 'pendente') then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415, RN-420 (REV-002): nem o decisor nem o titular podem ser
  -- solicitante ou beneficiário do registro.
  if privado.envolvido_no_registro(v_a.tarefa_id, v_uid)
     or privado.envolvido_no_registro(v_a.tarefa_id, v_a.aprovador_id)
     -- REV-029: perfil do lote em instalação mista só decide APR do lote.
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_a.tarefa_id)) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-426, RN-591: exige justificativa ou mudança emergencial, só pelo app.
  if v_a.exige_justificativa then
    raise exception 'aprovação que exige justificativa só pelo app' using errcode = '42501';
  end if;
  if v_a.tipo_tarefa = 'mudanca'
     and exists (select 1 from public.mudancas m where m.id = v_a.tarefa_id and m.tipo_mudanca = 'emergencial') then
    raise exception 'aprovação de mudança emergencial só pelo app' using errcode = '42501';
  end if;
  update public.aprovacoes
     set estado = 'aprovada', decidido_em = now(), canal_decisao = 'slack',
         delegado_de_id = case when v_a.aprovador_id <> v_uid then v_a.aprovador_id end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
  perform privado.chat_encerrar(v_anterior);
  return jsonb_build_object('resultado', 'aprovada', 'numero', v_a.numero);
end;
$$;
revoke execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) to feedsm_integracao;

-- Criar delegação (RN-418 a RN-422): pelo próprio delegante, para pessoa
-- ativa, não para si, até 90 dias, fim no futuro. delegacoes não tem
-- política de escrita: só esta função grava.
create or replace function public.criar_delegacao(
  p_delegado_id uuid, p_inicio timestamptz, p_fim timestamptz, p_escopo text default 'aprovacoes',
  p_itens bigint[] default null, p_inclui_pendentes boolean default true, p_motivo text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  bigint;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_delegado_id is null or p_delegado_id = v_uid
     or not exists (select 1 from public.perfis p where p.id = p_delegado_id and p.ativo and p.anonimizado_em is null) then
    raise exception 'delegado inválido' using errcode = '22023';
  end if;
  if p_inicio is null or p_fim is null or p_fim <= p_inicio or p_fim <= now()
     or p_fim - p_inicio > interval '90 days' then
    raise exception 'período inválido' using errcode = '22023';
  end if;
  if p_escopo is null or p_escopo not in ('aprovacoes', 'requisicoes', 'mudancas', 'itens')
     or ((p_escopo = 'itens') <> (p_itens is not null and cardinality(p_itens) > 0))
     or char_length(p_motivo) > 300 then
    raise exception 'escopo inválido' using errcode = '22023';
  end if;
  if privado.perfil_demo_isolado()
     and not exists (select 1 from public.perfis p where p.id = p_delegado_id and p.lote_demo_id is not null) then
    raise exception 'delegação fora do lote de demonstração' using errcode = '42501';
  end if;
  insert into public.delegacoes (delegante_id, delegado_id, escopo, inicio_em, fim_em, motivo, itens_catalogo_ids,
                                 inclui_pendentes)
  values (v_uid, p_delegado_id, p_escopo, p_inicio, p_fim, nullif(btrim(p_motivo), ''),
          case when p_escopo = 'itens' then p_itens end, coalesce(p_inclui_pendentes, true))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.criar_delegacao(uuid, timestamptz, timestamptz, text, bigint[], boolean, text)
  from public, anon;
grant execute on function public.criar_delegacao(uuid, timestamptz, timestamptz, text, bigint[], boolean, text)
  to authenticated;

-- Minhas aprovações (RF-C13): as próprias e as delegadas dentro do escopo,
-- pendentes e do nível corrente, sem registro em que a pessoa é solicitante
-- ou beneficiária (RN-420).
create or replace function public.minhas_aprovacoes() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id, 'numero', a.numero, 'registro', t.numero, 'titulo', t.titulo, 'tipo', t.tipo,
             'nivel', a.nivel, 'prazo_em', a.prazo_em, 'exige_justificativa', a.exige_justificativa,
             'titular', case when a.aprovador_id <> v_uid then (select p.nome from public.perfis p where p.id = a.aprovador_id) end)
           order by a.prazo_em nulls last, a.id)
      from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
     where a.estado = 'pendente'
       and (a.aprovador_id = v_uid or privado.delegacao_cobre(v_uid, a.aprovador_id, a.id))
       and not exists (select 1 from public.aprovacoes b
                        where b.tarefa_id = a.tarefa_id and b.conjunto = a.conjunto
                          and b.nivel < a.nivel and b.estado = 'pendente')
       and not privado.envolvido_no_registro(a.tarefa_id, v_uid)
       and not (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(a.tarefa_id))), '[]'::jsonb);
end;
$$;
revoke execute on function public.minhas_aprovacoes() from public, anon;
grant execute on function public.minhas_aprovacoes() to authenticated;

-- ---------------------------------------------------------------------
-- 6. Ações do solicitante (RF-C17, RF-C18)
-- ---------------------------------------------------------------------
-- O RITM que o solicitante ainda cancela sozinho (RN-118, RN-119):
-- aguardando aprovação, ou aberto sem SCTASK em atendimento ou em espera.
create or replace function privado.solicitante_cancela_item(p_ritm_id bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.tarefas t where t.id = p_ritm_id and t.tipo = 'item_requisicao'
                   and (t.estado = 'aguardando_aprovacao'
                        or (t.estado = 'aberto'
                            and not exists (select 1 from public.tarefas s
                                             where s.pai_id = t.id and s.tipo = 'tarefa_catalogo'
                                               and s.estado in ('em_atendimento', 'em_espera')))));
$$;
revoke execute on function privado.solicitante_cancela_item(bigint) from public, anon, authenticated;

create or replace function public.cancelar_meu_item(
  p_tarefa_id bigint, p_versao integer, p_motivo_id bigint, p_observacao text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.solicitante_id into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'item_requisicao' or v.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(p_tarefa_id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_tarefa_id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if not privado.solicitante_cancela_item(p_tarefa_id) then
    raise exception 'o item não pode mais ser cancelado pelo solicitante' using errcode = '23514';
  end if;
  if not privado.motivo_cancelamento_valido(p_motivo_id, 'item_requisicao', 'solicitante', p_observacao) then
    raise exception 'motivo de cancelamento inválido' using errcode = '22023';
  end if;
  update public.tarefas
     set estado = 'cancelado', motivo_espera = null, motivo_cancelamento_id = p_motivo_id,
         observacao_cancelamento = nullif(btrim(p_observacao), '')
   where id = p_tarefa_id;
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'cancelado', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.cancelar_meu_item(bigint, integer, bigint, text, uuid) from public, anon;
grant execute on function public.cancelar_meu_item(bigint, integer, bigint, text, uuid) to authenticated;

-- Cancelar a REQ inteira (RF-060, RN-120, RN-121): cancela os RITM que o
-- solicitante ainda cancela sozinho e deixa "Pedido de cancelamento" como
-- nota pública nos demais. A REQ muda pela derivação.
create or replace function public.cancelar_minha_requisicao(
  p_requisicao_id bigint, p_motivo_id bigint, p_observacao text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v           record;
  r           record;
  v_motivo    text;
  v_cancelados jsonb := '[]'::jsonb;
  v_pedidos   jsonb := '[]'::jsonb;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.tipo, t.estado, t.solicitante_id, t.numero into v from public.tarefas t where t.id = p_requisicao_id for update;
  if not found or v.tipo <> 'requisicao' or v.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(p_requisicao_id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_requisicao_id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.estado <> 'aberta' then
    raise exception 'o pedido já foi encerrado' using errcode = '23514';
  end if;
  if not privado.motivo_cancelamento_valido(p_motivo_id, 'requisicao', 'solicitante', p_observacao) then
    raise exception 'motivo de cancelamento inválido' using errcode = '22023';
  end if;
  select m.rotulo into v_motivo from public.motivos_cancelamento m where m.id = p_motivo_id;
  for r in
    select t.id, t.numero, t.estado from public.tarefas t
     where t.pai_id = p_requisicao_id and t.tipo = 'item_requisicao'
       and not privado.estado_terminal(t.tipo, t.estado)
     order by t.id
     for update
  loop
    if privado.solicitante_cancela_item(r.id) then
      update public.tarefas
         set estado = 'cancelado', motivo_espera = null,
             observacao_cancelamento = left('Cancelado com o pedido ' || v.numero || ': ' || v_motivo
                                            || coalesce(' (' || nullif(btrim(p_observacao), '') || ')', ''), 1000)
       where id = r.id;
      v_cancelados := v_cancelados || to_jsonb(r.numero);
    else
      insert into public.notas_publicas (tarefa_id, autor_id, corpo)
      values (r.id, v_uid, left('Pedido de cancelamento: ' || v_motivo
                                || coalesce('. ' || nullif(btrim(p_observacao), ''), ''), 20000));
      v_pedidos := v_pedidos || to_jsonb(r.numero);
    end if;
  end loop;
  update public.tarefas set motivo_cancelamento_id = p_motivo_id,
         observacao_cancelamento = nullif(btrim(p_observacao), '')
   where id = p_requisicao_id;
  return jsonb_build_object('requisicao', v.numero, 'cancelados', v_cancelados, 'pedidos', v_pedidos,
                            'estado', (select t.estado from public.tarefas t where t.id = p_requisicao_id));
end;
$$;
revoke execute on function public.cancelar_minha_requisicao(bigint, bigint, text, uuid) from public, anon;
grant execute on function public.cancelar_minha_requisicao(bigint, bigint, text, uuid) to authenticated;

-- Informar que não foi atendido (RF-069, RN-012, RN-122): solicitante ou
-- beneficiário do RITM concluído; o prazo é do gatilho de reabertura.
create or replace function public.informar_nao_atendido(
  p_tarefa_id bigint, p_versao integer, p_motivo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'item_requisicao' or not privado.envolvido_no_registro(p_tarefa_id, v_uid)
     or not privado.pode_ver_tarefa(p_tarefa_id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_tarefa_id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado <> 'concluido' then
    raise exception 'o item não está concluído' using errcode = '23514';
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) not between 10 and 2000 then
    raise exception 'motivo obrigatório' using errcode = '22023';
  end if;
  update public.tarefas set estado = 'em_atendimento', responsavel_id = null where id = p_tarefa_id;
  insert into public.notas_publicas (tarefa_id, autor_id, corpo)
  values (p_tarefa_id, v_uid, 'Não fui atendido: ' || btrim(p_motivo));
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'em_atendimento', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.informar_nao_atendido(bigint, integer, text, uuid) from public, anon;
grant execute on function public.informar_nao_atendido(bigint, integer, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 7. contexto_de_acao com os dias úteis desde o término (RF-C19)
-- ---------------------------------------------------------------------
create or replace function public.contexto_de_acao(p_tarefa_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  t         record;
  v_interno boolean;
  v_pai     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or p_tarefa_id is null or not privado.pode_ver_tarefa(p_tarefa_id) then
    return null;
  end if;
  select x.* into t from public.tarefas x where x.id = p_tarefa_id;
  v_interno := privado.pode_ler_interno(t.id);
  select p.tipo, p.estado into v_pai from public.tarefas p where p.id = t.pai_id;
  return jsonb_build_object(
    'id', t.id,
    'numero', t.numero,
    'tipo', t.tipo,
    'estado', t.estado,
    'versao', t.versao,
    'motivo_espera', t.motivo_espera,
    'variante', privado.variante_mudanca(t.id),
    'pai_id', t.pai_id,
    'pai_tipo', v_pai.tipo,
    'pai_terminal', case when t.pai_id is null then null else privado.estado_terminal(v_pai.tipo, v_pai.estado) end,
    'lote_demo_id', t.lote_demo_id,
    'categoria_preenchida', t.categoria_id is not null,
    'termino_em', t.fechado_em,
    'dias_uteis_desde_termino', case when t.fechado_em is not null then
        privado.dias_uteis_entre(privado.calendario_do_registro(t.id), t.fechado_em, now()) end,
    'eh_solicitante', t.solicitante_id = v_uid,
    'eh_beneficiario', exists (select 1 from public.itens_requisicao i where i.id = t.id and i.beneficiario_id = v_uid),
    'pode_atender', privado.eh_atendente() and privado.pode_atender_tarefa(t.id),
    'coordena', t.grupo_atribuido_id is not null and privado.coordena_grupo(t.grupo_atribuido_id),
    'gestor_de_mudancas', privado.tem_papel('gestor_de_mudancas'),
    'eh_responsavel', t.responsavel_id = v_uid,
    'pode_ler_interno', v_interno,
    'pode_escrever_interno', privado.pode_escrever_interno(t.id),
    'grupo_atribuido_id', case when v_interno then t.grupo_atribuido_id end,
    'responsavel_id', case when v_interno then t.responsavel_id end,
    'filhas_abertas', case when v_interno then (
        select count(*) from public.tarefas f
         where f.pai_id = t.id
           and f.tipo in ('tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca', 'tarefa_catalogo')
           and not privado.estado_terminal(f.tipo, f.estado)) end,
    'incidente_grave', case when v_interno then (select i.incidente_grave from public.incidentes i where i.id = t.id) end,
    'tem_problema_vinculado', case when v_interno then exists (
        select 1 from public.vinculos_tarefas v join public.tarefas d on d.id = v.destino_id
         where v.origem_id = t.id and v.tipo = 'causado_por' and d.tipo = 'problema') end,
    'vinculo_pai_id', case when v_interno then (
        select v.origem_id from public.vinculos_tarefas v where v.destino_id = t.id and v.tipo = 'pai_filho' limit 1) end,
    'tem_filhos_por_vinculo', case when v_interno then exists (
        select 1 from public.vinculos_tarefas v where v.origem_id = t.id and v.tipo = 'pai_filho') end,
    'duplicado_de_id', case when v_interno then (
        select v.destino_id from public.vinculos_tarefas v where v.origem_id = t.id and v.tipo = 'duplicado_de' limit 1) end
  );
end;
$$;
revoke execute on function public.contexto_de_acao(bigint) from public, anon;
grant execute on function public.contexto_de_acao(bigint) to authenticated;
