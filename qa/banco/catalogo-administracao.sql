-- =====================================================================
-- Spec 0032, entrega A: administração do catálogo, dos modelos de tarefas
-- e dos portais (ADC, prefixo c2f00000). Antes do configuracao.sql.
-- Recebe tests/fixtures/definicao-casos.json em :'definicao_casos' (a mesma
-- do Vitest, CT-CA01).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- ADC01 (C3): as duas portas da definição e da condição da etapa
-- ---------------------------------------------------------------------
create function pg_temp.adc_definicao(c jsonb) returns jsonb language sql as $$
  select case when c ? 'grande'
              then jsonb_build_array(jsonb_build_object('nome_tecnico', 'a', 'rotulo', 'A', 'tipo', 'texto',
                                                        'ajuda', repeat('x', (c ->> 'grande')::integer)))
              else c -> 'definicao' end;
$$;
select teste.ok('ADC01a definição: ' || (c ->> 'nome'),
  privado.problema_da_definicao(pg_temp.adc_definicao(c)) is not distinct from (case when jsonb_typeof(c -> 'esperado') = 'null' then null else c -> 'esperado' end))
  from jsonb_array_elements((:'definicao_casos')::jsonb -> 'casos') c;
select teste.ok('ADC01b condição da etapa: ' || (c ->> 'nome'),
  privado.problema_da_condicao(c -> 'condicao') is not distinct from (c ->> 'esperado'))
  from jsonb_array_elements((:'definicao_casos')::jsonb -> 'condicoes') c;
select teste.ok('ADC01c as fixtures têm casos', jsonb_array_length((:'definicao_casos')::jsonb -> 'casos') > 50
  and jsonb_array_length((:'definicao_casos')::jsonb -> 'condicoes') > 10);
-- Toda definição aceita roda em validar_respostas sem exceção (C3, fim).
select teste.ok('ADC01d toda definição aceita roda em validar_respostas',
  (select count(*) from jsonb_array_elements((:'definicao_casos')::jsonb -> 'casos') c
     cross join lateral privado.validar_respostas(pg_temp.adc_definicao(c), '{}'::jsonb, current_date, false) r
    where jsonb_typeof(c -> 'esperado') = 'null') > 5);

-- ---------------------------------------------------------------------
-- Fixtures c2f00000: 1 administradora, 2 agente, 3 pessoa inativa, 4
-- administradora de demonstração (perfil isolado), 5 aprovadora. Grupos:
-- atendimento, aprovação, inativo e do lote. A instalação fica com a
-- demonstração no mesmo banco (C2) e volta no fim.
-- ---------------------------------------------------------------------
-- As mesmas de administracao-telas.sql, para o arquivo rodar sozinho.
create or replace function teste.em(p text) returns text language sql immutable as $$
  select p || chr(64) || 'exemplo.invalid';
$$;
grant execute on function teste.em(text) to public;
create or replace function teste.estado(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
grant execute on function teste.estado(text) to public;
create or replace function teste.adc_id(p_n int) returns uuid language sql immutable as $$
  select ('c2f00000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
grant execute on function teste.adc_id(int) to public;
-- Executa num bloco que sempre se desfaz e devolve "sqlstate:detalhe"
-- ("P0001:" quando passou).
create or replace function teste.adc_recusa(p_sql text) returns text language plpgsql as $$
declare v_estado text; v_detalhe text;
begin
  begin
    execute 'do $x$ begin ' || p_sql || '; raise exception ''passou'' using errcode = ''P0001''; end $x$';
  exception when others then
    get stacked diagnostics v_estado = returned_sqlstate, v_detalhe = pg_exception_detail;
    return v_estado || ':' || coalesce(v_detalhe, '');
  end;
  return 'sem erro';
end $$;
grant execute on function teste.adc_recusa(text) to public;
-- Chama e guarda o resultado num ajuste da sessão.
create or replace function teste.adc_guarda(p_chave text, p_valor text) returns text language sql as $$
  select set_config('adc.' || p_chave, p_valor, false);
$$;
grant execute on function teste.adc_guarda(text, text) to public;

select set_config('adc.dedicada', (select demo_dedicada::text from public.instalacao), false);
select set_config('adc.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set demo_dedicada = false, mfa_obrigatorio_papeis = '{}' where id;
insert into public.lotes_demo (id, descricao, estado) values (teste.adc_id(99), 'Lote ADC', 'ativo');
insert into auth.users (id, email) select teste.adc_id(n), teste.em('adc' || n) from generate_series(1, 5) n;
insert into public.perfis (id, nome, email, lote_demo_id)
select teste.adc_id(n), 'ADC pessoa ' || n, teste.em('adc' || n), case when n = 4 then teste.adc_id(99) end
  from generate_series(1, 5) n;
update public.perfis set ativo = false where id = teste.adc_id(3);
insert into public.papeis_usuario (usuario_id, papel)
values (teste.adc_id(1), 'administrador'), (teste.adc_id(2), 'agente'), (teste.adc_id(4), 'administrador'),
       (teste.adc_id(5), 'agente');
insert into public.grupos (nome, finalidade) values ('ADC atendimento', 'atendimento'), ('ADC aprovação', 'aprovacao'),
  ('ADC inativo', 'atendimento'), ('ADC atendimento 2', 'atendimento');
insert into public.grupos (nome, finalidade, lote_demo_id) values ('ADC do lote', 'atendimento', teste.adc_id(99));
update public.grupos set ativo = false where nome = 'ADC inativo';
select teste.adc_guarda('g_at', (select id::text from public.grupos where nome = 'ADC atendimento')),
       teste.adc_guarda('g_at2', (select id::text from public.grupos where nome = 'ADC atendimento 2')),
       teste.adc_guarda('g_apr', (select id::text from public.grupos where nome = 'ADC aprovação')),
       teste.adc_guarda('g_ina', (select id::text from public.grupos where nome = 'ADC inativo')),
       teste.adc_guarda('g_lote', (select id::text from public.grupos where nome = 'ADC do lote'));

-- ---------------------------------------------------------------------
-- ADC02: a guarda única, o revoke e o filtro da leitura anônima (PEND-610)
-- ---------------------------------------------------------------------
select teste.como(teste.adc_id(2)::text, 'aal2'); set role authenticated;
select teste.ok('ADC02a agente não lê o catálogo', teste.estado('select public.ler_catalogo_da_administracao()') = '42501');
select teste.ok('ADC02b agente não lê o item', teste.estado('select public.ler_item_da_administracao(null)') = '42501');
select teste.ok('ADC02c agente não lê os modelos', teste.estado('select public.ler_modelos_de_tarefas_da_administracao(null)') = '42501');
select teste.ok('ADC02d agente não lê os portais', teste.estado('select public.ler_portais_da_administracao(null)') = '42501');
select teste.ok('ADC02e agente não salva item',
  teste.adc_recusa($q$perform public.salvar_item_do_catalogo(null, null, '{"nome":"x"}'::jsonb, null)$q$) like '42501:%');
select teste.ok('ADC02f agente não publica item',
  teste.adc_recusa($q$perform public.publicar_item_do_catalogo(1, now(), true, null)$q$) like '42501:%');
select teste.ok('ADC02g agente não salva rascunho',
  teste.adc_recusa($q$perform public.salvar_rascunho_do_formulario(1, now(), '[]'::jsonb, null)$q$) like '42501:%');
select teste.ok('ADC02h agente não publica formulário',
  teste.adc_recusa($q$perform public.publicar_formulario_do_item(1, now(), null)$q$) like '42501:%');
select teste.ok('ADC02i agente não salva categoria',
  teste.adc_recusa($q$perform public.salvar_categoria_do_catalogo(null, null, '{"nome":"x"}'::jsonb, null)$q$) like '42501:%');
select teste.ok('ADC02j agente não move categoria',
  teste.adc_recusa($q$perform public.mover_categoria_do_catalogo(1, now(), 'subir', null)$q$) like '42501:%');
select teste.ok('ADC02k agente não salva aprovações',
  teste.adc_recusa($q$perform public.salvar_aprovacoes_do_item(1, now(), '[]'::jsonb, null, false, null)$q$) like '42501:%');
select teste.ok('ADC02l agente não salva modelo',
  teste.adc_recusa($q$perform public.salvar_modelo_de_tarefas(null, null, '{}'::jsonb, null)$q$) like '42501:%');
select teste.ok('ADC02m agente não salva portal',
  teste.adc_recusa($q$perform public.salvar_portal(null, null, '{}'::jsonb, null)$q$) like '42501:%');
reset role;
select teste.como(teste.adc_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('ADC02n controle: administradora lê as quatro',
  public.ler_catalogo_da_administracao() ? 'itens' and public.ler_item_da_administracao(null) ? 'grupos'
  and public.ler_modelos_de_tarefas_da_administracao(null) ? 'modelos' and public.ler_portais_da_administracao(null) ? 'portais');
reset role;

-- Anônimo: item marcado com "quem vê" restrito não aparece (gravado pelo dono).
insert into public.portais (nome, slug, publico, ativo) values ('ADC vitrine', 'adc-vitrine', true, true);
insert into public.categorias_catalogo (portal_id, nome) select id, 'ADC vitrine' from public.portais where slug = 'adc-vitrine';
insert into public.itens_catalogo (nome, categoria_id, publicado, publico_anonimo)
select n, (select c.id from public.categorias_catalogo c join public.portais p on p.id = c.portal_id where p.slug = 'adc-vitrine'), true, true
  from unnest(array['ADC vitrine restrito', 'ADC vitrine aberto']) n;
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select i.id, p.id from public.itens_catalogo i, public.portais p where i.nome like 'ADC vitrine %' and p.slug = 'adc-vitrine';
insert into public.acessos_item_catalogo (item_catalogo_id, grupo_id, pode_ver, pode_solicitar)
select id, current_setting('adc.g_at')::bigint, true, true from public.itens_catalogo where nome = 'ADC vitrine restrito';
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.ok('ADC02p anônimo não lê item com quem vê restrito',
  not exists (select 1 from public.itens_catalogo where nome = 'ADC vitrine restrito')
  and not exists (select 1 from public.itens_catalogo_portais ip join public.itens_catalogo i on i.id = ip.item_catalogo_id
                   where i.nome = 'ADC vitrine restrito'));
select teste.ok('ADC02q controle: anônimo lê o item aberto',
  (select count(*) from public.itens_catalogo where nome = 'ADC vitrine aberto') = 1);
reset role;

-- O revoke (G0032-14): anon e service_role não executam as RPCs; ninguém
-- da sessão executa as funções novas de privado.
select teste.ok('ADC02z RPCs só para a sessão e privado fechado',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('ler_catalogo_da_administracao', 'ler_item_da_administracao',
      'ler_modelos_de_tarefas_da_administracao', 'ler_portais_da_administracao', 'salvar_categoria_do_catalogo',
      'mover_categoria_do_catalogo', 'salvar_item_do_catalogo', 'publicar_item_do_catalogo', 'salvar_rascunho_do_formulario',
      'publicar_formulario_do_item', 'salvar_aprovacoes_do_item', 'salvar_modelo_de_tarefas', 'salvar_portal',
      'definir_grupos_sensiveis_item', 'ler_identidade_do_portal', 'salvar_identidade_do_portal',
      'ler_marca_da_instalacao', 'salvar_marca_da_instalacao')) = 14 + 4 * :adc_tem_marca
  and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('ler_catalogo_da_administracao', 'ler_item_da_administracao',
      'ler_modelos_de_tarefas_da_administracao', 'ler_portais_da_administracao', 'salvar_categoria_do_catalogo',
      'mover_categoria_do_catalogo', 'salvar_item_do_catalogo', 'publicar_item_do_catalogo', 'salvar_rascunho_do_formulario',
      'publicar_formulario_do_item', 'salvar_aprovacoes_do_item', 'salvar_modelo_de_tarefas', 'salvar_portal',
      'definir_grupos_sensiveis_item', 'ler_identidade_do_portal', 'salvar_identidade_do_portal',
      'ler_marca_da_instalacao', 'salvar_marca_da_instalacao')
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute')
           or not has_function_privilege('authenticated', p.oid, 'execute')))
  and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'privado' and p.proname in ('problema_da_definicao', 'problema_da_condicao', 'catalogo_recusa',
      'catalogo_chaves', 'catalogo_lote_igual', 'icones_de_categoria', 'definicao_do_rascunho', 'grupos_do_catalogo',
      'faltas_para_publicar_item', 'item_aberto_a_anonimo', 'problema_da_variavel', 'problema_da_condicao_na_definicao')
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('service_role', p.oid, 'execute'))));

-- ---------------------------------------------------------------------
-- ADC03: categoria
-- ---------------------------------------------------------------------
insert into public.portais (nome, slug, publico, ativo) values ('ADC interno', 'adc-interno', false, true);
select teste.adc_guarda('p_int', (select id::text from public.portais where slug = 'adc-interno')),
       teste.adc_guarda('p_vit', (select id::text from public.portais where slug = 'adc-vitrine'));
select teste.como(teste.adc_id(1)::text, 'aal2'); set role authenticated;
select teste.adc_guarda('cat1', public.salvar_categoria_do_catalogo(null, null,
  jsonb_build_object('portal_id', current_setting('adc.p_int')::bigint, 'nome', 'ADC Acessos', 'icone', 'key-round'), null) ->> 'id');
select teste.adc_guarda('cat2', public.salvar_categoria_do_catalogo(null, null,
  jsonb_build_object('portal_id', current_setting('adc.p_int')::bigint, 'nome', 'ADC Equipamentos'), null) ->> 'id');
select teste.adc_guarda('cat_vit', public.salvar_categoria_do_catalogo(null, null,
  jsonb_build_object('portal_id', current_setting('adc.p_vit')::bigint, 'nome', 'ADC Pública'), null) ->> 'id');
reset role;
select teste.ok('ADC03a categorias criadas no fim da ordem',
  (select ordem from public.categorias_catalogo where id = current_setting('adc.cat2')::bigint)
  > (select ordem from public.categorias_catalogo where id = current_setting('adc.cat1')::bigint));
select teste.adc_guarda('cat1_em', (select atualizado_em::text from public.categorias_catalogo where id = current_setting('adc.cat1')::bigint));
set role authenticated;
select teste.ok('ADC03b categoria com versão velha',
  teste.adc_recusa(format($q$perform public.salvar_categoria_do_catalogo(%s, %L, '{"nome":"x"}'::jsonb, null)$q$,
    current_setting('adc.cat1'), (current_setting('adc.cat1_em')::timestamptz - interval '1 second')::text)) = '40001:versao');
select teste.ok('ADC03c ícone fora da lista',
  teste.adc_recusa(format($q$perform public.salvar_categoria_do_catalogo(%s, %L, '{"nome":"x","icone":"skull"}'::jsonb, null)$q$,
    current_setting('adc.cat1'), current_setting('adc.cat1_em'))) = '22023:icone');
select public.mover_categoria_do_catalogo(current_setting('adc.cat2')::bigint,
  (select atualizado_em from public.categorias_catalogo where id = current_setting('adc.cat2')::bigint), 'subir', null);
reset role;
select teste.ok('ADC03d subir troca a ordem com a vizinha',
  (select ordem from public.categorias_catalogo where id = current_setting('adc.cat2')::bigint)
  < (select ordem from public.categorias_catalogo where id = current_setting('adc.cat1')::bigint));

-- ---------------------------------------------------------------------
-- ADC04: dados do item e "quem vê"
-- ---------------------------------------------------------------------
create or replace function teste.adc_dados(p_extra jsonb default '{}'::jsonb) returns jsonb language sql stable as $$
  select jsonb_build_object('nome', 'ADC Notebook', 'categoria_id', current_setting('adc.cat1')::bigint,
                            'grupo_padrao_id', current_setting('adc.g_at')::bigint, 'publico', jsonb_build_object('modo', 'todos'))
         || p_extra;
$$;
grant execute on function teste.adc_dados(jsonb) to public;
create or replace function teste.adc_em() returns text language sql stable security definer as $$
  select atualizado_em::text from public.itens_catalogo where id = current_setting('adc.item')::bigint;
$$;
grant execute on function teste.adc_em() to public;
set role authenticated;
select teste.adc_guarda('item', public.salvar_item_do_catalogo(null, null, teste.adc_dados(), null) ->> 'id');
select teste.ok('ADC04a "visível sem login" com quem vê restrito',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(%s, %L, %L::jsonb, null)$q$, current_setting('adc.item'), teste.adc_em(),
    teste.adc_dados(jsonb_build_object('publico_anonimo', true, 'confirma_publico', true,
      'publico', jsonb_build_object('modo', 'grupos', 'grupos', jsonb_build_array(jsonb_build_object('grupo_id', current_setting('adc.g_at')::bigint)))))))
  = '23514:publico_restrito');
select teste.ok('ADC04b modo grupos sem grupo',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(%s, %L, %L::jsonb, null)$q$, current_setting('adc.item'), teste.adc_em(),
    teste.adc_dados('{"publico":{"modo":"grupos","grupos":[]}}'::jsonb))) = '22023:publico');
select teste.ok('ADC04c chave fora da lista',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(%s, %L, %L::jsonb, null)$q$, current_setting('adc.item'), teste.adc_em(),
    teste.adc_dados('{"lote_demo_id":null}'::jsonb))) = '22023:chave');
-- Quem vê: só o grupo de atendimento.
select public.salvar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  teste.adc_dados(jsonb_build_object('publico', jsonb_build_object('modo', 'grupos',
    'grupos', jsonb_build_array(jsonb_build_object('grupo_id', current_setting('adc.g_at')::bigint, 'pode_solicitar', false))))), null);
select teste.ok('ADC04e de grupos para todos sem confirmar',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(%s, %L, %L::jsonb, null)$q$, current_setting('adc.item'), teste.adc_em(),
    teste.adc_dados())) = '23514:confirmacao_todos');
-- Muda para a categoria de outro portal e confirma "todos".
select public.salvar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  teste.adc_dados(jsonb_build_object('categoria_id', current_setting('adc.cat_vit')::bigint, 'confirma_todos', true)), null);
reset role;
select teste.ok('ADC04d o portal é o da categoria',
  (select array_agg(portal_id) from public.itens_catalogo_portais where item_catalogo_id = current_setting('adc.item')::bigint)
  = array[current_setting('adc.p_vit')::bigint]
  and not exists (select 1 from public.acessos_item_catalogo where item_catalogo_id = current_setting('adc.item')::bigint));
-- Sensível com lista, depois desmarcado: a lista some.
set role authenticated;
select public.salvar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  teste.adc_dados(jsonb_build_object('categoria_id', current_setting('adc.cat1')::bigint, 'sensivel', true,
    'grupo_restrito_id', current_setting('adc.g_at')::bigint, 'grupos_sensiveis', jsonb_build_array(current_setting('adc.g_at2')::bigint))), null);
reset role;
select teste.ok('ADC04g a lista sensível gravada',
  exists (select 1 from public.grupos_acesso_sensivel where item_catalogo_id = current_setting('adc.item')::bigint));
set role authenticated;
select public.salvar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  teste.adc_dados(jsonb_build_object('grupos_sensiveis', jsonb_build_array(current_setting('adc.g_at2')::bigint))), null);
reset role;
select teste.ok('ADC04f desmarcar sensível apaga a lista',
  not exists (select 1 from public.grupos_acesso_sensivel where item_catalogo_id = current_setting('adc.item')::bigint));

-- ---------------------------------------------------------------------
-- ADC06: rascunho e publicação do formulário
-- ---------------------------------------------------------------------
set role authenticated;
select teste.ok('ADC06a rascunho com versão velha',
  teste.adc_recusa(format($q$perform public.salvar_rascunho_do_formulario(%s, %L, '[]'::jsonb, null)$q$, current_setting('adc.item'),
    (teste.adc_em()::timestamptz - interval '1 second')::text)) = '40001:versao');
select public.salvar_rascunho_do_formulario(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  '[{"nome_tecnico":"motivo","rotulo":"Motivo","tipo":"texto","sensivel":true}]'::jsonb, null);
select teste.ok('ADC06b publicar definição inválida',
  teste.adc_recusa(format($q$perform public.publicar_formulario_do_item(%s, %L, null)$q$, current_setting('adc.item'), teste.adc_em()))
  = '23514:definicao:1:sensivel');
select public.salvar_rascunho_do_formulario(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  '[{"nome_tecnico":"motivo","rotulo":"Motivo","tipo":"texto","obrigatoria":true},{"nome_tecnico":"gestor","rotulo":"Gestor","tipo":"usuario","obrigatoria":true}]'::jsonb, null);
select teste.adc_guarda('pub1', public.publicar_formulario_do_item(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz, null)::text);
reset role;
select teste.ok('ADC06c a versão 1 publicada, sem rascunho e com o aviso',
  (current_setting('adc.pub1')::jsonb ->> 'versao') = '1'
  and (current_setting('adc.pub1')::jsonb -> 'avisos') ? 'pessoa_ou_grupo_obrigatorio'
  and (select rascunho_salvo_em is null and versao_formulario_atual_id is not null from public.itens_catalogo where id = current_setting('adc.item')::bigint)
  and (select definicao -> 0 = '{"nome_tecnico":"motivo","rotulo":"Motivo","tipo":"texto","obrigatoria":true}'::jsonb
         from public.versoes_formulario v join public.itens_catalogo i on i.versao_formulario_atual_id = v.id
        where i.id = current_setting('adc.item')::bigint));

-- ---------------------------------------------------------------------
-- ADC05: publicação do item, confirmação do público e revalidação
-- ---------------------------------------------------------------------
set role authenticated;
select teste.adc_guarda('item2', public.salvar_item_do_catalogo(null, null,
  teste.adc_dados(jsonb_build_object('nome', 'ADC sem formulário', 'grupo_padrao_id', null)), null) ->> 'id');
select teste.ok('ADC05a publicar sem versão do formulário',
  teste.adc_recusa(format($q$perform public.publicar_item_do_catalogo(%s, %L, true, null)$q$, current_setting('adc.item2'),
    (select atualizado_em::text from public.itens_catalogo where id = current_setting('adc.item2')::bigint)))
  like '23514:requisitos:%formulario%');
select teste.ok('ADC05b publicar sem grupo padrão',
  teste.adc_recusa(format($q$perform public.publicar_item_do_catalogo(%s, %L, true, null)$q$, current_setting('adc.item2'),
    (select atualizado_em::text from public.itens_catalogo where id = current_setting('adc.item2')::bigint)))
  like '23514:requisitos:%grupo_padrao%');
select public.publicar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz, true, null);
select teste.ok('ADC05c marcar "visível sem login" sem confirmar',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(%s, %L, %L::jsonb, null)$q$, current_setting('adc.item'), teste.adc_em(),
    teste.adc_dados('{"publico_anonimo":true}'::jsonb))) = '23514:confirmacao_publico');
select public.salvar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  teste.adc_dados('{"publico_anonimo":true,"confirma_publico":true}'::jsonb), null);
select teste.ok('ADC05d mudar o item marcado para um portal público sem confirmar',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(%s, %L, %L::jsonb, null)$q$, current_setting('adc.item'), teste.adc_em(),
    teste.adc_dados(jsonb_build_object('publico_anonimo', true, 'categoria_id', current_setting('adc.cat_vit')::bigint))))
  = '23514:confirmacao_publico');
reset role;
update public.categorias_catalogo set ativo = false where id = current_setting('adc.cat2')::bigint;
set role authenticated;
select teste.ok('ADC05e item publicado não vai para categoria inativa',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(%s, %L, %L::jsonb, null)$q$, current_setting('adc.item'), teste.adc_em(),
    teste.adc_dados(jsonb_build_object('categoria_id', current_setting('adc.cat2')::bigint)))) = '23514:requisitos:categoria');
select teste.adc_guarda('pub_item', public.salvar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz,
  teste.adc_dados(jsonb_build_object('publico_anonimo', true, 'confirma_publico', true, 'categoria_id', current_setting('adc.cat_vit')::bigint)), null)::text);
reset role;
-- ---------------------------------------------------------------------
-- ADC13: a jornada inteira chega ao anônimo pelo portal público
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.ok('ADC13a anônimo lê o item publicado pela administração',
  exists (select 1 from public.itens_catalogo where id = current_setting('adc.item')::bigint)
  and exists (select 1 from public.itens_catalogo_portais where item_catalogo_id = current_setting('adc.item')::bigint));
reset role;
select teste.como(teste.adc_id(1)::text, 'aal2'); set role authenticated;
select public.publicar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz, false, null);
reset role;
select teste.ok('ADC13b retirar do catálogo desliga a marca',
  (select not publicado and not publico_anonimo from public.itens_catalogo where id = current_setting('adc.item')::bigint));

-- ---------------------------------------------------------------------
-- ADC07: aprovações do item (publicado de novo para a confirmação)
-- ---------------------------------------------------------------------
create or replace function teste.adc_niveis() returns jsonb language sql stable as $$
  select jsonb_build_array(
    jsonb_build_object('modo', 'todos', 'prazo_horas', 24, 'regras', jsonb_build_array(
      jsonb_build_object('tipo_aprovador', 'gestor_beneficiario'),
      jsonb_build_object('tipo_aprovador', 'grupo', 'grupo_id', current_setting('adc.g_apr')::bigint))),
    jsonb_build_object('modo', 'qualquer_um', 'regras', jsonb_build_array(
      jsonb_build_object('tipo_aprovador', 'pessoa_fixa', 'pessoa_id', teste.adc_id(5)))));
$$;
grant execute on function teste.adc_niveis() to public;
select teste.como(teste.adc_id(1)::text, 'aal2'); set role authenticated;
select public.publicar_item_do_catalogo(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz, true, null);
select teste.ok('ADC07a modo maioria',
  teste.adc_recusa(format($q$perform public.salvar_aprovacoes_do_item(%s, %L, %L::jsonb, null, false, null)$q$, current_setting('adc.item'),
    teste.adc_em(), '[{"modo":"maioria","regras":[{"tipo_aprovador":"gestor_beneficiario"}]}]')) = '22023:modo');
select teste.ok('ADC07b pessoa inativa',
  teste.adc_recusa(format($q$perform public.salvar_aprovacoes_do_item(%s, %L, %L::jsonb, null, false, null)$q$, current_setting('adc.item'),
    teste.adc_em(), jsonb_build_array(jsonb_build_object('modo', 'todos', 'regras', jsonb_build_array(
      jsonb_build_object('tipo_aprovador', 'pessoa_fixa', 'pessoa_id', teste.adc_id(3)))))::text)) = '23514:pessoa');
select teste.ok('ADC07c grupo inativo',
  teste.adc_recusa(format($q$perform public.salvar_aprovacoes_do_item(%s, %L, %L::jsonb, null, false, null)$q$, current_setting('adc.item'),
    teste.adc_em(), jsonb_build_array(jsonb_build_object('modo', 'todos', 'regras', jsonb_build_array(
      jsonb_build_object('tipo_aprovador', 'grupo', 'grupo_id', current_setting('adc.g_ina')::bigint))))::text)) = '23514:grupo');
select public.salvar_aprovacoes_do_item(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz, teste.adc_niveis(), teste.adc_id(5), false, null);
reset role;
select teste.adc_guarda('regras1', (select string_agg(r.id::text, ',' order by r.id) from public.regras_aprovacao r
  join public.niveis_aprovacao n on n.id = r.nivel_id where n.item_catalogo_id = current_setting('adc.item')::bigint));
set role authenticated;
select public.salvar_aprovacoes_do_item(current_setting('adc.item')::bigint, teste.adc_em()::timestamptz, teste.adc_niveis(), teste.adc_id(5), false, null);
reset role;
select teste.ok('ADC07e dois níveis, e salvar sem mudança não recria regra',
  (select count(*) from public.niveis_aprovacao where item_catalogo_id = current_setting('adc.item')::bigint and ativo) = 2
  and current_setting('adc.regras1') = (select string_agg(r.id::text, ',' order by r.id) from public.regras_aprovacao r
    join public.niveis_aprovacao n on n.id = r.nivel_id where n.item_catalogo_id = current_setting('adc.item')::bigint)
  and (select aprovador_substituto_id from public.itens_catalogo where id = current_setting('adc.item')::bigint) = teste.adc_id(5));
set role authenticated;
select teste.ok('ADC07d tirar todos os níveis do item publicado sem confirmar',
  teste.adc_recusa(format($q$perform public.salvar_aprovacoes_do_item(%s, %L, '[]'::jsonb, null, false, null)$q$, current_setting('adc.item'),
    teste.adc_em())) = '23514:confirmacao_sem_aprovacao');
reset role;

-- ---------------------------------------------------------------------
-- ADC08: modelo de tarefas
-- ---------------------------------------------------------------------
create or replace function teste.adc_modelo(p_etapas jsonb) returns jsonb language sql stable as $$
  select jsonb_build_object('nome', 'ADC Onboarding', 'etapas', p_etapas);
$$;
grant execute on function teste.adc_modelo(jsonb) to public;
set role authenticated;
select teste.adc_guarda('mod1', public.salvar_modelo_de_tarefas(null, null, teste.adc_modelo(jsonb_build_array(
  jsonb_build_object('ordem', 1, 'titulo', 'Criar conta', 'grupo_id', current_setting('adc.g_at')::bigint),
  jsonb_build_object('ordem', 1, 'titulo', 'Separar notebook', 'grupo_id', current_setting('adc.g_at2')::bigint),
  jsonb_build_object('ordem', 2, 'titulo', 'Entregar', 'grupo_id', current_setting('adc.g_at')::bigint,
    'condicao', '[{"variavel":"motivo","operador":"preenchida"}]'::jsonb))), null) ->> 'id');
select teste.adc_guarda('mod2', public.salvar_modelo_de_tarefas(null, null, teste.adc_modelo(jsonb_build_array(
  jsonb_build_object('ordem', 1, 'titulo', 'Outra', 'grupo_id', current_setting('adc.g_at')::bigint))), null) ->> 'id');
reset role;
select teste.ok('ADC08a modelo com duas etapas e três tarefas',
  (select count(*) from public.etapas_modelo_tarefas where modelo_id = current_setting('adc.mod1')::bigint) = 3
  and (select count(distinct ordem) from public.etapas_modelo_tarefas where modelo_id = current_setting('adc.mod1')::bigint) = 2);
select teste.adc_guarda('mod1_em', (select atualizado_em::text from public.modelos_tarefas where id = current_setting('adc.mod1')::bigint)),
       teste.adc_guarda('etapa_outro', (select min(id)::text from public.etapas_modelo_tarefas where modelo_id = current_setting('adc.mod2')::bigint));
set role authenticated;
select teste.ok('ADC08b modelo com versão velha',
  teste.adc_recusa(format($q$perform public.salvar_modelo_de_tarefas(%s, %L, %L::jsonb, null)$q$, current_setting('adc.mod1'),
    (current_setting('adc.mod1_em')::timestamptz - interval '1 second')::text,
    teste.adc_modelo(jsonb_build_array(jsonb_build_object('ordem', 1, 'titulo', 'x', 'grupo_id', current_setting('adc.g_at')::bigint)))::text))
  = '40001:versao');
select teste.ok('ADC08c etapa de outro modelo',
  teste.adc_recusa(format($q$perform public.salvar_modelo_de_tarefas(%s, %L, %L::jsonb, null)$q$, current_setting('adc.mod1'),
    current_setting('adc.mod1_em'), teste.adc_modelo(jsonb_build_array(jsonb_build_object('id', current_setting('adc.etapa_outro')::bigint,
      'ordem', 1, 'titulo', 'x', 'grupo_id', current_setting('adc.g_at')::bigint)))::text)) = '22023:etapa');
select teste.ok('ADC08d condição inválida e etapa sem tarefa',
  teste.adc_recusa(format($q$perform public.salvar_modelo_de_tarefas(null, null, %L::jsonb, null)$q$,
    teste.adc_modelo(jsonb_build_array(jsonb_build_object('ordem', 1, 'titulo', 'x', 'grupo_id', current_setting('adc.g_at')::bigint,
      'condicao', '[]'::jsonb)))::text)) = '22023:condicao'
  and teste.adc_recusa(format($q$perform public.salvar_modelo_de_tarefas(null, null, %L::jsonb, null)$q$,
    teste.adc_modelo(jsonb_build_array(jsonb_build_object('ordem', 2, 'titulo', 'x', 'grupo_id', current_setting('adc.g_at')::bigint)))::text))
  = '22023:etapas');
reset role;
-- Editar no lugar: a tarefa com id continua, a que saiu some.
select teste.adc_guarda('mod1_etapas', (select jsonb_agg(jsonb_build_object('id', e.id, 'ordem', e.ordem, 'titulo', e.titulo || ' (revisto)', 'grupo_id', e.grupo_id)
                     order by e.id) from public.etapas_modelo_tarefas e where e.modelo_id = current_setting('adc.mod1')::bigint and e.ordem = 1)::text);
set role authenticated;
select public.salvar_modelo_de_tarefas(current_setting('adc.mod1')::bigint, current_setting('adc.mod1_em')::timestamptz,
  teste.adc_modelo(current_setting('adc.mod1_etapas')::jsonb), null);
reset role;
select teste.ok('ADC08e editar mantém os ids e tira a que saiu',
  (select count(*) from public.etapas_modelo_tarefas where modelo_id = current_setting('adc.mod1')::bigint) = 2
  and (select bool_and(titulo like '%(revisto)') from public.etapas_modelo_tarefas where modelo_id = current_setting('adc.mod1')::bigint));

-- ---------------------------------------------------------------------
-- ADC10: portal
-- ---------------------------------------------------------------------
create or replace function teste.adc_portal(p_extra jsonb default '{}'::jsonb) returns jsonb language sql stable as $$
  select jsonb_build_object('nome', 'ADC Portal RH', 'slug', 'adc-rh', 'acesso', jsonb_build_object('modo', 'todos')) || p_extra;
$$;
grant execute on function teste.adc_portal(jsonb) to public;
create or replace function teste.adc_portal_em(p_slug text) returns text language sql stable security definer as $$
  select atualizado_em::text from public.portais where slug = p_slug;
$$;
grant execute on function teste.adc_portal_em(text) to public;
set role authenticated;
select teste.ok('ADC10a criar portal público sem confirmar',
  teste.adc_recusa(format($q$perform public.salvar_portal(null, null, %L::jsonb, null)$q$,
    teste.adc_portal('{"publico":true}'::jsonb)::text)) = '23514:confirmacao_publico');
select teste.adc_guarda('portal_rh', public.salvar_portal(null, null, teste.adc_portal(jsonb_build_object('acesso',
  jsonb_build_object('modo', 'grupos', 'grupos', jsonb_build_array(current_setting('adc.g_at')::bigint)))), null) ->> 'id');
select teste.ok('ADC10b portal com versão velha',
  teste.adc_recusa(format($q$perform public.salvar_portal(%s, %L, %L::jsonb, null)$q$, current_setting('adc.portal_rh'),
    (teste.adc_portal_em('adc-rh')::timestamptz - interval '1 second')::text, teste.adc_portal()::text)) = '40001:versao');
select teste.ok('ADC10c chave fora da lista',
  teste.adc_recusa(format($q$perform public.salvar_portal(%s, %L, %L::jsonb, null)$q$, current_setting('adc.portal_rh'),
    teste.adc_portal_em('adc-rh'), teste.adc_portal('{"cor_primaria":"#000000"}'::jsonb)::text)) = '22023:chave');
select teste.ok('ADC10e modo grupos sem grupo',
  teste.adc_recusa(format($q$perform public.salvar_portal(%s, %L, %L::jsonb, null)$q$, current_setting('adc.portal_rh'),
    teste.adc_portal_em('adc-rh'), teste.adc_portal('{"acesso":{"modo":"grupos","grupos":[]}}'::jsonb)::text)) = '22023:acesso');
select teste.ok('ADC10f de grupos para todos sem confirmar',
  teste.adc_recusa(format($q$perform public.salvar_portal(%s, %L, %L::jsonb, null)$q$, current_setting('adc.portal_rh'),
    teste.adc_portal_em('adc-rh'), teste.adc_portal()::text)) = '23514:confirmacao_todos');
select teste.ok('ADC10h slug reservado e slug de outro portal',
  teste.adc_recusa(format($q$perform public.salvar_portal(null, null, %L::jsonb, null)$q$, teste.adc_portal('{"slug":"novo"}'::jsonb)::text)) = '22023:slug'
  and teste.adc_recusa(format($q$perform public.salvar_portal(null, null, %L::jsonb, null)$q$, teste.adc_portal('{"slug":"adc-interno"}'::jsonb)::text)) = '23505:slug');
-- Tornar público (com a confirmação) e padrão.
select public.salvar_portal(current_setting('adc.portal_rh')::bigint, teste.adc_portal_em('adc-rh')::timestamptz,
  teste.adc_portal('{"publico":true,"confirma_publico":true,"padrao":true}'::jsonb), null);
reset role;
select teste.ok('ADC10d o portal ficou público, sem grupos e padrão único',
  (select publico and padrao from public.portais where slug = 'adc-rh')
  and not exists (select 1 from public.publico_portal where portal_id = current_setting('adc.portal_rh')::bigint)
  and (select count(*) from public.portais where padrao) = 1);
set role authenticated;
select teste.ok('ADC10g o portal padrão não deixa de ser padrão sozinho',
  teste.adc_recusa(format($q$perform public.salvar_portal(%s, %L, %L::jsonb, null)$q$, current_setting('adc.portal_rh'),
    teste.adc_portal_em('adc-rh'), teste.adc_portal('{"publico":true,"padrao":false}'::jsonb)::text)) = '23514:padrao');
reset role;

-- ---------------------------------------------------------------------
-- ADC11: lote igual (C2) e perfil isolado (C6)
-- ---------------------------------------------------------------------
insert into public.portais (nome, slug, publico, ativo, lote_demo_id) values ('ADC demo', 'adc-demo', false, true, teste.adc_id(99));
set role authenticated;
select teste.ok('ADC11a item real com grupo do lote',
  teste.adc_recusa(format($q$perform public.salvar_item_do_catalogo(null, null, %L::jsonb, null)$q$,
    teste.adc_dados(jsonb_build_object('grupo_padrao_id', current_setting('adc.g_lote')::bigint))::text)) = '23514:lote');
select teste.ok('ADC11b portal do lote com grupo real',
  teste.adc_recusa(format($q$perform public.salvar_portal(%s, %L, %L::jsonb, null)$q$,
    (select id from public.portais where slug = 'adc-demo'), teste.adc_portal_em('adc-demo'),
    jsonb_build_object('nome', 'ADC demo', 'slug', 'adc-demo', 'acesso', jsonb_build_object('modo', 'grupos',
      'grupos', jsonb_build_array(current_setting('adc.g_at')::bigint)))::text)) = '23514:lote');
select teste.ok('ADC11d controle: o mesmo lote passa',
  teste.adc_recusa(format($q$perform public.salvar_portal(%s, %L, %L::jsonb, null)$q$,
    (select id from public.portais where slug = 'adc-demo'), teste.adc_portal_em('adc-demo'),
    jsonb_build_object('nome', 'ADC demo', 'slug', 'adc-demo', 'acesso', jsonb_build_object('modo', 'grupos',
      'grupos', jsonb_build_array(current_setting('adc.g_lote')::bigint)))::text)) = 'P0001:');
reset role;
select teste.como(teste.adc_id(4)::text, 'aal2'); set role authenticated;
select teste.ok('ADC11c perfil isolado com papel de administrador não entra',
  teste.estado('select public.ler_catalogo_da_administracao()') = '42501');
reset role;

-- ---------------------------------------------------------------------
-- ADC12: trilha (C7)
-- ---------------------------------------------------------------------
select teste.ok('ADC12a item tornado público',
  exists (select 1 from public.auditoria where acao = 'item_tornado_publico' and registro_id = current_setting('adc.item')));
select teste.ok('ADC12b acesso sensível alterado',
  (select count(*) from public.auditoria where acao = 'acesso_sensivel_alterado' and registro_id = current_setting('adc.item')) >= 2);
select teste.ok('ADC12c portal tornado público',
  exists (select 1 from public.auditoria where acao = 'portal_tornado_publico' and registro_id = current_setting('adc.portal_rh')));
select teste.ok('ADC12d acessos do item alterados',
  exists (select 1 from public.auditoria where acao = 'acessos_do_item_alterados' and registro_id = current_setting('adc.item')));
select teste.ok('ADC12e aprovação alterada uma vez só (a segunda não mudou nada)',
  (select count(*) from public.auditoria where acao = 'aprovacao_do_item_alterada' and registro_id = current_setting('adc.item')) = 1);

-- ---------------------------------------------------------------------
-- ADC14 (spec 0032, seção 17, entrega B): a cor e o texto do portal e a
-- cor da instalação. O contraste tem duas portas, com as fixtures de
-- tests/fixtures/marca-casos.json (CT-CA04). Os ataques vão por
-- teste.adc_recusa, que desfaz o efeito.
-- ---------------------------------------------------------------------
\if :adc_tem_marca
select set_config('adc.cor_original', (select cor_primaria from public.instalacao where id), false);
select teste.ok('ADC14a paridade do contraste com a porta TypeScript',
  not exists (select 1 from jsonb_array_elements((:'marca_casos')::jsonb -> 'casos') c
               where floor(privado.contraste_com_branco(c ->> 'cor') * 100) / 100 <> (c ->> 'razao')::numeric
                  or (privado.contraste_com_branco(c ->> 'cor') >= 4.5) <> (c ->> 'aceita')::boolean)
  and jsonb_array_length((:'marca_casos')::jsonb -> 'casos') >= 10);

select teste.como(teste.adc_id(2)::text, 'aal2'); set role authenticated;
select teste.ok('ADC02r agente não lê a identidade do portal', teste.estado('select public.ler_identidade_do_portal(1)') = '42501');
select teste.ok('ADC02s agente não salva a identidade do portal',
  teste.adc_recusa($q$perform public.salvar_identidade_do_portal(1, now(), '#14603A', null, null)$q$) like '42501:%');
select teste.ok('ADC02t agente não lê a marca', teste.estado('select public.ler_marca_da_instalacao()') = '42501');
select teste.ok('ADC02u agente não salva a marca',
  teste.adc_recusa($q$perform public.salvar_marca_da_instalacao(now(), '{"cor_primaria":"#14603A"}'::jsonb, null)$q$) like '42501:%');
reset role;

select teste.como(teste.adc_id(1)::text, 'aal2'); set role authenticated;
select set_config('adc.id_em', public.ler_identidade_do_portal(current_setting('adc.portal_rh')::bigint) ->> 'atualizado_em', false);
select teste.ok('ADC14b contraste abaixo de 4,5 é recusado no portal',
  teste.adc_recusa(format($q$perform public.salvar_identidade_do_portal(%s, %L, '#777777', null, null)$q$,
    current_setting('adc.portal_rh'), current_setting('adc.id_em'))) = '23514:contraste');
select teste.ok('ADC14c formato, texto com controle e versão antiga são recusados',
  teste.adc_recusa(format($q$perform public.salvar_identidade_do_portal(%s, %L, 'verde', null, null)$q$,
    current_setting('adc.portal_rh'), current_setting('adc.id_em'))) = '22023:cor'
  and teste.adc_recusa(format($q$perform public.salvar_identidade_do_portal(%s, %L, null, %L, null)$q$,
    current_setting('adc.portal_rh'), current_setting('adc.id_em'), 'Olá' || chr(8238) || 'x')) = '22023:texto'
  and teste.adc_recusa(format($q$perform public.salvar_identidade_do_portal(%s, '2000-01-01', null, null, null)$q$,
    current_setting('adc.portal_rh'))) = '40001:versao');
select public.salvar_identidade_do_portal(current_setting('adc.portal_rh')::bigint, current_setting('adc.id_em')::timestamptz,
  '#14603a', 'Olá, como o RH pode ajudar?' || chr(10) || 'Segunda linha.', null);
select teste.ok('ADC14d a cor aceita e o texto ficam gravados, a cor em maiúsculas',
  (select cor_primaria = '#14603A' and texto_boas_vindas like 'Olá, como o RH pode ajudar?%Segunda linha.'
     from public.portais where id = current_setting('adc.portal_rh')::bigint));

select set_config('adc.marca_em', public.ler_marca_da_instalacao() ->> 'atualizado_em', false);
select teste.ok('ADC14e a marca recusa contraste baixo e chave a mais',
  teste.adc_recusa(format($q$perform public.salvar_marca_da_instalacao(%L, '{"cor_primaria":"#E0A51A"}'::jsonb, null)$q$,
    current_setting('adc.marca_em'))) = '23514:contraste'
  and teste.adc_recusa(format($q$perform public.salvar_marca_da_instalacao(%L, '{"cor_primaria":"#14603A","nome_empresa":"x"}'::jsonb, null)$q$,
    current_setting('adc.marca_em'))) like '22023:%');
select public.salvar_marca_da_instalacao(current_setting('adc.marca_em')::timestamptz, '{"cor_primaria":"#1e2b47"}'::jsonb, null);
select teste.ok('ADC14f a cor da instalação fica gravada e sai na leitura do portal',
  (select cor_primaria = '#1E2B47' from public.instalacao where id)
  and public.ler_identidade_do_portal(current_setting('adc.portal_rh')::bigint) ->> 'cor_da_instalacao' = '#1E2B47');
select public.salvar_marca_da_instalacao((public.ler_marca_da_instalacao() ->> 'atualizado_em')::timestamptz, '{"cor_primaria":""}'::jsonb, null);
select teste.ok('ADC14g a cor vazia da instalação volta à de fábrica', (select cor_primaria = '#1F4E79' from public.instalacao where id));
reset role;
update public.instalacao set cor_primaria = current_setting('adc.cor_original') where id;
\endif

-- ---------------------------------------------------------------------
-- Devolve a instalação e tira o portal padrão das fixtures.
-- ---------------------------------------------------------------------
update public.portais set padrao = false where slug = 'adc-rh';
update public.portais set padrao = true where id = (select id from public.portais where slug not like 'adc-%' order by id limit 1)
  and not exists (select 1 from public.portais where padrao);
update public.instalacao set demo_dedicada = current_setting('adc.dedicada')::boolean,
  mfa_obrigatorio_papeis = current_setting('adc.mfa')::text[] where id;
select set_config('request.jwt.claims', '', false);
