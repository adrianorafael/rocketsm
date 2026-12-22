-- =====================================================================
-- Spec 0029, fase A: as leituras da base de conhecimento no banco
-- (20270101100000): public.listar_base_de_conhecimento e
-- public.opcoes_do_editor_de_artigo, e a busca global da fase B
-- (20270101100100, public.buscar_global). Verificações ACO.
--
--   Busca: ACO02 MFA; ACO03 papel; ACO04 o que casa e a forma da resposta;
--   ACO05 pode_ver_tarefa; ACO06 sensível e administrador; ACO07 nota
--   privada sem leitura interna; ACO08 notas ocultas e excluídas; ACO09 só
--   artigo publicado; ACO10 pessoa anonimizada e inativa; ACO11 contagem e
--   paridade com a RLS; ACO12 e ACO19 demonstração em pessoas e artigos;
--   ACO13 número direto (tests/fixtures/busca-casos.json); ACO14 limite;
--   ACO17 demonstração em registros; ACO18 e ACO28 nome do grupo; ACO29
--   termo com metacaracteres, teto e termo frequente; ACO31 o item irmão (RN-762);
--   ACO32 o invisível não gasta os tetos; ACO33 controles da trava e da nota.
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
-- alcançam ACO01a a ACO01d.
--
-- Fase B: a 230 soma a ACO02; 231 a 238 e 240 a 244 sabotam a busca. Da
-- revisão: a 128 e a 129 tiram só o pré-filtro (ACO32) e a 282, o alcance
-- com pode_ver_tarefa (ACO31).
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
select teste.como_sessao(:'cort', extract(epoch from now()) - 600);
select teste.erro('ACO01c sessão anterior ao corte não busca', $q$select public.buscar_global('zarvox')$q$, '42501');
select teste.como(:'inat');
select teste.erro('ACO01b conta inativa não lista a base',
  $q$select public.listar_base_de_conhecimento()$q$, '42501');
select teste.erro('ACO01d conta inativa não busca', $q$select public.buscar_global('zarvox')$q$, '42501');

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
-- Fase B: a busca global (public.buscar_global). Fixtures c3000000-...-1xx,
-- gravadas como dono sem gatilhos (só as colunas que a busca lê). Cada
-- resposta é guardada num comando e conferida no seguinte, e toda negativa
-- tem um controle positivo na mesma resposta, sem a chave "limitado".
-- Cada pessoa busca bem menos de 60 vezes (o now() é o da transação).
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
\set bag    'c3000000-0000-0000-0000-000000000101'
\set bout   'c3000000-0000-0000-0000-000000000102'
\set badm   'c3000000-0000-0000-0000-000000000103'
\set baud   'c3000000-0000-0000-0000-000000000104'
\set bobs   'c3000000-0000-0000-0000-000000000105'
\set breq   'c3000000-0000-0000-0000-000000000106'
\set bdemo  'c3000000-0000-0000-0000-000000000107'
\set bpess  'c3000000-0000-0000-0000-000000000108'
\set bina   'c3000000-0000-0000-0000-000000000109'
\set banon  'c3000000-0000-0000-0000-00000000010a'
\set bsol   'c3000000-0000-0000-0000-00000000010b'
\set blim   'c3000000-0000-0000-0000-00000000010c'
\set bjoao  'c3000000-0000-0000-0000-00000000010d'
\set bdlot  'c3000000-0000-0000-0000-00000000010e'
\set blei   'c3000000-0000-0000-0000-00000000010f'

insert into auth.users (id, email)
select u::uuid, 'acob' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'bag', :'bout', :'badm', :'baud', :'bobs', :'breq', :'bdemo', :'bpess', :'bina', :'banon', :'bsol',
                    :'blim', :'bjoao', :'bdlot', :'blei']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa ACB ' || right(u, 2), 'acob' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'bag', :'bout', :'badm', :'baud', :'bobs', :'breq', :'bdemo', :'bsol', :'blim', :'bdlot', :'blei']) u;
insert into public.perfis (id, nome, email, departamento, cargo, telefone) values
 (:'bpess', 'Quirino Álvares', 'quirino@exemplo.invalid', 'Suprimentos Zelosos', 'Comprador', '11 0000-0000'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email, ativo, desativado_em) values
 (:'bina', 'Zuleide Inativa Quirino', 'zuleide@exemplo.invalid', false, now()); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email, departamento, ativo, desativado_em, anonimizado_em) values
 (:'banon', 'Anonimizada', 'anonimo@exemplo.invalid', 'Suprimentos Zelosos', false, now(), now()); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email) values
 (:'bjoao', 'João Pereira', 'joao.silva@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
update public.perfis set lote_demo_id = :'lote' where id in (:'bdemo', :'bdlot');
update public.perfis set nome = 'Quitéria do Lote' where id = :'bdlot';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'bag', 'agente'), (:'bout', 'agente'), (:'badm', 'administrador'), (:'baud', 'auditor'), (:'bobs', 'agente'),
 (:'breq', 'agente'), (:'bdemo', 'agente'), (:'blim', 'agente'), (:'bdlot', 'agente'), (:'blei', 'agente');
insert into public.grupos (nome) values ('ACB Redes'), ('ACB Outro'), ('ACB Restrito'), ('ACB Leitores');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select id, :'blei', false from public.grupos where nome = 'ACB Leitores';
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
select id, 'incidente', 'ler_todos' from public.grupos where nome = 'ACB Leitores';
insert into public.grupos (nome, lote_demo_id) values ('ACB Lote', :'lote');
select set_config('acb.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('a', 'ACB Redes'), ('b', 'ACB Outro'), ('r', 'ACB Restrito'), ('d', 'ACB Lote')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
 (current_setting('acb.g_a')::bigint, :'bag', false), (current_setting('acb.g_b')::bigint, :'bout', false),
 (current_setting('acb.g_b')::bigint, :'bobs', false), (current_setting('acb.g_b')::bigint, :'breq', false),
 (current_setting('acb.g_b')::bigint, :'blim', false), (current_setting('acb.g_a')::bigint, :'bdemo', false),
 (current_setting('acb.g_d')::bigint, :'bdemo', false);

set session_replication_role = replica;
-- Registros: um por fato. Termo "zarvox" nos que a paridade confere.
create function pg_temp.reg(p_num text, p_titulo text, p_extra jsonb default '{}') returns void language sql as $$
  insert into public.tarefas (numero, tipo, pai_id, estado, titulo, grupo_atribuido_id, solicitante_id, responsavel_id,
                              sensivel, grupo_restrito_id, lote_demo_id, atualizado_em)
  select p_num, coalesce(p_extra ->> 'tipo', 'incidente'), (p_extra ->> 'pai')::bigint,
         coalesce(p_extra ->> 'estado', 'em_atendimento'), p_titulo,
         coalesce((p_extra ->> 'grupo')::bigint, current_setting('acb.g_a')::bigint),
         (p_extra ->> 'solicitante')::uuid, (p_extra ->> 'responsavel')::uuid,
         coalesce((p_extra ->> 'sensivel')::boolean, false), (p_extra ->> 'restrito')::bigint,
         (p_extra ->> 'lote')::uuid, now() - coalesce((p_extra ->> 'idade')::interval, interval '1 hour');
$$;
select pg_temp.reg('INC9000001', 'zarvox roteador', jsonb_build_object('idade', '1 day'));
select pg_temp.reg('INC9000002', 'zarvox sigiloso', jsonb_build_object('sensivel', true,
  'grupo', current_setting('acb.g_r'), 'restrito', current_setting('acb.g_r'), 'solicitante', :'breq'));
-- Sensível de outro grupo: quem lê todos os incidentes passa o pré-filtro e
-- é barrado por pode_ver_tarefa.
select pg_temp.reg('INC9000012', 'zarvox travado', jsonb_build_object('sensivel', true,
  'grupo', current_setting('acb.g_r'), 'restrito', current_setting('acb.g_r')));
select pg_temp.reg('INC9000003', 'outro assunto');
select pg_temp.reg('INC9000004', 'mais um assunto');
select pg_temp.reg('INC9000005', 'nota publica oculta');
select pg_temp.reg('INC9000006', 'nota publica excluida');
select pg_temp.reg('INC9000007', 'nota privada oculta');
select pg_temp.reg('INC9000008', 'nota privada excluida');
select pg_temp.reg('CHG9000001', 'mudanca sem o termo', jsonb_build_object('tipo', 'mudanca', 'estado', 'agendada'));
select pg_temp.reg('CTASK9000001', 'tarefa da mudanca privex', jsonb_build_object('tipo', 'tarefa_mudanca', 'estado', 'aberta',
  'grupo', current_setting('acb.g_b'), 'pai', (select id::text from public.tarefas where numero = 'CHG9000001')));
select pg_temp.reg('INC9000009', 'zarvox encerrado', jsonb_build_object('estado', 'fechado', 'idade', '40 days'));
-- Demonstração: o do lote inteiro e o misto (do lote, mas com grupo e
-- solicitante reais; a RLS o esconde do perfil de demonstração).
select pg_temp.reg('INC9000010', 'zarvox do lote', jsonb_build_object('lote', :'lote',
  'grupo', current_setting('acb.g_d'), 'solicitante', :'bdlot'));
select pg_temp.reg('INC9000011', 'zarvox misto', jsonb_build_object('lote', :'lote', 'solicitante', :'bag'));
-- Controle das notas ocultas e excluídas: os quatro termos num título visível.
select pg_temp.reg('INC9000013', 'ocultex excluex ocultpv excluipv controle');
-- Frequente só no grupo do outro agente, mais antigo que os 5.100 (ACO29d).
select pg_temp.reg('INC9200002', 'frequentex do outro grupo', jsonb_build_object('grupo', current_setting('acb.g_b'), 'idade', '200 days'));
-- RN-762: o agente da SCTASK não acha o item irmão.
select pg_temp.reg('REQ9000001', 'pedido', jsonb_build_object('tipo', 'requisicao', 'estado', 'aberta'));
select pg_temp.reg(x.num, x.titulo, jsonb_build_object('tipo', 'item_requisicao', 'estado', 'aberto',
  'pai', (select id::text from public.tarefas where numero = 'REQ9000001')))
  from (values ('RITM9000001', 'deborex item um'), ('RITM9000002', 'deborex item dois')) x (num, titulo);
select pg_temp.reg('SCTASK9000001', 'deborex tarefa', jsonb_build_object('tipo', 'tarefa_catalogo', 'estado', 'aberta',
  'grupo', current_setting('acb.g_b'), 'pai', (select id::text from public.tarefas where numero = 'RITM9000001')));
insert into public.notas_publicas (tarefa_id, corpo)
select t.id, x.corpo from (values ('SCTASK9000001', 'irmao ritm9000002'), ('INC9000001', 'ver tambem inc9000002')) x (numero, corpo)
  join public.tarefas t on t.numero = x.numero;
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
select id, :'bobs'::uuid, 'observador' from public.tarefas where numero in ('INC9000001', 'INC9000003', 'INC9000004');
insert into public.notas_publicas (tarefa_id, corpo, oculta_em, excluida_em)
select t.id, x.corpo, x.oculta, x.excluida
  from (values ('INC9000003', 'zarvox na nota publica', null::timestamptz, null::timestamptz),
               ('INC9000005', 'ocultex segredo', now(), null),
               ('INC9000006', 'excluex segredo', null, now())) x (numero, corpo, oculta, excluida)
  join public.tarefas t on t.numero = x.numero;
insert into public.notas_privadas (tarefa_id, corpo, oculta_em, excluida_em)
select t.id, x.corpo, x.oculta, x.excluida
  from (values ('INC9000004', 'zarvox so na privada', null::timestamptz, null::timestamptz),
               ('CHG9000001', 'privex interno da mudanca', null, null),
               ('INC9000007', 'ocultpv segredo', now(), null),
               ('INC9000008', 'excluipv segredo', null, now())) x (numero, corpo, oculta, excluida)
  join public.tarefas t on t.numero = x.numero;

-- Artigos: publicado, rascunho e arquivado da própria autora e um do lote.
insert into public.artigos (numero, titulo, corpo, categoria_id, estado, visibilidade, slug, autor_id, lote_demo_id, busca_texto)
select x.numero, x.titulo, 'corpo', current_setting('aco.c_a')::bigint, x.estado, 'interno', lower(x.numero), :'bag', x.lote,
       to_tsvector('public.feedsm_portugues', x.titulo)
  from (values ('KB9000001', 'zarvox publicado', 'publicado', null::uuid),
               ('KB9000002', 'zarvox rascunho', 'rascunho', null),
               ('KB9000003', 'zarvox arquivado', 'arquivado', null),
               ('KB9000004', 'zarvox artigo do lote', 'publicado', :'lote'::uuid)) x (numero, titulo, estado, lote);
set session_replication_role = origin;

create function pg_temp.regs(p jsonb) returns text[] language sql as $$
  select coalesce(array_agg(i ->> 'numero' order by i ->> 'numero'), '{}') from jsonb_array_elements(p -> 'registros' -> 'itens') i;
$$;
create function pg_temp.arts(p jsonb) returns text[] language sql as $$
  select coalesce(array_agg(i ->> 'numero' order by i ->> 'numero'), '{}') from jsonb_array_elements(p -> 'artigos' -> 'itens') i;
$$;
create function pg_temp.gente(p jsonb) returns text[] language sql as $$
  select coalesce(array_agg(i ->> 'nome' order by i ->> 'nome'), '{}') from jsonb_array_elements(p -> 'pessoas' -> 'itens') i;
$$;
create function pg_temp.item(p jsonb, p_numero text) returns jsonb language sql as $$
  select i from jsonb_array_elements(p -> 'registros' -> 'itens') i where i ->> 'numero' = p_numero;
$$;
grant execute on function pg_temp.regs(jsonb), pg_temp.arts(jsonb), pg_temp.gente(jsonb), pg_temp.item(jsonb, text) to public;

-- ---------------------------------------------------------------------
-- ACO02 e ACO03: segundo fator e papel
-- ---------------------------------------------------------------------
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';
set role authenticated;
select teste.como(:'bag', 'aal1');
select teste.erro('ACO02 sem o segundo fator a busca recusa', $q$select public.buscar_global('zarvox')$q$, '42501');
select teste.como(:'bag', 'aal2');
select set_config('acb.mfa', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO02b com o segundo fator a busca responde',
  'INC9000001' = any (pg_temp.regs(current_setting('acb.mfa')::jsonb)), current_setting('acb.mfa'));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
set role authenticated;
select teste.como(:'bsol');
select teste.erro('ACO03 quem só é solicitante não busca', $q$select public.buscar_global('zarvox')$q$, '42501');

-- ---------------------------------------------------------------------
-- ACO04: o que casa, onde casou e a forma da resposta
-- ---------------------------------------------------------------------
select teste.como(:'bag');
select set_config('acb.ag', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO04a acha por título, nota pública e nota privada, dizendo onde, sem o sensível de fora',
  pg_temp.regs(current_setting('acb.ag')::jsonb) = array['INC9000001', 'INC9000003', 'INC9000004', 'INC9000009', 'INC9000011']
  and pg_temp.item(current_setting('acb.ag')::jsonb, 'INC9000001') ->> 'onde' = 'registro'
  and pg_temp.item(current_setting('acb.ag')::jsonb, 'INC9000003') ->> 'onde' = 'nota_publica'
  and pg_temp.item(current_setting('acb.ag')::jsonb, 'INC9000004') ->> 'onde' = 'nota_privada'
  and not current_setting('acb.ag')::jsonb ? 'limitado', current_setting('acb.ag'));
select teste.ok('ACO04b a resposta tem só as chaves esperadas, sem id, corpo nem trecho',
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('acb.ag')::jsonb) k) = array['artigos', 'pessoas', 'registros']
  and (select array_agg(k order by k) from jsonb_object_keys(pg_temp.item(current_setting('acb.ag')::jsonb, 'INC9000004')) k)
      = array['atualizado_em', 'estado', 'exato', 'grupo', 'numero', 'onde', 'tipo', 'titulo']
  and (select array_agg(k order by k) from jsonb_object_keys(current_setting('acb.ag')::jsonb -> 'artigos' -> 'itens' -> 0) k)
      = array['atualizado_em', 'exato', 'numero', 'titulo']
  and pg_temp.item(current_setting('acb.ag')::jsonb, 'INC9000001') ->> 'grupo' = 'ACB Redes',
  current_setting('acb.ag'));
select teste.ok('ACO04c registros do mais recente para o mais antigo (a nota privada não muda a ordem)',
  current_setting('acb.ag')::jsonb -> 'registros' -> 'itens' -> 4 ->> 'numero' = 'INC9000009'
  and current_setting('acb.ag')::jsonb -> 'registros' -> 'itens' -> 3 ->> 'numero' = 'INC9000001');
select set_config('acb.f', public.buscar_global('zarvox', 'registros', 'incidente', 'fechado')::text, false);
select set_config('acb.d', public.buscar_global('zarvox', 'registros', null, null, 7)::text, false);
select teste.ok('ACO04d os filtros de tipo, estado e período, sem artigos nem pessoas no grupo pedido',
  pg_temp.regs(current_setting('acb.f')::jsonb) = array['INC9000009']
  and pg_temp.regs(current_setting('acb.d')::jsonb) = array['INC9000001', 'INC9000003', 'INC9000004', 'INC9000011']
  and current_setting('acb.f')::jsonb -> 'artigos' ->> 'total' = '0'
  and current_setting('acb.f')::jsonb -> 'pessoas' ->> 'total' = '0', current_setting('acb.f') || current_setting('acb.d'));
select teste.erro('ACO04e tipo sem o grupo de registros', $q$select public.buscar_global('zarvox', null, 'incidente')$q$, '22023');
select teste.erro('ACO04f estado sem o tipo', $q$select public.buscar_global('zarvox', 'registros', null, 'fechado')$q$, '22023');
select teste.erro('ACO04g estado de outro tipo', $q$select public.buscar_global('zarvox', 'registros', 'incidente', 'agendada')$q$, '22023');
select teste.erro('ACO04h período fora da lista', $q$select public.buscar_global('zarvox', null, null, null, 15)$q$, '22023');
select teste.erro('ACO04i limite e deslocamento acima do teto', $q$select public.buscar_global('zarvox', null, null, null, null, 25, 76)$q$, '22023');
select teste.erro('ACO04j termo de um caractere', $q$select public.buscar_global(' z ')$q$, '22023');
select set_config('acb.pg', public.buscar_global('zarvox', 'registros', null, null, null, 2, 2)::text, false);
select teste.ok('ACO04k a página 2 de 2 em 2 e o total depois dos filtros',
  jsonb_array_length(current_setting('acb.pg')::jsonb -> 'registros' -> 'itens') = 2
  and current_setting('acb.pg')::jsonb -> 'registros' ->> 'total' = '5'
  and current_setting('acb.pg')::jsonb -> 'registros' -> 'itens' -> 1 ->> 'numero' = 'INC9000001', current_setting('acb.pg'));

-- ---------------------------------------------------------------------
-- ACO05 e ACO06: sensível
-- ---------------------------------------------------------------------
select teste.como(:'breq');
select set_config('acb.req', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO05 solicitante sem participação não acha o sensível pela coluna de solicitante',
  not 'INC9000002' = any (pg_temp.regs(current_setting('acb.req')::jsonb))
  and pg_temp.arts(current_setting('acb.req')::jsonb) @> array['KB9000001']
  and not current_setting('acb.req')::jsonb ? 'limitado', current_setting('acb.req'));
select teste.como(:'badm');
select set_config('acb.adm', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO06 o administrador não acha o registro sensível; acha os comuns, sem a nota privada',
  not 'INC9000002' = any (pg_temp.regs(current_setting('acb.adm')::jsonb))
  and not 'INC9000004' = any (pg_temp.regs(current_setting('acb.adm')::jsonb))
  and 'INC9000001' = any (pg_temp.regs(current_setting('acb.adm')::jsonb))
  and pg_temp.item(current_setting('acb.adm')::jsonb, 'INC9000001') ->> 'grupo' is null, current_setting('acb.adm'));
select teste.como(:'baud');
select set_config('acb.aud', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO06b o auditor acha o sensível e a nota privada, com o nome do grupo',
  pg_temp.regs(current_setting('acb.aud')::jsonb) @> array['INC9000002', 'INC9000004']
  and pg_temp.item(current_setting('acb.aud')::jsonb, 'INC9000001') ->> 'grupo' = 'ACB Redes', current_setting('acb.aud'));

select teste.como(:'blei');
select set_config('acb.lei', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO05b quem lê todos os incidentes não acha o sensível de outro grupo, e os totais são os da RLS',
  'INC9000001' = any (pg_temp.regs(current_setting('acb.lei')::jsonb))
  and not 'INC9000012' = any (pg_temp.regs(current_setting('acb.lei')::jsonb))
  and current_setting('acb.lei')::jsonb -> 'registros' ->> 'total' = (
    select count(*)::text from public.tarefas t where t.numero like '%9000%' and (t.titulo ilike '%zarvox%'
       or exists (select 1 from public.notas_publicas n where n.tarefa_id = t.id and n.corpo ilike '%zarvox%')
       or exists (select 1 from public.notas_privadas n where n.tarefa_id = t.id and n.corpo ilike '%zarvox%'))),
  current_setting('acb.lei'));

select teste.como(:'bout');
select set_config('acb.deb', public.buscar_global('deborex')::text, false);
select set_config('acb.deb2', public.buscar_global('ritm9000002')::text, false);
select teste.ok('ACO31a o agente da SCTASK não acha o item irmão, e o conjunto é o da RLS',
  'SCTASK9000001' = any (pg_temp.regs(current_setting('acb.deb')::jsonb))
  and not 'RITM9000002' = any (pg_temp.regs(current_setting('acb.deb')::jsonb))
  and pg_temp.regs(current_setting('acb.deb')::jsonb)
      = (select array_agg(t.numero order by t.numero) from public.tarefas t where t.titulo ilike '%deborex%')
  and not current_setting('acb.deb')::jsonb ? 'limitado', current_setting('acb.deb'));
select teste.ok('ACO31b nem pelo número: aparece só a tarefa que o cita',
  pg_temp.regs(current_setting('acb.deb2')::jsonb) = array['SCTASK9000001']
  and not current_setting('acb.deb2')::jsonb ? 'limitado', current_setting('acb.deb2'));

-- ---------------------------------------------------------------------
-- ACO07: nota privada sem leitura interna
-- ---------------------------------------------------------------------
-- O agente da CTASK abre a CHG pai, mas não lê o interno dela (passa o
-- pré-filtro da privada, pela tarefa filha).
select teste.como(:'bout');
select set_config('acb.ch', public.buscar_global('privex')::text, false);
select set_config('acb.cht', public.buscar_global('mudanca')::text, false);
select teste.ok('ACO07a nota privada da CHG não casa para quem só atende a CTASK; o título casa',
  pg_temp.regs(current_setting('acb.ch')::jsonb) = array['CTASK9000001']
  and current_setting('acb.ch')::jsonb -> 'registros' ->> 'total' = '1'
  and not current_setting('acb.ch')::jsonb ? 'limitado'
  and pg_temp.regs(current_setting('acb.cht')::jsonb) @> array['CHG9000001'], current_setting('acb.ch') || current_setting('acb.cht'));
select teste.como(:'bobs');
select set_config('acb.obs', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO07b observador não acha o registro em que só a nota privada casa; acha o resto',
  not 'INC9000004' = any (pg_temp.regs(current_setting('acb.obs')::jsonb))
  and pg_temp.regs(current_setting('acb.obs')::jsonb) @> array['INC9000001', 'INC9000003']
  and current_setting('acb.obs')::jsonb -> 'registros' ->> 'mais' = 'false', current_setting('acb.obs'));

-- ---------------------------------------------------------------------
-- ACO08: nota oculta ou excluída nunca casa (cada termo numa só nota)
-- ---------------------------------------------------------------------
select teste.como(:'bag');
select set_config('acb.n1', public.buscar_global('ocultex')::text, false);
select set_config('acb.n2', public.buscar_global('excluex')::text, false);
select set_config('acb.n3', public.buscar_global('ocultpv')::text, false);
select set_config('acb.n4', public.buscar_global('excluipv')::text, false);
select set_config('acb.nt', public.buscar_global('nota publica oculta')::text, false);
select teste.ok('ACO08a nota pública oculta não casa (o título do mesmo registro casa)',
  pg_temp.regs(current_setting('acb.n1')::jsonb) = array['INC9000013'] and not current_setting('acb.n1')::jsonb ? 'limitado' and pg_temp.regs(current_setting('acb.nt')::jsonb) = array['INC9000005'],
  current_setting('acb.n1'));
select teste.ok('ACO08b nota pública excluída não casa',
  pg_temp.regs(current_setting('acb.n2')::jsonb) = array['INC9000013'] and not current_setting('acb.n2')::jsonb ? 'limitado', current_setting('acb.n2'));
select teste.ok('ACO08c nota privada oculta não casa',
  pg_temp.regs(current_setting('acb.n3')::jsonb) = array['INC9000013'] and not current_setting('acb.n3')::jsonb ? 'limitado', current_setting('acb.n3'));
select teste.ok('ACO08d nota privada excluída não casa',
  pg_temp.regs(current_setting('acb.n4')::jsonb) = array['INC9000013'] and not current_setting('acb.n4')::jsonb ? 'limitado', current_setting('acb.n4'));

-- ---------------------------------------------------------------------
-- ACO09: só artigo publicado
-- ---------------------------------------------------------------------
select set_config('acb.k2', public.buscar_global('kb9000002')::text, false);
select set_config('acb.k1', public.buscar_global('kb9000001')::text, false);
select teste.ok('ACO09 a autora não acha o próprio rascunho nem o arquivado, nem pelo número',
  pg_temp.arts(current_setting('acb.ag')::jsonb) = array['KB9000001', 'KB9000004']
  and current_setting('acb.k2')::jsonb -> 'artigos' ->> 'total' = '0' and not current_setting('acb.k2')::jsonb ? 'limitado'
  and current_setting('acb.k1')::jsonb -> 'artigos' -> 'itens' -> 0 ->> 'exato' = 'true', current_setting('acb.ag'));

-- ---------------------------------------------------------------------
-- ACO10: pessoas anonimizada e inativa, e a comparação
-- ---------------------------------------------------------------------
select set_config('acb.p1', public.buscar_global('suprimentos zelosos')::text, false);
select teste.como(:'badm');
select set_config('acb.p1a', public.buscar_global('suprimentos zelosos')::text, false);
select teste.ok('ACO10a a anonimizada não aparece nem para o administrador, com o departamento casando',
  pg_temp.gente(current_setting('acb.p1')::jsonb) = array['Quirino Álvares']
  and pg_temp.gente(current_setting('acb.p1a')::jsonb) = array['Quirino Álvares'], current_setting('acb.p1a'));
select teste.como(:'bag');
select set_config('acb.p2', public.buscar_global('quirino')::text, false);
select teste.ok('ACO10b inativa fora para o agente',
  pg_temp.gente(current_setting('acb.p2')::jsonb) = array['Quirino Álvares'], current_setting('acb.p2'));
select teste.como(:'badm');
select set_config('acb.p3', public.buscar_global('quirino')::text, false);
select teste.ok('ACO10c o administrador vê a inativa, marcada, e o id',
  pg_temp.gente(current_setting('acb.p3')::jsonb) = array['Quirino Álvares', 'Zuleide Inativa Quirino']
  and current_setting('acb.p3')::jsonb -> 'pessoas' -> 'itens' -> 1 ->> 'inativa' = 'true'
  and current_setting('acb.p3')::jsonb -> 'pessoas' -> 'itens' -> 1 ->> 'id' = :'bina', current_setting('acb.p3'));
select teste.como(:'bag');
select set_config('acb.p4', public.buscar_global('silva')::text, false);
select set_config('acb.p5', public.buscar_global('joao.silva')::text, false);
select set_config('acb.p6', public.buscar_global('JOÃO.SILVA@exemplo')::text, false);
select set_config('acb.p7', public.buscar_global('alvar suprim')::text, false);
select teste.ok('ACO10d acha pelo sobrenome que só está no e-mail, sem acento, pelo e-mail inteiro e por prefixos',
  pg_temp.gente(current_setting('acb.p4')::jsonb) = array['João Pereira']
  and pg_temp.gente(current_setting('acb.p5')::jsonb) = array['João Pereira']
  and pg_temp.gente(current_setting('acb.p6')::jsonb) = '{}'
  and pg_temp.gente(current_setting('acb.p7')::jsonb) = array['Quirino Álvares'],
  current_setting('acb.p4') || current_setting('acb.p6'));
select teste.ok('ACO10e sem telefone, e sem id para quem não é administrador',
  (current_setting('acb.p2')::jsonb -> 'pessoas' -> 'itens' -> 0 ->> 'id') is null
  and not current_setting('acb.p2')::jsonb -> 'pessoas' -> 'itens' -> 0 ? 'telefone'
  and current_setting('acb.p2')::jsonb -> 'pessoas' -> 'itens' -> 0 ->> 'email' = 'quirino@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
select set_config('acb.p8', public.buscar_global('joao.silva@exemplo')::text, false);
select teste.ok('ACO10f o termo com arroba compara o começo do e-mail inteiro',
  pg_temp.gente(current_setting('acb.p8')::jsonb) = array['João Pereira'], current_setting('acb.p8'));

-- ---------------------------------------------------------------------
-- ACO11: contagem e paridade com a RLS
-- ---------------------------------------------------------------------
select teste.ok('ACO11a registros: o mesmo conjunto que a RLS e o termo dão, com o total',
  current_setting('acb.ag')::jsonb -> 'registros' ->> 'total' = '5'
  and pg_temp.regs(current_setting('acb.ag')::jsonb) = (
    select array_agg(t.numero order by t.numero) from public.tarefas t
     where t.numero like '%9000%' and (t.titulo ilike '%zarvox%'
       or exists (select 1 from public.notas_publicas n where n.tarefa_id = t.id and n.corpo ilike '%zarvox%')
       or exists (select 1 from public.notas_privadas n where n.tarefa_id = t.id and n.corpo ilike '%zarvox%'))),
  current_setting('acb.ag'));
select teste.ok('ACO11b artigos, pessoas e nome de grupo saem também nas leituras sob a RLS',
  (select count(*) from jsonb_array_elements(current_setting('acb.ag')::jsonb -> 'artigos' -> 'itens') i
     join public.artigos a on a.numero = i ->> 'numero')
    = jsonb_array_length(current_setting('acb.ag')::jsonb -> 'artigos' -> 'itens')
  and jsonb_array_length(current_setting('acb.ag')::jsonb -> 'artigos' -> 'itens') > 0
  and (select count(*) from jsonb_array_elements(current_setting('acb.p2')::jsonb -> 'pessoas' -> 'itens') i
         join public.perfis p on p.email = i ->> 'email') = jsonb_array_length(current_setting('acb.p2')::jsonb -> 'pessoas' -> 'itens')
  and jsonb_array_length(current_setting('acb.p2')::jsonb -> 'pessoas' -> 'itens') > 0
  and (select count(*) from jsonb_array_elements(current_setting('acb.ag')::jsonb -> 'registros' -> 'itens') i
         join public.grupos g on g.nome = i ->> 'grupo')
    = (select count(*) from jsonb_array_elements(current_setting('acb.ag')::jsonb -> 'registros' -> 'itens') i where i ->> 'grupo' is not null)
  and (select count(*) from jsonb_array_elements(current_setting('acb.ag')::jsonb -> 'registros' -> 'itens') i where i ->> 'grupo' is not null) > 0,
  current_setting('acb.ag'));

-- ---------------------------------------------------------------------
-- ACO12, ACO17 e ACO19: demonstração
-- ---------------------------------------------------------------------
select teste.como(:'bdemo');
select set_config('acb.dm', public.buscar_global('zarvox')::text, false);
select set_config('acb.dp', public.buscar_global('qui')::text, false);
select teste.ok('ACO12 a conta de demonstração só acha pessoa do lote',
  pg_temp.gente(current_setting('acb.dp')::jsonb) = array['Quitéria do Lote'], current_setting('acb.dp'));
select teste.ok('ACO17 a conta de demonstração não acha o registro do lote com grupo e solicitante reais',
  pg_temp.regs(current_setting('acb.dm')::jsonb) = array['INC9000010']
  and pg_temp.item(current_setting('acb.dm')::jsonb, 'INC9000010') ->> 'grupo' = 'ACB Lote'
  and (select array_agg(numero order by numero) from public.tarefas where titulo ilike '%zarvox%' and numero like 'INC9%')
      = array['INC9000010'], current_setting('acb.dm'));
select teste.ok('ACO19 a conta de demonstração só acha artigo do lote',
  pg_temp.arts(current_setting('acb.dm')::jsonb) = array['KB9000004'], current_setting('acb.dm'));

-- ---------------------------------------------------------------------
-- ACO18 e ACO28: nome do grupo só com a leitura interna
-- ---------------------------------------------------------------------
select teste.ok('ACO18 o observador vê o registro sem o nome do grupo',
  pg_temp.item(current_setting('acb.obs')::jsonb, 'INC9000001') ->> 'numero' = 'INC9000001'
  and pg_temp.item(current_setting('acb.obs')::jsonb, 'INC9000001') ->> 'grupo' is null, current_setting('acb.obs'));
reset role;
select set_config('request.jwt.claims', '', false);
update public.tarefas set solicitante_id = :'bsol' where numero = 'INC9000003';
update public.tarefas set responsavel_id = :'breq', solicitante_id = :'breq' where numero = 'INC9000006';
set role authenticated;
select teste.como(:'breq');
select set_config('acb.rq2', public.buscar_global('nota publica excluida')::text, false);
select teste.ok('ACO28 o responsável vê o nome do grupo (controle positivo)',
  pg_temp.item(current_setting('acb.rq2')::jsonb, 'INC9000006') ->> 'grupo' = 'ACB Redes', current_setting('acb.rq2'));

-- ---------------------------------------------------------------------
-- ACO13: número direto, na paridade com o domínio
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ACO13a o número canônico do banco é o das fixtures, a mesma do domínio',
  count(*) > 0 and bool_and(privado.numero_da_busca(c ->> 'termo') is not distinct from (c ->> 'numero')))
  from jsonb_array_elements(:'busca_casos'::jsonb -> 'numeros') c;
set role authenticated;
select teste.como(:'bag');
select set_config('acb.num', public.buscar_global('inc9000009')::text, false);
select teste.ok('ACO13b o número abre o registro como primeiro resultado, exato',
  current_setting('acb.num')::jsonb -> 'registros' -> 'itens' -> 0 ->> 'numero' = 'INC9000009'
  and current_setting('acb.num')::jsonb -> 'registros' -> 'itens' -> 0 ->> 'exato' = 'true', current_setting('acb.num'));
select set_config('acb.num2', public.buscar_global('inc9000002')::text, false);
select teste.ok('ACO13c número que a pessoa não vê não gera linha (o registro que o cita aparece, sem ser exato)',
  pg_temp.regs(current_setting('acb.num2')::jsonb) = array['INC9000001']
  and pg_temp.item(current_setting('acb.num2')::jsonb, 'INC9000001') ->> 'exato' = 'false'
  and not current_setting('acb.num2')::jsonb ? 'limitado'
  and current_setting('acb.num2')::jsonb -> 'registros' ->> 'mais' = 'false', current_setting('acb.num2'));

-- ---------------------------------------------------------------------
-- ACO14: 60 buscas por minuto por pessoa
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
insert into public.eventos_limite (chave) select 'busca:' || :'blim' from generate_series(1, 59);
set role authenticated;
select teste.como(:'blim');
select set_config('acb.l60', public.buscar_global('zarvox')::text, false);
select set_config('acb.l61', public.buscar_global('zarvox')::text, false);
select teste.ok('ACO14 a 60ª busca responde e a 61ª volta como limitada, sem resultado',
  not current_setting('acb.l60')::jsonb ? 'limitado' and current_setting('acb.l61')::jsonb = '{"limitado": true}'::jsonb,
  current_setting('acb.l61'));

-- ---------------------------------------------------------------------
-- ACO29: metacaracteres, teto de candidatos e termo frequente
-- ---------------------------------------------------------------------
select teste.como(:'bag');
select set_config('acb.meta', public.buscar_global($t$':* & | ! ( ) % _ \ zarvox$t$)::text, false);
select set_config('acb.meta2', public.buscar_global('%%')::text, false);
select teste.ok('ACO29a metacaracteres de tsquery e de like não quebram nem casam tudo',
  'INC9000001' = any (pg_temp.regs(current_setting('acb.meta')::jsonb))
  and current_setting('acb.meta2')::jsonb -> 'registros' ->> 'total' = '0'
  and current_setting('acb.meta2')::jsonb -> 'pessoas' ->> 'total' = '0'
  and not current_setting('acb.meta2')::jsonb ? 'limitado', current_setting('acb.meta2'));
reset role;
select set_config('request.jwt.claims', '', false);
set session_replication_role = replica;
-- 600 invisíveis ao agente (grupo restrito) com "volumex", mais um visível
-- mais antigo que todos; 5.100 comuns visíveis com "frequentex" (acima dos
-- 5.000 casamentos, o percurso por data).
insert into public.tarefas (numero, tipo, estado, titulo, grupo_atribuido_id, grupo_restrito_id, sensivel, atualizado_em)
select 'INC91' || lpad(n::text, 5, '0'), 'incidente', 'em_atendimento', 'volumex oculto',
       current_setting('acb.g_r')::bigint, current_setting('acb.g_r')::bigint, true, now() - interval '2 hours'
  from generate_series(1, 600) n;
insert into public.tarefas (numero, tipo, estado, titulo, grupo_atribuido_id, atualizado_em)
values ('INC9200001', 'incidente', 'em_atendimento', 'volumex antigo', current_setting('acb.g_a')::bigint, now() - interval '300 days');
insert into public.tarefas (numero, tipo, estado, titulo, grupo_atribuido_id, atualizado_em)
select 'INC93' || lpad(n::text, 5, '0'), 'incidente', 'em_atendimento', 'frequentex',
       current_setting('acb.g_a')::bigint, now() - make_interval(secs => n)
  from generate_series(1, 5100) n;
set session_replication_role = origin;
set role authenticated;
select teste.como(:'bag');
select set_config('acb.v', public.buscar_global('volumex', 'registros')::text, false);
select teste.ok('ACO29b registro invisível não entra nos candidatos: o visível antigo aparece sem "mais"',
  pg_temp.regs(current_setting('acb.v')::jsonb) = array['INC9200001']
  and current_setting('acb.v')::jsonb -> 'registros' ->> 'mais' = 'false', current_setting('acb.v'));
select set_config('acb.fq', public.buscar_global('frequentex', 'registros')::text, false);
select teste.ok('ACO29c termo frequente: os mais recentes, "100+" e "há mais"',
  current_setting('acb.fq')::jsonb -> 'registros' ->> 'total' = '101'
  and current_setting('acb.fq')::jsonb -> 'registros' ->> 'mais' = 'true'
  and current_setting('acb.fq')::jsonb -> 'registros' -> 'itens' -> 0 ->> 'numero' = 'INC9300001',
  current_setting('acb.fq'));
select teste.como(:'bobs');
select set_config('acb.fo', public.buscar_global('frequentex', 'registros')::text, false);
select teste.ok('ACO29d termo frequente: os invisíveis não contam nem marcam "mais"; só o do próprio grupo, o mais antigo',
  pg_temp.regs(current_setting('acb.fo')::jsonb) = array['INC9200002']
  and not current_setting('acb.fo')::jsonb ? 'limitado'
  and current_setting('acb.fo')::jsonb -> 'registros' ->> 'mais' = 'false', current_setting('acb.fo'));
select teste.como(:'baud');
select set_config('acb.vo', public.buscar_global('volumex', 'registros')::text, false);
select teste.ok('ACO29e registro visível mais antigo que o teto de candidatos fica de fora, com "há mais"',
  current_setting('acb.vo')::jsonb -> 'registros' ->> 'mais' = 'true'
  and not 'INC9200001' = any (pg_temp.regs(current_setting('acb.vo')::jsonb)), current_setting('acb.vo'));
reset role;
select set_config('request.jwt.claims', '', false);
delete from public.eventos_limite where chave like 'busca:%';

-- ---------------------------------------------------------------------
-- ACO32 e ACO33: o invisível não gasta os tetos (R0290-01). 99 iscas, sem
-- grupo, que cada leitor vê só pela conferência por registro (99 das 100
-- chamadas da busca): um candidato invisível que entrasse já mudaria "total"
-- e "mais". blei as vê por ler todos os incidentes, bout como solicitante e
-- bges (gestor de mudanças) como observador.
-- ---------------------------------------------------------------------
\set bges   'c3000000-0000-0000-0000-000000000110'
insert into auth.users (id, email) values (:'bges', 'acob10@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email) values (:'bges', 'Pessoa ACB 10', 'acob10@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.papeis_usuario (usuario_id, papel) values (:'bges', 'agente'), (:'bges', 'gestor_de_mudancas');
insert into public.grupos (nome) values ('ACB Trava');
select set_config('acb.g_t', (select id::text from public.grupos where nome = 'ACB Trava'), false);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values (current_setting('acb.g_t')::bigint, :'badm', false);

set session_replication_role = replica;
insert into public.tarefas (numero, tipo, estado, titulo, solicitante_id, atualizado_em)
select 'INC94001' || lpad(n::text, 2, '0'), 'incidente', 'em_atendimento', 'quaxor vorpex zumvor plimor isca',
       :'bout', now() - interval '2 hours'
  from generate_series(1, 99) n;
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
select id, :'bges'::uuid, 'observador' from public.tarefas where numero like 'INC94001%';
-- Três ocultos mais novos e um mais antigo, todos sensíveis do grupo restrito.
select pg_temp.reg('INC94002' || lpad(n::text, 2, '0'), 'quaxor', jsonb_build_object('sensivel', true,
         'grupo', current_setting('acb.g_r'), 'restrito', current_setting('acb.g_r'),
         'idade', case when n = 4 then '3 days' else '1 minute' end))
  from generate_series(1, 4) n;
-- Duas mudanças sensíveis de outro grupo, com o termo só na nota privada
-- (com 99 iscas, uma só chamada a mais ainda caberia no teto).
select pg_temp.reg(x.num, 'mudanca reservada', jsonb_build_object('tipo', 'mudanca', 'estado', 'agendada',
  'sensivel', true, 'grupo', current_setting('acb.g_r'), 'restrito', current_setting('acb.g_r'), 'idade', '1 minute'))
  from (values ('CHG9400001'), ('CHG9400002')) x (num);
insert into public.notas_privadas (tarefa_id, corpo)
select t.id, x.corpo from (values ('CHG9400001', 'zumvor reservado'), ('CHG9400002', 'zumvor reservado'), ('CHG9000001', 'vorpex interno'),
                                  ('RITM9000001', 'gluvex do item'), ('INC9000005', 'gluvex do incidente')) x (numero, corpo)
  join public.tarefas t on t.numero = x.numero;
select pg_temp.reg('ITASK9400001', 'tarefa do incidente', jsonb_build_object('tipo', 'tarefa_incidente', 'estado', 'aberta',
  'grupo', current_setting('acb.g_b'), 'pai', (select id::text from public.tarefas where numero = 'INC9000005')));
-- Um sensível por ramo da trava, que o administrador só vê por aquele ramo.
select pg_temp.reg(x.num, x.titulo, jsonb_build_object('sensivel', true, 'grupo', current_setting('acb.g_r'),
         'restrito', current_setting('acb.g_r')) || x.extra)
  from (values ('INC9400301', 'trelvux responsavel', jsonb_build_object('responsavel', :'badm')),
               ('INC9400302', 'trelvux restrito', jsonb_build_object('restrito', current_setting('acb.g_t'))),
               ('INC9400303', 'trelvux atribuido', jsonb_build_object('grupo', current_setting('acb.g_t'))),
               ('INC9400304', 'trelvux participante', '{}'::jsonb),
               ('INC9400305', 'trelvux liberado', '{}'::jsonb),
               ('INC9400306', 'trelvux pela filha', '{}'::jsonb),
               ('INC9400308', 'trelvux sem ramo', '{}'::jsonb)) x (num, titulo, extra);
select pg_temp.reg('INC9400307', 'pai da tarefa', jsonb_build_object('grupo', current_setting('acb.g_t')));
select pg_temp.reg('ITASK9400307', 'trelvux pelo pai', jsonb_build_object('tipo', 'tarefa_incidente', 'estado', 'aberta',
  'sensivel', true, 'grupo', current_setting('acb.g_r'), 'restrito', current_setting('acb.g_r'),
  'pai', (select id::text from public.tarefas where numero = 'INC9400307')));
select pg_temp.reg('ITASK9400306', 'tarefa liberadora', jsonb_build_object('tipo', 'tarefa_incidente', 'estado', 'aberta',
  'grupo', current_setting('acb.g_t'), 'pai', (select id::text from public.tarefas where numero = 'INC9400306')));
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
select id, :'badm'::uuid, 'observador' from public.tarefas where numero = 'INC9400304';
insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
select id, current_setting('acb.g_t')::bigint from public.tarefas where numero = 'INC9400305';
set session_replication_role = origin;
delete from public.eventos_limite where chave like 'busca:%';

set role authenticated;
select teste.como(:'blei');
select set_config('acb.q', public.buscar_global('quaxor', 'registros')::text, false);
select set_config('acb.pl', public.buscar_global('plimor', 'registros')::text, false);
select teste.ok('ACO32a sensíveis ocultos candidatos não mudam o total nem marcam "mais"',
  current_setting('acb.q')::jsonb -> 'registros' ->> 'total' = '99'
  and current_setting('acb.q')::jsonb -> 'registros' ->> 'mais' = 'false'
  and current_setting('acb.pl')::jsonb -> 'registros' ->> 'total' = '99'
  and current_setting('acb.pl')::jsonb -> 'registros' ->> 'mais' = 'false',
  ((current_setting('acb.q')::jsonb -> 'registros') - 'itens')::text);
select teste.como(:'bout');
select set_config('acb.vp', public.buscar_global('vorpex', 'registros')::text, false);
select teste.ok('ACO32b nota privada de registro visível sem a leitura interna não muda o total nem marca "mais"',
  current_setting('acb.vp')::jsonb -> 'registros' ->> 'total' = '99'
  and current_setting('acb.vp')::jsonb -> 'registros' ->> 'mais' = 'false',
  ((current_setting('acb.vp')::jsonb -> 'registros') - 'itens')::text);
select teste.como(:'bges');
select set_config('acb.zv', public.buscar_global('zumvor', 'registros')::text, false);
select teste.ok('ACO32c gestor de mudanças: a nota privada da mudança sensível de outro grupo não conta',
  current_setting('acb.zv')::jsonb -> 'registros' ->> 'total' = '99'
  and current_setting('acb.zv')::jsonb -> 'registros' ->> 'mais' = 'false',
  ((current_setting('acb.zv')::jsonb -> 'registros') - 'itens')::text);
-- Controles positivos: o pré-filtro não ficou mais estreito que a leitura.
select teste.como(:'bout');
select set_config('acb.gl', public.buscar_global('gluvex', 'registros')::text, false);
select teste.como(:'bag');
select set_config('acb.vg', public.buscar_global('vorpex interno', 'registros')::text, false);
select teste.ok('ACO33a a nota privada casa para quem lê o interno: grupo, SCTASK do item e ITASK do incidente',
  pg_temp.regs(current_setting('acb.gl')::jsonb) = array['INC9000005', 'RITM9000001']
  and pg_temp.item(current_setting('acb.vg')::jsonb, 'CHG9000001') ->> 'onde' = 'nota_privada',
  current_setting('acb.gl') || current_setting('acb.vg'));
select teste.como(:'badm');
select set_config('acb.tr', public.buscar_global('trelvux', 'registros')::text, false);
select teste.ok('ACO33b cada ramo da trava do sensível continua valendo, e o conjunto é o da RLS',
  pg_temp.regs(current_setting('acb.tr')::jsonb) = array['INC9400301', 'INC9400302', 'INC9400303', 'INC9400304',
    'INC9400305', 'INC9400306', 'ITASK9400307']
  and pg_temp.regs(current_setting('acb.tr')::jsonb)
      = (select array_agg(t.numero order by t.numero) from public.tarefas t where t.titulo like 'trelvux%'),
  current_setting('acb.tr'));
reset role;
select set_config('request.jwt.claims', '', false);
delete from public.eventos_limite where chave like 'busca:%';

-- ---------------------------------------------------------------------
-- ACO15: grants por OID
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ACO15 as funções da base são só da sessão: nem anon nem service_role',
  count(*) = 3
  and bool_and(not has_function_privilege('anon', p.oid, 'execute'))
  and bool_and(not has_function_privilege('service_role', p.oid, 'execute'))
  and bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
  and bool_and(p.prosecdef))
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('listar_base_de_conhecimento', 'opcoes_do_editor_de_artigo', 'buscar_global');
select teste.ok('ACO15b os auxiliares da busca não são executáveis pela sessão',
  count(*) = 2 and bool_and(not has_function_privilege('authenticated', p.oid, 'execute')
                            and not has_function_privilege('anon', p.oid, 'execute')))
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'privado' and p.proname in ('numero_da_busca', 'normalizar_para_busca');

update public.instalacao set mfa_obrigatorio_papeis = current_setting('aco.mfa_antes')::text[];
