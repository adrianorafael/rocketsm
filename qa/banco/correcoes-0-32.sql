-- =====================================================================
-- Correções da 0.32 (C32): PEND-591 (filha sob pai encerrado pela Data
-- API), PEND-593 (restritiva do lote nas leituras de problema) e PEND-596
-- (versão nula nas RPCs das specs 0009 e 0027). Migrações 20270106100000 a
-- 100200. Roda antes do configuracao.sql. Fixtures próprias, com o prefixo
-- c2d00000 nos UUIDs e "C32" nos nomes. Troca e devolve demo_dedicada.
--
-- Provas (qa/banco/provar-regressao.sh): 370 a 379.
--
-- 1 agente (grupo A), 2 gestor de mudanças (grupo A), 3 alheio (agente, B),
-- 4 demo (agente, perfil do lote 1; grupo D, do lote, e grupo R32, real).
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('c32.dedicada', (select demo_dedicada::text from public.instalacao), false);
update public.instalacao set demo_dedicada = false;

create function teste.c32_uid(p_n int) returns uuid language sql immutable as $$
  select ('c2d00000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function teste.c32_id(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select max(t.id) from public.tarefas t where t.titulo = p_titulo;
$$;
create function teste.c32_numero(p_titulo text) returns text
language sql security definer set search_path = '' as $$
  select max(t.numero) from public.tarefas t where t.titulo = p_titulo;
$$;
-- O ataque que passar é desfeito (raise na mesma subtransação): com a
-- correção sabotada, só a verificação dele cai.
create function teste.c32_erro(p_nome text, p_sql text, p_estado text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
    raise exception 'executou sem erro' using errcode = 'P0001';
  exception when others then
    perform teste.ok(p_nome, sqlstate = p_estado, sqlstate || ' ' || sqlerrm);
  end;
end $$;
create function teste.c32_aceita(p_nome text, p_sql text) returns void
language plpgsql as $$
begin
  execute p_sql;
  perform teste.ok(p_nome, true);
exception when others then
  perform teste.ok(p_nome, false, sqlstate || ' ' || sqlerrm);
end $$;
-- Insert direto, como a Data API, de uma tarefa filha.
create function teste.c32_filha(p_tipo text, p_pai text, p_titulo text) returns text
language sql as $$
  select format('insert into public.tarefas (tipo, pai_id, estado, titulo, aberto_por_id, grupo_atribuido_id) '
                'values (%L, %s, ''aberta'', %L, auth.uid(), %s)',
                p_tipo, teste.c32_id(p_pai), p_titulo, current_setting('c32.g_a'));
$$;
grant execute on function teste.c32_uid(int), teste.c32_id(text), teste.c32_numero(text),
  teste.c32_erro(text, text, text), teste.c32_aceita(text, text), teste.c32_filha(text, text, text) to public;

insert into public.lotes_demo (id, descricao, estado) values (teste.c32_uid(901), 'Lote C32', 'ativo');
insert into auth.users (id, email) select teste.c32_uid(n), teste.em('c32' || n) from generate_series(1, 4) n;
insert into public.perfis (id, nome, email)
select teste.c32_uid(n), (array['Agente C32', 'Gestor C32', 'Alheio C32', 'Demo C32'])[n], teste.em('c32' || n)
  from generate_series(1, 4) n;
update public.perfis set lote_demo_id = teste.c32_uid(901) where id = teste.c32_uid(4);
insert into public.papeis_usuario (usuario_id, papel)
select teste.c32_uid(n), p from (values (1, 'agente'), (2, 'gestor_de_mudancas'), (3, 'agente'), (4, 'agente')) v (n, p);
insert into public.grupos (nome) values ('C32 A'), ('C32 B'), ('C32 Grupo real de fora');
insert into public.grupos (nome, lote_demo_id) values ('C32 D', teste.c32_uid(901));
select set_config('c32.g_a', id::text, false) from public.grupos where nome = 'C32 A';
select set_config('c32.g_b', id::text, false) from public.grupos where nome = 'C32 B';
select set_config('c32.g_r', id::text, false) from public.grupos where nome = 'C32 Grupo real de fora';
select set_config('c32.g_d', id::text, false) from public.grupos where nome = 'C32 D';
insert into public.membros_grupo (grupo_id, usuario_id)
select current_setting('c32.g_' || v.g)::bigint, teste.c32_uid(v.n)
  from (values ('a', 1), ('a', 2), ('b', 3), ('d', 4), ('r', 4), ('d', 1), ('r', 1)) v (g, n);

-- ---------------------------------------------------------------------
-- PEND-591: pais encerrados (cancelados) e um aberto, do grupo A.
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id)
select v.tipo, v.estado, 'C32 ' || v.n, current_setting('c32.g_a')::bigint
  from (values ('incidente', 'novo', 'inc fim'), ('problema', 'novo', 'prb fim'), ('mudanca', 'rascunho', 'chg fim'),
               ('incidente', 'novo', 'inc aberto')) v (tipo, estado, n);
insert into public.incidentes (id) select id from public.tarefas where titulo in ('C32 inc fim', 'C32 inc aberto');
insert into public.problemas (id) values (teste.c32_id('C32 prb fim'));
insert into public.mudancas (id, tipo_mudanca) values (teste.c32_id('C32 chg fim'), 'normal');
update public.tarefas set estado = 'cancelado' where titulo in ('C32 inc fim', 'C32 prb fim');
update public.tarefas set estado = 'cancelada' where titulo = 'C32 chg fim';
commit;

set role authenticated;
select teste.como(teste.c32_uid(1)::text, 'aal2');
select teste.c32_erro('C32a ITASK pela Data API sob incidente encerrado',
  teste.c32_filha('tarefa_incidente', 'C32 inc fim', 'C32 ataque itask'), '23514');
select teste.c32_erro('C32b PTASK pela Data API sob problema encerrado',
  teste.c32_filha('tarefa_problema', 'C32 prb fim', 'C32 ataque ptask'), '23514');
select teste.como(teste.c32_uid(2)::text, 'aal2');
select teste.c32_erro('C32c CTASK pela Data API sob mudança encerrada',
  teste.c32_filha('tarefa_mudanca', 'C32 chg fim', 'C32 ataque ctask'), '23514');
-- Quem não atende o pai não descobre que ele está encerrado.
select teste.como(teste.c32_uid(3)::text, 'aal2');
select teste.c32_erro('C32d quem não atende o pai encerrado recebe 42501',
  teste.c32_filha('tarefa_incidente', 'C32 inc fim', 'C32 ataque alheio'), '42501');
select teste.como(teste.c32_uid(1)::text, 'aal2');
select teste.c32_aceita('C32e a filha sob pai aberto continua',
  teste.c32_filha('tarefa_incidente', 'C32 inc aberto', 'C32 itask legitima'));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('C32f os três pais encerrados existem e seguem sem filha',
  (select count(*) from public.tarefas t where t.titulo in ('C32 inc fim', 'C32 prb fim', 'C32 chg fim')
     and privado.estado_terminal(t.tipo, t.estado)) = 3
  and not exists (select 1 from public.tarefas where titulo like 'C32 ataque%'));

-- ---------------------------------------------------------------------
-- PEND-593: registros do lote 1; os "fora" estão num grupo real, que o
-- perfil isolado atende, mas a restritiva do lote esconde.
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, lote_demo_id)
select v.tipo, v.estado, 'C32 ' || v.n, current_setting('c32.g_' || v.g)::bigint, teste.c32_uid(901)
  from (values ('problema', 'novo', 'prb lote', 'd'),
               ('incidente', 'novo', 'inc lote', 'd'), ('incidente', 'novo', 'inc fora', 'r'),
               ('mudanca', 'rascunho', 'causa lote', 'd'), ('mudanca', 'rascunho', 'causa fora', 'r'),
               ('mudanca', 'rascunho', 'resolve lote', 'd'), ('mudanca', 'rascunho', 'resolve fora', 'r')) v (tipo, estado, n, g);
insert into public.problemas (id) select id from public.tarefas where titulo = 'C32 prb lote';
insert into public.incidentes (id) select id from public.tarefas where titulo in ('C32 inc lote', 'C32 inc fora');
insert into public.mudancas (id, tipo_mudanca) select id, 'normal' from public.tarefas
 where titulo like 'C32 causa %' or titulo like 'C32 resolve %';
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id, lote_demo_id)
select 'tarefa_problema', teste.c32_id('C32 prb lote'), 'aberta', 'C32 ptask ' || v.n,
       current_setting('c32.g_' || v.g)::bigint, teste.c32_uid(901)
  from (values ('lote', 'd'), ('fora', 'r')) v (n, g);
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
select teste.c32_id('C32 inc ' || v.n), teste.c32_id('C32 prb lote'), 'causado_por' from (values ('lote'), ('fora')) v (n)
union all
select teste.c32_id('C32 prb lote'), teste.c32_id('C32 causa ' || v.n), 'causado_por' from (values ('lote'), ('fora')) v (n)
union all
select teste.c32_id('C32 resolve ' || v.n), teste.c32_id('C32 prb lote'), 'resolve' from (values ('lote'), ('fora')) v (n);
commit;

set role authenticated;
select teste.como(teste.c32_uid(4)::text, 'aal2');
select set_config('c32.ve', (privado.pode_ver_tarefa(teste.c32_id('C32 inc fora')) and privado.pode_ver_tarefa(teste.c32_id('C32 causa fora'))
  and privado.pode_ver_tarefa(teste.c32_id('C32 resolve fora')) and privado.pode_ver_tarefa(teste.c32_id('C32 ptask fora')))::text, false);
select set_config('c32.l', coalesce(public.ler_problema_do_atendimento(teste.c32_numero('C32 prb lote'))::text, 'null'), false);
select set_config('c32.p', public.preparar_problema(array[teste.c32_numero('C32 inc fora'), teste.c32_numero('C32 inc lote')])::text, false);
select teste.como(teste.c32_uid(1)::text, 'aal2');
select set_config('c32.real', coalesce(public.ler_problema_do_atendimento(teste.c32_numero('C32 prb lote'))::text, 'null'), false);
reset role;
select set_config('request.jwt.claims', '', false);

create function teste.c32_titulos(p_json text, p_chave text) returns text
language sql immutable as $$
  select coalesce(string_agg(x ->> 'titulo', ',' order by x ->> 'titulo'), '')
    from jsonb_array_elements(p_json::jsonb -> p_chave) x;
$$;
select teste.ok('C32g sem a restritiva, o perfil isolado veria os de fora', current_setting('c32.ve') = 'true');
select teste.ok('C32i o problema do lote se lê', current_setting('c32.l')::jsonb ->> 'id' = teste.c32_id('C32 prb lote')::text,
  current_setting('c32.l'));
select teste.ok('C32j só o incidente do lote, o outro contado como oculto',
  teste.c32_titulos(current_setting('c32.l'), 'incidentes') = 'C32 inc lote'
  and current_setting('c32.l')::jsonb ->> 'incidentes_ocultos' = '1', current_setting('c32.l'));
select teste.ok('C32k só a mudança causadora do lote',
  teste.c32_titulos(current_setting('c32.l'), 'mudancas_causadoras') = 'C32 causa lote', current_setting('c32.l'));
select teste.ok('C32l só a mudança que resolve do lote',
  teste.c32_titulos(current_setting('c32.l'), 'mudancas_que_resolvem') = 'C32 resolve lote', current_setting('c32.l'));
select teste.ok('C32m só a tarefa do lote',
  teste.c32_titulos(current_setting('c32.l'), 'tarefas') = 'C32 ptask lote', current_setting('c32.l'));
select teste.ok('C32n o nome do grupo de fora não sai, o do lote sim',
  position('C32 Grupo real de fora' in current_setting('c32.l')) = 0
  and position('C32 D' in current_setting('c32.l')) > 0, current_setting('c32.l'));
select teste.ok('C32o a prévia trata o incidente de fora como inexistente',
  current_setting('c32.p')::jsonb -> 'itens' -> 0 ->> 'encontrado' = 'false'
  and current_setting('c32.p')::jsonb -> 'itens' -> 1 ->> 'encontrado' = 'true'
  and current_setting('c32.p')::jsonb -> 'copia' ->> 'titulo' = 'C32 inc lote', current_setting('c32.p'));
select teste.ok('C32p a pessoa real continua vendo os dois de cada lista',
  teste.c32_titulos(current_setting('c32.real'), 'incidentes') = 'C32 inc fora,C32 inc lote'
  and teste.c32_titulos(current_setting('c32.real'), 'mudancas_causadoras') = 'C32 causa fora,C32 causa lote'
  and teste.c32_titulos(current_setting('c32.real'), 'mudancas_que_resolvem') = 'C32 resolve fora,C32 resolve lote'
  and teste.c32_titulos(current_setting('c32.real'), 'tarefas') = 'C32 ptask fora,C32 ptask lote',
  current_setting('c32.real'));

-- ---------------------------------------------------------------------
-- PEND-596: versão nula é conflito, não passe livre. Um problema e uma
-- mudança do grupo A.
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id)
values ('problema', 'novo', 'C32 prb versao', current_setting('c32.g_a')::bigint),
       ('mudanca', 'rascunho', 'C32 chg versao', current_setting('c32.g_a')::bigint);
insert into public.problemas (id) values (teste.c32_id('C32 prb versao'));
insert into public.mudancas (id, tipo_mudanca) values (teste.c32_id('C32 chg versao'), 'normal');
commit;
select set_config('c32.prb', teste.c32_id('C32 prb versao')::text, false);
select set_config('c32.chg', teste.c32_id('C32 chg versao')::text, false);

set role authenticated;
select teste.como(teste.c32_uid(1)::text, 'aal2');
select teste.c32_erro('C32q registrar_analise_problema com versão nula',
  format($q$select public.registrar_analise_problema(%s, null, 'causa')$q$, current_setting('c32.prb')), '40001');
select teste.c32_erro('C32r vincular_erro_conhecido com versão nula',
  format($q$select public.vincular_erro_conhecido(%s, null, null)$q$, current_setting('c32.prb')), '40001');
select teste.c32_erro('C32s resolver_problema com versão nula',
  format($q$select public.resolver_problema(%s, null, 'Correção aplicada no servidor')$q$, current_setting('c32.prb')), '40001');
select teste.c32_erro('C32t fechar_problema com versão nula',
  format($q$select public.fechar_problema(%s, null, 'duplicado de outro registro')$q$, current_setting('c32.prb')), '40001');
select teste.como(teste.c32_uid(2)::text, 'aal2');
select teste.c32_erro('C32u salvar_mudanca com versão nula',
  format($q$select public.salvar_mudanca(%s, null, '{"justificativa":"x"}'::jsonb)$q$, current_setting('c32.chg')), '40001');
select teste.c32_erro('C32v avancar_mudanca com versão nula',
  format($q$select public.avancar_mudanca(%s, null, 'avaliacao')$q$, current_setting('c32.chg')), '40001');
select teste.c32_erro('C32w reprogramar_mudanca com versão nula',
  format($q$select public.reprogramar_mudanca(%s, null, now(), now() + interval '1 hour')$q$, current_setting('c32.chg')), '40001');
select teste.c32_erro('C32x converter_em_normal (travar_registro) com versão nula',
  format($q$select public.converter_em_normal(%s, null)$q$, current_setting('c32.chg')), '40001');
select teste.c32_aceita('C32y a versão certa continua gravando',
  format($q$select public.salvar_mudanca(%s, 1, '{"justificativa":"justificativa C32"}'::jsonb)$q$, current_setting('c32.chg')));
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set demo_dedicada = current_setting('c32.dedicada')::boolean;
