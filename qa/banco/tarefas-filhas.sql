-- =====================================================================
-- R0024B-13 / PEND-590: quem pode abrir tarefa filha (TFL). Migração
-- 20270103100000. Roda antes do configuracao.sql, só com a migração na
-- pasta. Fixtures próprias, com o prefixo c2b00000 nos UUIDs e "TFL" nos
-- nomes. Troca e devolve instalacao.demo_dedicada (TFL06).
--
-- Provas (qa/banco/provar-regressao.sh): 340 a 345.
--
-- 1 membro (agente, A), 2 resp (agente, B; responsável de um INC do A),
-- 3 alheio (agente, B), 4 coord (agente e coordenador, coordena C, que só
-- lê incidente, e atende B), 5 adm (administrador e agente, B), 6 soadm (só
-- administrador), 7 gestor (gestor de mudanças, B), 8 obs (agente, B,
-- observa um INC do A), 9 demo (agente, perfil do lote 1, grupo D do lote; coordena o C, real),
-- 10 sens (agente, grupo restrito R).
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('tfl.dedicada', (select demo_dedicada::text from public.instalacao), false);
update public.instalacao set demo_dedicada = false;

create function teste.tfl_uid(p_n int) returns uuid language sql immutable as $$
  select ('c2b00000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function teste.tfl_id(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select max(t.id) from public.tarefas t where t.titulo = p_titulo;
$$;
-- O ataque que passar é desfeito (raise na mesma subtransação): com a
-- correção sabotada, só a verificação dele cai, e o CTASK sem extensão não
-- chega à conferência adiada.
create function teste.tfl_erro(p_nome text, p_sql text, p_estado text default '42501') returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
    raise exception 'executou sem erro' using errcode = 'P0001';
  exception when others then
    perform teste.ok(p_nome, sqlstate like p_estado, sqlstate || ' ' || sqlerrm);
  end;
end $$;
-- Caminho legítimo: executa e exige que não falhe.
create function teste.tfl_aceita(p_nome text, p_sql text) returns void
language plpgsql as $$
begin
  execute p_sql;
  perform teste.ok(p_nome, true);
exception when others then
  perform teste.ok(p_nome, false, sqlstate || ' ' || sqlerrm);
end $$;
-- Insert direto, como a Data API, de uma ITASK ou PTASK.
create function teste.tfl_filha(p_tipo text, p_pai text, p_grupo text, p_titulo text) returns text
language sql as $$
  select format('insert into public.tarefas (tipo, pai_id, estado, titulo, aberto_por_id, grupo_atribuido_id) '
                'values (%L, %s, ''aberta'', %L, auth.uid(), %s)',
                p_tipo, teste.tfl_id(p_pai), p_titulo, current_setting('tfl.g_' || p_grupo));
$$;
grant execute on function teste.tfl_uid(int), teste.tfl_id(text), teste.tfl_erro(text, text, text),
  teste.tfl_aceita(text, text), teste.tfl_filha(text, text, text, text) to public;

insert into public.lotes_demo (id, descricao, estado)
values (teste.tfl_uid(901), 'Lote TFL 1', 'ativo'), (teste.tfl_uid(902), 'Lote TFL 2', 'ativo');
insert into auth.users (id, email)
select teste.tfl_uid(n), teste.em('tfl' || n) from generate_series(1, 10) n;
insert into public.perfis (id, nome, email)
select teste.tfl_uid(n),
       (array['Membro TFL', 'Resp TFL', 'Alheio TFL', 'Coord TFL', 'Adm TFL', 'SoAdm TFL', 'Gestor TFL', 'Obs TFL',
              'Demo TFL', 'Sens TFL'])[n], teste.em('tfl' || n)
  from generate_series(1, 10) n;
update public.perfis set lote_demo_id = teste.tfl_uid(901) where id = teste.tfl_uid(9);
insert into public.papeis_usuario (usuario_id, papel)
select teste.tfl_uid(n), p from (values (1, 'agente'), (2, 'agente'), (3, 'agente'), (4, 'agente'), (4, 'coordenador'),
  (5, 'agente'), (5, 'administrador'), (6, 'administrador'), (7, 'gestor_de_mudancas'), (8, 'agente'), (9, 'agente'),
  (10, 'agente')) v (n, p);
insert into public.grupos (nome) values ('TFL A'), ('TFL B'), ('TFL C'), ('TFL R');
insert into public.grupos (nome, lote_demo_id) values ('TFL D', teste.tfl_uid(901)), ('TFL E', teste.tfl_uid(902));
select set_config('tfl.g_' || lower(right(g.nome, 1)), g.id::text, false) from public.grupos g where g.nome like 'TFL _';
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
values (current_setting('tfl.g_c')::bigint, 'incidente', 'ler_atribuidos');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select current_setting('tfl.g_' || v.g)::bigint, teste.tfl_uid(v.n), v.c
  from (values ('a', 1, false), ('b', 2, false), ('b', 3, false), ('c', 4, true), ('b', 4, false), ('b', 5, false),
               ('b', 6, false), ('b', 7, false), ('b', 8, false), ('d', 9, false), ('e', 9, false), ('d', 1, false),
               ('r', 10, false), ('c', 9, true)) v (g, n, c);

-- Pais: INC, PRB e CHG do grupo A; INC do A com responsável (2); INC do C
-- (coordenado por 4); INC sensível do grupo R; INCs de demonstração dos
-- lotes 1 (grupo D) e 2 (grupo E).
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, responsavel_id, sensivel, grupo_restrito_id,
                            lote_demo_id)
select v.tipo, v.estado, 'TFL ' || v.n, current_setting('tfl.g_' || v.g)::bigint,
       case when v.r is not null then teste.tfl_uid(v.r) end, v.s,
       case when v.s then current_setting('tfl.g_r')::bigint end,
       case when v.l is not null then teste.tfl_uid(v.l) end
  from (values ('incidente', 'novo', 'inc', 'a', null::int, false, null::int),
               ('problema', 'novo', 'prb', 'a', null, false, null),
               ('mudanca', 'rascunho', 'chg', 'a', null, false, null),
               ('incidente', 'novo', 'inc resp', 'a', 2, false, null),
               ('incidente', 'novo', 'inc coord', 'c', null, false, null),
               ('incidente', 'novo', 'inc sensivel', 'r', null, true, null),
               ('incidente', 'novo', 'inc lote 1', 'd', null, false, 901),
               ('incidente', 'novo', 'inc lote 2', 'e', null, false, 902)) v (tipo, estado, n, g, r, s, l);
insert into public.incidentes (id) select t.id from public.tarefas t where t.titulo like 'TFL inc%';
insert into public.problemas (id) values (teste.tfl_id('TFL prb'));
insert into public.mudancas (id, tipo_mudanca) values (teste.tfl_id('TFL chg'), 'normal');
commit;
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
values (teste.tfl_id('TFL inc'), teste.tfl_uid(8), 'observador');

-- ---------------------------------------------------------------------
-- TFL01: o agente de outro grupo não põe filha sob registro alheio.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(teste.tfl_uid(3)::text, 'aal2');
select teste.tfl_erro('TFL01a ITASK pela Data API sob incidente de outro grupo',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'b', 'TFL ataque itask'));
select teste.tfl_erro('TFL01b PTASK pela Data API sob problema de outro grupo',
  teste.tfl_filha('tarefa_problema', 'TFL prb', 'b', 'TFL ataque ptask'));
select teste.tfl_erro('TFL01c CTASK pela Data API sob mudança de outro grupo',
  teste.tfl_filha('tarefa_mudanca', 'TFL chg', 'b', 'TFL ataque ctask'));
reset role;
select teste.ok('TFL01d os três pais alheios existem e seguem sem filha',
  (select count(*) from public.tarefas where titulo in ('TFL inc', 'TFL prb', 'TFL chg')) = 3
  and not exists (select 1 from public.tarefas where titulo like 'TFL ataque%'));

-- TFL02: quem vê o pai e não o atende também não (a RPC é invoker).
set role authenticated;
select teste.como(teste.tfl_uid(8)::text, 'aal2');
select set_config('tfl.ve', (select count(*)::text from public.tarefas where titulo = 'TFL inc'), false);
select teste.tfl_erro('TFL02a observador que não atende o pai, pela criar_tarefa_filha',
  format('select public.criar_tarefa_filha(%s, %L, null, %s)', teste.tfl_id('TFL inc'), 'TFL obs',
         current_setting('tfl.g_b')));
select teste.ok('TFL02b o observador de fato vê o pai', current_setting('tfl.ve') = '1');
-- O gestor de mudanças atende a CHG, não o incidente.
select teste.como(teste.tfl_uid(7)::text, 'aal2');
select teste.tfl_erro('TFL02c gestor de mudanças sob incidente de outro grupo',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'b', 'TFL gestor inc'));

-- ---------------------------------------------------------------------
-- TFL03: os caminhos legítimos continuam, inclusive para outro grupo.
-- ---------------------------------------------------------------------
select teste.como(teste.tfl_uid(1)::text, 'aal2');
select teste.tfl_aceita('TFL03a membro do grupo do pai, filha para outro grupo (Data API)',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'b', 'TFL membro itask'));
select teste.tfl_aceita('TFL03b membro do grupo do pai cria PTASK pela RPC',
  format('select public.criar_tarefa_filha(%s, %L, null, %s)', teste.tfl_id('TFL prb'), 'TFL membro ptask',
         current_setting('tfl.g_b')));
select teste.tfl_aceita('TFL03c membro do grupo do pai cria CTASK pela RPC',
  format('select public.criar_tarefa_filha(%s, %L, null, %s, null, %L)', teste.tfl_id('TFL chg'),
         'TFL membro ctask', current_setting('tfl.g_b'), 'planejamento'));
select teste.como(teste.tfl_uid(2)::text, 'aal2');
select teste.tfl_aceita('TFL03d responsável pelo pai, fora do grupo dele',
  teste.tfl_filha('tarefa_incidente', 'TFL inc resp', 'b', 'TFL resp itask'));
select teste.como(teste.tfl_uid(7)::text, 'aal2');
select teste.tfl_aceita('TFL03e gestor de mudanças cria CTASK pela RPC',
  format('select public.criar_tarefa_filha(%s, %L, null, %s, null, %L)', teste.tfl_id('TFL chg'),
         'TFL gestor ctask', current_setting('tfl.g_a'), 'planejamento'));
select teste.como(teste.tfl_uid(4)::text, 'aal2');
select set_config('tfl.atende', privado.pode_atender_tarefa(teste.tfl_id('TFL inc coord'))::text, false);
select teste.tfl_aceita('TFL03f coordenador do grupo do pai que só lê o tipo',
  teste.tfl_filha('tarefa_incidente', 'TFL inc coord', 'b', 'TFL coord itask'));
select teste.ok('TFL03g o coordenador não atende o pai', current_setting('tfl.atende') = 'false');
select teste.tfl_erro('TFL03h o coordenador não abre filha sob registro de grupo que não coordena',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'b', 'TFL coord alheio'));
select teste.como(teste.tfl_uid(5)::text, 'aal2');
select teste.tfl_aceita('TFL03i administrador e agente de outro grupo',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'b', 'TFL adm itask'));
select teste.como(teste.tfl_uid(6)::text, 'aal2');
select teste.tfl_erro('TFL03j administrador sem papel de atendente segue sem criar tarefa',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'b', 'TFL soadm itask'));

-- Quem passou a ver o pai por atender uma filha legítima dele (a do TFL03a,
-- no grupo B) não abre outra.
select teste.como(teste.tfl_uid(3)::text, 'aal2');
select set_config('tfl.le', privado.atende_tarefa_filha(teste.tfl_id('TFL inc'))::text, false);
select teste.tfl_erro('TFL03k quem só atende uma filha não abre outra sob o pai',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'b', 'TFL filha da filha'));
select teste.ok('TFL03l e de fato atende a filha', current_setting('tfl.le') = 'true');

-- ---------------------------------------------------------------------
-- TFL04: registro sensível continua recusado.
-- ---------------------------------------------------------------------
select teste.como(teste.tfl_uid(3)::text, 'aal2');
select teste.tfl_erro('TFL04a agente de outro grupo sob incidente sensível',
  teste.tfl_filha('tarefa_incidente', 'TFL inc sensivel', 'b', 'TFL sens alheio'));
select teste.como(teste.tfl_uid(5)::text, 'aal2');
select teste.tfl_erro('TFL04b administrador fora do grupo restrito sob incidente sensível',
  teste.tfl_filha('tarefa_incidente', 'TFL inc sensivel', 'b', 'TFL sens adm'));
select teste.como(teste.tfl_uid(10)::text, 'aal2');
select teste.tfl_aceita('TFL04c membro do grupo restrito sob incidente sensível',
  teste.tfl_filha('tarefa_incidente', 'TFL inc sensivel', 'b', 'TFL sens membro'));

-- ---------------------------------------------------------------------
-- TFL05: demonstração. A filha tem o lote do pai.
-- ---------------------------------------------------------------------
select teste.como(teste.tfl_uid(9)::text, 'aal2');
select teste.tfl_erro('TFL05a perfil isolado sob registro real',
  teste.tfl_filha('tarefa_incidente', 'TFL inc', 'd', 'TFL demo real'));
select teste.tfl_erro('TFL05b perfil isolado sob registro de outro lote, do seu grupo',
  teste.tfl_filha('tarefa_incidente', 'TFL inc lote 2', 'd', 'TFL demo outro lote'));
select teste.tfl_aceita('TFL05c perfil isolado sob registro do próprio lote',
  teste.tfl_filha('tarefa_incidente', 'TFL inc lote 1', 'd', 'TFL demo proprio'));
-- Aqui só o lote protege o registro real: coordenar o grupo não passa pela
-- trava da demonstração, e a filha iria para um grupo do lote.
select teste.tfl_erro('TFL05g perfil isolado que coordena o grupo de um registro real',
  teste.tfl_filha('tarefa_incidente', 'TFL inc coord', 'd', 'TFL demo coord real'));
select teste.como(teste.tfl_uid(1)::text, 'aal2');
select teste.tfl_aceita('TFL05d pessoa real que atende o registro de demonstração',
  teste.tfl_filha('tarefa_incidente', 'TFL inc lote 1', 'b', 'TFL real em lote'));
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set demo_dedicada = true;
set role authenticated;
select teste.como(teste.tfl_uid(9)::text, 'aal2');
select teste.tfl_aceita('TFL05e na instalação dedicada, o perfil de demonstração cria a filha',
  teste.tfl_filha('tarefa_incidente', 'TFL inc lote 1', 'd', 'TFL demo dedicada'));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('TFL05f as filhas sob o registro de demonstração ficam no lote dele',
  (select count(*) = 3 and bool_and(lote_demo_id is not distinct from teste.tfl_uid(901))
     from public.tarefas where pai_id = teste.tfl_id('TFL inc lote 1')),
  (select string_agg(titulo || '=' || coalesce(lote_demo_id::text, 'nulo'), ', ')
     from public.tarefas where pai_id = teste.tfl_id('TFL inc lote 1')));
update public.instalacao set demo_dedicada = current_setting('tfl.dedicada')::boolean;
