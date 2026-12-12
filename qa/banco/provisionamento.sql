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
-- Fixtures: a conta que o seed criou (metadado e sem senha), uma conta
-- comum, uma com metadado e senha, uma segunda do seed, uma com perfil
-- manual e uma com perfil de convite e metadado do seed.
-- ---------------------------------------------------------------------
insert into auth.users (id, email, encrypted_password, raw_user_meta_data)
values (:'seed', upper(teste.em('prv01')), '', '{"nome": "Ana", "feedsm_origem": "seed"}'),
       (:'comum', teste.em('prv02'), null, '{"nome": "Comum"}'),
       (:'senha', teste.em('prv03'), 'hash-prv03', '{"feedsm_origem": "seed"}'), -- scan-secrets:allow (fixture fictícia)
       (:'seed2', teste.em('prv04'), null, '{"feedsm_origem": "seed"}'),
       (:'manual', teste.em('prv05'), '', '{}'),
       (:'comseed', teste.em('prv06'), '', '{"feedsm_origem": "seed"}');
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
select teste.ok('PRV01d perfil existente aparece com a origem',
  (select e -> 'perfil' ->> 'origem' = 'manual' and not (e -> 'perfil' ->> 'administrador')::boolean
     from privado.estado_do_provisionamento(teste.em('prv05')) e));

-- ---------------------------------------------------------------------
-- PRV02: o seed nunca promove conta que não criou (RN-549). A Prova 39
-- tira a conferência da conta do seed e exige que falhem exatamente
-- PRV02a e PRV02b; a Prova 42 tira a recusa do perfil existente e exige
-- PRV02d (sem ela, a conta com perfil e metadado do seed chega ao insert).
-- ---------------------------------------------------------------------
select teste.erro('PRV02a conta comum sem perfil: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000002', 'Comum'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02b conta com senha, mesmo com o metadado: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000003', 'Senha'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02c conta com perfil manual: recusada',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000005', 'Manual'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02d perfil de convite com o metadado do seed: recusado',
  $q$do $x$ begin perform privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000006', 'Convite'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.erro('PRV02e conta inexistente: recusada',
  $q$select privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-0000000000ff', 'Ninguém')$q$, '42501');
select teste.erro('PRV02f nome vazio: recusado',
  $q$select privado.provisionar_primeiro_administrador('c2000000-0000-0000-0000-000000000001', '  ')$q$, '22023');
select teste.ok('PRV02g nenhuma recusa deixou perfil nem papel',
  (select count(*) = 0 from public.perfis where id in (:'comum', :'senha', :'seed'))
  and (select count(*) = 0 from public.papeis_usuario where usuario_id in (:'comum', :'senha', :'seed', :'manual', :'comseed')));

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
-- único administrador ativo (PEND-150, migração 20261219100100). A Prova
-- 43 tira a recusa com outro administrador e exige PRV09b. Só roda quando
-- a função existe.
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'privado' and p.proname = 'desbloquear_segundo_fator_pelo_operador') as prv_tem_operador \gset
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

select teste.erro('PRV09c pessoa que não é administradora: recusada (RB-15)',
  $q$do $x$ begin perform privado.desbloquear_segundo_fator_pelo_operador('c2000000-0000-0000-0000-000000000005', 'CH-0001'); raise exception 'passou' using errcode = 'P0001'; end $x$$q$, '42501');
select teste.ok('PRV09d as recusas não apagaram nenhuma tentativa',
  (select count(*) from public.eventos_limite where chave in ('segundo_fator:' || :'seed', 'segundo_fator_dia:' || :'seed')) = 4);

select set_config('prv.desbloqueio',
  privado.desbloquear_segundo_fator_pelo_operador(:'seed', ' CH-0001 ')::text, false);
select teste.ok('PRV09e único administrador: as duas chaves zeradas e a trilha como sistema com a referência',
  (current_setting('prv.desbloqueio')::jsonb ->> 'tentativas_removidas')::integer = 4
  and not exists (select 1 from public.eventos_limite where chave in ('segundo_fator:' || :'seed', 'segundo_fator_dia:' || :'seed'))
  and exists (select 1 from public.auditoria a
               where a.acao = 'segundo_fator_desbloqueado_pelo_operador' and a.registro_id = :'seed'
                 and a.ator_tipo = 'sistema' and a.ator_id is null
                 and a.depois ->> 'referencia' = 'CH-0001'));
select teste.ok('PRV09f nenhuma execução para anon, authenticated nem service_role',
  not has_function_privilege('anon', 'privado.desbloquear_segundo_fator_pelo_operador(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'privado.desbloquear_segundo_fator_pelo_operador(uuid, text)', 'execute')
  and not has_function_privilege('service_role', 'privado.desbloquear_segundo_fator_pelo_operador(uuid, text)', 'execute'));
\endif

-- ---------------------------------------------------------------------
-- Devolve a instalação como estava.
-- ---------------------------------------------------------------------
set session_replication_role = replica;
delete from public.papeis_usuario where usuario_id in (:'seed', :'seed2', :'comum', :'senha', :'manual', :'comseed');
update public.perfis set ativo = false where id in (:'seed', :'manual', :'comseed');
insert into public.papeis_usuario (usuario_id, papel, concedido_por, concedido_em)
select usuario_id, 'administrador', concedido_por, concedido_em from prv_administradores
on conflict do nothing;
set session_replication_role = origin;
update public.instalacao set bootstrap_concluido_em = nullif(current_setting('prv.bootstrap'), '')::timestamptz,
                             permite_demo = current_setting('prv.demo')::boolean;
