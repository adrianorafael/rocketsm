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
--     presente (as Provas 25 e 30 removem a migração dela). Desde a 0.18.2
--     (20261218100700, PEND-218) só com fator TOTP verificado criado na
--     última hora, uma linha por fator: ENT03e a ENT03g (Prova 36).
--   ENT04 e ENT05: o teto do dia do segundo fator na trilha e o desbloqueio
--     pelo administrador (20261218100800, PEND-226; Provas 37 e 38). Também
--     só com o aviso presente.
--   ENT06: o aviso do desbloqueio pelo administrador (20261219100500,
--     PEND-251 e PEND-252; Prova 48): sai logo depois do e-mail do
--     bloqueio, sem a frase dos papéis, e tem teto próprio. As verificações
--     valem também com a guarda sabotada pela Prova 38 (ENT05a e ENT05b
--     desbloqueiam de verdade e avisam): nenhuma conta avisos exatos.
-- Roda depois de convite.sql e antes de saida.sql, só no modo de migrações
-- e só se a migração 20261218100300 existe. Fixtures próprias, com o
-- prefixo e1900000 nos UUIDs e as chaves de limite com o prefixo `ent:`.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set dona 'e1900000-0000-0000-0000-000000000001'
\set quase 'e1900000-0000-0000-0000-000000000002'
\set presa 'e1900000-0000-0000-0000-000000000003'
\set admx  'e1900000-0000-0000-0000-000000000004'
\set velha 'e1900000-0000-0000-0000-000000000005'
\set nova  'e1900000-0000-0000-0000-000000000006'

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
insert into auth.users (id, email)
select u::uuid, 'ent' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'dona', :'quase', :'presa', :'admx', :'velha', :'nova']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa ENT ' || right(u, 2), 'ent' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'dona', :'quase', :'presa', :'admx', :'velha', :'nova']) u;
insert into public.papeis_usuario (usuario_id, papel) values (:'admx', 'administrador');
-- Fatores (stub de auth.mfa_factors): o da dona acabou de ser verificado; o
-- da velha tem 30 dias; o da nova é recente, mas não foi verificado. Desde a
-- 0.20.0, gravados sem o gatilho dos fatores (spec 0021, R0021-31): com ele,
-- a dona ganharia a marca pendente e o e-mail de texto fixo do tique, que
-- entra na janela de avisar_seguranca_da_conta (ENT03c e ENT06).
select set_config('session_replication_role', 'replica', false);
insert into auth.mfa_factors (user_id, factor_type, status, created_at) values
  (:'dona', 'totp', 'verified', now() - interval '2 minutes'),
  (:'velha', 'totp', 'verified', now() - interval '30 days'),
  (:'nova', 'totp', 'unverified', now() - interval '2 minutes');
select set_config('session_replication_role', 'origin', false);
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
-- PEND-218: sem fator novo, nada grava, nem com aal2 e o código recente.
select pg_temp.com_codigo(:'velha', 'aal2', 5, 'e1900000-5e55-0000-0000-000000000005');
set role authenticated;
select set_config('ent.f5', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select pg_temp.com_codigo(:'dona', 'aal2', 5, 'e1900000-5e55-0000-0000-000000000004');
set role authenticated;
select set_config('ent.f6', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select pg_temp.com_codigo(:'nova', 'aal2', 5, 'e1900000-5e55-0000-0000-000000000006');
set role authenticated;
select set_config('ent.f7', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ENT03e login comum de quem tem fator de 30 dias: não grava',
  current_setting('ent.f5') = 'false'
  and not exists (select 1 from public.auditoria a where a.acao = 'segundo_fator_cadastrado' and a.registro_id = :'velha'),
  current_setting('ent.f5'));
select teste.ok('ENT03f outra sessão com o mesmo fator: não grava outra linha',
  current_setting('ent.f6') = 'false'
  and (select count(*) from public.auditoria a where a.acao = 'segundo_fator_cadastrado' and a.registro_id = :'dona') = 1,
  current_setting('ent.f6'));
select teste.ok('ENT03g fator recente ainda não verificado: não grava',
  current_setting('ent.f7') = 'false'
  and not exists (select 1 from public.auditoria a where a.acao = 'segundo_fator_cadastrado' and a.registro_id = :'nova'),
  current_setting('ent.f7'));

-- ---------------------------------------------------------------------
-- ENT04: o teto do dia na trilha, conferido pelo banco (PEND-226). A Prova
-- 37 tira a conferência da chave cheia e exige que falhe exatamente ENT04a.
-- ---------------------------------------------------------------------
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'quase' from generate_series(1, 49);
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'presa' from generate_series(1, 50);
insert into public.eventos_limite (chave) values ('segundo_fator:' || :'presa');
select teste.como(:'quase', 'aal1');
set role authenticated;
select set_config('ent.t1', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select teste.como(:'presa', 'aal1');
set role authenticated;
select set_config('ent.t2', public.registrar_teto_do_segundo_fator('e1900000-0000-0000-0000-0000000000bb')::text, false);
reset role;
select teste.como(:'presa', 'aal1');
set role authenticated;
select set_config('ent.t3', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ENT04a com 49 tentativas no dia: não grava nem avisa',
  current_setting('ent.t1') = 'false'
  and not exists (select 1 from public.auditoria a where a.acao = 'segundo_fator_bloqueado' and a.registro_id = :'quase')
  and not exists (select 1 from public.notificacoes_app n where n.destinatario_id = :'quase'),
  current_setting('ent.t1'));
select teste.ok('ENT04b com a chave do dia cheia: grava a trilha uma vez por bloqueio',
  current_setting('ent.t2') = 'true' and current_setting('ent.t3') = 'false'
  and (select count(*) = 1 and bool_and(a.ator_id = :'presa'::uuid and a.ip is null and (a.depois ->> 'tentativas')::int = 50
                                         and a.id_correlacao = 'e1900000-0000-0000-0000-0000000000bb'::uuid)
         from public.auditoria a where a.acao = 'segundo_fator_bloqueado' and a.registro_id = :'presa'),
  current_setting('ent.t2') || current_setting('ent.t3'));
select teste.ok('ENT04c a pessoa recebe o aviso de segurança no app e por e-mail',
  (select count(*) from public.notificacoes_app where destinatario_id = :'presa' and titulo = 'Verificação em duas etapas bloqueada hoje') = 1
  and (select count(*) from public.fila_envios where destinatario_id = :'presa' and tipo_evento = 'conta.seguranca') = 1);
set role anon;
select teste.erro('ENT04d anon não executa', 'select public.registrar_teto_do_segundo_fator()', '42501');
reset role;

-- ---------------------------------------------------------------------
-- ENT05: o desbloqueio só pelo administrador em aal2 (PEND-226). A Prova 38
-- tira a guarda e exige que falhem exatamente ENT05a a ENT05c. Desde a
-- 0.20.0 (spec 0021), quem ataca vem reautenticado (o fator estabelecido, a
-- sessão viva e o totp de agora): a reautenticação vem depois da guarda e
-- não pode segurar o ataque no lugar dela. A ENT05b vem em aal1, sem fator
-- na sessão: sem a guarda, recusa com 28R01 e continua falhando.
-- ---------------------------------------------------------------------
select teste.como_reautenticado(:'quase');
set role authenticated;
select teste.erro('ENT05a quem não é administrador não desbloqueia',
  format('select public.desbloquear_segundo_fator_usuario(%L)', :'presa'), '42501');
reset role;
select teste.como_reautenticado(:'admx', 'aal1');
set role authenticated;
select teste.erro('ENT05b administrador sem o segundo fator não desbloqueia',
  format('select public.desbloquear_segundo_fator_usuario(%L)', :'presa'), '42501');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ENT05c as tentativas da pessoa continuam depois das recusas',
  (select count(*) from public.eventos_limite where chave in ('segundo_fator:' || :'presa', 'segundo_fator_dia:' || :'presa')) = 51);
select teste.como_reautenticado(:'admx');
set role authenticated;
select teste.erro('ENT05d a própria conta não se desbloqueia',
  format('select public.desbloquear_segundo_fator_usuario(%L)', :'admx'), '42501');
select set_config('ent.d1', public.desbloquear_segundo_fator_usuario(:'presa', 'e1900000-0000-0000-0000-0000000000cc') ->> 'id', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ENT05e o administrador em aal2 apaga as duas chaves e grava a trilha',
  current_setting('ent.d1') = :'presa'
  and not exists (select 1 from public.eventos_limite where chave in ('segundo_fator:' || :'presa', 'segundo_fator_dia:' || :'presa'))
  and exists (select 1 from public.auditoria a where a.acao = 'segundo_fator_desbloqueado_pelo_administrador'
                and a.registro_id = :'presa' and a.ator_id = :'admx'::uuid
                and a.id_correlacao = 'e1900000-0000-0000-0000-0000000000cc'::uuid),
  current_setting('ent.d1'));
-- ENT06a e ENT06b: o e-mail do bloqueio (ENT04c, pendente, há menos de 10
-- minutos) não suprime o do desbloqueio, que não fala de papéis.
-- Desde a 0.20.3 (PEND-296), o e-mail do bloqueio leva
-- detalhes.aviso = 'segundo_fator_bloqueado'; antes, nenhum.
select teste.ok('ENT06a o desbloqueio pelo administrador avisa no app e por e-mail, logo depois do e-mail do bloqueio',
  exists (select 1 from public.notificacoes_app n
           where n.destinatario_id = :'presa' and n.titulo = 'Verificação em duas etapas desbloqueada')
  and exists (select 1 from public.fila_envios f
               where f.destinatario_id = :'presa' and f.canal = 'email' and f.tipo_evento = 'conta.seguranca'
                 and f.detalhes ->> 'aviso' = 'segundo_fator_desbloqueado' and f.estado = 'pendente')
  and exists (select 1 from public.fila_envios f
               where f.destinatario_id = :'presa' and f.tipo_evento = 'conta.seguranca' and f.estado = 'pendente'
                 and coalesce(f.detalhes ->> 'aviso', 'segundo_fator_bloqueado') = 'segundo_fator_bloqueado'
                 and f.criado_em > now() - interval '10 minutes'));
select teste.ok('ENT06b o aviso do desbloqueio não cita mudanças nos papéis',
  (select count(*) > 0 and bool_and(f.corpo not ilike '%papéis%' and f.assunto not ilike '%papéis%')
     from public.fila_envios f
    where f.destinatario_id = :'presa' and f.detalhes ->> 'aviso' = 'segundo_fator_desbloqueado')
  and (select count(*) > 0 and bool_and(n.texto not ilike '%papéis%')
         from public.notificacoes_app n
        where n.destinatario_id = :'presa' and n.titulo = 'Verificação em duas etapas desbloqueada'));
-- Depois do desbloqueio, um bloqueio novo volta à trilha.
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'presa' from generate_series(1, 50);
select teste.como(:'presa', 'aal1');
set role authenticated;
select set_config('ent.t4', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ENT05f depois do desbloqueio, o bloqueio seguinte grava de novo',
  current_setting('ent.t4') = 'true'
  and (select count(*) from public.auditoria a where a.acao = 'segundo_fator_bloqueado' and a.registro_id = :'presa') = 2,
  current_setting('ent.t4'));
-- ENT06c: outro desbloqueio nos mesmos 10 minutos: o aviso no app sai de
-- novo, e o e-mail nasce suprimido (o teto próprio, R0017-12).
select teste.como_reautenticado(:'admx');
set role authenticated;
select set_config('ent.d2', public.desbloquear_segundo_fator_usuario(:'presa') ->> 'id', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ENT06c o segundo desbloqueio em 10 minutos: aviso no app, e-mail suprimido na janela',
  current_setting('ent.d2') = :'presa'
  and (select count(*) >= 2 from public.notificacoes_app n
        where n.destinatario_id = :'presa' and n.titulo = 'Verificação em duas etapas desbloqueada')
  and (select count(*) = 1 from public.fila_envios f
        where f.destinatario_id = :'presa' and f.detalhes ->> 'aviso' = 'segundo_fator_desbloqueado' and f.estado = 'pendente')
  and exists (select 1 from public.fila_envios f
               where f.destinatario_id = :'presa' and f.detalhes ->> 'aviso' = 'segundo_fator_desbloqueado'
                 and f.estado = 'suprimida' and f.motivo_supressao = 'seguranca_na_janela'),
  current_setting('ent.d2'));
set role anon;
select teste.erro('ENT05g anon não executa', format('select public.desbloquear_segundo_fator_usuario(%L)', :'presa'), '42501');
reset role;
\endif
