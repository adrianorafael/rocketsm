-- =====================================================================
-- Spec 0003: autorização lida do banco, eventos de acesso e a conclusão
-- da troca de senha (AUT31 a AUT42, migração 20261205140000).
-- Roda depois da bateria e dos ataques, só no modo de migrações (as funções
-- vêm de 20261205130000_cria_rpcs_de_autenticacao.sql, que o modo --docs
-- não aplica). Cada verificação grava em teste.r com prefixo AUT.
-- Fixtures próprias, com ids que a bateria não usa; desfeitas no fim.
-- =====================================================================
\set ON_ERROR_STOP 1
\set adm   'a0000000-0000-0000-0000-000000000001'
\set sol   'a0000000-0000-0000-0000-000000000002'
\set demo  'a0000000-0000-0000-0000-000000000003'
\set inat  'a0000000-0000-0000-0000-000000000004'
\set conv  'a0000000-0000-0000-0000-000000000005'
\set conv2 'a0000000-0000-0000-0000-000000000006'
\set prov  'a0000000-0000-0000-0000-000000000007'
\set lote  'a0000000-0000-0000-0000-0000000000d0'

insert into public.lotes_demo (id, descricao, estado) values (:'lote', 'Lote AUT', 'ativo');
-- E-mails de domínio reservado (.invalid, RFC 2606): nunca entregáveis.
-- O hash de senha é um texto qualquer: o banco só compara o resumo dele.
insert into auth.users (id, email, encrypted_password) values
 (:'adm', 'adm.aut@exemplo.invalid', 'hash-adm'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'sol.aut@exemplo.invalid', 'hash-sol'), -- scan-secrets:allow (fixture fictícia)
 (:'demo', 'demo.aut@demo.feedsm.invalid', 'hash-demo'), -- scan-secrets:allow (fixture fictícia)
 (:'inat', 'inat.aut@exemplo.invalid', 'hash-inat'), -- scan-secrets:allow (fixture fictícia)
 (:'conv', 'conv.aut@exemplo.invalid', ''), -- scan-secrets:allow (fixture fictícia)
 (:'conv2', 'conv2.aut@exemplo.invalid', ''), -- scan-secrets:allow (fixture fictícia)
 (:'prov', 'prov.aut@exemplo.invalid', 'hash-provisorio'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email) values
 (:'adm', 'Adm AUT', 'adm.aut@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'Sol AUT', 'sol.aut@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'inat', 'Inat AUT', 'inat.aut@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email, lote_demo_id) values
 (:'demo', 'Demo AUT', 'demo.aut@demo.feedsm.invalid', :'lote'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email, origem, troca_de_senha_pendente) values
 (:'conv', 'Conv AUT', 'conv.aut@exemplo.invalid', 'seed', true), -- scan-secrets:allow (fixture fictícia)
 (:'conv2', 'Conv2 AUT', 'conv2.aut@exemplo.invalid', 'convite', true), -- scan-secrets:allow (fixture fictícia)
 (:'prov', 'Prov AUT', 'prov.aut@exemplo.invalid', 'manual', true); -- scan-secrets:allow (fixture fictícia)
update public.perfis set ativo = false, desativado_em = now() where id = :'inat';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'demo', 'administrador'), (:'demo', 'auditor'), (:'demo', 'agente'),
 (:'inat', 'agente'), (:'conv', 'administrador'), (:'conv2', 'administrador'), (:'prov', 'administrador');
select set_config('teste.bootstrap_antes', coalesce((select bootstrap_concluido_em::text from public.instalacao limit 1), ''), false);
update public.instalacao set bootstrap_concluido_em = null, demo_dedicada = false, mfa_obrigatorio_papeis = '{}';

-- Privilégios: só authenticated executa; anon nunca.
select teste.ok('AUT01 anon nao executa minha_autorizacao',
  not has_function_privilege('anon', 'public.minha_autorizacao()', 'execute')
  and has_function_privilege('authenticated', 'public.minha_autorizacao()', 'execute'));
select teste.ok('AUT02 anon nao executa registrar_evento_de_acesso nem concluir_definicao_de_senha',
  not has_function_privilege('anon', 'public.registrar_evento_de_acesso(text, inet, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.concluir_definicao_de_senha(text, inet, uuid)', 'execute'));
set role anon;
select teste.erro('AUT03 anon chamando minha_autorizacao recebe erro de permissao', 'select * from public.minha_autorizacao()');
reset role;

-- Papéis do banco, não do claim.
select set_config('request.jwt.claims', json_build_object('sub', :'sol', 'role', 'authenticated', 'aal', 'aal1',
  'app_metadata', json_build_object('papeis', json_build_array('administrador', 'auditor')))::text, false);
set role authenticated;
select teste.ok('AUT04 claim forjado com administrador nao vale: banco devolve so solicitante',
  (select papeis from public.minha_autorizacao()) = array['solicitante']::text[]);
reset role;

select teste.como(:'adm'); set role authenticated;
select teste.ok('AUT05 administrador real: papel vem da tabela, sem lote, sem MFA exigido',
  (select 'administrador' = any (papeis) and ativo and not demo_isolado and lote_demo_id is null and not mfa_exigido
     from public.minha_autorizacao()));
reset role;

-- RN-666, P-039: perfil do lote em instalação mista.
select teste.como(:'demo'); set role authenticated;
select teste.ok('AUT06 perfil demo em instalacao mista nao exerce administrador nem auditor',
  (select not (papeis && array['administrador', 'auditor']::text[]) from public.minha_autorizacao()));
select teste.ok('AUT07 perfil demo em instalacao mista mantem agente, isolado e com lote',
  (select 'agente' = any (papeis) and demo_isolado and lote_demo_id = :'lote'::uuid from public.minha_autorizacao()));
reset role;
update public.instalacao set demo_dedicada = true;
select teste.como(:'demo'); set role authenticated;
select teste.ok('AUT08 instalacao dedicada: perfil demo exerce administrador e nao e isolado',
  (select 'administrador' = any (papeis) and not demo_isolado from public.minha_autorizacao()));
reset role;
update public.instalacao set demo_dedicada = false;

-- RN-504: MFA exigido por papel.
update public.instalacao set mfa_obrigatorio_papeis = '{administrador}';
select teste.como(:'adm'); set role authenticated;
select teste.ok('AUT09 MFA exigido para administrador', (select mfa_exigido from public.minha_autorizacao()));
reset role;
select teste.como(:'sol'); set role authenticated;
select teste.ok('AUT10 MFA nao exigido para quem so e solicitante', (select not mfa_exigido from public.minha_autorizacao()));
reset role;
select teste.como(:'demo'); set role authenticated;
select teste.ok('AUT11 perfil demo em instalacao mista nao herda MFA de administrador que nao exerce',
  (select not mfa_exigido from public.minha_autorizacao()));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- Conta inativa: sem papéis. A Prova 77 tira `p.ativo` de
-- privado.usuario_ativo e derruba AUT12 e AUT13 (com a TAD20e e a m6).
select teste.como(:'inat'); set role authenticated;
select teste.ok('AUT12 conta desativada: ativo falso e nenhum papel',
  (select not ativo and papeis = '{}'::text[] from public.minha_autorizacao()));
select teste.ok('AUT13 conta desativada nao grava evento de acesso',
  public.registrar_evento_de_acesso('acesso_negado_administracao') = false);
reset role;

-- RN-519: login de administrador e auditor vai para a auditoria; o resto não.
-- Claims de quem acabou de entrar com senha: amr com 'password' agora e session_id.
create or replace function pg_temp.logado_agora(p_uid text, p_sessao text, p_segundos int default 0) returns void
language sql as $f$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1',
    'session_id', p_sessao,
    'amr', json_build_array(json_build_object('method', 'password',
      'timestamp', extract(epoch from now())::bigint - p_segundos)))::text, false);
$f$;
select pg_temp.logado_agora(:'adm', 'a0000000-5e55-0000-0000-000000000001');
set role authenticated;
select teste.ok('AUT14 login de administrador grava', public.registrar_evento_de_acesso('login', '203.0.113.7', null));
reset role;
select teste.como(:'sol'); set role authenticated;
select teste.ok('AUT15 login de solicitante nao grava', public.registrar_evento_de_acesso('login') = false);
select teste.ok('AUT16 acesso negado a administracao grava (RN-532)', public.registrar_evento_de_acesso('acesso_negado_administracao'));
select teste.erro('AUT17 acao fora da lista e recusada', $q$select public.registrar_evento_de_acesso('promover_a_admin')$q$, '22023');
reset role;
-- Desde a spec 0022 (PEND-219) o IP do parâmetro não vai à trilha: a AUT18
-- não olha o IP (a Prova 1 roda sem 20261205140000), e a CNV10b confere o nulo.
select teste.ok('AUT18 linhas ACAO com o ator da sessao, nunca de parametro',
  (select count(*) from public.auditoria where operacao = 'ACAO' and ator_id = :'adm' and acao = 'login') = 1
  and (select count(*) from public.auditoria where operacao = 'ACAO' and ator_id = :'sol' and acao = 'login') = 0
  and (select count(*) from public.auditoria where operacao = 'ACAO' and ator_id = :'sol' and acao = 'acesso_negado_administracao') = 1);

-- RN-508 e RN-547: marca de troca pendente e bootstrap.
select teste.como(:'conv'); set role authenticated;
-- O primeiro administrador é a conta do provisionamento (origem `seed`):
-- desde 20261218100500 (PEND-224) só ela conclui o bootstrap.
select teste.ok('AUT19 convite pendente aparece na autorizacao',
  (select troca_de_senha_pendente and origem = 'seed' from public.minha_autorizacao()));
select teste.erro('AUT20 a pessoa nao zera a marca por update direto',
  $q$update public.perfis set troca_de_senha_pendente = false where id = auth.uid()$q$, '42501');
reset role;
update auth.users set encrypted_password = 'hash-definido-1' where id = :'conv'; -- scan-secrets:allow (fixture fictícia)
-- Desde 20261218100100 (revisão da spec 0019, achado 1), a senha do convite
-- pede o aceite da política na trilha e o link recente no amr; gravados
-- aqui pelo dono, para a verificação valer também sem essa migração (Prova 1).
insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, canal)
values (:'conv', 'usuario', 'public.perfis', :'conv', 'ACAO', 'politica_aceita', '{"documento": "politica_de_privacidade"}', 'app');
select set_config('request.jwt.claims', json_build_object('sub', :'conv', 'role', 'authenticated', 'aal', 'aal1',
  'amr', json_build_array(json_build_object('method', 'invite', 'timestamp', extract(epoch from now())::bigint)))::text, false);
set role authenticated;
select teste.ok('AUT21 convite do primeiro administrador conclui o bootstrap', public.concluir_definicao_de_senha('convite'));
select teste.ok('AUT22 marca zerada depois da definicao', (select not troca_de_senha_pendente from public.minha_autorizacao()));
reset role;
update auth.users set encrypted_password = 'hash-definido-2' where id = :'conv'; -- scan-secrets:allow (fixture fictícia)
set role authenticated;
select teste.ok('AUT23 bootstrap so conclui uma vez', public.concluir_definicao_de_senha('convite') = false);
select teste.erro('AUT24 motivo fora da lista e recusado', $q$select public.concluir_definicao_de_senha('qualquer')$q$, '22023');
reset role;
select teste.ok('AUT25 bootstrap_concluido_em gravado e auditoria da senha definida',
  (select bootstrap_concluido_em is not null from public.instalacao limit 1)
  and (select count(*) from public.auditoria where ator_id = :'conv' and acao = 'senha_definida') = 2);
update public.instalacao set bootstrap_concluido_em = null;
select teste.como(:'sol'); set role authenticated;
select teste.ok('AUT26 convite de quem nao e administrador nao conclui o bootstrap', public.concluir_definicao_de_senha('convite') = false);
reset role;
select teste.ok('AUT27 bootstrap continua vazio', (select bootstrap_concluido_em is null from public.instalacao limit 1));

-- eventos_limite segue sem acesso pela Data API (CTRL-009).
set role authenticated;
select teste.erro('AUT28 authenticated nao grava em eventos_limite', $q$insert into public.eventos_limite (chave) values ('login:x')$q$);
reset role;
set role anon;
select teste.erro('AUT29 anon nao le eventos_limite', 'select count(*) from public.eventos_limite');
reset role;
select teste.ok('AUT30 chave acima de 200 caracteres e recusada pelo check',
  teste.exec('insert into public.eventos_limite (chave) values (repeat(''x'', 201))') = -1);

-- Risco residual 1 da spec 0003, fechado por 20261205140000. Estas verificações
-- só olham as RPCs e as tabelas públicas, para rodarem também SEM essa
-- migração: qa/banco/provar-regressao.sh exige que AUT31, AUT32, AUT33,
-- AUT36, AUT37, AUT38, AUT39 e AUT40 FALHEM lá (o teste pega o furo); AUT42
-- também, porque a tabela de resumos nem existe.
update public.instalacao set bootstrap_concluido_em = null;
select teste.como(:'prov'); set role authenticated;
select teste.erro('AUT31 marca pendente: concluir sem trocar a senha e recusado',
  $q$select public.concluir_definicao_de_senha('primeiro_acesso')$q$, '42501');
select teste.ok('AUT32 a marca continua ligada depois da tentativa',
  (select troca_de_senha_pendente from public.minha_autorizacao()));
reset role;
select teste.como(:'conv2'); set role authenticated;
do $$ begin perform public.concluir_definicao_de_senha('convite'); exception when others then null; end $$;
reset role;
select teste.ok('AUT33 convite de administrador sem senha nova nao conclui o bootstrap',
  (select bootstrap_concluido_em is null from public.instalacao limit 1)
  and (select troca_de_senha_pendente from public.perfis where id = :'conv2'));
update auth.users set encrypted_password = 'hash-definido-prov' where id = :'prov'; -- scan-secrets:allow (fixture fictícia)
select teste.como(:'prov'); set role authenticated;
select teste.ok('AUT34 com a senha trocada de fato, conclui sem erro', public.concluir_definicao_de_senha('primeiro_acesso') = false);
select teste.ok('AUT35 e a marca fica zerada', (select not troca_de_senha_pendente from public.minha_autorizacao()));
select teste.erro('AUT36 chamar de novo sem nova troca e recusado',
  $q$select public.concluir_definicao_de_senha('recuperacao')$q$, '42501');
reset role;

-- Eventos de acesso: lista fechada, ator da sessão, login verossímil.
select teste.como(:'adm'); set role authenticated;
select teste.ok('AUT37 login sem amr de senha nao grava', public.registrar_evento_de_acesso('login') = false);
reset role;
select pg_temp.logado_agora(:'adm', 'a0000000-5e55-0000-0000-000000000002', 600);
set role authenticated;
select teste.ok('AUT38 login com amr de 10 minutos atras nao grava', public.registrar_evento_de_acesso('login') = false);
reset role;
select pg_temp.logado_agora(:'adm', 'a0000000-5e55-0000-0000-000000000003');
set role authenticated;
select teste.ok('AUT39 login recente grava uma vez por sessao',
  public.registrar_evento_de_acesso('login') and public.registrar_evento_de_acesso('login') = false);
select teste.ok('AUT40 administrador nao registra acesso negado a administracao',
  public.registrar_evento_de_acesso('acesso_negado_administracao') = false);
reset role;
select teste.ok('AUT41 ator sempre da sessao: a funcao nao tem parametro de ator e as linhas sao de quem chamou',
  (select proargnames from pg_proc where oid = 'public.registrar_evento_de_acesso(text, inet, uuid)'::regprocedure)
    = array['p_acao', 'p_ip', 'p_id_correlacao']
  and not exists (select 1 from public.auditoria a
                   where a.operacao = 'ACAO' and a.registro_id in (:'adm', :'sol', :'conv', :'conv2', :'prov')
                     and a.ator_id::text <> a.registro_id));
set role authenticated;
select teste.erro('AUT42 authenticated nao le os resumos de senha', 'select count(*) from privado.senhas_conhecidas'); -- scan-secrets:allow (nome de tabela)
reset role;

-- Desfaz (a auditoria é imutável: as linhas ACAO ficam, sem efeito no resto).
select set_config('request.jwt.claims', '', false);
update public.instalacao set bootstrap_concluido_em = nullif(current_setting('teste.bootstrap_antes'), '')::timestamptz;
delete from public.papeis_usuario where usuario_id in (:'adm', :'sol', :'demo', :'inat', :'conv', :'conv2', :'prov');

select 'AUT: ' || count(*) || ' verificacoes, ' || count(*) filter (where not ok) || ' falhas' from teste.r where nome like 'AUT%';
