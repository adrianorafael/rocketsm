-- =====================================================================
-- Spec 0029, fase A: as leituras da base de conhecimento no banco
-- (20270101100000): public.listar_base_de_conhecimento e
-- public.opcoes_do_editor_de_artigo (verificações ACO; a numeração 02 a 19 e
-- 28 e 29 fora das opções é da busca, fase B).
--
--   ACO01: sessão cortada e conta inativa; ACO15: grants; ACO16: nível nas
--   categorias das opções; ACO20: MFA da lista; ACO21: papel da lista;
--   ACO22: leitura interna por linha; ACO23: lote na lista; ACO24: MFA das
--   opções; ACO25: papel das opções; ACO26 e ACO27: alcance e lote nos
--   portais e serviços; ACO30: filtros, total e forma da resposta.
--
-- As provas desta fase (qa/banco/provar-regressao.sh): a 230 tira o MFA
-- (ACO20 e ACO24; a fase B soma ACO02), a 239 o nível das categorias
-- (ACO16), a 245 o papel da lista (ACO21), a 246 a leitura interna (ACO22),
-- a 247 o lote da lista (ACO23), a 248 o papel das opções (ACO25) e a 249 o
-- lote e o alcance dos portais e serviços (ACO26 e ACO27). As Provas 13 e 77
-- alcançam ACO01a e ACO01b.
--
-- Roda depois de portal-solicitante.sql e antes de configuracao.sql.
-- Fixtures com o prefixo c3000000; devolve o MFA por papel como estava.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'c3000000-0000-0000-0000-000000000001'
\set aud    'c3000000-0000-0000-0000-000000000002'
\set ag     'c3000000-0000-0000-0000-000000000003'
\set agx    'c3000000-0000-0000-0000-000000000004'
\set sol    'c3000000-0000-0000-0000-000000000005'
\set demo   'c3000000-0000-0000-0000-000000000006'
\set inat   'c3000000-0000-0000-0000-000000000007'
\set cort   'c3000000-0000-0000-0000-000000000008'
\set lote   'c3000000-0000-0000-0000-0000000000f1'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('aco.mfa_antes', (select mfa_obrigatorio_papeis::text from public.instalacao limit 1), false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
insert into public.lotes_demo (id, descricao, estado) values (:'lote', 'Lote ACO', 'carregando');
insert into auth.users (id, email)
select u::uuid, 'aco' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'ag', :'agx', :'sol', :'demo', :'inat', :'cort']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa ACO ' || right(u, 2), 'aco' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'ag', :'agx', :'sol', :'demo', :'inat', :'cort']) u;
update public.perfis set lote_demo_id = :'lote' where id = :'demo';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'ag', 'agente'), (:'agx', 'agente'), (:'demo', 'agente'),
 (:'inat', 'agente'), (:'cort', 'agente');
insert into public.grupos (nome) values ('ACO Redes'), ('ACO Outro'), ('ACO Leitura');
select set_config('aco.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('a', 'ACO Redes'), ('b', 'ACO Outro'), ('l', 'ACO Leitura')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
 (current_setting('aco.g_a')::bigint, :'ag', false), (current_setting('aco.g_a')::bigint, :'demo', false),
 (current_setting('aco.g_a')::bigint, :'inat', false), (current_setting('aco.g_a')::bigint, :'cort', false),
 (current_setting('aco.g_b')::bigint, :'agx', false), (current_setting('aco.g_l')::bigint, :'ag', false);
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
values (current_setting('aco.g_l')::bigint, 'artigo', 'ler_atribuidos');
insert into public.categorias_conhecimento (nome, grupo_id) values
 ('ACO Cat Redes', current_setting('aco.g_a')::bigint), ('ACO Cat Outro', current_setting('aco.g_b')::bigint),
 ('ACO Cat Leitura', current_setting('aco.g_l')::bigint);
select set_config('aco.c_' || x.k, (select id::text from public.categorias_conhecimento where nome = x.n), false)
  from (values ('a', 'ACO Cat Redes'), ('b', 'ACO Cat Outro'), ('l', 'ACO Cat Leitura')) x (k, n);
insert into public.portais (slug, nome, publico) values ('aco-aberto', 'ACO Aberto', true);
insert into public.portais (slug, nome) values ('aco-fechado', 'ACO Fechado');
insert into public.portais (slug, nome, lote_demo_id) values ('aco-lote', 'ACO Lote', :'lote');
insert into public.publico_portal (portal_id, grupo_id)
select id, current_setting('aco.g_b')::bigint from public.portais where slug = 'aco-fechado';
insert into public.servicos (nome, dono_id) values
 ('ACO Serviço real', :'ag'), ('ACO Serviço lote', :'demo');

-- Artigos: o publicado de Redes, o rascunho de Outro (que só o grupo de
-- Outro e quem administra ou audita leem) e o publicado do lote.
set role authenticated;
select teste.como(:'ag');
select set_config('aco.pub', (public.criar_artigo('ACO artigo publicado de redes', 'corpo zebrado',
  null, current_setting('aco.c_a')::bigint) ->> 'id'), false);
select public.publicar_artigo(current_setting('aco.pub')::bigint, 1);
select teste.como(:'agx');
select set_config('aco.ras', (public.criar_artigo('ACO rascunho de outro grupo', 'corpo zebrado',
  null, current_setting('aco.c_b')::bigint) ->> 'id'), false);
select teste.como(:'demo');
select set_config('aco.dem', (public.criar_artigo('ACO artigo do lote', 'corpo zebrado',
  null, current_setting('aco.c_a')::bigint) ->> 'id'), false);
select public.publicar_artigo(current_setting('aco.dem')::bigint, 1);
reset role;
select set_config('request.jwt.claims', '', false);
update public.artigos set lote_demo_id = :'lote' where id = current_setting('aco.dem')::bigint;
select set_config('aco.n_' || x.k, (select numero from public.artigos where id = current_setting('aco.' || x.k)::bigint), false)
  from (values ('pub'), ('ras'), ('dem')) x (k);

create function pg_temp.numeros(p jsonb) returns text[] language sql as $$
  select coalesce(array_agg(i ->> 'numero' order by i ->> 'numero'), '{}') from jsonb_array_elements(p -> 'itens') i;
$$;
grant execute on function pg_temp.numeros(jsonb) to public;
-- Só os artigos das fixtures, para o resto do ensaio não mudar o resultado.
create function pg_temp.meus(p jsonb) returns text[] language sql as $$
  select coalesce(array_agg(n order by n), '{}') from unnest(pg_temp.numeros(p)) n
   where n in (current_setting('aco.n_pub'), current_setting('aco.n_ras'), current_setting('aco.n_dem'));
$$;
grant execute on function pg_temp.meus(jsonb) to public;

-- ---------------------------------------------------------------------
-- ACO01: sessão cortada e conta inativa
-- ---------------------------------------------------------------------
update public.perfis set sessoes_encerradas_em = now() where id = :'cort';
update public.perfis set ativo = false, desativado_em = now() where id = :'inat';
set role authenticated;
select teste.como_sessao(:'cort', extract(epoch from now()) - 600);
select teste.erro('ACO01a sessão anterior ao corte não lista a base',
  $q$select public.listar_base_de_conhecimento()$q$, '42501');
select teste.como(:'inat');
select teste.erro('ACO01b conta inativa não lista a base',
  $q$select public.listar_base_de_conhecimento()$q$, '42501');

-- ---------------------------------------------------------------------
-- ACO20 a ACO23: a lista
-- ---------------------------------------------------------------------
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';
set role authenticated;
select teste.como(:'ag', 'aal1');
select teste.erro('ACO20a sem o segundo fator a lista recusa', $q$select public.listar_base_de_conhecimento()$q$, '42501');
select teste.erro('ACO24a sem o segundo fator as opções recusam', $q$select public.opcoes_do_editor_de_artigo()$q$, '42501');
select teste.como(:'ag', 'aal2');
select teste.ok('ACO20b com o segundo fator a lista responde',
  current_setting('aco.n_pub') = any (pg_temp.numeros(public.listar_base_de_conhecimento())));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
set role authenticated;

select teste.como(:'sol');
select teste.erro('ACO21 quem não atende, administra nem audita não lista a base',
  $q$select public.listar_base_de_conhecimento()$q$, '42501');
select teste.erro('ACO25a quem não atende nem administra não vê as opções',
  $q$select public.opcoes_do_editor_de_artigo()$q$, '42501');
select teste.como(:'aud');
select teste.erro('ACO25b o auditor não vê as opções do editor',
  $q$select public.opcoes_do_editor_de_artigo()$q$, '42501');
select teste.ok('ACO21b o auditor lista a base, inclusive o rascunho',
  pg_temp.meus(public.listar_base_de_conhecimento(p_termo => 'zebrado'))
    = array(select unnest(array[current_setting('aco.n_pub'), current_setting('aco.n_ras'), current_setting('aco.n_dem')]) order by 1));

select teste.como(:'ag');
select set_config('aco.r_ag', public.listar_base_de_conhecimento(p_termo => 'zebrado')::text, false);
select teste.ok('ACO22 rascunho de grupo que não atende fica fora da lista, com o publicado presente',
  current_setting('aco.n_pub') = any (pg_temp.numeros(current_setting('aco.r_ag')::jsonb))
  and not current_setting('aco.n_ras') = any (pg_temp.numeros(current_setting('aco.r_ag')::jsonb)),
  current_setting('aco.r_ag'));
select teste.ok('ACO22b o total conta só o que a pessoa lê',
  (current_setting('aco.r_ag')::jsonb ->> 'total')::integer
    = jsonb_array_length(current_setting('aco.r_ag')::jsonb -> 'itens')
  and (current_setting('aco.r_ag')::jsonb ->> 'total')::integer > 0, current_setting('aco.r_ag'));
select teste.como(:'demo');
select set_config('aco.r_demo', public.listar_base_de_conhecimento(p_termo => 'zebrado')::text, false);
select teste.ok('ACO23 a conta de demonstração vê só o artigo do lote',
  pg_temp.numeros(current_setting('aco.r_demo')::jsonb) = array[current_setting('aco.n_dem')],
  current_setting('aco.r_demo'));

-- ---------------------------------------------------------------------
-- ACO30: filtros, total e forma
-- ---------------------------------------------------------------------
reset role;
update public.artigos set revisao_pedida_em = now() where id = current_setting('aco.pub')::bigint;
set role authenticated;
select teste.como(:'adm');
select teste.ok('ACO30a filtro de revisão pedida',
  pg_temp.meus(public.listar_base_de_conhecimento(p_termo => 'zebrado', p_revisao_pedida => true))
    = array[current_setting('aco.n_pub')]
  and not current_setting('aco.n_pub') = any (
    pg_temp.numeros(public.listar_base_de_conhecimento(p_termo => 'zebrado', p_revisao_pedida => false))));
select teste.ok('ACO30b filtros de estado e categoria',
  pg_temp.meus(public.listar_base_de_conhecimento(p_termo => 'zebrado', p_estado => 'rascunho',
    p_categoria_id => current_setting('aco.c_b')::bigint)) = array[current_setting('aco.n_ras')]);
select teste.ok('ACO30c o total não muda com o limite nem com o deslocamento',
  (public.listar_base_de_conhecimento(p_termo => 'zebrado', p_limite => 1) ->> 'total') = '3'
  and jsonb_array_length(public.listar_base_de_conhecimento(p_termo => 'zebrado', p_limite => 1) -> 'itens') = 1
  and (public.listar_base_de_conhecimento(p_termo => 'zebrado', p_deslocamento => 3) ->> 'total') = '3'
  and jsonb_array_length(public.listar_base_de_conhecimento(p_termo => 'zebrado', p_deslocamento => 3) -> 'itens') = 0);
select teste.ok('ACO30d a resposta traz só as chaves da lista, com o nome da categoria',
  (select array_agg(k order by k) from jsonb_object_keys(public.listar_base_de_conhecimento(p_termo => 'zebrado') -> 'itens' -> 0) k)
    = array['atualizado_em', 'categoria', 'erro_conhecido', 'estado', 'numero', 'revisao_pedida', 'tem_proxima_versao',
            'titulo', 'visibilidade']
  and (public.listar_base_de_conhecimento(p_termo => 'zebrado', p_estado => 'rascunho') -> 'itens' -> 0 ->> 'categoria')
    = 'ACO Cat Outro');
select teste.erro('ACO30e termo de um caractere', $q$select public.listar_base_de_conhecimento(p_termo => 'z')$q$, '22023');
select teste.erro('ACO30f estado fora da lista', $q$select public.listar_base_de_conhecimento(p_estado => 'x')$q$, '22023');
select teste.erro('ACO30g limite acima do teto', $q$select public.listar_base_de_conhecimento(p_limite => 101)$q$, '22023');
select teste.ok('ACO30h termo só de pontuação não acha nada',
  public.listar_base_de_conhecimento(p_termo => '!!') = '{"total": 0, "itens": []}'::jsonb);

-- ---------------------------------------------------------------------
-- ACO16 e ACO24 a ACO27: as opções do editor
-- ---------------------------------------------------------------------
create function pg_temp.nomes(p jsonb, p_chave text) returns text[] language sql as $$
  select coalesce(array_agg(i ->> 'nome' order by i ->> 'nome'), '{}') from jsonb_array_elements(p -> p_chave) i
   where i ->> 'nome' like 'ACO %';
$$;
grant execute on function pg_temp.nomes(jsonb, text) to public;
select teste.como(:'ag');
select set_config('aco.o_ag', public.opcoes_do_editor_de_artigo()::text, false);
select teste.ok('ACO16 o agente escolhe só categoria que escreve (nem de outro grupo nem só de leitura)',
  pg_temp.nomes(current_setting('aco.o_ag')::jsonb, 'categorias') = array['ACO Cat Redes'], current_setting('aco.o_ag'));
select teste.ok('ACO26a portal restrito a outro grupo não aparece; o aberto aparece',
  pg_temp.nomes(current_setting('aco.o_ag')::jsonb, 'portais') = array['ACO Aberto', 'ACO Lote'],
  current_setting('aco.o_ag'));
select teste.como(:'demo');
select set_config('aco.o_demo', public.opcoes_do_editor_de_artigo()::text, false);
select teste.ok('ACO26b a conta de demonstração só escolhe portal do lote',
  pg_temp.nomes(current_setting('aco.o_demo')::jsonb, 'portais') = array['ACO Lote'], current_setting('aco.o_demo'));
select teste.ok('ACO27 a conta de demonstração não vê serviço de dono real',
  pg_temp.nomes(current_setting('aco.o_demo')::jsonb, 'servicos') = array['ACO Serviço lote'],
  current_setting('aco.o_demo'));
select teste.como(:'adm');
select set_config('aco.o_adm', public.opcoes_do_editor_de_artigo()::text, false);
select teste.ok('ACO24b o administrador vê todas as categorias ativas e o portal restrito, com a marca de público',
  pg_temp.nomes(current_setting('aco.o_adm')::jsonb, 'categorias')
    = array['ACO Cat Leitura', 'ACO Cat Outro', 'ACO Cat Redes']
  and pg_temp.nomes(current_setting('aco.o_adm')::jsonb, 'portais') = array['ACO Aberto', 'ACO Fechado', 'ACO Lote']
  and (select (i ->> 'publico')::boolean from jsonb_array_elements(current_setting('aco.o_adm')::jsonb -> 'portais') i
        where i ->> 'nome' = 'ACO Aberto')
  and pg_temp.nomes(current_setting('aco.o_adm')::jsonb, 'servicos') = array['ACO Serviço lote', 'ACO Serviço real'],
  current_setting('aco.o_adm'));

-- ---------------------------------------------------------------------
-- ACO15: grants por OID
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ACO15 as funções da base são só da sessão: nem anon nem service_role',
  count(*) = 2
  and bool_and(not has_function_privilege('anon', p.oid, 'execute'))
  and bool_and(not has_function_privilege('service_role', p.oid, 'execute'))
  and bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
  and bool_and(p.prosecdef))
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('listar_base_de_conhecimento', 'opcoes_do_editor_de_artigo');

update public.instalacao set mfa_obrigatorio_papeis = current_setting('aco.mfa_antes')::text[];
