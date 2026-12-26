-- =====================================================================
-- Spec 0032 (entrega A), migração 3: categoria, item, publicação do item,
-- rascunho e publicação do formulário, e a cópia de
-- definir_grupos_sensiveis_item com o lote (C2).
--
-- Concorrência (C5): o pai é travado com "for no key update" antes de ler
-- ou gravar, a versão é comparada com "is distinct from" e o atualizado_em
-- do pai muda também quando só os filhos mudam. Recusas com o código no
-- detail (privado.catalogo_recusa).
-- =====================================================================

-- ---------------------------------------------------------------------
-- RF-CA05: categoria do catálogo (nome diferente de salvar_categoria, que
-- é das categorias de registro).
-- ---------------------------------------------------------------------
create or replace function public.salvar_categoria_do_catalogo(
  p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  c public.categorias_catalogo;
  v_portal bigint;
  v_icone text := nullif(btrim(coalesce(p_dados ->> 'icone', '')), '');
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_categoria_do_catalogo
  perform privado.catalogo_chaves(p_dados, array['portal_id', 'nome', 'descricao', 'icone', 'ativo']);
  if v_icone is not null and not v_icone = any (privado.icones_de_categoria()) then
    perform privado.catalogo_recusa('22023', 'icone');
  end if;
  if p_id is null then
    v_portal := (p_dados ->> 'portal_id')::bigint;
    perform 1 from public.portais p where p.id = v_portal for no key update;
    if not found then
      perform privado.catalogo_recusa('P0002', 'portal');
    end if;
    insert into public.categorias_catalogo (portal_id, nome, descricao, icone, ativo, ordem)
    values (v_portal, btrim(p_dados ->> 'nome'), nullif(btrim(coalesce(p_dados ->> 'descricao', '')), ''), v_icone,
            coalesce((p_dados ->> 'ativo')::boolean, true),
            coalesce((select max(x.ordem) + 1 from public.categorias_catalogo x where x.portal_id = v_portal), 1))
    returning * into c;
    perform privado.registrar_acao_de_pessoas('categoria_do_catalogo_criada', 'categorias_catalogo', c.id::text,
                                              jsonb_build_object('portal_id', c.portal_id));
  else
    select x.portal_id into v_portal from public.categorias_catalogo x where x.id = p_id;
    if not found then
      perform privado.catalogo_recusa('P0002', 'categoria');
    end if;
    perform 1 from public.portais p where p.id = v_portal for no key update;
    select * into c from public.categorias_catalogo x where x.id = p_id for no key update;
    if c.atualizado_em is distinct from p_atualizado_em then -- versao do pai
      perform privado.catalogo_recusa('40001', 'versao');
    end if;
    if p_dados ? 'portal_id' and (p_dados ->> 'portal_id')::bigint is distinct from c.portal_id then
      perform privado.catalogo_recusa('22023', 'portal_fixo');
    end if;
    update public.categorias_catalogo x
       set nome = btrim(p_dados ->> 'nome'), descricao = nullif(btrim(coalesce(p_dados ->> 'descricao', '')), ''),
           icone = v_icone, ativo = coalesce((p_dados ->> 'ativo')::boolean, x.ativo)
     where x.id = p_id
    returning * into c;
    perform privado.registrar_acao_de_pessoas('categoria_do_catalogo_alterada', 'categorias_catalogo', c.id::text,
                                              jsonb_build_object('ativo', c.ativo));
  end if;
  return jsonb_build_object('id', c.id, 'atualizado_em', c.atualizado_em);
end;
$$;

-- RF-CA04: "Subir" e "Descer" trocam a ordem com a vizinha do mesmo portal.
create or replace function public.mover_categoria_do_catalogo(
  p_id bigint, p_atualizado_em timestamptz, p_direcao text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  c public.categorias_catalogo;
  v public.categorias_catalogo;
  v_portal bigint;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- mover_categoria_do_catalogo
  if p_direcao is null or p_direcao not in ('subir', 'descer') then
    perform privado.catalogo_recusa('22023', 'direcao');
  end if;
  select x.portal_id into v_portal from public.categorias_catalogo x where x.id = p_id;
  if not found then
    perform privado.catalogo_recusa('P0002', 'categoria');
  end if;
  perform 1 from public.portais p where p.id = v_portal for no key update;
  select * into c from public.categorias_catalogo x where x.id = p_id for no key update;
  if c.atualizado_em is distinct from p_atualizado_em then -- versao do pai
    perform privado.catalogo_recusa('40001', 'versao');
  end if;
  select * into v from public.categorias_catalogo x
   where x.portal_id = c.portal_id and x.id <> c.id
     and case when p_direcao = 'subir' then (x.ordem, x.id) < (c.ordem, c.id) else (x.ordem, x.id) > (c.ordem, c.id) end
   order by case when p_direcao = 'subir' then x.ordem end desc, case when p_direcao = 'subir' then x.id end desc,
            case when p_direcao = 'descer' then x.ordem end, case when p_direcao = 'descer' then x.id end
   limit 1
   for no key update;
  if not found then
    return jsonb_build_object('id', c.id, 'atualizado_em', c.atualizado_em, 'movida', false);
  end if;
  -- Ordem igual (categorias antigas) é desempatada pelo id.
  update public.categorias_catalogo x set ordem = case when x.id = c.id then v.ordem else c.ordem end
   where x.id in (c.id, v.id);
  if v.ordem = c.ordem then
    update public.categorias_catalogo x set ordem = x.ordem + 1 where x.id = case when p_direcao = 'subir' then v.id else c.id end;
  end if;
  perform privado.registrar_acao_de_pessoas('categoria_do_catalogo_movida', 'categorias_catalogo', c.id::text,
                                            jsonb_build_object('direcao', p_direcao));
  select * into c from public.categorias_catalogo x where x.id = p_id;
  return jsonb_build_object('id', c.id, 'atualizado_em', c.atualizado_em, 'movida', true);
end;
$$;

-- ---------------------------------------------------------------------
-- RF-CA09 e C4: o que falta para o item publicado. Lista de códigos.
-- ---------------------------------------------------------------------
create or replace function privado.faltas_para_publicar_item(p_item_id bigint) returns text[]
language sql stable security definer set search_path = ''
as $$
  select array_remove(array[
    case when not exists (select 1 from public.categorias_catalogo c where c.id = i.categoria_id and c.ativo) then 'categoria' end,
    case when not exists (select 1 from public.grupos g where g.id = i.grupo_padrao_id and g.ativo and g.finalidade = 'atendimento') then 'grupo_padrao' end, -- requisitos para publicar
    case when i.versao_formulario_atual_id is null then 'formulario' end, -- requisitos para publicar
    case when i.sensivel and not exists (select 1 from public.grupos g where g.id = i.grupo_restrito_id and g.ativo
                                                                    and g.finalidade = 'atendimento') then 'restrito' end
  ], null)
    from public.itens_catalogo i where i.id = p_item_id;
$$;

-- Item visível a anônimo agora (C1, item 3): publicado, marcado, não
-- sensível, sem "quem vê" e num portal público e ativo.
create or replace function privado.item_aberto_a_anonimo(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.item_vitrine_anonima(p_item_id)
     and exists (select 1 from public.itens_catalogo i
                   join public.categorias_catalogo c on c.id = i.categoria_id
                   join public.portais p on p.id = c.portal_id
                  where i.id = p_item_id and p.publico and p.ativo);
$$;

revoke execute on function privado.faltas_para_publicar_item(bigint), privado.item_aberto_a_anonimo(bigint)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- RF-CA07, C1, C2, C4 e C7: dados do item e "quem vê e solicita". Os dados
-- não têm rascunho: num item publicado valem na hora.
-- ---------------------------------------------------------------------
create or replace function public.salvar_item_do_catalogo(
  p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.itens_catalogo;
  v_antes public.itens_catalogo;
  v_lote uuid;
  v_portal public.portais;
  v_categoria public.categorias_catalogo;
  v_publico jsonb := p_dados -> 'publico';
  v_modo text;
  v_acessos jsonb;
  v_acessos_antes jsonb;
  v_sensiveis bigint[];
  v_sensiveis_antes bigint[];
  v_aberto_antes boolean := false;
  v_faltas text[];
  v_g bigint;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_item_do_catalogo
  perform privado.catalogo_chaves(p_dados, array['nome', 'descricao_curta', 'descricao', 'categoria_id', 'grupo_padrao_id', 'modelo_tarefas_id', 'por_pessoa', 'aceita_outra_pessoa', 'quantidade_maxima', 'sensivel', 'grupo_restrito_id', 'grupos_sensiveis', 'publico_anonimo', 'publico', 'confirma_publico', 'confirma_todos']); -- chaves do item
  -- Público do item (C4): modo todos (sem linha) ou grupos (lista não vazia).
  v_modo := v_publico ->> 'modo';
  if jsonb_typeof(v_publico) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(v_publico) k where k not in ('modo', 'grupos'))
     or v_modo is null or v_modo not in ('todos', 'grupos')
     or (v_modo = 'todos' and jsonb_array_length(coalesce(v_publico -> 'grupos', '[]'::jsonb)) > 0)
     or (v_modo = 'grupos' and (jsonb_typeof(v_publico -> 'grupos') is distinct from 'array'
                                or jsonb_array_length(v_publico -> 'grupos') > 200)) then
    perform privado.catalogo_recusa('22023', 'publico');
  end if;
  if v_modo = 'grupos' and jsonb_array_length(v_publico -> 'grupos') = 0 then -- grupos vazio
    perform privado.catalogo_recusa('22023', 'publico');
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('grupo_id', (g ->> 'grupo_id')::bigint,
                                               'pode_solicitar', coalesce((g ->> 'pode_solicitar')::boolean, true))
                            order by (g ->> 'grupo_id')::bigint), '[]'::jsonb)
    into v_acessos
    from jsonb_array_elements(coalesce(v_publico -> 'grupos', '[]'::jsonb)) g;
  if (select count(distinct a ->> 'grupo_id') from jsonb_array_elements(v_acessos) a) <> jsonb_array_length(v_acessos)
     or exists (select 1 from jsonb_array_elements(coalesce(v_publico -> 'grupos', '[]'::jsonb)) g
                 where jsonb_typeof(g) <> 'object'
                    or exists (select 1 from jsonb_object_keys(g) k where k not in ('grupo_id', 'pode_solicitar'))) then
    perform privado.catalogo_recusa('22023', 'publico');
  end if;
  if jsonb_typeof(coalesce(p_dados -> 'grupos_sensiveis', '[]'::jsonb)) <> 'array' then
    perform privado.catalogo_recusa('22023', 'grupos_sensiveis');
  end if;
  select coalesce(array_agg(distinct (g #>> '{}')::bigint order by (g #>> '{}')::bigint), '{}') into v_sensiveis
    from jsonb_array_elements(coalesce(p_dados -> 'grupos_sensiveis', '[]'::jsonb)) g;
  if cardinality(v_sensiveis) > 50 then
    perform privado.catalogo_recusa('22023', 'grupos_sensiveis');
  end if;

  if p_id is not null then
    select * into v_antes from public.itens_catalogo x where x.id = p_id for no key update;
    if not found then
      perform privado.catalogo_recusa('P0002', 'item');
    end if;
    if v_antes.atualizado_em is distinct from p_atualizado_em then -- versao do pai
      perform privado.catalogo_recusa('40001', 'versao');
    end if;
    v_lote := v_antes.lote_demo_id;
    v_aberto_antes := privado.item_aberto_a_anonimo(p_id);
    select coalesce(jsonb_agg(jsonb_build_object('grupo_id', a.grupo_id, 'pode_solicitar', a.pode_solicitar) order by a.grupo_id), '[]'::jsonb)
      into v_acessos_antes from public.acessos_item_catalogo a where a.item_catalogo_id = p_id;
    select coalesce(array_agg(s.grupo_id order by s.grupo_id), '{}') into v_sensiveis_antes
      from public.grupos_acesso_sensivel s where s.item_catalogo_id = p_id;
  else
    v_acessos_antes := '[]'::jsonb;
    v_sensiveis_antes := '{}';
  end if;

  -- Categoria e portal derivado (RF-CA07): o portal do item é o da categoria.
  select * into v_categoria from public.categorias_catalogo c where c.id = (p_dados ->> 'categoria_id')::bigint;
  if not found then
    perform privado.catalogo_recusa('23514', 'categoria');
  end if;
  select * into v_portal from public.portais p where p.id = v_categoria.portal_id;
  if not privado.catalogo_lote_igual(v_lote, v_portal.lote_demo_id) then -- lote igual
    perform privado.catalogo_recusa('23514', 'lote');
  end if;
  -- Grupos e modelo (C2 e C4).
  foreach v_g in array array_remove(array[(p_dados ->> 'grupo_padrao_id')::bigint, (p_dados ->> 'grupo_restrito_id')::bigint], null) loop
    if not exists (select 1 from public.grupos g where g.id = v_g and g.ativo and g.finalidade = 'atendimento') then
      perform privado.catalogo_recusa('23514', 'grupo');
    end if;
    if not privado.catalogo_lote_igual(v_lote, (select g.lote_demo_id from public.grupos g where g.id = v_g)) then -- lote igual
      perform privado.catalogo_recusa('23514', 'lote');
    end if;
  end loop;
  if coalesce((p_dados ->> 'sensivel')::boolean, false) and (p_dados ->> 'grupo_restrito_id') is null then
    perform privado.catalogo_recusa('23514', 'restrito');
  end if;
  if (p_dados ->> 'modelo_tarefas_id') is not null then
    if not exists (select 1 from public.modelos_tarefas m where m.id = (p_dados ->> 'modelo_tarefas_id')::bigint
                      and (m.ativo or m.id is not distinct from v_antes.modelo_tarefas_id)) then
      perform privado.catalogo_recusa('23514', 'modelo');
    end if;
    if exists (select 1 from public.etapas_modelo_tarefas e join public.grupos g on g.id = e.grupo_id
                where e.modelo_id = (p_dados ->> 'modelo_tarefas_id')::bigint
                  and not privado.catalogo_lote_igual(v_lote, g.lote_demo_id)) then
      perform privado.catalogo_recusa('23514', 'lote');
    end if;
  end if;
  foreach v_g in array v_sensiveis || array(select (a ->> 'grupo_id')::bigint from jsonb_array_elements(v_acessos) a) loop
    if not exists (select 1 from public.grupos g where g.id = v_g and g.ativo
                      and (g.finalidade = 'atendimento' or not v_g = any (v_sensiveis))) then
      perform privado.catalogo_recusa('23514', 'grupo');
    end if;
    if not privado.catalogo_lote_igual(v_lote, (select g.lote_demo_id from public.grupos g where g.id = v_g)) then -- lote igual
      perform privado.catalogo_recusa('23514', 'lote');
    end if;
  end loop;

  -- C1: "visível sem login" nunca com "quem vê" restrito, nem fora de item publicado.
  if coalesce((p_dados ->> 'publico_anonimo')::boolean, false) then
    if v_modo = 'grupos' then -- publico restrito
      perform privado.catalogo_recusa('23514', 'publico_restrito');
    end if;
    if not coalesce(v_antes.publicado, false) then
      perform privado.catalogo_recusa('23514', 'publico_sem_publicar');
    end if;
    if not coalesce(v_antes.publico_anonimo, false) and not coalesce((p_dados ->> 'confirma_publico')::boolean, false) then -- confirma publico
      perform privado.catalogo_recusa('23514', 'confirmacao_publico');
    end if;
  end if;
  -- C4: de "grupos" para "todos" é confirmado.
  if v_modo = 'todos' and jsonb_array_length(v_acessos_antes) > 0 and not coalesce((p_dados ->> 'confirma_todos')::boolean, false) then -- confirma todos
    perform privado.catalogo_recusa('23514', 'confirmacao_todos');
  end if;

  if p_id is null then
    insert into public.itens_catalogo (nome, categoria_id, publicado)
    values (btrim(p_dados ->> 'nome'), v_categoria.id, false)
    returning * into i;
  else
    i := v_antes;
  end if;
  update public.itens_catalogo x set
    nome = btrim(p_dados ->> 'nome'),
    descricao_curta = nullif(btrim(coalesce(p_dados ->> 'descricao_curta', '')), ''),
    descricao = nullif(btrim(coalesce(p_dados ->> 'descricao', '')), ''),
    categoria_id = v_categoria.id,
    grupo_padrao_id = (p_dados ->> 'grupo_padrao_id')::bigint,
    modelo_tarefas_id = (p_dados ->> 'modelo_tarefas_id')::bigint,
    por_pessoa = coalesce((p_dados ->> 'por_pessoa')::boolean, false),
    aceita_outra_pessoa = coalesce((p_dados ->> 'aceita_outra_pessoa')::boolean, true),
    quantidade_maxima = coalesce((p_dados ->> 'quantidade_maxima')::smallint, 1),
    sensivel = coalesce((p_dados ->> 'sensivel')::boolean, false),
    grupo_restrito_id = (p_dados ->> 'grupo_restrito_id')::bigint,
    publico_anonimo = coalesce((p_dados ->> 'publico_anonimo')::boolean, false),
    atualizado_em = now()
   where x.id = i.id
  returning * into i;
  -- Portal derivado: só a ligação com o portal da categoria.
  delete from public.itens_catalogo_portais ip where ip.item_catalogo_id = i.id and ip.portal_id <> v_portal.id; -- portal derivado
  insert into public.itens_catalogo_portais (item_catalogo_id, portal_id) values (i.id, v_portal.id) on conflict do nothing;
  -- Quem vê e solicita.
  delete from public.acessos_item_catalogo a where a.item_catalogo_id = i.id
     and not exists (select 1 from jsonb_array_elements(v_acessos) n where (n ->> 'grupo_id')::bigint = a.grupo_id);
  insert into public.acessos_item_catalogo (item_catalogo_id, grupo_id, pode_ver, pode_solicitar)
  select i.id, (n ->> 'grupo_id')::bigint, true, (n ->> 'pode_solicitar')::boolean from jsonb_array_elements(v_acessos) n
  on conflict (item_catalogo_id, grupo_id) do update set pode_ver = true, pode_solicitar = excluded.pode_solicitar
   where acessos_item_catalogo.pode_solicitar is distinct from excluded.pode_solicitar or not acessos_item_catalogo.pode_ver;
  -- Lista sensível: some ao desmarcar sensível (C7).
  if not i.sensivel then
    v_sensiveis := '{}'; -- limpa sensivel
  end if;
  delete from public.grupos_acesso_sensivel s where s.item_catalogo_id = i.id and not s.grupo_id = any (v_sensiveis);
  insert into public.grupos_acesso_sensivel (item_catalogo_id, grupo_id)
  select i.id, g from unnest(v_sensiveis) g
   where not exists (select 1 from public.grupos_acesso_sensivel s where s.item_catalogo_id = i.id and s.grupo_id = g);

  -- C4: item publicado continua com o que a publicação exige.
  if i.publicado then -- revalida
    v_faltas := privado.faltas_para_publicar_item(i.id);
    if cardinality(v_faltas) > 0 then
      perform privado.catalogo_recusa('23514', 'requisitos:' || array_to_string(v_faltas, ','));
    end if;
  end if;
  -- C1, item 3: o que passa a ser visível a anônimo é confirmado.
  if not v_aberto_antes and privado.item_aberto_a_anonimo(i.id) then
    if not coalesce((p_dados ->> 'confirma_publico')::boolean, false) then -- confirma publico
      perform privado.catalogo_recusa('23514', 'confirmacao_publico');
    end if;
    perform privado.registrar_acao_de_pessoas('item_tornado_publico', 'itens_catalogo', i.id::text, jsonb_build_object('portal_id', v_portal.id)); -- trilha
  end if;
  -- C7: trilha das tabelas sem gatilho e das ações destacadas.
  if v_acessos is distinct from v_acessos_antes then
    perform privado.registrar_acao_de_pessoas('acessos_do_item_alterados', 'itens_catalogo', i.id::text, jsonb_build_object('antes', v_acessos_antes, 'depois', v_acessos)); -- trilha
  end if;
  if v_sensiveis is distinct from v_sensiveis_antes or i.sensivel is distinct from v_antes.sensivel
     or i.grupo_restrito_id is distinct from v_antes.grupo_restrito_id then
    perform privado.registrar_acao_de_pessoas('acesso_sensivel_alterado', 'itens_catalogo', i.id::text, jsonb_build_object('sensivel', i.sensivel, 'grupo_restrito_id', i.grupo_restrito_id, 'antes', to_jsonb(v_sensiveis_antes), 'depois', to_jsonb(v_sensiveis))); -- trilha
  end if;
  if p_id is null then
    perform privado.registrar_acao_de_pessoas('item_do_catalogo_criado', 'itens_catalogo', i.id::text,
                                              jsonb_build_object('categoria_id', i.categoria_id));
  end if;
  return jsonb_build_object('id', i.id, 'atualizado_em', i.atualizado_em);
end;
$$;

-- ---------------------------------------------------------------------
-- RF-CA09: publicar e retirar do catálogo. Retirar desliga "visível sem
-- login" (publicar o item marcado não existe: o check exige publicado).
-- ---------------------------------------------------------------------
create or replace function public.publicar_item_do_catalogo(
  p_id bigint, p_atualizado_em timestamptz, p_publicado boolean, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.itens_catalogo;
  v_faltas text[];
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- publicar_item_do_catalogo
  select * into i from public.itens_catalogo x where x.id = p_id for no key update;
  if not found then
    perform privado.catalogo_recusa('P0002', 'item');
  end if;
  if i.atualizado_em is distinct from p_atualizado_em then -- versao do pai
    perform privado.catalogo_recusa('40001', 'versao');
  end if;
  if p_publicado is null then
    perform privado.catalogo_recusa('22023', 'publicado');
  end if;
  if p_publicado then
    v_faltas := privado.faltas_para_publicar_item(p_id);
    if cardinality(v_faltas) > 0 then
      perform privado.catalogo_recusa('23514', 'requisitos:' || array_to_string(v_faltas, ','));
    end if;
    update public.itens_catalogo x set publicado = true, atualizado_em = now() where x.id = p_id returning * into i;
  else
    update public.itens_catalogo x set publicado = false, publico_anonimo = false, atualizado_em = now()
     where x.id = p_id returning * into i;
  end if;
  return jsonb_build_object('id', i.id, 'atualizado_em', i.atualizado_em, 'publicado', i.publicado);
end;
$$;

-- ---------------------------------------------------------------------
-- RF-CA13: rascunho do formulário em variaveis_item (o solicitante não o
-- vê). Só nomes técnicos válidos e únicos e tamanhos; a definição inteira
-- é conferida na publicação.
-- ---------------------------------------------------------------------
create or replace function public.salvar_rascunho_do_formulario(
  p_item_id bigint, p_atualizado_em timestamptz, p_variaveis jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.itens_catalogo;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_rascunho_do_formulario
  select * into i from public.itens_catalogo x where x.id = p_item_id for no key update;
  if not found then
    perform privado.catalogo_recusa('P0002', 'item');
  end if;
  if i.atualizado_em is distinct from p_atualizado_em then -- versao do pai
    perform privado.catalogo_recusa('40001', 'versao');
  end if;
  if jsonb_typeof(p_variaveis) is distinct from 'array' or jsonb_array_length(p_variaveis) > 50
     or octet_length(p_variaveis::text) > 262144 then
    perform privado.catalogo_recusa('22023', 'variaveis');
  end if;
  if exists (select 1 from jsonb_array_elements(p_variaveis) v
              where jsonb_typeof(v) <> 'object'
                 or exists (select 1 from jsonb_object_keys(v) k
                             where k not in ('nome_tecnico', 'rotulo', 'ajuda', 'tipo', 'obrigatoria', 'obrigatoria_quando',
                                             'condicao_visibilidade', 'opcoes', 'validacao', 'sensivel'))
                 or coalesce(v ->> 'nome_tecnico', '') !~ '^[a-z][a-z0-9_]{0,59}$') then
    perform privado.catalogo_recusa('22023', 'variaveis');
  end if;
  if (select count(distinct v ->> 'nome_tecnico') from jsonb_array_elements(p_variaveis) v) <> jsonb_array_length(p_variaveis) then
    perform privado.catalogo_recusa('22023', 'nome_repetido');
  end if;
  delete from public.variaveis_item v where v.item_catalogo_id = p_item_id;
  insert into public.variaveis_item (item_catalogo_id, nome_tecnico, rotulo, ajuda, tipo, obrigatoria, sensivel, ordem,
                                     opcoes, validacao, condicao_visibilidade, obrigatoria_quando)
  select p_item_id, v ->> 'nome_tecnico', v ->> 'rotulo', nullif(v ->> 'ajuda', ''), v ->> 'tipo',
         coalesce((v ->> 'obrigatoria')::boolean, false), coalesce((v ->> 'sensivel')::boolean, false), n::smallint,
         nullif(v -> 'opcoes', 'null'::jsonb), nullif(v -> 'validacao', 'null'::jsonb),
         nullif(v -> 'condicao_visibilidade', 'null'::jsonb), nullif(v -> 'obrigatoria_quando', 'null'::jsonb)
    from jsonb_array_elements(p_variaveis) with ordinality e (v, n);
  update public.itens_catalogo x set rascunho_salvo_em = now(), atualizado_em = now() where x.id = p_item_id returning * into i;
  perform privado.registrar_acao_de_pessoas('rascunho_do_formulario_salvo', 'itens_catalogo', p_item_id::text,
                                            jsonb_build_object('variaveis', jsonb_array_length(p_variaveis)));
  return jsonb_build_object('id', i.id, 'atualizado_em', i.atualizado_em);
end;
$$;

-- ---------------------------------------------------------------------
-- RF-CA13 e C3: publica o rascunho como a versão N+1, depois de conferir a
-- definição inteira. Avisos (C9) não impedem.
-- ---------------------------------------------------------------------
create or replace function public.publicar_formulario_do_item(
  p_item_id bigint, p_atualizado_em timestamptz, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.itens_catalogo;
  v_def jsonb;
  v_problema jsonb;
  v_versao integer;
  v_id bigint;
  v_avisos jsonb := '[]'::jsonb;
  v_carrinhos integer;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- publicar_formulario_do_item
  select * into i from public.itens_catalogo x where x.id = p_item_id for no key update;
  if not found then
    perform privado.catalogo_recusa('P0002', 'item');
  end if;
  if i.atualizado_em is distinct from p_atualizado_em then -- versao do pai
    perform privado.catalogo_recusa('40001', 'versao');
  end if;
  if i.rascunho_salvo_em is null then
    perform privado.catalogo_recusa('23514', 'sem_rascunho');
  end if;
  v_def := privado.definicao_do_rascunho(p_item_id);
  v_problema := privado.problema_da_definicao(v_def);
  if v_problema is not null then -- valida a definicao
    perform privado.catalogo_recusa('23514', 'definicao:' || (v_problema ->> 'posicao') || ':' || (v_problema ->> 'codigo'));
  end if;
  select coalesce(max(v.versao), 0) + 1 into v_versao from public.versoes_formulario v where v.item_catalogo_id = p_item_id;
  insert into public.versoes_formulario (item_catalogo_id, versao, definicao, publicado_por)
  values (p_item_id, v_versao, v_def, auth.uid())
  returning id into v_id;
  -- Avisos (C9): usuário ou grupo obrigatório sempre; carrinhos com a versão
  -- antiga; item anônimo; condição do modelo sem a variável.
  if exists (select 1 from jsonb_array_elements(v_def) d
              where d ->> 'tipo' in ('usuario', 'grupo') and (d -> 'obrigatoria') = 'true'::jsonb and not (d ? 'obrigatoria_quando')) then
    v_avisos := v_avisos || '"pessoa_ou_grupo_obrigatorio"'::jsonb;
  end if;
  select count(*) into v_carrinhos from public.itens_carrinho c
   where c.item_catalogo_id = p_item_id and c.versao_formulario_id is distinct from v_id;
  if v_carrinhos > 0 then
    v_avisos := v_avisos || '"carrinhos_com_versao_antiga"'::jsonb;
  end if;
  if i.publico_anonimo then
    v_avisos := v_avisos || '"item_anonimo"'::jsonb;
  end if;
  if exists (select 1 from public.etapas_modelo_tarefas e, jsonb_array_elements(coalesce(e.condicao, '[]'::jsonb)) c
              where e.modelo_id = i.modelo_tarefas_id
                and not exists (select 1 from jsonb_array_elements(v_def) d where d ->> 'nome_tecnico' = c ->> 'variavel')) then
    v_avisos := v_avisos || '"condicao_do_modelo_sem_variavel"'::jsonb;
  end if;
  update public.itens_catalogo x set versao_formulario_atual_id = v_id, rascunho_salvo_em = null, atualizado_em = now()
   where x.id = p_item_id returning * into i;
  perform privado.registrar_acao_de_pessoas('formulario_publicado', 'itens_catalogo', p_item_id::text,
                                            jsonb_build_object('versao', v_versao));
  return jsonb_build_object('id', i.id, 'atualizado_em', i.atualizado_em, 'versao', v_versao,
                            'carrinhos', v_carrinhos, 'avisos', v_avisos);
end;
$$;

-- ---------------------------------------------------------------------
-- RF-330 com o lote (C2): cópia de 20261211100100 com a conferência do
-- lote dos grupos contra o do item.
-- ---------------------------------------------------------------------
create or replace function public.definir_grupos_sensiveis_item(p_item bigint, p_grupos bigint[], p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_novos bigint[];
  v_antes bigint[];
  v_lote uuid;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- definir_grupos_sensiveis_item
  select i.lote_demo_id into v_lote from public.itens_catalogo i where i.id = p_item for no key update;
  if not found then
    raise exception 'item não encontrado' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.itens_catalogo i where i.id = p_item and i.sensivel) then
    raise exception 'item não sensível' using errcode = '23514';
  end if;
  select coalesce(array_agg(distinct g order by g), '{}') into v_novos from unnest(coalesce(p_grupos, '{}')) g;
  if cardinality(v_novos) > 50 or exists (select 1 from unnest(v_novos) g
       where not exists (select 1 from public.grupos x where x.id = g and x.ativo and x.finalidade = 'atendimento')) then
    raise exception 'grupos inválidos' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(v_novos) g join public.grupos x on x.id = g
              where not privado.catalogo_lote_igual(v_lote, x.lote_demo_id)) then -- lote dos sensiveis
    perform privado.catalogo_recusa('23514', 'lote');
  end if;
  select coalesce(array_agg(s.grupo_id order by s.grupo_id), '{}') into v_antes
    from public.grupos_acesso_sensivel s where s.item_catalogo_id = p_item;
  delete from public.grupos_acesso_sensivel s where s.item_catalogo_id = p_item and not s.grupo_id = any (v_novos);
  insert into public.grupos_acesso_sensivel (item_catalogo_id, grupo_id)
  select p_item, g from unnest(v_novos) g
   where not exists (select 1 from public.grupos_acesso_sensivel s where s.item_catalogo_id = p_item and s.grupo_id = g);
  if v_antes is distinct from v_novos then
    perform privado.registrar_acao_de_pessoas('acesso_sensivel_alterado', 'itens_catalogo', p_item::text,
                                              jsonb_build_object('antes', to_jsonb(v_antes), 'depois', to_jsonb(v_novos)));
    update public.itens_catalogo i set atualizado_em = now() where i.id = p_item;
  end if;
  return jsonb_build_object('item_id', p_item, 'grupos', to_jsonb(v_novos));
end;
$$;

revoke execute on function public.salvar_categoria_do_catalogo(bigint, timestamptz, jsonb, uuid),
  public.mover_categoria_do_catalogo(bigint, timestamptz, text, uuid),
  public.salvar_item_do_catalogo(bigint, timestamptz, jsonb, uuid),
  public.publicar_item_do_catalogo(bigint, timestamptz, boolean, uuid),
  public.salvar_rascunho_do_formulario(bigint, timestamptz, jsonb, uuid),
  public.publicar_formulario_do_item(bigint, timestamptz, uuid),
  public.definir_grupos_sensiveis_item(bigint, bigint[], uuid)
  from public, anon, service_role;
grant execute on function public.salvar_categoria_do_catalogo(bigint, timestamptz, jsonb, uuid),
  public.mover_categoria_do_catalogo(bigint, timestamptz, text, uuid),
  public.salvar_item_do_catalogo(bigint, timestamptz, jsonb, uuid),
  public.publicar_item_do_catalogo(bigint, timestamptz, boolean, uuid),
  public.salvar_rascunho_do_formulario(bigint, timestamptz, jsonb, uuid),
  public.publicar_formulario_do_item(bigint, timestamptz, uuid),
  public.definir_grupos_sensiveis_item(bigint, bigint[], uuid)
  to authenticated;
