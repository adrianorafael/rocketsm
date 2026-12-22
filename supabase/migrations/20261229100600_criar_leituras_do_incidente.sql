-- =====================================================================
-- Spec 0024, leva A2 (RF-IN10, RF-IN11, RF-IN14, RF-IN16, C11, C12 e C15
-- do G1): a linha do tempo completa, o histórico de campos, a tarefa de
-- incidente e os formatos das notas do solicitante.
--
-- `ler_linha_do_tempo` e `ler_tarefa_de_incidente` são `security invoker`:
-- a RLS decide as linhas. `ler_historico_do_registro` é `security definer`
-- porque a trilha só é lida por auditor e administrador; a guarda, o lote,
-- a lista fechada de colunas e a máscara da LGPD moram nela.
-- `formatos_das_notas_do_incidente` é `security definer` com as recusas de
-- `ler_incidente_do_solicitante`. Linhas que as provas trocam têm forma
-- fixa e não se repetem neste cabeçalho.
--
-- R10: só funções e índice novos; o código da 0.26.0 não os chama.
-- Idempotente.
-- =====================================================================

-- Vínculo desfeito ou criado por outro lado: a trilha guarda a origem em
-- tarefa_id, e o destino só no corpo da linha.
create index if not exists idx_auditoria_destino_de_vinculo
  on public.auditoria ((coalesce(depois, antes) ->> 'destino_id')) where tabela = 'vinculos_tarefas';

create or replace function public.ler_linha_do_tempo(
  p_tarefa_id bigint,
  p_filtro text,
  p_notas_das_tarefas boolean,
  p_antes jsonb,
  p_limite integer
) returns jsonb
language plpgsql stable security invoker set search_path = '' -- ler_linha_do_tempo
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
  if not exists (select 1 from public.tarefas t where t.id = p_tarefa_id) or not privado.pode_ler_interno(p_tarefa_id) then
    return null;
  end if;

  with itens as (
    select 'nota_publica'::text as tipo, n.id, n.criado_em, n.autor_id, n.corpo, n.formato,
           n.editada_em, n.excluida_em, n.oculta_em, null::text as tarefa_numero, n.tarefa_id, n.origem
      from public.notas_publicas n
     where n.tarefa_id = p_tarefa_id and p_filtro in ('tudo', 'notas')
    union all
    select 'nota_privada', n.id, n.criado_em, n.autor_id, n.corpo, n.formato,
           n.editada_em, n.excluida_em, n.oculta_em, null, n.tarefa_id, n.origem
      from public.notas_privadas n
     where n.tarefa_id = p_tarefa_id and p_filtro in ('tudo', 'notas')
    union all
    -- Notas privadas das ITASK (RN-366), cada uma só para quem lê o
    -- interno da própria tarefa.
    select 'nota_privada', n.id, n.criado_em, n.autor_id, n.corpo, n.formato,
           n.editada_em, n.excluida_em, n.oculta_em, f.numero, n.tarefa_id, n.origem
      from public.tarefas f
      join public.notas_privadas n on n.tarefa_id = f.id
     where coalesce(p_notas_das_tarefas, false) and p_filtro in ('tudo', 'notas')
       and f.pai_id = p_tarefa_id and f.tipo = 'tarefa_incidente'
       and privado.pode_ler_interno(f.id)
    union all
    select 'evento', e.id, e.criado_em, e.ator_id, e.resumo, 'texto',
           null, null, null, null, e.tarefa_id, null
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
           'id', p.id, 'tipo', p.tipo, 'em', p.criado_em,
           'autor', (select pe.nome from public.perfis pe where pe.id = p.autor_id),
           'texto', case when p.excluida_em is null and p.oculta_em is null then p.corpo end,
           'formato', p.formato, 'privada', p.tipo = 'nota_privada',
           'editada_em', p.editada_em, 'excluida_em', p.excluida_em, 'oculta_em', p.oculta_em,
           'tarefa_numero', p.tarefa_numero, 'nota_id', case when p.tipo <> 'evento' then p.id end,
           -- O que editar_nota e excluir_nota aceitariam agora (RF-IN15).
           'alteravel', p.tipo <> 'evento' and coalesce(
              p.autor_id = auth.uid() and p.origem = 'app' and p.excluida_em is null and p.oculta_em is null
              and p.criado_em > now() - make_interval(mins => privado.janela_da_nota())
              and (select not privado.estado_terminal(t.tipo, t.estado)
                          and not (p.tipo = 'nota_publica' and t.tipo = 'incidente' and p.corpo like 'Solução: %')
                     from public.tarefas t where t.id = p.tarefa_id), false)
         ) order by p.ordem) filter (where p.ordem <= p_limite), '[]'::jsonb),
         (select to_jsonb(p2.k) from pagina p2 where p2.ordem = p_limite
             and exists (select 1 from pagina p3 where p3.ordem = p_limite + 1))
    into v_itens, v_proximo
    from pagina p;

  return jsonb_build_object('itens', v_itens, 'proximo', v_proximo);
end;
$$;
revoke execute on function public.ler_linha_do_tempo(bigint, text, boolean, jsonb, integer) from public, anon, service_role;
grant execute on function public.ler_linha_do_tempo(bigint, text, boolean, jsonb, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Histórico de campos (RF-IN11, C12). A trilha só é lida por dentro.
-- ---------------------------------------------------------------------
create or replace function public.ler_historico_do_registro(
  p_tarefa_id bigint,
  p_antes bigint,
  p_limite integer
) returns jsonb
language plpgsql stable security definer set search_path = '' -- ler_historico_do_registro
as $$
declare
  v_itens jsonb;
  v_proximo bigint;
  v_isolado boolean;
  v_lote uuid;
begin
  if auth.uid() is null or not privado.usuario_ativo() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not privado.mfa_satisfeito() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 50 then
    raise exception 'limite fora da faixa' using errcode = '22023';
  end if;
  if not privado.pode_ler_interno(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  v_isolado := privado.perfil_demo_isolado();
  v_lote := privado.meu_lote_demo();
  if v_isolado and not privado.tarefa_do_lote(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;

  with linhas as (
    select a.id, a.criado_em, a.ator_id, a.ator_tipo, a.tabela, a.operacao,
           case when a.operacao <> 'INSERT'
                then privado.mascarar_carga_auditoria(a.tabela, a.registro_id, a.tarefa_id, a.antes) end as antes,
           case when a.operacao <> 'DELETE'
                then privado.mascarar_carga_auditoria(a.tabela, a.registro_id, a.tarefa_id, a.depois) end as depois
      from public.auditoria a
     where (p_antes is null or a.id < p_antes)
       and ((a.tarefa_id = p_tarefa_id
             and a.tabela in ('tarefas', 'incidentes', 'notas_publicas', 'notas_privadas', 'vinculos_tarefas'))
            or (a.tabela = 'vinculos_tarefas' and coalesce(a.depois, a.antes) ->> 'destino_id' = p_tarefa_id::text))
  ), vinculo as (
    select l.*, coalesce(l.depois, l.antes) as carga,
           (coalesce(l.depois, l.antes) ->> 'origem_id')::bigint = p_tarefa_id as saida
      from linhas l where l.tabela = 'vinculos_tarefas'
  ), ponta as (
    select v.*, (v.carga ->> case when v.saida then 'destino_id' else 'origem_id' end)::bigint as outra
      from vinculo v
  ), visivel as (
    select p.*, t.numero from ponta p
      join public.tarefas t on t.id = p.outra
     where privado.pode_ver_tarefa(p.outra) and (not v_isolado or privado.tarefa_do_lote(p.outra))
  ), campos as (
    select l.id, l.criado_em, l.ator_id, l.ator_tipo,
           case l.operacao when 'INSERT' then 'inclusao' when 'DELETE' then 'exclusao' else 'alteracao' end as operacao,
           'registro'::text as objeto,
           coalesce((
             select jsonb_agg(jsonb_build_object('campo', k.campo,
                      'de', case when l.antes ->> k.campo is null then null else coalesce(
                              case k.campo
                                when 'grupo_atribuido_id' then (select g.nome from public.grupos g where g.id = (l.antes ->> k.campo)::bigint and (not v_isolado or g.lote_demo_id is not distinct from v_lote))
                                when 'responsavel_id' then (select p.nome from public.perfis p where p.id = (l.antes ->> k.campo)::uuid and (not v_isolado or p.lote_demo_id is not distinct from v_lote))
                                when 'solicitante_id' then (select p.nome from public.perfis p where p.id = (l.antes ->> k.campo)::uuid and (not v_isolado or p.lote_demo_id is not distinct from v_lote))
                                when 'categoria_id' then (select c.nome from public.categorias_registro c where c.id = (l.antes ->> k.campo)::bigint)
                                when 'servico_id' then (select s.nome from public.servicos s where s.id = (l.antes ->> k.campo)::bigint)
                                when 'motivo_cancelamento_id' then (select m.rotulo from public.motivos_cancelamento m where m.id = (l.antes ->> k.campo)::bigint)
                                when 'codigo_resolucao' then (select c.rotulo from public.codigos_resolucao c where c.codigo = l.antes ->> k.campo and c.tipo = 'incidente')
                                else left(l.antes ->> k.campo, 500) end, 'Sem nome') end,
                      'para', case when l.depois ->> k.campo is null then null else coalesce(
                              case k.campo
                                when 'grupo_atribuido_id' then (select g.nome from public.grupos g where g.id = (l.depois ->> k.campo)::bigint and (not v_isolado or g.lote_demo_id is not distinct from v_lote))
                                when 'responsavel_id' then (select p.nome from public.perfis p where p.id = (l.depois ->> k.campo)::uuid and (not v_isolado or p.lote_demo_id is not distinct from v_lote))
                                when 'solicitante_id' then (select p.nome from public.perfis p where p.id = (l.depois ->> k.campo)::uuid and (not v_isolado or p.lote_demo_id is not distinct from v_lote))
                                when 'categoria_id' then (select c.nome from public.categorias_registro c where c.id = (l.depois ->> k.campo)::bigint)
                                when 'servico_id' then (select s.nome from public.servicos s where s.id = (l.depois ->> k.campo)::bigint)
                                when 'motivo_cancelamento_id' then (select m.rotulo from public.motivos_cancelamento m where m.id = (l.depois ->> k.campo)::bigint)
                                when 'codigo_resolucao' then (select c.rotulo from public.codigos_resolucao c where c.codigo = l.depois ->> k.campo and c.tipo = 'incidente')
                                else left(l.depois ->> k.campo, 500) end, 'Sem nome') end) order by k.campo)
               from jsonb_object_keys(coalesce(l.antes, '{}'::jsonb) || coalesce(l.depois, '{}'::jsonb)) k(campo)
              where (l.antes -> k.campo) is distinct from (l.depois -> k.campo)
                and not (l.antes is null and coalesce(l.depois ->> k.campo, 'false') = 'false')
                and (l.tabela <> 'tarefas' or k.campo = any (array['estado', 'motivo_espera', 'prioridade', 'impacto', 'urgencia', 'grupo_atribuido_id', 'responsavel_id', 'categoria_id', 'servico_id', 'titulo', 'descricao', 'sistemas_afetados', 'solicitante_id', 'motivo_cancelamento_id']))
                and (l.tabela <> 'incidentes' or k.campo = any (array['incidente_grave', 'codigo_resolucao']))
           ), '[]'::jsonb) as mudancas
      from linhas l where l.tabela in ('tarefas', 'incidentes')
    union all
    select l.id, l.criado_em, l.ator_id, l.ator_tipo,
           case when l.operacao = 'INSERT' then 'inclusao'
                when l.antes ->> 'excluida_em' is null and l.depois ->> 'excluida_em' is not null then 'exclusao'
                else 'alteracao' end,
           case l.tabela when 'notas_publicas' then 'nota_publica' else 'nota_privada' end,
           '[]'::jsonb
      from linhas l where l.tabela in ('notas_publicas', 'notas_privadas')
    union all
    select v.id, v.criado_em, v.ator_id, v.ator_tipo,
           case when v.operacao = 'DELETE' then 'exclusao' else 'inclusao' end, 'vinculo',
           jsonb_build_array(jsonb_build_object(
             'campo', (v.carga ->> 'tipo') || case when v.saida then '' else '_entrada' end,
             'de', case when v.operacao = 'DELETE' then v.numero end,
             'para', case when v.operacao <> 'DELETE' then v.numero end))
      from visivel v
  ), pagina as (
    select c.*, row_number() over (order by c.id desc) as ordem
      from campos c
     where c.objeto <> 'registro' or jsonb_array_length(c.mudancas) > 0
     order by c.id desc
     limit p_limite + 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'em', p.criado_em,
           'quem', (select pe.nome from public.perfis pe where pe.id = p.ator_id and (not v_isolado or pe.lote_demo_id is not distinct from v_lote)),
           'tipo_de_ator', p.ator_tipo, 'operacao', p.operacao, 'objeto', p.objeto, 'mudancas', p.mudancas
         ) order by p.ordem) filter (where p.ordem <= p_limite), '[]'::jsonb),
         (select p2.id from pagina p2 where p2.ordem = p_limite
             and exists (select 1 from pagina p3 where p3.ordem = p_limite + 1))
    into v_itens, v_proximo
    from pagina p;

  return jsonb_build_object('itens', v_itens, 'proximo', v_proximo);
end;
$$;
revoke execute on function public.ler_historico_do_registro(bigint, bigint, integer) from public, anon, service_role;
grant execute on function public.ler_historico_do_registro(bigint, bigint, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Tarefa de incidente (TELA-109, só ITASK)
-- ---------------------------------------------------------------------
create or replace function public.ler_tarefa_de_incidente(p_numero text) returns jsonb
language plpgsql stable security invoker set search_path = '' -- ler_tarefa_de_incidente
as $$
declare
  v_uid uuid := auth.uid();
  t record;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not privado.eh_atendente() then -- ler_tarefa_de_incidente
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_numero is null or p_numero !~ '^[A-Z]{3,6}[0-9]{7,19}$' then
    return null;
  end if;
  select x.id, x.numero, x.tipo, x.pai_id, x.estado, x.motivo_espera, x.titulo, x.descricao,
         x.grupo_atribuido_id, x.responsavel_id, x.versao
    into t from public.tarefas x where x.numero = p_numero;
  if not found or t.tipo <> 'tarefa_incidente' or not privado.pode_ler_interno(t.id) then
    return null;
  end if;
  return jsonb_build_object(
    'id', t.id, 'numero', t.numero, 'versao', t.versao, 'estado', t.estado, 'titulo', t.titulo,
    'descricao', t.descricao, 'motivo_espera', t.motivo_espera,
    'terminal', privado.estado_terminal(t.tipo, t.estado),
    'grupo', (select g.nome from public.grupos g where g.id = t.grupo_atribuido_id),
    'grupo_id', t.grupo_atribuido_id,
    'responsavel', (select p.nome from public.perfis p where p.id = t.responsavel_id),
    'responsavel_id', t.responsavel_id,
    'pode_atender', privado.pode_atender_tarefa(t.id),
    'pode_assumir', privado.pode_atender_tarefa(t.id) and t.responsavel_id is null and t.grupo_atribuido_id is not null
                    and privado.pessoa_no_grupo(t.grupo_atribuido_id, v_uid)
                    and not privado.estado_terminal(t.tipo, t.estado),
    'pai', (select jsonb_build_object('numero', p.numero, 'titulo', p.titulo, 'estado', p.estado)
              from public.tarefas p where p.id = t.pai_id));
end;
$$;
revoke execute on function public.ler_tarefa_de_incidente(text) from public, anon, service_role;
grant execute on function public.ler_tarefa_de_incidente(text) to authenticated;

-- ---------------------------------------------------------------------
-- Formatos das notas do solicitante (RF-IN14, C15). As mesmas recusas de
-- ler_incidente_do_solicitante, devolvendo nulo.
-- ---------------------------------------------------------------------
create or replace function public.formatos_das_notas_do_incidente(p_numero text) returns jsonb
language plpgsql stable security definer set search_path = '' -- formatos_das_notas_do_incidente
as $$
declare
  v_uid uuid := auth.uid();
  v record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    return null;
  end if;
  select t.* into v from public.tarefas t where t.numero = upper(btrim(coalesce(p_numero, '')));
  if not found or v.tipo <> 'incidente'
     or v.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(v.id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v.id)) then
    return null;
  end if;
  return jsonb_build_object('ids', coalesce((
    select jsonb_agg(n.id order by n.id)
      from public.notas_publicas n
     where n.tarefa_id = v.id and n.formato = 'markdown_nota' and n.oculta_em is null and n.excluida_em is null), '[]'::jsonb));
end;
$$;
revoke execute on function public.formatos_das_notas_do_incidente(text) from public, anon, service_role;
grant execute on function public.formatos_das_notas_do_incidente(text) to authenticated;
