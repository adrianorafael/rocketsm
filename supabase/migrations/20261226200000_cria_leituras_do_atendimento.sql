-- =====================================================================
-- Spec 0023 (console do atendimento, primeira leva), RF-Q26 e a emenda do
-- G1: as quatro leituras do console.
--
-- Todas `security invoker`: a RLS da pessoa decide as linhas (tarefas,
-- notas, eventos, relógios, vínculos, participantes), e a prioridade só sai
-- pela visão `tarefas_internas`. Nenhuma função nova em `privado`; as que
-- elas chamam já são executáveis por `authenticated` (20261205120500 e
-- 20261205150100). Revogadas de public, anon e service_role (G0023-10).
--
-- Barreiras que moram só aqui, cada uma com verificação e prova
-- (qa/banco/atendimento.sql, ATD; qa/banco/provar-regressao.sh):
--   a guarda da primeira linha, igual nas quatro (ATD02d, Prova 123);
--   o membro da fila de um grupo (ATD02c, Prova 122);
--   a lista fechada da ordem (ATD03, Prova 106);
--   o corte de quem lê sem o interno (ATD05, Prova 120);
--   o corpo nulo da nota excluída ou oculta (ATD04c, Prova 121).
-- As linhas que as provas trocam têm forma fixa (AGENTS.md); este
-- cabeçalho não as repete.
--
-- Ordem e cursor (emenda do G1, G0023-12): a chave de cada ordenação é
-- uma tupla de quatro textos comparados em collate "C"; nulo vira
-- sentinela (o prazo nulo, '9999-12-31T23:59:59.999999', porque o to_char
-- de 'infinity' é nulo; a prioridade nula, 'P9'); em
-- desc, a ordem é a inversa exata. O cursor é a chave da última linha.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Fila (TELA-101)
-- ---------------------------------------------------------------------
create or replace function public.ler_fila_do_atendimento(
  p_fila text,
  p_grupo_id bigint,
  p_filtros jsonb,
  p_ordem text,
  p_sentido text,
  p_cursor jsonb,
  p_limite integer
) returns jsonb
language plpgsql stable security invoker set search_path = '' -- ler_fila_do_atendimento
as $$
declare
  v_uid uuid := auth.uid();
  v_tipos text[];
  v_estado text;
  v_prioridades text[];
  v_sla text[];
  v_cursor text[];
  v_desc boolean;
  v_linhas jsonb;
  v_total bigint;
  v_proximo jsonb;
  v_grupos bigint[];
  v_ids bigint[];
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_fila is null or p_fila not in ('do_meu_grupo', 'sem_responsavel', 'atribuidos_a_mim', 'minhas_tarefas', 'grupo') then
    raise exception 'fila desconhecida' using errcode = '22023';
  end if;
  if (p_fila = 'grupo') <> (p_grupo_id is not null) then
    raise exception 'grupo só na fila de grupo' using errcode = '22023';
  end if;
  if p_ordem is null or p_ordem not in ('prazo', 'prioridade', 'numero', 'atualizado', 'estado') then
    raise exception 'ordem fora da lista' using errcode = '22023';
  end if;
  if p_sentido is null or p_sentido not in ('asc', 'desc') then
    raise exception 'sentido fora da lista' using errcode = '22023';
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 100 then
    raise exception 'limite fora da faixa' using errcode = '22023';
  end if;
  v_desc := p_sentido = 'desc';

  -- Filtros: objeto com chaves de uma lista fechada, cada valor da forma certa.
  if p_filtros is null then
    p_filtros := '{}'::jsonb;
  end if;
  if jsonb_typeof(p_filtros) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_filtros) k where k not in ('tipos', 'estado', 'prioridades', 'sla')) then
    raise exception 'filtros fora da forma' using errcode = '22023';
  end if;
  if p_filtros ? 'tipos' then
    if jsonb_typeof(p_filtros -> 'tipos') <> 'array' or jsonb_array_length(p_filtros -> 'tipos') = 0
       or exists (select 1 from jsonb_array_elements(p_filtros -> 'tipos') e
                   where jsonb_typeof(e) <> 'string'
                      or e #>> '{}' not in ('incidente', 'item', 'tarefa', 'problema', 'mudanca')) then
      raise exception 'tipos fora da lista' using errcode = '22023';
    end if;
    select array_agg(distinct x) into v_tipos
      from jsonb_array_elements_text(p_filtros -> 'tipos') f,
           unnest(case f when 'incidente' then array['incidente']
                         when 'item' then array['item_requisicao']
                         when 'tarefa' then array['tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca']
                         when 'problema' then array['problema']
                         else array['mudanca'] end) x;
  else
    v_tipos := array['incidente', 'item_requisicao', 'tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca'];
  end if;
  if p_fila = 'minhas_tarefas' then
    v_tipos := array(select unnest(v_tipos)
                     intersect select unnest(array['tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca']));
  end if;
  if p_filtros ? 'estado' then
    if jsonb_typeof(p_filtros -> 'estado') <> 'string' or p_filtros ->> 'estado' not in ('abertos', 'encerrados', 'todos') then
      raise exception 'estado fora da lista' using errcode = '22023';
    end if;
    v_estado := p_filtros ->> 'estado';
  else
    v_estado := 'abertos';
  end if;
  if p_filtros ? 'prioridades' then
    if jsonb_typeof(p_filtros -> 'prioridades') <> 'array' or jsonb_array_length(p_filtros -> 'prioridades') = 0
       or exists (select 1 from jsonb_array_elements(p_filtros -> 'prioridades') e
                   where jsonb_typeof(e) <> 'string' or e #>> '{}' not in ('P1', 'P2', 'P3', 'P4')) then
      raise exception 'prioridades fora da lista' using errcode = '22023';
    end if;
    v_prioridades := array(select jsonb_array_elements_text(p_filtros -> 'prioridades'));
  end if;
  if p_filtros ? 'sla' then
    if jsonb_typeof(p_filtros -> 'sla') <> 'array' or jsonb_array_length(p_filtros -> 'sla') = 0
       or exists (select 1 from jsonb_array_elements(p_filtros -> 'sla') e
                   where jsonb_typeof(e) <> 'string'
                      or e #>> '{}' not in ('em_dia', 'em_risco', 'violado', 'pausado', 'sem_prazo')) then
      raise exception 'sla fora da lista' using errcode = '22023';
    end if;
    v_sla := array(select jsonb_array_elements_text(p_filtros -> 'sla'));
  end if;

  -- Cursor: nulo ou a chave da última linha (quatro textos curtos).
  if p_cursor is not null and jsonb_typeof(p_cursor) <> 'null' then
    if jsonb_typeof(p_cursor) <> 'array' or jsonb_array_length(p_cursor) <> 4
       or exists (select 1 from jsonb_array_elements(p_cursor) e
                   where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') > 64) then
      raise exception 'cursor fora da forma' using errcode = '22023';
    end if;
    v_cursor := array(select jsonb_array_elements_text(p_cursor));
  end if;

  -- Fila de um grupo: só de quem é membro (ou do grupo pai com o subgrupo
  -- visível). A RLS deixaria quem lê o tipo inteiro ver as linhas.
  if p_fila = 'grupo' and not (p_grupo_id = any (privado.meus_grupos())) then
    return jsonb_build_object('linhas', '[]'::jsonb, 'total', 0, 'total_limitado', false,
                              'cursor', null, 'fora_do_grupo', true);
  end if;

  -- Os candidatos primeiro, por consultas simples (igualdades que o
  -- planejador leva ao índice antes da política de linha, que só roda neles);
  -- a função dos grupos é lida uma vez, nunca por linha.
  if p_fila in ('do_meu_grupo', 'sem_responsavel') then
    v_grupos := privado.meus_grupos_diretos();
  elsif p_fila = 'grupo' then
    v_grupos := array[p_grupo_id];
  end if;
  if v_grupos is not null then
    v_ids := array(select t.id from public.tarefas t
                    where t.grupo_atribuido_id = any (v_grupos) and t.tipo = any (v_tipos)
                      and (p_fila <> 'sem_responsavel' or t.responsavel_id is null));
  else
    v_ids := array(select t.id from public.tarefas t where t.responsavel_id = v_uid and t.tipo = any (v_tipos));
  end if;

  -- Materializadas: cada conferência por linha roda uma vez só (inlinadas,
  -- o planejador repetia pode_ler_interno e a visão a cada referência).
  with base as materialized (
    select t.id, t.numero, t.tipo, t.titulo, t.estado, t.grupo_atribuido_id, t.responsavel_id,
           t.criado_em, t.atualizado_em, privado.pode_ler_interno(t.id) as interno
      from public.tarefas t
     where t.id = any (v_ids)
       and case v_estado
             when 'todos' then true
             when 'encerrados' then exists (select 1 from public.estados_por_tipo e
                                             where e.tipo = t.tipo and e.estado = t.estado and e.terminal)
             else not exists (select 1 from public.estados_por_tipo e
                               where e.tipo = t.tipo and e.estado = t.estado and e.terminal)
           end
  ), enriquecida as materialized (
    select b.*,
           -- Subconsulta por linha, não junção: a visão tem security_barrier,
           -- e a junção a leria inteira (uma conferência por registro do banco).
           case when b.interno then (select ti.prioridade from public.tarefas_internas ti where ti.id = b.id) end
             as prioridade,
           r.relogio, r.prazo_em_curso, r.situacao
      from base b
      left join lateral (
        select jsonb_build_object(
                 'estado', rs.estado, 'prazo_em', rs.prazo_em, 'pausado_desde', rs.pausado_desde,
                 'iniciado_em', rs.iniciado_em, 'concluido_em', rs.concluido_em, 'consumido_minutos', rs.consumido_minutos,
                 'meta_minutos', rs.meta_minutos, 'ultimo_alerta_percentual', rs.ultimo_alerta_percentual,
                 'calendario_id', d.calendario_id, 'metrica', d.metrica) as relogio,
               case when rs.estado = 'em_curso' then rs.prazo_em end as prazo_em_curso,
               case when rs.estado = 'violado' or (rs.estado = 'em_curso' and rs.prazo_em < now()) then 'violado'
                    when rs.estado = 'em_curso' and rs.ultimo_alerta_percentual >= 75 then 'em_risco'
                    when rs.estado = 'em_curso' then 'em_dia'
                    when rs.estado = 'pausado' then 'pausado'
                    else 'encerrado' end as situacao
          from public.relogios_sla rs
          join public.definicoes_sla d on d.id = rs.definicao_sla_id
         where rs.tarefa_id = b.id and b.interno
         order by (d.nivel = 'tarefa') = (b.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')) desc,
                  (d.metrica = 'resolucao') desc,
                  case rs.estado when 'em_curso' then 0 when 'pausado' then 1 when 'violado' then 2 else 3 end,
                  rs.prazo_em, rs.id
         limit 1
      ) r on true
  ), filtrada as (
    select e.*,
           case p_ordem
             when 'prioridade' then array[coalesce(e.prioridade, 'P9'),
                                          coalesce(to_char(e.prazo_em_curso at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), '9999-12-31T23:59:59.999999'),
                                          to_char(e.criado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
                                          lpad(e.id::text, 20, '0')]
             when 'numero' then array[e.numero, lpad(e.id::text, 20, '0'), '', '']
             when 'atualizado' then array[to_char(e.atualizado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
                                          lpad(e.id::text, 20, '0'), '', '']
             when 'estado' then array[e.estado, to_char(e.criado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
                                      lpad(e.id::text, 20, '0'), '']
             else array[coalesce(to_char(e.prazo_em_curso at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), '9999-12-31T23:59:59.999999'),
                        coalesce(e.prioridade, 'P9'),
                        to_char(e.criado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
                        lpad(e.id::text, 20, '0')]
           end as k
      from enriquecida e
     where (v_prioridades is null or e.prioridade = any (v_prioridades))
       and (v_sla is null
            or (e.interno and ((e.relogio is null and 'sem_prazo' = any (v_sla))
                               or e.situacao = any (v_sla))))
  ), contagem as (
    select count(*) as n from (select 1 from filtrada limit 1001) x
  ), pagina as (
    select f.*
      from filtrada f
     where v_cursor is null
        or (not v_desc and (f.k[1] collate "C", f.k[2] collate "C", f.k[3] collate "C", f.k[4] collate "C")
                         > (v_cursor[1] collate "C", v_cursor[2] collate "C", v_cursor[3] collate "C", v_cursor[4] collate "C"))
        or (v_desc and (f.k[1] collate "C", f.k[2] collate "C", f.k[3] collate "C", f.k[4] collate "C")
                     < (v_cursor[1] collate "C", v_cursor[2] collate "C", v_cursor[3] collate "C", v_cursor[4] collate "C"))
     order by case when not v_desc then f.k[1] end collate "C" asc,
              case when not v_desc then f.k[2] end collate "C" asc,
              case when not v_desc then f.k[3] end collate "C" asc,
              case when not v_desc then f.k[4] end collate "C" asc,
              case when v_desc then f.k[1] end collate "C" desc,
              case when v_desc then f.k[2] end collate "C" desc,
              case when v_desc then f.k[3] end collate "C" desc,
              case when v_desc then f.k[4] end collate "C" desc
     limit p_limite + 1
  ), numerada as (
    select p.*, row_number() over (
             order by case when not v_desc then p.k[1] end collate "C" asc,
                      case when not v_desc then p.k[2] end collate "C" asc,
                      case when not v_desc then p.k[3] end collate "C" asc,
                      case when not v_desc then p.k[4] end collate "C" asc,
                      case when v_desc then p.k[1] end collate "C" desc,
                      case when v_desc then p.k[2] end collate "C" desc,
                      case when v_desc then p.k[3] end collate "C" desc,
                      case when v_desc then p.k[4] end collate "C" desc) as ordem_na_pagina
      from pagina p
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', n.id, 'numero', n.numero, 'tipo', n.tipo, 'titulo', n.titulo, 'estado', n.estado,
           'prioridade', n.prioridade, 'pode_ler_interno', n.interno,
           'grupo_id', n.grupo_atribuido_id, 'grupo_nome', g.nome,
           'responsavel_id', n.responsavel_id, 'responsavel_nome', pr.nome,
           'incidente_grave', coalesce(i.incidente_grave, false),
           'filhas_abertas', (select count(*) from public.tarefas f
                               where f.pai_id = n.id
                                 and not exists (select 1 from public.estados_por_tipo e
                                                  where e.tipo = f.tipo and e.estado = f.estado and e.terminal)),
           'criado_em', n.criado_em, 'atualizado_em', n.atualizado_em,
           'relogio', n.relogio) order by n.ordem_na_pagina) filter (where n.ordem_na_pagina <= p_limite), '[]'::jsonb),
         (select c.n from contagem c),
         (select to_jsonb(n2.k) from numerada n2 where n2.ordem_na_pagina = p_limite
             and exists (select 1 from numerada n3 where n3.ordem_na_pagina = p_limite + 1))
    into v_linhas, v_total, v_proximo
    from numerada n
    left join public.grupos g on g.id = n.grupo_atribuido_id
    left join public.perfis pr on pr.id = n.responsavel_id
    left join public.incidentes i on i.id = n.id;

  return jsonb_build_object('linhas', v_linhas, 'total', least(v_total, 1000), 'total_limitado', v_total > 1000,
                            'cursor', v_proximo, 'fora_do_grupo', false);
end;
$$;
revoke execute on function public.ler_fila_do_atendimento(text, bigint, jsonb, text, text, jsonb, integer)
  from public, anon, service_role;
grant execute on function public.ler_fila_do_atendimento(text, bigint, jsonb, text, text, jsonb, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Resumo (TELA-100 e a contagem da moldura)
-- ---------------------------------------------------------------------
create or replace function public.resumo_do_atendimento() returns jsonb
language plpgsql stable security invoker set search_path = '' -- resumo_do_atendimento
as $$
declare
  v_uid uuid := auth.uid();
  v_padrao text[] := array['incidente', 'item_requisicao', 'tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca'];
  v_tarefas text[] := array['tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca'];
  v_diretos bigint[];
  v jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  v_diretos := privado.meus_grupos_diretos();

  with abertos as (
    select t.id, t.tipo, t.grupo_atribuido_id, t.responsavel_id
      from public.tarefas t
     where t.tipo = any (v_padrao)
       and (t.grupo_atribuido_id = any (v_diretos) or t.responsavel_id = v_uid)
       and not exists (select 1 from public.estados_por_tipo e
                        where e.tipo = t.tipo and e.estado = t.estado and e.terminal)
  ), com_relogio as (
    select a.*, r.estado as relogio_estado, r.prazo_em
      from abertos a
      left join lateral (
        select rs.estado, rs.prazo_em
          from public.relogios_sla rs
          join public.definicoes_sla d on d.id = rs.definicao_sla_id
         where rs.tarefa_id = a.id
         order by (d.nivel = 'tarefa') = (a.tipo = any (v_tarefas)) desc, (d.metrica = 'resolucao') desc,
                  case rs.estado when 'em_curso' then 0 when 'pausado' then 1 when 'violado' then 2 else 3 end,
                  rs.prazo_em, rs.id
         limit 1
      ) r on true
  )
  select jsonb_build_object(
           'do_meu_grupo', least(count(*) filter (where grupo_atribuido_id = any (v_diretos)), 1001),
           'sem_responsavel', least(count(*) filter (where grupo_atribuido_id = any (v_diretos) and responsavel_id is null), 1001),
           'atribuidos_a_mim', least(count(*) filter (where responsavel_id = v_uid), 1001),
           'minhas_tarefas', least(count(*) filter (where responsavel_id = v_uid and tipo = any (v_tarefas)), 1001),
           'vencem_na_proxima_hora', least(count(*) filter (where relogio_estado = 'em_curso' and prazo_em >= now()
                                                                and prazo_em <= now() + interval '1 hour'), 1001),
           'sla_violado', least(count(*) filter (where relogio_estado = 'violado'
                                                   or (relogio_estado = 'em_curso' and prazo_em < now())), 1001))
    into v
    from com_relogio;
  return v;
end;
$$;
revoke execute on function public.resumo_do_atendimento() from public, anon, service_role;
grant execute on function public.resumo_do_atendimento() to authenticated;

-- ---------------------------------------------------------------------
-- Registro (TELA-106 e as páginas em construção)
-- ---------------------------------------------------------------------
-- Nulo quando a pessoa não vê o registro (o 404, igual ao do número
-- inexistente). Sem leitura interna, só a identificação.
create or replace function public.ler_registro_do_atendimento(p_numero text) returns jsonb
language plpgsql stable security invoker set search_path = '' -- ler_registro_do_atendimento
as $$
declare
  v_uid uuid := auth.uid();
  v_id bigint;
  t record;
  v jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_numero is null or p_numero !~ '^[A-Z]{3,6}[0-9]{7,19}$' then
    return null;
  end if;
  -- Colunas do grant da sessão (a prioridade e o impacto só pela visão).
  select x.id, x.numero, x.tipo, x.pai_id, x.estado, x.motivo_espera, x.titulo, x.descricao, x.urgencia,
         x.solicitante_id, x.aberto_por_id, x.grupo_atribuido_id, x.responsavel_id, x.categoria_id, x.servico_id,
         x.sistemas_afetados, x.canal_abertura, x.versao, x.resolvido_em, x.fechado_em, x.criado_em, x.atualizado_em
    into t from public.tarefas x where x.numero = p_numero;
  if not found then
    return null;
  end if;
  v_id := t.id;

  if not privado.pode_ler_interno(v_id) then
    return jsonb_build_object('pode_ler_interno', false, 'id', t.id, 'numero', t.numero, 'tipo', t.tipo,
                              'titulo', t.titulo, 'estado', t.estado, 'eh_solicitante', coalesce(t.solicitante_id = v_uid, false));
  end if;

  select jsonb_build_object(
    'pode_ler_interno', true,
    'id', t.id, 'numero', t.numero, 'tipo', t.tipo, 'titulo', t.titulo, 'descricao', t.descricao,
    'estado', t.estado, 'motivo_espera', t.motivo_espera, 'versao', t.versao,
    'terminal', privado.estado_terminal(t.tipo, t.estado),
    'impacto', ti.impacto, 'urgencia', t.urgencia, 'prioridade', ti.prioridade,
    'prioridade_ajustada', coalesce(ti.prioridade_ajustada, false), 'motivo_ajuste_prioridade', ti.motivo_ajuste_prioridade,
    'solicitante_id', t.solicitante_id, 'solicitante_nome', (select p.nome from public.perfis p where p.id = t.solicitante_id),
    'aberto_por_nome', (select p.nome from public.perfis p where p.id = t.aberto_por_id),
    'grupo_id', t.grupo_atribuido_id, 'grupo_nome', (select g.nome from public.grupos g where g.id = t.grupo_atribuido_id),
    'responsavel_id', t.responsavel_id, 'responsavel_nome', (select p.nome from public.perfis p where p.id = t.responsavel_id),
    'categoria_id', t.categoria_id, 'categoria_nome', (select c.nome from public.categorias_registro c where c.id = t.categoria_id),
    'servico_id', t.servico_id, 'servico_nome', (select s.nome from public.servicos s where s.id = t.servico_id),
    'sistemas_afetados', t.sistemas_afetados, 'canal_abertura', t.canal_abertura,
    'pai_numero', (select pai.numero from public.tarefas pai where pai.id = t.pai_id),
    'criado_em', t.criado_em, 'atualizado_em', t.atualizado_em, 'resolvido_em', t.resolvido_em, 'fechado_em', t.fechado_em,
    'incidente_grave', coalesce((select i.incidente_grave from public.incidentes i where i.id = t.id), false),
    'codigo_resolucao', (select i.codigo_resolucao from public.incidentes i where i.id = t.id),
    'eh_solicitante', coalesce(t.solicitante_id = v_uid, false),
    'pode_atender', privado.pode_atender_tarefa(t.id),
    'pode_assumir', privado.pode_atender_tarefa(t.id) and t.responsavel_id is null and t.grupo_atribuido_id is not null
                    and privado.pessoa_no_grupo(t.grupo_atribuido_id, v_uid)
                    and not privado.estado_terminal(t.tipo, t.estado),
    'em_copia', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome) order by p.nome)
                            from public.participantes_tarefa pt join public.perfis p on p.id = pt.usuario_id
                           where pt.tarefa_id = t.id and pt.papel = 'observador'), '[]'::jsonb),
    'relogios', coalesce((select jsonb_agg(jsonb_build_object(
                             'id', rs.id, 'estado', rs.estado, 'iniciado_em', rs.iniciado_em, 'prazo_em', rs.prazo_em,
                             'pausado_desde', rs.pausado_desde, 'minutos_pausados', rs.minutos_pausados,
                             'concluido_em', rs.concluido_em, 'violado_em', rs.violado_em,
                             'consumido_minutos', rs.consumido_minutos, 'meta_minutos', rs.meta_minutos,
                             'ultimo_alerta_percentual', rs.ultimo_alerta_percentual,
                             'definicao_nome', d.nome, 'metrica', d.metrica, 'nivel', d.nivel,
                             'definicao_prioridade', d.prioridade, 'definicao_tipo', d.tipo_registro,
                             'definicao_item', d.item_catalogo_id is not null, 'calendario_id', d.calendario_id)
                           order by (d.metrica = 'resolucao') desc, rs.id)
                            from public.relogios_sla rs join public.definicoes_sla d on d.id = rs.definicao_sla_id
                           where rs.tarefa_id = t.id), '[]'::jsonb),
    'filhas', coalesce((select jsonb_agg(jsonb_build_object(
                           'id', f.id, 'numero', f.numero, 'tipo', f.tipo, 'titulo', f.titulo, 'estado', f.estado,
                           'grupo_nome', (select g.nome from public.grupos g where g.id = f.grupo_atribuido_id),
                           'terminal', privado.estado_terminal(f.tipo, f.estado)) order by f.id)
                          from public.tarefas f where f.pai_id = t.id), '[]'::jsonb),
    'vinculos', coalesce((select jsonb_agg(jsonb_build_object(
                             'id', vt.id, 'tipo', vt.tipo, 'sentido', case when vt.origem_id = t.id then 'saida' else 'entrada' end,
                             'numero', o.numero, 'titulo', o.titulo, 'estado', o.estado) order by vt.id)
                            from public.vinculos_tarefas vt
                            join public.tarefas o on o.id = case when vt.origem_id = t.id then vt.destino_id else vt.origem_id end
                           where vt.origem_id = t.id or vt.destino_id = t.id), '[]'::jsonb),
    'ultimo_evento', (select jsonb_build_object('criado_em', e.criado_em,
                                                'ator_nome', (select p.nome from public.perfis p where p.id = e.ator_id))
                        from public.eventos_atividade e where e.tarefa_id = t.id
                       order by e.criado_em desc, e.id desc limit 1))
    into v
    from (select 1) um
    left join public.tarefas_internas ti on ti.id = t.id;
  return v;
end;
$$;
revoke execute on function public.ler_registro_do_atendimento(text) from public, anon, service_role;
grant execute on function public.ler_registro_do_atendimento(text) to authenticated;

-- ---------------------------------------------------------------------
-- Linha do tempo (TELA-106, aba Atividade)
-- ---------------------------------------------------------------------
-- Notas públicas, notas privadas (a RLS só as devolve a quem lê o
-- interno) e eventos sem os tipos de nota (a nota em si já entra). Da mais
-- nova para a mais antiga; cursor pela chave (criado_em, tipo, id).
create or replace function public.ler_atividade_do_registro(
  p_tarefa_id bigint,
  p_filtro text,
  p_antes jsonb,
  p_limite integer
) returns jsonb
language plpgsql stable security invoker set search_path = '' -- ler_atividade_do_registro
as $$
declare
  v_antes text[];
  v_itens jsonb;
  v_proximo jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_filtro is null or p_filtro not in ('tudo', 'notas', 'mudancas') then
    raise exception 'filtro fora da lista' using errcode = '22023';
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 50 then
    raise exception 'limite fora da faixa' using errcode = '22023';
  end if;
  if p_antes is not null and jsonb_typeof(p_antes) <> 'null' then
    if jsonb_typeof(p_antes) <> 'array' or jsonb_array_length(p_antes) <> 3
       or exists (select 1 from jsonb_array_elements(p_antes) e
                   where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') > 64) then
      raise exception 'cursor fora da forma' using errcode = '22023';
    end if;
    v_antes := array(select jsonb_array_elements_text(p_antes));
  end if;
  if not exists (select 1 from public.tarefas t where t.id = p_tarefa_id) then
    return null;
  end if;

  with itens as (
    select 'nota_publica'::text as tipo, n.id, n.criado_em, n.autor_id as ator_id,
             case when n.excluida_em is null and n.oculta_em is null then n.corpo end as corpo,
           n.editada_em, n.excluida_em, n.oculta_em, null::text as resumo, null::text as tipo_evento
      from public.notas_publicas n
     where n.tarefa_id = p_tarefa_id and p_filtro in ('tudo', 'notas')
    union all
    select 'nota_privada', n.id, n.criado_em, n.autor_id,
             case when n.excluida_em is null and n.oculta_em is null then n.corpo end as corpo,
           n.editada_em, n.excluida_em, n.oculta_em, null, null
      from public.notas_privadas n
     where n.tarefa_id = p_tarefa_id and p_filtro in ('tudo', 'notas')
    union all
    select 'evento', e.id, e.criado_em, e.ator_id, null, null, null, null, e.resumo, e.tipo_evento
      from public.eventos_atividade e
     where e.tarefa_id = p_tarefa_id and p_filtro in ('tudo', 'mudancas')
       and e.tipo_evento not in ('nota_publica', 'nota_privada')
  ), chaveada as (
    select i.*, array[to_char(i.criado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), i.tipo,
                      lpad(i.id::text, 20, '0')] as k
      from itens i
  ), pagina as (
    select c.*, row_number() over (order by c.k[1] collate "C" desc, c.k[2] collate "C" desc, c.k[3] collate "C" desc) as ordem
      from chaveada c
     where v_antes is null
        or (c.k[1] collate "C", c.k[2] collate "C", c.k[3] collate "C")
           < (v_antes[1] collate "C", v_antes[2] collate "C", v_antes[3] collate "C")
     order by c.k[1] collate "C" desc, c.k[2] collate "C" desc, c.k[3] collate "C" desc
     limit p_limite + 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'tipo', p.tipo, 'id', p.id, 'criado_em', p.criado_em, 'ator_id', p.ator_id,
           'ator_nome', (select pe.nome from public.perfis pe where pe.id = p.ator_id),
           'corpo', p.corpo, 'editada_em', p.editada_em, 'excluida_em', p.excluida_em, 'oculta_em', p.oculta_em,
           'resumo', p.resumo, 'tipo_evento', p.tipo_evento) order by p.ordem) filter (where p.ordem <= p_limite), '[]'::jsonb),
         (select to_jsonb(p2.k) from pagina p2 where p2.ordem = p_limite
             and exists (select 1 from pagina p3 where p3.ordem = p_limite + 1))
    into v_itens, v_proximo
    from pagina p;

  return jsonb_build_object('itens', v_itens, 'cursor', v_proximo);
end;
$$;
revoke execute on function public.ler_atividade_do_registro(bigint, text, jsonb, integer) from public, anon, service_role;
grant execute on function public.ler_atividade_do_registro(bigint, text, jsonb, integer) to authenticated;
