-- =====================================================================
-- Spec 0032 (entrega A), migração 4: aprovações do item (RF-CA16), modelo
-- de tarefas (RF-CA19) e portal (RF-CA21 a 23), com o lote (C2), as
-- confirmações (C1, C4), a concorrência (C5) e a trilha (C7).
-- =====================================================================

-- ---------------------------------------------------------------------
-- RF-CA16 e C4: níveis numerados e contíguos (até 10), regras (1 a 20) e
-- o substituto. Nível e regra sem mudança não são apagados (C7).
-- ---------------------------------------------------------------------
create or replace function public.salvar_aprovacoes_do_item(
  p_item_id bigint, p_atualizado_em timestamptz, p_niveis jsonb, p_substituto_id uuid,
  p_confirma_sem_aprovacao boolean default false, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.itens_catalogo;
  v_lote uuid;
  n jsonb;
  r jsonb;
  k integer := 0;
  v_nivel_id bigint;
  v_regras jsonb;
  v_antes jsonb;
  v_depois jsonb;
  v_tipo text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_aprovacoes_do_item
  select * into i from public.itens_catalogo x where x.id = p_item_id for no key update;
  if not found then
    perform privado.catalogo_recusa('P0002', 'item');
  end if;
  if i.atualizado_em is distinct from p_atualizado_em then -- versao do pai
    perform privado.catalogo_recusa('40001', 'versao');
  end if;
  v_lote := i.lote_demo_id;
  if jsonb_typeof(p_niveis) is distinct from 'array' or jsonb_array_length(p_niveis) > 10 then
    perform privado.catalogo_recusa('22023', 'niveis');
  end if;
  -- Forma, modo e regras de cada nível.
  for n in select x from jsonb_array_elements(p_niveis) x loop
    if jsonb_typeof(n) <> 'object'
       or exists (select 1 from jsonb_object_keys(n) c where c not in ('modo', 'prazo_horas', 'exige_justificativa', 'regras'))
       or jsonb_typeof(n -> 'regras') is distinct from 'array' or jsonb_array_length(n -> 'regras') not between 1 and 20 then
      perform privado.catalogo_recusa('22023', 'nivel');
    end if;
    if (n ->> 'modo') is null or (n ->> 'modo') not in ('todos', 'qualquer_um') then -- recusa do nivel
      perform privado.catalogo_recusa('22023', 'modo');
    end if;
    if coalesce((n ->> 'prazo_horas')::integer, 48) not between 1 and 720 then
      perform privado.catalogo_recusa('22023', 'prazo');
    end if;
    for r in select x from jsonb_array_elements(n -> 'regras') x loop
      v_tipo := r ->> 'tipo_aprovador';
      if jsonb_typeof(r) <> 'object'
         or exists (select 1 from jsonb_object_keys(r) c where c not in ('tipo_aprovador', 'grupo_id', 'pessoa_id', 'servico_id'))
         or v_tipo is null
         or v_tipo not in ('gestor_beneficiario', 'gestor_solicitante', 'dono_servico', 'grupo', 'pessoa_fixa')
         or ((r ->> 'grupo_id') is not null) <> (v_tipo = 'grupo')
         or ((r ->> 'pessoa_id') is not null) <> (v_tipo = 'pessoa_fixa')
         or ((r ->> 'servico_id') is not null) <> (v_tipo = 'dono_servico') then
        perform privado.catalogo_recusa('22023', 'regra');
      end if;
      if v_tipo = 'grupo' then
        if not exists (select 1 from public.grupos g where g.id = (r ->> 'grupo_id')::bigint and g.ativo and g.finalidade in ('atendimento', 'aprovacao')) then -- recusa do nivel
          perform privado.catalogo_recusa('23514', 'grupo');
        end if;
        if not privado.catalogo_lote_igual(v_lote, (select g.lote_demo_id from public.grupos g where g.id = (r ->> 'grupo_id')::bigint)) then
          perform privado.catalogo_recusa('23514', 'lote');
        end if;
      elsif v_tipo = 'pessoa_fixa' then
        if not exists (select 1 from public.perfis p where p.id = (r ->> 'pessoa_id')::uuid and p.ativo and p.anonimizado_em is null) then -- recusa do nivel
          perform privado.catalogo_recusa('23514', 'pessoa');
        end if;
        if not privado.catalogo_lote_igual(v_lote, (select p.lote_demo_id from public.perfis p where p.id = (r ->> 'pessoa_id')::uuid)) then
          perform privado.catalogo_recusa('23514', 'lote');
        end if;
      elsif v_tipo = 'dono_servico' then
        if not exists (select 1 from public.servicos s where s.id = (r ->> 'servico_id')::bigint and s.ativo) then
          perform privado.catalogo_recusa('23514', 'servico');
        end if;
        -- O serviço é dado real: só item real, e o dono com o lote do item.
        if not privado.catalogo_lote_igual(v_lote, null)
           or not privado.catalogo_lote_igual(v_lote, (select p.lote_demo_id from public.servicos s join public.perfis p on p.id = s.dono_id
                                                         where s.id = (r ->> 'servico_id')::bigint)) then
          perform privado.catalogo_recusa('23514', 'lote');
        end if;
      end if;
    end loop;
  end loop;
  if p_substituto_id is not null then
    if not exists (select 1 from public.perfis p where p.id = p_substituto_id and p.ativo and p.anonimizado_em is null) then
      perform privado.catalogo_recusa('23514', 'pessoa');
    end if;
    if not privado.catalogo_lote_igual(v_lote, (select p.lote_demo_id from public.perfis p where p.id = p_substituto_id)) then
      perform privado.catalogo_recusa('23514', 'lote');
    end if;
  end if;
  -- C4: tirar todos os níveis de um item publicado é confirmado.
  if jsonb_array_length(p_niveis) = 0 and i.publicado and not coalesce(p_confirma_sem_aprovacao, false) and exists (select 1 from public.niveis_aprovacao x where x.item_catalogo_id = p_item_id and x.ativo) then -- recusa do nivel
    perform privado.catalogo_recusa('23514', 'confirmacao_sem_aprovacao');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('nivel', x.nivel, 'modo', x.modo, 'prazo_horas', x.prazo_horas,
           'exige_justificativa', x.exige_justificativa,
           'regras', (select coalesce(jsonb_agg(jsonb_build_object('tipo_aprovador', y.tipo_aprovador, 'grupo_id', y.grupo_id,
                                                                   'pessoa_id', y.pessoa_id, 'servico_id', y.servico_id)
                                                order by y.tipo_aprovador, y.grupo_id, y.pessoa_id, y.servico_id), '[]'::jsonb)
                        from public.regras_aprovacao y where y.nivel_id = x.id)) order by x.nivel), '[]'::jsonb)
    into v_antes from public.niveis_aprovacao x where x.item_catalogo_id = p_item_id and x.ativo;

  for n in select x from jsonb_array_elements(p_niveis) x loop
    k := k + 1;
    select x.id into v_nivel_id from public.niveis_aprovacao x where x.item_catalogo_id = p_item_id and x.nivel = k;
    if v_nivel_id is null then
      insert into public.niveis_aprovacao (item_catalogo_id, nivel, modo, prazo_horas, exige_justificativa, ativo)
      values (p_item_id, k, n ->> 'modo', coalesce((n ->> 'prazo_horas')::smallint, 48),
              coalesce((n ->> 'exige_justificativa')::boolean, false), true)
      returning id into v_nivel_id;
    else
      update public.niveis_aprovacao x set modo = n ->> 'modo', prazo_horas = coalesce((n ->> 'prazo_horas')::smallint, 48),
             exige_justificativa = coalesce((n ->> 'exige_justificativa')::boolean, false), ativo = true
       where x.id = v_nivel_id
         and (x.modo, x.prazo_horas, x.exige_justificativa, x.ativo)
             is distinct from (n ->> 'modo', coalesce((n ->> 'prazo_horas')::smallint, 48),
                               coalesce((n ->> 'exige_justificativa')::boolean, false), true);
    end if;
    v_regras := n -> 'regras';
    delete from public.regras_aprovacao y where y.nivel_id = v_nivel_id
       and not exists (select 1 from jsonb_array_elements(v_regras) e
                        where e ->> 'tipo_aprovador' = y.tipo_aprovador
                          and (e ->> 'grupo_id')::bigint is not distinct from y.grupo_id
                          and (e ->> 'pessoa_id')::uuid is not distinct from y.pessoa_id
                          and (e ->> 'servico_id')::bigint is not distinct from y.servico_id);
    insert into public.regras_aprovacao (nivel_id, tipo_aprovador, grupo_id, pessoa_id, servico_id)
    select distinct v_nivel_id, e ->> 'tipo_aprovador', (e ->> 'grupo_id')::bigint, (e ->> 'pessoa_id')::uuid, (e ->> 'servico_id')::bigint
      from jsonb_array_elements(v_regras) e
     where not exists (select 1 from public.regras_aprovacao y where y.nivel_id = v_nivel_id
                          and y.tipo_aprovador = e ->> 'tipo_aprovador'
                          and y.grupo_id is not distinct from (e ->> 'grupo_id')::bigint
                          and y.pessoa_id is not distinct from (e ->> 'pessoa_id')::uuid
                          and y.servico_id is not distinct from (e ->> 'servico_id')::bigint);
  end loop;
  -- Os níveis além do último somem (fluxo_do_item fotografa no RITM, RN-097).
  delete from public.niveis_aprovacao x where x.item_catalogo_id = p_item_id and x.nivel > k;

  select coalesce(jsonb_agg(jsonb_build_object('nivel', x.nivel, 'modo', x.modo, 'prazo_horas', x.prazo_horas,
           'exige_justificativa', x.exige_justificativa,
           'regras', (select coalesce(jsonb_agg(jsonb_build_object('tipo_aprovador', y.tipo_aprovador, 'grupo_id', y.grupo_id,
                                                                   'pessoa_id', y.pessoa_id, 'servico_id', y.servico_id)
                                                order by y.tipo_aprovador, y.grupo_id, y.pessoa_id, y.servico_id), '[]'::jsonb)
                        from public.regras_aprovacao y where y.nivel_id = x.id)) order by x.nivel), '[]'::jsonb)
    into v_depois from public.niveis_aprovacao x where x.item_catalogo_id = p_item_id and x.ativo;

  update public.itens_catalogo x set aprovador_substituto_id = p_substituto_id, atualizado_em = now()
   where x.id = p_item_id returning * into i;
  if v_antes is distinct from v_depois then
    perform privado.registrar_acao_de_pessoas('aprovacao_do_item_alterada', 'itens_catalogo', p_item_id::text, jsonb_build_object('niveis_antes', jsonb_array_length(v_antes), 'niveis_depois', jsonb_array_length(v_depois))); -- trilha
  end if;
  return jsonb_build_object('id', i.id, 'atualizado_em', i.atualizado_em, 'niveis', jsonb_array_length(v_depois));
end;
$$;

-- ---------------------------------------------------------------------
-- RF-CA19 e C5: modelo e tarefas. Cada linha é uma tarefa; a mesma ordem é
-- a mesma etapa (em paralelo). Etapa com id é atualizada no lugar.
-- ---------------------------------------------------------------------
create or replace function public.salvar_modelo_de_tarefas(
  p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  m public.modelos_tarefas;
  v_etapas jsonb := p_dados -> 'etapas';
  e jsonb;
  v_lotes uuid[];
  v_maior integer;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_modelo_de_tarefas
  perform privado.catalogo_chaves(p_dados, array['nome', 'descricao', 'ativo', 'etapas']);
  if jsonb_typeof(v_etapas) is distinct from 'array' or jsonb_array_length(v_etapas) not between 1 and 100 then
    perform privado.catalogo_recusa('22023', 'etapas');
  end if;
  for e in select x from jsonb_array_elements(v_etapas) x loop
    if jsonb_typeof(e) <> 'object'
       or exists (select 1 from jsonb_object_keys(e) c where c not in ('id', 'ordem', 'titulo', 'descricao', 'grupo_id', 'condicao'))
       or coalesce((e ->> 'ordem')::integer, 0) not between 1 and 50 then
      perform privado.catalogo_recusa('22023', 'etapas');
    end if;
    if privado.problema_da_condicao(e -> 'condicao') is not null then
      perform privado.catalogo_recusa('22023', 'condicao');
    end if;
    if not exists (select 1 from public.grupos g where g.id = (e ->> 'grupo_id')::bigint and g.ativo and g.finalidade = 'atendimento') then
      perform privado.catalogo_recusa('23514', 'grupo');
    end if;
  end loop;
  -- Etapas contíguas de 1 a N: etapa sem tarefa não se salva.
  select max((x ->> 'ordem')::integer) into v_maior from jsonb_array_elements(v_etapas) x;
  if (select count(distinct (x ->> 'ordem')::integer) from jsonb_array_elements(v_etapas) x) <> v_maior then
    perform privado.catalogo_recusa('22023', 'etapas');
  end if;

  if p_id is null then
    insert into public.modelos_tarefas (nome, descricao, ativo)
    values (btrim(p_dados ->> 'nome'), nullif(btrim(coalesce(p_dados ->> 'descricao', '')), ''), coalesce((p_dados ->> 'ativo')::boolean, true))
    returning * into m;
  else
    select * into m from public.modelos_tarefas x where x.id = p_id for no key update;
    if not found then
      perform privado.catalogo_recusa('P0002', 'modelo');
    end if;
    if m.atualizado_em is distinct from p_atualizado_em then -- versao do pai
      perform privado.catalogo_recusa('40001', 'versao');
    end if;
    -- C5: id de etapa que não é deste modelo.
    if exists (select 1 from jsonb_array_elements(v_etapas) x where (x ->> 'id') is not null and not exists (select 1 from public.etapas_modelo_tarefas t where t.id = (x ->> 'id')::bigint and t.modelo_id = p_id)) then -- recusa do nivel
      perform privado.catalogo_recusa('22023', 'etapa');
    end if;
    update public.modelos_tarefas x set nome = btrim(p_dados ->> 'nome'),
           descricao = nullif(btrim(coalesce(p_dados ->> 'descricao', '')), ''),
           ativo = coalesce((p_dados ->> 'ativo')::boolean, x.ativo), atualizado_em = now()
     where x.id = p_id returning * into m;
  end if;
  -- C2: o lote do modelo é o lote comum dos grupos das etapas e dos itens que o usam.
  select array_agg(distinct l) into v_lotes from (
    select g.lote_demo_id as l from jsonb_array_elements(v_etapas) x join public.grupos g on g.id = (x ->> 'grupo_id')::bigint
    union all
    select i.lote_demo_id from public.itens_catalogo i where i.modelo_tarefas_id = m.id) t;
  if cardinality(v_lotes) > 1 and not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false) then
    perform privado.catalogo_recusa('23514', 'lote');
  end if;

  delete from public.etapas_modelo_tarefas t where t.modelo_id = m.id
     and not exists (select 1 from jsonb_array_elements(v_etapas) x where (x ->> 'id')::bigint = t.id);
  update public.etapas_modelo_tarefas t set ordem = (x ->> 'ordem')::smallint, titulo = btrim(x ->> 'titulo'),
         descricao = nullif(btrim(coalesce(x ->> 'descricao', '')), ''), grupo_id = (x ->> 'grupo_id')::bigint,
         condicao = nullif(x -> 'condicao', 'null'::jsonb)
    from jsonb_array_elements(v_etapas) x
   where t.modelo_id = m.id and t.id = (x ->> 'id')::bigint;
  insert into public.etapas_modelo_tarefas (modelo_id, ordem, titulo, descricao, grupo_id, condicao)
  select m.id, (x ->> 'ordem')::smallint, btrim(x ->> 'titulo'), nullif(btrim(coalesce(x ->> 'descricao', '')), ''),
         (x ->> 'grupo_id')::bigint, nullif(x -> 'condicao', 'null'::jsonb)
    from jsonb_array_elements(v_etapas) x where (x ->> 'id') is null;
  perform privado.registrar_acao_de_pessoas(case when p_id is null then 'modelo_de_tarefas_criado' else 'modelo_de_tarefas_alterado' end,
                                            'modelos_tarefas', m.id::text,
                                            jsonb_build_object('tarefas', jsonb_array_length(v_etapas), 'ativo', m.ativo));
  return jsonb_build_object('id', m.id, 'atualizado_em', m.atualizado_em);
end;
$$;

-- ---------------------------------------------------------------------
-- RF-CA21 a 23, C1, C4, C5 e C9: o portal. Ordem que respeita o gatilho do
-- público restrito: tira o público antes de abrir, fecha antes de pôr grupos.
-- ---------------------------------------------------------------------
create or replace function public.salvar_portal(
  p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  p public.portais;
  v_antes public.portais;
  v_acesso jsonb := p_dados -> 'acesso';
  v_modo text;
  v_grupos bigint[];
  v_grupos_antes bigint[] := '{}';
  v_slug text := btrim(coalesce(p_dados ->> 'slug', ''));
  v_publico boolean := coalesce((p_dados ->> 'publico')::boolean, false);
  v_ativo boolean := coalesce((p_dados ->> 'ativo')::boolean, true);
  v_padrao boolean := coalesce((p_dados ->> 'padrao')::boolean, false);
  v_aberto_antes boolean := false;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_portal
  perform privado.catalogo_chaves(p_dados, array['nome', 'slug', 'descricao', 'publico', 'ativo', 'padrao', 'acesso', 'confirma_publico', 'confirma_todos']); -- chaves do portal
  v_modo := v_acesso ->> 'modo';
  if jsonb_typeof(v_acesso) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(v_acesso) k where k not in ('modo', 'grupos'))
     or v_modo is null or v_modo not in ('todos', 'grupos')
     or (v_modo = 'todos' and jsonb_array_length(coalesce(v_acesso -> 'grupos', '[]'::jsonb)) > 0)
     or (v_modo = 'grupos' and (jsonb_typeof(v_acesso -> 'grupos') is distinct from 'array'
                                or jsonb_array_length(v_acesso -> 'grupos') > 200)) then
    perform privado.catalogo_recusa('22023', 'acesso');
  end if;
  if v_modo = 'grupos' and jsonb_array_length(v_acesso -> 'grupos') = 0 then -- grupos vazio
    perform privado.catalogo_recusa('22023', 'acesso');
  end if;
  select coalesce(array_agg(distinct (g #>> '{}')::bigint order by (g #>> '{}')::bigint), '{}') into v_grupos
    from jsonb_array_elements(coalesce(v_acesso -> 'grupos', '[]'::jsonb)) g;
  -- C9: slug em kebab-case, até 60, nunca "novo".
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 60 or v_slug = 'novo' then
    perform privado.catalogo_recusa('22023', 'slug');
  end if;
  if v_publico and v_modo = 'grupos' then
    perform privado.catalogo_recusa('23514', 'publico_restrito');
  end if;

  if p_id is not null then
    select * into v_antes from public.portais x where x.id = p_id for no key update;
    if not found then
      perform privado.catalogo_recusa('P0002', 'portal');
    end if;
    if v_antes.atualizado_em is distinct from p_atualizado_em then -- versao do pai
      perform privado.catalogo_recusa('40001', 'versao');
    end if;
    v_aberto_antes := v_antes.publico and v_antes.ativo;
    select coalesce(array_agg(pp.grupo_id order by pp.grupo_id), '{}') into v_grupos_antes
      from public.publico_portal pp where pp.portal_id = p_id;
  end if;
  if exists (select 1 from public.portais x where x.slug = v_slug and x.id is distinct from p_id) then
    perform privado.catalogo_recusa('23505', 'slug');
  end if;
  if exists (select 1 from public.slugs_antigos_portal s where s.slug = v_slug and s.portal_id is distinct from p_id) then
    perform privado.catalogo_recusa('23505', 'slug_antigo');
  end if;
  if exists (select 1 from unnest(v_grupos) g where not exists (select 1 from public.grupos x where x.id = g and x.ativo)) then
    perform privado.catalogo_recusa('23514', 'grupo');
  end if;
  if exists (select 1 from unnest(v_grupos) g join public.grupos x on x.id = g where not privado.catalogo_lote_igual(v_antes.lote_demo_id, x.lote_demo_id)) then -- lote igual
    perform privado.catalogo_recusa('23514', 'lote');
  end if;
  -- O portal padrão: real, ativo; só sai de padrão quando outro entra.
  if v_padrao and (v_antes.lote_demo_id is not null or not v_ativo) then -- portal padrao
    perform privado.catalogo_recusa('23514', 'padrao');
  end if;
  if coalesce(v_antes.padrao, false) and (not v_padrao or not v_ativo) then -- portal padrao
    perform privado.catalogo_recusa('23514', 'padrao');
  end if;
  -- C1, item 3: abrir o portal a anônimo (criar, tornar público, reativar).
  if v_publico and v_ativo and not v_aberto_antes and not coalesce((p_dados ->> 'confirma_publico')::boolean, false) then -- confirma publico
    perform privado.catalogo_recusa('23514', 'confirmacao_publico');
  end if;
  -- C4: de grupos para todos os autenticados.
  if v_modo = 'todos' and cardinality(v_grupos_antes) > 0 and not v_publico and not coalesce((p_dados ->> 'confirma_todos')::boolean, false) then -- confirma todos
    perform privado.catalogo_recusa('23514', 'confirmacao_todos');
  end if;

  if v_padrao then
    update public.portais x set padrao = false where x.padrao and x.id is distinct from p_id;
  end if;
  if p_id is null then
    insert into public.portais (nome, slug, descricao, publico, ativo, padrao)
    values (btrim(p_dados ->> 'nome'), v_slug, nullif(btrim(coalesce(p_dados ->> 'descricao', '')), ''), false, v_ativo,
            v_padrao or not exists (select 1 from public.portais x))
    returning * into p;
  else
    if v_publico then
      delete from public.publico_portal pp where pp.portal_id = p_id;
    end if;
    update public.portais x set nome = btrim(p_dados ->> 'nome'), slug = v_slug,
           descricao = nullif(btrim(coalesce(p_dados ->> 'descricao', '')), ''), ativo = v_ativo, padrao = v_padrao,
           publico = case when v_publico then x.publico else false end, atualizado_em = now()
     where x.id = p_id returning * into p;
  end if;
  delete from public.publico_portal pp where pp.portal_id = p.id and not pp.grupo_id = any (v_grupos);
  insert into public.publico_portal (portal_id, grupo_id)
  select p.id, g from unnest(v_grupos) g on conflict do nothing;
  if v_publico then
    update public.portais x set publico = true, atualizado_em = now() where x.id = p.id returning * into p;
  end if;
  if p.publico and p.ativo and not v_aberto_antes then
    perform privado.registrar_acao_de_pessoas('portal_tornado_publico', 'portais', p.id::text, jsonb_build_object('slug', p.slug)); -- trilha
  end if;
  if v_grupos is distinct from v_grupos_antes then
    perform privado.registrar_acao_de_pessoas('publico_do_portal_alterado', 'portais', p.id::text,
                                              jsonb_build_object('antes', to_jsonb(v_grupos_antes), 'depois', to_jsonb(v_grupos)));
  end if;
  return jsonb_build_object('id', p.id, 'slug', p.slug, 'atualizado_em', p.atualizado_em);
end;
$$;

revoke execute on function public.salvar_aprovacoes_do_item(bigint, timestamptz, jsonb, uuid, boolean, uuid),
  public.salvar_modelo_de_tarefas(bigint, timestamptz, jsonb, uuid),
  public.salvar_portal(bigint, timestamptz, jsonb, uuid)
  from public, anon, service_role;
grant execute on function public.salvar_aprovacoes_do_item(bigint, timestamptz, jsonb, uuid, boolean, uuid),
  public.salvar_modelo_de_tarefas(bigint, timestamptz, jsonb, uuid),
  public.salvar_portal(bigint, timestamptz, jsonb, uuid)
  to authenticated;
