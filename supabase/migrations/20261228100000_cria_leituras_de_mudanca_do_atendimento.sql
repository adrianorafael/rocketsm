-- =====================================================================
-- Spec 0026 (RF-MU35, Emenda do G1): as quatro leituras de mudança do
-- console de atendimento.
--   - ler_mudanca_do_atendimento (invoker): a CHG com aprovações, CTASK por
--     fase e conflitos só visíveis; visão completa, do aprovador ou resumo.
--   - conferir_janela_de_mudanca (definer, volátil): conflitos e
--     congelamentos de uma janela, com limite de 60 por minuto por pessoa
--     dentro da própria função (questão decidida 7).
--   - calendario_de_mudancas_do_atendimento (definer): o calendário com o
--     lote, sem risco para quem não lê o interno e com pares só visíveis.
--   - ler_historico_de_mudanca (definer): a trilha da CHG, projetada
--     (exceção escrita ao auditoria_select, PEND-413).
-- As quatro começam pela mesma linha de guarda, de forma fixa (Emenda do
-- G1, C1): sessão, conta ativa, segundo fator e papel de atendimento. Os
-- dois predicados do lote (C3): "quem vê" é privado.pode_ver_tarefa com,
-- para o perfil isolado, só CHG de lote; "o que conflita" é o mesmo lote,
-- CHG com CHG (emenda E1 à RN-262). Provas 140 a 162 e 164, 165
-- (provar-regressao.sh): as linhas que elas procuram estão no AGENTS.md.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Titular ou delegado da aprovação (C4 da Emenda do G1); a política
-- mudancas_select de 20261228100200 também a usa.
-- ---------------------------------------------------------------------
-- Titular ou delegado de alguma aprovação da CHG. Lê aprovacoes e
-- delegacoes sem RLS (security definer); só devolve o booleano.
create or replace function privado.aprova_a_mudanca(p_tarefa_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and privado.usuario_ativo()
     and exists (
       select 1 from public.aprovacoes a
        where a.tarefa_id = p_tarefa_id
          and ( a.aprovador_id = (select auth.uid())
             or a.delegado_de_id = (select auth.uid())
             or privado.delegacao_cobre((select auth.uid()), a.aprovador_id, a.id)));
$$;
revoke execute on function privado.aprova_a_mudanca(bigint) from public, anon, service_role;
grant execute on function privado.aprova_a_mudanca(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 1. Leitura da CHG (invoker: a RLS da pessoa vale)
-- ---------------------------------------------------------------------
create or replace function public.ler_mudanca_do_atendimento(p_tarefa_id bigint)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  t          record;
  m          record;
  v_interno  boolean;
  v_aprova   boolean;
  v_ids      bigint[];
  v_detalhe  jsonb;
  v_ocultos  integer;
  v_aprovacoes jsonb;
  v_servicos jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select x.id, x.numero, x.tipo, x.estado, x.titulo, x.descricao, x.grupo_atribuido_id, x.responsavel_id,
         x.solicitante_id, x.servico_id, x.versao, x.criado_em
    into t from public.tarefas x where x.id = p_tarefa_id;
  if not found or t.tipo <> 'mudanca' then
    return null;
  end if;
  v_interno := privado.pode_ler_interno(t.id);
  if not v_interno then
    v_aprova := privado.aprova_a_mudanca(t.id);
  end if;
  if not v_interno and not coalesce(v_aprova, false) then
    return jsonb_build_object('visao', 'resumo', 'id', t.id, 'numero', t.numero);
  end if;
  select x.* into m from public.mudancas x where x.id = t.id;
  v_servicos := coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'criticidade', s.criticidade,
                                        'principal', s.id = t.servico_id) order by s.id <> t.servico_id, s.nome, s.id)
      from public.servicos s
     where s.id = t.servico_id
        or s.id in (select sm.servico_id from public.servicos_mudanca sm where sm.mudanca_id = t.id)), '[]'::jsonb);
  v_aprovacoes := coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id, 'numero', a.numero, 'conjunto', a.conjunto, 'nivel', a.nivel, 'modo', a.modo,
             'estado', a.estado, 'tipo_aprovador', a.tipo_aprovador, 'aprovador_id', a.aprovador_id,
             'aprovador_nome', p.nome, 'comentario', a.comentario, 'decidido_em', a.decidido_em,
             'prazo_em', a.prazo_em, 'exige_justificativa', a.exige_justificativa,
             'pode_decidir',
               (a.estado = 'pendente' and a.aprovador_id = v_uid
                and not exists (select 1 from public.aprovacoes b
                                 where b.tarefa_id = a.tarefa_id and b.conjunto = a.conjunto
                                   and b.nivel < a.nivel and b.estado = 'pendente')
         and not privado.envolvido_no_registro(t.id, v_uid)))
           order by a.conjunto, a.nivel, a.id)
      from public.aprovacoes a left join public.perfis p on p.id = a.aprovador_id
     where a.tarefa_id = t.id), '[]'::jsonb);
  if not v_interno then
    return jsonb_build_object(
      'visao', 'aprovador', 'id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'descricao', t.descricao,
      'estado', t.estado, 'versao', t.versao, 'grupo_id', t.grupo_atribuido_id, 'responsavel_id', t.responsavel_id,
      'mudanca', to_jsonb(m), 'servicos', v_servicos, 'aprovacoes', v_aprovacoes);
  end if;
  -- Conflitos: os ids vêm da guarda (o mesmo lote); o detalhe só das CHG
  -- que a RLS da pessoa deixa ler. A janela da CHG visível sem o interno
  -- sai nula (G0026-11): a linha de mudancas dela não sai pela RLS.
  v_ids := privado.conflitos_mudanca(t.id);
  v_detalhe := coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', v.id, 'numero', v.numero, 'titulo', v.titulo, 'estado', v.estado,
             'janela_inicio', vm.janela_inicio, 'janela_fim', vm.janela_fim,
             'sobreposicao_minutos', case when vm.id is not null then
               (extract(epoch from least(vm.janela_fim, m.janela_fim) - greatest(vm.janela_inicio, m.janela_inicio)) / 60)::integer end)
           order by v.id)
      from public.tarefas v left join public.mudancas vm on vm.id = v.id
     where v.id = any (v_ids)), '[]'::jsonb);
  v_ocultos := cardinality(v_ids) - jsonb_array_length(v_detalhe);
  return jsonb_build_object(
    'visao', 'completa', 'id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'descricao', t.descricao,
    'estado', t.estado, 'versao', t.versao, 'grupo_id', t.grupo_atribuido_id, 'responsavel_id', t.responsavel_id,
    'solicitante_id', t.solicitante_id, 'criado_em', t.criado_em,
    'mudanca', to_jsonb(m),
    'modelo', (select jsonb_build_object('id', mm.id, 'nome', mm.nome, 'situacao', mm.situacao)
                 from public.modelos_mudanca mm where mm.id = m.modelo_id),
    'servicos', v_servicos,
    'aprovacoes', v_aprovacoes,
    'tarefas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'numero', f.numero, 'titulo', f.titulo, 'estado', f.estado, 'versao', f.versao,
               'fase', tm.fase, 'grupo_id', f.grupo_atribuido_id, 'responsavel_id', f.responsavel_id,
               'pode_atender', privado.pode_atender_tarefa(f.id))
             order by array_position(array['planejamento', 'implementacao', 'teste', 'revisao'], tm.fase), f.id)
        from public.tarefas f join public.tarefas_mudanca tm on tm.id = f.id
       where f.pai_id = t.id), '[]'::jsonb),
    'conflitos', v_detalhe,
    'conflitos_ocultos', v_ocultos);
end;
$$;
revoke execute on function public.ler_mudanca_do_atendimento(bigint) from public, anon, service_role;
grant execute on function public.ler_mudanca_do_atendimento(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Conferência da janela (definer: conta CHG de outros grupos)
-- ---------------------------------------------------------------------
create or replace function public.conferir_janela_de_mudanca(
  p_servicos bigint[], p_inicio timestamptz, p_fim timestamptz, p_mudanca_id bigint default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_lote     uuid;
  v_ids      bigint[];
  v_detalhe  jsonb;
  v_ocultos  integer;
  v_excecao  boolean := false;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  -- Com a CHG, só quem lê o interno dela (não vira oráculo de CHG alheia).
  if p_mudanca_id is not null and not privado.pode_ler_interno(p_mudanca_id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_mudanca_id is not null and not exists (select 1 from public.tarefas x where x.id = p_mudanca_id and x.tipo = 'mudanca') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_servicos is null or cardinality(p_servicos) > 21 or array_position(p_servicos, null) is not null
     or p_inicio is null or p_fim is null or p_fim <= p_inicio or p_fim - p_inicio > interval '72 hours' then
    raise exception 'entrada inválida' using errcode = '22023';
  end if;
  -- Limite por pessoa (G0026-10): o raise desfaz a vaga; só as conferências
  -- que terminam contam.
  if not (select r.cabe from privado.reservar_tentativa_de_limite('conferir_janela:' || auth.uid()::text, 60, 60) r) then
    raise exception 'limite de conferências' using errcode = '54000';
  end if;
  v_lote := case when p_mudanca_id is null then privado.meu_lote_demo()
                 else (select x.lote_demo_id from public.tarefas x where x.id = p_mudanca_id) end;
  select coalesce(array_agg(o.id order by o.id), '{}') into v_ids
    from public.tarefas o join public.mudancas om on om.id = o.id
   where o.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao')
     and o.lote_demo_id is not distinct from v_lote
     and o.id is distinct from p_mudanca_id
     and privado.janelas_sobrepoem(p_inicio, p_fim, om.janela_inicio, om.janela_fim)
     and privado.servicos_da_mudanca(o.id) && p_servicos;
  v_detalhe := coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', v.id, 'numero', v.numero, 'titulo', v.titulo, 'estado', v.estado,
             'janela_inicio', vm.janela_inicio, 'janela_fim', vm.janela_fim,
             'sobreposicao_minutos',
               (extract(epoch from least(vm.janela_fim, p_fim) - greatest(vm.janela_inicio, p_inicio)) / 60)::integer)
           order by vm.janela_inicio, v.id)
      from public.tarefas v join public.mudancas vm on vm.id = v.id
     where v.id = any (v_ids)
       and privado.pode_ver_tarefa(v.id) and (not privado.perfil_demo_isolado() or v.lote_demo_id is not null)), '[]'::jsonb);
  v_ocultos := cardinality(v_ids) - jsonb_array_length(v_detalhe);
  if p_mudanca_id is not null then
    select x.excecao_congelamento is not null into v_excecao from public.mudancas x where x.id = p_mudanca_id;
  end if;
  return jsonb_build_object(
    'conflitos', v_detalhe,
    'conflitos_ocultos', v_ocultos,
    'congelamentos', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'inicio', c.inicio, 'fim', c.fim)
             order by c.inicio, c.id)
        from public.congelamentos_mudanca c
       where privado.janelas_sobrepoem(c.inicio, c.fim, p_inicio, p_fim)
         and (c.todos_servicos
              or exists (select 1 from public.servicos_congelamento sc
                          where sc.congelamento_id = c.id and sc.servico_id = any (p_servicos)))
         and not privado.perfil_demo_isolado()), '[]'::jsonb),
    'excecao', coalesce(v_excecao, false));
end;
$$;
revoke execute on function public.conferir_janela_de_mudanca(bigint[], timestamptz, timestamptz, bigint)
  from public, anon, service_role;
grant execute on function public.conferir_janela_de_mudanca(bigint[], timestamptz, timestamptz, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Calendário do atendimento (definer)
-- ---------------------------------------------------------------------
-- p_filtros: objeto com as chaves opcionais servicos e grupos (arrays de
-- inteiros positivos, até 50), tipos, riscos e estados (arrays de valores
-- das listas fechadas). Outra chave, valor que não é array ou elemento
-- fora do tipo ou da lista: 22023 (G0026-14).
create or replace function privado.filtro_de_calendario_invalido(p_filtros jsonb) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_filtros is null or jsonb_typeof(p_filtros) <> 'object'
      or exists (select 1 from jsonb_object_keys(p_filtros) as k (chave)
                  where k.chave not in ('servicos', 'grupos', 'tipos', 'riscos', 'estados'))
      or exists (select 1 from jsonb_each(p_filtros) as f (chave, valor)
                  where jsonb_typeof(f.valor) <> 'array' or jsonb_array_length(f.valor) > 50
                     or exists (select 1 from jsonb_array_elements(f.valor) as e (v)
                                 where case f.chave
                                         when 'servicos' then jsonb_typeof(e.v) <> 'number'
                                                              or e.v::text !~ '^[1-9][0-9]{0,17}$'
                                         when 'grupos' then jsonb_typeof(e.v) <> 'number'
                                                            or e.v::text !~ '^[1-9][0-9]{0,17}$'
                                         when 'tipos' then jsonb_typeof(e.v) <> 'string'
                                                           or e.v #>> '{}' not in ('normal', 'padrao', 'emergencial')
                                         when 'riscos' then jsonb_typeof(e.v) <> 'string'
                                                            or e.v #>> '{}' not in ('baixo', 'medio', 'alto')
                                         else jsonb_typeof(e.v) <> 'string'
                                              or e.v #>> '{}' not in ('rascunho', 'avaliacao', 'aguardando_aprovacao',
                                                                       'agendada', 'em_implementacao', 'em_revisao',
                                                                       'fechada', 'cancelada')
                                       end));
$$;
revoke execute on function privado.filtro_de_calendario_invalido(jsonb) from public, anon, authenticated, service_role;

create or replace function public.calendario_de_mudancas_do_atendimento(
  p_de timestamptz, p_ate timestamptz, p_filtros jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_filtros jsonb := coalesce(p_filtros, '{}'::jsonb);
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_de is null or p_ate is null or p_ate <= p_de or p_ate - p_de > interval '92 days' then
    raise exception 'intervalo de até 92 dias' using errcode = '22023';
  end if;
  if privado.filtro_de_calendario_invalido(v_filtros) then
    raise exception 'filtro inválido' using errcode = '22023';
  end if;
  return (
    with visiveis as (
      select cv.id, cv.numero, cv.titulo, cv.estado, cv.grupo_atribuido_id, cm.tipo_mudanca, cm.risco,
             cm.janela_inicio, cm.janela_fim, privado.pode_ler_interno(cv.id) as interno
        from public.tarefas cv join public.mudancas cm on cm.id = cv.id
       where cv.tipo = 'mudanca'
         and cv.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao', 'em_revisao')
         and privado.janelas_sobrepoem(cm.janela_inicio, cm.janela_fim, p_de, p_ate)
         and privado.pode_ver_tarefa(cv.id)
         and (not privado.perfil_demo_isolado() or cv.lote_demo_id is not null)
         and (not v_filtros ? 'servicos'
              or privado.servicos_da_mudanca(cv.id) && array(select x::bigint from jsonb_array_elements_text(v_filtros -> 'servicos') x))
         and (not v_filtros ? 'grupos'
              or cv.grupo_atribuido_id in (select x::bigint from jsonb_array_elements_text(v_filtros -> 'grupos') x))
         and (not v_filtros ? 'tipos'
              or cm.tipo_mudanca in (select x from jsonb_array_elements_text(v_filtros -> 'tipos') x))
         and (not v_filtros ? 'riscos'
              or (privado.pode_ler_interno(cv.id)
                  and cm.risco in (select x from jsonb_array_elements_text(v_filtros -> 'riscos') x)))
         and (not v_filtros ? 'estados'
              or cv.estado in (select x from jsonb_array_elements_text(v_filtros -> 'estados') x))
    ), conflitos as (
      select x.id, o.id as outro
        from visiveis x cross join unnest(privado.conflitos_mudanca(x.id)) as o (id)
       where x.interno
    )
    select jsonb_build_object(
      'mudancas', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', x.id, 'numero', x.numero, 'titulo', x.titulo, 'estado', x.estado, 'variante', x.tipo_mudanca,
                 'grupo_id', x.grupo_atribuido_id, 'janela_inicio', x.janela_inicio, 'janela_fim', x.janela_fim,
                 'servicos', to_jsonb(privado.servicos_da_mudanca(x.id)),
                 'risco', case when x.interno then x.risco end,
                 'conflito', case when x.interno then exists (select 1 from conflitos c where c.id = x.id) end,
                 'conflito_oculto', case when x.interno then exists (
                     select 1 from conflitos c join public.tarefas ot on ot.id = c.outro
                      where c.id = x.id
                        and not (privado.pode_ver_tarefa(ot.id)
                                 and (not privado.perfil_demo_isolado() or ot.lote_demo_id is not null))) end)
               order by x.janela_inicio, x.id)
          from visiveis x), '[]'::jsonb),
      'pares', coalesce((
        select jsonb_agg(jsonb_build_object('a', p.a, 'b', p.b) order by p.a, p.b)
          from (select distinct least(c.id, c.outro) as a, greatest(c.id, c.outro) as b
                  from conflitos c
         where c.outro in (select y.id from visiveis y)) p), '[]'::jsonb),
      'congelamentos', coalesce((
        select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'inicio', g.inicio, 'fim', g.fim,
                                            'todos_servicos', g.todos_servicos) order by g.inicio, g.id)
          from public.congelamentos_mudanca g
         where privado.janelas_sobrepoem(g.inicio, g.fim, p_de, p_ate)
           and not privado.perfil_demo_isolado()), '[]'::jsonb)));
end;
$$;
revoke execute on function public.calendario_de_mudancas_do_atendimento(timestamptz, timestamptz, jsonb)
  from public, anon, service_role;
grant execute on function public.calendario_de_mudancas_do_atendimento(timestamptz, timestamptz, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Histórico da CHG (definer, projetado; C7 da Emenda do G1)
-- ---------------------------------------------------------------------
-- Colunas de negócio por tabela: só estas saem, com antes e depois.
create or replace function privado.colunas_do_historico_de_mudanca(p_tabela text) returns text[]
language sql
immutable
set search_path = ''
as $$
  select case p_tabela
    when 'tarefas' then array['estado', 'titulo', 'descricao', 'grupo_atribuido_id', 'responsavel_id', 'servico_id',
                              'prioridade', 'motivo_cancelamento_id', 'observacao_cancelamento']
    when 'mudancas' then array['tipo_mudanca', 'risco', 'pontuacao_risco', 'risco_elevado', 'justificativa',
                               'justificativa_risco', 'plano_implementacao', 'plano_teste', 'plano_reversao',
                               'tempo_reversao_minutos', 'justificativa_sem_teste', 'justificativa_emergencia',
                               'justificativa_conflito', 'justificativa_fora_do_prazo', 'justificativa_inicio',
                               'janela_inicio', 'janela_fim', 'janela_aprovada_inicio', 'janela_aprovada_fim',
                               'excecao_congelamento', 'resultado', 'motivo_reversao', 'licoes', 'inicio_real',
                               'fim_real']
    when 'aprovacoes' then array['estado', 'nivel', 'conjunto', 'comentario', 'decidido_em']
    when 'vinculos_tarefas' then array['tipo', 'origem_id', 'destino_id']
    else array[]::text[]
  end;
$$;
revoke execute on function privado.colunas_do_historico_de_mudanca(text) from public, anon, authenticated, service_role;

create or replace function public.ler_historico_de_mudanca(p_tarefa_id bigint, p_cursor bigint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_linhas jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_tarefa_id is null or not privado.pode_ler_interno(p_tarefa_id) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tarefas x
                  where x.id = p_tarefa_id and x.tipo = 'mudanca'
                    and (not privado.perfil_demo_isolado() or x.lote_demo_id is not null)) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  with alvos as (
    select p_tarefa_id as id
    union all
    select f.id from public.tarefas f
     where f.pai_id = p_tarefa_id and f.tipo = 'tarefa_mudanca' and privado.pode_ver_tarefa(f.id)
  ), linhas as (
    select a.id, a.criado_em, a.ator_id, a.tabela, a.registro_id, a.tarefa_id, a.operacao, a.acao,
           privado.mascarar_carga_auditoria(a.tabela, a.registro_id, a.tarefa_id, a.antes) as antes,
           privado.mascarar_carga_auditoria(a.tabela, a.registro_id, a.tarefa_id, a.depois) as depois
      from public.auditoria a
     where (p_cursor is null or a.id < p_cursor)
       and ( (a.tabela in ('tarefas', 'mudancas', 'aprovacoes', 'vinculos_tarefas')
              and a.tarefa_id in (select x.id from alvos x))
          or (a.tabela = 'vinculos_tarefas'
              and coalesce(a.depois, a.antes) ->> 'destino_id' in (select x.id::text from alvos x)))
     order by a.id desc
     limit 50
  )
  select jsonb_agg(jsonb_build_object(
           'id', l.id, 'criado_em', l.criado_em,
           'ator', case
             when l.ator_id is null then null
             when privado.perfil_demo_isolado() and not privado.perfil_do_lote(l.ator_id) then null
             else (select p.nome from public.perfis p where p.id = l.ator_id) end,
           'tabela', l.tabela, 'operacao', l.operacao, 'acao', l.acao,
           'registro', case when l.tabela = 'tarefas' then (select r.numero from public.tarefas r where r.id = l.tarefa_id) end,
           'campos', coalesce((
             select jsonb_agg(jsonb_build_object('campo', c.campo, 'antes', l.antes -> c.campo, 'depois', l.depois -> c.campo)
                    order by c.ordem)
               from unnest(privado.colunas_do_historico_de_mudanca(l.tabela)) with ordinality as c (campo, ordem)
              where (coalesce(l.antes, '{}'::jsonb) ? c.campo or coalesce(l.depois, '{}'::jsonb) ? c.campo)
                and (l.antes -> c.campo) is distinct from (l.depois -> c.campo)), '[]'::jsonb))
         order by l.id desc)
    into v_linhas
    from linhas l;
  return jsonb_build_object(
    'linhas', coalesce(v_linhas, '[]'::jsonb),
    'proximo_cursor', case when jsonb_array_length(coalesce(v_linhas, '[]'::jsonb)) = 50
                           then (v_linhas -> 49 ->> 'id')::bigint end);
end;
$$;
revoke execute on function public.ler_historico_de_mudanca(bigint, bigint) from public, anon, service_role;
grant execute on function public.ler_historico_de_mudanca(bigint, bigint) to authenticated;
