-- =====================================================================
-- Spec 0024, leva C1 (seção 18.2): aprovações do registro e erro
-- conhecido do serviço (AIC). Migração 20270114101200. Antes do
-- configuracao.sql. Prefixo c3400000 nos UUIDs e "AIC" nos nomes.
-- Provas 500 a 505 (provar-regressao.sh).
--
-- 1 agente (grupo A); 2 solicitante; 3 agente isolado do lote (grupo A e
-- grupo L do lote); 4 agente do grupo restrito R.
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('aic.dedicada', (select demo_dedicada::text from public.instalacao), false);
update public.instalacao set demo_dedicada = false;

create function teste.aic_uid(p_n int) returns uuid language sql immutable as $$
  select ('c3400000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function teste.aic_id(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select max(t.id) from public.tarefas t where t.titulo = p_titulo;
$$;
-- A chamada que falha devolve o sqlstate (a guarda), a que passa, a resposta.
create function teste.aic_le(p_funcao text, p_titulo text) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  execute format('select public.%I(%s)', p_funcao, teste.aic_id(p_titulo)) into v;
  return coalesce(v, '"nulo"'::jsonb);
exception when others then
  return jsonb_build_object('erro', sqlstate);
end $$;
create function teste.aic_titulos(p jsonb) returns text language sql immutable as $$
  select coalesce(string_agg(x ->> 'titulo', ',' order by o), '') from jsonb_array_elements(p) with ordinality e (x, o);
$$;
grant execute on function teste.aic_uid(int), teste.aic_id(text), teste.aic_le(text, text), teste.aic_titulos(jsonb)
  to public;

insert into public.lotes_demo (id, descricao, estado) values (teste.aic_uid(901), 'Lote AIC', 'ativo');
insert into auth.users (id, email) select teste.aic_uid(n), teste.em('aic' || n) from generate_series(1, 4) n;
insert into public.perfis (id, nome, email)
select teste.aic_uid(n), (array['Agente AIC', 'Solicitante AIC', 'Isolado AIC', 'Restrito AIC'])[n], teste.em('aic' || n)
  from generate_series(1, 4) n;
update public.perfis set lote_demo_id = teste.aic_uid(901) where id = teste.aic_uid(3);
insert into public.papeis_usuario (usuario_id, papel)
values (teste.aic_uid(1), 'agente'), (teste.aic_uid(2), 'solicitante'), (teste.aic_uid(3), 'agente'), (teste.aic_uid(4), 'agente');
insert into public.grupos (nome) values ('AIC A'), ('AIC R');
insert into public.grupos (nome, lote_demo_id) values ('AIC L', teste.aic_uid(901));
select set_config('aic.g_' || lower(right(g.nome, 1)), g.id::text, false) from public.grupos g where g.nome like 'AIC _';
insert into public.membros_grupo (grupo_id, usuario_id)
select current_setting('aic.g_' || v.g)::bigint, teste.aic_uid(v.n)
  from (values ('a', 1), ('a', 3), ('l', 3), ('r', 4)) v (g, n);
insert into public.servicos (nome) values ('AIC serviço'), ('AIC outro');
select set_config('aic.s', (select id::text from public.servicos where nome = 'AIC serviço'), false);
select set_config('aic.o', (select id::text from public.servicos where nome = 'AIC outro'), false);
-- Portal sem público: todo perfil ativo o alcança.
insert into public.portais (slug, nome, publico) values ('aic-portal', 'AIC portal', true);

-- Incidentes: comum (A, serviço, solicitante 2), sensível (R), sem serviço
-- (A), do lote (L, serviço) e do lote com solicitante de fora (o perfil
-- isolado o vê pelo grupo, mas a restritiva do lote o esconde: PEND-593).
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, solicitante_id, servico_id, sensivel,
                            grupo_restrito_id, lote_demo_id)
select 'incidente', 'novo', 'AIC ' || v.n, current_setting('aic.g_' || v.g)::bigint,
       case when v.sol then teste.aic_uid(2) end, case when v.serv then current_setting('aic.s')::bigint end, v.sens,
       case when v.sens then current_setting('aic.g_r')::bigint end, case when v.lote then teste.aic_uid(901) end
  from (values ('comum', 'a', true, true, false, false), ('sensivel', 'r', true, true, true, false),
               ('sem servico', 'a', true, false, false, false), ('lote', 'l', false, true, false, true),
               ('lote misto', 'l', true, true, false, true))
       v (n, g, sol, serv, sens, lote);
insert into public.incidentes (id) select t.id from public.tarefas t where t.titulo like 'AIC %';
commit;
-- Um problema por artigo de erro conhecido (o publicado é único por problema).
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id)
select 'problema', 'novo', 'AIC prb ' || n, current_setting('aic.g_a')::bigint from generate_series(1, 8) n;
insert into public.problemas (id) select t.id from public.tarefas t where t.titulo like 'AIC prb %';
commit;
-- Artigos: P (portal, legível pelo solicitante), I1 a I3 (internos), D (do
-- lote), e os que não entram: rascunho, de outro serviço e sem a marca.
insert into public.artigos (numero, titulo, corpo, estado, visibilidade, publicado_em, erro_conhecido, problema_id,
                            servico_id, contorno, lote_demo_id)
select 'KBAIC' || v.n, 'AIC ' || v.t, 'Corpo', v.e, v.vis, case when v.e = 'publicado' then now() end, v.ec,
       teste.aic_id('AIC prb ' || v.n), case when v.outro then current_setting('aic.o') else current_setting('aic.s') end::bigint,
       'Contorno ' || v.t, case when v.t = 'D' then teste.aic_uid(901) end
  from (values (1, 'P', 'publicado', 'portal', true, false), (2, 'I1', 'publicado', 'interno', true, false),
               (3, 'I2', 'publicado', 'interno', true, false), (4, 'I3', 'publicado', 'interno', true, false),
               (5, 'D', 'publicado', 'interno', true, false), (6, 'rascunho', 'rascunho', 'interno', true, false),
               (7, 'outro', 'publicado', 'interno', true, true), (8, 'sem marca', 'publicado', 'interno', false, false))
       v (n, t, e, vis, ec, outro);
update public.artigos a set publicado_em = now() - make_interval(mins => v.m)
  from (values ('AIC P', 1), ('AIC I1', 2), ('AIC I2', 3), ('AIC I3', 4), ('AIC D', 5), ('AIC outro', 0), ('AIC sem marca', 0)) v (t, m)
 where a.titulo = v.t;
insert into public.artigos_portais (artigo_id, portal_id)
select a.id, p.id from public.artigos a, public.portais p where a.titulo = 'AIC P' and p.slug = 'aic-portal';
-- Duas aprovações no comum, em níveis diferentes, e uma no sensível.
insert into public.aprovacoes (tarefa_id, aprovador_id, nivel) values
 (teste.aic_id('AIC comum'), teste.aic_uid(2), 2), (teste.aic_id('AIC comum'), teste.aic_uid(1), 1),
 (teste.aic_id('AIC sensivel'), teste.aic_uid(2), 1);

-- ---------------------------------------------------------------------
-- AIC01: aprovações do registro.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select set_config('aic.r', teste.aic_le('ler_aprovacoes_do_registro', 'AIC comum')::text, false);
select set_config('aic.rs', teste.aic_le('ler_aprovacoes_do_registro', 'AIC sensivel')::text, false);
select set_config('aic.rv', teste.aic_le('ler_aprovacoes_do_registro', 'AIC sem servico')::text, false);
select teste.como(teste.aic_uid(3)::text, 'aal2');
select set_config('aic.ri', teste.aic_le('ler_aprovacoes_do_registro', 'AIC lote misto')::text, false);
select teste.como(teste.aic_uid(4)::text, 'aal2');
select set_config('aic.rr', teste.aic_le('ler_aprovacoes_do_registro', 'AIC sensivel')::text, false);
reset role;
select teste.ok('AIC01a quem vê lê as aprovações na ordem do nível, com o nome e sem id de pessoa',
  jsonb_array_length(current_setting('aic.r')::jsonb) = 2
  and current_setting('aic.r')::jsonb -> 0 ->> 'aprovador' = 'Agente AIC'
  and current_setting('aic.r')::jsonb -> 1 ->> 'aprovador' = 'Solicitante AIC'
  and current_setting('aic.r') not like '%c3400000%'
  and current_setting('aic.rv')::jsonb = '[]'::jsonb, current_setting('aic.r'));
select teste.ok('AIC01b o registro que a pessoa não vê volta nulo, e quem o vê lê',
  current_setting('aic.rs')::jsonb = '"nulo"'::jsonb and jsonb_array_length(current_setting('aic.rr')::jsonb) = 1,
  current_setting('aic.rs') || ' ' || current_setting('aic.rr'));
select teste.ok('AIC01c o perfil isolado não lê o registro do lote com pessoa de fora', current_setting('aic.ri')::jsonb = '"nulo"'::jsonb,
  current_setting('aic.ri'));

-- ---------------------------------------------------------------------
-- AIC02: a guarda das duas leituras.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(teste.aic_uid(2)::text, 'aal2');
select set_config('aic.g1', teste.aic_le('ler_aprovacoes_do_registro', 'AIC comum')::text, false);
select set_config('aic.g2', teste.aic_le('erros_conhecidos_do_registro', 'AIC comum')::text, false);
reset role;
select teste.ok('AIC02a quem não atende recebe 42501 nas duas leituras',
  current_setting('aic.g1')::jsonb ->> 'erro' = '42501' and current_setting('aic.g2')::jsonb ->> 'erro' = '42501',
  current_setting('aic.g1') || ' ' || current_setting('aic.g2'));

-- ---------------------------------------------------------------------
-- AIC03: o erro conhecido do serviço.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select set_config('aic.e', teste.aic_le('erros_conhecidos_do_registro', 'AIC comum')::text, false);
select set_config('aic.ev', teste.aic_le('erros_conhecidos_do_registro', 'AIC sem servico')::text, false);
select set_config('aic.es', teste.aic_le('erros_conhecidos_do_registro', 'AIC sensivel')::text, false);
select teste.como(teste.aic_uid(3)::text, 'aal2');
select set_config('aic.el', teste.aic_le('erros_conhecidos_do_registro', 'AIC lote')::text, false);
select set_config('aic.ei', teste.aic_le('erros_conhecidos_do_registro', 'AIC lote misto')::text, false);
select teste.como(teste.aic_uid(4)::text, 'aal2');
select set_config('aic.er', teste.aic_le('erros_conhecidos_do_registro', 'AIC sensivel')::text, false);
reset role;
select teste.ok('AIC03a só publicados do serviço com a marca, até 3, do mais recente',
  teste.aic_titulos(current_setting('aic.e')::jsonb) = 'AIC P,AIC I1,AIC I2'
  and current_setting('aic.e')::jsonb -> 0 ->> 'contorno' = 'Contorno P'
  and current_setting('aic.ev')::jsonb = '[]'::jsonb, current_setting('aic.e'));
select teste.ok('AIC03b o perfil isolado só vê o artigo do lote',
  teste.aic_titulos(current_setting('aic.el')::jsonb) = 'AIC D', current_setting('aic.el'));
select teste.ok('AIC03c o perfil isolado não lê o erro conhecido do registro do lote com pessoa de fora',
  current_setting('aic.ei')::jsonb = '"nulo"'::jsonb, current_setting('aic.ei'));

-- AIC04: a legibilidade pelo solicitante.
select teste.ok('AIC04a o artigo do portal é legível pelo solicitante; o interno, não',
  (current_setting('aic.e')::jsonb -> 0 ->> 'legivel_pelo_solicitante')::boolean
  and not (current_setting('aic.e')::jsonb -> 1 ->> 'legivel_pelo_solicitante')::boolean,
  current_setting('aic.e'));

-- AIC05: registro sensível.
select teste.ok('AIC05a o registro sensível não mostra erro conhecido nem a quem o vê',
  current_setting('aic.er')::jsonb = '[]'::jsonb, current_setting('aic.er'));
select teste.ok('AIC05b quem não vê o sensível recebe nulo', current_setting('aic.es')::jsonb = '"nulo"'::jsonb,
  current_setting('aic.es'));

-- AIC06: a forma de cada item, que lib/dados/atendimento.ts lê com esquema
-- estrito (tests/fixtures/atendimento-formatos.json).
select teste.ok('AIC06a as chaves de cada aprovação e de cada erro conhecido',
  (select string_agg(k, ',' order by k) from jsonb_object_keys(current_setting('aic.r')::jsonb -> 0) k)
    = 'aprovador,canal,conjunto,decidido_em,delegado_de,estado,nivel,numero'
  and (select string_agg(k, ',' order by k) from jsonb_object_keys(current_setting('aic.e')::jsonb -> 0) k)
    = 'contorno,id,legivel_pelo_solicitante,numero,titulo');

-- Devolve a instalação.
update public.instalacao set demo_dedicada = current_setting('aic.dedicada')::boolean;
