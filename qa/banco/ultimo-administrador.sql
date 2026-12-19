-- =====================================================================
-- PEND-358 (spec 0021, emenda da PEND-358, CT-D20 e CT-D22; revisão da
-- 0.21.2, R0212-01 e R0212-07): sempre um administrador ativo, também com
-- chamadas paralelas.
--
-- A trava dos administradores (privado.travar_administradores, a constante
-- de duas chaves 21212, 1; 20261225100000) é tomada no começo de toda RPC
-- que pode tirar um administrador ativo (20261225100100 a 20261225100300),
-- antes da guarda de quem age e de qualquer trava de linha. O gatilho
-- privado.conferir_ultimo_administrador só TENTA a mesma trava (55P03 sem
-- esperar), recusa fora de READ COMMITTED (25000) e conta num comando novo.
--
-- Duas conexões de verdade pelo dblink (três na TAD23i), com lock_timeout
-- de 10 s. Sem pg_sleep para fixar a ordem: a 1 abre a transação, chama até
-- o fim e fica aberta; a 2 chama por dblink_send_query, e o ensaio olha
-- pg_stat_activity (com pg_stat_clear_snapshot a cada volta) até ver a
-- espera da 2, a conexão 1 em pg_blocking_pids dela e, em pg_locks, se a 2
-- já segura trava de linha; depois a 1 confirma e a 2 termina. Cada chamada
-- passa por teste.estado ('ok' ou o sqlstate).
--
-- Os administradores dos arquivos anteriores saem no começo e voltam no fim
-- (como no provisionamento.sql, com session_replication_role = replica, que
-- desliga os gatilhos); cada cenário tem os próprios administradores, e o
-- que sobra dele sai do mesmo jeito antes do seguinte. Prefixo c2300000.
--   TAD23a a TAD23g: os sete cenários da revisão (seção 3.1). a e b: o
--     mesmo administrador tira o próprio papel e depois o do outro (trocando
--     por agente; tirando tudo): a 2 espera a trava e, relida a guarda,
--     recebe 42501. c e d: a ordem inversa, 23514. e e f: dois
--     administradores tirando o papel um do outro, 42501. g: desativação
--     mútua, 42501;
--   TAD23h: anonimização mútua, 42501;
--   TAD23i: a anonimização de um administrador parada no meio (a linha do
--     pedido segura por uma terceira conexão) e o outro administrador
--     tirando o próprio papel: a troca espera a trava consultiva, as duas
--     terminam, sem ciclo, e o anonimizado não recebe aviso no app;
--   TAD23j: cancelar_convite do convidado administrador (troca de senha
--     pendente) depois de o administrador tirar o próprio papel, 42501;
--   TAD23k: em a a h e j, a 2 esperou a trava consultiva, com a 1 como
--     bloqueadora e sem trava de linha nenhuma;
--   TAD23l: o dono, por SQL direto, segura a trava pelo gatilho; a RPC
--     espera no começo, conta o que ele gravou e recusa com 23514;
--   TAD23m: enquanto a RPC segura a trava, o SQL direto do dono é recusado
--     na hora com 55P03, sem esperar;
--   TAD23n: definir_papeis_usuario (a API antiga) também trava no começo;
--   TAD23o: o dono em REPEATABLE READ recebe 25000 e nada muda;
--   TAD23p (CT-D22, R0212-07): a concessão de administrador, que não toma
--     a trava, avisa os administradores do instantâneo de antes, espera a
--     anonimização de um deles pela linha e não grava aviso no app para o
--     perfil anonimizado;
--   TAD23r: em nenhum cenário a instalação ficou sem administrador ativo,
--     e nenhuma chamada recebeu 40P01;
--   TAD23s (PEND-362, R0213-02): a retenção anonimiza o administrador
--     desativado há mais que o prazo enquanto outra conexão segura a trava
--     dos administradores: o gatilho só conta o administrador que estava
--     valendo e não tenta a trava;
--   TAD23t (PEND-361, R0213-01): a retenção para na linha do administrador
--     desativado (for key share de uma terceira conexão), outro
--     administrador o reativa e confirma, e a retenção, que relê o titular
--     sob trava, não o anonimiza;
--   TAD23u (PEND-361): a releitura de um titular que não vem no
--     lock_timeout conta como adiada, entra em titulares_com_falha e na
--     trilha (retencao.titular_falhou), e o titular seguinte é anonimizado
--     na mesma execução.
-- A Prova 94 tira as linhas da trava do começo das RPCs (TAD23a a TAD23l e
-- TAD23n, mais a TAD22a: sem a espera, o gatilho da 2 acha a trava com a 1
-- e recusa com 55P03 em vez de reler a guarda; a anonimização da TAD23i é a
-- que cai); a
-- 95 tira a tentativa do gatilho (TAD23l, TAD23m e TAD23r: o SQL direto e
-- a RPC contam cada um no próprio instantâneo e a instalação fica sem
-- administrador); a 96 tira a conferência do isolamento (TAD23o); a 97
-- remove 20261225100400 (TAD23p); as 25, 30 e 64 removem 20261225100100
-- (TAD23n). A 101 devolve a condição antiga do gatilho (TAD23s), a 102
-- tira a releitura da retenção (TAD23t) e a 103, o bloco de exceção por
-- titular (TAD23u); a 90 (perfil_para_gravar com for update) faz a
-- reativação da TAD23t esperar o for key share e falha também nela.
-- =====================================================================

reset role;
select set_config('request.jwt.claims', '', false);
create extension if not exists dblink;

-- Os administradores dos arquivos anteriores, guardados e tirados.
create temp table t23_administradores as
  select usuario_id, papel, concedido_por, concedido_em from public.papeis_usuario where papel = 'administrador';
set session_replication_role = replica;
delete from public.papeis_usuario where papel = 'administrador';
set session_replication_role = origin;

create temp table t23_r (caso text primary key, r1 text, r2 text, espera text, administradores integer);

create function pg_temp.t23_id(p_n int) returns uuid language sql immutable as $$
  select ('c2300000-0000-0000-0000-' || lpad(to_hex(p_n), 12, '0'))::uuid;
$$;
create function pg_temp.t23_email(p_n int) returns text language sql immutable as $$
  select teste.em('t23p' || p_n);
$$;
-- Uma pessoa ativa, com o papel de administrador ou não.
create function pg_temp.t23_pessoa(p_n int, p_admin boolean default true) returns uuid language plpgsql as $$
declare
  v uuid := pg_temp.t23_id(p_n);
begin
  insert into auth.users (id, email) values (v, pg_temp.t23_email(p_n));
  insert into public.perfis (id, nome, email) values (v, 'Pessoa T23 ' || p_n, pg_temp.t23_email(p_n));
  if p_admin then
    insert into public.papeis_usuario (usuario_id, papel) values (v, 'administrador');
  end if;
  return v;
end;
$$;
-- O que sobra de administrador do cenário sai sem o gatilho.
create function pg_temp.t23_limpar() returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  delete from public.papeis_usuario where papel = 'administrador' and usuario_id::text like 'c2300000-%';
end;
$$;

select set_config('t23.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect(c, current_setting('t23.conexao')) from unnest(array['t23_c1', 't23_c2', 't23_c3']) c;
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['t23_c1', 't23_c2', 't23_c3']) c;
select set_config('t23.pid_' || c, (select pid::text from dblink(c, 'select pg_backend_pid()') as t (pid int)), false)
  from unnest(array['t23_c1', 't23_c2', 't23_c3']) c;

-- Quem chama: o administrador reautenticado (a troca de papel privilegiado
-- pede o código recente) ou, com p_quem nulo, o dono, sem claims.
create function pg_temp.t23_preparar(p_conexao text, p_quem uuid) returns void language plpgsql as $$
begin
  perform dblink_exec(p_conexao, 'reset role');
  perform dblink_exec(p_conexao, 'do $x$ begin perform set_config(''request.jwt.claims'', '''', false); end $x$');
  if p_quem is not null then
    perform dblink_exec(p_conexao, format('do $x$ begin perform teste.como_reautenticado(%L); end $x$', p_quem));
    perform dblink_exec(p_conexao, 'set role authenticated');
  end if;
end;
$$;
-- A espera da conexão: o wait_event da trava, ' por outra' quando a
-- bloqueadora esperada não está em pg_blocking_pids, ' com linha' quando a
-- conexão já segura trava de linha (o próprio xid, uma tupla, RowShareLock
-- ou RowExclusiveLock); 'livre' quando terminou sem esperar.
create function pg_temp.t23_espera(p_conexao text, p_bloqueadora text) returns text language plpgsql as $$
declare
  v_pid int := current_setting('t23.pid_' || p_conexao)::int;
  v_bloq int := current_setting('t23.pid_' || p_bloqueadora)::int;
  v_ate timestamptz := clock_timestamp() + interval '6 seconds';
  v_evento text;
begin
  loop
    perform pg_stat_clear_snapshot();
    select a.wait_event into v_evento from pg_stat_activity a where a.pid = v_pid and a.wait_event_type = 'Lock';
    if v_evento is not null then
      return v_evento
        || case when v_bloq = any (pg_blocking_pids(v_pid)) then '' else ' por outra' end
        || case when exists (select 1 from pg_locks l
                              where l.pid = v_pid and l.granted
                                and (l.locktype in ('transactionid', 'tuple')
                                     or l.mode in ('RowShareLock', 'RowExclusiveLock')))
                then ' com linha' else '' end;
    end if;
    if dblink_is_busy(p_conexao) = 0 then
      return 'livre';
    end if;
    if clock_timestamp() > v_ate then
      return 'ocupada';
    end if;
    perform pg_sleep(0.01);
  end loop;
end;
$$;
create function pg_temp.t23_resultado(p_conexao text) returns text language plpgsql as $$
declare
  v text;
begin
  select t.r into v from dblink_get_result(p_conexao, false) as t (r text);
  perform 1 from dblink_get_result(p_conexao, false) as t (r text);
  return coalesce(v, 'erro: ' || dblink_error_message(p_conexao));
end;
$$;
-- Um cenário de duas conexões: a 1 chama e fica aberta; a 2 chama e espera
-- (ou não); a 1 confirma; a 2 termina e confirma. Grava em t23_r os dois
-- resultados, a espera vista e os administradores ativos no fim.
create function pg_temp.t23_caso(p_caso text, p_quem1 uuid, p_sql1 text, p_quem2 uuid, p_sql2 text) returns void
language plpgsql as $$
declare
  v_r1 text;
  v_r2 text;
  v_espera text;
begin
  perform pg_temp.t23_preparar('t23_c1', p_quem1);
  perform pg_temp.t23_preparar('t23_c2', p_quem2);
  perform dblink_exec('t23_c1', 'begin');
  select t.r into v_r1 from dblink('t23_c1', format('select teste.estado(%L)', p_sql1)) as t (r text);
  perform dblink_exec('t23_c2', 'begin');
  perform dblink_send_query('t23_c2', format('select teste.estado(%L)', p_sql2));
  v_espera := pg_temp.t23_espera('t23_c2', 't23_c1');
  perform dblink_exec('t23_c1', 'commit');
  v_r2 := pg_temp.t23_resultado('t23_c2');
  perform dblink_exec('t23_c2', 'commit');
  perform dblink_exec(c, 'reset role') from unnest(array['t23_c1', 't23_c2']) c;
  insert into t23_r values (p_caso, v_r1, v_r2, v_espera, privado.administradores_ativos());
end;
$$;
create function pg_temp.t23_papeis(p_usuario uuid, p_novos text) returns text language sql as $$
  select format('select public.definir_papeis_usuario_conferidos(%L, array[''administrador''], %s, false)', p_usuario, p_novos);
$$;
create function pg_temp.t23_desc(p_caso text) returns text language sql as $$
  select coalesce((select r1 || ' | ' || r2 || ' | ' || espera || ' | ' || administradores from t23_r where caso = p_caso), 'sem o cenário');
$$;

-- a e b: o mesmo administrador tira o próprio papel e depois o do outro.
select pg_temp.t23_pessoa(1), pg_temp.t23_pessoa(2);
select pg_temp.t23_caso('a', pg_temp.t23_id(1), pg_temp.t23_papeis(pg_temp.t23_id(1), 'array[''agente'']'),
                             pg_temp.t23_id(1), pg_temp.t23_papeis(pg_temp.t23_id(2), 'array[''agente'']'));
select pg_temp.t23_limpar();
select pg_temp.t23_pessoa(3), pg_temp.t23_pessoa(4);
select pg_temp.t23_caso('b', pg_temp.t23_id(3), pg_temp.t23_papeis(pg_temp.t23_id(3), 'array[]::text[]'),
                             pg_temp.t23_id(3), pg_temp.t23_papeis(pg_temp.t23_id(4), 'array[]::text[]'));
select pg_temp.t23_limpar();
-- c e d: a ordem inversa (o do outro, depois o próprio).
select pg_temp.t23_pessoa(5), pg_temp.t23_pessoa(6);
select pg_temp.t23_caso('c', pg_temp.t23_id(5), pg_temp.t23_papeis(pg_temp.t23_id(6), 'array[''agente'']'),
                             pg_temp.t23_id(5), pg_temp.t23_papeis(pg_temp.t23_id(5), 'array[''agente'']'));
select pg_temp.t23_limpar();
select pg_temp.t23_pessoa(7), pg_temp.t23_pessoa(8);
select pg_temp.t23_caso('d', pg_temp.t23_id(7), pg_temp.t23_papeis(pg_temp.t23_id(8), 'array[]::text[]'),
                             pg_temp.t23_id(7), pg_temp.t23_papeis(pg_temp.t23_id(7), 'array[]::text[]'));
select pg_temp.t23_limpar();
-- e e f: dois administradores tirando o papel um do outro.
select pg_temp.t23_pessoa(9), pg_temp.t23_pessoa(10);
select pg_temp.t23_caso('e', pg_temp.t23_id(9), pg_temp.t23_papeis(pg_temp.t23_id(10), 'array[''agente'']'),
                             pg_temp.t23_id(10), pg_temp.t23_papeis(pg_temp.t23_id(9), 'array[''agente'']'));
select pg_temp.t23_limpar();
select pg_temp.t23_pessoa(11), pg_temp.t23_pessoa(12);
select pg_temp.t23_caso('f', pg_temp.t23_id(11), pg_temp.t23_papeis(pg_temp.t23_id(12), 'array[]::text[]'),
                             pg_temp.t23_id(12), pg_temp.t23_papeis(pg_temp.t23_id(11), 'array[]::text[]'));
select pg_temp.t23_limpar();
-- g: desativação mútua.
select pg_temp.t23_pessoa(13), pg_temp.t23_pessoa(14);
select pg_temp.t23_caso('g', pg_temp.t23_id(13), format('select public.desativar_usuario(%L)', pg_temp.t23_id(14)),
                             pg_temp.t23_id(14), format('select public.desativar_usuario(%L)', pg_temp.t23_id(13)));
select pg_temp.t23_limpar();
-- h: anonimização mútua.
select pg_temp.t23_pessoa(15), pg_temp.t23_pessoa(16);
select pg_temp.t23_caso('h',
  pg_temp.t23_id(15), format('select public.anonimizar_titular(%L, %L, null, ''Desligamento confirmado'')', pg_temp.t23_id(16), pg_temp.t23_email(16)),
  pg_temp.t23_id(16), format('select public.anonimizar_titular(%L, %L, null, ''Desligamento confirmado'')', pg_temp.t23_id(15), pg_temp.t23_email(15)));
select pg_temp.t23_limpar();
-- j: o convidado administrador com a troca de senha pendente conta como
-- administrador ativo; o administrador tira o próprio papel e depois cancela
-- o convite.
select pg_temp.t23_pessoa(17), pg_temp.t23_pessoa(18);
update public.perfis set troca_de_senha_pendente = true where id = pg_temp.t23_id(18);
insert into public.convites_usuario (email, nome, modo, estado, papeis, usuario_id)
values (pg_temp.t23_email(18), 'Pessoa T23 18', 'convite', 'enviado', array['administrador'], pg_temp.t23_id(18));
select set_config('t23.convite', (select max(id)::text from public.convites_usuario where usuario_id = pg_temp.t23_id(18)), false);
select pg_temp.t23_caso('j', pg_temp.t23_id(17), pg_temp.t23_papeis(pg_temp.t23_id(17), 'array[''agente'']'),
                             pg_temp.t23_id(17), format('select public.cancelar_convite(%s)', current_setting('t23.convite')));
select pg_temp.t23_limpar();
-- l: o dono tira, por SQL direto, o papel de um administrador e segura a
-- trava pelo gatilho; a RPC do outro, que tira o próprio papel, espera.
select pg_temp.t23_pessoa(19), pg_temp.t23_pessoa(20);
select pg_temp.t23_caso('l',
  null, format('delete from public.papeis_usuario where usuario_id = %L and papel = ''administrador''', pg_temp.t23_id(20)),
  pg_temp.t23_id(19), pg_temp.t23_papeis(pg_temp.t23_id(19), 'array[''agente'']'));
select pg_temp.t23_limpar();
-- m: a RPC segura a trava; o SQL direto do dono não espera.
select pg_temp.t23_pessoa(21), pg_temp.t23_pessoa(22);
select pg_temp.t23_caso('m',
  pg_temp.t23_id(21), pg_temp.t23_papeis(pg_temp.t23_id(22), 'array[''agente'']'),
  null, format('delete from public.papeis_usuario where usuario_id = %L and papel = ''administrador''', pg_temp.t23_id(21)));
select pg_temp.t23_limpar();
-- n: a API antiga, definir_papeis_usuario, na segunda chamada do cenário a.
select pg_temp.t23_pessoa(23), pg_temp.t23_pessoa(24);
select pg_temp.t23_caso('n', pg_temp.t23_id(23), pg_temp.t23_papeis(pg_temp.t23_id(23), 'array[''agente'']'),
  pg_temp.t23_id(23), format('select public.definir_papeis_usuario(%L, array[''agente''], false)', pg_temp.t23_id(24)));
select pg_temp.t23_limpar();

-- i: três conexões. A 3 (o dono) segura a linha do pedido de anonimização;
-- a 1 anonimiza o administrador Z com o pedido e para nela, já com a trava
-- dos administradores e a linha de Z; a 2, de outro administrador, tira o
-- próprio papel e espera a trava consultiva. A 3 confirma, a 1 termina e
-- confirma, a 2 termina.
select pg_temp.t23_pessoa(25), pg_temp.t23_pessoa(26), pg_temp.t23_pessoa(27);
insert into public.solicitacoes_titular (titular_id, tipo, estado, prazo_em)
values (pg_temp.t23_id(27), 'anonimizacao', 'recebida', now() + interval '15 days');
select set_config('t23.pedido', (select max(id)::text from public.solicitacoes_titular where titular_id = pg_temp.t23_id(27)), false);
create function pg_temp.t23_caso_i() returns void language plpgsql as $$
declare
  v_r1 text;
  v_r2 text;
  v_espera1 text;
  v_espera2 text;
begin
  perform pg_temp.t23_preparar('t23_c3', null);
  perform pg_temp.t23_preparar('t23_c1', pg_temp.t23_id(25));
  perform pg_temp.t23_preparar('t23_c2', pg_temp.t23_id(26));
  perform dblink_exec('t23_c3', 'begin');
  perform dblink_exec('t23_c3', format(
    'do $x$ begin perform 1 from public.solicitacoes_titular where id = %s for update; end $x$', current_setting('t23.pedido')));
  perform dblink_exec('t23_c1', 'begin');
  perform dblink_send_query('t23_c1', format('select teste.estado(%L)',
    format('select public.anonimizar_titular(%L, %L, %s, ''Pedido do titular confirmado'')',
           pg_temp.t23_id(27), pg_temp.t23_email(27), current_setting('t23.pedido'))));
  v_espera1 := pg_temp.t23_espera('t23_c1', 't23_c3');
  perform dblink_exec('t23_c2', 'begin');
  perform dblink_send_query('t23_c2', format('select teste.estado(%L)',
    pg_temp.t23_papeis(pg_temp.t23_id(26), 'array[''agente'']')));
  v_espera2 := pg_temp.t23_espera('t23_c2', 't23_c1');
  perform dblink_exec('t23_c3', 'commit');
  v_r1 := pg_temp.t23_resultado('t23_c1');
  perform dblink_exec('t23_c1', 'commit');
  v_r2 := pg_temp.t23_resultado('t23_c2');
  perform dblink_exec('t23_c2', 'commit');
  perform dblink_exec(c, 'reset role') from unnest(array['t23_c1', 't23_c2', 't23_c3']) c;
  insert into t23_r values ('i', v_r1, v_r2, v_espera2 || ' (a 1: ' || v_espera1 || ')', privado.administradores_ativos());
end;
$$;
select pg_temp.t23_caso_i();
select set_config('t23.avisos_i', (select count(*)::text from public.notificacoes_app where destinatario_id = pg_temp.t23_id(27)), false);
select pg_temp.t23_limpar();

-- p (CT-D22): a 1 anonimiza o administrador Z e fica aberta; a 2, de outro
-- administrador, dá o papel de administrador a uma agente (não toma a
-- trava), avisa os administradores do instantâneo de antes, Z incluído, e
-- espera a linha de Z.
select pg_temp.t23_pessoa(28), pg_temp.t23_pessoa(29), pg_temp.t23_pessoa(30), pg_temp.t23_pessoa(31, false);
insert into public.papeis_usuario (usuario_id, papel) values (pg_temp.t23_id(31), 'agente');
create function pg_temp.t23_caso_p() returns void language plpgsql as $$
declare
  v_r1 text;
  v_r2 text;
  v_espera text;
begin
  perform pg_temp.t23_preparar('t23_c1', pg_temp.t23_id(28));
  perform pg_temp.t23_preparar('t23_c2', pg_temp.t23_id(29));
  perform dblink_exec('t23_c1', 'begin');
  select t.r into v_r1 from dblink('t23_c1', format('select teste.estado(%L)',
    format('select public.anonimizar_titular(%L, %L, null, ''Desligamento confirmado'')', pg_temp.t23_id(30), pg_temp.t23_email(30))))
    as t (r text);
  perform dblink_exec('t23_c2', 'begin');
  perform dblink_send_query('t23_c2', format('select teste.estado(%L)',
    format('select public.definir_papeis_usuario_conferidos(%L, array[''agente''], array[''administrador''], true)', pg_temp.t23_id(31))));
  v_espera := pg_temp.t23_espera('t23_c2', 't23_c1');
  perform dblink_exec('t23_c1', 'commit');
  v_r2 := pg_temp.t23_resultado('t23_c2');
  perform dblink_exec('t23_c2', 'commit');
  perform dblink_exec(c, 'reset role') from unnest(array['t23_c1', 't23_c2']) c;
  insert into t23_r values ('p', v_r1, v_r2, v_espera, privado.administradores_ativos());
end;
$$;
select pg_temp.t23_caso_p();
select set_config('t23.avisos_p', (select count(*)::text from public.notificacoes_app where destinatario_id = pg_temp.t23_id(30)), false);
select set_config('t23.avisos_p_outros', (select count(*)::text from public.notificacoes_app
                                           where destinatario_id = pg_temp.t23_id(28) and criado_em > now() - interval '10 minutes'), false);
select set_config('t23.papeis_p', (select coalesce(string_agg(papel, ',' order by papel), '') from public.papeis_usuario
                                     where usuario_id = pg_temp.t23_id(31) and papel <> 'solicitante'), false);
select pg_temp.t23_limpar();

-- s, t e u (PEND-361 e PEND-362; revisão da 0.21.3, R0213-01 e R0213-02):
-- a retenção, pelo dono, com p_agora = now(), lote 1 e sem registros (para
-- não mexer no que o configuracao.sql usa depois), sobre perfis desativados
-- há mais que o maior prazo aceito (20 anos). A resposta sai como texto pela
-- conexão (ou 'erro: ...').
create temp table t23_ret (caso text primary key, r1 text, r2 text, espera text, administradores integer);
create function pg_temp.t23_desativado(p_n int, p_admin boolean, p_anos int) returns uuid language plpgsql as $$
declare
  v uuid := pg_temp.t23_pessoa(p_n, p_admin);
begin
  update public.perfis set ativo = false, desativado_em = now() - make_interval(years => p_anos) where id = v;
  return v;
end;
$$;
create function pg_temp.t23_retencao() returns text language sql immutable as $$
  select 'select privado.executar_retencao(now(), 1, 0, 5)::text';
$$;
create function pg_temp.t23_ret_desc(p_caso text) returns text language sql as $$
  select coalesce((select r1 || ' | ' || r2 || ' | ' || espera || ' | ' || administradores from t23_ret where caso = p_caso), 'sem o cenário');
$$;

-- s (R0213-02): o administrador X, desativado há 25 anos, e a trava dos
-- administradores segura por outra conexão. A retenção anonimiza X sem
-- tocar a trava: o gatilho só conta o administrador que estava valendo.
select pg_temp.t23_pessoa(34), pg_temp.t23_desativado(35, true, 25);
create function pg_temp.t23_caso_s() returns void language plpgsql as $$
declare
  v_r1 text;
  v_espera text;
begin
  perform pg_temp.t23_preparar('t23_c3', null);
  perform pg_temp.t23_preparar('t23_c1', null);
  perform dblink_exec('t23_c3', 'begin');
  perform dblink_exec('t23_c3', 'do $x$ begin perform pg_advisory_xact_lock(21212, 1); end $x$');
  perform dblink_exec('t23_c1', 'begin');
  perform dblink_send_query('t23_c1', pg_temp.t23_retencao());
  v_espera := pg_temp.t23_espera('t23_c1', 't23_c3');
  v_r1 := pg_temp.t23_resultado('t23_c1');
  perform dblink_exec('t23_c1', 'commit');
  perform dblink_exec('t23_c3', 'commit');
  insert into t23_ret values ('s', v_r1, '-', v_espera, privado.administradores_ativos());
end;
$$;
select pg_temp.t23_caso_s();
select pg_temp.t23_limpar();

-- t (R0213-01): a 3 (o dono) segura for key share na linha do administrador
-- X, desativado há 25 anos; a 1 roda a retenção e para na linha de X; a 2,
-- outro administrador, reativa X (o for no key update dela não conflita com
-- o for key share) e confirma; a 3 confirma e a retenção termina.
select pg_temp.t23_pessoa(36), pg_temp.t23_desativado(37, true, 25);
create function pg_temp.t23_caso_t() returns void language plpgsql as $$
declare
  v_r1 text;
  v_r2 text;
  v_espera1 text;
  v_espera2 text;
begin
  perform pg_temp.t23_preparar('t23_c3', null);
  perform pg_temp.t23_preparar('t23_c1', null);
  perform pg_temp.t23_preparar('t23_c2', pg_temp.t23_id(36));
  perform dblink_exec('t23_c3', 'begin');
  perform dblink_exec('t23_c3', format(
    'do $x$ begin perform 1 from public.perfis where id = %L for key share; end $x$', pg_temp.t23_id(37)));
  perform dblink_exec('t23_c1', 'begin');
  perform dblink_send_query('t23_c1', pg_temp.t23_retencao());
  v_espera1 := pg_temp.t23_espera('t23_c1', 't23_c3');
  perform dblink_exec('t23_c2', 'begin');
  perform dblink_send_query('t23_c2', format('select teste.estado(%L)',
    format('select public.reativar_usuario(%L)', pg_temp.t23_id(37))));
  v_espera2 := pg_temp.t23_espera('t23_c2', 't23_c3');
  v_r2 := pg_temp.t23_resultado('t23_c2');
  perform dblink_exec('t23_c2', 'commit');
  perform dblink_exec('t23_c3', 'commit');
  v_r1 := pg_temp.t23_resultado('t23_c1');
  perform dblink_exec('t23_c1', 'commit');
  perform dblink_exec(c, 'reset role') from unnest(array['t23_c1', 't23_c2', 't23_c3']) c;
  insert into t23_ret values ('t', v_r1, v_r2, v_espera1 || ' (a 2: ' || v_espera2 || ')', privado.administradores_ativos());
end;
$$;
select pg_temp.t23_caso_t();
select set_config('t23.t_estado', (select format('ativo %s, anonimizado %s, papel %s', p.ativo, p.anonimizado_em is not null,
    exists (select 1 from public.papeis_usuario pu where pu.usuario_id = p.id and pu.papel = 'administrador'))
  from public.perfis p where p.id = pg_temp.t23_id(37)), false);
select pg_temp.t23_limpar();

-- u (R0213-01, a falha de um titular): a 3 segura for key share na linha de
-- Y (desativado há 27 anos, o primeiro da lista); a 1, com lock_timeout de
-- 200 ms, roda a retenção: a releitura de Y não vem no prazo (55P03), Y fica
-- adiado e na trilha, e W (26 anos) é anonimizado na mesma execução.
select pg_temp.t23_desativado(38, false, 27), pg_temp.t23_desativado(39, false, 26);
create function pg_temp.t23_caso_u() returns void language plpgsql as $$
declare
  v_r1 text;
  v_espera text;
begin
  perform pg_temp.t23_preparar('t23_c3', null);
  perform pg_temp.t23_preparar('t23_c1', null);
  perform dblink_exec('t23_c3', 'begin');
  perform dblink_exec('t23_c3', format(
    'do $x$ begin perform 1 from public.perfis where id = %L for key share; end $x$', pg_temp.t23_id(38)));
  perform dblink_exec('t23_c1', 'begin');
  perform dblink_exec('t23_c1', 'set local lock_timeout = ''200ms''');
  perform dblink_send_query('t23_c1', pg_temp.t23_retencao());
  v_espera := pg_temp.t23_espera('t23_c1', 't23_c3');
  v_r1 := pg_temp.t23_resultado('t23_c1');
  perform dblink_exec('t23_c1', 'commit');
  perform dblink_exec('t23_c3', 'commit');
  insert into t23_ret values ('u', v_r1, '-', v_espera, privado.administradores_ativos());
end;
$$;
select pg_temp.t23_caso_u();

select dblink_disconnect(c) from unnest(array['t23_c1', 't23_c2', 't23_c3']) c;

-- o: o dono em REPEATABLE READ, numa sessão só.
select pg_temp.t23_pessoa(32), pg_temp.t23_pessoa(33);
begin transaction isolation level repeatable read;
select set_config('t23.o', teste.estado(format(
  'delete from public.papeis_usuario where usuario_id = %L and papel = ''administrador''', pg_temp.t23_id(32))), false);
commit;
insert into t23_r values ('o', current_setting('t23.o'), '-', '-', privado.administradores_ativos());
select pg_temp.t23_limpar();

-- Os administradores dos arquivos anteriores voltam.
set session_replication_role = replica;
insert into public.papeis_usuario (usuario_id, papel, concedido_por, concedido_em)
select usuario_id, papel, concedido_por, concedido_em from t23_administradores
on conflict do nothing;
set session_replication_role = origin;

select teste.ok('TAD23a o mesmo administrador tira o próprio papel e depois o do outro (agente): a segunda recebe 42501',
  (select r1 = 'ok' and r2 = '42501' and administradores = 1 from t23_r where caso = 'a'), pg_temp.t23_desc('a'));
select teste.ok('TAD23b o mesmo, tirando todos os papéis: a segunda recebe 42501',
  (select r1 = 'ok' and r2 = '42501' and administradores = 1 from t23_r where caso = 'b'), pg_temp.t23_desc('b'));
select teste.ok('TAD23c o mesmo administrador tira o papel do outro e depois o próprio: a segunda recebe 23514',
  (select r1 = 'ok' and r2 = '23514' and administradores = 1 from t23_r where caso = 'c'), pg_temp.t23_desc('c'));
select teste.ok('TAD23d o mesmo, tirando todos os papéis: a segunda recebe 23514',
  (select r1 = 'ok' and r2 = '23514' and administradores = 1 from t23_r where caso = 'd'), pg_temp.t23_desc('d'));
select teste.ok('TAD23e dois administradores tiram o papel um do outro (agente): a segunda recebe 42501',
  (select r1 = 'ok' and r2 = '42501' and administradores = 1 from t23_r where caso = 'e'), pg_temp.t23_desc('e'));
select teste.ok('TAD23f o mesmo, tirando todos os papéis: a segunda recebe 42501',
  (select r1 = 'ok' and r2 = '42501' and administradores = 1 from t23_r where caso = 'f'), pg_temp.t23_desc('f'));
select teste.ok('TAD23g desativação mútua: a segunda recebe 42501',
  (select r1 = 'ok' and r2 = '42501' and administradores = 1 from t23_r where caso = 'g'), pg_temp.t23_desc('g'));
select teste.ok('TAD23h anonimização mútua: a segunda recebe 42501',
  (select r1 = 'ok' and r2 = '42501' and administradores = 1 from t23_r where caso = 'h'), pg_temp.t23_desc('h'));
select teste.ok('TAD23i a anonimização parada no meio e a troca do outro administrador: as duas terminam, a troca esperou a trava consultiva, sem aviso ao anonimizado',
  (select r1 = 'ok' and r2 = 'ok' and espera like 'advisory (a 1: %' and administradores = 1 from t23_r where caso = 'i')
  and current_setting('t23.avisos_i') = '0'
  and exists (select 1 from public.perfis where id = pg_temp.t23_id(27) and anonimizado_em is not null),
  pg_temp.t23_desc('i') || ' | avisos ao anonimizado ' || current_setting('t23.avisos_i'));
select teste.ok('TAD23j o administrador tira o próprio papel e depois cancela o convite do convidado administrador: 42501',
  (select r1 = 'ok' and r2 = '42501' and administradores = 1 from t23_r where caso = 'j')
  and exists (select 1 from public.perfis where id = pg_temp.t23_id(18) and ativo),
  pg_temp.t23_desc('j'));
select teste.ok('TAD23k a segunda esperou a trava consultiva, com a primeira como bloqueadora e sem trava de linha',
  (select count(*) = 9 and bool_and(espera = 'advisory') from t23_r where caso in ('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'j')),
  (select string_agg(caso || ': ' || espera, '; ' order by caso) from t23_r where caso in ('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'j')));
select teste.ok('TAD23l o dono segura a trava pelo gatilho: a RPC espera no começo, conta o que ele gravou e recusa com 23514',
  (select r1 = 'ok' and r2 = '23514' and espera = 'advisory' and administradores = 1 from t23_r where caso = 'l'), pg_temp.t23_desc('l'));
select teste.ok('TAD23m com a trava na RPC, o SQL direto do dono é recusado na hora com 55P03',
  (select r1 = 'ok' and r2 = '55P03' and espera = 'livre' and administradores = 1 from t23_r where caso = 'm'), pg_temp.t23_desc('m'));
select teste.ok('TAD23n a API antiga, definir_papeis_usuario, espera a trava no começo e recebe 42501',
  (select r1 = 'ok' and r2 = '42501' and espera = 'advisory' and administradores = 1 from t23_r where caso = 'n'), pg_temp.t23_desc('n'));
select teste.ok('TAD23o o dono em REPEATABLE READ recebe 25000 e nada muda',
  (select r1 = '25000' and administradores = 2 from t23_r where caso = 'o'), pg_temp.t23_desc('o'));
select teste.ok('TAD23p a concessão que avisa os administradores espera a anonimização pela linha e não grava aviso ao anonimizado',
  (select r1 = 'ok' and r2 = 'ok' and espera ~ '^(transactionid|tuple)( com linha)?$' from t23_r where caso = 'p')
  and current_setting('t23.papeis_p') = 'administrador'
  and current_setting('t23.avisos_p') = '0' and current_setting('t23.avisos_p_outros')::int > 0,
  pg_temp.t23_desc('p') || ' | papéis ' || current_setting('t23.papeis_p') || ' | avisos ao anonimizado ' || current_setting('t23.avisos_p')
  || ' | ao outro administrador ' || current_setting('t23.avisos_p_outros'));
select teste.ok('TAD23r nenhum cenário deixou a instalação sem administrador ativo, e nenhuma chamada recebeu 40P01',
  (select count(*) = 15 and bool_and(administradores >= 1) and not bool_or('40P01' in (r1, r2)) from t23_r),
  (select string_agg(caso || ': ' || administradores || ' ' || r1 || '/' || r2, '; ' order by caso) from t23_r));
select teste.ok('TAD23s a retenção anonimiza o administrador desativado com a trava dos administradores segura por outra conexão, sem falha',
  (select espera = 'livre' and r1 like '{%' and (r1::jsonb -> 'titulares_com_falha') = '[]'::jsonb
          and (r1::jsonb ->> 'titulares_anonimizados')::int >= 1 and administradores >= 1 from t23_ret where caso = 's')
  and exists (select 1 from public.perfis where id = pg_temp.t23_id(35) and anonimizado_em is not null)
  and not exists (select 1 from public.papeis_usuario where usuario_id = pg_temp.t23_id(35)),
  pg_temp.t23_ret_desc('s'));
select teste.ok('TAD23t a conta reativada enquanto a retenção esperava a linha não é anonimizada',
  (select espera ~ '^(transactionid|tuple)( com linha)? \(a 2: livre\)$' and r2 = 'ok' and r1 like '{%'
          and (r1::jsonb -> 'titulares_com_falha') = '[]'::jsonb and administradores >= 1 from t23_ret where caso = 't')
  and current_setting('t23.t_estado') = 'ativo t, anonimizado f, papel t',
  pg_temp.t23_ret_desc('t') || ' | ' || current_setting('t23.t_estado'));
select teste.ok('TAD23u a falha de um titular (a linha que não veio no lock_timeout) não derruba a retenção: fica adiado e na trilha, e o seguinte é anonimizado',
  (select r1 like '{%' and (r1::jsonb -> 'titulares_com_falha') = '["55P03"]'::jsonb
          and (r1::jsonb ->> 'titulares_adiados')::int >= 1 from t23_ret where caso = 'u')
  and exists (select 1 from public.perfis where id = pg_temp.t23_id(38) and anonimizado_em is null and not ativo)
  and exists (select 1 from public.perfis where id = pg_temp.t23_id(39) and anonimizado_em is not null)
  and exists (select 1 from public.auditoria a where a.acao = 'retencao.titular_falhou' and a.registro_id = pg_temp.t23_id(38)::text
                 and a.depois ->> 'erro' = '55P03'),
  pg_temp.t23_ret_desc('u'));
