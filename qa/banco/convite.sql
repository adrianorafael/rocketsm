-- =====================================================================
-- Spec 0019: leitura do convite e aceite da política (CNV01 em diante).
-- Migração 20261218100000. Roda depois de contas.sql e antes de saida.sql,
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

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('cnv.bootstrap', coalesce((select bootstrap_concluido_em::text from public.instalacao), ''), false);

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'cnv' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'quem', :'leti', :'adm', :'feita', :'manual', :'inat']) u;
insert into public.perfis (id, nome, email, origem, troca_de_senha_pendente, ativo)
select x.id::uuid, x.nome, 'cnv' || right(x.id, 2) || chr(64) || 'exemplo.invalid', x.origem, x.pendente, x.ativo
  from (values (:'quem', 'Marcos Oliveira', 'manual', false, true),
               (:'leti', 'Letícia Souza Lima', 'convite', true, true),
               (:'adm', 'Ana Primeira', 'seed', true, true),
               (:'feita', 'Pessoa Que Já Aceitou', 'convite', false, true),
               (:'manual', 'Pessoa Manual', 'manual', true, true),
               (:'inat', 'Pessoa Inativa', 'convite', true, false)) x (id, nome, origem, pendente, ativo);
insert into public.papeis_usuario (usuario_id, papel) values (:'quem', 'administrador'), (:'adm', 'administrador');
insert into public.convites_usuario (email, nome, modo, estado, usuario_id, criado_por, criado_em)
values ('cnv02' || chr(64) || 'exemplo.invalid', 'Letícia Souza Lima', 'convite', 'cancelado', :'leti', :'feita', now() - interval '2 days'),
       ('cnv02' || chr(64) || 'exemplo.invalid', 'Letícia Souza Lima', 'convite', 'enviado', :'leti', :'quem', now() - interval '1 day');
update public.instalacao set bootstrap_concluido_em = null;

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
set role authenticated;
select teste.como(:'leti', 'aal1');
select set_config('cnv.aceite1', public.registrar_aceite_da_politica('203.0.113.7'::inet, 'c1900000-0000-0000-0000-0000000000aa'::uuid)::text, false);
select set_config('cnv.aceite2', public.registrar_aceite_da_politica(null, null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CNV04a as duas chamadas devolvem true', current_setting('cnv.aceite1') = 'true' and current_setting('cnv.aceite2') = 'true');
select teste.ok('CNV04b uma linha só, com ator, IP e correlação da primeira',
  (select count(*) = 1 and bool_and(a.ator_id = :'leti'::uuid and a.ator_tipo = 'usuario' and a.ip = '203.0.113.7'::inet
                                     and a.id_correlacao = 'c1900000-0000-0000-0000-0000000000aa'::uuid and a.canal = 'app')
     from public.auditoria a
    where a.acao = 'politica_aceita' and a.registro_id = :'leti'));

-- ---------------------------------------------------------------------
-- CNV05: fora do convite pendente, o aceite é recusado
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'feita', 'aal1');
select teste.erro('CNV05a convite já aceito', 'select public.registrar_aceite_da_politica()', '42501');
select teste.como(:'manual', 'aal1');
select teste.erro('CNV05b pendente de origem manual', 'select public.registrar_aceite_da_politica()', '42501');
select teste.como(:'inat', 'aal1');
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

-- Devolve o bootstrap como estava.
update public.instalacao set bootstrap_concluido_em = nullif(current_setting('cnv.bootstrap'), '')::timestamptz;
