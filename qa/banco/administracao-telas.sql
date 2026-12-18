-- =====================================================================
-- Spec 0021: leituras de acesso da administração, reautenticação recente,
-- relógio do conjunto de fatores e aviso de texto fixo (TAD01 a TAD16,
-- seção 6 da spec). Migrações 20261220100000 a 20261220100400.
--   TAD01 a TAD06: as três leituras novas (guardas, bloqueio, últimos
--     acessos, sessões abertas e contagem por estado).
--   TAD07: paridade com a porta TypeScript (tests/fixtures/
--     reautenticacao-casos.json, CT-D14).
--   TAD08, TAD09 e TAD15: as RPCs da tabela do RF-D20. Cada ataque roda num
--     bloco que desfaz (a regra da MUD13): sem a chamada tirada pela Prova
--     50, sai P0001 e o efeito some, então só a verificação do ataque falha.
--   TAD10 a TAD13: privado.exigir_reautenticacao chamada direto, como dono,
--     com os claims montados (o amr, o fator estabelecido e a sessão viva).
--   TAD14 e TAD16: os gatilhos em auth.mfa_factors e em auth.users, o tique
--     e o aviso de texto fixo. São as únicas fixtures do ensaio que gravam
--     nessas tabelas com os gatilhos; TAD14l, TAD14m e TAD16e abrem
--     conexões pelo dblink, como LIM14 e PRV11, e medem a duração da
--     operação do Auth (R020A-01).
--   TAD17 a TAD19 (0.20.1, revisão docs/09-seguranca/revisao-0.20.0-banco.md):
--     TAD17, a carga inicial da migração 2 rodada de novo sobre fatores que
--     já existem (o bloco vem de :carga_dos_fatores, extraído pelo rodar.sh
--     da pasta de migrações em uso; R020A-02, Prova 63); TAD18, os gatilhos
--     com trava de relação presa por outra conexão (R020A-01, Prova 61);
--     TAD19, o id_evento do aviso igual em fusos diferentes (R020A-05,
--     Prova 62). TAD09p e TAD12j fecham o R020A-03 e o R020A-04.
-- Roda depois de limites-e-regras.sql e antes de configuracao.sql, só no
-- modo de migrações e só se a migração 20261220100100 existe. Fixtures
-- próprias, com o prefixo c2100000 nos UUIDs; os e-mails saem de teste.em.
-- TAD03c e TAD09k só rodam com privado.avisar_seguranca_da_conta presente
-- (as Provas 25 e 30 removem a migração dela, e o desbloqueio a chama).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'c2100000-0000-0000-0000-000000000001'
\set ag     'c2100000-0000-0000-0000-000000000002'
\set aud    'c2100000-0000-0000-0000-000000000003'
\set adm2   'c2100000-0000-0000-0000-000000000004'
\set conv   'c2100000-0000-0000-0000-000000000005'
\set ativo  'c2100000-0000-0000-0000-000000000006'
\set sess   'c2100000-0000-0000-0000-000000000007'
\set alvo8  'c2100000-0000-0000-0000-000000000008'
\set adm9   'c2100000-0000-0000-0000-000000000009'
\set nada   'c2100000-0000-0000-0000-00000000000a'
\set nada2  'c2100000-0000-0000-0000-00000000000b'
\set adma   'c2100000-0000-0000-0000-00000000000c'
\set presa  'c2100000-0000-0000-0000-00000000000d'
\set admdes 'c2100000-0000-0000-0000-00000000000e'
\set agt    'c2100000-0000-0000-0000-00000000000f'
\set agt2   'c2100000-0000-0000-0000-000000000010'
\set adman  'c2100000-0000-0000-0000-000000000011'
\set agan   'c2100000-0000-0000-0000-000000000012'
\set bloq   'c2100000-0000-0000-0000-000000000013'
\set t11a   'c2100000-0000-0000-0000-000000000020'
\set t11b   'c2100000-0000-0000-0000-000000000021'
\set t11c   'c2100000-0000-0000-0000-000000000022'
\set t11d   'c2100000-0000-0000-0000-000000000023'
\set t11e   'c2100000-0000-0000-0000-000000000024'
\set t11g   'c2100000-0000-0000-0000-000000000025'
\set t12    'c2100000-0000-0000-0000-000000000026'
\set t12f   'c2100000-0000-0000-0000-000000000027'
\set t13a   'c2100000-0000-0000-0000-000000000028'
\set t13b   'c2100000-0000-0000-0000-000000000029'
\set t13c   'c2100000-0000-0000-0000-00000000002a'
\set t13d   'c2100000-0000-0000-0000-00000000002b'
\set t14a   'c2100000-0000-0000-0000-000000000030'
\set t14e   'c2100000-0000-0000-0000-000000000031'
\set t14g   'c2100000-0000-0000-0000-000000000032'
\set t14i   'c2100000-0000-0000-0000-000000000033'
\set t14j   'c2100000-0000-0000-0000-000000000034'
\set t14k   'c2100000-0000-0000-0000-000000000035'
\set t14l   'c2100000-0000-0000-0000-000000000036'
\set t14m   'c2100000-0000-0000-0000-000000000037'
\set t14n   'c2100000-0000-0000-0000-000000000038'
\set t15    'c2100000-0000-0000-0000-000000000039'
\set t16a   'c2100000-0000-0000-0000-000000000040'
\set t16b   'c2100000-0000-0000-0000-000000000041'
\set t16c   'c2100000-0000-0000-0000-000000000042'
\set t16d   'c2100000-0000-0000-0000-000000000043'
\set t16e   'c2100000-0000-0000-0000-000000000044'
\set t17a   'c2100000-0000-0000-0000-000000000050'
\set t17b   'c2100000-0000-0000-0000-000000000051'
\set t17c   'c2100000-0000-0000-0000-000000000052'
\set t18a   'c2100000-0000-0000-0000-000000000053'
\set t18b   'c2100000-0000-0000-0000-000000000054'
\set t18c   'c2100000-0000-0000-0000-000000000055'
\set t19    'c2100000-0000-0000-0000-000000000056'

reset role;
select set_config('request.jwt.claims', '', false);

create or replace function teste.em(p text) returns text language sql immutable as $$
  select p || chr(64) || 'exemplo.invalid';
$$;
grant execute on function teste.em(text) to public;
-- Executa e devolve 'ok' ou o sqlstate do erro. Para os ataques, o comando
-- vai num bloco que termina com P0001: o efeito é sempre desfeito.
create or replace function teste.estado(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
grant execute on function teste.estado(text) to public;
create or replace function teste.ataque(p_sql text) returns text language sql as $$
  select teste.estado('do $x$ begin ' || p_sql || '; raise exception ''passou'' using errcode = ''P0001''; end $x$');
$$;
grant execute on function teste.ataque(text) to public;

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
-- As pessoas, sem os gatilhos do Auth: nenhuma grava senha nem fator aqui.
insert into auth.users (id, email)
select u::uuid, teste.em('tad' || right(u, 2))
  from unnest(array[:'adm', :'ag', :'aud', :'adm2', :'conv', :'ativo', :'sess', :'alvo8', :'adm9', :'nada', :'nada2',
                    :'adma', :'presa', :'admdes', :'agt', :'agt2', :'adman', :'agan', :'bloq',
                    :'t11a', :'t11b', :'t11c', :'t11d', :'t11e', :'t11g', :'t12', :'t12f', :'t13a', :'t13b', :'t13c',
                    :'t13d', :'t14a', :'t14e', :'t14g', :'t14i', :'t14j', :'t14k', :'t14l', :'t14m', :'t14n', :'t15',
                    :'t16a', :'t16b', :'t16c', :'t16d', :'t16e']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa TAD ' || right(u, 2), teste.em('tad' || right(u, 2))
  from unnest(array[:'adm', :'ag', :'aud', :'adm2', :'ativo', :'sess', :'alvo8', :'adm9', :'nada', :'nada2',
                    :'adma', :'presa', :'admdes', :'agt', :'agt2', :'adman', :'agan', :'bloq',
                    :'t11a', :'t11b', :'t11c', :'t11d', :'t11e', :'t11g', :'t12', :'t12f', :'t13a', :'t13b', :'t13c',
                    :'t13d', :'t14a', :'t14e', :'t14g', :'t14i', :'t14j', :'t14k', :'t14l', :'t14m', :'t14n', :'t15',
                    :'t16a', :'t16b', :'t16c', :'t16d', :'t16e']) u;
insert into public.perfis (id, nome, email, origem, troca_de_senha_pendente)
values (:'conv', 'Pessoa TAD 05', teste.em('tad05'), 'convite', true);
insert into public.papeis_usuario (usuario_id, papel) values
  (:'adm', 'administrador'), (:'ag', 'agente'), (:'aud', 'auditor'), (:'adm2', 'administrador'),
  (:'ativo', 'agente'), (:'alvo8', 'agente'), (:'adm9', 'administrador'), (:'adma', 'administrador'),
  (:'presa', 'agente'), (:'admdes', 'administrador'), (:'agt', 'agente'), (:'agt2', 'agente'),
  (:'adman', 'administrador'), (:'agan', 'agente'), (:'t14a', 'agente'), (:'t14e', 'administrador'),
  (:'t14j', 'administrador'), (:'t14n', 'administrador'), (:'t15', 'administrador'), (:'t16a', 'agente'),
  (:'t16c', 'administrador');
update public.perfis set ativo = false, desativado_em = now() where id = :'admdes';
update auth.users set last_sign_in_at = now() - interval '3 hours' where id = :'ativo';

-- Funções do dono para montar o estado do Auth à mão (TAD10 a TAD15).
-- Fator gravado sem o gatilho dos fatores.
create function pg_temp.fator(p_uid uuid, p_tipo text, p_status text, p_idade interval) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  perform set_config('session_replication_role', 'replica', false);
  insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, created_at, updated_at)
  values (p_uid, 'fixture', p_tipo, p_status, now() - p_idade, now() - p_idade)
  returning id into v;
  perform set_config('session_replication_role', 'origin', false);
  return v;
end $$;
-- A linha do relógio escrita pela fixture: a impressão de agora (ou a dada)
-- e o mudou_em de p_idade atrás, já avisado.
create function pg_temp.relogio(p_uid uuid, p_idade interval, p_impressao text default null) returns void
language sql as $$
  insert into privado.fatores_conhecidos (usuario_id, impressao, mudou_em, avisado_em)
  values (p_uid, coalesce(p_impressao, privado.impressao_dos_fatores(p_uid)), now() - p_idade, now() - p_idade)
  on conflict (usuario_id) do update
    set impressao = excluded.impressao, mudou_em = excluded.mudou_em, avisado_em = excluded.avisado_em;
$$;
-- Uma sessão do Auth com as linhas de auth.mfa_amr_claims (totp de
-- p_totp segundos atrás; nulo, sem a linha totp).
create function pg_temp.sessao(p_uid uuid, p_fator uuid, p_aal text, p_totp integer,
                               p_not_after timestamptz default null) returns uuid
language plpgsql as $$
declare
  v uuid;
begin
  insert into auth.sessions (user_id, created_at, not_after, aal, factor_id)
  values (p_uid, now() - interval '1 hour', p_not_after, p_aal, p_fator)
  returning id into v;
  insert into auth.mfa_amr_claims (session_id, authentication_method, updated_at)
  values (v, 'password', now() - interval '1 hour'); -- scan-secrets:allow (nome do método do amr)
  if p_totp is not null then
    insert into auth.mfa_amr_claims (session_id, authentication_method, updated_at)
    values (v, 'totp', now() - make_interval(secs => p_totp));
  end if;
  return v;
end $$;
-- O amr do JWT: password de 1 hora e totp de p_totp segundos atrás.
create function pg_temp.amr(p_totp double precision) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('method', 'password', 'timestamp', extract(epoch from now()) - 3600), -- scan-secrets:allow (nome do método do amr)
    jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now()) - p_totp));
$$;
create function pg_temp.claims(p_uid uuid, p_sessao uuid, p_amr jsonb) returns void language sql as $$
  select set_config('request.jwt.claims',
    (jsonb_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2', 'amr', p_amr)
     || case when p_sessao is null then '{}'::jsonb else jsonb_build_object('session_id', p_sessao) end)::text, false);
$$;
-- A conferência chamada direto, como dono: 'ok' ou o sqlstate.
create function pg_temp.exigir() returns text language plpgsql as $$
begin
  perform privado.exigir_reautenticacao();
  return 'ok';
exception when others then
  return sqlstate;
end $$;
-- O comando com o statement_timeout da conexão: o 57014 vira 'cancelado'.
create function pg_temp.com_prazo(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when query_canceled then
  return 'cancelado';
end $$;
-- O mesmo, com a duração em milissegundos em tad.ms (R020A-01: a trava que
-- espera cai em 55P03 pelo lock_timeout dos gatilhos e o estado final fica
-- igual; só o tempo a distingue).
create function pg_temp.medido(p_sql text) returns text language plpgsql as $$
declare
  v_inicio timestamptz := clock_timestamp();
  v text;
begin
  v := pg_temp.com_prazo(p_sql);
  perform set_config('tad.ms', round(extract(epoch from clock_timestamp() - v_inicio) * 1000)::text, false);
  return v;
end $$;
-- A pessoa com um TOTP verificado de 30 dias e o relógio de 30 dias.
create function pg_temp.estabelecido(p_uid uuid) returns uuid language plpgsql as $$
declare
  v uuid;
begin
  v := pg_temp.fator(p_uid, 'totp', 'verified', interval '30 days');
  perform pg_temp.relogio(p_uid, interval '30 days');
  return v;
end $$;

-- ---------------------------------------------------------------------
-- TAD01: só o administrador lê (RF-D01)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag', 'aal2');
select set_config('tad.a1', teste.estado('select public.contar_pessoas_por_estado()'), false);
select set_config('tad.b1', teste.estado(format('select public.ultimos_acessos_de_usuarios(array[%L]::uuid[], null)', :'ativo')), false);
select set_config('tad.c1', teste.estado(format('select public.ler_acesso_de_usuario(%L)', :'ativo')), false);
select teste.como(:'aud', 'aal2');
select set_config('tad.a2', teste.estado('select public.contar_pessoas_por_estado()'), false);
select set_config('tad.b2', teste.estado(format('select public.ultimos_acessos_de_usuarios(array[%L]::uuid[], null)', :'ativo')), false);
select set_config('tad.c2', teste.estado(format('select public.ler_acesso_de_usuario(%L)', :'ativo')), false);
reset role;
select teste.ok('TAD01a contar_pessoas_por_estado recusa o agente e a auditora',
  current_setting('tad.a1') = '42501' and current_setting('tad.a2') = '42501',
  current_setting('tad.a1') || ' ' || current_setting('tad.a2'));
select teste.ok('TAD01b ultimos_acessos_de_usuarios recusa o agente e a auditora',
  current_setting('tad.b1') = '42501' and current_setting('tad.b2') = '42501',
  current_setting('tad.b1') || ' ' || current_setting('tad.b2'));
select teste.ok('TAD01c ler_acesso_de_usuario recusa o agente e a auditora',
  current_setting('tad.c1') = '42501' and current_setting('tad.c2') = '42501',
  current_setting('tad.c1') || ' ' || current_setting('tad.c2'));

-- ---------------------------------------------------------------------
-- TAD02: o administrador sem MFA satisfeito (R0021-14)
-- ---------------------------------------------------------------------
select set_config('tad.mfa_papeis', (select coalesce(mfa_obrigatorio_papeis, '{}')::text from public.instalacao limit 1), false);
update public.instalacao set mfa_obrigatorio_papeis = array['administrador'];
set role authenticated;
select teste.como(:'adm', 'aal1');
select set_config('tad.a1', teste.estado('select public.contar_pessoas_por_estado()'), false);
select set_config('tad.b1', teste.estado(format('select public.ultimos_acessos_de_usuarios(array[%L]::uuid[], null)', :'ativo')), false);
select set_config('tad.c1', teste.estado(format('select public.ler_acesso_de_usuario(%L)', :'ativo')), false);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('tad.mfa_papeis')::text[];
select teste.ok('TAD02a contar_pessoas_por_estado recusa o administrador em aal1 com MFA exigido',
  current_setting('tad.a1') = '42501', current_setting('tad.a1'));
select teste.ok('TAD02b ultimos_acessos_de_usuarios recusa o administrador em aal1 com MFA exigido',
  current_setting('tad.b1') = '42501', current_setting('tad.b1'));
select teste.ok('TAD02c ler_acesso_de_usuario recusa o administrador em aal1 com MFA exigido',
  current_setting('tad.c1') = '42501', current_setting('tad.c1'));
select teste.ok('TAD02d anon não executa nenhuma das três leituras',
  not has_function_privilege('anon', 'public.contar_pessoas_por_estado()', 'execute')
  and not has_function_privilege('anon', 'public.ultimos_acessos_de_usuarios(uuid[], bigint[])', 'execute')
  and not has_function_privilege('anon', 'public.ler_acesso_de_usuario(uuid)', 'execute'));

-- ---------------------------------------------------------------------
-- TAD03: o bloqueio do segundo fator contra o limitador (RF-D11)
-- ---------------------------------------------------------------------
insert into public.eventos_limite (chave)
select 'segundo_fator_dia:' || :'bloq' from generate_series(1, 49);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('tad.r', public.ler_acesso_de_usuario(:'bloq')::text, false);
reset role;
select teste.ok('TAD03a com 49 tentativas no dia, não bloqueado',
  current_setting('tad.r')::jsonb -> 'segundo_fator_bloqueado' = 'false'::jsonb, current_setting('tad.r'));
insert into public.eventos_limite (chave) values ('segundo_fator_dia:' || :'bloq');
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('tad.r', public.ler_acesso_de_usuario(:'bloq')::text, false);
reset role;
select teste.ok('TAD03b com 50 tentativas no dia, bloqueado',
  current_setting('tad.r')::jsonb -> 'segundo_fator_bloqueado' = 'true'::jsonb, current_setting('tad.r'));
select (to_regprocedure('privado.avisar_seguranca_da_conta(uuid, uuid[], text, text)') is not null) as tad_tem_aviso \gset
\if :tad_tem_aviso
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('tad.d', public.desbloquear_segundo_fator_usuario(:'bloq')::text, false);
select set_config('tad.r', public.ler_acesso_de_usuario(:'bloq')::text, false);
reset role;
select teste.ok('TAD03c depois do desbloqueio do administrador, não bloqueado',
  current_setting('tad.r')::jsonb -> 'segundo_fator_bloqueado' = 'false'::jsonb, current_setting('tad.r'));
\endif

-- ---------------------------------------------------------------------
-- TAD04: últimos acessos e convites (RF-D07, R0021-27)
-- ---------------------------------------------------------------------
insert into public.convites_usuario (email, nome, modo, estado, papeis, usuario_id, criado_em, enviado_em) values
  (teste.em('tad04.conv.velho'), 'Convite velho', 'convite', 'cancelado', '{}', :'conv',
   now() - interval '3 days', now() - interval '3 days'),
  (teste.em('tad04.conv.novo'), 'Convite novo', 'convite', 'enviado', '{}', :'conv',
   now() - interval '1 day', now() - interval '20 hours'),
  (teste.em('tad04.ativo'), 'Convite do ativo', 'convite', 'enviado', '{}', :'ativo',
   now() - interval '5 days', now() - interval '5 days');
insert into public.convites_usuario (email, nome, modo, estado, papeis) values
  (teste.em('tad04.pendente'), 'Convite pendente', 'convite', 'pendente', '{}'),
  (teste.em('tad04.falhou'), 'Convite falhou', 'convite', 'falhou', '{}'),
  (teste.em('tad04.enviado'), 'Convite enviado', 'convite', 'enviado', '{}');
select set_config('tad.cv_p', (select id::text from public.convites_usuario where email = teste.em('tad04.pendente')), false);
select set_config('tad.cv_f', (select id::text from public.convites_usuario where email = teste.em('tad04.falhou')), false);
select set_config('tad.cv_e', (select id::text from public.convites_usuario where email = teste.em('tad04.enviado')), false);
select set_config('tad.cv_c', (select id::text from public.convites_usuario where email = teste.em('tad04.ativo')), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('tad.r', public.ultimos_acessos_de_usuarios(array[:'conv', :'ativo']::uuid[],
  array[current_setting('tad.cv_p'), current_setting('tad.cv_f'), current_setting('tad.cv_e'), current_setting('tad.cv_c')]::bigint[])::text, false);
select set_config('tad.t1', teste.estado(
  'select public.ultimos_acessos_de_usuarios(array(select gen_random_uuid() from generate_series(1, 21)), null)'), false);
select set_config('tad.t2', teste.estado(
  'select public.ultimos_acessos_de_usuarios(null, array(select g::bigint from generate_series(1, 21) g))'), false);
select set_config('tad.t3', teste.estado(
  'select public.ultimos_acessos_de_usuarios(array(select gen_random_uuid() from generate_series(1, 20)), array(select g::bigint from generate_series(1, 20) g))'), false);
reset role;
select teste.ok('TAD04 só os pedidos, o teto de 20 e o convite enviado só do convidado',
  jsonb_array_length(current_setting('tad.r')::jsonb -> 'pessoas') = 2
  and (select (e ->> 'convite_enviado_em')::timestamptz from jsonb_array_elements(current_setting('tad.r')::jsonb -> 'pessoas') e
        where e ->> 'id' = :'conv')
      = (select enviado_em from public.convites_usuario where email = teste.em('tad04.conv.novo'))
  and (select e -> 'convite_enviado_em' = 'null'::jsonb and (e ->> 'ultimo_acesso')::timestamptz
                = (select last_sign_in_at from auth.users where id = :'ativo')
         from jsonb_array_elements(current_setting('tad.r')::jsonb -> 'pessoas') e where e ->> 'id' = :'ativo')
  and current_setting('tad.r')::jsonb -> 'convites'
      = jsonb_build_array(jsonb_build_object('convite_id', current_setting('tad.cv_p')::bigint, 'estado', 'pendente'),
                          jsonb_build_object('convite_id', current_setting('tad.cv_f')::bigint, 'estado', 'falhou'))
  and current_setting('tad.t1') = '22023' and current_setting('tad.t2') = '22023' and current_setting('tad.t3') = 'ok',
  current_setting('tad.r') || ' ' || current_setting('tad.t1') || ' ' || current_setting('tad.t2') || ' ' || current_setting('tad.t3'));

-- ---------------------------------------------------------------------
-- TAD05: as sessões abertas (RF-D11)
-- ---------------------------------------------------------------------
update public.perfis set sessoes_encerradas_em = now() - interval '1 hour' where id = :'sess';
insert into auth.sessions (user_id, created_at, not_after) values
  (:'sess', now() - interval '2 hours', null),
  (:'sess', now() - interval '10 minutes', now() - interval '1 minute'),
  (:'sess', now() - interval '10 minutes', null),
  (:'sess', now() - interval '5 minutes', now() + interval '1 hour');
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('tad.r', public.ler_acesso_de_usuario(:'sess')::text, false);
reset role;
select teste.ok('TAD05 as sessões cortadas pela marca e as vencidas não contam; as válidas contam',
  (current_setting('tad.r')::jsonb ->> 'sessoes_abertas')::int = 2
  and (select count(*) from auth.sessions where user_id = :'sess' and created_at > now() - interval '1 hour'
         and (not_after is null or not_after > now())) > 0, current_setting('tad.r'));

-- ---------------------------------------------------------------------
-- TAD06: a contagem por estado igual à de listar_usuarios (RF-D05)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('tad.r', public.contar_pessoas_por_estado()::text, false);
select set_config('tad.l', jsonb_build_object(
  'ativo', public.listar_usuarios(p_estado => 'ativo', p_limite => 1) -> 'total',
  'convidado', public.listar_usuarios(p_estado => 'convidado', p_limite => 1) -> 'total',
  'desativado', public.listar_usuarios(p_estado => 'desativado', p_limite => 1) -> 'total',
  'anonimizado', public.listar_usuarios(p_estado => 'anonimizado', p_limite => 1) -> 'total')::text, false);
reset role;
select teste.ok('TAD06 a contagem por estado é a de listar_usuarios, com linhas em cada estado',
  current_setting('tad.r')::jsonb = current_setting('tad.l')::jsonb
  and (select bool_and((current_setting('tad.r')::jsonb ->> k)::int > 0)
         from unnest(array['ativo', 'convidado', 'desativado', 'anonimizado']) k),
  current_setting('tad.r') || ' ' || current_setting('tad.l'));

-- ---------------------------------------------------------------------
-- TAD07: paridade com a porta TypeScript (CT-D14)
-- ---------------------------------------------------------------------
select set_config('tad.casos', :'reautenticacao_casos', false);
select teste.ok('TAD07 amr: ' || (c ->> 'nome'),
  privado.reautenticacao_recente_em(c -> 'amr', to_timestamp((current_setting('tad.casos')::jsonb ->> 'agora')::double precision))
    = (c ->> 'recente')::boolean)
  from jsonb_array_elements(current_setting('tad.casos')::jsonb -> 'amr') c;
select teste.ok('TAD07 fatores: ' || (c ->> 'nome'),
  privado.motivo_do_fator_em(c -> 'fatores',
    case when jsonb_typeof(c -> 'relogioHaSegundos') = 'number'
         then to_timestamp((current_setting('tad.casos')::jsonb ->> 'agora')::double precision
                           - (c ->> 'relogioHaSegundos')::double precision) end,
    to_timestamp((current_setting('tad.casos')::jsonb ->> 'agora')::double precision)) = c ->> 'motivo')
  from jsonb_array_elements(current_setting('tad.casos')::jsonb -> 'fatores') c;

-- ---------------------------------------------------------------------
-- TAD08: definir_papeis_usuario (RF-D20)
-- ---------------------------------------------------------------------
set role authenticated;
-- O fator estabelecido e a sessão viva, com o código de 2 horas atrás.
select teste.como_reautenticado(:'adm', 'aal2', 7200);
select set_config('tad.a', teste.ataque(format('perform public.definir_papeis_usuario(%L, array[''agente'', ''administrador''], true)', :'alvo8')), false);
select set_config('tad.b', teste.ataque(format('perform public.definir_papeis_usuario(%L, array[''agente''], true)', :'adm9')), false);
select set_config('tad.c', teste.ataque(format('perform public.definir_papeis_usuario(%L, array[''auditor''], true)', :'nada')), false);
select set_config('tad.d', teste.estado(format('select public.definir_papeis_usuario(%L, array[''agente''], false)', :'nada2')), false);
reset role;
select teste.ok('TAD08a sem totp recente, dar administrador é recusado com 28R01 e nada muda',
  current_setting('tad.a') = '28R01'
  and (select count(*) from public.papeis_usuario where usuario_id = :'alvo8') > 0
  and not exists (select 1 from public.papeis_usuario where usuario_id = :'alvo8' and papel = 'administrador'),
  current_setting('tad.a'));
select teste.ok('TAD08b sem totp recente, retirar administrador é recusado com 28R01 e nada muda',
  current_setting('tad.b') = '28R01'
  and (select count(*) from public.papeis_usuario where usuario_id = :'adm9' and papel = 'administrador') > 0,
  current_setting('tad.b'));
select teste.ok('TAD08c sem totp recente, dar auditor é recusado com 28R01 e nada muda',
  current_setting('tad.c') = '28R01'
  and (select count(*) from public.perfis where id = :'nada') > 0
  and not exists (select 1 from public.papeis_usuario where usuario_id = :'nada' and papel = 'auditor'),
  current_setting('tad.c'));
select teste.ok('TAD08d trocar só agente passa sem totp recente',
  current_setting('tad.d') = 'ok'
  and exists (select 1 from public.papeis_usuario where usuario_id = :'nada2' and papel = 'agente'),
  current_setting('tad.d'));
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('tad.e', teste.estado(format('select public.definir_papeis_usuario(%L, array[''agente'', ''administrador''], true)', :'alvo8')), false);
reset role;
select teste.ok('TAD08e com totp recente, dar administrador grava',
  current_setting('tad.e') = 'ok'
  and exists (select 1 from public.papeis_usuario where usuario_id = :'alvo8' and papel = 'administrador'),
  current_setting('tad.e'));

-- ---------------------------------------------------------------------
-- TAD09: as ações de conta (RF-D20, R0021-19)
-- ---------------------------------------------------------------------
insert into public.eventos_limite (chave)
select 'segundo_fator_dia:' || :'presa' from generate_series(1, 50);
insert into public.convites_usuario (email, nome, modo, estado, papeis, envio_liberado) values
  (teste.em('tad09.lib.adm'), 'Liberar ADM', 'convite', 'pendente', array['administrador'], false),
  (teste.em('tad09.lib.ag'), 'Liberar AG', 'convite', 'pendente', array['agente'], false);
insert into public.convites_usuario (email, nome, modo, estado, papeis, tentativas, ultimo_erro) values
  (teste.em('tad09.reenv.adm'), 'Reenviar ADM', 'convite', 'falhou', array['administrador'], 3, 'falha'),
  (teste.em('tad09.reenv.ag'), 'Reenviar AG', 'convite', 'falhou', array['agente'], 3, 'falha');
select set_config('tad.lib_adm', (select id::text from public.convites_usuario where email = teste.em('tad09.lib.adm')), false);
select set_config('tad.lib_ag', (select id::text from public.convites_usuario where email = teste.em('tad09.lib.ag')), false);
select set_config('tad.reenv_adm', (select id::text from public.convites_usuario where email = teste.em('tad09.reenv.adm')), false);
select set_config('tad.reenv_ag', (select id::text from public.convites_usuario where email = teste.em('tad09.reenv.ag')), false);
create function pg_temp.importacao(p_email text, p_papel text) returns text language sql as $$
  select jsonb_build_array(jsonb_build_object('linha', 2, 'nome', 'Importada TAD', 'email', p_email,
                                              'papeis', jsonb_build_array(p_papel)))::text;
$$;
select set_config('tad.imp_adm', pg_temp.importacao(teste.em('tad09.imp.adm'), 'administrador'), false);

set role authenticated;
select teste.como_reautenticado(:'adm', 'aal2', 7200);
select set_config('tad.a', teste.ataque(format('perform public.redefinir_mfa_usuario(%L)', :'adma')), false);
select set_config('tad.b', teste.ataque(format('perform public.desbloquear_segundo_fator_usuario(%L)', :'presa')), false);
select set_config('tad.c', teste.ataque(format(
  'perform public.convidar_usuario(''Convite ADM'', %L, null, null, null, null, null, null, false, array[''administrador''], null, true)',
  teste.em('tad09.conv.adm'))), false);
select set_config('tad.d', teste.ataque(format('perform public.importar_usuarios(%L::jsonb, ''criar'', false, true)',
  current_setting('tad.imp_adm'))), false);
select set_config('tad.e', teste.ataque(format('perform public.trocar_email_usuario(%L, %L)', :'adma', teste.em('tad09.novo.adma'))), false);
select set_config('tad.f', teste.ataque(format('perform public.reativar_usuario(%L)', :'admdes')), false);
select set_config('tad.g', teste.ataque(format('perform public.desativar_usuario(%L)', :'adma')), false);
select set_config('tad.h', teste.ataque(format('perform public.liberar_convites(array[%s]::bigint[])', current_setting('tad.lib_adm'))), false);
select set_config('tad.l', teste.ataque(format('perform public.anonimizar_titular(%L, %L, null, ''Desligamento confirmado'')',
  :'adman', teste.em('tad11'))), false);
select set_config('tad.m', teste.ataque(format('perform public.reenviar_convite(%s)', current_setting('tad.reenv_adm'))), false);
reset role;
select teste.ok('TAD09a sem totp recente, redefinir_mfa_usuario recusa com 28R01 e nada muda',
  current_setting('tad.a') = '28R01'
  and (select count(*) from public.perfis where id = :'adma' and sessoes_encerradas_em is null) > 0
  and not exists (select 1 from public.pendencias_contas where usuario_id = :'adma' and tipo = 'remover_fatores'),
  current_setting('tad.a'));
select teste.ok('TAD09b sem totp recente, desbloquear_segundo_fator_usuario recusa com 28R01 e nada muda',
  current_setting('tad.b') = '28R01'
  and (select count(*) from public.eventos_limite where chave = 'segundo_fator_dia:' || :'presa') = 50,
  current_setting('tad.b'));
select teste.ok('TAD09c sem totp recente, convidar_usuario com administrador recusa com 28R01 e nada muda',
  current_setting('tad.c') = '28R01'
  and (select count(*) from public.convites_usuario where email = teste.em('tad09.lib.adm')) > 0
  and not exists (select 1 from public.convites_usuario where email = teste.em('tad09.conv.adm')),
  current_setting('tad.c'));
select teste.ok('TAD09d sem totp recente, importar_usuarios com uma linha de administrador recusa com 28R01 e nada muda',
  current_setting('tad.d') = '28R01'
  and (select count(*) from public.convites_usuario where email = teste.em('tad09.lib.adm')) > 0
  and not exists (select 1 from public.convites_usuario where email = teste.em('tad09.imp.adm')),
  current_setting('tad.d'));
select teste.ok('TAD09e sem totp recente, trocar_email_usuario de uma administradora recusa com 28R01 e nada muda',
  current_setting('tad.e') = '28R01'
  and (select count(*) from public.perfis where id = :'adma') > 0
  and not exists (select 1 from public.pendencias_contas where usuario_id = :'adma' and tipo = 'trocar_email'),
  current_setting('tad.e'));
select teste.ok('TAD09f sem totp recente, reativar_usuario de uma administradora desativada recusa com 28R01 e nada muda',
  current_setting('tad.f') = '28R01'
  and (select count(*) from public.perfis where id = :'admdes' and not ativo) > 0
  and not exists (select 1 from public.pendencias_contas where usuario_id = :'admdes' and tipo = 'desbanir'),
  current_setting('tad.f'));
select teste.ok('TAD09g sem totp recente, desativar_usuario de uma administradora recusa com 28R01 e nada muda',
  current_setting('tad.g') = '28R01'
  and (select count(*) from public.perfis where id = :'adma' and ativo) > 0
  and not exists (select 1 from public.pendencias_contas where usuario_id = :'adma' and tipo = 'banir'),
  current_setting('tad.g'));
select teste.ok('TAD09h sem totp recente, liberar_convites com um convite de administrador recusa com 28R01 e nada muda',
  current_setting('tad.h') = '28R01'
  and (select count(*) from public.convites_usuario where id = current_setting('tad.lib_adm')::bigint and not envio_liberado) > 0,
  current_setting('tad.h'));
select teste.ok('TAD09l sem totp recente, anonimizar_titular de uma administradora recusa com 28R01 e nada muda',
  current_setting('tad.l') = '28R01'
  and (select count(*) from public.perfis where id = :'adman' and anonimizado_em is null) > 0
  and exists (select 1 from public.papeis_usuario where usuario_id = :'adman' and papel = 'administrador'),
  current_setting('tad.l'));
select teste.ok('TAD09m sem totp recente, reenviar_convite de um convite com administrador recusa com 28R01 e nada muda',
  current_setting('tad.m') = '28R01'
  and (select count(*) from public.convites_usuario where id = current_setting('tad.reenv_adm')::bigint and estado = 'falhou') > 0,
  current_setting('tad.m'));

-- TAD09i: os mesmos casos sem papel privilegiado, sem totp recente.
set role authenticated;
select teste.como_reautenticado(:'adm', 'aal2', 7200);
select set_config('tad.i1', teste.estado(format(
  'select public.convidar_usuario(''Convite AG'', %L, null, null, null, null, null, null, false, array[''agente''], null, false)',
  teste.em('tad09.conv.ag'))), false);
select set_config('tad.i2', teste.estado(format('select public.trocar_email_usuario(%L, %L)', :'agt', teste.em('tad09.novo.agt'))), false);
select set_config('tad.i3', teste.estado(format('select public.desativar_usuario(%L)', :'agt2')), false);
select set_config('tad.i4', teste.estado(format('select public.reativar_usuario(%L)', :'agt2')), false);
select set_config('tad.i5', teste.estado(format('select public.liberar_convites(array[%s]::bigint[])', current_setting('tad.lib_ag'))), false);
reset role;
select teste.ok('TAD09i sem papel privilegiado, as ações passam sem totp recente',
  current_setting('tad.i1') || current_setting('tad.i2') || current_setting('tad.i3') || current_setting('tad.i4')
    || current_setting('tad.i5') = 'okokokokok'
  and exists (select 1 from public.convites_usuario where email = teste.em('tad09.conv.ag'))
  and exists (select 1 from public.pendencias_contas where usuario_id = :'agt' and tipo = 'trocar_email')
  and exists (select 1 from public.pendencias_contas where usuario_id = :'agt2' and tipo = 'banir')
  and exists (select 1 from public.perfis where id = :'agt2' and ativo)
  and exists (select 1 from public.convites_usuario where id = current_setting('tad.lib_ag')::bigint and envio_liberado),
  current_setting('tad.i1') || ' ' || current_setting('tad.i2') || ' ' || current_setting('tad.i3') || ' '
    || current_setting('tad.i4') || ' ' || current_setting('tad.i5'));
-- TAD09p: a importação sem papel privilegiado (uma linha de agente e uma sem
-- papeis) passa sem totp recente e cria os dois convites (R020A-03).
select set_config('tad.imp_sem', (
  pg_temp.importacao(teste.em('tad09.imp.ag'), 'agente')::jsonb
  || jsonb_build_array(jsonb_build_object('linha', 3, 'nome', 'Importada TAD sem papel', 'email', teste.em('tad09.imp.sem')))
)::text, false);
set role authenticated;
select teste.como_reautenticado(:'adm', 'aal2', 7200);
select set_config('tad.p', teste.estado(format('select public.importar_usuarios(%L::jsonb, ''criar'', false, false)',
  current_setting('tad.imp_sem'))), false);
reset role;
select teste.ok('TAD09p sem papel privilegiado, importar_usuarios passa sem totp recente e cria os convites',
  current_setting('tad.p') = 'ok'
  and (select count(*) from public.convites_usuario
        where email in (teste.em('tad09.imp.ag'), teste.em('tad09.imp.sem'))
          and not (papeis && array['administrador', 'auditor']::text[])) = 2,
  current_setting('tad.p'));

-- TAD09j: com totp recente, as sete primeiras sem o desbloqueio gravam.
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('tad.j1', teste.estado(format('select public.redefinir_mfa_usuario(%L)', :'adma')), false);
select set_config('tad.j2', teste.estado(format(
  'select public.convidar_usuario(''Convite ADM'', %L, null, null, null, null, null, null, false, array[''administrador''], null, true)',
  teste.em('tad09.conv.adm'))), false);
select set_config('tad.j3', teste.estado(format('select public.importar_usuarios(%L::jsonb, ''criar'', false, true)',
  current_setting('tad.imp_adm'))), false);
select set_config('tad.j4', teste.estado(format('select public.trocar_email_usuario(%L, %L)', :'adma', teste.em('tad09.novo.adma'))), false);
select set_config('tad.j5', teste.estado(format('select public.reativar_usuario(%L)', :'admdes')), false);
select set_config('tad.j6', teste.estado(format('select public.liberar_convites(array[%s]::bigint[])', current_setting('tad.lib_adm'))), false);
select set_config('tad.j7', teste.estado(format('select public.desativar_usuario(%L)', :'adma')), false);
reset role;
select teste.ok('TAD09j com totp recente, as sete ações privilegiadas sem o desbloqueio gravam',
  current_setting('tad.j1') || current_setting('tad.j2') || current_setting('tad.j3') || current_setting('tad.j4')
    || current_setting('tad.j5') || current_setting('tad.j6') || current_setting('tad.j7') = 'okokokokokokok'
  and exists (select 1 from public.pendencias_contas where usuario_id = :'adma' and tipo = 'remover_fatores')
  and exists (select 1 from public.convites_usuario where email = teste.em('tad09.conv.adm'))
  and exists (select 1 from public.convites_usuario where email = teste.em('tad09.imp.adm'))
  and exists (select 1 from public.pendencias_contas where usuario_id = :'adma' and tipo = 'trocar_email')
  and exists (select 1 from public.perfis where id = :'admdes' and ativo)
  and exists (select 1 from public.convites_usuario where id = current_setting('tad.lib_adm')::bigint and envio_liberado)
  and exists (select 1 from public.perfis where id = :'adma' and not ativo),
  current_setting('tad.j1') || ' ' || current_setting('tad.j2') || ' ' || current_setting('tad.j3') || ' '
    || current_setting('tad.j4') || ' ' || current_setting('tad.j5') || ' ' || current_setting('tad.j6') || ' '
    || current_setting('tad.j7'));
\if :tad_tem_aviso
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('tad.k', teste.estado(format('select public.desbloquear_segundo_fator_usuario(%L)', :'presa')), false);
reset role;
select teste.ok('TAD09k com totp recente, o desbloqueio grava',
  current_setting('tad.k') = 'ok'
  and not exists (select 1 from public.eventos_limite where chave = 'segundo_fator_dia:' || :'presa'),
  current_setting('tad.k'));
\endif

-- TAD09n: anonimizar um agente e reenviar um convite de agente, sem totp recente.
set role authenticated;
select teste.como_reautenticado(:'adm', 'aal2', 7200);
select set_config('tad.n1', teste.estado(format('select public.anonimizar_titular(%L, %L, null, ''Desligamento confirmado'')',
  :'agan', teste.em('tad12'))), false);
select set_config('tad.n2', teste.estado(format('select public.reenviar_convite(%s)', current_setting('tad.reenv_ag'))), false);
reset role;
select teste.ok('TAD09n sem papel privilegiado, anonimizar e reenviar o convite passam sem totp recente',
  current_setting('tad.n1') || current_setting('tad.n2') = 'okok'
  and exists (select 1 from public.perfis where id = :'agan' and anonimizado_em is not null)
  and not exists (select 1 from public.papeis_usuario where usuario_id = :'agan' and papel <> 'solicitante')
  and exists (select 1 from public.convites_usuario where id = current_setting('tad.reenv_ag')::bigint and estado = 'pendente'),
  current_setting('tad.n1') || ' ' || current_setting('tad.n2'));
-- TAD09o: com totp recente, anonimizar a administradora e reenviar o convite gravam.
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('tad.o1', teste.estado(format('select public.anonimizar_titular(%L, %L, null, ''Desligamento confirmado'')',
  :'adman', teste.em('tad11'))), false);
select set_config('tad.o2', teste.estado(format('select public.reenviar_convite(%s)', current_setting('tad.reenv_adm'))), false);
reset role;
select teste.ok('TAD09o com totp recente, anonimizar a administradora e reenviar o convite gravam',
  current_setting('tad.o1') || current_setting('tad.o2') = 'okok'
  and exists (select 1 from public.perfis where id = :'adman' and anonimizado_em is not null)
  and not exists (select 1 from public.papeis_usuario where usuario_id = :'adman' and papel <> 'solicitante')
  and exists (select 1 from public.convites_usuario where id = current_setting('tad.reenv_adm')::bigint and estado = 'pendente'),
  current_setting('tad.o1') || ' ' || current_setting('tad.o2'));

-- ---------------------------------------------------------------------
-- TAD10: o amr do JWT, chamado direto como dono (R0021-25, R0021-41)
-- ---------------------------------------------------------------------
select set_config('tad.f12', pg_temp.estabelecido(:'t12')::text, false);
select set_config('tad.s', pg_temp.sessao(:'t12', current_setting('tad.f12')::uuid, 'aal2', 0)::text, false);
select pg_temp.claims(:'t12', current_setting('tad.s')::uuid, '["password", "totp"]'::jsonb); -- scan-secrets:allow (nome do método do amr)
select set_config('tad.a1', pg_temp.exigir(), false);
select pg_temp.claims(:'t12', current_setting('tad.s')::uuid, pg_temp.amr(601));
select set_config('tad.a2', pg_temp.exigir(), false);
select pg_temp.claims(:'t12', current_setting('tad.s')::uuid, pg_temp.amr(-61));
select set_config('tad.a3', pg_temp.exigir(), false);
select pg_temp.claims(:'t12', current_setting('tad.s')::uuid, pg_temp.amr(0));
select set_config('tad.a4', pg_temp.exigir(), false);
select teste.ok('TAD10a o amr só com nomes, de 601 s atrás ou de 61 s à frente recusa com 28R01',
  current_setting('tad.a1') || ' ' || current_setting('tad.a2') || ' ' || current_setting('tad.a3') || ' '
    || current_setting('tad.a4') = '28R01 28R01 28R01 ok',
  current_setting('tad.a1') || ' ' || current_setting('tad.a2') || ' ' || current_setting('tad.a3') || ' ' || current_setting('tad.a4'));
-- TAD10c: a sessão viva de agora com o token de acesso de 2 horas atrás.
select pg_temp.claims(:'t12', current_setting('tad.s')::uuid, pg_temp.amr(7200));
select set_config('tad.c', pg_temp.exigir(), false);
select teste.ok('TAD10c a sessão viva de agora com o amr do JWT de 2 horas atrás recusa com 28R01',
  current_setting('tad.c') = '28R01', current_setting('tad.c'));
-- TAD10b: o dono e os jobs, sem claims, não passam pela conferência.
select set_config('request.jwt.claims', '', false);
select set_config('tad.b', teste.estado(
  'do $x$ begin perform privado.reservar_pedidos_de_conta(1, 1); raise exception ''desfeito'' using errcode = ''P0001''; end $x$'), false);
select teste.ok('TAD10b a conferência não alcança o dono nem os jobs',
  current_setting('tad.b') = 'P0001', current_setting('tad.b'));

-- ---------------------------------------------------------------------
-- TAD11: o fator estabelecido (R0021-18, R0021-31)
-- ---------------------------------------------------------------------
-- a: dois TOTP verificados, relógio de 2 dias.
select set_config('tad.f', pg_temp.fator(:'t11a', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.fator(:'t11a', 'totp', 'verified', interval '2 days');
select pg_temp.relogio(:'t11a', interval '2 days');
select pg_temp.claims(:'t11a', pg_temp.sessao(:'t11a', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.a', pg_temp.exigir(), false);
-- b e f: um TOTP de 30 dias, o conjunto mudou há 1 hora.
select set_config('tad.f', pg_temp.fator(:'t11b', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.relogio(:'t11b', interval '1 hour');
select pg_temp.claims(:'t11b', pg_temp.sessao(:'t11b', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.b', pg_temp.exigir(), false);
select set_config('tad.bf', privado.reautenticacao_recente()::text, false);
-- c: só um TOTP não verificado de 30 dias.
select set_config('tad.f', pg_temp.fator(:'t11c', 'totp', 'unverified', interval '30 days')::text, false);
select pg_temp.relogio(:'t11c', interval '30 days');
select pg_temp.claims(:'t11c', pg_temp.sessao(:'t11c', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.c', pg_temp.exigir(), false);
-- d: um verificado e um não verificado, relógio de 30 dias.
select set_config('tad.f', pg_temp.fator(:'t11d', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.fator(:'t11d', 'totp', 'unverified', interval '30 days');
select pg_temp.relogio(:'t11d', interval '30 days');
select pg_temp.claims(:'t11d', pg_temp.sessao(:'t11d', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.d', pg_temp.exigir(), false);
-- e: o fator estabelecido e o código de 601 s atrás nos dois lugares.
select set_config('tad.f', pg_temp.estabelecido(:'t11e')::text, false);
select pg_temp.claims(:'t11e', pg_temp.sessao(:'t11e', current_setting('tad.f')::uuid, 'aal2', 601), pg_temp.amr(601));
select set_config('tad.e', pg_temp.exigir(), false);
-- g: um phone verificado ao lado do TOTP verificado, relógio de 30 dias.
select set_config('tad.f', pg_temp.fator(:'t11g', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.fator(:'t11g', 'phone', 'verified', interval '30 days');
select pg_temp.relogio(:'t11g', interval '30 days');
select pg_temp.claims(:'t11g', pg_temp.sessao(:'t11g', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.g', pg_temp.exigir(), false);
select set_config('request.jwt.claims', '', false);
select teste.ok('TAD11a dois TOTP verificados recusam com 28R02', current_setting('tad.a') = '28R02', current_setting('tad.a'));
select teste.ok('TAD11b o conjunto mudado há 1 hora recusa com 28R02', current_setting('tad.b') = '28R02', current_setting('tad.b'));
select teste.ok('TAD11c sem TOTP verificado recusa com 28R02', current_setting('tad.c') = '28R02', current_setting('tad.c'));
select teste.ok('TAD11d um não verificado ao lado do verificado recusa com 28R02', current_setting('tad.d') = '28R02', current_setting('tad.d'));
select teste.ok('TAD11e o fator estabelecido e o código de 601 s recusa com 28R01 (o fator antes do código)',
  current_setting('tad.e') = '28R01', current_setting('tad.e'));
select teste.ok('TAD11f com o relógio de 1 hora, reautenticacao_recente dá falso',
  current_setting('tad.bf') = 'false', current_setting('tad.bf'));
select teste.ok('TAD11g um phone verificado ao lado do TOTP recusa com 28R02', current_setting('tad.g') = '28R02', current_setting('tad.g'));

-- ---------------------------------------------------------------------
-- TAD12: a sessão viva (R0021-30, R0021-42); t12 tem o fator estabelecido
-- ---------------------------------------------------------------------
select set_config('tad.f12f', pg_temp.estabelecido(:'t12f')::text, false);
-- a: a sessão rebaixada, em aal1, sem factor_id e sem a linha totp.
select pg_temp.claims(:'t12', pg_temp.sessao(:'t12', null, 'aal1', null), pg_temp.amr(0));
select set_config('tad.a', pg_temp.exigir(), false);
-- b: em aal2 com o factor_id de um fator que não existe e de um de outra pessoa.
select pg_temp.claims(:'t12', pg_temp.sessao(:'t12', gen_random_uuid(), 'aal2', 0), pg_temp.amr(0));
select set_config('tad.b1', pg_temp.exigir(), false);
select pg_temp.claims(:'t12', pg_temp.sessao(:'t12', current_setting('tad.f12f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.b2', pg_temp.exigir(), false);
-- c: a linha totp de 2 horas atrás nesta sessão; outra sessão dela tem a de agora.
select set_config('tad.s_velha', pg_temp.sessao(:'t12', current_setting('tad.f12')::uuid, 'aal2', 7200)::text, false);
select pg_temp.sessao(:'t12', current_setting('tad.f12')::uuid, 'aal2', 0);
select pg_temp.claims(:'t12', current_setting('tad.s_velha')::uuid, pg_temp.amr(0));
select set_config('tad.c', pg_temp.exigir(), false);
-- d: o claim sem session_id.
select pg_temp.claims(:'t12', null, pg_temp.amr(0));
select set_config('tad.d', pg_temp.exigir(), false);
-- e: o session_id sem linha em auth.sessions.
select pg_temp.claims(:'t12', gen_random_uuid(), pg_temp.amr(0));
select set_config('tad.e', pg_temp.exigir(), false);
-- f: o session_id de uma sessão válida de outra pessoa.
select pg_temp.claims(:'t12', pg_temp.sessao(:'t12f', current_setting('tad.f12f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.ff', pg_temp.exigir(), false);
-- g: a sessão vencida.
select pg_temp.claims(:'t12', pg_temp.sessao(:'t12', current_setting('tad.f12')::uuid, 'aal2', 0, now() - interval '1 minute'),
  pg_temp.amr(0));
select set_config('tad.g', pg_temp.exigir(), false);
-- h: tudo coerente.
select set_config('tad.s_boa', pg_temp.sessao(:'t12', current_setting('tad.f12')::uuid, 'aal2', 0, now() + interval '1 hour')::text, false);
select pg_temp.claims(:'t12', current_setting('tad.s_boa')::uuid, pg_temp.amr(0));
select set_config('tad.h', privado.reautenticacao_recente()::text, false);
-- i: a linha totp 5 minutos à frente (o relógio do Auth adiantado).
select set_config('tad.s_i', pg_temp.sessao(:'t12', current_setting('tad.f12')::uuid, 'aal2', -300)::text, false);
select pg_temp.claims(:'t12', current_setting('tad.s_i')::uuid, pg_temp.amr(0));
select set_config('tad.i', pg_temp.exigir(), false);
-- j: nesta sessão, a linha password de agora e a totp de 2 horas atrás, com o
-- amr do JWT recente: só o método da linha da sessão viva decide (R020A-04).
select set_config('tad.s_j', pg_temp.sessao(:'t12', current_setting('tad.f12')::uuid, 'aal2', 7200)::text, false);
update auth.mfa_amr_claims set updated_at = now()
 where session_id = current_setting('tad.s_j')::uuid and authentication_method = 'password'; -- scan-secrets:allow (nome do método do amr)
select pg_temp.claims(:'t12', current_setting('tad.s_j')::uuid, pg_temp.amr(0));
select set_config('tad.j', pg_temp.exigir(), false);
select set_config('request.jwt.claims', '', false);
select teste.ok('TAD12a a sessão rebaixada para aal1 recusa com 28R01', current_setting('tad.a') = '28R01', current_setting('tad.a'));
select teste.ok('TAD12b o factor_id de um fator que não existe ou de outra pessoa recusa com 28R01',
  current_setting('tad.b1') = '28R01' and current_setting('tad.b2') = '28R01',
  current_setting('tad.b1') || ' ' || current_setting('tad.b2'));
select teste.ok('TAD12c o código confirmado em outra sessão não serve a esta (28R01)',
  current_setting('tad.c') = '28R01', current_setting('tad.c'));
select teste.ok('TAD12d o claim sem session_id recusa com 28R01', current_setting('tad.d') = '28R01', current_setting('tad.d'));
select teste.ok('TAD12e o session_id sem linha recusa com 28R01', current_setting('tad.e') = '28R01', current_setting('tad.e'));
select teste.ok('TAD12f o session_id de outra pessoa recusa com 28R01', current_setting('tad.ff') = '28R01', current_setting('tad.ff'));
select teste.ok('TAD12g a sessão vencida recusa com 28R01', current_setting('tad.g') = '28R01', current_setting('tad.g'));
select teste.ok('TAD12h com tudo coerente, reautenticacao_recente dá verdadeiro',
  current_setting('tad.h') = 'true'
  and (select count(*) from auth.sessions where id = current_setting('tad.s_boa')::uuid) > 0, current_setting('tad.h'));
select teste.ok('TAD12i a linha totp 5 minutos à frente recusa com 28R01', current_setting('tad.i') = '28R01', current_setting('tad.i'));
select teste.ok('TAD12j só a linha totp antiga na sessão, com a password de agora e o amr recente, recusa com 28R01',
  current_setting('tad.j') = '28R01'
  and (select count(*) from auth.mfa_amr_claims
        where session_id = current_setting('tad.s_j')::uuid and updated_at > now() - interval '1 minute') > 0,
  current_setting('tad.j'));

-- ---------------------------------------------------------------------
-- TAD13: o relógio do conjunto (R0021-31)
-- ---------------------------------------------------------------------
-- a: o relógio gravado de 1 hora com a impressão de agora.
select set_config('tad.f', pg_temp.fator(:'t13a', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.relogio(:'t13a', interval '1 hour');
select pg_temp.claims(:'t13a', pg_temp.sessao(:'t13a', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.a', pg_temp.exigir(), false);
-- b: sem linha no relógio.
select set_config('tad.f', pg_temp.fator(:'t13b', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.claims(:'t13b', pg_temp.sessao(:'t13b', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.b', pg_temp.exigir(), false);
-- c: a impressão gravada diferente da de agora.
select set_config('tad.f', pg_temp.fator(:'t13c', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.relogio(:'t13c', interval '30 days', 'impressao-antiga');
select pg_temp.claims(:'t13c', pg_temp.sessao(:'t13c', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
select set_config('tad.c', pg_temp.exigir(), false);
select set_config('request.jwt.claims', '', false);
select teste.ok('TAD13a o relógio de 1 hora com a impressão de agora recusa com 28R02', current_setting('tad.a') = '28R02', current_setting('tad.a'));
select teste.ok('TAD13b sem linha no relógio recusa com 28R02 (falha fechada)', current_setting('tad.b') = '28R02', current_setting('tad.b'));
select teste.ok('TAD13c a impressão divergente recusa com 28R02', current_setting('tad.c') = '28R02', current_setting('tad.c'));
-- d: o relógio da própria sessão.
select pg_temp.estabelecido(:'t13d');
select pg_temp.claims(:'t13d', null, pg_temp.amr(0));
set role authenticated;
select set_config('tad.d1', public.meu_relogio_de_fatores()::text, false);
reset role;
select pg_temp.claims(:'t13c', null, pg_temp.amr(0));
set role authenticated;
select set_config('tad.d2', public.meu_relogio_de_fatores()::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('TAD13d meu_relogio_de_fatores devolve o mudou_em só da própria sessão, nulo com a impressão divergente',
  (current_setting('tad.d1')::jsonb ->> 'mudou_em')::timestamptz
    = (select mudou_em from privado.fatores_conhecidos where usuario_id = :'t13d')
  and current_setting('tad.d2')::jsonb -> 'mudou_em' = 'null'::jsonb
  and not has_function_privilege('anon', 'public.meu_relogio_de_fatores()', 'execute'),
  current_setting('tad.d1') || ' ' || current_setting('tad.d2'));

-- ---------------------------------------------------------------------
-- TAD15: o 28R02 por uma RPC da migração 4 (R0021-33)
-- ---------------------------------------------------------------------
select set_config('tad.f', pg_temp.fator(:'t15', 'totp', 'verified', interval '30 days')::text, false);
select pg_temp.fator(:'t15', 'totp', 'verified', interval '30 days');
select pg_temp.relogio(:'t15', interval '30 days');
select pg_temp.claims(:'t15', pg_temp.sessao(:'t15', current_setting('tad.f')::uuid, 'aal2', 0), pg_temp.amr(0));
set role authenticated;
select set_config('tad.r', teste.ataque(format('perform public.redefinir_mfa_usuario(%L)', :'nada')), false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('TAD15 com dois fatores, redefinir_mfa_usuario recusa com 28R02 e nada muda',
  current_setting('tad.r') = '28R02'
  and (select count(*) from public.perfis where id = :'nada' and sessoes_encerradas_em is null) > 0
  and not exists (select 1 from public.pendencias_contas where usuario_id = :'nada' and tipo = 'remover_fatores'),
  current_setting('tad.r'));

-- ---------------------------------------------------------------------
-- TAD14: o gatilho dos fatores, o tique e o aviso (R0021-31, R0021-37,
-- R0021-38, R0021-46, R0021-48)
-- ---------------------------------------------------------------------
create function pg_temp.emails(p_afetado uuid, p_aviso text) returns bigint language sql as $$
  select count(*) from public.fila_envios f
   where f.canal = 'email' and f.tipo_evento = 'conta.seguranca'
     and f.detalhes ->> 'pessoa_afetada' = p_afetado::text and f.detalhes ->> 'aviso' = p_aviso;
$$;
create function pg_temp.tique() returns void language sql as $$
  select privado.conferir_fatores_conhecidos(5000);
$$;
-- a: o insert grava a linha do relógio antes de qualquer passada do tique.
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14a', 'a', 'totp', 'unverified');
select teste.ok('TAD14a o insert de um fator grava o relógio com a impressão de agora e mudou_em recente',
  (select count(*) from privado.fatores_conhecidos
    where usuario_id = :'t14a' and impressao = privado.impressao_dos_fatores(:'t14a')
      and mudou_em > now() - interval '1 minute') > 0);
-- b: o update de status move; o de friendly_name ou updated_at, não.
select set_config('tad.m0', coalesce((select mudou_em::text from privado.fatores_conhecidos where usuario_id = :'t14a'), ''), false);
select set_config('tad.i0', coalesce((select impressao from privado.fatores_conhecidos where usuario_id = :'t14a'), ''), false);
update auth.mfa_factors set status = 'verified' where user_id = :'t14a';
select set_config('tad.m1', coalesce((select mudou_em::text from privado.fatores_conhecidos where usuario_id = :'t14a'), ''), false);
select set_config('tad.i1', coalesce((select impressao from privado.fatores_conhecidos where usuario_id = :'t14a'), ''), false);
update auth.mfa_factors set friendly_name = 'outro nome' where user_id = :'t14a';
update auth.mfa_factors set updated_at = now() where user_id = :'t14a';
update auth.mfa_factors set status = 'verified' where user_id = :'t14a';
select teste.ok('TAD14b o update de status move a impressão e o mudou_em; o de outra coluna não',
  current_setting('tad.m1') <> '' and current_setting('tad.m1') <> current_setting('tad.m0')
  and current_setting('tad.i1') <> current_setting('tad.i0')
  and (select count(*) from privado.fatores_conhecidos
        where usuario_id = :'t14a' and mudou_em::text = current_setting('tad.m1')
          and impressao = current_setting('tad.i1')) > 0);
-- c: o delete move o mudou_em também quando o conjunto volta ao de antes.
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14a', 'b', 'totp', 'unverified');
select set_config('tad.m2', coalesce((select mudou_em::text from privado.fatores_conhecidos where usuario_id = :'t14a'), ''), false);
delete from auth.mfa_factors where user_id = :'t14a' and friendly_name = 'b';
select teste.ok('TAD14c o delete move o mudou_em também quando o conjunto volta ao de antes',
  current_setting('tad.m2') <> '' and current_setting('tad.m2') <> current_setting('tad.m1')
  and (select count(*) from privado.fatores_conhecidos
        where usuario_id = :'t14a' and impressao = current_setting('tad.i1')
          and mudou_em > nullif(current_setting('tad.m2'), '')::timestamptz) > 0);
-- f: uma linha de trilha por mudança, como sistema, e nada na fila nem no app.
select teste.ok('TAD14f o gatilho grava uma trilha por mudança, como sistema, e nenhum aviso',
  (select count(*) from public.auditoria
    where acao = 'segundo_fator_conjunto_mudou' and registro_id = :'t14a' and ator_tipo = 'sistema'
      and depois ->> 'origem' = 'gatilho') = 4
  and not exists (select 1 from public.fila_envios where destinatario_id = :'t14a' or detalhes ->> 'pessoa_afetada' = :'t14a')
  and not exists (select 1 from public.notificacoes_app where destinatario_id = :'t14a'));
-- d: a passada do tique avisa; a segunda passada não grava nem avisa.
select pg_temp.tique();
select teste.ok('TAD14d a passada avisa a pessoa por e-mail e no app, e a segunda passada não repete',
  (select count(*) from public.fila_envios
    where destinatario_id = :'t14a' and tipo_evento = 'conta.seguranca' and estado = 'pendente'
      and detalhes ->> 'aviso' = 'fatores_mudaram' and detalhes ->> 'pessoa_afetada' = :'t14a') > 0
  and (select count(*) from public.notificacoes_app where destinatario_id = :'t14a') > 0
  and (select count(*) from privado.fatores_conhecidos where usuario_id = :'t14a' and avisado_em = mudou_em) > 0);
select set_config('tad.e1', pg_temp.emails(:'t14a', 'fatores_mudaram')::text, false);
select set_config('tad.n1', (select count(*)::text from public.notificacoes_app where destinatario_id = :'t14a'), false);
select set_config('tad.m3', (select mudou_em::text from privado.fatores_conhecidos where usuario_id = :'t14a'), false);
select pg_temp.tique();
select teste.ok('TAD14d a segunda passada sem mudança não grava nem avisa',
  pg_temp.emails(:'t14a', 'fatores_mudaram')::text = current_setting('tad.e1')
  and (select count(*)::text from public.notificacoes_app where destinatario_id = :'t14a') = current_setting('tad.n1')
  and (select mudou_em::text from privado.fatores_conhecidos where usuario_id = :'t14a') = current_setting('tad.m3'));
-- e: os fatores de uma administradora avisam os outros administradores; os
-- de um agente, nenhum.
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14e', 'e', 'totp', 'verified');
select pg_temp.tique();
select teste.ok('TAD14e a mudança de uma administradora avisa os outros administradores; a de um agente, nenhum',
  (select count(*) from public.fila_envios
    where detalhes ->> 'pessoa_afetada' = :'t14e' and detalhes ->> 'aviso' = 'fatores_mudaram'
      and destinatario_id = :'adm') > 0
  and (select count(*) from public.fila_envios
        where detalhes ->> 'pessoa_afetada' = :'t14e' and destinatario_id = :'t14e' and estado = 'pendente') > 0
  and not exists (select 1 from public.fila_envios
                   where detalhes ->> 'pessoa_afetada' = :'t14a' and destinatario_id <> :'t14a'));
-- g: o tique sem o gatilho.
select pg_temp.fator(:'t14g', 'totp', 'verified', interval '1 minute');
select set_config('tad.g0', (select count(*)::text from privado.fatores_conhecidos where usuario_id = :'t14g'), false);
select pg_temp.tique();
select teste.ok('TAD14g sem o gatilho, o tique grava a impressão e o mudou_em e avisa',
  current_setting('tad.g0') = '0'
  and (select count(*) from privado.fatores_conhecidos
        where usuario_id = :'t14g' and impressao = privado.impressao_dos_fatores(:'t14g')
          and mudou_em > now() - interval '1 minute' and avisado_em = mudou_em) > 0
  and (select count(*) from public.fila_envios
        where destinatario_id = :'t14g' and detalhes ->> 'pessoa_afetada' = :'t14g' and estado = 'pendente') > 0
  and exists (select 1 from public.auditoria where acao = 'segundo_fator_conjunto_mudou' and registro_id = :'t14g'
                 and depois ->> 'origem' = 'tique'));
-- h: nada de privado é executável pela sessão, e as tabelas não têm grant (PEND-301).
select teste.ok('TAD14h nenhuma função nova de privado é executável por anon, authenticated ou service_role',
  not exists (
    select 1
      from unnest(array['privado.segundo_fator_bloqueado(uuid)', 'privado.reautenticacao_recente_em(jsonb, timestamptz)',
                        'privado.motivo_do_fator_em(jsonb, timestamptz, timestamptz)', 'privado.fatores_crus(uuid)',
                        'privado.impressao_dos_fatores(uuid)', 'privado.relogio_dos_fatores(uuid)', 'privado.motivo_do_fator()',
                        'privado.sessao_reautenticada()', 'privado.reautenticacao_recente()', 'privado.exigir_reautenticacao()',
                        'privado.ultimo_email_de_aviso(uuid, text)',
                        'privado.avisar_seguranca_em_texto_fixo(uuid, text, timestamptz)',
                        'privado.conferir_fatores_conhecidos(integer)', 'privado.avisar_trocas_de_senha(integer)',
                        'privado.registrar_mudanca_de_fatores()', 'privado.registrar_troca_de_senha()']) f,
           unnest(array['anon', 'authenticated', 'service_role']) p
     where has_function_privilege(p, f, 'execute'))
  and not exists (
    select 1
      from unnest(array['privado.fatores_conhecidos', 'privado.senhas_trocadas', 'privado.trocas_de_senha_pendentes',
                        'privado.janelas_de_aviso']) t,
           unnest(array['anon', 'authenticated', 'service_role']) p,
           unnest(array['select', 'insert', 'update', 'delete']) d
     where has_table_privilege(p, t, d)));
-- i: a janela adia e não descarta.
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14i', 'i1', 'totp', 'verified');
select pg_temp.tique();
select set_config('tad.av1', (select avisado_em::text from privado.fatores_conhecidos where usuario_id = :'t14i'), false);
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14i', 'i2', 'totp', 'unverified');
select pg_temp.tique();
select teste.ok('TAD14i a segunda mudança na janela fica pendente, sem e-mail novo e sem suprimida',
  (select count(*) from privado.fatores_conhecidos where usuario_id = :'t14i' and avisado_em < mudou_em) > 0
  and pg_temp.emails(:'t14i', 'fatores_mudaram') = 1
  and not exists (select 1 from public.fila_envios where detalhes ->> 'pessoa_afetada' = :'t14i' and estado = 'suprimida'));
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes' where afetado_id = :'t14i';
update public.fila_envios set criado_em = criado_em - interval '11 minutes' where detalhes ->> 'pessoa_afetada' = :'t14i';
select pg_temp.tique();
select teste.ok('TAD14i depois da janela, um e-mail só, desde o aviso anterior, e a pessoa marcada',
  pg_temp.emails(:'t14i', 'fatores_mudaram') = 2
  and exists (select 1 from public.fila_envios
               where detalhes ->> 'pessoa_afetada' = :'t14i' and criado_em > now() - interval '1 minute'
                 and (detalhes ->> 'desde')::timestamptz = current_setting('tad.av1')::timestamptz)
  and (select count(*) from privado.fatores_conhecidos where usuario_id = :'t14i' and avisado_em = mudou_em) > 0);
-- j: o texto fixo, com o modelo trocado pelo dono e o nome trocado pela pessoa.
select set_config('tad.modelo', coalesce((select jsonb_build_object('assunto', assunto, 'corpo', corpo)::text
                                            from public.modelos_mensagem where codigo = 'aviso_conta_email'), ''), false);
update public.modelos_mensagem set assunto = 'FeedSM', corpo = 'Mensagem automática do FeedSM.' where codigo = 'aviso_conta_email';
update public.perfis set nome_exibicao = 'Nome Falso TAD' where id = :'t14j';
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14j', 'j', 'totp', 'verified');
select pg_temp.tique();
update public.modelos_mensagem set assunto = current_setting('tad.modelo')::jsonb ->> 'assunto',
                                   corpo = current_setting('tad.modelo')::jsonb ->> 'corpo'
 where codigo = 'aviso_conta_email' and current_setting('tad.modelo') <> '';
select set_config('tad.quando', (
  select to_char((f.detalhes ->> 'desde')::timestamptz
                   at time zone coalesce((select nullif(btrim(i.fuso), '') from public.instalacao i limit 1), 'America/Sao_Paulo'),
                 'DD/MM/YYYY "às" HH24:MI')
    from public.fila_envios f where f.destinatario_id = :'t14j' and f.detalhes ->> 'pessoa_afetada' = :'t14j'
   order by f.id desc limit 1), false);
select teste.ok('TAD14j o aviso sai com o texto fixo, e o dos administradores traz o e-mail da conta e não o nome',
  (select count(*) from public.fila_envios
    where destinatario_id = :'t14j' and detalhes ->> 'pessoa_afetada' = :'t14j'
      and assunto = 'Verificação em duas etapas alterada'
      and corpo = 'Os fatores da verificação em duas etapas da sua conta mudaram desde ' || current_setting('tad.quando')
                  || ': um aplicativo foi cadastrado, confirmado ou removido. Se não foi você, avise agora a '
                  || 'administração, porque alguém pode estar usando a sua sessão.'
                  || E'\n\nMensagem automática do FeedSM.') > 0
  and (select count(*) from public.fila_envios
        where destinatario_id = :'adm' and detalhes ->> 'pessoa_afetada' = :'t14j'
          and assunto = 'Verificação em duas etapas da conta ' || teste.em('tad34') || ' alterada'
          and position(teste.em('tad34') in corpo) > 0 and position('Nome Falso TAD' in corpo) = 0
          and position('Nome Falso TAD' in assunto) = 0) > 0);
-- k: a isenção do limite por hora.
insert into public.fila_envios (tipo_evento, canal, destino, assunto, corpo)
select 'incidente.atribuido', 'email', teste.em('tad35'), 'Assunto TAD', 'Corpo TAD' from generate_series(1, 20);
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14k', 'k', 'totp', 'verified');
select pg_temp.tique();
select teste.ok('TAD14k com 20 e-mails não isentos na hora, o aviso nasce pendente',
  (select count(*) from public.fila_envios where destino = teste.em('tad35') and tipo_evento <> 'conta.seguranca') = 20
  and (select count(*) from public.fila_envios
        where destinatario_id = :'t14k' and detalhes ->> 'pessoa_afetada' = :'t14k' and estado = 'pendente') > 0);
-- l: o gatilho não espera a trava da pessoa (R0021-48).
create extension if not exists dblink;
select set_config('tad.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect('tad_c1', current_setting('tad.conexao'));
select dblink_connect('tad_c2', current_setting('tad.conexao'));
select dblink_exec('tad_c1', 'set lock_timeout = ''10s''');
select dblink_exec('tad_c2', 'set lock_timeout = ''10s''');
select pg_temp.relogio(:'t14l', interval '30 days');
select dblink_exec('tad_c1', 'begin');
select dblink_exec('tad_c1', format($q$do $d$ begin
  perform pg_advisory_xact_lock(21021, hashtext(%L));
  perform 1 from privado.fatores_conhecidos where usuario_id = %L for update;
  perform 1 from public.perfis where id = %L for update;
end $d$$q$, :'t14l', :'t14l', :'t14l'));
set statement_timeout = '2s';
select set_config('tad.l1', pg_temp.medido(format(
  $q$insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (%L, 'l', 'totp', 'verified')$q$, :'t14l')), false);
reset statement_timeout;
select set_config('tad.l_ms', current_setting('tad.ms'), false);
select set_config('tad.l2', (privado.relogio_dos_fatores(:'t14l') is null)::text, false);
select dblink_exec('tad_c1', 'rollback');
select pg_temp.tique();
select teste.ok('TAD14l com a trava presa, o insert não espera (menos de 150 ms), o relógio fica divergente e a passada seguinte grava e avisa',
  current_setting('tad.l1') = 'ok' and current_setting('tad.l_ms')::numeric < 150 and current_setting('tad.l2') = 'true'
  and privado.relogio_dos_fatores(:'t14l') is not null
  and (select count(*) from public.fila_envios
        where destinatario_id = :'t14l' and detalhes ->> 'pessoa_afetada' = :'t14l' and estado = 'pendente') > 0,
  current_setting('tad.l1') || ' ' || current_setting('tad.l_ms') || ' ms ' || current_setting('tad.l2'));
-- m: a ordem do tique: a trava da pessoa antes da trava de linha.
select pg_temp.relogio(:'t14m', interval '30 days');
select pg_temp.fator(:'t14m', 'totp', 'verified', interval '1 minute');
select dblink_exec('tad_c1', 'begin');
select dblink_exec('tad_c1', format('do $d$ begin perform pg_advisory_xact_lock(21021, hashtext(%L)); end $d$', :'t14m'));
select dblink_exec('tad_c2', 'begin');
select dblink_exec('tad_c2', 'do $d$ begin perform privado.conferir_fatores_conhecidos(5000); end $d$');
create function pg_temp.travar_linha(p_uid uuid) returns text language plpgsql as $$
declare
  n integer;
begin
  perform 1 from privado.fatores_conhecidos k where k.usuario_id = p_uid for update nowait;
  get diagnostics n = row_count;
  return n::text;
exception when others then
  return sqlstate;
end $$;
select set_config('tad.m', pg_temp.travar_linha(:'t14m'), false);
select dblink_exec('tad_c2', 'rollback');
select dblink_exec('tad_c1', 'rollback');
select teste.ok('TAD14m o tique não trava a linha de quem ele não pegou a trava',
  current_setting('tad.m') = '1', current_setting('tad.m'));
-- n: o reenvio não move a janela (R0021-46).
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14n', 'n1', 'totp', 'verified');
select pg_temp.tique();
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t14n', 'n2', 'totp', 'unverified');
select pg_temp.tique();
select set_config('tad.n_proprio', (select id::text from public.fila_envios
  where destinatario_id = :'t14n' and detalhes ->> 'pessoa_afetada' = :'t14n' order by id limit 1), false);
select set_config('tad.n_adm', (select id::text from public.fila_envios
  where destinatario_id = :'adm' and detalhes ->> 'pessoa_afetada' = :'t14n' order by id limit 1), false);
update public.fila_envios set estado = 'falhou', criado_em = criado_em - interval '11 minutes'
 where id = current_setting('tad.n_proprio')::bigint;
update public.fila_envios set estado = 'dead_letter', criado_em = criado_em - interval '11 minutes'
 where id = current_setting('tad.n_adm')::bigint;
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes' where afetado_id = :'t14n';
select set_config('tad.n_janela', (select max(ultimo_email_em)::text from privado.janelas_de_aviso where afetado_id = :'t14n'), false);
set role authenticated;
select teste.como_reautenticado(:'adm');
select public.reenviar_envio(current_setting('tad.n_proprio')::bigint);
select public.reenviar_envio(current_setting('tad.n_adm')::bigint);
reset role;
select set_config('tad.n_ok', (
  (select count(*) from public.fila_envios
    where id in (current_setting('tad.n_proprio')::bigint, current_setting('tad.n_adm')::bigint)
      and estado not in ('falhou', 'dead_letter')) = 2
  and (select count(*) from privado.janelas_de_aviso where afetado_id = :'t14n') > 0
  and (select max(ultimo_email_em)::text from privado.janelas_de_aviso where afetado_id = :'t14n') = current_setting('tad.n_janela'))::text,
  false);
select set_config('tad.n_antes', pg_temp.emails(:'t14n', 'fatores_mudaram')::text, false);
select pg_temp.tique();
select teste.ok('TAD14n o reenvio não move a janela, e a passada seguinte manda a mudança pendente',
  current_setting('tad.n_ok') = 'true'
  and pg_temp.emails(:'t14n', 'fatores_mudaram') > current_setting('tad.n_antes')::bigint
  and (select count(*) from public.fila_envios
        where destinatario_id = :'t14n' and detalhes ->> 'pessoa_afetada' = :'t14n'
          and id > current_setting('tad.n_proprio')::bigint and criado_em > now() - interval '1 minute') > 0
  and (select count(*) from privado.fatores_conhecidos where usuario_id = :'t14n' and avisado_em = mudou_em) > 0,
  current_setting('tad.n_ok') || ' ' || current_setting('tad.n_antes'));

-- ---------------------------------------------------------------------
-- TAD16: a troca de senha (R0021-39, R0021-49)
-- ---------------------------------------------------------------------
create function pg_temp.senhas() returns void language sql as $$
  select privado.avisar_trocas_de_senha(5000);
$$;
-- a: o update de encrypted_password só marca.
update auth.users set encrypted_password = md5('tad16a-1') where id = :'t16a';
select teste.ok('TAD16a a troca de senha marca a pessoa e não avisa nem grava trilha',
  (select count(*) from privado.senhas_trocadas
    where usuario_id = :'t16a' and trocada_em > now() - interval '1 minute'
      and (avisado_em is null or avisado_em < trocada_em)) > 0
  and not exists (select 1 from public.fila_envios where destinatario_id = :'t16a' or detalhes ->> 'pessoa_afetada' = :'t16a')
  and not exists (select 1 from public.notificacoes_app where destinatario_id = :'t16a')
  and not exists (select 1 from public.auditoria where registro_id = :'t16a' and tabela = 'auth.users'));
-- b: outra coluna e o mesmo valor não marcam.
update auth.users set encrypted_password = md5('tad16b-1') where id = :'t16b';
delete from privado.senhas_trocadas where usuario_id = :'t16b';
update auth.users set email = teste.em('tad41.novo') where id = :'t16b';
update auth.users set last_sign_in_at = now() where id = :'t16b';
update auth.users set encrypted_password = encrypted_password where id = :'t16b';
select teste.ok('TAD16b outra coluna e o mesmo valor não marcam',
  not exists (select 1 from privado.senhas_trocadas where usuario_id = :'t16b')
  and not exists (select 1 from privado.trocas_de_senha_pendentes where usuario_id = :'t16b'));
-- c: a passada grava a trilha e avisa; a administradora avisa os outros administradores.
update auth.users set encrypted_password = md5('tad16c-1') where id = :'t16c';
select pg_temp.senhas();
select teste.ok('TAD16c a passada grava a trilha e avisa; a administradora avisa os outros, o agente só a si',
  exists (select 1 from public.auditoria where acao = 'senha_trocada' and registro_id = :'t16c')
  and (select count(*) from public.fila_envios
        where destinatario_id = :'t16c' and detalhes ->> 'pessoa_afetada' = :'t16c' and detalhes ->> 'aviso' = 'senha_trocada'
          and estado = 'pendente' and assunto = 'Senha da sua conta alterada') > 0
  and (select count(*) from public.fila_envios
        where destinatario_id = :'adm' and detalhes ->> 'pessoa_afetada' = :'t16c' and detalhes ->> 'aviso' = 'senha_trocada') > 0
  and (select count(*) from public.fila_envios
        where destinatario_id = :'t16a' and detalhes ->> 'pessoa_afetada' = :'t16a' and detalhes ->> 'aviso' = 'senha_trocada') > 0
  and not exists (select 1 from public.fila_envios where detalhes ->> 'pessoa_afetada' = :'t16a' and destinatario_id <> :'t16a'));
-- d: a janela e a idempotência; um aviso de fatores na janela não segura o de senha.
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (:'t16d', 'd', 'totp', 'verified');
select pg_temp.tique();
update auth.users set encrypted_password = md5('tad16d-1') where id = :'t16d';
select pg_temp.senhas();
select set_config('tad.d1', pg_temp.emails(:'t16d', 'senha_trocada')::text, false);
select pg_temp.senhas();
select set_config('tad.d2', pg_temp.emails(:'t16d', 'senha_trocada')::text, false);
update auth.users set encrypted_password = md5('tad16d-2') where id = :'t16d';
select pg_temp.senhas();
select set_config('tad.d3', (
  pg_temp.emails(:'t16d', 'senha_trocada') = 1
  and (select count(*) from privado.senhas_trocadas where usuario_id = :'t16d' and avisado_em < trocada_em) > 0
  and not exists (select 1 from public.fila_envios where detalhes ->> 'pessoa_afetada' = :'t16d' and estado = 'suprimida'))::text,
  false);
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes'
 where afetado_id = :'t16d' and aviso = 'senha_trocada';
update public.fila_envios set criado_em = criado_em - interval '11 minutes'
 where detalhes ->> 'pessoa_afetada' = :'t16d' and detalhes ->> 'aviso' = 'senha_trocada';
select pg_temp.senhas();
select teste.ok('TAD16d a segunda passada não repete, a troca na janela espera e sai depois dela',
  current_setting('tad.d1') = '1' and current_setting('tad.d2') = '1' and current_setting('tad.d3') = 'true'
  and pg_temp.emails(:'t16d', 'fatores_mudaram') > 0
  and pg_temp.emails(:'t16d', 'senha_trocada') = 2
  and (select count(*) from privado.senhas_trocadas where usuario_id = :'t16d' and avisado_em = trocada_em) > 0,
  current_setting('tad.d1') || ' ' || current_setting('tad.d2') || ' ' || current_setting('tad.d3'));
-- e: a troca com a trava ocupada vai para as pendentes e o tique consolida.
select dblink_exec('tad_c1', 'begin');
select dblink_exec('tad_c1', format('do $d$ begin perform pg_advisory_xact_lock(21021, hashtext(%L)); end $d$', :'t16e'));
set statement_timeout = '2s';
select set_config('tad.e1', pg_temp.medido(format(
  $q$update auth.users set encrypted_password = md5('tad16e-1') where id = %L$q$, :'t16e')), false);
reset statement_timeout;
select set_config('tad.e_ms', current_setting('tad.ms'), false);
select set_config('tad.e2', (
  (select count(*) from privado.trocas_de_senha_pendentes where usuario_id = :'t16e') > 0
  and not exists (select 1 from privado.senhas_trocadas where usuario_id = :'t16e'))::text, false);
select dblink_exec('tad_c1', 'rollback');
select pg_temp.senhas();
select teste.ok('TAD16e com a trava ocupada, a troca termina sem esperar (menos de 150 ms), fica nas pendentes e o tique consolida e avisa',
  current_setting('tad.e1') = 'ok' and current_setting('tad.e_ms')::numeric < 150 and current_setting('tad.e2') = 'true'
  and not exists (select 1 from privado.trocas_de_senha_pendentes where usuario_id = :'t16e')
  and (select count(*) from privado.senhas_trocadas where usuario_id = :'t16e' and avisado_em = trocada_em) > 0
  and pg_temp.emails(:'t16e', 'senha_trocada') > 0,
  current_setting('tad.e1') || ' ' || current_setting('tad.e_ms') || ' ms ' || current_setting('tad.e2'));

-- ---------------------------------------------------------------------
-- TAD18: os gatilhos com trava de relação presa (R020A-01). Outra conexão
-- segura `access exclusive` numa tabela que o gatilho grava, como uma DDL
-- faria; com o lock_timeout dos gatilhos (20261221100000), a operação do
-- Auth termina bem antes do statement_timeout, sem a marca que dependia da
-- tabela presa. Sem ele, espera até o prazo e é cancelada (Prova 61). A
-- conexão solta a trava antes de qualquer leitura da tabela aqui.
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, teste.em('tad' || right(u, 2)) from unnest(array[:'t18a', :'t18b', :'t18c']) u;
-- a: privado.fatores_conhecidos presa: nada no relógio, a trilha gravada.
select dblink_exec('tad_c1', 'begin');
select dblink_exec('tad_c1', 'lock table privado.fatores_conhecidos in access exclusive mode');
set statement_timeout = '2s';
select set_config('tad.a1', pg_temp.medido(format(
  $q$insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (%L, 'a', 'totp', 'verified')$q$, :'t18a')), false);
reset statement_timeout;
select set_config('tad.a_ms', current_setting('tad.ms'), false);
select dblink_exec('tad_c1', 'rollback');
select teste.ok('TAD18a com privado.fatores_conhecidos presa, o insert do fator termina em menos de 1 s, sem relógio e com a trilha',
  current_setting('tad.a1') = 'ok' and current_setting('tad.a_ms')::numeric < 1000
  and (select count(*) from auth.mfa_factors where user_id = :'t18a') > 0
  and not exists (select 1 from privado.fatores_conhecidos where usuario_id = :'t18a')
  and (select count(*) from public.auditoria
        where acao = 'segundo_fator_conjunto_mudou' and registro_id = :'t18a' and depois ->> 'origem' = 'gatilho') > 0,
  current_setting('tad.a1') || ' ' || current_setting('tad.a_ms') || ' ms');
-- b: privado.senhas_trocadas presa: a marca vai para as pendentes.
select dblink_exec('tad_c1', 'begin');
select dblink_exec('tad_c1', 'lock table privado.senhas_trocadas in access exclusive mode');
set statement_timeout = '2s';
select set_config('tad.b1', pg_temp.medido(format(
  $q$update auth.users set encrypted_password = md5('tad18b-1') where id = %L$q$, :'t18b')), false);
reset statement_timeout;
select set_config('tad.b_ms', current_setting('tad.ms'), false);
select dblink_exec('tad_c1', 'rollback');
select teste.ok('TAD18b com privado.senhas_trocadas presa, a troca de senha termina em menos de 1 s e a marca fica nas pendentes',
  current_setting('tad.b1') = 'ok' and current_setting('tad.b_ms')::numeric < 1000
  and (select count(*) from auth.users where id = :'t18b' and encrypted_password = md5('tad18b-1')) > 0
  and (select count(*) from privado.trocas_de_senha_pendentes where usuario_id = :'t18b') > 0
  and not exists (select 1 from privado.senhas_trocadas where usuario_id = :'t18b'),
  current_setting('tad.b1') || ' ' || current_setting('tad.b_ms') || ' ms');
-- c: public.auditoria presa: o relógio gravado, sem a trilha.
select dblink_exec('tad_c1', 'begin');
select dblink_exec('tad_c1', 'lock table public.auditoria in access exclusive mode');
set statement_timeout = '2s';
select set_config('tad.c1', pg_temp.medido(format(
  $q$insert into auth.mfa_factors (user_id, friendly_name, factor_type, status) values (%L, 'c', 'totp', 'verified')$q$, :'t18c')), false);
reset statement_timeout;
select set_config('tad.c_ms', current_setting('tad.ms'), false);
select dblink_exec('tad_c1', 'rollback');
select teste.ok('TAD18c com public.auditoria presa, o insert do fator termina em menos de 1 s, com o relógio e sem a trilha',
  current_setting('tad.c1') = 'ok' and current_setting('tad.c_ms')::numeric < 1000
  and (select count(*) from privado.fatores_conhecidos
        where usuario_id = :'t18c' and impressao = privado.impressao_dos_fatores(:'t18c')) > 0
  and not exists (select 1 from public.auditoria where registro_id = :'t18c'),
  current_setting('tad.c1') || ' ' || current_setting('tad.c_ms') || ' ms');
-- A marca pendente da pessoa sem perfil não fica para outro arquivo.
delete from privado.trocas_de_senha_pendentes where usuario_id = :'t18b';
select dblink_disconnect('tad_c1');
select dblink_disconnect('tad_c2');

-- ---------------------------------------------------------------------
-- TAD17: a carga inicial da migração 2 sobre fatores que já existem
-- (R020A-02). Os fatores entram sem o gatilho; o bloco `do $carga$` da
-- migração, lido do arquivo em uso, roda de novo: grava para quem não tem
-- linha a impressão de agora, mudou_em no maior created_at ou updated_at e
-- avisado_em igual, não toca a linha que já existe, e a passada seguinte
-- do tique não avisa ninguém.
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, teste.em('tad' || right(u, 2)) from unnest(array[:'t17a', :'t17b', :'t17c']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa TAD ' || right(u, 2), teste.em('tad' || right(u, 2)) from unnest(array[:'t17a', :'t17b', :'t17c']) u;
select set_config('tad.t17_a', (date_trunc('second', now()) - interval '40 days')::text, false);
select set_config('tad.t17_b1', (date_trunc('second', now()) - interval '50 days')::text, false);
select set_config('tad.t17_b2', (date_trunc('second', now()) - interval '3 days' + interval '0.123456 seconds')::text, false);
select set_config('tad.t17_b3', (date_trunc('second', now()) - interval '10 days')::text, false);
set session_replication_role = replica;
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, created_at, updated_at) values
  (:'t17a', 'a', 'totp', 'verified', current_setting('tad.t17_a')::timestamptz, current_setting('tad.t17_a')::timestamptz),
  (:'t17b', 'b1', 'totp', 'verified', current_setting('tad.t17_b1')::timestamptz, current_setting('tad.t17_b2')::timestamptz),
  (:'t17b', 'b2', 'totp', 'unverified', current_setting('tad.t17_b3')::timestamptz, current_setting('tad.t17_b3')::timestamptz),
  (:'t17c', 'c', 'totp', 'verified', current_setting('tad.t17_a')::timestamptz, current_setting('tad.t17_a')::timestamptz);
set session_replication_role = origin;
-- c: a linha que o gatilho já gravou, com mudou_em diferente do da carga.
select pg_temp.relogio(:'t17c', interval '1 day');
select set_config('tad.t17_c', (select row(impressao, mudou_em, avisado_em)::text
                                  from privado.fatores_conhecidos where usuario_id = :'t17c'), false);
select set_config('tad.t17_antes', (select count(*)::text from privado.fatores_conhecidos
                                     where usuario_id in (:'t17a', :'t17b')), false);
\i :carga_dos_fatores
select teste.ok('TAD17a a carga grava a impressão de agora, mudou_em no maior created_at ou updated_at e avisado_em igual',
  current_setting('tad.t17_antes') = '0'
  and (select count(*) from privado.fatores_conhecidos
        where usuario_id = :'t17a' and impressao = privado.impressao_dos_fatores(:'t17a')
          and mudou_em = current_setting('tad.t17_a')::timestamptz and avisado_em = mudou_em) > 0
  and (select count(*) from privado.fatores_conhecidos
        where usuario_id = :'t17b' and impressao = privado.impressao_dos_fatores(:'t17b')
          and mudou_em = current_setting('tad.t17_b2')::timestamptz and avisado_em = mudou_em) > 0,
  current_setting('tad.t17_antes'));
select teste.ok('TAD17b a carga não toca a linha que o gatilho já gravou',
  (select count(*) from privado.fatores_conhecidos
    where usuario_id = :'t17c' and row(impressao, mudou_em, avisado_em)::text = current_setting('tad.t17_c')) > 0);
select pg_temp.tique();
select teste.ok('TAD17c a passada do tique depois da carga não avisa nem regrava',
  (select count(*) from public.perfis where id in (:'t17a', :'t17b', :'t17c') and ativo) = 3
  and pg_temp.emails(:'t17a', 'fatores_mudaram') + pg_temp.emails(:'t17b', 'fatores_mudaram')
      + pg_temp.emails(:'t17c', 'fatores_mudaram') = 0
  and not exists (select 1 from public.notificacoes_app where destinatario_id in (:'t17a', :'t17b', :'t17c'))
  and (select count(*) from privado.fatores_conhecidos
        where usuario_id = :'t17b' and mudou_em = current_setting('tad.t17_b2')::timestamptz) > 0);

-- ---------------------------------------------------------------------
-- TAD19: o id_evento do aviso de texto fixo não depende do fuso da conexão
-- (R020A-05). A mesma marca, avisada por duas conexões com fusos
-- diferentes depois da janela, dá o mesmo id_evento: o segundo insert cai
-- no `on conflict` e não sai e-mail novo. A fila também recua, para a
-- Prova 60 (janela lida da fila) não mascarar esta.
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values (:'t19', teste.em('tad56'));
insert into public.perfis (id, nome, email) values (:'t19', 'Pessoa TAD 56', teste.em('tad56'));
insert into privado.senhas_trocadas (usuario_id, trocada_em)
values (:'t19', date_trunc('second', now()) - interval '1 hour' + interval '0.5 seconds');
set timezone = 'America/Sao_Paulo';
select set_config('tad.r1', privado.avisar_seguranca_em_texto_fixo(:'t19', 'senha_trocada', null), false);
reset timezone;
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes' where afetado_id = :'t19';
update public.fila_envios set criado_em = criado_em - interval '11 minutes' where detalhes ->> 'pessoa_afetada' = :'t19';
set timezone = 'Asia/Tokyo';
select set_config('tad.r2', privado.avisar_seguranca_em_texto_fixo(:'t19', 'senha_trocada', null), false);
reset timezone;
select teste.ok('TAD19a a mesma marca avisada em dois fusos dá o mesmo id_evento e um e-mail só',
  current_setting('tad.r1') = 'enviado' and current_setting('tad.r2') = 'enviado'
  and pg_temp.emails(:'t19', 'senha_trocada') = 1
  and (select count(*) from public.notificacoes_app where destinatario_id = :'t19') = 1,
  current_setting('tad.r1') || ' ' || current_setting('tad.r2') || ' ' || pg_temp.emails(:'t19', 'senha_trocada')::text);
update privado.senhas_trocadas set avisado_em = trocada_em where usuario_id = :'t19';

-- ---------------------------------------------------------------------
-- TAD20 (0.20.3, PEND-308): public.ler_modo_de_cadastro, só para o
-- administrador ativo com o MFA satisfeito (20261222100500). A Prova 67
-- tira a guarda do papel (falha só a TAD20b) e a 68 a do MFA (só a TAD20c).
-- ---------------------------------------------------------------------
select set_config('tad.convites', (select coalesce(convites_ativos, false)::text from public.instalacao limit 1), false);
update public.instalacao set convites_ativos = false;
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('tad.m1', public.ler_modo_de_cadastro()::text, false);
reset role;
update public.instalacao set convites_ativos = true;
set role authenticated;
select teste.como(:'adm', 'aal1');
select set_config('tad.m2', public.ler_modo_de_cadastro()::text, false);
select teste.como(:'ag', 'aal2');
select set_config('tad.m3', teste.estado('select public.ler_modo_de_cadastro()'), false);
select teste.como(:'aud', 'aal2');
select set_config('tad.m4', teste.estado('select public.ler_modo_de_cadastro()'), false);
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('tad.mfa_papeis', (select coalesce(mfa_obrigatorio_papeis, '{}')::text from public.instalacao limit 1), false);
update public.instalacao set mfa_obrigatorio_papeis = array['administrador'];
set role authenticated;
select teste.como(:'adm', 'aal1');
select set_config('tad.m5', teste.estado('select public.ler_modo_de_cadastro()'), false);
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('tad.mfa_papeis')::text[],
                             convites_ativos = current_setting('tad.convites')::boolean;
select teste.ok('TAD20a o administrador lê o modo de cadastro da instalação, nos dois valores',
  current_setting('tad.m1')::jsonb = '{"convites_ativos": false}'::jsonb
  and current_setting('tad.m2')::jsonb = '{"convites_ativos": true}'::jsonb,
  current_setting('tad.m1') || ' ' || current_setting('tad.m2'));
select teste.ok('TAD20b o agente e a auditora não leem',
  current_setting('tad.m3') = '42501' and current_setting('tad.m4') = '42501',
  current_setting('tad.m3') || ' ' || current_setting('tad.m4'));
select teste.ok('TAD20c o administrador em aal1 com MFA exigido não lê',
  current_setting('tad.m5') = '42501', current_setting('tad.m5'));
select teste.ok('TAD20d só authenticated executa, e a coluna continua fora do select da sessão',
  has_function_privilege('authenticated', 'public.ler_modo_de_cadastro()', 'execute')
  and not has_function_privilege('anon', 'public.ler_modo_de_cadastro()', 'execute')
  and not has_function_privilege('service_role', 'public.ler_modo_de_cadastro()', 'execute')
  and not has_column_privilege('authenticated', 'public.instalacao', 'convites_ativos', 'select')
  and not has_column_privilege('anon', 'public.instalacao', 'convites_ativos', 'select'));

-- TAD20e (R0203-02): a conta inativa e a sessão anterior ao corte
-- (perfis.sessoes_encerradas_em, RF-349) não leem o modo de cadastro, mesmo
-- com o papel de administrador e em aal2. Duas pessoas novas, só daqui: a
-- inativa e a do corte, que lê com a sessão nova (o controle) e não lê com
-- a anterior. As duas saem sem o papel e inativas no fim. A guarda
-- `privado.usuario_ativo()` de ler_modo_de_cadastro repete a que
-- privado.tem_papel já aplica (por privado.papeis_atuais): a Prova 13, que
-- tira o corte de usuario_ativo, derruba a TAD20e, e a 77, que tira
-- `p.ativo` de usuario_ativo, também (com AUT12, AUT13 e a m6); tirar só a
-- linha da leitura não muda o resultado (a TAD20e continua passando pela
-- guarda do papel).
\set t20ina 'c2100000-0000-0000-0000-000000000057'
\set t20cor 'c2100000-0000-0000-0000-000000000058'
reset role;
select set_config('request.jwt.claims', '', false);
insert into auth.users (id, email)
select u::uuid, teste.em('tad' || right(u, 2)) from unnest(array[:'t20ina', :'t20cor']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa TAD ' || right(u, 2), teste.em('tad' || right(u, 2)) from unnest(array[:'t20ina', :'t20cor']) u;
insert into public.papeis_usuario (usuario_id, papel) values (:'t20ina', 'administrador'), (:'t20cor', 'administrador');
update public.perfis set ativo = false, desativado_em = now() where id = :'t20ina';
update public.perfis set sessoes_encerradas_em = now() - interval '1 minute' where id = :'t20cor';
set role authenticated;
select teste.como(:'t20ina', 'aal2');
select set_config('tad.m6', teste.estado('select public.ler_modo_de_cadastro()'), false);
select teste.como_sessao(:'t20cor', extract(epoch from now()) - 600);
select set_config('tad.m7', teste.estado('select public.ler_modo_de_cadastro()'), false);
select teste.como_sessao(:'t20cor', extract(epoch from now()) - 5);
select set_config('tad.m8', teste.estado('select public.ler_modo_de_cadastro()'), false);
reset role;
select set_config('request.jwt.claims', '', false);
delete from public.papeis_usuario where usuario_id in (:'t20ina', :'t20cor');
update public.perfis set ativo = false, desativado_em = now() where id = :'t20cor';
select teste.ok('TAD20e a conta inativa e a sessão anterior ao corte não leem; a sessão nova lê',
  current_setting('tad.m6') = '42501' and current_setting('tad.m7') = '42501' and current_setting('tad.m8') = 'ok',
  'inativa ' || current_setting('tad.m6') || ' / anterior ao corte ' || current_setting('tad.m7')
    || ' / sessão nova ' || current_setting('tad.m8'));

-- TAD21 (PEND-283, spec 0021, emenda da PEND-283): a troca de papéis
-- conferida no banco, public.definir_papeis_usuario_conferidos
-- (20261223200200). Uma administradora (aal2) e duas pessoas só daqui; as
-- trocas são entre papéis de escrita (agente, coordenador, gestor de
-- mudanças), sem papel privilegiado: nenhuma reautenticação nem aviso entra
-- no caminho. A administradora sai sem o papel no fim.
--   TAD21a: os esperados iguais aos atuais gravam os novos;
--   TAD21b: os esperados de antes da troca recusam com 40001 e nada muda;
--   TAD21c: quem não administra recebe 42501, nunca 40001 (o conflito não
--     vira oráculo dos papéis), e os esperados nulos, 22023;
--   TAD21d: duas gravações da mesma ficha carregada por duas conexões de
--     verdade pelo dblink: a 2 espera a trava da 1, e, depois do commit da
--     1, recusa com 40001; ficam os papéis da 1.
-- A Prova 87 troca a comparação por um if falso (TAD21b e TAD21d); a 88
-- tira a trava da função nova, e a 2 lê os papéis antes do commit da 1,
-- passa na comparação e grava por cima (TAD21d); a 89 tira a guarda da
-- administração, e o agente recebe o 40001 (TAD21c).
\set t21adm 'c2100000-0000-0000-0000-000000000060'
\set t21a   'c2100000-0000-0000-0000-000000000061'
\set t21d   'c2100000-0000-0000-0000-000000000062'
reset role;
select set_config('request.jwt.claims', '', false);
insert into auth.users (id, email)
select u::uuid, teste.em('tad' || right(u, 2)) from unnest(array[:'t21adm', :'t21a', :'t21d']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa TAD ' || right(u, 2), teste.em('tad' || right(u, 2)) from unnest(array[:'t21adm', :'t21a', :'t21d']) u;
insert into public.papeis_usuario (usuario_id, papel)
values (:'t21adm', 'administrador'), (:'t21a', 'agente'), (:'t21d', 'agente');
create function pg_temp.papeis_de(p uuid) returns text language sql as $$
  select coalesce(string_agg(pu.papel, ',' order by pu.papel), '') from public.papeis_usuario pu
   where pu.usuario_id = p and pu.papel <> 'solicitante';
$$;
set role authenticated;
select teste.como(:'t21adm', 'aal2');
select set_config('tad.p1', teste.estado(format(
  'select public.definir_papeis_usuario_conferidos(%L, array[''agente''], array[''coordenador''], false)', :'t21a')), false);
select set_config('tad.p2', teste.estado(format(
  'select public.definir_papeis_usuario_conferidos(%L, array[''agente''], array[''gestor_de_mudancas''], false)', :'t21a')), false);
select set_config('tad.p3', teste.estado(format(
  'select public.definir_papeis_usuario_conferidos(%L, null, array[''agente''], false)', :'t21a')), false);
select teste.como(:'ag', 'aal2');
select set_config('tad.p4', teste.estado(format(
  'select public.definir_papeis_usuario_conferidos(%L, array[''agente''], array[''agente''], false)', :'t21a')), false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('TAD21a os esperados iguais aos atuais gravam os novos',
  current_setting('tad.p1') = 'ok', current_setting('tad.p1'));
select teste.ok('TAD21b os esperados de antes da troca recusam com 40001 e nada muda',
  current_setting('tad.p2') = '40001' and pg_temp.papeis_de(:'t21a') = 'coordenador',
  current_setting('tad.p2') || ' / ' || pg_temp.papeis_de(:'t21a'));
select teste.ok('TAD21c quem não administra recebe 42501, nunca o conflito; os esperados nulos, 22023',
  current_setting('tad.p4') = '42501' and current_setting('tad.p3') = '22023',
  current_setting('tad.p4') || ' / ' || current_setting('tad.p3'));

select set_config('tad.conexao21', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect('t21_c1', current_setting('tad.conexao21'));
select dblink_connect('t21_c2', current_setting('tad.conexao21'));
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['t21_c1', 't21_c2']) c;
select dblink_exec(c, format('do $d$ begin perform teste.como(%L, ''aal2''); end $d$', :'t21adm'))
  from unnest(array['t21_c1', 't21_c2']) c;
select dblink_exec(c, 'set role authenticated') from unnest(array['t21_c1', 't21_c2']) c;
select set_config('tad.pid21', (select pid::text from dblink('t21_c2', 'select pg_backend_pid()') as t (pid int)), false);
select dblink_exec('t21_c1', 'begin');
select dblink_exec('t21_c1', format($q$do $d$ begin
  perform public.definir_papeis_usuario_conferidos(%L, array['agente'], array['coordenador'], false);
end $d$$q$, :'t21d'));
select dblink_send_query('t21_c2', format($q$do $d$ begin
  perform public.definir_papeis_usuario_conferidos(%L, array['agente'], array['gestor_de_mudancas'], false);
end $d$$q$, :'t21d'));
create function pg_temp.esperou21(p_pid int) returns boolean language plpgsql as $$
declare
  v_ate timestamptz := clock_timestamp() + interval '5 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    if exists (select 1 from pg_stat_activity a where a.pid = p_pid and a.wait_event_type = 'Lock') then
      return true;
    end if;
    if dblink_is_busy('t21_c2') = 0 or clock_timestamp() > v_ate then
      return false;
    end if;
    perform pg_sleep(0.01);
  end loop;
end;
$$;
select set_config('tad.e21', pg_temp.esperou21(current_setting('tad.pid21')::int)::text, false);
select dblink_exec('t21_c1', 'commit');
select set_config('tad.r21', coalesce((select t.r from dblink_get_result('t21_c2', false) as t (r text) limit 1), ''), false);
select set_config('tad.r21', current_setting('tad.r21') || '|' || dblink_error_message('t21_c2'), false);
select 1 from dblink_get_result('t21_c2', false) as t (r text);
select dblink_disconnect('t21_c1');
select dblink_disconnect('t21_c2');
select teste.ok('TAD21d duas gravações da mesma ficha carregada: a segunda espera a trava e recusa com 40001',
  current_setting('tad.e21') = 'true' and current_setting('tad.r21') like '%papéis alterados%'
  and pg_temp.papeis_de(:'t21d') = 'coordenador',
  current_setting('tad.e21') || ' / ' || current_setting('tad.r21') || ' / ' || pg_temp.papeis_de(:'t21d'));
delete from public.papeis_usuario where usuario_id = :'t21adm';
update public.perfis set ativo = false, desativado_em = now() where id = :'t21adm';

-- TAD22 (PEND-353, spec 0021, emenda da PEND-353; revisão da 0.21.0,
-- R0210c-09): a trava da linha do perfil para gravar
-- (privado.perfil_para_gravar, 20261224100000) e a do teto do segundo
-- fator (20261224100100) não esperam o `for key share` que a chave
-- estrangeira de quem é avisado (notificacoes_app, janelas_de_aviso,
-- fila_envios) ou registrado como concedente (papeis_usuario.concedido_por)
-- pega na linha que a outra transação travou. Duas conexões de verdade pelo
-- dblink: a 1 abre a transação, chama a RPC até o fim e fica aberta; a 2
-- chama a outra RPC por dblink_send_query, e o ensaio espera por até 6 s
-- que ela termine, olhando pg_stat_activity a cada volta (espera de trava
-- de linha: wait_event_type Lock com wait_event transactionid ou tuple; a
-- espera da trava consultiva do e-mail, que só a Prova 23 provoca, não
-- conta). Depois as duas desfazem: as mesmas fixtures servem a todos os casos.
-- Cada verificação exige o efeito das duas chamadas (os papéis gravados,
-- o teto `true`), para não passar no vazio numa recusa.
--   TAD22a P1: a1 tira o papel de administrador de b1; a2, o de b2 (cada
--     troca avisa os administradores, a outra pessoa travada inclusive);
--   TAD22b mútuo: a1 acrescenta coordenador a a2, e a2 a a1 (sem papel
--     privilegiado: só o concedido_por cruza);
--   TAD22c P2: a1 tira o administrador de b1 primeiro, o teto de x depois;
--   TAD22d P2 na ordem inversa: o teto de x, depois a troca de b1;
--   TAD22e o teto de x e o de y (cada teto avisa o outro administrador).
-- Com o modo antigo, a 2 espera a trava da 1 (a aresta do ciclo que, com
-- as duas trocando de ordem, vira o 40P01 da revisão). A Prova 90 devolve
-- perfil_para_gravar ao modo antigo (TAD22b a TAD22d; desde a PEND-358, as
-- duas trocas da TAD22a tiram administrador e passam em série pela trava
-- dos administradores, a espera consultiva que o caso aceita); a 91, o teto
-- (TAD22c a TAD22e).
\set t22a1 'c2100000-0000-0000-0000-000000000070'
\set t22b1 'c2100000-0000-0000-0000-000000000071'
\set t22a2 'c2100000-0000-0000-0000-000000000072'
\set t22b2 'c2100000-0000-0000-0000-000000000073'
\set t22x  'c2100000-0000-0000-0000-000000000074'
\set t22y  'c2100000-0000-0000-0000-000000000075'
reset role;
select set_config('request.jwt.claims', '', false);
insert into auth.users (id, email)
select u::uuid, teste.em('tad' || right(u, 2))
  from unnest(array[:'t22a1', :'t22b1', :'t22a2', :'t22b2', :'t22x', :'t22y']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa TAD ' || right(u, 2), teste.em('tad' || right(u, 2))
  from unnest(array[:'t22a1', :'t22b1', :'t22a2', :'t22b2', :'t22x', :'t22y']) u;
insert into public.papeis_usuario (usuario_id, papel)
select u::uuid, 'administrador' from unnest(array[:'t22a1', :'t22b1', :'t22a2', :'t22b2', :'t22x', :'t22y']) u;
insert into public.eventos_limite (chave)
select 'segundo_fator_dia:' || u from unnest(array[:'t22x', :'t22y']) u, generate_series(1, 50);

select dblink_connect('t22_c1', current_setting('tad.conexao21'));
select dblink_connect('t22_c2', current_setting('tad.conexao21'));
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['t22_c1', 't22_c2']) c;
select set_config('tad.pid22', (select pid::text from dblink('t22_c2', 'select pg_backend_pid()') as t (pid int)), false);
-- Os claims de quem chama: o administrador reautenticado (a troca de papéis
-- privilegiados pede o código recente) ou a pessoa do teto.
create function pg_temp.t22_quem(p_uid text, p_teto boolean) returns text language sql as $$
  select case when p_teto then format('do $d$ begin perform teste.como(%L, ''aal1''); end $d$', p_uid)
              else format('do $d$ begin perform teste.como_reautenticado(%L); end $d$', p_uid) end;
$$;
create function pg_temp.t22_papeis(p_usuario text, p_esperados text, p_novos text) returns text language sql as $$
  select format('select public.definir_papeis_usuario_conferidos(%L, %s, %s, false)::text', p_usuario, p_esperados, p_novos);
$$;
-- Um caso: devolve "resultado 1 | resultado 2 | espera da 2 | erro 1 | erro 2".
create function pg_temp.t22_caso(p_quem1 text, p_rpc1 text, p_quem2 text, p_rpc2 text) returns text
language plpgsql as $$
declare
  v_r1 text;
  v_r2 text;
  v_e1 text;
  v_e2 text;
  v_espera text := 'livre';
  v_pid int := current_setting('tad.pid22')::int;
  v_ate timestamptz;
begin
  perform dblink_exec('t22_c1', p_quem1);
  perform dblink_exec('t22_c2', p_quem2);
  perform dblink_exec('t22_c1', 'set role authenticated');
  perform dblink_exec('t22_c2', 'set role authenticated');
  perform dblink_exec('t22_c1', 'begin');
  select t.r into v_r1 from dblink('t22_c1', p_rpc1, false) as t (r text);
  v_e1 := dblink_error_message('t22_c1');
  perform dblink_exec('t22_c2', 'begin');
  perform dblink_send_query('t22_c2', p_rpc2);
  v_ate := clock_timestamp() + interval '6 seconds';
  loop
    perform pg_stat_clear_snapshot();
    if exists (select 1 from pg_stat_activity a
                where a.pid = v_pid and a.wait_event_type = 'Lock' and a.wait_event in ('transactionid', 'tuple')) then
      v_espera := 'linha';
      exit;
    end if;
    -- A trava consultiva do endereço de e-mail que espera (Prova 23) não é
    -- a deste caso: a 2 segue quando a 1 desfaz.
    if exists (select 1 from pg_stat_activity a
                where a.pid = v_pid and a.wait_event_type = 'Lock' and a.wait_event = 'advisory') then
      v_espera := 'consultiva';
      exit;
    end if;
    exit when dblink_is_busy('t22_c2') = 0;
    if clock_timestamp() > v_ate then
      v_espera := 'ocupada';
      exit;
    end if;
    perform pg_sleep(0.01);
  end loop;
  perform dblink_exec('t22_c1', 'rollback');
  select t.r into v_r2 from dblink_get_result('t22_c2', false) as t (r text);
  v_e2 := dblink_error_message('t22_c2');
  perform 1 from dblink_get_result('t22_c2', false) as t (r text);
  perform dblink_exec('t22_c2', 'rollback');
  perform dblink_exec('t22_c1', 'reset role');
  perform dblink_exec('t22_c2', 'reset role');
  return coalesce(v_r1, '?') || ' | ' || coalesce(v_r2, '?') || ' | ' || v_espera
    || ' | ' || coalesce(v_e1, '') || ' | ' || coalesce(v_e2, '');
end;
$$;
select set_config('tad.c22a', pg_temp.t22_caso(
  pg_temp.t22_quem(:'t22a1', false), pg_temp.t22_papeis(:'t22b1', 'array[''administrador'']', 'array[''agente'']'),
  pg_temp.t22_quem(:'t22a2', false), pg_temp.t22_papeis(:'t22b2', 'array[''administrador'']', 'array[''agente'']')), false);
select set_config('tad.c22b', pg_temp.t22_caso(
  pg_temp.t22_quem(:'t22a1', false), pg_temp.t22_papeis(:'t22a2', 'array[''administrador'']', 'array[''administrador'', ''coordenador'']'),
  pg_temp.t22_quem(:'t22a2', false), pg_temp.t22_papeis(:'t22a1', 'array[''administrador'']', 'array[''administrador'', ''coordenador'']')), false);
select set_config('tad.c22c', pg_temp.t22_caso(
  pg_temp.t22_quem(:'t22a1', false), pg_temp.t22_papeis(:'t22b1', 'array[''administrador'']', 'array[''agente'']'),
  pg_temp.t22_quem(:'t22x', true), 'select public.registrar_teto_do_segundo_fator(null)::text'), false);
select set_config('tad.c22d', pg_temp.t22_caso(
  pg_temp.t22_quem(:'t22x', true), 'select public.registrar_teto_do_segundo_fator(null)::text',
  pg_temp.t22_quem(:'t22a1', false), pg_temp.t22_papeis(:'t22b1', 'array[''administrador'']', 'array[''agente'']')), false);
select set_config('tad.c22e', pg_temp.t22_caso(
  pg_temp.t22_quem(:'t22x', true), 'select public.registrar_teto_do_segundo_fator(null)::text',
  pg_temp.t22_quem(:'t22y', true), 'select public.registrar_teto_do_segundo_fator(null)::text'), false);
select dblink_disconnect('t22_c1');
select dblink_disconnect('t22_c2');
select teste.ok('TAD22a P1: duas trocas de papéis de administradores, por administradores diferentes, sem espera',
  split_part(current_setting('tad.c22a'), ' | ', 1) like '%"agente"%' and split_part(current_setting('tad.c22a'), ' | ', 2) like '%"agente"%'
  and split_part(current_setting('tad.c22a'), ' | ', 3) in ('livre', 'consultiva'), current_setting('tad.c22a'));
select teste.ok('TAD22b mútuo: cada administrador acrescenta um papel ao outro, sem espera',
  split_part(current_setting('tad.c22b'), ' | ', 1) like '%"coordenador"%' and split_part(current_setting('tad.c22b'), ' | ', 2) like '%"coordenador"%'
  and split_part(current_setting('tad.c22b'), ' | ', 3) in ('livre', 'consultiva'), current_setting('tad.c22b'));
select teste.ok('TAD22c P2: a troca de papéis e depois o teto de um administrador avisado, sem espera',
  split_part(current_setting('tad.c22c'), ' | ', 1) like '%"agente"%' and split_part(current_setting('tad.c22c'), ' | ', 2) = 'true'
  and split_part(current_setting('tad.c22c'), ' | ', 3) in ('livre', 'consultiva'), current_setting('tad.c22c'));
select teste.ok('TAD22d P2: o teto e depois a troca de papéis que avisa o administrador bloqueado, sem espera',
  split_part(current_setting('tad.c22d'), ' | ', 1) = 'true' and split_part(current_setting('tad.c22d'), ' | ', 2) like '%"agente"%'
  and split_part(current_setting('tad.c22d'), ' | ', 3) in ('livre', 'consultiva'), current_setting('tad.c22d'));
select teste.ok('TAD22e o teto de dois administradores ao mesmo tempo, sem espera',
  split_part(current_setting('tad.c22e'), ' | ', 1) = 'true' and split_part(current_setting('tad.c22e'), ' | ', 2) = 'true'
  and split_part(current_setting('tad.c22e'), ' | ', 3) in ('livre', 'consultiva'), current_setting('tad.c22e'));
delete from public.eventos_limite where chave in ('segundo_fator_dia:' || :'t22x', 'segundo_fator_dia:' || :'t22y');
delete from public.papeis_usuario
 where usuario_id in (:'t22a1', :'t22b1', :'t22a2', :'t22b2', :'t22x', :'t22y');
update public.perfis set ativo = false, desativado_em = now()
 where id in (:'t22a1', :'t22b1', :'t22a2', :'t22b2', :'t22x', :'t22y');

-- TAD22f (PEND-359, spec 0021, emenda da PEND-358, CT-D21; revisão da
-- 0.21.2, R0212-02): o teto do segundo fator da MESMA pessoa em duas
-- conexões de verdade. A 1 registra o teto e fica aberta com a linha do
-- perfil travada; a 2 espera essa trava (wait_event transactionid ou tuple,
-- com a 1 em pg_blocking_pids), e, depois do commit da 1, vê a linha da
-- trilha e devolve false. Fica uma linha segundo_fator_bloqueado só. A
-- Prova 98 tira a linha da trava do teto (20261224100100): a 2 não espera,
-- conta no próprio instantâneo e grava a segunda linha.
\set t22z 'c2100000-0000-0000-0000-000000000076'
reset role;
select set_config('request.jwt.claims', '', false);
insert into auth.users (id, email) values (:'t22z', teste.em('tad76'));
insert into public.perfis (id, nome, email) values (:'t22z', 'Pessoa TAD 76', teste.em('tad76'));
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'t22z' from generate_series(1, 50);
select dblink_connect('t22_c1', current_setting('tad.conexao21'));
select dblink_connect('t22_c2', current_setting('tad.conexao21'));
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['t22_c1', 't22_c2']) c;
select dblink_exec(c, format('do $d$ begin perform teste.como(%L, ''aal1''); end $d$', :'t22z'))
  from unnest(array['t22_c1', 't22_c2']) c;
select dblink_exec(c, 'set role authenticated') from unnest(array['t22_c1', 't22_c2']) c;
select set_config('tad.pid22f_1', (select pid::text from dblink('t22_c1', 'select pg_backend_pid()') as t (pid int)), false);
select set_config('tad.pid22f_2', (select pid::text from dblink('t22_c2', 'select pg_backend_pid()') as t (pid int)), false);
select dblink_exec('t22_c1', 'begin');
select set_config('tad.r22f_1', (select t.r from dblink('t22_c1',
  'select public.registrar_teto_do_segundo_fator(null)::text') as t (r text)), false);
select dblink_exec('t22_c2', 'begin');
select dblink_send_query('t22_c2', 'select public.registrar_teto_do_segundo_fator(null)::text');
create function pg_temp.esperou22f(p_pid int, p_bloqueador int) returns text language plpgsql as $$
declare
  v_ate timestamptz := clock_timestamp() + interval '6 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    if exists (select 1 from pg_stat_activity a
                where a.pid = p_pid and a.wait_event_type = 'Lock' and a.wait_event in ('transactionid', 'tuple')
                  and p_bloqueador = any (pg_blocking_pids(p_pid))) then
      return 'linha';
    end if;
    if dblink_is_busy('t22_c2') = 0 then
      return 'livre';
    end if;
    if clock_timestamp() > v_ate then
      return 'ocupada';
    end if;
    perform pg_sleep(0.01);
  end loop;
end;
$$;
select set_config('tad.e22f', pg_temp.esperou22f(current_setting('tad.pid22f_2')::int, current_setting('tad.pid22f_1')::int), false);
select dblink_exec('t22_c1', 'commit');
select set_config('tad.r22f_2', coalesce((select t.r from dblink_get_result('t22_c2', false) as t (r text) limit 1),
                                         'erro: ' || dblink_error_message('t22_c2')), false);
select 1 from dblink_get_result('t22_c2', false) as t (r text);
select dblink_exec('t22_c2', 'commit');
select dblink_disconnect('t22_c1');
select dblink_disconnect('t22_c2');
select teste.ok('TAD22f o teto da mesma pessoa em duas conexões: a segunda espera a linha, devolve false, e fica uma linha de bloqueio',
  current_setting('tad.r22f_1') = 'true' and current_setting('tad.r22f_2') = 'false' and current_setting('tad.e22f') = 'linha'
  and (select count(*) from public.auditoria a
        where a.registro_id = :'t22z' and a.operacao = 'ACAO' and a.acao = 'segundo_fator_bloqueado') = 1,
  current_setting('tad.r22f_1') || ' / ' || current_setting('tad.r22f_2') || ' / ' || current_setting('tad.e22f') || ' / '
  || (select count(*) from public.auditoria a
       where a.registro_id = :'t22z' and a.operacao = 'ACAO' and a.acao = 'segundo_fator_bloqueado'));
delete from public.eventos_limite where chave = 'segundo_fator_dia:' || :'t22z';
update public.perfis set ativo = false, desativado_em = now() where id = :'t22z';
