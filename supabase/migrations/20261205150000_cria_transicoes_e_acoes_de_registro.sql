-- ---------------------------------------------------------------------
-- 20261205150000_cria_transicoes_e_acoes_de_registro.sql
-- Spec 0004, núcleo de registros no servidor (RF-N05, RF-N06, RF-N07 a
-- RF-N15).
--
--   1. public.transicoes_estado: o grafo de estados por tipo, semente igual
--      a lib/dominio/registros/maquina.ts (tests/unit/registros-paridade.test.ts
--      confere linha a linha). Tabela nova com RLS e políticas neste arquivo.
--   2. Gatilhos em tarefas e aprovacoes: recusam transição fora do grafo e
--      inserção fora do estado inicial (23514), para todo papel, inclusive
--      o dono; gravam resolvido_em, fechado_em, reaberturas e reatribuicoes.
--   3. Gatilhos de evento de atividade (ADR 0009, ADR 0020): criado,
--      estado_alterado, atribuido, nota_publica, nota_privada e vinculo, na
--      mesma transação da mudança. A rotina de SLA passa a usar o mesmo
--      caminho para a atribuição ao coordenador (sem evento duplicado).
--   4. Regras de vínculo no banco (RN-020, RN-024, RN-025, RN-027).
--   5. RPCs dos casos de uso: security invoker (gravam como a pessoa, sob a
--      RLS e os grants por coluna), salvo as duas do solicitante (desvio 1 da
--      spec) e a leitura public.contexto_de_acao.
--
-- R10: aditiva. Uma tabela nova, funções e gatilhos novos, uma política nova
-- (tarefas_mudanca_insert), dois grants de coluna e privado.registrar_violacao_sla
-- substituída com a MESMA assinatura. Nada apagado nem renomeado.
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Grafo de estados
-- ---------------------------------------------------------------------
-- `de` nulo é o estado em que o registro nasce; `variante` só na mudança
-- (padrao, normal, emergencial). `reabertura` marca a saída de estado
-- terminal ou resolvido que soma 1 em tarefas.reaberturas (RN-012).
create table if not exists public.transicoes_estado (
  id          bigint  generated always as identity primary key,
  tipo        text    not null check (tipo in ('requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente',
                                               'tarefa_incidente', 'problema', 'tarefa_problema', 'mudanca',
                                               'tarefa_mudanca', 'aprovacao')),
  variante    text    check (variante in ('padrao', 'normal', 'emergencial')),
  de          text    check (char_length(de) between 1 and 40),
  para        text    not null check (char_length(para) between 1 and 40),
  reabertura  boolean not null default false,
  constraint ck_transicoes_variante check ((tipo = 'mudanca') = (variante is not null)),
  constraint ck_transicoes_laco check (de is distinct from para),
  constraint uq_transicoes_estado unique nulls not distinct (tipo, variante, de, para)
);
alter table public.transicoes_estado enable row level security;
revoke all on public.transicoes_estado from public, anon, authenticated;
grant select on public.transicoes_estado to authenticated;
drop policy if exists transicoes_estado_select_logado on public.transicoes_estado;
create policy transicoes_estado_select_logado on public.transicoes_estado
  for select to authenticated using ((select privado.usuario_ativo()));
drop policy if exists transicoes_estado_mfa on public.transicoes_estado;
create policy transicoes_estado_mfa on public.transicoes_estado
  as restrictive for all to authenticated using ((select privado.mfa_satisfeito()));
-- Sem política de escrita: o grafo muda só por migração, junto com o domínio.

insert into public.transicoes_estado (tipo, variante, de, para, reabertura) values
  -- requisicao
  ('requisicao', null, null, 'aberta', false),
  ('requisicao', null, 'aberta', 'concluida', false),
  ('requisicao', null, 'aberta', 'cancelada', false),
  ('requisicao', null, 'concluida', 'aberta', false),
  -- item_requisicao
  ('item_requisicao', null, null, 'aguardando_aprovacao', false),
  ('item_requisicao', null, null, 'aberto', false),
  ('item_requisicao', null, 'aguardando_aprovacao', 'aberto', false),
  ('item_requisicao', null, 'aguardando_aprovacao', 'rejeitado', false),
  ('item_requisicao', null, 'aguardando_aprovacao', 'cancelado', false),
  ('item_requisicao', null, 'aberto', 'em_atendimento', false),
  ('item_requisicao', null, 'aberto', 'em_espera', false),
  ('item_requisicao', null, 'em_atendimento', 'em_espera', false),
  ('item_requisicao', null, 'em_espera', 'em_atendimento', false),
  ('item_requisicao', null, 'aberto', 'concluido', false),
  ('item_requisicao', null, 'em_atendimento', 'concluido', false),
  ('item_requisicao', null, 'em_espera', 'concluido', false),
  ('item_requisicao', null, 'aberto', 'nao_concluido', false),
  ('item_requisicao', null, 'em_atendimento', 'nao_concluido', false),
  ('item_requisicao', null, 'em_espera', 'nao_concluido', false),
  ('item_requisicao', null, 'aberto', 'cancelado', false),
  ('item_requisicao', null, 'em_atendimento', 'cancelado', false),
  ('item_requisicao', null, 'em_espera', 'cancelado', false),
  ('item_requisicao', null, 'concluido', 'em_atendimento', true),
  ('item_requisicao', null, 'nao_concluido', 'em_atendimento', true),
  -- tarefa_catalogo
  ('tarefa_catalogo', null, null, 'pendente', false),
  ('tarefa_catalogo', null, 'pendente', 'aberta', false),
  ('tarefa_catalogo', null, 'pendente', 'cancelada', false),
  ('tarefa_catalogo', null, null, 'aberta', false),
  ('tarefa_catalogo', null, 'aberta', 'em_atendimento', false),
  ('tarefa_catalogo', null, 'em_atendimento', 'em_espera', false),
  ('tarefa_catalogo', null, 'em_espera', 'em_atendimento', false),
  ('tarefa_catalogo', null, 'aberta', 'concluida', false),
  ('tarefa_catalogo', null, 'em_atendimento', 'concluida', false),
  ('tarefa_catalogo', null, 'em_espera', 'concluida', false),
  ('tarefa_catalogo', null, 'aberta', 'nao_concluida', false),
  ('tarefa_catalogo', null, 'em_atendimento', 'nao_concluida', false),
  ('tarefa_catalogo', null, 'em_espera', 'nao_concluida', false),
  ('tarefa_catalogo', null, 'aberta', 'cancelada', false),
  ('tarefa_catalogo', null, 'em_atendimento', 'cancelada', false),
  ('tarefa_catalogo', null, 'em_espera', 'cancelada', false),
  ('tarefa_catalogo', null, 'concluida', 'em_atendimento', true),
  ('tarefa_catalogo', null, 'nao_concluida', 'em_atendimento', true),
  -- incidente
  ('incidente', null, null, 'novo', false),
  ('incidente', null, 'novo', 'em_atendimento', false),
  ('incidente', null, 'novo', 'em_espera', false),
  ('incidente', null, 'em_atendimento', 'em_espera', false),
  ('incidente', null, 'em_espera', 'em_atendimento', false),
  ('incidente', null, 'novo', 'resolvido', false),
  ('incidente', null, 'em_atendimento', 'resolvido', false),
  ('incidente', null, 'em_espera', 'resolvido', false),
  ('incidente', null, 'resolvido', 'em_atendimento', true),
  ('incidente', null, 'resolvido', 'fechado', false),
  ('incidente', null, 'novo', 'fechado', false),
  ('incidente', null, 'em_atendimento', 'fechado', false),
  ('incidente', null, 'em_espera', 'fechado', false),
  ('incidente', null, 'novo', 'cancelado', false),
  ('incidente', null, 'em_atendimento', 'cancelado', false),
  ('incidente', null, 'em_espera', 'cancelado', false),
  -- tarefa_incidente
  ('tarefa_incidente', null, null, 'aberta', false),
  ('tarefa_incidente', null, 'aberta', 'em_atendimento', false),
  ('tarefa_incidente', null, 'em_atendimento', 'em_espera', false),
  ('tarefa_incidente', null, 'em_espera', 'em_atendimento', false),
  ('tarefa_incidente', null, 'aberta', 'concluida', false),
  ('tarefa_incidente', null, 'em_atendimento', 'concluida', false),
  ('tarefa_incidente', null, 'em_espera', 'concluida', false),
  ('tarefa_incidente', null, 'aberta', 'nao_concluida', false),
  ('tarefa_incidente', null, 'em_atendimento', 'nao_concluida', false),
  ('tarefa_incidente', null, 'em_espera', 'nao_concluida', false),
  ('tarefa_incidente', null, 'aberta', 'cancelada', false),
  ('tarefa_incidente', null, 'em_atendimento', 'cancelada', false),
  ('tarefa_incidente', null, 'em_espera', 'cancelada', false),
  ('tarefa_incidente', null, 'concluida', 'em_atendimento', true),
  ('tarefa_incidente', null, 'nao_concluida', 'em_atendimento', true),
  -- problema
  ('problema', null, null, 'novo', false),
  ('problema', null, 'novo', 'em_analise', false),
  ('problema', null, 'em_analise', 'causa_identificada', false),
  ('problema', null, 'causa_identificada', 'em_analise', false),
  ('problema', null, 'causa_identificada', 'erro_conhecido', false),
  ('problema', null, 'causa_identificada', 'resolvido', false),
  ('problema', null, 'erro_conhecido', 'resolvido', false),
  ('problema', null, 'resolvido', 'em_analise', true),
  ('problema', null, 'resolvido', 'fechado', false),
  ('problema', null, 'novo', 'cancelado', false),
  ('problema', null, 'em_analise', 'cancelado', false),
  ('problema', null, 'causa_identificada', 'cancelado', false),
  ('problema', null, 'erro_conhecido', 'cancelado', false),
  ('problema', null, 'novo', 'fechado', false),
  ('problema', null, 'em_analise', 'fechado', false),
  ('problema', null, 'causa_identificada', 'fechado', false),
  ('problema', null, 'erro_conhecido', 'fechado', false),
  -- tarefa_problema
  ('tarefa_problema', null, null, 'aberta', false),
  ('tarefa_problema', null, 'aberta', 'em_atendimento', false),
  ('tarefa_problema', null, 'em_atendimento', 'em_espera', false),
  ('tarefa_problema', null, 'em_espera', 'em_atendimento', false),
  ('tarefa_problema', null, 'aberta', 'concluida', false),
  ('tarefa_problema', null, 'em_atendimento', 'concluida', false),
  ('tarefa_problema', null, 'em_espera', 'concluida', false),
  ('tarefa_problema', null, 'aberta', 'nao_concluida', false),
  ('tarefa_problema', null, 'em_atendimento', 'nao_concluida', false),
  ('tarefa_problema', null, 'em_espera', 'nao_concluida', false),
  ('tarefa_problema', null, 'aberta', 'cancelada', false),
  ('tarefa_problema', null, 'em_atendimento', 'cancelada', false),
  ('tarefa_problema', null, 'em_espera', 'cancelada', false),
  ('tarefa_problema', null, 'concluida', 'em_atendimento', true),
  ('tarefa_problema', null, 'nao_concluida', 'em_atendimento', true),
  -- mudanca/padrao
  ('mudanca', 'padrao', null, 'rascunho', false),
  ('mudanca', 'padrao', 'rascunho', 'agendada', false),
  ('mudanca', 'padrao', 'agendada', 'em_implementacao', false),
  ('mudanca', 'padrao', 'em_implementacao', 'em_revisao', false),
  ('mudanca', 'padrao', 'em_revisao', 'fechada', false),
  ('mudanca', 'padrao', 'rascunho', 'cancelada', false),
  ('mudanca', 'padrao', 'agendada', 'cancelada', false),
  -- mudanca/normal
  ('mudanca', 'normal', null, 'rascunho', false),
  ('mudanca', 'normal', 'rascunho', 'avaliacao', false),
  ('mudanca', 'normal', 'avaliacao', 'rascunho', false),
  ('mudanca', 'normal', 'avaliacao', 'aguardando_aprovacao', false),
  ('mudanca', 'normal', 'aguardando_aprovacao', 'agendada', false),
  ('mudanca', 'normal', 'aguardando_aprovacao', 'rascunho', false),
  ('mudanca', 'normal', 'agendada', 'aguardando_aprovacao', false),
  ('mudanca', 'normal', 'agendada', 'rascunho', false),
  ('mudanca', 'normal', 'agendada', 'em_implementacao', false),
  ('mudanca', 'normal', 'em_implementacao', 'em_revisao', false),
  ('mudanca', 'normal', 'em_revisao', 'fechada', false),
  ('mudanca', 'normal', 'rascunho', 'cancelada', false),
  ('mudanca', 'normal', 'avaliacao', 'cancelada', false),
  ('mudanca', 'normal', 'aguardando_aprovacao', 'cancelada', false),
  ('mudanca', 'normal', 'agendada', 'cancelada', false),
  -- mudanca/emergencial
  ('mudanca', 'emergencial', null, 'rascunho', false),
  ('mudanca', 'emergencial', 'rascunho', 'aguardando_aprovacao', false),
  ('mudanca', 'emergencial', 'aguardando_aprovacao', 'agendada', false),
  ('mudanca', 'emergencial', 'aguardando_aprovacao', 'rascunho', false),
  ('mudanca', 'emergencial', 'agendada', 'aguardando_aprovacao', false),
  ('mudanca', 'emergencial', 'agendada', 'rascunho', false),
  ('mudanca', 'emergencial', 'agendada', 'em_implementacao', false),
  ('mudanca', 'emergencial', 'em_implementacao', 'em_revisao', false),
  ('mudanca', 'emergencial', 'em_revisao', 'fechada', false),
  ('mudanca', 'emergencial', 'rascunho', 'cancelada', false),
  ('mudanca', 'emergencial', 'aguardando_aprovacao', 'cancelada', false),
  ('mudanca', 'emergencial', 'agendada', 'cancelada', false),
  -- tarefa_mudanca
  ('tarefa_mudanca', null, null, 'pendente', false),
  ('tarefa_mudanca', null, 'pendente', 'aberta', false),
  ('tarefa_mudanca', null, 'pendente', 'cancelada', false),
  ('tarefa_mudanca', null, null, 'aberta', false),
  ('tarefa_mudanca', null, 'aberta', 'em_atendimento', false),
  ('tarefa_mudanca', null, 'em_atendimento', 'em_espera', false),
  ('tarefa_mudanca', null, 'em_espera', 'em_atendimento', false),
  ('tarefa_mudanca', null, 'aberta', 'concluida', false),
  ('tarefa_mudanca', null, 'em_atendimento', 'concluida', false),
  ('tarefa_mudanca', null, 'em_espera', 'concluida', false),
  ('tarefa_mudanca', null, 'aberta', 'nao_concluida', false),
  ('tarefa_mudanca', null, 'em_atendimento', 'nao_concluida', false),
  ('tarefa_mudanca', null, 'em_espera', 'nao_concluida', false),
  ('tarefa_mudanca', null, 'aberta', 'cancelada', false),
  ('tarefa_mudanca', null, 'em_atendimento', 'cancelada', false),
  ('tarefa_mudanca', null, 'em_espera', 'cancelada', false),
  ('tarefa_mudanca', null, 'concluida', 'em_atendimento', true),
  ('tarefa_mudanca', null, 'nao_concluida', 'em_atendimento', true),
  -- aprovacao
  ('aprovacao', null, null, 'pendente', false),
  ('aprovacao', null, 'pendente', 'aprovada', false),
  ('aprovacao', null, 'pendente', 'rejeitada', false),
  ('aprovacao', null, 'pendente', 'cancelada', false)
on conflict on constraint uq_transicoes_estado do nothing;

-- ---------------------------------------------------------------------
-- 2. Funções de apoio (security definer, leitura da configuração)
-- ---------------------------------------------------------------------
create or replace function privado.estado_terminal(p_tipo text, p_estado text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_tipo = 'aprovacao' then p_estado <> 'pendente'
              else coalesce((select e.terminal from public.estados_por_tipo e
                              where e.tipo = p_tipo and e.estado = p_estado), false) end;
$$;
revoke execute on function privado.estado_terminal(text, text) from public, anon;
grant execute on function privado.estado_terminal(text, text) to authenticated, feedsm_integracao, service_role;

-- Variante da mudança; nula para os demais tipos e para a mudança que ainda
-- não tem extensão (inserção: base e extensão nascem na mesma transação).
create or replace function privado.variante_mudanca(p_tarefa_id bigint) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.tipo_mudanca from public.mudancas m where m.id = p_tarefa_id;
$$;
revoke execute on function privado.variante_mudanca(bigint) from public, anon, authenticated;

-- Nulo: a transição não existe. Verdadeiro: existe e é reabertura.
-- Na mudança sem variante conhecida, vale qualquer variante.
create or replace function privado.regra_de_transicao(p_tipo text, p_variante text, p_de text, p_para text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select bool_or(x.reabertura) from public.transicoes_estado x
   where x.tipo = p_tipo and x.de is not distinct from p_de and x.para = p_para
     and (p_variante is null or x.variante is null or x.variante = p_variante);
$$;
revoke execute on function privado.regra_de_transicao(text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Transição em tarefas: carimbos antes, conferência depois
-- ---------------------------------------------------------------------
-- Antes: os carimbos e contadores vêm do banco, nunca do cliente. Não recusa
-- nada, para que a RLS (with check) responda primeiro a quem não pode gravar.
create or replace function privado.carimbar_transicao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terminal_novo  boolean := privado.estado_terminal(new.tipo, new.estado);
  v_terminal_velho boolean;
  v_reabertura     boolean;
begin
  if tg_op = 'INSERT' then
    new.resolvido_em := case when new.estado = 'resolvido' then now() end;
    new.fechado_em := case when v_terminal_novo then now() end;
    new.reaberturas := 0;
    new.reatribuicoes := 0;
    return new;
  end if;
  if new.estado is distinct from old.estado then
    v_terminal_velho := privado.estado_terminal(old.tipo, old.estado);
    v_reabertura := coalesce(privado.regra_de_transicao(new.tipo, privado.variante_mudanca(new.id),
                                                        old.estado, new.estado), false);
    new.resolvido_em := case
      when new.estado = 'resolvido' then now()
      when v_terminal_novo and old.estado = 'resolvido' then old.resolvido_em
      else null end;
    new.fechado_em := case when v_terminal_novo then now() else null end;
    new.reaberturas := old.reaberturas + case when v_reabertura then 1 else 0 end;
  else
    new.resolvido_em := old.resolvido_em;
    new.fechado_em := old.fechado_em;
    new.reaberturas := old.reaberturas;
  end if;
  -- RN-008: troca de grupo conta; a primeira atribuição não.
  new.reatribuicoes := old.reatribuicoes
    + case when old.grupo_atribuido_id is not null
                and new.grupo_atribuido_id is distinct from old.grupo_atribuido_id then 1 else 0 end;
  return new;
end;
$$;
revoke execute on function privado.carimbar_transicao() from public, anon, authenticated;
create or replace trigger trg_tarefas_transicao_carimbos before insert or update on public.tarefas
  for each row execute function privado.carimbar_transicao();

-- Depois (RF-N05): a transição tem de estar no grafo. Vale para todo papel,
-- inclusive as funções do sistema (submeter_carrinho, estado da REQ, chat).
create or replace function privado.conferir_transicao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if privado.regra_de_transicao(new.tipo, null, null, new.estado) is null then
      raise exception 'registro % não pode nascer em %', new.tipo, new.estado using errcode = '23514';
    end if;
  elsif new.estado is distinct from old.estado
        and privado.regra_de_transicao(new.tipo, privado.variante_mudanca(new.id), old.estado, new.estado) is null then
    raise exception 'transição de % para % não permitida em %', old.estado, new.estado, new.tipo using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_transicao() from public, anon, authenticated;
create or replace trigger trg_tarefas_transicao after insert or update of estado on public.tarefas
  for each row execute function privado.conferir_transicao();

-- Aprovação: nasce pendente; sai de pendente uma vez, para aprovada,
-- rejeitada ou cancelada (workflows-por-tipo.md, seção 7).
create or replace function privado.conferir_transicao_aprovacao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if privado.regra_de_transicao('aprovacao', null, null, new.estado) is null then
      raise exception 'aprovação não pode nascer em %', new.estado using errcode = '23514';
    end if;
  elsif new.estado is distinct from old.estado
        and privado.regra_de_transicao('aprovacao', null, old.estado, new.estado) is null then
    raise exception 'transição de % para % não permitida em aprovação', old.estado, new.estado using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_transicao_aprovacao() from public, anon, authenticated;
create or replace trigger trg_aprovacoes_transicao after insert or update of estado on public.aprovacoes
  for each row execute function privado.conferir_transicao_aprovacao();

-- ---------------------------------------------------------------------
-- 4. Eventos de atividade por gatilho (RF-N06)
-- ---------------------------------------------------------------------
-- Visibilidade: INC, REQ e RITM têm eventos de criação e de estado públicos
-- (o solicitante acompanha); PRB, CHG e tarefas filhas, internos (RN-035,
-- RN-368). Atribuição, nota privada e vínculo são sempre internos. Nenhum
-- resumo leva corpo de nota: só o id vai em `dados`.
create or replace function privado.visibilidade_do_tipo(p_tipo text) returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_tipo in ('incidente', 'requisicao', 'item_requisicao') then 'publica' else 'interna' end;
$$;
revoke execute on function privado.visibilidade_do_tipo(text) from public, anon, authenticated;

-- Quem age: a pessoa da sessão, se tiver perfil; nulo para rotina e integração.
create or replace function privado.ator_atual() returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.perfis p where p.id = auth.uid();
$$;
revoke execute on function privado.ator_atual() from public, anon, authenticated;

create or replace function privado.registrar_evento_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ator   uuid := privado.ator_atual();
  v_motivo text := nullif(btrim(current_setting('feedsm.motivo_reatribuicao', true)), '');
  v_de     text;
  v_para   text;
begin
  if tg_op = 'INSERT' then
    -- REQ e RITM já ganham o evento de criação em submeter_carrinho.
    if new.tipo not in ('requisicao', 'item_requisicao') then
      insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
      values (new.id, coalesce(v_ator, new.aberto_por_id), 'criado', privado.visibilidade_do_tipo(new.tipo),
              'Registro ' || new.numero || ' aberto',
              jsonb_build_object('estado', new.estado, 'canal', new.canal_abertura), new.lote_demo_id);
    end if;
    return null;
  end if;
  if new.estado is distinct from old.estado then
    select e.rotulo into v_de from public.estados_por_tipo e where e.tipo = old.tipo and e.estado = old.estado;
    select e.rotulo into v_para from public.estados_por_tipo e where e.tipo = new.tipo and e.estado = new.estado;
    insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
    values (new.id, v_ator, 'estado_alterado', privado.visibilidade_do_tipo(new.tipo),
            'Estado alterado de ' || coalesce(v_de, old.estado) || ' para ' || coalesce(v_para, new.estado),
            jsonb_build_object('de', old.estado, 'para', new.estado, 'motivo_espera', new.motivo_espera,
                               'reabertura', new.reaberturas > old.reaberturas),
            new.lote_demo_id);
  end if;
  if new.grupo_atribuido_id is distinct from old.grupo_atribuido_id
     or new.responsavel_id is distinct from old.responsavel_id then
    insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
    values (new.id, v_ator, 'atribuido', 'interna',
            case when v_motivo = 'sla_violado' then 'Atribuído ao coordenador do grupo por violação de SLA'
                 when new.grupo_atribuido_id is distinct from old.grupo_atribuido_id then 'Grupo atribuído alterado'
                 else 'Responsável alterado' end,
            jsonb_build_object('grupo_de', old.grupo_atribuido_id, 'grupo_para', new.grupo_atribuido_id,
                               'responsavel_de', old.responsavel_id, 'responsavel_para', new.responsavel_id,
                               'responsavel_id', new.responsavel_id, 'motivo', v_motivo),
            new.lote_demo_id);
  end if;
  return null;
end;
$$;
revoke execute on function privado.registrar_evento_tarefa() from public, anon, authenticated;
create or replace trigger trg_tarefas_eventos after insert or update on public.tarefas
  for each row execute function privado.registrar_evento_tarefa();

create or replace function privado.registrar_evento_nota() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text := privado.tipo_tarefa(new.tarefa_id);
begin
  if tg_table_name = 'notas_publicas' then
    insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
    values (new.tarefa_id, new.autor_id, 'nota_publica', privado.visibilidade_do_tipo(v_tipo),
            'Nota pública adicionada', jsonb_build_object('nota_id', new.id), new.lote_demo_id);
  else
    insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
    values (new.tarefa_id, new.autor_id, 'nota_privada', 'interna',
            'Nota privada adicionada', jsonb_build_object('nota_id', new.id), new.lote_demo_id);
  end if;
  return null;
end;
$$;
revoke execute on function privado.registrar_evento_nota() from public, anon, authenticated;
create or replace trigger trg_notas_publicas_evento after insert on public.notas_publicas
  for each row execute function privado.registrar_evento_nota();
create or replace trigger trg_notas_privadas_evento after insert on public.notas_privadas
  for each row execute function privado.registrar_evento_nota();

-- ---------------------------------------------------------------------
-- 5. Vínculos: regras no banco e evento (RN-020, RN-024, RN-025, RN-027)
-- ---------------------------------------------------------------------
-- As mesmas combinações de lib/dominio/registros/vinculos.ts. Gatilho after,
-- para que a RLS (with check) responda primeiro a quem não pode vincular; a
-- linha nova já está na tabela, por isso as buscas a excluem.
create or replace function privado.conferir_vinculo() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  d record;
begin
  select t.id, t.tipo, t.estado, t.lote_demo_id into o from public.tarefas t where t.id = new.origem_id;
  select t.id, t.tipo, t.estado, t.lote_demo_id into d from public.tarefas t where t.id = new.destino_id;
  if o.lote_demo_id is distinct from d.lote_demo_id then
    raise exception 'vínculo entre demonstração e registro real' using errcode = '23514';
  end if;
  if new.tipo = 'causado_por' and not (o.tipo = 'incidente' and d.tipo in ('mudanca', 'problema')) then
    raise exception 'causado_por liga incidente a mudança ou problema' using errcode = '23514';
  elsif new.tipo = 'resolve' and not (o.tipo = 'mudanca' and d.tipo = 'problema') then
    raise exception 'resolve liga mudança a problema' using errcode = '23514';
  elsif new.tipo in ('duplicado_de', 'pai_filho') and o.tipo <> d.tipo then
    raise exception '% liga registros do mesmo tipo', new.tipo using errcode = '23514';
  end if;
  if new.tipo = 'duplicado_de' then
    if privado.estado_terminal(d.tipo, d.estado) then
      raise exception 'o original do duplicado está encerrado' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'duplicado_de' and v.origem_id = new.destino_id and v.destino_id = new.origem_id
                  and v.id <> new.id) then
      raise exception 'vínculo em ciclo' using errcode = '23514';
    end if;
  elsif new.tipo = 'pai_filho' then
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'pai_filho' and v.origem_id = new.destino_id and v.destino_id = new.origem_id
                  and v.id <> new.id) then
      raise exception 'vínculo em ciclo' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'pai_filho' and v.destino_id = new.destino_id and v.id <> new.id) then
      raise exception 'o registro já tem pai' using errcode = '23514';
    end if;
    if exists (select 1 from public.vinculos_tarefas v
                where v.tipo = 'pai_filho' and v.destino_id = new.origem_id and v.id <> new.id)
       or exists (select 1 from public.vinculos_tarefas v
                   where v.tipo = 'pai_filho' and v.origem_id = new.destino_id and v.id <> new.id) then
      raise exception 'filho não tem filhos e pai não é filho' using errcode = '23514';
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_vinculo() from public, anon, authenticated;
create or replace trigger trg_vinculos_regras after insert on public.vinculos_tarefas
  for each row execute function privado.conferir_vinculo();

-- Quem vinculou vem da sessão, nunca do cliente (sem grant na coluna).
create or replace function privado.definir_criador_vinculo() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.criado_por := coalesce(new.criado_por, privado.ator_atual());
  return new;
end;
$$;
revoke execute on function privado.definir_criador_vinculo() from public, anon, authenticated;
create or replace trigger trg_vinculos_criador before insert on public.vinculos_tarefas
  for each row execute function privado.definir_criador_vinculo();

create or replace function privado.registrar_evento_vinculo() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
  select new.origem_id, new.criado_por, 'vinculo', 'interna', 'Vínculo criado: ' || replace(new.tipo, '_', ' '),
         jsonb_build_object('vinculo_id', new.id, 'tipo', new.tipo, 'destino_id', new.destino_id), t.lote_demo_id
    from public.tarefas t where t.id = new.origem_id;
  return null;
end;
$$;
revoke execute on function privado.registrar_evento_vinculo() from public, anon, authenticated;
create or replace trigger trg_vinculos_evento after insert on public.vinculos_tarefas
  for each row execute function privado.registrar_evento_vinculo();

-- ---------------------------------------------------------------------
-- 6. Rotina de SLA: atribuição ao coordenador pelo mesmo caminho (RN-326)
-- ---------------------------------------------------------------------
-- Cópia de 20261205120200 com UMA mudança: o evento 'atribuido' deixa de ser
-- gravado aqui (o gatilho de evento o grava, com motivo sla_violado), para
-- não sair em dobro. Mesma assinatura, mesmo retorno.
create or replace function privado.registrar_violacao_sla(
  p_relogio_id bigint, p_violado_em timestamptz, p_reatribuir boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_coordenador uuid;
begin
  select r.id, r.tarefa_id, r.definicao_sla_id, r.meta_minutos, r.prazo_em, d.metrica, c.fuso,
         d.reatribuir_coordenador, t.prioridade, t.responsavel_id, t.grupo_atribuido_id, t.lote_demo_id
    into v
    from public.relogios_sla r
    join public.definicoes_sla d on d.id = r.definicao_sla_id
    join public.calendarios c on c.id = d.calendario_id
    join public.tarefas t on t.id = r.tarefa_id
   where r.id = p_relogio_id;
  insert into public.violacoes_sla (relogio_id, tarefa_id, definicao_sla_id, metrica, meta_minutos, prazo_em,
                                    violado_em, prioridade, responsavel_id, grupo_id, lote_demo_id)
  values (v.id, v.tarefa_id, v.definicao_sla_id, v.metrica, v.meta_minutos, v.prazo_em,
          p_violado_em, v.prioridade, v.responsavel_id, v.grupo_atribuido_id, v.lote_demo_id)
  on conflict (relogio_id) do nothing;
  if not found then
    return;
  end if;
  insert into public.eventos_relogio_sla (relogio_id, evento, ocorrido_em) values (v.id, 'violar', p_violado_em);
  insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
  values (v.tarefa_id, 'sla_violado', 'interna',
          'Violou o SLA de ' || v.metrica || ' às ' || to_char(p_violado_em at time zone v.fuso, 'HH24:MI'),
          jsonb_build_object('relogio_id', v.id, 'metrica', v.metrica, 'violado_em', p_violado_em),
          v.lote_demo_id);
  -- RN-326: só em 100% pelo tique ou pg_cron, só resolução, só sem
  -- responsável, e se a definição não desligou. Sem coordenador ativo no
  -- grupo, nada é reatribuído: o despachante avisa os administradores pelo
  -- evento sla_violado (dados.sem_coordenador).
  if p_reatribuir and v.metrica = 'resolucao' and v.reatribuir_coordenador and v.responsavel_id is null then
    select m.usuario_id into v_coordenador
      from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
     where m.grupo_id = v.grupo_atribuido_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null
     order by m.adicionado_em, m.usuario_id
     limit 1;
    if v_coordenador is null then
      update public.eventos_atividade e
         set dados = e.dados || '{"sem_coordenador": true}'::jsonb
       where e.tarefa_id = v.tarefa_id and e.tipo_evento = 'sla_violado' and (e.dados ->> 'relogio_id')::bigint = v.id;
    else
      -- Spec 0004: o evento 'atribuido' vem do gatilho trg_tarefas_eventos,
      -- com o motivo lido de feedsm.motivo_reatribuicao (limpo logo depois).
      perform set_config('feedsm.motivo_reatribuicao', 'sla_violado', true);
      update public.tarefas set responsavel_id = v_coordenador where id = v.tarefa_id;
      perform set_config('feedsm.motivo_reatribuicao', '', true);
    end if;
  end if;
end;
$$;
revoke execute on function privado.registrar_violacao_sla(bigint, timestamptz, boolean) from public, anon, authenticated;
