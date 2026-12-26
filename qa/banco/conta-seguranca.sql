-- =====================================================================
-- Spec 0030, fase B (conta da pessoa: acessos e troca de senha própria).
-- Migração 20270105200000. Roda antes do configuracao.sql, só com a
-- migração na pasta. Fixtures com o prefixo c2c10000 nos UUIDs.
-- Toda verificação negativa tem o controle positivo ao lado.
--
-- Provas (qa/banco/provar-regressao.sh): 360 a 368.
--
-- 1 Ana (tem sessões e acessos), 2 Beto (os de outra pessoa), 3 Cida (troca
-- de senha pendente), 4 Davi (sem resumo guardado), 5 Eva (anonimizada).
-- Sessões: a1 (a atual da Ana), a2 (aberta, sem registro), a3 (encerrada,
-- só o registro), b1 (do Beto).
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);

create function teste.csg_uid(p_n int) returns uuid language sql immutable as $$
  select ('c2c10000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function teste.csg_sid(p_n int) returns uuid language sql immutable as $$
  select ('c2c10000-0000-0000-0001-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
-- Claims de uma sessão com o início em `amr` (segundos atrás).
create function teste.csg_como(p_n int, p_sessao int default null, p_ha int default 60, p_aal text default 'aal1')
returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object(
      'sub', teste.csg_uid(p_n), 'role', 'authenticated', 'aal', p_aal,
      'amr', jsonb_build_array(jsonb_build_object('method', 'password', -- scan-secrets:allow (nome do método do amr)
                                                  'timestamp', floor(extract(epoch from now())) - p_ha)),
      'session_id', case when p_sessao is null then null else teste.csg_sid(p_sessao) end)::text, false);
$$;
grant execute on function teste.csg_uid(int), teste.csg_sid(int), teste.csg_como(int, int, int, text) to public;

insert into auth.users (id, email)
select teste.csg_uid(n), 'csg' || n || chr(64) || 'exemplo.invalid' from generate_series(1, 5) n;
insert into public.perfis (id, nome, email)
select teste.csg_uid(n), (array['Ana CSG', 'Beto CSG', 'Cida CSG', 'Davi CSG', 'Eva CSG'])[n],
       'csg' || n || chr(64) || 'exemplo.invalid'
  from generate_series(1, 5) n;
insert into public.papeis_usuario (usuario_id, papel)
select teste.csg_uid(n), 'agente' from generate_series(1, 5) n;

insert into auth.sessions (id, user_id, created_at, not_after) values
  (teste.csg_sid(1), teste.csg_uid(1), now() - interval '1 hour', null),
  (teste.csg_sid(2), teste.csg_uid(1), now() - interval '2 days', null),
  (teste.csg_sid(4), teste.csg_uid(1), now() - interval '3 days', now() - interval '1 day'),
  (teste.csg_sid(5), teste.csg_uid(2), now() - interval '1 hour', null);

select privado.registrar_acesso(teste.csg_uid(1), teste.csg_sid(1), 'Firefox', 'Linux', '203.0.113.0/24'); -- scan-secrets:allow (faixa de documentação)
select privado.registrar_acesso(teste.csg_uid(1), teste.csg_sid(3), 'Chrome', 'Windows', '2001:db8:1::/48'); -- scan-secrets:allow (faixa de documentação)
select privado.registrar_acesso(teste.csg_uid(2), teste.csg_sid(5), 'Opera', 'macOS', null);
-- Registro antigo (31 dias) e um no limite (29 dias).
insert into privado.acessos_da_conta (usuario_id, sessao_id, navegador, sistema, criado_em) values
  (teste.csg_uid(1), teste.csg_sid(6), 'Edge', 'Android', now() - interval '31 days'),
  (teste.csg_uid(1), teste.csg_sid(7), 'Safari', 'iOS', now() - interval '29 days');

-- CSG14: a máscara e as listas, também para o dono.
select teste.erro('CSG14a rede sem truncar é recusada',
  format('select privado.registrar_acesso(%L, %L, ''Chrome'', ''Linux'', ''203.0.113.9/32'')', -- scan-secrets:allow (faixa de documentação)
         teste.csg_uid(1), teste.csg_sid(8)), '23514');
select teste.erro('CSG14b IPv6 com /64 é recusado',
  format('select privado.registrar_acesso(%L, %L, ''Chrome'', ''Linux'', ''2001:db8:1:2::/64'')', -- scan-secrets:allow (faixa de documentação)
         teste.csg_uid(1), teste.csg_sid(8)), '23514');
select teste.erro('CSG14c prefixo 6to4 é recusado',
  format('select privado.registrar_acesso(%L, %L, ''Chrome'', ''Linux'', ''2002:cb00:7100::/48'')',
         teste.csg_uid(1), teste.csg_sid(8)), '23514');
select teste.erro('CSG14d navegador fora da lista é recusado',
  format('select privado.registrar_acesso(%L, %L, ''Mozilla/5.0 x'', ''Linux'', null)', teste.csg_uid(1), teste.csg_sid(8)),
  '23514');
select privado.registrar_acesso(teste.csg_uid(1), teste.csg_sid(1), 'Opera', 'macOS', null);
select teste.ok('CSG14e o mesmo acesso não duplica nem muda',
  (select count(*) = 1 and min(navegador) = 'Firefox' from privado.acessos_da_conta
    where usuario_id = teste.csg_uid(1) and sessao_id = teste.csg_sid(1)));

-- Deixa a Ana com senha diferente da guardada: sem a guarda, o registro da
-- troca passaria (senão a recusa por senha igual esconderia o furo).
create function teste.csg_senha_mudada() returns void language sql security definer set search_path = '' as $$
  insert into privado.senhas_conhecidas (usuario_id, resumo) values (teste.csg_uid(1), repeat('0', 64))
  on conflict (usuario_id) do update set resumo = excluded.resumo;
$$;
grant execute on function teste.csg_senha_mudada() to public;

-- CSG11 a CSG13: as leituras.
select teste.csg_como(1, 1);
set role authenticated;
select set_config('csg.lista', public.listar_meus_acessos()::text, false);
select set_config('csg.exp', public.exportar_meus_acessos()::text, false);
reset role;
select teste.ok('CSG11a a lista não traz o acesso de outra pessoa',
  not exists (select 1 from jsonb_array_elements(current_setting('csg.lista')::jsonb) e where e ->> 'navegador' = 'Opera'));
select teste.ok('CSG11b a lista traz os próprios, com a rede truncada',
  exists (select 1 from jsonb_array_elements(current_setting('csg.lista')::jsonb) e
           where e ->> 'navegador' = 'Firefox' and e ->> 'rede' = '203.0.113.0/24')); -- scan-secrets:allow (faixa de documentação)
select teste.ok('CSG11c a exportação não traz o de outra pessoa e traz os próprios',
  not (current_setting('csg.exp') like '%Opera%') and current_setting('csg.exp') like '%Firefox%');
select teste.ok('CSG11d a lista só tem as cinco chaves, sem id de sessão',
  (select bool_and((select array_agg(k order by k) from jsonb_object_keys(e) k)
                   = array['navegador', 'quando', 'rede', 'sistema', 'situacao'])
     from jsonb_array_elements(current_setting('csg.lista')::jsonb) e));
select teste.ok('CSG11e a exportação só tem as quatro chaves',
  (select bool_and((select array_agg(k order by k) from jsonb_object_keys(e) k)
                   = array['navegador', 'quando', 'rede', 'sistema'])
     from jsonb_array_elements(current_setting('csg.exp')::jsonb) e));
select teste.ok('CSG12a registro de 31 dias fica fora da lista e da exportação',
  current_setting('csg.lista') not like '%Android%' and current_setting('csg.exp') not like '%Android%');
select teste.ok('CSG12b registro de 29 dias entra',
  current_setting('csg.lista') like '%Safari%' and current_setting('csg.exp') like '%Safari%');
select teste.ok('CSG12c sessão aberta sem registro aparece sem detalhe',
  exists (select 1 from jsonb_array_elements(current_setting('csg.lista')::jsonb) e
           where e -> 'navegador' = 'null'::jsonb and e ->> 'situacao' = 'aberta'));
select teste.ok('CSG12d a sessão do token é a atual, e só ela',
  (select count(*) = 1 and min(e ->> 'navegador') = 'Firefox'
     from jsonb_array_elements(current_setting('csg.lista')::jsonb) e where e ->> 'situacao' = 'atual'));
select teste.ok('CSG12e registro sem sessão viva aparece como encerrada',
  exists (select 1 from jsonb_array_elements(current_setting('csg.lista')::jsonb) e
           where e ->> 'navegador' = 'Chrome' and e ->> 'situacao' = 'encerrada'));
select teste.ok('CSG12f sessão vencida pelo not_after não aparece como aberta',
  (select count(*) = 1 from jsonb_array_elements(current_setting('csg.lista')::jsonb) e where e ->> 'situacao' = 'aberta'));
select teste.ok('CSG12g do mais recente para o mais antigo',
  (select array_agg((e ->> 'quando')::timestamptz order by o) = array_agg((e ->> 'quando')::timestamptz order by (e ->> 'quando')::timestamptz desc)
     from jsonb_array_elements(current_setting('csg.lista')::jsonb) with ordinality x(e, o)));

-- Corte de sessões: a sessão anterior ao corte deixa de ser aberta.
update public.perfis set sessoes_encerradas_em = now() - interval '1 day' where id = teste.csg_uid(1);
select teste.csg_como(1, 1);
set role authenticated;
select set_config('csg.lista', public.listar_meus_acessos()::text, false);
reset role;
select teste.ok('CSG12h sessão anterior ao corte não aparece como aberta',
  not exists (select 1 from jsonb_array_elements(current_setting('csg.lista')::jsonb) e where e ->> 'situacao' = 'aberta')
  and exists (select 1 from jsonb_array_elements(current_setting('csg.lista')::jsonb) e where e ->> 'situacao' = 'atual'));
-- CSG13: a guarda comum, por função, e os grants.
select teste.csg_como(1, 1, 172800);
set role authenticated;
select teste.erro('CSG13g1 sessão anterior ao corte não lê', 'select public.listar_meus_acessos()');
select teste.erro('CSG13g2 sessão anterior ao corte não exporta', 'select public.exportar_meus_acessos()');
select teste.csg_senha_mudada();
select teste.erro('CSG13g3 sessão anterior ao corte não registra a troca', 'select public.registrar_troca_de_senha_propria()');
reset role;
update public.perfis set sessoes_encerradas_em = null, ativo = false, desativado_em = now() where id = teste.csg_uid(1);
select teste.csg_como(1, 1);
set role authenticated;
select teste.erro('CSG13f1 conta inativa não lê', 'select public.listar_meus_acessos()');
select teste.erro('CSG13f2 conta inativa não exporta', 'select public.exportar_meus_acessos()');
select teste.csg_senha_mudada();
select teste.erro('CSG13f3 conta inativa não registra a troca', 'select public.registrar_troca_de_senha_propria()');
reset role;
update public.perfis set ativo = true, desativado_em = null where id = teste.csg_uid(1);
select set_config('csg.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set mfa_obrigatorio_papeis = array_append(mfa_obrigatorio_papeis, 'agente');
select teste.csg_como(1, 1);
set role authenticated;
select teste.erro('CSG13h1 aal1 com MFA exigido não lê', 'select public.listar_meus_acessos()');
select teste.erro('CSG13h2 aal1 com MFA exigido não exporta', 'select public.exportar_meus_acessos()');
select teste.csg_senha_mudada();
select teste.erro('CSG13h3 aal1 com MFA exigido não registra a troca', 'select public.registrar_troca_de_senha_propria()');
reset role;
select teste.csg_como(1, 1, 60, 'aal2');
set role authenticated;
select teste.ok('CSG13h4 aal2 com MFA exigido lê', jsonb_array_length(public.listar_meus_acessos()) > 0);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('csg.mfa')::text[];

set role authenticated;
select teste.erro('CSG13a a sessão não grava acesso',
  format('select privado.registrar_acesso(%L, %L, ''Chrome'', ''Linux'', null)', teste.csg_uid(1), teste.csg_sid(8)));
select teste.erro('CSG13b a sessão não limpa os acessos', 'select privado.limpar_acessos_vencidos()');
select teste.erro('CSG13c a sessão não lê a tabela', 'select count(*) from privado.acessos_da_conta');
reset role;
set role anon;
select teste.erro('CSG13d anon não grava acesso',
  format('select privado.registrar_acesso(%L, %L, ''Chrome'', ''Linux'', null)', teste.csg_uid(1), teste.csg_sid(8)));
select teste.erro('CSG13e anon não lê os acessos', 'select public.listar_meus_acessos()');
reset role;
select teste.ok('CSG13i grants: só a sessão executa as três RPCs; ninguém da sessão executa as duas da conexão',
  (select bool_and(has_function_privilege('authenticated', p.oid, 'execute')
                   and not has_function_privilege('anon', p.oid, 'execute')
                   and not has_function_privilege('service_role', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('listar_meus_acessos', 'exportar_meus_acessos', 'registrar_troca_de_senha_propria'))
  and (select bool_and(not has_function_privilege('authenticated', p.oid, 'execute')
                       and not has_function_privilege('anon', p.oid, 'execute')
                       and not has_function_privilege('service_role', p.oid, 'execute'))
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'privado' and p.proname in ('registrar_acesso', 'limpar_acessos_vencidos')));

-- CSG12i: a limpeza apaga só o que passou de 30 dias.
select set_config('csg.apagados', privado.limpar_acessos_vencidos()::text, false);
select teste.ok('CSG12i a limpeza apaga o vencido, devolve a contagem e mantém os demais',
  current_setting('csg.apagados')::int >= 1
  and not exists (select 1 from privado.acessos_da_conta where criado_em <= now() - interval '30 days')
  and exists (select 1 from privado.acessos_da_conta where navegador = 'Safari' and usuario_id = teste.csg_uid(1)));

-- CSG10s: a anonimização apaga os acessos (havendo linhas antes).
select privado.registrar_acesso(teste.csg_uid(5), teste.csg_sid(9), 'Chrome', 'Linux', null);
select teste.ok('CSG10s0 a Eva tem um acesso antes',
  exists (select 1 from privado.acessos_da_conta where usuario_id = teste.csg_uid(5)));
update public.perfis set ativo = false, desativado_em = now(), anonimizado_em = now() where id = teste.csg_uid(5);
select teste.ok('CSG10s1 a anonimização apaga os acessos da pessoa e só os dela',
  not exists (select 1 from privado.acessos_da_conta where usuario_id = teste.csg_uid(5))
  and exists (select 1 from privado.acessos_da_conta where usuario_id = teste.csg_uid(2)));

-- CSG15 e CSG16: a troca de senha própria.
update auth.users set encrypted_password = 'resumo-1' where id in (teste.csg_uid(1), teste.csg_uid(3), teste.csg_uid(4)); -- scan-secrets:allow (resumo fictício de fixture)
update public.perfis set troca_de_senha_pendente = true where id = teste.csg_uid(3);
-- A senha muda depois da marca: só a troca pendente recusa (senão a senha igual recusaria junto).
update auth.users set encrypted_password = 'resumo-novo' where id = teste.csg_uid(3); -- scan-secrets:allow (resumo fictício de fixture)
insert into privado.senhas_conhecidas (usuario_id, resumo) values (teste.csg_uid(1), privado.resumo_da_senha(teste.csg_uid(1)))
on conflict (usuario_id) do update set resumo = excluded.resumo;
delete from privado.senhas_conhecidas where usuario_id = teste.csg_uid(4);
create function teste.csg_trilhas(p_n int) returns bigint language sql security definer set search_path = '' as $$
  select count(*) from public.auditoria a
   where a.ator_id = teste.csg_uid(p_n) and a.acao = 'senha_definida' and a.depois ->> 'motivo' = 'troca';
$$;
grant execute on function teste.csg_trilhas(int) to public;

select set_config('csg.antes', teste.csg_trilhas(1)::text, false);
select teste.csg_como(1, 1);
set role authenticated;
select teste.erro('CSG15a sem mudança de senha é recusado', 'select public.registrar_troca_de_senha_propria()');
reset role;
select teste.ok('CSG15b a recusa não grava trilha', teste.csg_trilhas(1) = current_setting('csg.antes')::int);
update auth.users set encrypted_password = 'resumo-2' where id = teste.csg_uid(1); -- scan-secrets:allow (resumo fictício de fixture)
select teste.csg_como(1, 1);
set role authenticated;
select set_config('csg.r', public.registrar_troca_de_senha_propria('c2c10000-0000-0000-0002-000000000001')::text, false);
reset role;
select teste.ok('CSG15c com a senha mudada grava a trilha, sem IP e com a correlação',
  current_setting('csg.r') = 'true'
  and exists (select 1 from public.auditoria a where a.ator_id = teste.csg_uid(1) and a.acao = 'senha_definida'
               and a.ip is null and a.id_correlacao = 'c2c10000-0000-0000-0002-000000000001'));
select teste.ok('CSG15d o resumo guardado passa a ser o novo',
  (select resumo = privado.resumo_da_senha(teste.csg_uid(1)) from privado.senhas_conhecidas where usuario_id = teste.csg_uid(1)));
select teste.csg_como(3);
set role authenticated;
select teste.erro('CSG16a com a troca obrigatória pendente é recusado', 'select public.registrar_troca_de_senha_propria()');
reset role;
select teste.ok('CSG16b a recusa mantém a marca',
  (select troca_de_senha_pendente from public.perfis where id = teste.csg_uid(3)) and teste.csg_trilhas(3) = 0);
select teste.csg_como(4);
set role authenticated;
select set_config('csg.r', public.registrar_troca_de_senha_propria()::text, false);
reset role;
select teste.ok('CSG15e sem linha guardada: grava o resumo, sem trilha',
  current_setting('csg.r') = 'false' and teste.csg_trilhas(4) = 0
  and exists (select 1 from privado.senhas_conhecidas where usuario_id = teste.csg_uid(4)));
-- Limite: 10 trocas por hora (a Ana já fez 1).
do $x$
declare i int;
begin
  for i in 2..10 loop
    update auth.users set encrypted_password = 'resumo-' || (i + 1) where id = teste.csg_uid(1); -- scan-secrets:allow (resumo fictício de fixture)
    perform teste.csg_como(1, 1);
    -- Com uma prova sabotada, as chamadas anteriores já gastaram vagas.
    begin
      perform public.registrar_troca_de_senha_propria();
    exception when others then null;
    end;
  end loop;
end $x$;
update auth.users set encrypted_password = 'resumo-12' where id = teste.csg_uid(1); -- scan-secrets:allow (resumo fictício de fixture)
select teste.csg_como(1, 1);
set role authenticated;
select teste.erro('CSG15f a 11a troca na hora bate no limite', 'select public.registrar_troca_de_senha_propria()', '54000');
reset role;
select set_config('request.jwt.claims', '', false);
