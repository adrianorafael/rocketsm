-- =====================================================================
-- Spec 0019: leitura do convite e aceite da política (CNV01 em diante).
-- Migração 20261218100000 e as correções da revisão (20261218100100: a
-- senha do convite só com o aceite e o link, CNV07; 20261218100200: o
-- primeiro administrador só do provisionamento e o IP do aceite nulo,
-- CNV03c e CNV04b) e da reconferência (20261218100500: o bootstrap só pela
-- origem `seed`, CNV08; 20261218100600: o aceite só com o link recente,
-- CNV09) e da spec 0022 (20261223100000 e 20261223100100: o IP de quem
-- chama fora da trilha da senha e dos eventos de acesso, CNV10). Roda
-- depois de contas.sql e antes de saida.sql,
-- só no modo de migrações e só se a migração existe. Fixtures próprias, com
-- o prefixo c1900000 nos UUIDs; os e-mails são montados com chr(64) (sem
-- arroba literal no arquivo). O estado do bootstrap da instalação é guardado
-- e devolvido no fim (configuracao.sql depende dele).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set quem   'c1900000-0000-0000-0000-000000000001'
\set leti   'c1900000-0000-0000-0000-000000000002'
\set adm    'c1900000-0000-0000-0000-000000000003'
\set feita  'c1900000-0000-0000-0000-000000000004'
\set manual 'c1900000-0000-0000-0000-000000000005'
\set inat   'c1900000-0000-0000-0000-000000000006'
\set adm2   'c1900000-0000-0000-0000-000000000007'
\set sen1   'c1900000-0000-0000-0000-000000000008'
\set sen2   'c1900000-0000-0000-0000-000000000009'
\set sen3   'c1900000-0000-0000-0000-00000000000a'
\set sen4   'c1900000-0000-0000-0000-00000000000b'
\set madm   'c1900000-0000-0000-0000-00000000000c'
\set sen5   'c1900000-0000-0000-0000-00000000000d'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('cnv.bootstrap', coalesce((select bootstrap_concluido_em::text from public.instalacao), ''), false);

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'cnv' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'quem', :'leti', :'adm', :'feita', :'manual', :'inat', :'adm2', :'sen1', :'sen2', :'sen3', :'sen4', :'madm', :'sen5']) u;
insert into public.perfis (id, nome, email, origem, troca_de_senha_pendente, ativo)
select x.id::uuid, x.nome, 'cnv' || right(x.id, 2) || chr(64) || 'exemplo.invalid', x.origem, x.pendente, x.ativo
  from (values (:'quem', 'Marcos Oliveira', 'manual', false, true),
               (:'leti', 'Letícia Souza Lima', 'convite', true, true),
               (:'adm', 'Ana Primeira', 'seed', true, true),
               (:'feita', 'Pessoa Que Já Aceitou', 'convite', false, true),
               (:'manual', 'Pessoa Manual', 'manual', true, true),
               (:'inat', 'Pessoa Inativa', 'convite', true, false),
               (:'adm2', 'Bruno Segundo', 'convite', true, true),
               (:'sen1', 'Pessoa Sem Aceite', 'convite', true, true),
               (:'sen2', 'Pessoa Sem Link', 'convite', true, true),
               (:'sen3', 'Pessoa Link Vencido', 'convite', true, true),
               (:'sen4', 'Pessoa Pela Troca', 'seed', true, true),
               (:'madm', 'Pessoa Manual Adm', 'manual', true, true),
               (:'sen5', 'Pessoa Sessão Antiga', 'convite', true, true)) x (id, nome, origem, pendente, ativo);
insert into public.papeis_usuario (usuario_id, papel) values (:'quem', 'administrador'), (:'adm', 'administrador'),
  (:'adm2', 'administrador'), (:'sen4', 'administrador'), (:'madm', 'administrador');
insert into public.convites_usuario (email, nome, modo, estado, usuario_id, criado_por, criado_em)
values ('cnv02' || chr(64) || 'exemplo.invalid', 'Letícia Souza Lima', 'convite', 'cancelado', :'leti', :'feita', now() - interval '2 days'),
       ('cnv02' || chr(64) || 'exemplo.invalid', 'Letícia Souza Lima', 'convite', 'enviado', :'leti', :'quem', now() - interval '1 day');
update public.instalacao set bootstrap_concluido_em = null;

-- Claims de quem chegou por um link (`invite` ou `recovery`) há p_idade segundos.
create function pg_temp.pelo_link(p_uid text, p_metodo text, p_idade integer) returns void language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1',
    'amr', json_build_array(json_build_object('method', p_metodo,
      'timestamp', extract(epoch from now())::bigint - p_idade)))::text, false);
$f$;

-- ---------------------------------------------------------------------
-- CNV01: o convidado lê o próprio convite (RF-G04); quem convidou é o do
-- convite mais novo (o anterior, cancelado, foi de outra pessoa)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'leti', 'aal1');
select teste.ok('CNV01a convite pendente: uma linha', (select count(*) from public.ler_meu_convite()) = 1);
select teste.ok('CNV01b nome, e-mail, instalação e quem convidou',
  (select nome = 'Letícia Souza Lima' and email = 'cnv02' || chr(64) || 'exemplo.invalid'
          and instalacao = (select i.nome_exibido from public.instalacao i) and convidado_por = 'Marcos Oliveira'
          and not primeiro_administrador
     from public.ler_meu_convite()));

-- ---------------------------------------------------------------------
-- CNV02: só a conta de convite com a troca pendente lê alguma coisa
-- ---------------------------------------------------------------------
select teste.como(:'feita', 'aal1');
select teste.ok('CNV02a convite já aceito: nada', (select count(*) from public.ler_meu_convite()) = 0);
select teste.como(:'manual', 'aal1');
select teste.ok('CNV02b pendente de origem manual: nada', (select count(*) from public.ler_meu_convite()) = 0);
select teste.como(:'inat', 'aal1');
select teste.ok('CNV02c conta inativa: nada', (select count(*) from public.ler_meu_convite()) = 0);
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.erro('CNV02d anon não executa', 'select * from public.ler_meu_convite()', '42501');
reset role;

-- ---------------------------------------------------------------------
-- CNV03: o primeiro administrador (TELA-006) só antes do bootstrap
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal1');
select teste.ok('CNV03a administrador do provisionamento antes do bootstrap: primeiro',
  (select primeiro_administrador and convidado_por is null from public.ler_meu_convite()));
-- Achado 9 da revisão (migração 20261218100200): o administrador convidado
-- antes do bootstrap não é o primeiro; só a conta do provisionamento.
select teste.como(:'adm2', 'aal1');
select teste.ok('CNV03c administrador convidado antes do bootstrap: não é o primeiro',
  (select count(*) = 1 and bool_and(not primeiro_administrador) from public.ler_meu_convite()));
reset role;
update public.instalacao set bootstrap_concluido_em = now();
set role authenticated;
select teste.como(:'adm', 'aal1');
select teste.ok('CNV03b depois do bootstrap: não é mais o primeiro',
  (select count(*) = 1 and bool_and(not primeiro_administrador) from public.ler_meu_convite()));
reset role;

-- ---------------------------------------------------------------------
-- CNV04: o aceite da política vai para a trilha, uma vez (RF-G07, P-262)
-- ---------------------------------------------------------------------
-- Desde 20261218100600 (PEND-225) o aceite também exige o link recente.
select pg_temp.pelo_link(:'leti', 'invite', 10);
set role authenticated;
select set_config('cnv.aceite1', public.registrar_aceite_da_politica('203.0.113.7'::inet, 'c1900000-0000-0000-0000-0000000000aa'::uuid)::text, false);
select set_config('cnv.aceite2', public.registrar_aceite_da_politica(null, null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CNV04a as duas chamadas devolvem true', current_setting('cnv.aceite1') = 'true' and current_setting('cnv.aceite2') = 'true');
-- Achado 8 da revisão (migração 20261218100200): o IP de quem chama não vai à trilha.
select teste.ok('CNV04b uma linha só, com o ator e a correlação da primeira e sem o IP declarado',
  (select count(*) = 1 and bool_and(a.ator_id = :'leti'::uuid and a.ator_tipo = 'usuario' and a.ip is null
                                     and a.id_correlacao = 'c1900000-0000-0000-0000-0000000000aa'::uuid and a.canal = 'app')
     from public.auditoria a
    where a.acao = 'politica_aceita' and a.registro_id = :'leti'));

-- ---------------------------------------------------------------------
-- CNV05: fora do convite pendente, o aceite é recusado
-- ---------------------------------------------------------------------
-- Com o link recente, para só a guarda da conta recusar (a Prova 31 tira a guarda).
select pg_temp.pelo_link(:'feita', 'invite', 10);
set role authenticated;
select teste.erro('CNV05a convite já aceito', 'select public.registrar_aceite_da_politica()', '42501');
reset role;
select pg_temp.pelo_link(:'manual', 'invite', 10);
set role authenticated;
select teste.erro('CNV05b pendente de origem manual', 'select public.registrar_aceite_da_politica()', '42501');
reset role;
select pg_temp.pelo_link(:'inat', 'invite', 10);
set role authenticated;
select teste.erro('CNV05c conta inativa', 'select public.registrar_aceite_da_politica()', '42501');
reset role;
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.erro('CNV05d anon não executa', 'select public.registrar_aceite_da_politica()', '42501');
reset role;
select teste.ok('CNV05e nenhuma linha de aceite das contas recusadas',
  (select count(*) = 0 from public.auditoria a
    where a.acao = 'politica_aceita' and a.registro_id in (:'feita', :'manual', :'inat')));

-- ---------------------------------------------------------------------
-- CNV06: as duas funções são security definer com search_path vazio
-- ---------------------------------------------------------------------
select teste.ok('CNV06a security definer e search_path vazio',
  (select count(*) = 2 and bool_and(p.prosecdef and p.proconfig @> array['search_path=""'])
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('ler_meu_convite', 'registrar_aceite_da_politica')));

-- ---------------------------------------------------------------------
-- CNV07: a primeira senha da conta de convite só sai do aceite (achado 1
-- da revisão, migração 20261218100100). Uma conta por ataque, para um
-- ataque que passe não mudar as outras verificações. A Prova 32
-- (provar-regressao.sh) remove a migração e exige que falhem exatamente
-- CNV07a a CNV07e e CNV07g.
-- ---------------------------------------------------------------------
update public.instalacao set bootstrap_concluido_em = null;
-- A senha nova já gravada no Auth: o banco só compara o resumo do hash.
update auth.users set encrypted_password = 'hash-cnv07-' || right(id::text, 2) -- scan-secrets:allow (fixture fictícia)
 where id in (:'leti', :'sen1', :'sen2', :'sen3', :'sen4', :'madm');
-- O aceite das contas que não testam a falta dele, gravado pelo dono.
insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, canal)
select u::uuid, 'usuario', 'public.perfis', u, 'ACAO', 'politica_aceita', '{"documento": "politica_de_privacidade"}', 'app'
  from unnest(array[:'sen2', :'sen3', :'sen4']) u;

select pg_temp.pelo_link(:'sen1', 'invite', 10);
set role authenticated;
select teste.erro('CNV07a convite sem o aceite da política: a senha não conclui',
  $q$select public.concluir_definicao_de_senha('convite')$q$, '42501');
reset role;
select teste.como(:'sen2', 'aal1');
set role authenticated;
select teste.erro('CNV07b convite com aceite, sem o link no amr: a senha não conclui',
  $q$select public.concluir_definicao_de_senha('convite')$q$, '42501');
reset role;
select pg_temp.pelo_link(:'sen3', 'invite', 20 * 60);
set role authenticated;
select teste.erro('CNV07c convite com aceite e link de 20 minutos: a senha não conclui',
  $q$select public.concluir_definicao_de_senha('convite')$q$, '42501');
reset role;
select pg_temp.pelo_link(:'sen4', 'invite', 10);
set role authenticated;
select teste.erro('CNV07d conta do provisionamento pela troca do primeiro acesso (TELA-008): recusada',
  $q$select public.concluir_definicao_de_senha('primeiro_acesso')$q$, '42501');
reset role;
select pg_temp.pelo_link(:'madm', 'invite', 10);
set role authenticated;
select teste.erro('CNV07e administrador de origem manual com o motivo do convite: recusado',
  $q$select public.concluir_definicao_de_senha('convite')$q$, '42501');
reset role;
-- Com o aceite (CNV04) e o link de senha recente, o convite conclui.
select pg_temp.pelo_link(:'leti', 'recovery', 30);
set role authenticated;
select set_config('cnv.conclui', public.concluir_definicao_de_senha('convite')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CNV07f convite com o aceite e o link recente: conclui e zera a troca pendente',
  current_setting('cnv.conclui') = 'false' and (select not troca_de_senha_pendente from public.perfis where id = :'leti'));
select teste.ok('CNV07g as recusadas continuam pendentes e o bootstrap não foi concluído',
  (select count(*) = 5 and bool_and(troca_de_senha_pendente) from public.perfis
    where id in (:'sen1', :'sen2', :'sen3', :'sen4', :'madm'))
  and (select bootstrap_concluido_em is null from public.instalacao limit 1));

-- ---------------------------------------------------------------------
-- CNV08: o bootstrap só conclui pela conta do provisionamento (PEND-224,
-- migração 20261218100500). A Prova 34 remove a migração e exige que
-- falhe exatamente CNV08a.
-- ---------------------------------------------------------------------
update auth.users set encrypted_password = 'hash-cnv08-' || right(id::text, 2) -- scan-secrets:allow (fixture fictícia)
 where id in (:'adm2', :'adm');
insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, canal)
select u::uuid, 'usuario', 'public.perfis', u, 'ACAO', 'politica_aceita', '{"documento": "politica_de_privacidade"}', 'app'
  from unnest(array[:'adm2', :'adm']) u;
update public.instalacao set bootstrap_concluido_em = null;
select pg_temp.pelo_link(:'adm2', 'invite', 10);
set role authenticated;
select set_config('cnv.adm2', public.concluir_definicao_de_senha('convite')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CNV08a administrador de origem convite: a senha conclui, mas o bootstrap não',
  current_setting('cnv.adm2') = 'false'
  and (select not troca_de_senha_pendente from public.perfis where id = :'adm2')
  and (select bootstrap_concluido_em is null from public.instalacao limit 1),
  current_setting('cnv.adm2'));
-- Bootstrap aberto de novo, para a CNV08b não depender da CNV08a (Prova 34).
update public.instalacao set bootstrap_concluido_em = null;
select pg_temp.pelo_link(:'adm', 'invite', 10);
set role authenticated;
select set_config('cnv.adm', public.concluir_definicao_de_senha('convite')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CNV08b a conta do provisionamento conclui o bootstrap',
  current_setting('cnv.adm') = 'true' and (select bootstrap_concluido_em is not null from public.instalacao limit 1),
  current_setting('cnv.adm'));

-- ---------------------------------------------------------------------
-- CNV09: o aceite da política só com o link recente (PEND-225, migração
-- 20261218100600). A Prova 35 remove a migração e exige que falhem
-- exatamente CNV09a e CNV09b.
-- ---------------------------------------------------------------------
select pg_temp.pelo_link(:'sen5', 'invite', 30 * 24 * 60 * 60);
set role authenticated;
select teste.erro('CNV09a sessão do convite de 30 dias: o aceite é recusado',
  'select public.registrar_aceite_da_politica()', '42501');
reset role;
select teste.como(:'sen5', 'aal1');
set role authenticated;
select teste.erro('CNV09b sessão sem link no amr: o aceite é recusado',
  'select public.registrar_aceite_da_politica()', '42501');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CNV09c nenhuma linha de aceite da sessão sem o link recente',
  (select count(*) = 0 from public.auditoria a where a.acao = 'politica_aceita' and a.registro_id = :'sen5'));

-- ---------------------------------------------------------------------
-- CNV10: o IP de quem chama não vai à trilha (spec 0022, RF-J01 e RF-J02,
-- PEND-219; migrações 20261223100000 e 20261223100100). Cada chamada manda
-- um `p_ip` preenchido; a linha precisa existir e ter `ip` nulo (sem a
-- linha, a verificação passaria no vazio). Fixtures próprias (0e a 10). A
-- Prova 79 remove 20261223100000 e espera só a CNV10a (as Provas 32 e 34
-- também a removem e também a esperam); a Prova 80 remove 20261223100100 e
-- espera CNV10b, CNV10c e, desde a emenda da revisão da 0.21.0 (RF-J16,
-- R0210c-05), a CNV10e (`sessoes_encerradas_outros`, a terceira ação).
-- ---------------------------------------------------------------------
\set ipsen 'c1900000-0000-0000-0000-00000000000e'
\set ipadm 'c1900000-0000-0000-0000-00000000000f'
\set ipsol 'c1900000-0000-0000-0000-000000000010'
insert into auth.users (id, email)
select u::uuid, 'cnv' || right(u, 2) || chr(64) || 'exemplo.invalid' from unnest(array[:'ipsen', :'ipadm', :'ipsol']) u;
insert into public.perfis (id, nome, email, origem)
select u::uuid, 'Pessoa IP ' || right(u, 2), 'cnv' || right(u, 2) || chr(64) || 'exemplo.invalid', 'manual'
  from unnest(array[:'ipsen', :'ipadm', :'ipsol']) u;
insert into public.papeis_usuario (usuario_id, papel) values (:'ipadm', 'administrador');
-- A senha trocada no Auth (sem troca pendente, sem resumo guardado: a recuperação conclui).
update auth.users set encrypted_password = 'hash-cnv10-' || right(id::text, 2) where id = :'ipsen'; -- scan-secrets:allow (fixture fictícia)

select pg_temp.pelo_link(:'ipsen', 'recovery', 10);
set role authenticated;
select set_config('cnv.ipsen', public.concluir_definicao_de_senha('recuperacao', '198.51.100.23'::inet, null)::text, false);
reset role;
select pg_temp.pelo_link(:'ipadm', 'password', 5);
set role authenticated;
select set_config('cnv.ipadm', public.registrar_evento_de_acesso('login', '198.51.100.23'::inet, null)::text, false);
reset role;
select teste.como(:'ipsol', 'aal1');
set role authenticated;
select set_config('cnv.ipsol', public.registrar_evento_de_acesso('acesso_negado_administracao', '198.51.100.23'::inet, null)::text, false);
select set_config('cnv.ipout', public.registrar_evento_de_acesso('sessoes_encerradas_outros', '198.51.100.23'::inet, null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CNV10a senha definida com p_ip preenchido: a linha existe e o IP é nulo',
  current_setting('cnv.ipsen') = 'false'
  and (select count(*) = 1 and bool_and(a.ip is null) from public.auditoria a
        where a.ator_id = :'ipsen' and a.operacao = 'ACAO' and a.acao = 'senha_definida'),
  (select string_agg(coalesce(host(a.ip), 'nulo'), ',') from public.auditoria a where a.ator_id = :'ipsen' and a.acao = 'senha_definida'));
select teste.ok('CNV10b login com p_ip preenchido: a linha existe e o IP é nulo',
  current_setting('cnv.ipadm') = 'true'
  and (select count(*) = 1 and bool_and(a.ip is null) from public.auditoria a
        where a.ator_id = :'ipadm' and a.operacao = 'ACAO' and a.acao = 'login'),
  (select string_agg(coalesce(host(a.ip), 'nulo'), ',') from public.auditoria a where a.ator_id = :'ipadm' and a.acao = 'login'));
select teste.ok('CNV10c acesso negado com p_ip preenchido: a linha existe e o IP é nulo',
  current_setting('cnv.ipsol') = 'true'
  and (select count(*) = 1 and bool_and(a.ip is null) from public.auditoria a
        where a.ator_id = :'ipsol' and a.operacao = 'ACAO' and a.acao = 'acesso_negado_administracao'),
  (select string_agg(coalesce(host(a.ip), 'nulo'), ',') from public.auditoria a where a.ator_id = :'ipsol' and a.acao = 'acesso_negado_administracao'));
select teste.ok('CNV10e sessões encerradas nos outros dispositivos com p_ip preenchido: a linha existe e o IP é nulo',
  current_setting('cnv.ipout') = 'true'
  and (select count(*) = 1 and bool_and(a.ip is null) from public.auditoria a
        where a.ator_id = :'ipsol' and a.operacao = 'ACAO' and a.acao = 'sessoes_encerradas_outros'),
  (select string_agg(coalesce(host(a.ip), 'nulo'), ',') from public.auditoria a where a.ator_id = :'ipsol' and a.acao = 'sessoes_encerradas_outros'));
select teste.ok('CNV10d as duas RPCs mantêm a assinatura com p_ip (R10)',
  (select proargnames from pg_proc where oid = 'public.concluir_definicao_de_senha(text, inet, uuid)'::regprocedure)
    = array['p_motivo', 'p_ip', 'p_id_correlacao']
  and (select proargnames from pg_proc where oid = 'public.registrar_evento_de_acesso(text, inet, uuid)'::regprocedure)
    = array['p_acao', 'p_ip', 'p_id_correlacao']);

-- Devolve o bootstrap como estava.
update public.instalacao set bootstrap_concluido_em = nullif(current_setting('cnv.bootstrap'), '')::timestamptz;
