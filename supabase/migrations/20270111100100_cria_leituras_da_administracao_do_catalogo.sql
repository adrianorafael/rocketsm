-- =====================================================================
-- Spec 0032 (entrega A), migração 2: apoio comum das RPCs do catálogo e as
-- quatro leituras da administração (seção 7.1).
--
-- Toda RPC desta spec é security definer, começa pela guarda única
-- (privado.entrar_na_administracao, que também recusa o perfil isolado,
-- C6) numa linha terminada em "-- <nome da RPC>", e só é executável pela
-- sessão (G0032-14). Respostas de forma fixa, lidas por esquema Zod estrito
-- em lib/dados/catalogo-administracao.ts: chave nova exige o esquema no
-- mesmo commit. Os horários de versão saem como texto.
-- =====================================================================

-- Recusa com o código estável no detail (CTRL-045: a tela traduz o código).
create or replace function privado.catalogo_recusa(p_errcode text, p_detalhe text) returns void
language plpgsql set search_path = ''
as $$
begin
  raise exception 'catálogo: %', p_detalhe using errcode = p_errcode, detail = p_detalhe;
end;
$$;

-- Lista fechada de chaves de uma entrada jsonb (22023 "chave").
create or replace function privado.catalogo_chaves(p jsonb, p_aceitas text[]) returns void
language plpgsql set search_path = ''
as $$
begin
  if p is null or jsonb_typeof(p) <> 'object'
     or exists (select 1 from jsonb_object_keys(p) k where not k = any (p_aceitas)) then
    perform privado.catalogo_recusa('22023', 'chave');
  end if;
end;
$$;

-- C2: com a demonstração no mesmo banco, a referência tem o lote do objeto.
create or replace function privado.catalogo_lote_igual(p_objeto uuid, p_ref uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select i.demo_dedicada from public.instalacao i limit 1), false)
      or p_objeto is not distinct from p_ref;
$$;

-- Ícones aceitos na categoria (a mesma lista de ICONES_DE_CATEGORIA, em
-- lib/dominio/catalogo/administracao.ts; tests/unit/catalogo-administracao.test.ts compara).
create or replace function privado.icones_de_categoria() returns text[]
language sql immutable set search_path = ''
as $$
  select array['inbox', 'laptop', 'monitor', 'wifi', 'key-round', 'lock', 'users', 'mail', 'package', 'wrench',
               'settings', 'shield-check', 'shopping-cart', 'book-open', 'ticket', 'message-square', 'folder-open',
               'bell', 'clock', 'user-check'];
$$;

-- Definição montada das linhas do rascunho (C3, item 8: omite chave nula).
create or replace function privado.definicao_do_rascunho(p_item_id bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'nome_tecnico', v.nome_tecnico, 'rotulo', v.rotulo, 'ajuda', v.ajuda, 'tipo', v.tipo,
           'obrigatoria', v.obrigatoria, 'obrigatoria_quando', v.obrigatoria_quando,
           'condicao_visibilidade', v.condicao_visibilidade, 'opcoes', v.opcoes, 'validacao', v.validacao,
           'sensivel', case when v.sensivel then true end))
         order by v.ordem, v.id), '[]'::jsonb)
    from public.variaveis_item v
   where v.item_catalogo_id = p_item_id;
$$;

-- Grupos que a tela oferece para o objeto do lote dado (C2).
create or replace function privado.grupos_do_catalogo(p_lote uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'finalidade', g.finalidade)
                            order by g.nome, g.id), '[]'::jsonb)
    from public.grupos g
   where g.ativo and privado.catalogo_lote_igual(p_lote, g.lote_demo_id);
$$;

revoke execute on function privado.catalogo_recusa(text, text), privado.catalogo_chaves(jsonb, text[]),
  privado.catalogo_lote_igual(uuid, uuid), privado.icones_de_categoria(), privado.definicao_do_rascunho(bigint),
  privado.grupos_do_catalogo(uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- TELA-209: itens da página (25), total, categorias e portais (também os
-- inativos).
-- ---------------------------------------------------------------------
create or replace function public.ler_catalogo_da_administracao(
  p_busca text default null, p_situacao text default null, p_portal_id bigint default null, p_pagina integer default 1)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_busca text := nullif(btrim(coalesce(p_busca, '')), '');
  v_pagina integer := greatest(coalesce(p_pagina, 1), 1);
  v_itens jsonb;
  v_total integer;
begin
  perform privado.entrar_na_administracao(null); -- ler_catalogo_da_administracao
  if p_situacao is not null and p_situacao not in ('publicado', 'rascunho') then
    perform privado.catalogo_recusa('22023', 'situacao');
  end if;
  if char_length(coalesce(v_busca, '')) > 100 then
    perform privado.catalogo_recusa('22023', 'busca');
  end if;
  with filtrados as (
    select i.*, c.nome as categoria, c.portal_id, p.nome as portal
      from public.itens_catalogo i
      left join public.categorias_catalogo c on c.id = i.categoria_id
      left join public.portais p on p.id = c.portal_id
     where (v_busca is null or i.nome ilike '%' || replace(replace(replace(v_busca, '\', '\\'), '%', '\%'), '_', '\_') || '%')
       and (p_situacao is null or i.publicado = (p_situacao = 'publicado'))
       and (p_portal_id is null or c.portal_id = p_portal_id)
  )
  select (select count(*) from filtrados),
         coalesce((select jsonb_agg(jsonb_build_object(
                    'id', f.id, 'nome', f.nome, 'categoria', f.categoria, 'portal', f.portal, 'portal_id', f.portal_id,
                    'publicado', f.publicado, 'publico_anonimo', f.publico_anonimo, 'sensivel', f.sensivel,
                    'versao', (select v.versao from public.versoes_formulario v where v.id = f.versao_formulario_atual_id),
                    'tem_rascunho', f.rascunho_salvo_em is not null, 'demonstracao', f.lote_demo_id is not null)
                    order by f.nome, f.id)
                   from (select * from filtrados order by nome, id offset (v_pagina - 1) * 25 limit 25) f), '[]'::jsonb)
    into v_total, v_itens;
  return jsonb_build_object(
    'itens', v_itens, 'total', v_total, 'pagina', v_pagina,
    'categorias', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'portal_id', c.portal_id, 'nome', c.nome, 'descricao', c.descricao, 'icone', c.icone,
        'ordem', c.ordem, 'ativo', c.ativo, 'atualizado_em', c.atualizado_em,
        'itens', (select count(*) from public.itens_catalogo i where i.categoria_id = c.id))
        order by c.portal_id, c.ordem, c.id) from public.categorias_catalogo c), '[]'::jsonb),
    'portais', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nome', p.nome, 'slug', p.slug, 'ativo', p.ativo, 'publico', p.publico, 'padrao', p.padrao)
        order by p.nome, p.id) from public.portais p), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------
-- TELA-210 a 212: o item com tudo que as abas mostram e as opções. Com
-- p_item_id nulo, só as opções (item novo). Item inexistente é nulo (404).
-- ---------------------------------------------------------------------
create or replace function public.ler_item_da_administracao(p_item_id bigint default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  i public.itens_catalogo;
  v_lote uuid;
  v_item jsonb;
begin
  perform privado.entrar_na_administracao(null); -- ler_item_da_administracao
  if p_item_id is not null then
    select * into i from public.itens_catalogo x where x.id = p_item_id;
    if not found then
      return null;
    end if;
    v_lote := i.lote_demo_id;
    v_item := jsonb_build_object(
      'id', i.id, 'nome', i.nome, 'descricao_curta', i.descricao_curta, 'descricao', i.descricao,
      'categoria_id', i.categoria_id, 'grupo_padrao_id', i.grupo_padrao_id, 'modelo_tarefas_id', i.modelo_tarefas_id,
      'por_pessoa', i.por_pessoa, 'aceita_outra_pessoa', i.aceita_outra_pessoa, 'quantidade_maxima', i.quantidade_maxima,
      'sensivel', i.sensivel, 'grupo_restrito_id', i.grupo_restrito_id, 'publico_anonimo', i.publico_anonimo,
      'publicado', i.publicado, 'demonstracao', i.lote_demo_id is not null, 'atualizado_em', i.atualizado_em,
      'portal_id', (select c.portal_id from public.categorias_catalogo c where c.id = i.categoria_id),
      'acessos', coalesce((select jsonb_agg(jsonb_build_object('grupo_id', a.grupo_id, 'nome', g.nome, 'pode_solicitar', a.pode_solicitar)
                             order by g.nome, g.id)
                             from public.acessos_item_catalogo a join public.grupos g on g.id = a.grupo_id
                            where a.item_catalogo_id = i.id), '[]'::jsonb),
      'grupos_sensiveis', coalesce((select jsonb_agg(s.grupo_id order by s.grupo_id) from public.grupos_acesso_sensivel s
                                     where s.item_catalogo_id = i.id), '[]'::jsonb),
      'tem_rascunho', i.rascunho_salvo_em is not null,
      'rascunho', case when i.rascunho_salvo_em is not null then privado.definicao_do_rascunho(i.id)
                       else coalesce((select v.definicao from public.versoes_formulario v where v.id = i.versao_formulario_atual_id), '[]'::jsonb) end,
      'versao_atual', (select jsonb_build_object('versao', v.versao, 'publicado_em', v.publicado_em)
                         from public.versoes_formulario v where v.id = i.versao_formulario_atual_id),
      'substituto', (select jsonb_build_object('id', p.id, 'nome', p.nome) from public.perfis p where p.id = i.aprovador_substituto_id),
      'niveis', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', n.id, 'nivel', n.nivel, 'modo', n.modo, 'prazo_horas', n.prazo_horas,
                   'exige_justificativa', n.exige_justificativa,
                   'regras', coalesce((select jsonb_agg(jsonb_build_object(
                       'tipo_aprovador', r.tipo_aprovador, 'grupo_id', r.grupo_id, 'pessoa_id', r.pessoa_id,
                       'pessoa', (select p.nome from public.perfis p where p.id = r.pessoa_id), 'servico_id', r.servico_id)
                       order by r.id) from public.regras_aprovacao r where r.nivel_id = n.id), '[]'::jsonb))
                   order by n.nivel) from public.niveis_aprovacao n where n.item_catalogo_id = i.id and n.ativo), '[]'::jsonb));
  end if;
  return jsonb_build_object(
    'item', v_item,
    'categorias', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'portal_id', c.portal_id,
                                                                'portal', p.nome, 'ativo', c.ativo)
                                             order by p.nome, c.ordem, c.id)
                              from public.categorias_catalogo c join public.portais p on p.id = c.portal_id
                             where (c.ativo or c.id = i.categoria_id) and privado.catalogo_lote_igual(v_lote, p.lote_demo_id)), '[]'::jsonb),
    'grupos', privado.grupos_do_catalogo(v_lote),
    'modelos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nome', m.nome) order by m.nome, m.id)
                           from public.modelos_tarefas m where m.ativo or m.id = i.modelo_tarefas_id), '[]'::jsonb),
    'servicos', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome) order by s.nome, s.id)
                            from public.servicos s where s.ativo), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------
-- TELA-213: a lista de modelos, ou um modelo com as etapas e os itens que
-- o usam (com as variáveis de cada um, para o aviso da RF-CA20).
-- ---------------------------------------------------------------------
create or replace function public.ler_modelos_de_tarefas_da_administracao(p_id bigint default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  m public.modelos_tarefas;
begin
  perform privado.entrar_na_administracao(null); -- ler_modelos_de_tarefas_da_administracao
  if p_id is null then
    return jsonb_build_object(
      'modelos', coalesce((select jsonb_agg(jsonb_build_object(
          'id', x.id, 'nome', x.nome, 'ativo', x.ativo,
          'etapas', (select count(distinct e.ordem) from public.etapas_modelo_tarefas e where e.modelo_id = x.id),
          'tarefas', (select count(*) from public.etapas_modelo_tarefas e where e.modelo_id = x.id),
          'itens', (select count(*) from public.itens_catalogo i where i.modelo_tarefas_id = x.id))
          order by x.nome, x.id) from public.modelos_tarefas x), '[]'::jsonb),
      'modelo', null, 'grupos', privado.grupos_do_catalogo(null));
  end if;
  select * into m from public.modelos_tarefas x where x.id = p_id;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'modelos', '[]'::jsonb,
    'modelo', jsonb_build_object(
      'id', m.id, 'nome', m.nome, 'descricao', m.descricao, 'ativo', m.ativo, 'atualizado_em', m.atualizado_em,
      'etapas', coalesce((select jsonb_agg(jsonb_build_object(
          'id', e.id, 'ordem', e.ordem, 'titulo', e.titulo, 'descricao', e.descricao, 'grupo_id', e.grupo_id,
          'grupo', (select g.nome from public.grupos g where g.id = e.grupo_id), 'condicao', e.condicao)
          order by e.ordem, e.id) from public.etapas_modelo_tarefas e where e.modelo_id = m.id), '[]'::jsonb),
      'itens', coalesce((select jsonb_agg(jsonb_build_object(
          'id', i.id, 'nome', i.nome,
          'variaveis', coalesce((select jsonb_agg(d ->> 'nome_tecnico')
                                   from public.versoes_formulario v, jsonb_array_elements(v.definicao) d
                                  where v.id = i.versao_formulario_atual_id), '[]'::jsonb))
          order by i.nome, i.id) from public.itens_catalogo i where i.modelo_tarefas_id = m.id), '[]'::jsonb)),
    'grupos', privado.grupos_do_catalogo(
      (select g.lote_demo_id from public.etapas_modelo_tarefas e join public.grupos g on g.id = e.grupo_id
        where e.modelo_id = m.id order by e.ordem, e.id limit 1)));
end;
$$;

-- ---------------------------------------------------------------------
-- TELA-214 e 215: a lista de portais, ou um portal com o público, os
-- outros portais e o que ficaria público (RF-CA23). Slug desconhecido é nulo.
-- ---------------------------------------------------------------------
create or replace function public.ler_portais_da_administracao(p_slug text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  p public.portais;
begin
  perform privado.entrar_na_administracao(null); -- ler_portais_da_administracao
  if p_slug is null then
    return jsonb_build_object(
      'portais', coalesce((select jsonb_agg(jsonb_build_object(
          'id', x.id, 'nome', x.nome, 'slug', x.slug, 'publico', x.publico, 'ativo', x.ativo, 'padrao', x.padrao,
          'restrito', exists (select 1 from public.publico_portal pp where pp.portal_id = x.id),
          'demonstracao', x.lote_demo_id is not null)
          order by x.padrao desc, x.nome, x.id) from public.portais x), '[]'::jsonb),
      'portal', null, 'grupos', privado.grupos_do_catalogo(null));
  end if;
  select * into p from public.portais x where x.slug = p_slug;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'portais', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'slug', x.slug,
                                                              'padrao', x.padrao, 'ativo', x.ativo) order by x.nome, x.id)
                           from public.portais x where x.id <> p.id), '[]'::jsonb),
    'portal', jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'slug', p.slug, 'descricao', p.descricao, 'publico', p.publico, 'ativo', p.ativo,
      'padrao', p.padrao, 'demonstracao', p.lote_demo_id is not null, 'atualizado_em', p.atualizado_em,
      'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome) order by g.nome, g.id)
                            from public.publico_portal pp join public.grupos g on g.id = pp.grupo_id
                           where pp.portal_id = p.id), '[]'::jsonb),
      'itens_publicos', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome) order by i.nome, i.id)
                                    from public.itens_catalogo i join public.itens_catalogo_portais ip on ip.item_catalogo_id = i.id
                                   where ip.portal_id = p.id and i.publicado and i.publico_anonimo and not i.sensivel), '[]'::jsonb),
      'artigos_publicos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'titulo', a.titulo) order by a.titulo, a.id)
                                      from public.artigos a join public.artigos_portais ap on ap.artigo_id = a.id
                                     where ap.portal_id = p.id and a.estado = 'publicado' and a.visibilidade = 'publico'), '[]'::jsonb)),
    'grupos', privado.grupos_do_catalogo(p.lote_demo_id));
end;
$$;

revoke execute on function public.ler_catalogo_da_administracao(text, text, bigint, integer),
  public.ler_item_da_administracao(bigint), public.ler_modelos_de_tarefas_da_administracao(bigint),
  public.ler_portais_da_administracao(text)
  from public, anon, service_role;
grant execute on function public.ler_catalogo_da_administracao(text, text, bigint, integer),
  public.ler_item_da_administracao(bigint), public.ler_modelos_de_tarefas_da_administracao(bigint),
  public.ler_portais_da_administracao(text)
  to authenticated;
