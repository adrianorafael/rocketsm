-- =====================================================================
-- PEND-593 (R0311-01): as duas leituras de problema (security definer)
-- passam a aplicar, ao perfil isolado de demonstração, a mesma condição da
-- política restritiva tarefas_demo_isolado: lote no registro e grupo,
-- solicitante e responsável do lote. Antes, uma PTASK de grupo de fora
-- saía com o título e o nome do grupo. Vale para as listas; o próprio
-- problema continua lido por privado.pode_ver_tarefa. Cópias de 20261230100000, com a
-- mesma assinatura e forma de resposta (R10). Idempotente.
-- =====================================================================

-- A condição de tarefas_demo_isolado sem o ramo do perfil não isolado, que
-- quem chama testa antes. Sem grant: só funções definer a usam.
create or replace function privado.passa_restritiva_do_lote(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.tarefas t
     where t.id = p_tarefa_id and t.lote_demo_id is not null
       and (t.grupo_atribuido_id is null or privado.grupo_do_lote(t.grupo_atribuido_id))
       and (t.solicitante_id is null or privado.perfil_do_lote(t.solicitante_id))
       and (t.responsavel_id is null or privado.perfil_do_lote(t.responsavel_id))
  );
$$;
revoke execute on function privado.passa_restritiva_do_lote(bigint) from public, anon, authenticated, service_role;

create or replace function public.ler_problema_do_atendimento(p_numero text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v record;
  x record;
  v_uid uuid := auth.uid();
  v_total integer;
  v_incidentes jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select t.id, t.numero, t.tipo, t.estado, t.versao, t.grupo_atribuido_id, t.sensivel into v
    from public.tarefas t where t.numero = p_numero;
  if not found or v.tipo <> 'problema' or not privado.pode_ver_tarefa(v.id) then
    return null;
  end if;
  if not privado.pode_ler_interno(v.id) then
    return jsonb_build_object('id', v.id, 'numero', v.numero, 'estado', v.estado, 'versao', v.versao,
                              'pode_ler_interno', false);
  end if;
  select r.* into x from public.problemas r where r.id = v.id;

  select count(*) into v_total from public.vinculos_tarefas l
    join public.tarefas i on i.id = l.origem_id and i.tipo = 'incidente'
   where l.destino_id = v.id and l.tipo = 'causado_por';
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', i.id, 'numero', i.numero, 'titulo', i.titulo, 'estado', i.estado,
           'aberto_por', p.nome, 'aberto_em', i.criado_em) order by i.id), '[]'::jsonb)
    into v_incidentes
    from public.vinculos_tarefas l
    join public.tarefas i on i.id = l.origem_id and i.tipo = 'incidente'
    left join public.perfis p on p.id = i.aberto_por_id
        and (p.lote_demo_id is not null or not (select privado.perfil_demo_isolado()))
   where l.destino_id = v.id and l.tipo = 'causado_por'
       and (not privado.perfil_demo_isolado() or privado.passa_restritiva_do_lote(i.id)) -- incidentes
       and privado.pode_ver_tarefa(i.id);

  return jsonb_build_object(
    'id', v.id, 'numero', v.numero, 'estado', v.estado, 'versao', v.versao, 'pode_ler_interno', true,
    'sensivel', v.sensivel,
    'pode_atender', privado.pode_atender_tarefa(v.id),
    'coordena', coalesce(privado.coordena_grupo(v.grupo_atribuido_id), false),
    'analise', jsonb_build_object(
      'causa_raiz', x.causa_raiz, 'metodo', x.metodo_analise, 'contorno', x.solucao_contorno,
      'solucao_definitiva', x.solucao_definitiva, 'justificativa_sem_mudanca', x.justificativa_sem_mudanca,
      'artigo_id', x.artigo_erro_conhecido_id),
    'causa_identificada', (
      select jsonb_build_object('em', e.criado_em, 'por', p.nome)
        from public.eventos_atividade e
        left join public.perfis p on p.id = e.ator_id
        and (p.lote_demo_id is not null or not (select privado.perfil_demo_isolado()))
       where e.tarefa_id = v.id and e.tipo_evento = 'estado_alterado' and e.dados ->> 'para' = 'causa_identificada'
         and v.estado not in ('novo', 'em_analise')
       order by e.criado_em desc, e.id desc limit 1),
    'incidentes', v_incidentes,
    'incidentes_ocultos', v_total - jsonb_array_length(v_incidentes),
    'mudancas_causadoras', coalesce((
      select jsonb_agg(jsonb_build_object(
             'id', c.id, 'numero', c.numero, 'titulo', c.titulo, 'estado', c.estado,
             'resultado', case when privado.pode_ler_interno(m.id) or privado.aprova_a_mudanca(m.id) or privado.tem_papel('administrador') then m.resultado end)
             order by c.id)
        from public.vinculos_tarefas l
        join public.tarefas c on c.id = l.destino_id and c.tipo = 'mudanca'
        join public.mudancas m on m.id = c.id
       where l.origem_id = v.id and l.tipo = 'causado_por'
       and (not privado.perfil_demo_isolado() or privado.passa_restritiva_do_lote(c.id)) -- causadoras
       and privado.pode_ver_tarefa(c.id)), '[]'::jsonb),
    'mudancas_que_resolvem', coalesce((
      select jsonb_agg(jsonb_build_object(
             'id', c.id, 'numero', c.numero, 'titulo', c.titulo, 'estado', c.estado,
             'resultado', case when privado.pode_ler_interno(m.id) or privado.aprova_a_mudanca(m.id) or privado.tem_papel('administrador') then m.resultado end)
             order by c.id)
        from public.vinculos_tarefas l
        join public.tarefas c on c.id = l.origem_id and c.tipo = 'mudanca'
        join public.mudancas m on m.id = c.id
       where l.destino_id = v.id and l.tipo = 'resolve'
       and (not privado.perfil_demo_isolado() or privado.passa_restritiva_do_lote(c.id)) -- resolvem
       and privado.pode_ver_tarefa(c.id)), '[]'::jsonb),
    'tarefas', coalesce((
      select jsonb_agg(jsonb_build_object(
             'id', f.id, 'numero', f.numero, 'titulo', f.titulo, 'estado', f.estado,
             'grupo', g.nome, 'responsavel', p.nome) order by f.id)
        from public.tarefas f
        left join public.grupos g on g.id = f.grupo_atribuido_id
        and (g.lote_demo_id is not null or not (select privado.perfil_demo_isolado())) -- grupo de fora
        left join public.perfis p on p.id = f.responsavel_id
        and (p.lote_demo_id is not null or not (select privado.perfil_demo_isolado()))
       where f.pai_id = v.id
       and (not privado.perfil_demo_isolado() or privado.passa_restritiva_do_lote(f.id)) -- tarefas
       and privado.pode_ver_tarefa(f.id)), '[]'::jsonb),
    -- RF-PB20: o publicado; depois o rascunho da própria pessoa; depois o
    -- atualizado por último. A tela usa o primeiro.
    'artigos', coalesce((
      select jsonb_agg(jsonb_build_object(
             'id', a.id, 'numero', a.numero, 'titulo', a.titulo, 'estado', a.estado, 'versao', a.versao,
             'visibilidade', a.visibilidade, 'categoria_id', a.categoria_id, 'servico_id', a.servico_id,
             'resumo', a.resumo, 'palavras_chave', to_jsonb(a.palavras_chave), 'corpo', a.corpo,
             'sintomas', a.sintomas, 'causa', a.causa, 'contorno', a.contorno,
             'proprio', coalesce(a.autor_id = v_uid, false),
             'pode_editar', privado.pode_editar_artigo(a.id), 'pode_publicar', privado.pode_publicar_artigo(a.id))
             order by (a.estado = 'publicado') desc, coalesce(a.autor_id = v_uid, false) desc, a.atualizado_em desc, a.id desc)
        from public.artigos a
       where a.problema_id = v.id and a.erro_conhecido and a.estado <> 'arquivado'
         and (a.estado = 'publicado' or privado.le_bastidores_artigo(a.id))
         and (a.lote_demo_id is not null or not privado.perfil_demo_isolado())), '[]'::jsonb),
    'tem_rascunho_oculto', exists (
      select 1 from public.artigos a
       where a.problema_id = v.id and a.erro_conhecido and a.estado = 'rascunho'
         and not privado.le_bastidores_artigo(a.id)),
    'categorias', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome) order by c.nome, c.id)
        from public.categorias_conhecimento c
       where c.ativo and (privado.tem_papel('administrador') or privado.nivel_artigo_na_categoria(c.id) >= 2)), '[]'::jsonb)
  );
end;
$$;

create or replace function public.preparar_problema(p_numeros text[]) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_numero text;
  t record;
  v_itens jsonb := '[]'::jsonb;
  v_copia jsonb;
  v_sensivel boolean;
  v_interno boolean;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if cardinality(p_numeros) > 50 then
    raise exception 'até 50 incidentes' using errcode = '22023';
  end if;
  foreach v_numero in array coalesce(p_numeros, '{}') loop
    select x.id, x.tipo, x.estado, x.sensivel, x.titulo, x.descricao, x.servico_id, x.impacto, x.urgencia,
           x.grupo_atribuido_id
      into t from public.tarefas x where x.numero = v_numero and x.tipo = 'incidente';
    if not found or not privado.pode_ver_tarefa(t.id)
       or (privado.perfil_demo_isolado() and not privado.passa_restritiva_do_lote(t.id)) then
      v_itens := v_itens || jsonb_build_object('numero', v_numero, 'id', null, 'encontrado', false, 'estado', null,
                                               'ja_tem_problema', false, 'pode_vincular', false, 'sensivel', false);
      continue;
    end if;
    v_itens := v_itens || jsonb_build_object('numero', v_numero, 'id', t.id, 'encontrado', true, 'estado', t.estado,
      'ja_tem_problema', exists (select 1 from public.vinculos_tarefas l join public.tarefas d on d.id = l.destino_id
                                  where l.origem_id = t.id and l.tipo = 'causado_por' and d.tipo = 'problema'),
      'pode_vincular', privado.pode_atender_tarefa(t.id), 'sensivel', t.sensivel);
    if v_copia is null then
      v_sensivel := t.sensivel;
      v_interno := privado.pode_ler_interno(t.id);
      v_copia := jsonb_build_object('titulo', null, 'descricao', null, 'servico_id', null,
        'impacto', case when v_interno then t.impacto end, 'urgencia', case when v_interno then t.urgencia end,
        'grupo_id', case when v_interno then t.grupo_atribuido_id end);
      if not v_sensivel then
        v_copia := v_copia || jsonb_build_object('titulo', t.titulo, 'descricao', t.descricao, 'servico_id', t.servico_id);
      end if;
    end if;
  end loop;
  return jsonb_build_object('itens', v_itens, 'copia', v_copia);
end;
$$;
