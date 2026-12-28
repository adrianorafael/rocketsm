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

-- =====================================================================
-- Leva C2 (seção 18.3): pessoas em cópia (migração 20270114101300).
-- 5 agente do grupo T (lê todos os incidentes, só atende os atribuídos);
-- 6 a 16 pessoas comuns para o teto.
-- =====================================================================
\if :aic_tem_copia
reset role;
insert into auth.users (id, email) select teste.aic_uid(n), teste.em('aic' || n) from generate_series(5, 16) n;
insert into public.perfis (id, nome, email)
select teste.aic_uid(n), case when n = 5 then 'Leitor AIC' else 'Pessoa AIC ' || n end, teste.em('aic' || n)
  from generate_series(5, 16) n;
insert into public.papeis_usuario (usuario_id, papel)
select teste.aic_uid(n), case when n = 5 then 'agente' else 'solicitante' end from generate_series(5, 16) n;
insert into public.grupos (nome) values ('AIC T');
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
select g.id, 'incidente', 'ler_todos' from public.grupos g where g.nome = 'AIC T';
insert into public.membros_grupo (grupo_id, usuario_id) select g.id, teste.aic_uid(5) from public.grupos g where g.nome = 'AIC T';

create function teste.aic_copia(p_funcao text, p_titulo text, p_pessoa int) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  execute format('select public.%I(%s, %L::uuid)', p_funcao, teste.aic_id(p_titulo), teste.aic_uid(p_pessoa)) into v;
  return v;
exception when others then
  return jsonb_build_object('erro', sqlstate, 'detalhe', sqlerrm);
end $$;
-- O ataque: devolve o resultado e desfaz o efeito (com a guarda sabotada pela
-- prova, a cópia gravada mudaria as verificações seguintes).
create function teste.aic_ataque(p_funcao text, p_titulo text, p_pessoa int) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  begin
    v := teste.aic_copia(p_funcao, p_titulo, p_pessoa);
    raise exception 'desfazer' using errcode = 'P0001', detail = v::text;
  exception when sqlstate 'P0001' then
    get stacked diagnostics v = pg_exception_detail;
  end;
  return v;
end $$;
create function teste.aic_observadores(p_titulo text) returns text
language sql security definer set search_path = '' as $$
  select coalesce(string_agg(right(pt.usuario_id::text, 2), ',' order by pt.usuario_id), '')
    from public.participantes_tarefa pt where pt.tarefa_id = teste.aic_id(p_titulo) and pt.papel = 'observador';
$$;
grant execute on function teste.aic_copia(text, text, int), teste.aic_ataque(text, text, int), teste.aic_observadores(text) to public;

set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select set_config('aic.c1', teste.aic_copia('incluir_em_copia', 'AIC comum', 6)::text, false);
select set_config('aic.c2', teste.aic_copia('incluir_em_copia', 'AIC comum', 6)::text, false);
select set_config('aic.c3', teste.aic_ataque('incluir_em_copia', 'AIC comum', 3)::text, false);
select set_config('aic.c4', teste.aic_ataque('incluir_em_copia', 'AIC sensivel', 6)::text, false);
select teste.como(teste.aic_uid(5)::text, 'aal2');
select set_config('aic.c5', teste.aic_ataque('incluir_em_copia', 'AIC comum', 7)::text, false);
select teste.como(teste.aic_uid(4)::text, 'aal2');
select set_config('aic.c6', teste.aic_ataque('incluir_em_copia', 'AIC sensivel', 6)::text, false);
select teste.como(teste.aic_uid(2)::text, 'aal2');
select set_config('aic.c7', teste.aic_ataque('incluir_em_copia', 'AIC comum', 7)::text, false);
-- Pela Data API, nem quem atende grava a cópia nem apaga o solicitante.
select teste.como(teste.aic_uid(1)::text, 'aal2');
select set_config('aic.c12', teste.exec(format(
  'delete from public.participantes_tarefa where tarefa_id = %s and papel = ''solicitante''',
  teste.aic_id('AIC comum')))::text, false);
select set_config('aic.c8', teste.exec(format(
  'insert into public.participantes_tarefa (tarefa_id, usuario_id, papel) values (%s, %L, ''observador'')',
  teste.aic_id('AIC comum'), teste.aic_uid(8)))::text, false);
reset role;
select teste.ok('AIC07a quem atende inclui em cópia, com trilha e aviso; repetir não duplica',
  (current_setting('aic.c1')::jsonb ->> 'incluido')::boolean and not (current_setting('aic.c2')::jsonb ->> 'incluido')::boolean
  and teste.aic_observadores('AIC comum') = '06'
  and exists (select 1 from public.auditoria a where a.acao = 'copia.incluida' and a.tarefa_id = teste.aic_id('AIC comum')
                and a.depois ->> 'pessoa' = teste.aic_uid(6)::text)
  and exists (select 1 from public.notificacoes_app n where n.destinatario_id = teste.aic_uid(6) and n.tarefa_id = teste.aic_id('AIC comum')),
  current_setting('aic.c1') || current_setting('aic.c2'));
select teste.ok('AIC08a quem vê e não atende recebe 42501', current_setting('aic.c5')::jsonb ->> 'erro' = '42501', current_setting('aic.c5'));
select teste.ok('AIC08b quem não atende ninguém recebe 42501; pela Data API, nem quem atende inclui ou apaga',
  current_setting('aic.c7')::jsonb ->> 'erro' = '42501' and current_setting('aic.c8') = '-1'
  and current_setting('aic.c12') in ('0', '-1')
  and exists (select 1 from public.participantes_tarefa pt where pt.tarefa_id = teste.aic_id('AIC comum') and pt.papel = 'solicitante')
  and teste.aic_observadores('AIC comum') = '06', current_setting('aic.c7') || ' ' || current_setting('aic.c8'));
select teste.ok('AIC09a o registro sensível recusa a cópia a quem o atende; quem não o vê não o acha',
  current_setting('aic.c6')::jsonb ->> 'erro' = '23514' and current_setting('aic.c4')::jsonb ->> 'erro' = 'P0002',
  current_setting('aic.c6') || ' ' || current_setting('aic.c4'));
select teste.ok('AIC10a pessoa de outro lote é recusada', current_setting('aic.c3')::jsonb ->> 'erro' = '22023',
  current_setting('aic.c3'));

-- AIC08c: a guarda do MFA, com o papel de agente exigindo o segundo fator.
select set_config('aic.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal1');
select set_config('aic.c10', teste.aic_ataque('incluir_em_copia', 'AIC comum', 7)::text, false);
select set_config('aic.c11', teste.aic_ataque('retirar_de_copia', 'AIC comum', 6)::text, false);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('aic.mfa')::text[];
select teste.ok('AIC08c sem o segundo fator exigido, as duas recusam com 42501',
  current_setting('aic.c10')::jsonb ->> 'erro' = '42501' and current_setting('aic.c11')::jsonb ->> 'erro' = '42501'
  and teste.aic_observadores('AIC comum') = '06', current_setting('aic.c10') || ' ' || current_setting('aic.c11'));

-- AIC11: o teto de 10.
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select teste.aic_copia('incluir_em_copia', 'AIC comum', n) from generate_series(7, 15) n;
select set_config('aic.c9', teste.aic_copia('incluir_em_copia', 'AIC comum', 16)::text, false);
reset role;
select teste.ok('AIC11a a 11ª pessoa é recusada pelo teto',
  current_setting('aic.c9')::jsonb ->> 'erro' = '23514'
  and (select count(*) from public.participantes_tarefa pt where pt.tarefa_id = teste.aic_id('AIC comum') and pt.papel = 'observador') = 10,
  current_setting('aic.c9'));

-- AIC12: retirar.
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select set_config('aic.r1', teste.aic_copia('retirar_de_copia', 'AIC comum', 6)::text, false);
select set_config('aic.r2', teste.aic_ataque('retirar_de_copia', 'AIC comum', 2)::text, false);
select teste.como(teste.aic_uid(5)::text, 'aal2');
select set_config('aic.r3', teste.aic_ataque('retirar_de_copia', 'AIC comum', 7)::text, false);
reset role;
select teste.ok('AIC12a quem atende retira, com trilha',
  (current_setting('aic.r1')::jsonb ->> 'retirado')::boolean and teste.aic_observadores('AIC comum') not like '%06%'
  and exists (select 1 from public.auditoria a where a.acao = 'copia.retirada' and a.tarefa_id = teste.aic_id('AIC comum')),
  current_setting('aic.r1'));
select teste.ok('AIC12b o solicitante não sai pela cópia',
  current_setting('aic.r2')::jsonb ->> 'erro' = 'P0002'
  and exists (select 1 from public.participantes_tarefa pt where pt.tarefa_id = teste.aic_id('AIC comum')
                and pt.usuario_id = teste.aic_uid(2) and pt.papel = 'solicitante'),
  current_setting('aic.r2'));
select teste.ok('AIC12c quem não atende não retira', current_setting('aic.r3')::jsonb ->> 'erro' = '42501', current_setting('aic.r3'));
\endif

-- =====================================================================
-- Leva C2b (seção 18.3): resposta e resolução aos filhos (20270114101400).
-- Pai em A; filhos: f1 (A, em atendimento), f2 (R, que a pessoa 1 não lê),
-- f3 (A, sem categoria), f4 (R, restrito), f5 (A, grave sem problema) e f6
-- (A, já resolvido: não é aberto). Pai2 com 101 filhos (o teto); pai3 sem
-- filhos (o limite, pela pessoa 17).
-- =====================================================================
\if :aic_tem_filhos
reset role;
insert into public.categorias_registro (tipo, nome) values ('incidente', 'AIC cat');
select set_config('aic.cat', (select id::text from public.categorias_registro where nome = 'AIC cat'), false);
insert into auth.users (id, email) values (teste.aic_uid(17), teste.em('aic17'));
insert into public.perfis (id, nome, email) values (teste.aic_uid(17), 'Limite AIC', teste.em('aic17'));
insert into public.papeis_usuario (usuario_id, papel) values (teste.aic_uid(17), 'agente');
insert into public.membros_grupo (grupo_id, usuario_id) values (current_setting('aic.g_a')::bigint, teste.aic_uid(17));
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, solicitante_id, categoria_id, sensivel, grupo_restrito_id)
select 'incidente', 'novo', 'AIC ' || v.n, current_setting('aic.g_' || v.g)::bigint, teste.aic_uid(2),
       case when v.cat then current_setting('aic.cat')::bigint end, v.sens, case when v.sens then current_setting('aic.g_r')::bigint end
  from (values ('pai', 'a', true, false), ('pai3', 'a', true, false), ('f1', 'a', true, false), ('f2', 'r', true, false),
               ('f3', 'a', false, false), ('f4', 'r', true, true), ('f5', 'a', true, false), ('f6', 'a', true, false))
       v (n, g, cat, sens);
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, solicitante_id, categoria_id)
select 'incidente', 'novo', 'AIC pai2' || case when n > 0 then ' f' || n else '' end, current_setting('aic.g_a')::bigint,
       teste.aic_uid(2), current_setting('aic.cat')::bigint
  from generate_series(0, 101) n;
insert into public.incidentes (id)
select t.id from public.tarefas t where t.titulo ~ '^AIC (pai|f[0-9])' and not exists (select 1 from public.incidentes i where i.id = t.id);
commit;
set session_replication_role = replica;
update public.tarefas set estado = 'em_atendimento', responsavel_id = teste.aic_uid(1) where id = teste.aic_id('AIC f1');
update public.incidentes set incidente_grave = true where id = teste.aic_id('AIC f5');
update public.tarefas set estado = 'resolvido', resolvido_em = now() where id = teste.aic_id('AIC f6');
update public.incidentes set codigo_resolucao = 'resolvido_definitivo', notas_resolucao = 'Resolvido antes, com detalhe bastante'
 where id = teste.aic_id('AIC f6');
set session_replication_role = origin;
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
select teste.aic_id('AIC pai'), teste.aic_id('AIC ' || f), 'pai_filho' from unnest(array['f1', 'f2', 'f3', 'f4', 'f5', 'f6']) f;
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
select teste.aic_id('AIC pai2'), t.id, 'pai_filho' from public.tarefas t where t.titulo like 'AIC pai2 f%';

-- Chamada que fica e chamada desfeita (o ataque), as duas pelo texto SQL.
create function teste.aic_chama(p_sql text) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  execute p_sql into v;
  return coalesce(v, 'null'::jsonb);
exception when others then
  return jsonb_build_object('erro', sqlstate, 'detalhe', sqlerrm);
end $$;
create function teste.aic_tenta(p_sql text) returns jsonb
language plpgsql as $$
declare v jsonb;
begin
  begin
    v := teste.aic_chama(p_sql);
    raise exception 'desfazer' using errcode = 'P0001', detail = v::text;
  exception when sqlstate 'P0001' then
    get stacked diagnostics v = pg_exception_detail;
  end;
  return v;
end $$;
-- A resolução pela porta de sempre, com a conferência adiada na hora, desfeita.
create function teste.aic_resolve_normal(p_titulo text) returns text
language plpgsql as $$
declare v text;
begin
  begin
    set constraints all immediate;
    perform public.resolver_incidente(teste.aic_id(p_titulo), (select t.versao from public.tarefas t where t.id = teste.aic_id(p_titulo)),
                                      'resolvido_definitivo', 'Solução do pai, com detalhe suficiente', null);
    raise exception 'desfazer' using errcode = 'P0001';
  exception when others then
    get stacked diagnostics v = returned_sqlstate;
  end;
  return v;
end $$;
create function teste.aic_estado(p_titulo text) returns text
language sql security definer set search_path = '' as $$
  select t.estado from public.tarefas t where t.id = teste.aic_id(p_titulo);
$$;
grant execute on function teste.aic_chama(text), teste.aic_tenta(text), teste.aic_resolve_normal(text), teste.aic_estado(text) to public;

-- AIC17: a recusa da função repete a da guarda adiada (porta de sempre).
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select set_config('aic.n_f1', teste.aic_resolve_normal('AIC f1'), false);
select set_config('aic.n_f3', teste.aic_resolve_normal('AIC f3'), false);
select set_config('aic.n_f5', teste.aic_resolve_normal('AIC f5'), false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIC17a a recusa do filho é a da guarda da resolução (ok, sem categoria, grave sem problema)',
  current_setting('aic.n_f1') = 'P0001' and current_setting('aic.n_f3') = '23514' and current_setting('aic.n_f5') = '23514'
  and privado.recusa_da_resolucao_do_filho(teste.aic_id('AIC f1'), 'resolvido_definitivo', 'Solução do pai, com detalhe suficiente') is null
  and privado.recusa_da_resolucao_do_filho(teste.aic_id('AIC f3'), 'resolvido_definitivo', 'Solução do pai, com detalhe suficiente') is not null
  and privado.recusa_da_resolucao_do_filho(teste.aic_id('AIC f5'), 'resolvido_definitivo', 'Solução do pai, com detalhe suficiente') is not null
  and teste.aic_estado('AIC f1') = 'em_atendimento',
  current_setting('aic.n_f1') || current_setting('aic.n_f3') || current_setting('aic.n_f5'));

set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select set_config('aic.k1', teste.aic_chama(format('select public.contar_filhos_abertos(%s)', teste.aic_id('AIC pai')))::text, false);
select set_config('aic.k2', teste.aic_chama(format('select public.resolver_com_filhos(%s, 1)', teste.aic_id('AIC pai')))::text, false);
select set_config('aic.k3', teste.aic_tenta(format('select public.responder_aos_filhos(%s, %L)', teste.aic_id('AIC pai2'), 'Resposta ao teto'))::text, false);
select set_config('aic.k4', teste.aic_chama(format('select public.responder_aos_filhos(%s, %L)', teste.aic_id('AIC pai'), 'Estamos trabalhando na **causa**.'))::text, false);
select teste.como(teste.aic_uid(4)::text, 'aal2');
select set_config('aic.k5', teste.aic_chama(format('select public.contar_filhos_abertos(%s)', teste.aic_id('AIC pai')))::text, false);
select set_config('aic.k6', teste.aic_tenta(format('select public.responder_aos_filhos(%s, %L)', teste.aic_id('AIC pai'), 'Intrusa'))::text, false);
select teste.como(teste.aic_uid(5)::text, 'aal2');
select set_config('aic.k7', teste.aic_tenta(format('select public.responder_aos_filhos(%s, %L)', teste.aic_id('AIC pai'), 'Intrusa'))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIC13a a contagem é a dos filhos abertos, com os restritos à parte; quem não atende o pai recebe null',
  current_setting('aic.k1')::jsonb = '{"abertos": 5, "restritos": 1}' and current_setting('aic.k5') = 'null',
  current_setting('aic.k1') || ' ' || current_setting('aic.k5'));
select teste.ok('AIC14a a resposta vai aos filhos abertos não restritos, também ao que a pessoa não lê, com o formato',
  current_setting('aic.k4')::jsonb = '{"respondidos": 4, "recusados": 1}'
  and (select count(*) from public.notas_publicas n where n.corpo = 'Estamos trabalhando na **causa**.' and n.formato = 'markdown_nota'
          and n.autor_id = teste.aic_uid(1)) = 4
  and exists (select 1 from public.notas_publicas n where n.tarefa_id = teste.aic_id('AIC f2') and n.corpo = 'Estamos trabalhando na **causa**.')
  and not exists (select 1 from public.notas_publicas n where n.tarefa_id in (teste.aic_id('AIC f4'), teste.aic_id('AIC f6'))
                    and n.corpo = 'Estamos trabalhando na **causa**.'),
  current_setting('aic.k4'));
select teste.ok('AIC14b quem vê o pai e não o atende recebe 42501', current_setting('aic.k7')::jsonb ->> 'erro' = '42501', current_setting('aic.k7'));
select teste.ok('AIC18b quem não vê o pai recebe P0002', current_setting('aic.k6')::jsonb ->> 'erro' = 'P0002', current_setting('aic.k6'));
select teste.ok('AIC16a acima de 100 filhos abertos, recusa com 54000 e nada é gravado',
  current_setting('aic.k3')::jsonb ->> 'erro' = '54000'
  and not exists (select 1 from public.notas_publicas n where n.corpo = 'Resposta ao teto'), current_setting('aic.k3'));
select teste.ok('AIC15a com o pai aberto, a resolução dos filhos recusa', current_setting('aic.k2')::jsonb ->> 'erro' = '23514', current_setting('aic.k2'));

-- O pai é resolvido pela porta de sempre; depois, os filhos.
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal2');
select public.resolver_incidente(teste.aic_id('AIC pai'), (select t.versao from public.tarefas t where t.id = teste.aic_id('AIC pai')),
                                 'resolvido_definitivo', 'Solução do pai, com detalhe suficiente', null);
select set_config('aic.pv', (select t.versao::text from public.tarefas t where t.id = teste.aic_id('AIC pai')), false);
select set_config('aic.k8', teste.aic_tenta(format('select public.resolver_com_filhos(%s, %s)', teste.aic_id('AIC pai'),
                                                   current_setting('aic.pv')::int - 1))::text, false);
select set_config('aic.k9', teste.aic_chama(format('select public.resolver_com_filhos(%s, %s)', teste.aic_id('AIC pai'),
                                                   current_setting('aic.pv')))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIC15b versão antiga do pai recebe 40001', current_setting('aic.k8')::jsonb ->> 'erro' = '40001', current_setting('aic.k8'));
select teste.ok('AIC15c resolve os filhos que a guarda aceita, também o que a pessoa não lê; restrito, sem categoria e grave ficam',
  current_setting('aic.k9')::jsonb = '{"resolvidos": 2, "recusados": 3}'
  and teste.aic_estado('AIC f1') = 'resolvido' and teste.aic_estado('AIC f2') = 'resolvido'
  and teste.aic_estado('AIC f3') = 'novo' and teste.aic_estado('AIC f4') = 'novo' and teste.aic_estado('AIC f5') = 'novo',
  current_setting('aic.k9'));
select teste.ok('AIC15d o filho resolvido em massa fica como pela porta de sempre: código, solução, autor, prazo, nota e a origem',
  (select i.codigo_resolucao = 'resolvido_definitivo' and i.notas_resolucao = 'Solução do pai, com detalhe suficiente'
          and i.resolvido_por_id = teste.aic_uid(1) and i.confirmacao_prazo_em is not null
     from public.incidentes i where i.id = teste.aic_id('AIC f2'))
  and exists (select 1 from public.notas_publicas n where n.tarefa_id = teste.aic_id('AIC f2')
                and n.corpo = 'Solução: Solução do pai, com detalhe suficiente')
  and exists (select 1 from public.notas_privadas n where n.tarefa_id = teste.aic_id('AIC f2') and n.origem = 'sistema'
                and n.corpo like 'Resolvido junto com o incidente pai %')
  and (select t.resolvido_em is not null from public.tarefas t where t.id = teste.aic_id('AIC f2')));

-- AIC18a: a guarda do MFA; AIC19a: o limite por pessoa.
select set_config('aic.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';
set role authenticated;
select teste.como(teste.aic_uid(1)::text, 'aal1');
select set_config('aic.k10', teste.aic_tenta(format('select public.responder_aos_filhos(%s, %L)', teste.aic_id('AIC pai3'), 'Sem MFA'))::text, false);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('aic.mfa')::text[];
set role authenticated;
select teste.como(teste.aic_uid(17)::text, 'aal2');
select teste.aic_chama(format('select public.responder_aos_filhos(%s, %L)', teste.aic_id('AIC pai3'), 'Limite')) from generate_series(1, 20);
select set_config('aic.k11', teste.aic_chama(format('select public.responder_aos_filhos(%s, %L)', teste.aic_id('AIC pai3'), 'Limite'))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIC18a sem o segundo fator exigido, recusa com 42501', current_setting('aic.k10')::jsonb ->> 'erro' = '42501', current_setting('aic.k10'));
select teste.ok('AIC19a a 21ª ação na hora recusa com 54000', current_setting('aic.k11')::jsonb ->> 'erro' = '54000', current_setting('aic.k11'));
\endif

-- Devolve a instalação.
update public.instalacao set demo_dedicada = current_setting('aic.dedicada')::boolean;
