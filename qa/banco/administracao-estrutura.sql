-- =====================================================================
-- Spec 0031: estrutura, grupos, categorias e serviços na administração
-- (AES, prefixo c2e00000). Antes do configuracao.sql. As condições C1 a C4
-- do G1 (docs/09-seguranca/revisao-spec-0031.md): a contagem de uso das
-- categorias, a explicação de acesso sem o sensível, o aviso da inclusão
-- em grupo que abre registro sensível e as guardas do lote.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
reset role;
select set_config('request.jwt.claims', '', false);

create or replace function teste.em(p text) returns text language sql immutable as $$
  select p || chr(64) || 'exemplo.invalid';
$$;
grant execute on function teste.em(text) to public;
create or replace function teste.aes_id(p_n int) returns uuid language sql immutable as $$
  select ('c2e00000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
grant execute on function teste.aes_id(int) to public;
-- Executa num bloco que sempre se desfaz e devolve "sqlstate:detalhe".
create or replace function teste.aes_recusa(p_sql text) returns text language plpgsql as $$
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
grant execute on function teste.aes_recusa(text) to public;
create or replace function teste.aes_g(p_nome text) returns bigint language sql stable security definer set search_path = '' as $$
  select id from public.grupos where nome = 'AES ' || p_nome;
$$;
grant execute on function teste.aes_g(text) to public;
create or replace function teste.aes_t(p_titulo text) returns bigint language sql stable security definer set search_path = '' as $$
  select id from public.tarefas where titulo = 'AES ' || p_titulo;
$$;
grant execute on function teste.aes_t(text) to public;
create or replace function teste.aes_n(p_titulo text) returns text language sql stable security definer set search_path = '' as $$
  select numero from public.tarefas where titulo = 'AES ' || p_titulo;
$$;
grant execute on function teste.aes_n(text) to public;
-- Avisos da inclusão no grupo, por destinatário.
create or replace function teste.aes_avisos(p_grupo text, p_para int) returns bigint language sql stable as $$
  select count(*) from public.notificacoes_app n
   where n.destinatario_id = teste.aes_id(p_para) and n.titulo = 'Nova pessoa em grupo restrito'
     and n.texto like '%grupo restrito AES ' || p_grupo || '.';
$$;
grant execute on function teste.aes_avisos(text, int) to public;

-- ---------------------------------------------------------------------
-- Fixtures: 1 e 2 administradores, 3 agente, 4 e 10 a 17 pessoas comuns
-- (incluídas nos grupos), 5 auditor, 6 pessoa do lote, 7 administrador do
-- lote (perfil isolado), 8 solicitante, 9 coordenador do grupo restrito.
-- A instalação fica com a demonstração no mesmo banco e volta no fim.
-- ---------------------------------------------------------------------
select set_config('aes.dedicada', (select demo_dedicada::text from public.instalacao), false);
select set_config('aes.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set demo_dedicada = false, mfa_obrigatorio_papeis = '{}' where id;
insert into public.lotes_demo (id, descricao, estado) values (teste.aes_id(99), 'Lote AES', 'ativo');
insert into auth.users (id, email) select teste.aes_id(n), teste.em('aes' || n) from generate_series(1, 17) n;
insert into public.perfis (id, nome, email, lote_demo_id)
select teste.aes_id(n), 'AES pessoa ' || n, teste.em('aes' || n), case when n in (6, 7) then teste.aes_id(99) end
  from generate_series(1, 17) n;
insert into public.papeis_usuario (usuario_id, papel)
values (teste.aes_id(1), 'administrador'), (teste.aes_id(2), 'administrador'), (teste.aes_id(3), 'agente'),
       (teste.aes_id(5), 'auditor'), (teste.aes_id(7), 'administrador'), (teste.aes_id(9), 'agente');
insert into public.grupos (nome, finalidade)
select 'AES ' || n, 'atendimento'
  from unnest(array['comum', 'restrito', 'categoria', 'item', 'lista', 'registro', 'lista do registro', 'nada', 'rh',
                    'leitura']) n;
insert into public.grupos (nome, finalidade, lote_demo_id) values ('AES do lote', 'atendimento', teste.aes_id(99));
update public.grupos set restrito = true where nome = 'AES restrito';
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
values (teste.aes_g('restrito'), teste.aes_id(9), true), (teste.aes_g('rh'), teste.aes_id(8), false),
       (teste.aes_g('leitura'), teste.aes_id(8), false);
-- Origens do sensível, uma por grupo (C6, Provas 415 a 419).
insert into public.categorias_registro (tipo, nome, sensivel, grupo_restrito_id)
values ('incidente', 'AES cat sensível', true, teste.aes_g('categoria'));
insert into public.categorias_registro (tipo, nome) values ('incidente', 'AES cat comum'), ('incidente', 'AES cat vazia'),
  ('incidente', 'AES cat depois');
insert into public.itens_catalogo (nome, publicado, sensivel, grupo_restrito_id)
values ('AES item sensível', true, true, teste.aes_g('item'));
insert into public.itens_catalogo (nome, publicado) values ('AES item comum', true);
insert into public.grupos_acesso_sensivel (item_catalogo_id, grupo_id)
select i.id, teste.aes_g('lista') from public.itens_catalogo i where i.nome = 'AES item comum';
insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
select i.id, 1, '[]'::jsonb from public.itens_catalogo i where i.nome in ('AES item sensível', 'AES item comum');

begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, categoria_id, sensivel, grupo_restrito_id)
select 'incidente', 'novo', 'AES ' || v.t, teste.aes_id(8), teste.aes_g(v.g),
       (select c.id from public.categorias_registro c where c.nome = 'AES ' || v.c), v.s,
       case when v.s then teste.aes_g(v.g) end
  from (values ('inc comum 1', 'comum', 'cat comum', false), ('inc comum 2', 'comum', 'cat comum', false),
               ('inc sens comum', 'registro', 'cat comum', true), ('inc depois', 'comum', 'cat depois', false),
               ('inc restrito', 'restrito', 'cat comum', true)) v (t, g, c, s);
insert into public.incidentes (id) select id from public.tarefas where titulo like 'AES inc %';
insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id) values (teste.aes_t('inc sens comum'), teste.aes_g('lista do registro'));
commit;
-- REQ comum com um RITM sensível (grupo rh) e um comum (grupo leitura): a
-- pessoa 8 alcança os dois pelos grupos (motivo item_da_requisicao).
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id) values ('requisicao', 'aberta', 'AES req', teste.aes_id(4));
insert into public.requisicoes (id) values (teste.aes_t('req'));
insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, grupo_atribuido_id, sensivel, grupo_restrito_id)
values ('item_requisicao', teste.aes_t('req'), 'aberto', 'AES ritm sensível', teste.aes_id(4), teste.aes_g('rh'), true, teste.aes_g('rh')),
       ('item_requisicao', teste.aes_t('req'), 'aberto', 'AES ritm comum', teste.aes_id(4), teste.aes_g('leitura'), false, null);
insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select t.id, i.id, v.id, teste.aes_id(4)
  from public.tarefas t
  join public.itens_catalogo i on i.nome = case when t.sensivel then 'AES item sensível' else 'AES item comum' end
  join public.versoes_formulario v on v.item_catalogo_id = i.id
 where t.titulo in ('AES ritm sensível', 'AES ritm comum');
commit;
-- AES04/Prova 403: categoria comum que passa a sensível com registro comum.
update public.categorias_registro set sensivel = true, grupo_restrito_id = teste.aes_g('restrito') where nome = 'AES cat depois';

-- ---------------------------------------------------------------------
-- AES01 e AES03: a contagem por categoria, sem o sensível (C4)
-- ---------------------------------------------------------------------
select teste.como(teste.aes_id(1)::text, 'aal2'); set role authenticated;
select set_config('aes.r', public.contar_uso_de_categorias()::text, false);
reset role;
create or replace function pg_temp.aes_uso(p_cat text) returns bigint language sql stable as $$
  select (e ->> 'registros')::bigint from jsonb_array_elements(current_setting('aes.r')::jsonb) e
   where (e ->> 'id')::bigint = (select c.id from public.categorias_registro c where c.nome = 'AES ' || p_cat);
$$;
select teste.ok('AES01a categoria comum conta os registros comuns', pg_temp.aes_uso('cat comum') = 2);
select teste.ok('AES01b categoria sem registro fica fora', pg_temp.aes_uso('cat vazia') is null);
select teste.ok('AES01c a forma é id e registros', (select bool_and(e ?& array['id', 'registros'] and (select count(*) from jsonb_object_keys(e)) = 2)
  from jsonb_array_elements(current_setting('aes.r')::jsonb) e) and jsonb_array_length(current_setting('aes.r')::jsonb) > 0);
select teste.ok('AES03a o registro sensível não conta na categoria comum', pg_temp.aes_uso('cat comum') = 2);
select teste.ok('AES03b a categoria sensível não tem número', pg_temp.aes_uso('cat depois') is null);
select teste.ok('AES04a marcar a categoria sensível não muda o registro que já existia',
  not (select sensivel from public.tarefas where id = teste.aes_t('inc depois')));

-- ---------------------------------------------------------------------
-- AES02: a guarda da contagem e o revoke
-- ---------------------------------------------------------------------
select teste.ok('AES02a anon não executa a contagem',
  not has_function_privilege('anon', 'public.contar_uso_de_categorias()', 'execute'));
select teste.ok('AES02b service_role não executa a contagem',
  not has_function_privilege('service_role', 'public.contar_uso_de_categorias()', 'execute'));
select teste.ok('AES02c authenticated executa a contagem',
  has_function_privilege('authenticated', 'public.contar_uso_de_categorias()', 'execute'));
select teste.como(teste.aes_id(3)::text, 'aal2'); set role authenticated;
select teste.ok('AES02d agente não conta', teste.aes_recusa('perform public.contar_uso_de_categorias()') like '42501:%');
reset role;
select teste.como(teste.aes_id(5)::text, 'aal2'); set role authenticated;
select teste.ok('AES02e auditor não conta', teste.aes_recusa('perform public.contar_uso_de_categorias()') like '42501:%');
reset role;
select teste.como(teste.aes_id(7)::text, 'aal2'); set role authenticated;
select teste.ok('AES02f administrador do lote não conta', teste.aes_recusa('perform public.contar_uso_de_categorias()') like '42501:%');
reset role;
select set_config('request.jwt.claims', '', false); set role anon;
select teste.ok('AES02g sem sessão não conta', teste.aes_recusa('perform public.contar_uso_de_categorias()') like '42501:%');
reset role;
select teste.como(teste.aes_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('AES02h o administrador conta', teste.aes_recusa('perform public.contar_uso_de_categorias()') = 'P0001:');
reset role;

-- ---------------------------------------------------------------------
-- AES05: a explicação de acesso sem o sensível (C1)
-- ---------------------------------------------------------------------
select set_config('aes.trilha_antes', (select count(*)::text from public.auditoria where acao = 'acesso.explicado'), false);
select teste.como(teste.aes_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('AES05a o administrador fora do grupo não explica o registro sensível',
  teste.aes_recusa(format('perform public.explicar_acesso(%L, %L)', teste.aes_id(8), teste.aes_n('inc sens comum'))) like '28S01:%');
select set_config('aes.r', public.explicar_acesso(teste.aes_id(8), teste.aes_n('inc comum 1'))::text, false);
reset role;
select teste.ok('AES05b o registro comum é explicado (solicitante)',
  (current_setting('aes.r')::jsonb ->> 've')::boolean
  and current_setting('aes.r')::jsonb -> 'motivos' @> '[{"regra": "solicitante"}]');
select teste.como(teste.aes_id(1)::text, 'aal2'); set role authenticated;
select set_config('aes.r', public.explicar_acesso(teste.aes_id(8), teste.aes_n('req'))::text, false);
reset role;
select teste.ok('AES05c o item sensível da REQ comum sai dos motivos',
  not (current_setting('aes.r')::jsonb -> 'motivos' @> jsonb_build_array(jsonb_build_object('regra', 'item_da_requisicao', 'registro', teste.aes_n('ritm sensível')))));
select teste.ok('AES05d o item comum da mesma REQ continua nos motivos',
  current_setting('aes.r')::jsonb -> 'motivos' @> jsonb_build_array(jsonb_build_object('regra', 'item_da_requisicao', 'registro', teste.aes_n('ritm comum'))));
select teste.ok('AES05e a consulta atendida fica na trilha, sem título',
  (select count(*) from public.auditoria where acao = 'acesso.explicado') = current_setting('aes.trilha_antes')::bigint + 2
  and exists (select 1 from public.auditoria a where a.acao = 'acesso.explicado' and a.ator_id = teste.aes_id(1)
                 and a.depois = jsonb_build_object('pessoa', teste.aes_id(8), 'numero', teste.aes_n('req'))));
-- Controle positivo: o administrador membro do grupo restrito explica o sensível.
insert into public.membros_grupo (grupo_id, usuario_id) values (teste.aes_g('restrito'), teste.aes_id(2));
select teste.como(teste.aes_id(2)::text, 'aal2'); set role authenticated;
select set_config('aes.r', public.explicar_acesso(teste.aes_id(8), teste.aes_n('inc restrito'))::text, false);
reset role;
select teste.ok('AES05f o administrador do grupo restrito explica o sensível',
  current_setting('aes.r')::jsonb ->> 'titulo' = 'AES inc restrito' and current_setting('aes.r')::jsonb -> 'motivos' @> '[{"regra": "solicitante"}]');
delete from public.membros_grupo where grupo_id = teste.aes_g('restrito') and usuario_id = teste.aes_id(2);
select teste.como(teste.aes_id(5)::text, 'aal2'); set role authenticated;
select set_config('aes.r', public.explicar_acesso(teste.aes_id(8), teste.aes_n('inc sens comum'))::text, false);
reset role;
select teste.ok('AES05g o auditor passa a trava e recebe a explicação', (current_setting('aes.r')::jsonb ->> 've') is not null
  and current_setting('aes.r')::jsonb ->> 'titulo' = 'AES inc sens comum');

-- ---------------------------------------------------------------------
-- AES06: as guardas do lote (C3)
-- ---------------------------------------------------------------------
select teste.como(teste.aes_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('AES06a pessoa real em grupo do lote é recusada',
  teste.aes_recusa(format('perform public.incluir_membro_grupo(%s, %L, false)', teste.aes_g('do lote'), teste.aes_id(4))) = '22023:lote');
select teste.ok('AES06b pessoa do lote em grupo real é recusada',
  teste.aes_recusa(format('perform public.incluir_membro_grupo(%s, %L, true)', teste.aes_g('comum'), teste.aes_id(6))) = '22023:lote');
select teste.ok('AES06c controle: pessoa real em grupo real entra',
  teste.aes_recusa(format('perform public.incluir_membro_grupo(%s, %L, false)', teste.aes_g('comum'), teste.aes_id(4))) = 'P0001:');
select teste.ok('AES06e grupo com pai do lote é recusado',
  teste.aes_recusa(format($q$perform public.salvar_grupo(null, null, 'AES filho', null, 'atendimento', null, %s, false, false, null, null, null, null, true, false)$q$,
                          teste.aes_g('do lote'))) = '22023:lote');
select teste.ok('AES06f controle: grupo com pai real é aceito',
  teste.aes_recusa(format($q$perform public.salvar_grupo(null, null, 'AES filho', null, 'atendimento', null, %s, false, false, null, null, null, null, true, false)$q$,
                          teste.aes_g('comum'))) = 'P0001:');
select teste.ok('AES06g categoria sensível com grupo do lote é recusada',
  teste.aes_recusa(format($q$perform public.salvar_categoria(null, null, 'incidente', 'AES cat lote', null, true, %s, true)$q$,
                          teste.aes_g('do lote'))) = '22023:lote');
select teste.ok('AES06h controle: categoria sensível com grupo real é aceita',
  teste.aes_recusa(format($q$perform public.salvar_categoria(null, null, 'incidente', 'AES cat real', null, true, %s, true)$q$,
                          teste.aes_g('restrito'))) = 'P0001:');
select teste.ok('AES06i serviço com grupo do lote é recusado',
  teste.aes_recusa(format($q$perform public.salvar_servico(null, null, 'AES serviço', null, 'media', %s, null, null, null, true)$q$,
                          teste.aes_g('do lote'))) = '22023:lote');
select teste.ok('AES06j serviço com dono do lote é recusado',
  teste.aes_recusa(format($q$perform public.salvar_servico(null, null, 'AES serviço', null, 'media', null, %L, null, null, true)$q$,
                          teste.aes_id(6))) = '22023:lote');
select teste.ok('AES06k controle: serviço com grupo e dono reais é aceito',
  teste.aes_recusa(format($q$perform public.salvar_servico(null, null, 'AES serviço', null, 'media', %s, %L, null, null, true)$q$,
                          teste.aes_g('comum'), teste.aes_id(4))) = 'P0001:');
reset role;
select teste.ok('AES06d grupo do lote no convite é recusado',
  teste.aes_recusa(format($q$perform privado.grupos_do_convite('[{"grupo_id": %s}]'::jsonb)$q$, teste.aes_g('do lote'))) = '22023:lote');
select teste.ok('AES06l controle: grupo real no convite é aceito',
  teste.aes_recusa(format($q$perform privado.grupos_do_convite('[{"grupo_id": %s}]'::jsonb)$q$, teste.aes_g('comum'))) = 'P0001:');
-- Instalação dedicada à demonstração: a guarda não se aplica.
update public.instalacao set demo_dedicada = true where id;
select teste.como(teste.aes_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('AES06m numa instalação dedicada a guarda do lote não se aplica',
  teste.aes_recusa(format('perform public.incluir_membro_grupo(%s, %L, false)', teste.aes_g('do lote'), teste.aes_id(4))) = 'P0001:');
reset role;
update public.instalacao set demo_dedicada = false where id;

-- ---------------------------------------------------------------------
-- AES07: o aviso da inclusão em grupo que abre registro sensível (C2)
-- ---------------------------------------------------------------------
-- Pessoa 10 a 17 entram, uma por grupo; quem age é o administrador 1. Sem
-- coordenador, o aviso vai aos outros administradores (o 2 é um deles).
select teste.como(teste.aes_id(1)::text, 'aal2'); set role authenticated;
select public.incluir_membro_grupo(teste.aes_g(v.g), teste.aes_id(v.p), false)
  from (values ('restrito', 10), ('categoria', 11), ('item', 12), ('lista', 13), ('registro', 14),
               ('lista do registro', 15), ('nada', 16), ('comum', 17)) v (g, p);
reset role;
select teste.ok('AES07a a marca "Restrito" avisa o coordenador, não os administradores',
  teste.aes_avisos('restrito', 9) = 1 and teste.aes_avisos('restrito', 2) = 0);
select teste.ok('AES07b grupo de categoria sensível avisa os administradores', teste.aes_avisos('categoria', 2) = 1);
select teste.ok('AES07c grupo de item sensível avisa os administradores', teste.aes_avisos('item', 2) = 1);
select teste.ok('AES07d grupo da lista sensível do item avisa os administradores', teste.aes_avisos('lista', 2) = 1);
select teste.ok('AES07e grupo de registro sensível avisa os administradores', teste.aes_avisos('registro', 2) = 1);
select teste.ok('AES07f grupo da lista sensível do registro avisa os administradores', teste.aes_avisos('lista do registro', 2) = 1);
select teste.ok('AES07g controle: grupo comum não avisa', teste.aes_avisos('nada', 2) = 0 and teste.aes_avisos('comum', 2) = 0);
select teste.ok('AES07h quem age e quem entra não são avisados',
  teste.aes_avisos('categoria', 1) = 0 and teste.aes_avisos('categoria', 11) = 0);
select teste.ok('AES07i o administrador do lote não é avisado', teste.aes_avisos('categoria', 7) = 0);

-- ---------------------------------------------------------------------
-- Devolve a instalação.
-- ---------------------------------------------------------------------
update public.instalacao set demo_dedicada = current_setting('aes.dedicada')::boolean,
                             mfa_obrigatorio_papeis = current_setting('aes.mfa')::text[] where id;
select set_config('request.jwt.claims', '', false);
