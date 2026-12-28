-- =====================================================================
-- Spec 0034, entrega B (seção 18): leitura da trilha de auditoria pela
-- sessão (TELA-235). ADB01 a ADB12, prefixo c3200000. Antes do
-- configuracao.sql. Provas 469 a 476 (provar-regressao.sh). As linhas da
-- trilha são gravadas como dono, com horários fixos no passado recente.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm  'c3200000-0000-0000-0000-000000000001'
\set aud  'c3200000-0000-0000-0000-000000000002'
\set age  'c3200000-0000-0000-0000-000000000003'
\set alvo 'c3200000-0000-0000-0000-000000000004'
\set lote 'c3200000-0000-0000-0000-0000000000d0'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('adb.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set mfa_obrigatorio_papeis = '{administrador,auditor}';

insert into public.lotes_demo (id, descricao, estado) values (:'lote', 'Lote ADB', 'ativo');
insert into auth.users (id, email) values
 (:'adm', 'adm.adb@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'aud', 'aud.adb@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'age', 'age.adb@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'alvo', 'alvo.adb@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email)
select id, 'ADB ' || split_part(email, '.', 1), email from auth.users where id::text like 'c3200000-%';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'age', 'agente'), (:'alvo', 'solicitante');

-- Um registro comum e um sensível.
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id) values
 ('incidente', 'novo', 'ADB comum', :'alvo'), ('incidente', 'novo', 'ADB sensivel', :'alvo');
insert into public.incidentes (id) select id from public.tarefas where titulo like 'ADB %';
commit;
insert into public.grupos (nome) values ('ADB restrito');
update public.tarefas set sensivel = true, grupo_restrito_id = (select id from public.grupos where nome = 'ADB restrito')
 where titulo = 'ADB sensivel';
select set_config('adb.t', (select id::text from public.tarefas where titulo = 'ADB comum'), false);
select set_config('adb.s', (select id::text from public.tarefas where titulo = 'ADB sensivel'), false);
select set_config('adb.ns', (select numero from public.tarefas where titulo = 'ADB sensivel'), false);
-- Um convite que existe (pessoa ativa) para o controle da máscara.
insert into public.convites_usuario (email, nome, modo, usuario_id)
values ('convite.adb@exemplo.invalid', 'ADB convite', 'convite', :'alvo'); -- scan-secrets:allow (fixture fictícia)
select set_config('adb.cv', (select id::text from public.convites_usuario where nome = 'ADB convite'), false);

-- As linhas da trilha: ator_tipo 'usuario', acao com o prefixo ADB, e a
-- hora fixa 3 dias atrás mais o segundo de cada uma.
create function pg_temp.linha(p_seg int, p_tabela text, p_registro text, p_tarefa bigint, p_acao text,
                              p_antes jsonb, p_depois jsonb, p_sensivel boolean default false, p_lote uuid default null)
returns void language sql as $$
  insert into public.auditoria (criado_em, ator_id, ator_tipo, tabela, registro_id, tarefa_id, operacao, acao,
                                antes, depois, sensivel, lote_demo_id, ip, canal)
  values (date_trunc('second', now()) - interval '3 days' + make_interval(secs => p_seg), 'c3200000-0000-0000-0000-000000000003',
          'usuario', p_tabela, p_registro, p_tarefa, 'ACAO', p_acao, p_antes, p_depois, p_sensivel, p_lote, '192.0.2.10', 'app');
$$;
select pg_temp.linha(1, 'tarefas', current_setting('adb.t'), current_setting('adb.t')::bigint, 'adb.comum',
                     '{"titulo": "antes"}', '{"titulo": "depois", "estado": "novo"}');
select pg_temp.linha(2, 'tarefas', current_setting('adb.s'), current_setting('adb.s')::bigint, 'adb.registro_sensivel', null, '{"x": 1}');
select pg_temp.linha(3, 'notas', '1', null, 'adb.linha_sensivel', null, '{"x": 1}', true);
select pg_temp.linha(4, 'vinculos_tarefas', '1', current_setting('adb.t')::bigint, 'adb.vinculo',
                     null, jsonb_build_object('origem_id', current_setting('adb.t')::bigint, 'destino_id', current_setting('adb.s')::bigint));
select pg_temp.linha(5, 'convites_usuario', '999999999', null, 'adb.convite_sumiu', null, '{"nome": "Pessoa Convidada"}');
select pg_temp.linha(6, 'convites_usuario', current_setting('adb.cv'), null, 'adb.convite_vivo', null, '{"nome": "ADB convite"}');
select pg_temp.linha(7, 'perfis', :'alvo', null, 'adb.perfil', null, '{"nome": "Nome da carga"}');
select pg_temp.linha(8, 'tarefas', current_setting('adb.t'), null, 'adb.demonstracao', null, '{"x": 1}', false, :'lote');
-- Mais três para a paginação.
select pg_temp.linha(10 + n, 'tarefas', current_setting('adb.t'), current_setting('adb.t')::bigint, 'adb.pagina', null, '{"x": 1}')
  from generate_series(1, 3) n;

create function teste.adb_trilha(p_filtros jsonb, p_cursor jsonb default null, p_limite int default 50) returns jsonb
language plpgsql set search_path = '' as $$
begin
  return public.ler_trilha_de_auditoria(p_filtros, p_cursor, p_limite);
exception when others then
  return jsonb_build_object('erro', sqlstate);
end $$;
create function teste.adb_evento(p_acao text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v jsonb;
begin
  -- A chave do evento é lida como dono por teste.adb_chave e passada à RPC.
  select public.ler_evento_de_auditoria((c ->> 'id')::bigint, c ->> 'criado_em') into v from teste.adb_chave(p_acao) c;
  return coalesce(v, 'null'::jsonb);
exception when others then
  return jsonb_build_object('erro', sqlstate);
end $$;
create function teste.adb_chave(p_acao text) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'criado_em', to_jsonb(a.criado_em) #>> '{}')
    from public.auditoria a where a.acao = p_acao order by a.id limit 1;
$$;
create function teste.adb_acoes(p jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(l ->> 'acao' order by l ->> 'acao'), '{}') from jsonb_array_elements(p -> 'linhas') l
   where l ->> 'acao' like 'adb.%';
$$;
create function teste.adb_acessos(p_recurso text) returns int
language sql security definer set search_path = '' as $$
  select count(*)::int from public.acessos_dado_pessoal a
   where a.recurso = p_recurso and a.leitor_id::text like 'c3200000-%';
$$;
grant execute on function teste.adb_trilha(jsonb, jsonb, int), teste.adb_evento(text), teste.adb_chave(text),
  teste.adb_acoes(jsonb), teste.adb_acessos(text) to public;
-- A janela das linhas do teste (a trilha do ensaio é toda de agora).
select set_config('adb.f', (select jsonb_build_object('de', min(criado_em) - interval '1 minute', 'ate', max(criado_em) + interval '1 minute')
                              from public.auditoria where acao like 'adb.%')::text, false);
create function teste.adb_f(p_mais jsonb default '{}') returns jsonb language sql as $$
  select current_setting('adb.f')::jsonb || p_mais;
$$;
grant execute on function teste.adb_f(jsonb) to public;

-- ---------------------------------------------------------------------
-- ADB01: sessão sem o segundo fator exigido (Prova 469)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal1');
select teste.ok('ADB01a a lista recusa a sessão sem o segundo fator', teste.adb_trilha(teste.adb_f()) ->> 'erro' = '42501');
select teste.ok('ADB01b o evento recusa a sessão sem o segundo fator', teste.adb_evento('adb.comum') ->> 'erro' = '42501');

-- ADB02: quem não administra nem audita (Prova 470)
select teste.como(:'age', 'aal2');
select teste.ok('ADB02a a lista recusa o agente', teste.adb_trilha(teste.adb_f()) ->> 'erro' = '42501');
select teste.ok('ADB02b o evento recusa o agente', teste.adb_evento('adb.comum') ->> 'erro' = '42501');

-- ---------------------------------------------------------------------
-- ADB03: o predicado da auditoria_select (Prova 471)
-- ---------------------------------------------------------------------
select teste.como(:'adm', 'aal2');
select set_config('adb.l_adm', teste.adb_trilha(teste.adb_f())::text, false);
select teste.ok('ADB03a o administrador não vê a linha sensível nem a do registro sensível',
  not (teste.adb_acoes(current_setting('adb.l_adm')::jsonb) && array['adb.registro_sensivel', 'adb.linha_sensivel'])
  and 'adb.comum' = any (teste.adb_acoes(current_setting('adb.l_adm')::jsonb)),
  array_to_string(teste.adb_acoes(current_setting('adb.l_adm')::jsonb), ','));
select teste.ok('ADB03b o administrador recebe nulo no evento do registro sensível',
  teste.adb_evento('adb.registro_sensivel') = 'null'::jsonb and teste.adb_evento('adb.linha_sensivel') = 'null'::jsonb
  and teste.adb_evento('adb.comum') ->> 'acao' = 'adb.comum');
select set_config('adb.v_adm', teste.adb_evento('adb.vinculo')::text, false);
select teste.como(:'aud', 'aal2');
select set_config('adb.l_aud', teste.adb_trilha(teste.adb_f())::text, false);
select teste.ok('ADB03c o auditor vê as linhas sensíveis (controle)',
  teste.adb_acoes(current_setting('adb.l_aud')::jsonb) @> array['adb.registro_sensivel', 'adb.linha_sensivel', 'adb.vinculo']);

-- ADB04: vínculo com destino sensível (Prova 472)
select teste.ok('ADB04a o administrador não vê o vínculo com destino sensível, na lista nem no evento',
  not ('adb.vinculo' = any (teste.adb_acoes(current_setting('adb.l_adm')::jsonb)))
  and current_setting('adb.v_adm') = 'null'
  and teste.adb_evento('adb.vinculo') ->> 'acao' = 'adb.vinculo');

-- ---------------------------------------------------------------------
-- ADB05: acesso por pessoa em toda chamada, com ou sem cursor (Prova 473)
-- ---------------------------------------------------------------------
select teste.como(:'adm', 'aal2');
select set_config('adb.a0', teste.adb_acessos('auditoria')::text, false);
select teste.adb_trilha(teste.adb_f(jsonb_build_object('pessoa', :'alvo'))) \g /dev/null
select teste.adb_trilha(teste.adb_f(jsonb_build_object('pessoa', :'alvo')), '{"criado_em": "2000-01-01T00:00:00Z", "id": 1}') \g /dev/null
select teste.adb_trilha(teste.adb_f()) \g /dev/null
select teste.ok('ADB05a filtrar por pessoa grava o acesso em toda chamada, também com cursor inventado',
  teste.adb_acessos('auditoria') = current_setting('adb.a0')::int + 2,
  format('antes %s, depois %s', current_setting('adb.a0'), teste.adb_acessos('auditoria')));
select teste.ok('ADB05b o filtro por pessoa acha a linha feita por ela e a linha do perfil dela',
  teste.adb_acoes(teste.adb_trilha(teste.adb_f(jsonb_build_object('pessoa', :'alvo')))) = array['adb.perfil']
  and 'adb.comum' = any (teste.adb_acoes(teste.adb_trilha(teste.adb_f(jsonb_build_object('pessoa', :'age'))))));

-- ADB06: registro sensível grava registro_sensivel (Prova 474)
select teste.como(:'aud', 'aal2');
select set_config('adb.s0', teste.adb_acessos('registro_sensivel')::text, false);
select set_config('adb.l_num', teste.adb_trilha(teste.adb_f(jsonb_build_object('numero', current_setting('adb.ns')))) ::text, false);
select teste.ok('ADB06a o filtro pelo número do registro sensível grava o acesso',
  teste.adb_acessos('registro_sensivel') = current_setting('adb.s0')::int + 1
  and teste.adb_acoes(current_setting('adb.l_num')::jsonb) = array['adb.registro_sensivel']);
select set_config('adb.s1', teste.adb_acessos('registro_sensivel')::text, false);
select teste.adb_evento('adb.registro_sensivel') \g /dev/null
select teste.ok('ADB06b abrir o evento do registro sensível grava o acesso',
  teste.adb_acessos('registro_sensivel') = current_setting('adb.s1')::int + 1);

-- ---------------------------------------------------------------------
-- ADB07: máscara do convite que sumiu (Prova 475), com controle
-- ---------------------------------------------------------------------
select teste.como(:'adm', 'aal2');
select teste.ok('ADB07a o convite que não existe mais sai mascarado inteiro',
  teste.adb_evento('adb.convite_sumiu') -> 'depois' = '{"lgpd": "mascarado"}'::jsonb,
  (teste.adb_evento('adb.convite_sumiu') -> 'depois')::text);
select teste.ok('ADB07b o convite vivo sai com a carga (controle)',
  teste.adb_evento('adb.convite_vivo') -> 'depois' ->> 'nome' = 'ADB convite');

-- ADB08: demonstração só com o filtro (Prova 476)
select teste.ok('ADB08a sem o filtro, a linha de demonstração fica de fora; com ele, aparece marcada',
  not ('adb.demonstracao' = any (teste.adb_acoes(teste.adb_trilha(teste.adb_f()))))
  and (select bool_and((l ->> 'demonstracao')::boolean) from jsonb_array_elements(teste.adb_trilha(teste.adb_f('{"demo": true}')) -> 'linhas') l
        where l ->> 'acao' = 'adb.demonstracao')
  and 'adb.demonstracao' = any (teste.adb_acoes(teste.adb_trilha(teste.adb_f('{"demo": true}')))));

-- ---------------------------------------------------------------------
-- ADB09: entrada recusada e paginação por cursor
-- ---------------------------------------------------------------------
select teste.ok('ADB09a chave desconhecida, período longo, invertido ou sem fim e limite fora da faixa dão 22023',
  teste.adb_trilha(teste.adb_f('{"antes": "x"}')) ->> 'erro' = '22023'
  and teste.adb_trilha(jsonb_build_object('de', now() - interval '93 days', 'ate', now())) ->> 'erro' = '22023'
  and teste.adb_trilha(jsonb_build_object('de', now(), 'ate', now() - interval '1 day')) ->> 'erro' = '22023'
  and teste.adb_trilha(jsonb_build_object('de', now())) ->> 'erro' = '22023'
  and teste.adb_trilha(teste.adb_f('{"pessoa": "x"}')) ->> 'erro' = '22023'
  and teste.adb_trilha(teste.adb_f(), null, 0) ->> 'erro' = '22023'
  and teste.adb_trilha(teste.adb_f(), null, 101) ->> 'erro' = '22023');
select set_config('adb.p1', teste.adb_trilha(teste.adb_f('{"acao": "adb.pagina"}'), null, 2)::text, false);
select set_config('adb.p2', teste.adb_trilha(teste.adb_f('{"acao": "adb.pagina"}'), current_setting('adb.p1')::jsonb -> 'proximo', 2)::text, false);
select teste.ok('ADB09b duas páginas sem repetir, do mais recente ao mais antigo, e o total',
  jsonb_array_length(current_setting('adb.p1')::jsonb -> 'linhas') = 2
  and jsonb_array_length(current_setting('adb.p2')::jsonb -> 'linhas') = 1
  and current_setting('adb.p2')::jsonb -> 'proximo' = 'null'::jsonb
  and (current_setting('adb.p1')::jsonb ->> 'total')::int = 3
  and (current_setting('adb.p1')::jsonb -> 'linhas' -> 1 ->> 'id')::bigint > (current_setting('adb.p2')::jsonb -> 'linhas' -> 0 ->> 'id')::bigint
  and (current_setting('adb.p1')::jsonb -> 'linhas' -> 0 ->> 'id')::bigint > (current_setting('adb.p1')::jsonb -> 'linhas' -> 1 ->> 'id')::bigint,
  current_setting('adb.p1') || ' / ' || current_setting('adb.p2'));
select teste.ok('ADB09c número que não existe devolve lista vazia, igual ao que não se vê',
  teste.adb_trilha(teste.adb_f('{"numero": "INC9999999"}')) -> 'linhas' = '[]'::jsonb
  and teste.adb_acoes(teste.adb_trilha(teste.adb_f(jsonb_build_object('numero', current_setting('adb.ns'))))) = '{}');

-- ADB10: autor e alvo nunca saem da carga
select teste.ok('ADB10a o alvo do perfil é o nome do perfil, não o da carga, e o autor vem de perfis',
  (select l ->> 'alvo' = 'ADB alvo' and l ->> 'autor' = 'ADB age' and l ->> 'ip' = '192.0.2.10'
     from jsonb_array_elements(teste.adb_trilha(teste.adb_f('{"acao": "adb.perfil"}')) -> 'linhas') l));

-- ADB11: o detalhe aponta os campos que mudaram
select teste.ok('ADB11a o detalhe traz antes, depois e os campos que mudaram',
  teste.adb_evento('adb.comum') -> 'campos' = '["estado", "titulo"]'::jsonb
  and teste.adb_evento('adb.comum') -> 'antes' ->> 'titulo' = 'antes');

-- ADB13: o total para em 1.000 com total_limitado (C7), numa transação desfeita
reset role;
begin;
insert into public.auditoria (criado_em, ator_id, ator_tipo, tabela, registro_id, operacao, acao, canal)
select date_trunc('second', now()) - interval '2 days' + make_interval(secs => n), 'c3200000-0000-0000-0000-000000000003',
       'usuario', 'tarefas', current_setting('adb.t'), 'ACAO', 'adb.muitos', 'app'
  from generate_series(1, 1005) n;
select jsonb_build_object('criado_em', to_jsonb(x.criado_em) #>> '{}', 'id', x.id)::text as adb13_cur from (
  select a.criado_em, a.id from public.auditoria a where a.acao = 'adb.muitos' order by a.criado_em desc, a.id desc offset 999 limit 1) x \gset
set local role authenticated;
select teste.como(:'adm', 'aal2');
select teste.adb_trilha(jsonb_build_object('de', now() - interval '3 days', 'ate', now(), 'acao', 'adb.muitos'), null, 100) as adb13 \gset
select teste.adb_trilha(jsonb_build_object('de', now() - interval '3 days', 'ate', now(), 'acao', 'adb.muitos'), '{"criado_em": "2999-01-01T00:00:00Z", "id": 9223372036854775807}', 100) as adb13c \gset
select teste.adb_trilha(jsonb_build_object('de', now() - interval '3 days', 'ate', now(), 'acao', 'adb.muitos'), :'adb13_cur'::jsonb, 100) as adb13d \gset
rollback;
select teste.ok('ADB13a mais de 1.000 eventos: total 1.000, total_limitado e a página cheia com o próximo',
  (:'adb13'::jsonb ->> 'total')::int = 1000 and (:'adb13'::jsonb ->> 'total_limitado')::boolean
  and jsonb_array_length(:'adb13'::jsonb -> 'linhas') = 100 and :'adb13'::jsonb -> 'proximo' <> 'null'::jsonb,
  (:'adb13'::jsonb ->> 'total') || ' ' || (:'adb13'::jsonb ->> 'total_limitado'));
select teste.ok('ADB13b um cursor inventado no futuro devolve a primeira página',
  jsonb_array_length(:'adb13c'::jsonb -> 'linhas') = 100);
select teste.ok('ADB13c depois do milésimo evento a página traz os 5 que faltam, sem próximo',
  jsonb_array_length(:'adb13d'::jsonb -> 'linhas') = 5 and :'adb13d'::jsonb -> 'proximo' = 'null'::jsonb
  and (:'adb13d'::jsonb ->> 'total')::int = 1000,
  jsonb_array_length(:'adb13d'::jsonb -> 'linhas')::text);
set role authenticated;
select teste.como(:'adm', 'aal2');

-- ADB12: orçamento da primeira página (C7)
select set_config('adb.t0', clock_timestamp()::text, false);
select teste.adb_trilha(jsonb_build_object('de', now() - interval '7 days', 'ate', now())) \g /dev/null
select set_config('adb.ms', round(extract(epoch from clock_timestamp() - current_setting('adb.t0')::timestamptz) * 1000)::text, false);
select teste.ok('ADB12a a primeira página de 7 dias sem filtro sai em até 1 s',
  current_setting('adb.ms')::int <= 1000, current_setting('adb.ms') || ' ms');

reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('adb.mfa')::text[];
update public.lotes_demo set estado = 'removido' where id = :'lote';
drop function teste.adb_trilha(jsonb, jsonb, int);
drop function teste.adb_evento(text);
drop function teste.adb_chave(text);
drop function teste.adb_acoes(jsonb);
drop function teste.adb_acessos(text);
drop function teste.adb_f(jsonb);
