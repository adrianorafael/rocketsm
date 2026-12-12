-- =====================================================================
-- Revisão da spec 0019 (docs/11-design/revisao-telas-0019.md): limites da
-- entrada e trilha do cadastro do segundo fator (ENT01 em diante).
--   ENT01 e ENT02: privado.reservar_tentativa_de_limite (migração
--     20261218100300, achado 2): conta e reserva em série por chave, também
--     entre conexões. ENT02 abre duas conexões de verdade pelo dblink, como
--     o LIM14. A Prova 33 (provar-regressao.sh) tira a trava da função e
--     exige que falhem exatamente ENT02a e ENT02b.
--   ENT03: public.registrar_segundo_fator_cadastrado (migração
--     20261218100400, achado 5). Só roda com privado.avisar_seguranca_da_conta
--     presente (as Provas 25 e 30 removem a migração dela).
-- Roda depois de convite.sql e antes de saida.sql, só no modo de migrações
-- e só se a migração 20261218100300 existe. Fixtures próprias, com o
-- prefixo e1900000 nos UUIDs e as chaves de limite com o prefixo `ent:`.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set dona 'e1900000-0000-0000-0000-000000000001'

reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- ENT01: o que a reserva devolve e grava, numa conexão só
-- ---------------------------------------------------------------------
create function pg_temp.reservar(p_chave text, p_maximo integer, p_conta boolean) returns text language sql as $$
  select r.total || ':' || r.cabe || ':' || (r.reserva is not null)
    from privado.reservar_tentativa_de_limite(p_chave, 900, p_maximo, p_conta) r;
$$;
-- Uma chamada por comando: num comando só, o Postgres não garante a ordem.
select set_config('ent.a1', pg_temp.reservar('ent:conta', 2, true), false);
select set_config('ent.a2', pg_temp.reservar('ent:conta', 2, true), false);
select set_config('ent.a3', pg_temp.reservar('ent:conta', 2, true), false);
select teste.ok('ENT01a conta toda tentativa, também a que estourou (permitir)',
  current_setting('ent.a1') || ' ' || current_setting('ent.a2') || ' ' || current_setting('ent.a3')
    = '1:true:true 2:true:true 3:false:true'
  and (select count(*) from public.eventos_limite where chave = 'ent:conta') = 3);
select set_config('ent.b1', pg_temp.reservar('ent:reserva', 1, false), false);
select set_config('ent.b2', pg_temp.reservar('ent:reserva', 1, false), false);
select teste.ok('ENT01b sem contar o excedente, a tentativa barrada não grava nem reserva',
  current_setting('ent.b1') || ' ' || current_setting('ent.b2') = '1:true:true 2:false:false'
  and (select count(*) from public.eventos_limite where chave = 'ent:reserva') = 1);
select teste.ok('ENT01c a sessão não chama a reserva',
  not has_function_privilege('authenticated', 'privado.reservar_tentativa_de_limite(text, integer, integer, boolean)', 'execute')
  and not has_function_privilege('anon', 'privado.reservar_tentativa_de_limite(text, integer, integer, boolean)', 'execute'));
select teste.erro('ENT01d regra sem máximo é recusada',
  $q$select * from privado.reservar_tentativa_de_limite('ent:x', 900, 0, true)$q$, '22023');

-- ---------------------------------------------------------------------
-- ENT02: duas conexões ao mesmo tempo (achado 2b da revisão)
-- ---------------------------------------------------------------------
create extension if not exists dblink;
select set_config('ent.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect('ent_c1', current_setting('ent.conexao'));
select dblink_connect('ent_c2', current_setting('ent.conexao'));
select dblink_exec('ent_c1', 'set lock_timeout = ''10s''');
select dblink_exec('ent_c2', 'set lock_timeout = ''10s''');
create function pg_temp.resultado(p_conexao text) returns text language plpgsql as $$
declare
  v text;
begin
  select t.total || ':' || t.cabe into v
    from dblink_get_result(p_conexao, false) as t (reserva bigint, total integer, cabe boolean);
  perform 1 from dblink_get_result(p_conexao, false) as t (reserva bigint, total integer, cabe boolean);
  return coalesce(v, '') || '|' || dblink_error_message(p_conexao);
end;
$$;
-- ENT02a: a conexão 1 reserva sem confirmar; a 2 reserva a mesma chave e
-- só conta depois que a 1 confirma (com o comando antigo, as duas cabiam).
select dblink_exec('ent_c1', 'begin');
select dblink_exec('ent_c1', $q$do $d$ begin perform privado.reservar_tentativa_de_limite('ent:corrida', 900, 1, true); end $d$$q$);
select dblink_send_query('ent_c2', $q$select * from privado.reservar_tentativa_de_limite('ent:corrida', 900, 1, true)$q$);
select pg_sleep(0.3);
select dblink_exec('ent_c1', 'commit');
select set_config('ent.c02a', pg_temp.resultado('ent_c2'), false);
select teste.ok('ENT02a duas conexões simultâneas para a mesma chave de máximo 1: a segunda não cabe',
  current_setting('ent.c02a') = '2:false|OK'
  and (select count(*) from public.eventos_limite where chave = 'ent:corrida') = 2,
  current_setting('ent.c02a'));
-- ENT02b: a espera tem teto. Com a conexão 1 parada no meio, a 2 desiste
-- em 2 s (55P03) e não grava nada: quem chama falha fechado.
select dblink_exec('ent_c1', 'begin');
select dblink_exec('ent_c1', $q$do $d$ begin perform privado.reservar_tentativa_de_limite('ent:espera', 900, 5, true); end $d$$q$);
select dblink_send_query('ent_c2', $q$select * from privado.reservar_tentativa_de_limite('ent:espera', 900, 5, true)$q$);
select set_config('ent.c02b', pg_temp.resultado('ent_c2'), false);
select dblink_exec('ent_c1', 'commit');
select teste.ok('ENT02b com a chave presa por outra transação, a reserva desiste em 2 s sem gravar',
  current_setting('ent.c02b') like '%lock timeout%'
  and (select count(*) from public.eventos_limite where chave = 'ent:espera') = 1,
  current_setting('ent.c02b'));
select dblink_disconnect('ent_c1');
select dblink_disconnect('ent_c2');
-- ENT02c: fora de READ COMMITTED a contagem não veria a outra transação: recusa.
begin isolation level repeatable read;
select teste.erro('ENT02c em REPEATABLE READ a reserva é recusada',
  $q$select * from privado.reservar_tentativa_de_limite('ent:rr', 900, 5, true)$q$, '25000');
commit;

-- ---------------------------------------------------------------------
-- ENT03: trilha e aviso do cadastro do segundo fator (achado 5)
-- ---------------------------------------------------------------------
select (to_regprocedure('privado.avisar_seguranca_da_conta(uuid, uuid[], text, text)') is not null
        and to_regprocedure('public.registrar_segundo_fator_cadastrado(uuid)') is not null) as ent_tem_aviso \gset
\if :ent_tem_aviso
insert into auth.users (id, email) values (:'dona', 'ent01' || chr(64) || 'exemplo.invalid');
insert into public.perfis (id, nome, email) values (:'dona', 'Pessoa ENT', 'ent01' || chr(64) || 'exemplo.invalid');
-- Claims de quem acabou de confirmar um código (`totp` no amr há p_idade segundos).
create function pg_temp.com_codigo(p_uid text, p_aal text, p_idade integer, p_sessao text) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal,
    'session_id', p_sessao,
    'amr', json_build_array(json_build_object('method', 'totp',
      'timestamp', extract(epoch from now())::bigint - p_idade)))::text, false);
$f$;
select pg_temp.com_codigo(:'dona', 'aal2', 5, 'e1900000-5e55-0000-0000-000000000001');
set role authenticated;
select set_config('ent.f1', public.registrar_segundo_fator_cadastrado('e1900000-0000-0000-0000-0000000000aa')::text, false);
select set_config('ent.f2', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select pg_temp.com_codigo(:'dona', 'aal1', 5, 'e1900000-5e55-0000-0000-000000000002');
set role authenticated;
select set_config('ent.f3', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select pg_temp.com_codigo(:'dona', 'aal2', 600, 'e1900000-5e55-0000-0000-000000000003');
set role authenticated;
select set_config('ent.f4', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ENT03a grava uma vez por sessão, só em aal2 e com o código recente',
  current_setting('ent.f1') = 'true' and current_setting('ent.f2') = 'false'
  and current_setting('ent.f3') = 'false' and current_setting('ent.f4') = 'false',
  current_setting('ent.f1') || current_setting('ent.f2') || current_setting('ent.f3') || current_setting('ent.f4'));
select teste.ok('ENT03b uma linha na trilha, com o ator da sessão e sem IP',
  (select count(*) = 1 and bool_and(a.ator_id = :'dona'::uuid and a.ip is null and a.canal = 'app'
                                     and a.id_correlacao = 'e1900000-0000-0000-0000-0000000000aa'::uuid)
     from public.auditoria a where a.acao = 'segundo_fator_cadastrado' and a.registro_id = :'dona'));
select teste.ok('ENT03c a dona recebe o aviso no app e o e-mail de conta.seguranca',
  (select count(*) from public.notificacoes_app where destinatario_id = :'dona' and titulo = 'Verificação em duas etapas ativada') = 1
  and (select count(*) from public.fila_envios where destinatario_id = :'dona' and tipo_evento = 'conta.seguranca'
         and estado = 'pendente' and detalhes ->> 'pessoa_afetada' = :'dona') = 1);
set role anon;
select teste.erro('ENT03d anon não executa', 'select public.registrar_segundo_fator_cadastrado()', '42501');
reset role;
\endif
