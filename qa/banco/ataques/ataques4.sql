\pset tuples_only on
\pset format unaligned
\set mariana '00000000-0000-0000-0000-000000000010'
\set paula   '00000000-0000-0000-0000-000000000011'
\set rafael  '00000000-0000-0000-0000-00000000000e'
\set igor    '00000000-0000-0000-0000-000000000013'
\set d1      '00000000-0000-0000-0000-0000000000d1'
\set d2      '00000000-0000-0000-0000-0000000000d2'
reset role;
select set_config('request.jwt.claims', '', false);
delete from teste.r where nome like 'T%';

-- ============ A. Escrita do perfil do lote por função definer ============
-- Configuração errada simulada: o agente do lote foi posto no grupo real 1.
insert into public.membros_grupo (grupo_id, usuario_id) values (1, :'d2') on conflict do nothing;
select teste.como(:'d2', 'aal2'); set role authenticated;
select teste.ok('T029a agente do lote no grupo real nao le INC real do grupo', (select count(*) from public.tarefas where id = 7) = 0);
select teste.erro('T029b nem abre INC no grupo real', $q$insert into public.tarefas (tipo, estado, titulo, aberto_por_id, grupo_atribuido_id) values ('incidente','novo','Do lote no grupo real','00000000-0000-0000-0000-0000000000d2',1)$q$);
select teste.ok('T029c nem assume INC real', teste.exec($q$update public.tarefas set responsavel_id = auth.uid() where id = 7$q$) <= 0);
reset role;
-- Chat: vínculo Slack do agente do lote e do admin do lote
insert into public.identidades_externas (usuario_id, provedor, id_workspace, id_externo) values (:'d2', 'slack', 'T0123ABCD', 'U0DEMO2'), (:'d1', 'slack', 'T0123ABCD', 'U0DEMO1') on conflict do nothing;
-- APR de registro real com o admin do lote como aprovador (criada pelo dono,
-- sem sessão de perfil do lote para o carimbo).
select set_config('request.jwt.claims', '', false);
insert into public.aprovacoes (tarefa_id, aprovador_id) values (3, :'d1');
select set_config('tv.apr_real', (select max(id)::text from public.aprovacoes where aprovador_id = :'d1' and tarefa_id = 3), false);
set role feedsm_integracao;
begin;
select teste.origem('5', 'segredo-slack');
select teste.erro('T029d agente do lote nao assume INC real pelo chat', $q$select public.assumir_pelo_chat(7, 'T0123ABCD', 'U0DEMO2')$q$);
commit;
begin;
select teste.origem('5', 'segredo-slack');
select teste.erro('T029e admin do lote nao aprova APR de registro real pelo chat', $q$select public.decidir_aprovacao_pelo_chat(current_setting('tv.apr_real')::bigint, 'T0123ABCD', 'U0DEMO1', 'aprovada')$q$, 'P0002');
commit;
reset role;
select teste.como(:'d1', 'aal2'); set role authenticated;
select teste.erro('T029f admin do lote nao aprova APR de registro real no app', $q$select public.decidir_aprovacao(current_setting('tv.apr_real')::bigint, 'aprovada', 'ok')$q$);
reset role;
select teste.ok('T029g APR real segue pendente', (select estado = 'pendente' from public.aprovacoes where id = current_setting('tv.apr_real')::bigint));
-- Carrinho do lote em portal real / com beneficiário real
insert into public.carrinhos (usuario_id, portal_id) values (:'d1', 1) on conflict do nothing;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select c.id, 1, 1, :'d1' from public.carrinhos c where c.usuario_id = :'d1' and c.portal_id = 1;
insert into public.carrinhos (usuario_id, portal_id) values (:'d1', 4) on conflict do nothing;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select c.id, 13, (select id from public.versoes_formulario where item_catalogo_id = 13 limit 1), :'mariana' from public.carrinhos c where c.usuario_id = :'d1' and c.portal_id = 4;
select teste.como(:'d1', 'aal2'); set role authenticated;
select teste.erro('T029h admin do lote nao submete carrinho em portal real', $q$select public.submeter_carrinho((select id from public.carrinhos where usuario_id = auth.uid() and portal_id = 1))$q$, null);
select teste.erro('T029i nem com beneficiario real no portal do lote', $q$select public.submeter_carrinho((select id from public.carrinhos where usuario_id = auth.uid() and portal_id = 4))$q$, null);
-- Storage: marca e anexos
select teste.erro('T029j admin do lote nao envia objeto na marca', $q$insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/logo-demo.png')$q$, null);
reset role;
select teste.como(:'d2', 'aal2'); set role authenticated;
select teste.erro('T029k anexo do registro do lote com caminho de registro real recusado', $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (55, 'publica', 'tarefas/7/forjado.png', 'forjado.png', 'image/png', 1)$q$, null);
select 'T029l anexo do lote com caminho tarefas/55/../7/:', teste.exec($q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho, enviado_por) values (55, 'publica', 'tarefas/55/../7/travessia.png', 'travessia.png', 'image/png', 1, auth.uid())$q$);
select 'T029m objeto nesse caminho:', teste.exec($q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/55/../7/travessia.png')$q$);
select teste.erro('T029n objeto direto na pasta do registro real recusado', $q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/7/demo.png')$q$, null);
select 'T029o objeto em tarefas/0055/ (zeros):', teste.exec($q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/0055/zeros.png')$q$);
reset role;
select 'T029p o que o perfil do lote gravou fora do lote (dono):',
  (select count(*) from public.tarefas where lote_demo_id is null and (aberto_por_id in (:'d1', :'d2') or responsavel_id in (:'d1', :'d2'))),
  (select count(*) from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id where t.lote_demo_id is null and a.aprovador_id in (:'d1', :'d2') and a.estado <> 'pendente'),
  (select count(*) from storage.objects where bucket_id = 'marca' and name like '%demo%');
delete from public.membros_grupo where grupo_id = 1 and usuario_id = :'d2';

-- ============ B. Papel no JWT x papel no banco ============
select teste.abrir_trilha();
select set_config('request.jwt.claims', json_build_object('sub', :'mariana', 'role', 'authenticated', 'aal', 'aal2',
  'app_metadata', json_build_object('papeis', json_build_array('administrador', 'auditor')), 'user_role', 'administrador')::text, false);
set role authenticated;
select teste.ok('T029q JWT dizendo administrador nao da papel a solicitante', not privado.tem_papel('administrador') and (select count(*) from public.auditoria) = 0);
reset role;
select teste.fechar_trilha();
select set_config('request.jwt.claims', json_build_object('sub', :'d1', 'role', 'service_role', 'aal', 'aal2',
  'app_metadata', json_build_object('papeis', json_build_array('administrador')))::text, false);
set role authenticated;
select teste.ok('T029r JWT do admin do lote com papel administrador e role service_role nao vale', not privado.tem_papel('administrador') and (select count(*) from public.resumo_registros_sensiveis()) = 0);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('T029s gancho do token nao poe administrador no claim do admin do lote',
  not coalesce((public.gancho_token_acesso(jsonb_build_object('user_id', :'d1', 'claims', jsonb_build_object('sub', :'d1'))) -> 'claims' -> 'app_metadata' -> 'papeis') ? 'administrador', false),
  (public.gancho_token_acesso(jsonb_build_object('user_id', :'d1', 'claims', jsonb_build_object('sub', :'d1'))) -> 'claims')::text);
-- Instalação passa a dedicada e volta: o papel acompanha o banco, não o token
update public.instalacao set demo_dedicada = true;
select teste.como(:'d1', 'aal2'); set role authenticated;
select 'T029t admin do lote com instalacao dedicada tem administrador:', privado.tem_papel('administrador');
reset role;
update public.instalacao set demo_dedicada = false;
select teste.como(:'d1', 'aal2'); set role authenticated;
select teste.ok('T029u voltou a mista: perde administrador na hora', not privado.tem_papel('administrador'));
reset role;

-- ============ C. Decodificador de entidades ============
create temp table t028 (caso text, tarefa bigint, corpo text, esperado text);
insert into t028 values
 ('decimal com 8 digitos (zeros)', 7, 'Senha do switch c&#00000111;re: trocar amanhã', 'recusa'),
 ('hex com 7 digitos (zeros)', 7, 'Senha do switch c&#x000006F;re: trocar amanhã', 'recusa'),
 ('decimal sem ponto e virgula', 7, 'Senha do switch c&#111re: trocar amanhã', 'recusa'),
 ('entidade nomeada maiuscula &OTILDE;', 7, 'Senha do switch core: trocar amanh&ATILDE;', 'recusa'),
 ('legitimo: &#0;', 7, 'Aviso &#0; de teste do portal', 'aceita'),
 ('legitimo: &#99999999;', 7, 'Aviso &#99999999; de teste', 'aceita'),
 ('legitimo: &#x110000; e &#xD800;', 7, 'Aviso &#x110000; e &#xD800; de teste', 'aceita'),
 ('legitimo: &#; &#x; &amp;#65;', 7, 'Aviso &#; &#x; &amp;#65; de teste', 'aceita'),
 ('legitimo: url com &# e %', 7, 'Veja https://ex.com/a?b=1&#frag e 100% pronto', 'aceita'),
 ('legitimo: emoji e escrita CJK', 7, 'Pronto ✅ 完成 &#128512;', 'aceita');
-- Desde a quarta rodada a recusa virou bloqueio (REV-031).
select teste.ok('T028 ' || caso, teste.bloqueio(format('insert into public.fila_envios (canal, destino, tarefa_id, corpo) values (''email'', ''m@ex.com'', %s, %L)', tarefa, corpo))
  = case esperado when 'recusa' then 'bloqueada_nota_privada' else 'pendente' end)
  from t028;
-- Falso positivo: nota privada com a assinatura padrão das mensagens
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values (10, :'igor', 'Atenciosamente, Equipe de TI da Metalúrgica');
-- REV-031: o aviso fica bloqueado (sem erro e sem desfazer a ação), não recusado.
select teste.ok('T028 falso positivo vira bloqueio, sem erro', teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'mariana@ex.com', 10, 'Seu chamado INC0000004 foi resolvido. Atenciosamente, Equipe de TI da Metalúrgica')$q$) = 'bloqueada_nota_privada');
-- Desempenho: mensagem com muitas entidades
\timing on
select teste.ok('T028 20 mil entidades: recusada pelo limite de 50.000 caracteres do corpo', teste.bloqueio(format('insert into public.fila_envios (canal, destino, tarefa_id, corpo) values (''email'', ''m@ex.com'', 10, %L)', repeat('&#65;', 20000))) = 'erro 23514');
select teste.ok('T028 20 mil entidades distintas: recusada pelo limite do corpo', teste.bloqueio(format('insert into public.fila_envios (canal, destino, tarefa_id, corpo) values (''email'', ''m@ex.com'', 10, %L)', (select string_agg('&#' || (1000 + g) || ';', '') from generate_series(1, 20000) g))) = 'erro 23514');
\timing off
select 'T028 limite de tamanho do corpo:', pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.fila_envios'::regclass and pg_get_constraintdef(oid) like '%corpo%';

select 'RESULTADO', count(*), count(*) filter (where ok), count(*) filter (where not ok) from teste.r where nome like 'T%';
select 'FALHOU', nome, obs from teste.r where nome like 'T%' and not ok order by n;
