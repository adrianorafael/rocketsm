-- =====================================================================
-- Spec 0020: provisionamento do primeiro administrador e espelho da
-- demonstração (PRV01 em diante). Migração 20261219100000: as funções que
-- scripts/seed.ts chama pela conexão do operador. Roda depois de
-- entrada.sql e antes de saida.sql, só no modo de migrações e só se a
-- migração existe. Fixtures próprias, com o prefixo c2000000 nos UUIDs; os
-- e-mails saem de teste.em (sem arroba literal no arquivo).
--
-- Os administradores dos arquivos anteriores são guardados e tirados no
-- começo (com session_replication_role = replica, que desliga os gatilhos
-- do último administrador e da trilha só nessa arrumação) e devolvidos no
-- fim, com o bootstrap e o espelho da demonstração como estavam
-- (configuracao.sql depende dos dois, CFG12).
--
-- Os ataques que, se passassem, mudariam o estado das verificações
-- seguintes vão num bloco que desfaz (MUD13): com a guarda sabotada pelas
-- Provas 39 a 42, só a verificação do ataque falha.
--
-- 0.20.3: PRV09i (o texto fixo do aviso do desbloqueio pelo operador,
-- PEND-296; Provas 47, 48 e 64).
-- 0.19.2: PRV09h (o aviso do desbloqueio pelo operador com texto e janela
-- próprios, 20261219100500, Prova 48) e PRV11 (dois seeds ao mesmo tempo
-- por duas conexões de verdade, pelo dblink, como o LIM14 e o ENT02;
-- Provas 40 e 49).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set seed    'c2000000-0000-0000-0000-000000000001'
\set comum   'c2000000-0000-0000-0000-000000000002'
\set senha   'c2000000-0000-0000-0000-000000000003'
\set seed2   'c2000000-0000-0000-0000-000000000004'
\set manual  'c2000000-0000-0000-0000-000000000005'
\set comseed 'c2000000-0000-0000-0000-000000000006'
\set forjada 'c2000000-0000-0000-0000-000000000007'
\set semconvite 'c2000000-0000-0000-0000-000000000008'
\set entrou  'c2000000-0000-0000-0000-000000000009'
\set semmarca 'c2000000-0000-0000-0000-00000000000a'
\set corrida1 'c2000000-0000-0000-0000-00000000000b'
\set corrida2 'c2000000-0000-0000-0000-00000000000c'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('prv.bootstrap', coalesce((select bootstrap_concluido_em::text from public.instalacao), ''), false);
select set_config('prv.demo', (select permite_demo::text from public.instalacao), false);

create temp table prv_administradores as
  select usuario_id, concedido_por, concedido_em from public.papeis_usuario where papel = 'administrador';
set session_replication_role = replica;
delete from public.papeis_usuario where papel = 'administrador';
set session_replication_role = origin;
update public.instalacao set bootstrap_concluido_em = null, permite_demo = true;

create function pg_temp.pelo_link(p_uid text, p_metodo text, p_idade integer) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1',
    'amr', json_build_array(json_build_object('method', p_metodo,
      'timestamp', extract(epoch from now())::bigint - p_idade)))::text, false);
$f$;

-- ---------------------------------------------------------------------
-- Fixtures: a conta que o seed criou (a marca do servidor em
-- raw_app_meta_data, o metadado de usuário, convidada, sem senha e sem
-- entrada; 0.19.1, R0020-01), uma conta comum, uma do seed com senha, uma
-- segunda do seed, uma com perfil manual e uma do seed com perfil de
-- convite. Mais quatro que diferem da conta do seed num fato só: a forjada
-- pelo cadastro aberto (só o metadado de usuário e sem senha, o que o
-- signInWithOtp grava), a sem convite, a que já entrou e a sem a marca do
-- servidor.
-- ---------------------------------------------------------------------
insert into auth.users (id, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, invited_at, last_sign_in_at)
values (:'seed', upper(teste.em('prv01')), '', '{"provider": "email", "feedsm_origem": "seed"}', '{"nome": "Ana", "feedsm_origem": "seed"}', now(), null),
       (:'comum', teste.em('prv02'), null, '{"provider": "email"}', '{"nome": "Comum"}', null, null),
       (:'senha', teste.em('prv03'), 'hash-prv03', '{"feedsm_origem": "seed"}', '{"feedsm_origem": "seed"}', now(), null), -- scan-secrets:allow (fixture fictícia)
       (:'seed2', teste.em('prv04'), null, '{"feedsm_origem": "seed"}', '{"feedsm_origem": "seed"}', now(), null),
       (:'manual', teste.em('prv05'), '', '{}', '{}', null, null),
       (:'comseed', teste.em('prv06'), '', '{"feedsm_origem": "seed"}', '{"feedsm_origem": "seed"}', now(), null),
       (:'forjada', teste.em('prv07'), null, '{"provider": "email"}', '{"feedsm_origem": "seed"}', null, null),
       (:'semconvite', teste.em('prv08'), '', '{"feedsm_origem": "seed"}', '{"feedsm_origem": "seed"}', null, null),
       (:'entrou', teste.em('prv09'), '', '{"feedsm_origem": "seed"}', '{"feedsm_origem": "seed"}', now(), now()),
       (:'semmarca', teste.em('prv10'), '', '{"provider": "email"}', '{"feedsm_origem": "seed"}', now(), null),
       (:'corrida1', teste.em('prv11'), '', '{"provider": "email", "feedsm_origem": "seed"}', '{"feedsm_origem": "seed"}', now(), null),
       (:'corrida2', teste.em('prv12'), '', '{"provider": "email", "feedsm_origem": "seed"}', '{"feedsm_origem": "seed"}', now(), null);
insert into public.perfis (id, nome, email, origem, troca_de_senha_pendente)
values (:'manual', 'Pessoa Manual PRV', teste.em('prv05'), 'manual', false),
       (:'comseed', 'Pessoa Convite PRV', teste.em('prv06'), 'convite', true);

-- ---------------------------------------------------------------------
-- PRV01: o estado lido antes do Auth (RF-H02)
-- ---------------------------------------------------------------------
select teste.ok('PRV01a e-mail sem conta: nada existe, bootstrap aberto, nenhum administrador',
  (select e ->> 'conta_id' is null and e -> 'perfil' = 'null'::jsonb and not (e ->> 'bootstrap_concluido')::boolean
          and (e ->> 'outros_administradores')::int = 0 and (e ->> 'instalacao')::boolean
          and (e ->> 'permite_demo')::boolean
     from privado.estado_do_provisionamento(teste.em('prv99')) e));
select teste.ok('PRV01b conta do seed: reconhecida, sem perfil (e-mail sem diferença de caixa)',
  (select e ->> 'conta_id' = :'seed' and (e ->> 'conta_do_seed')::boolean and e -> 'perfil' = 'null'::jsonb
     from privado.estado_do_provisionamento(' ' || teste.em('PRV01') || ' ') e));
select teste.ok('PRV01c conta comum e conta com senha: não são do seed',
  (select not (e ->> 'conta_do_seed')::boolean from privado.estado_do_provisionamento(teste.em('prv02')) e)
  and (select not (e ->> 'conta_do_seed')::boolean from privado.estado_do_provisionamento(teste.em('prv03')) e));
select teste.ok('PRV01e conta forjada pelo cadastro aberto (metadado de usuário, sem senha): não é do seed',
  (select e ->> 'conta_id' = :'forjada' and not (e ->> 'conta_do_seed')::boolean
     from privado.estado_do_provisionamento(teste.em('prv07')) e));
select teste.ok('PRV01d perfil existente aparece com a origem',
  (select e -> 'perfil' ->> 'origem' = 'manual' and not (e -> 'perfil' ->> 'administrador')::boolean
     from privado.estado_do_provisionamento(teste.em('prv05')) e));

-- ---------------------------------------------------------------------
-- PRV02: o seed nunca promove conta que não criou (RN-549). A Prova 39
-- tira a conferência da conta do seed e exige que falhem exatamente
-- PRV02a, PRV02b e PRV02h a PRV02k; a Prova 42 tira a recusa do perfil
-- existente e exige PRV02d (sem ela, a conta do seed com perfil de convite
-- chega ao insert). A Prova 44 volta à regra da 0.19.0 (só o metadado de
-- usuário e a senha vazia) e exige PRV01e e PRV02h a PRV02k.
-- ---------------------------------------------------------------------
select teste.erro('PRV02a conta comum sem perfil: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000002', 'Comum'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02b conta com senha, mesmo com o metadado: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000003', 'Senha'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02h conta forjada pelo cadastro aberto (metadado de usuário, sem senha): recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000007', 'Forjada'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02i conta com a marca do seed sem convite: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000008', 'Sem convite'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02j conta do seed que já entrou: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000009', 'Entrou'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02k convidada com o metadado de usuário e sem a marca do servidor: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-00000000000a', 'Sem marca'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02c conta com perfil manual: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000005', 'Manual'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02d perfil de convite com o metadado do seed: recusado',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000006', 'Convite'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02e conta inexistente: recusada',
  $q$select privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-0000000000ff', 'Ninguém')$q$, '42501');
select teste.erro('PRV02f nome vazio: recusado',
  $q$select privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000001', '  ')$q$, '22023');
select teste.ok('PRV02g nenhuma recusa deixou perfil nem papel',
  (select count(*) = 0 from public.perfis where id in (:'comum', :'senha', :'seed', :'forjada', :'semconvite', :'entrou', :'semmarca'))
  and (select count(*) = 0 from public.papeis_usuario where usuario_id in (:'comum', :'senha', :'seed', :'manual', :'comseed',
                                                                         :'forjada', :'semconvite', :'entrou', :'semmarca')));

-- ---------------------------------------------------------------------
-- PRV10: fora de READ COMMITTED, a trava da instalação não põe dois seeds
-- em série (R0020-06): a função recusa antes dela. Aqui a conta é válida e
-- a instalação está livre, então, sem a guarda, a chamada criaria o
-- administrador. A Prova 45 remove 20261219100300 e exige PRV10a e PRV10b.
-- O resultado só fica em teste.r com commit.
-- ---------------------------------------------------------------------
begin transaction isolation level repeatable read;
select teste.erro('PRV10a REPEATABLE READ: recusado antes de criar',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000004', 'RR'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '25000');
commit;
begin transaction isolation level serializable;
select teste.erro('PRV10b SERIALIZABLE: recusado antes de criar',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000004', 'SR'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '25000');
commit;

-- ---------------------------------------------------------------------
-- PRV03: a conta do seed vira o primeiro administrador (RF-H04)
-- ---------------------------------------------------------------------
select set_config('prv.cria', privado.provisionar_primeiro_administrador(:'seed', '  Ana Primeira  '), false);
select teste.ok('PRV03a criado: perfil seed pendente com o e-mail do Auth e o papel administrador',
  current_setting('prv.cria') = 'criado'
  and (select origem = 'seed' and troca_de_senha_pendente and ativo and nome = 'Ana Primeira' and email = teste.em('prv01')
         from public.perfis where id = :'seed')
  and exists (select 1 from public.papeis_usuario where usuario_id = :'seed' and papel = 'administrador'),
  current_setting('prv.cria'));
select teste.ok('PRV03b a trilha registra o perfil e o papel como sistema',
  (select count(*) = 2 and bool_and(ator_tipo = 'sistema' and ator_id is null and operacao = 'INSERT')
     from public.auditoria where tabela in ('perfis', 'papeis_usuario') and registro_id in (:'seed', :'seed' || ':administrador')));
select set_config('prv.de_novo', privado.provisionar_primeiro_administrador(:'seed', 'Outro Nome'), false);
select teste.ok('PRV03c segunda chamada: ja_existia, nada muda',
  current_setting('prv.de_novo') = 'ja_existia'
  and (select nome = 'Ana Primeira' from public.perfis where id = :'seed')
  and (select count(*) = 2 from public.auditoria where tabela in ('perfis', 'papeis_usuario') and registro_id in (:'seed', :'seed' || ':administrador')),
  current_setting('prv.de_novo'));
select teste.ok('PRV03d o estado mostra o perfil do seed pendente e administrador',
  (select e -> 'perfil' ->> 'origem' = 'seed' and (e -> 'perfil' ->> 'pendente')::boolean
          and (e -> 'perfil' ->> 'administrador')::boolean and (e ->> 'outros_administradores')::int = 0
     from privado.estado_do_provisionamento(teste.em('prv01')) e));

-- ---------------------------------------------------------------------
-- PRV04: uma segunda conta do seed com outro e-mail é recusada enquanto há
-- administrador. A Prova 40 tira a recusa e exige PRV04a.
-- ---------------------------------------------------------------------
select teste.erro('PRV04a segunda conta do seed com administrador ativo: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000004', 'Segunda'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.ok('PRV04b o estado da segunda mostra o outro administrador',
  (select (e ->> 'outros_administradores')::int = 1 from privado.estado_do_provisionamento(teste.em('prv04')) e));

-- ---------------------------------------------------------------------
-- PRV05: nada disso é alcançável pela sessão nem pela Data API
-- ---------------------------------------------------------------------
select teste.ok('PRV05a nenhuma execução para anon, authenticated nem service_role',
  (select bool_and(not has_function_privilege(r, f, 'execute'))
     from unnest(array['anon', 'authenticated', 'service_role']) r,
          unnest(array['privado.estado_do_provisionamento(text)', 'privado.provisionar_primeiro_administrador(uuid, text)',
                       'privado.sincronizar_permite_demo(boolean)', 'privado.conta_criada_pelo_seed(uuid)',
                       'privado.outros_administradores(uuid)']) f));
-- PRV12 (PEND-289, R0020-21): o schema privado dá USAGE a anon e
-- authenticated, então o EXECUTE decide se a sessão chama uma função
-- security definer dele (20261205120600 já tira o EXECUTE padrão de public;
-- cada migração ainda revoga explicitamente). Por OID: a Prova 47 e a 48
-- removem a migração da função, e o nome levantaria erro. A de
-- privado.avisar_seguranca_por_tipo é a AVS05b. A Prova 69 troca o revoke da
-- 20261219100500 por um grant explícito, que estas verificações pegam.
select teste.ok('PRV12a privado.avisar_desbloqueio_do_segundo_fator existe e não é executável por anon, authenticated nem service_role',
  (select count(*) = 1 and bool_and(not has_function_privilege('anon', p.oid, 'execute')
                                   and not has_function_privilege('authenticated', p.oid, 'execute')
                                   and not has_function_privilege('service_role', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'privado' and p.proname = 'avisar_desbloqueio_do_segundo_fator'));
select teste.ok('PRV12b nenhuma função privado.avisar% executável por anon, authenticated nem service_role',
  (select count(*) > 0 and bool_and(not has_function_privilege(r, p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
          unnest(array['anon', 'authenticated', 'service_role']) r
    where n.nspname = 'privado' and p.proname like 'avisar%'));
select teste.ok('PRV12c nada de privado executável por anon ou service_role fora da lista fechada',
  (select count(*) > 0 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'privado')
  and not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
                  unnest(array['anon', 'service_role']) r
     where n.nspname = 'privado' and has_function_privilege(r, p.oid, 'execute')
       and (r, p.proname) not in (('anon', 'item_vitrine_anonima'), ('anon', 'artigo_vitrine_anonima'), ('anon', 'termo_de_busca'),
                                  ('anon', 'consulta_de_prefixo'), ('anon', 'situacao_artigo_no_portal'),
                                  ('service_role', 'id_correlacao_atual'), ('service_role', 'estado_terminal'))),
  (select string_agg(r || ':' || p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
          unnest(array['anon', 'service_role']) r
    where n.nspname = 'privado' and has_function_privilege(r, p.oid, 'execute')));
set role authenticated;
select teste.como(:'seed', 'aal1');
select teste.erro('PRV05b a sessão não cria administrador',
  $q$select privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000004', 'Sessão')$q$, '42501');
select teste.erro('PRV05c a sessão não grava o espelho', 'select privado.sincronizar_permite_demo(false)', '42501');
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- PRV06: o espelho de FEEDSM_PERMITE_DEMO (PEND-096)
-- ---------------------------------------------------------------------
select set_config('prv.demo1', privado.sincronizar_permite_demo(false)::text, false);
select set_config('prv.demo2', privado.sincronizar_permite_demo(false)::text, false);
select teste.ok('PRV06a grava false e a segunda chamada não muda nada',
  current_setting('prv.demo1') = 'true' and current_setting('prv.demo2') = 'false'
  and (select not permite_demo from public.instalacao));
select teste.ok('PRV06b a trilha da instalação registra a mudança como sistema',
  exists (select 1 from public.auditoria where tabela = 'instalacao' and ator_tipo = 'sistema' and operacao = 'UPDATE'
             and (antes ->> 'permite_demo')::boolean and not (depois ->> 'permite_demo')::boolean));
select teste.erro('PRV06c valor nulo recusado', 'select privado.sincronizar_permite_demo(null)', '22004');

-- ---------------------------------------------------------------------
-- PRV07: o caminho inteiro do primeiro acesso (ADR 0019): a conta do seed
-- lê o convite como primeira administradora, aceita a política, define a
-- senha e conclui o bootstrap; depois, o seed recusa outro administrador.
-- ---------------------------------------------------------------------
select pg_temp.pelo_link(:'seed', 'invite', 10);
set role authenticated;
select teste.ok('PRV07a a TELA-006: primeira administradora pelo link do seed',
  (select count(*) = 1 and bool_and(primeiro_administrador and convidado_por is null) from public.ler_meu_convite()));
select set_config('prv.aceite', public.registrar_aceite_da_politica()::text, false);
reset role;
update auth.users set encrypted_password = 'hash-prv01-definida' where id = :'seed'; -- scan-secrets:allow (fixture fictícia)
select pg_temp.pelo_link(:'seed', 'invite', 20);
set role authenticated;
select set_config('prv.senha', public.concluir_definicao_de_senha('convite')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('PRV07b aceite, senha e bootstrap concluído',
  current_setting('prv.aceite') = 'true' and current_setting('prv.senha') = 'true'
  and (select bootstrap_concluido_em is not null from public.instalacao)
  and (select not troca_de_senha_pendente from public.perfis where id = :'seed'),
  current_setting('prv.senha'));
select teste.erro('PRV07c depois do bootstrap, o seed recusa outra conta do seed',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000004', 'Depois'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.ok('PRV07d o estado mostra o bootstrap concluído',
  (select (e ->> 'bootstrap_concluido')::boolean from privado.estado_do_provisionamento(teste.em('prv01')) e));

-- ---------------------------------------------------------------------
-- PRV08: o bootstrap concluído recusa sozinho, mesmo sem administrador
-- ativo (instalação que perdeu todos). A Prova 41 tira a recusa e exige
-- PRV08a.
-- ---------------------------------------------------------------------
set session_replication_role = replica;
delete from public.papeis_usuario where usuario_id = :'seed';
set session_replication_role = origin;
select teste.erro('PRV08a bootstrap concluído e nenhum administrador: recusado',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000004', 'Recuperar'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');

-- ---------------------------------------------------------------------
-- PRV09: o desbloqueio do segundo fator pelo operador quando a pessoa é o
-- único administrador ativo (PEND-150, migração 20261219100100; aviso da
-- 0.19.1 em 20261219100400). A Prova 43 tira a recusa com outro
-- administrador e exige PRV09b; a Prova 46 tira a recusa de quem não é
-- administrador ativo e exige PRV09c; a Prova 47 remove o aviso e exige
-- PRV09g. Só roda quando a função existe e quando
-- privado.avisar_seguranca_da_conta existe (as Provas 25 e 30 removem a
-- migração dela, e a função do operador a chama).
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'privado' and p.proname = 'desbloquear_segundo_fator_pelo_operador')
   and to_regprocedure('privado.avisar_seguranca_da_conta(uuid, uuid[], text, text)') is not null as prv_tem_operador \gset
\if :prv_tem_operador
set session_replication_role = replica;
insert into public.papeis_usuario (usuario_id, papel) values (:'seed', 'administrador') on conflict do nothing;
set session_replication_role = origin;
insert into public.eventos_limite (chave)
select 'segundo_fator_dia:' || :'seed' from generate_series(1, 3)
union all select 'segundo_fator:' || :'seed';

select teste.erro('PRV09a referência vazia: recusada',
  $q$select privado.desbloquear_segundo_fator_pelo_operador('c2000000-0000-0000-0000-000000000001', '  ')$q$, '22023');

-- Outro administrador ativo: o caminho é o RB-15, nunca o operador.
set session_replication_role = replica;
insert into public.papeis_usuario (usuario_id, papel) values (:'manual', 'administrador') on conflict do nothing;
set session_replication_role = origin;
select teste.erro('PRV09b com outro administrador ativo: recusado',
  $q$do $x$ begin perform privado.desbloquear_segundo_fator_pelo_operador('c2000000-0000-0000-0000-000000000001', 'CH-0001'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
set session_replication_role = replica;
delete from public.papeis_usuario where usuario_id = :'manual';
set session_replication_role = origin;

-- Sem nenhum administrador ativo, só a guarda de administrador ativo
-- recusa quem não é (antes da 0.19.1, a recusa com outro administrador
-- recusava junto e a verificação passava sem ela, R0020-12).
set session_replication_role = replica;
delete from public.papeis_usuario where usuario_id = :'seed' and papel = 'administrador';
set session_replication_role = origin;
select teste.erro('PRV09c pessoa que não é administradora, sem nenhum administrador ativo: recusada (RB-15)',
  $q$do $x$ begin perform privado.desbloquear_segundo_fator_pelo_operador('c2000000-0000-0000-0000-000000000005', 'CH-0001'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
set session_replication_role = replica;
insert into public.papeis_usuario (usuario_id, papel) values (:'seed', 'administrador') on conflict do nothing;
set session_replication_role = origin;
select teste.ok('PRV09d as recusas não apagaram nenhuma tentativa',
  (select count(*) from public.eventos_limite where chave in ('segundo_fator:' || :'seed', 'segundo_fator_dia:' || :'seed')) = 4);

-- O e-mail do bloqueio do dia, que chega minutos antes do desbloqueio (o
-- que public.registrar_teto_do_segundo_fator manda): não pode suprimir o
-- aviso do desbloqueio (PEND-252, PRV09h).
select privado.avisar_seguranca_da_conta(:'seed', array[:'seed']::uuid[],
  'Verificação em duas etapas bloqueada hoje', 'Bloqueio do dia, na fixture.');
-- PRV09i (0.20.3, PEND-296): o modelo aviso_conta_email neutralizado
-- durante o desbloqueio; o e-mail sai com o texto fixo mesmo assim.
select set_config('prv.modelo', coalesce((select jsonb_build_object('assunto', assunto, 'corpo', corpo)::text
                                            from public.modelos_mensagem where codigo = 'aviso_conta_email'), ''), false);
update public.modelos_mensagem set assunto = 'FeedSM', corpo = 'Mensagem automática do FeedSM.' where codigo = 'aviso_conta_email';
select set_config('prv.desbloqueio',
  privado.desbloquear_segundo_fator_pelo_operador(:'seed', ' CH-0001 ')::text, false);
update public.modelos_mensagem set assunto = current_setting('prv.modelo')::jsonb ->> 'assunto',
                                   corpo = current_setting('prv.modelo')::jsonb ->> 'corpo'
 where codigo = 'aviso_conta_email' and current_setting('prv.modelo') <> '';
select teste.ok('PRV09e único administrador: as duas chaves zeradas e a trilha como sistema com a referência',
  (current_setting('prv.desbloqueio')::jsonb ->> 'tentativas_removidas')::integer = 4
  and not exists (select 1 from public.eventos_limite where chave in ('segundo_fator:' || :'seed', 'segundo_fator_dia:' || :'seed'))
  and exists (select 1 from public.auditoria a
               where a.acao = 'segundo_fator_desbloqueado_pelo_operador' and a.registro_id = :'seed'
                 and a.ator_tipo = 'sistema' and a.ator_id is null
                 and a.depois ->> 'referencia' = 'CH-0001'));
select teste.ok('PRV09g a pessoa desbloqueada recebe o aviso de segurança no app e por e-mail',
  exists (select 1 from public.notificacoes_app n
           where n.destinatario_id = :'seed' and n.titulo = 'Verificação em duas etapas desbloqueada')
  and exists (select 1 from public.fila_envios f
               where f.tipo_evento = 'conta.seguranca' and f.canal = 'email' and f.destinatario_id = :'seed'
                 and f.detalhes ->> 'pessoa_afetada' = :'seed'));
select teste.ok('PRV09h o e-mail do desbloqueio pelo operador sai logo depois do e-mail do bloqueio, sem a frase dos papéis',
  exists (select 1 from public.fila_envios f
           where f.destinatario_id = :'seed' and f.tipo_evento = 'conta.seguranca' and f.estado = 'pendente'
             and f.detalhes ->> 'aviso' is null and f.criado_em > now() - interval '10 minutes')
  and (select count(*) = 1 and bool_and(f.estado = 'pendente' and f.corpo not ilike '%papéis%')
         from public.fila_envios f
        where f.destinatario_id = :'seed' and f.detalhes ->> 'aviso' = 'segundo_fator_desbloqueado'));
select teste.ok('PRV09i o e-mail do desbloqueio pelo operador sai com o texto fixo, com o modelo neutralizado',
  (select count(*) > 0 and bool_and(f.assunto = 'Verificação em duas etapas desbloqueada'
                                     and f.corpo like 'O bloqueio da verificação em duas etapas da sua conta foi retirado pelo suporte do FeedSM%')
     from public.fila_envios f
    where f.destinatario_id = :'seed' and f.detalhes ->> 'aviso' = 'segundo_fator_desbloqueado'));
select teste.ok('PRV09f nenhuma execução para anon, authenticated nem service_role',
  not has_function_privilege('anon', 'privado.desbloquear_segundo_fator_pelo_operador(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'privado.desbloquear_segundo_fator_pelo_operador(uuid, text)', 'execute')
  and not has_function_privilege('service_role', 'privado.desbloquear_segundo_fator_pelo_operador(uuid, text)', 'execute'));
\endif

-- ---------------------------------------------------------------------
-- PRV11: dois seeds ao mesmo tempo, por duas conexões de verdade (PEND-254).
-- A conexão 1 cria o administrador e segura a trava da linha da instalação
-- sem confirmar; a 2 chama com outra conta do seed, espera a trava, vê o
-- administrador confirmado e é recusada (42501). lock_timeout nas duas: a
-- trava que nunca soltasse falharia a verificação em vez de travar o
-- ensaio. Sem pg_sleep (PEND-264): o ensaio guarda o pid da 2 e espera,
-- por até 5 s, que pg_stat_activity a mostre em espera de trava
-- (wait_event_type = 'Lock'), com pg_stat_clear_snapshot a cada volta (a
-- leitura de pg_stat_activity é fixada na transação); a PRV11a exige que a
-- espera tenha sido vista. A Prova 49 tira o `for update` da instalação das
-- duas cópias da função (a 2 não espera e as duas viram administradoras); a
-- Prova 40 tira a recusa com outro administrador (a 2 espera e cria a
-- segunda).
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
set session_replication_role = replica;
delete from public.papeis_usuario where papel = 'administrador';
set session_replication_role = origin;
update public.instalacao set bootstrap_concluido_em = null;
create extension if not exists dblink;
select set_config('prv.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect('prv_c1', current_setting('prv.conexao'));
select dblink_connect('prv_c2', current_setting('prv.conexao'));
select dblink_exec('prv_c1', 'set lock_timeout = ''10s''');
select dblink_exec('prv_c2', 'set lock_timeout = ''10s''');
select set_config('prv.pid_c2', (select pid::text from dblink('prv_c2', 'select pg_backend_pid()') as t (pid int)), false);
select dblink_exec('prv_c1', 'begin');
select set_config('prv.c1', (select r from dblink('prv_c1',
  $q$select privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-00000000000b', 'Corrida Um')$q$) as t (r text)), false);
select dblink_send_query('prv_c2',
  $q$select privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-00000000000c', 'Corrida Dois')$q$);
create function pg_temp.esperou_trava(p_pid int) returns boolean language plpgsql as $$
declare
  v_ate timestamptz := clock_timestamp() + interval '5 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    if exists (select 1 from pg_stat_activity a where a.pid = p_pid and a.wait_event_type = 'Lock') then
      return true;
    end if;
    -- A 2 terminou sem esperar (sem a trava, Prova 49) ou o teto passou.
    if dblink_is_busy('prv_c2') = 0 or clock_timestamp() > v_ate then
      return false;
    end if;
    perform pg_sleep(0.01);
  end loop;
end;
$$;
select set_config('prv.esperou', pg_temp.esperou_trava(current_setting('prv.pid_c2')::int)::text, false);
select dblink_exec('prv_c1', 'commit');
create function pg_temp.resultado_prv(p_conexao text) returns text language plpgsql as $$
declare
  v text;
begin
  select t.r into v from dblink_get_result(p_conexao, false) as t (r text);
  perform 1 from dblink_get_result(p_conexao, false) as t (r text);
  return coalesce(v, '') || '|' || dblink_error_message(p_conexao);
end;
$$;
select set_config('prv.c2', pg_temp.resultado_prv('prv_c2'), false);
select dblink_disconnect('prv_c1');
select dblink_disconnect('prv_c2');
select teste.ok('PRV11a dois seeds simultâneos: a primeira conexão cria, a segunda espera a trava e é recusada',
  current_setting('prv.esperou') = 'true'
  and current_setting('prv.c1') = 'criado'
  and current_setting('prv.c2') like '|%instalação já tem administrador%'
  and (select count(*) from public.papeis_usuario where papel = 'administrador'
          and usuario_id in (:'corrida1', :'corrida2')) = 1,
  'espera vista ' || current_setting('prv.esperou') || ' / ' || current_setting('prv.c1') || ' / ' || current_setting('prv.c2'));
select teste.ok('PRV11b o perdedor da corrida não ganhou perfil nem papel',
  not exists (select 1 from public.perfis where id = :'corrida2')
  and not exists (select 1 from public.papeis_usuario where usuario_id = :'corrida2'));

-- ---------------------------------------------------------------------
-- Devolve a instalação como estava.
-- ---------------------------------------------------------------------
set session_replication_role = replica;
delete from public.papeis_usuario where usuario_id in (:'seed', :'seed2', :'comum', :'senha', :'manual', :'comseed',
                                                     :'forjada', :'semconvite', :'entrou', :'semmarca', :'corrida1', :'corrida2');
update public.perfis set ativo = false where id in (:'seed', :'manual', :'comseed', :'corrida1', :'corrida2');
insert into public.papeis_usuario (usuario_id, papel, concedido_por, concedido_em)
select usuario_id, 'administrador', concedido_por, concedido_em from prv_administradores
on conflict do nothing;
set session_replication_role = origin;
update public.instalacao set bootstrap_concluido_em = nullif(current_setting('prv.bootstrap'), '')::timestamptz,
                             permite_demo = current_setting('prv.demo')::boolean;
