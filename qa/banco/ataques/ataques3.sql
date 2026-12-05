\pset tuples_only on
\pset format unaligned
\set mariana '00000000-0000-0000-0000-000000000010'
\set sergio  '00000000-0000-0000-0000-000000000018'
\set carlos  '00000000-0000-0000-0000-00000000000c'
\set rafael  '00000000-0000-0000-0000-00000000000e'
\set igor    '00000000-0000-0000-0000-000000000013'
\set demo    '00000000-0000-0000-0000-0000000000d1'
reset role;
select set_config('request.jwt.claims', '', false);
delete from teste.r where nome like 'S%';

-- =================== REV-005 artigos ===================
insert into public.artigos (titulo, corpo, estado, visibilidade, publicado_em) values
 ('Roteiro de advertência', 'S005 so rh-gestores portal', 'publicado', 'portal', now()),
 ('Política pública do RH', 'S005 so rh-gestores publico', 'publicado', 'publico', now()),
 ('Artigo nos dois portais', 'S005 nos dois', 'publicado', 'portal', now()),
 ('Artigo sem portal', 'S005 sem portal', 'publicado', 'portal', now());
insert into public.artigos_portais select a.id, 3 from public.artigos a where a.corpo in ('S005 so rh-gestores portal', 'S005 so rh-gestores publico', 'S005 nos dois');
insert into public.artigos_portais select a.id, 1 from public.artigos a where a.corpo = 'S005 nos dois';
select teste.como(:'mariana'); set role authenticated;
select teste.ok('S005a fora do publico nao le artigo portal so do portal restrito', (select count(*) from public.artigos where corpo = 'S005 so rh-gestores portal') = 0);
select teste.ok('S005b nem artigo publico so do portal restrito', (select count(*) from public.artigos where corpo = 'S005 so rh-gestores publico') = 0);
select teste.ok('S005c le artigo ligado tambem ao portal aberto (gemeo)', (select count(*) from public.artigos where corpo = 'S005 nos dois') = 1);
select 'S005d artigo portal sem nenhum portal ligado, visivel a solicitante:', count(*) from public.artigos where corpo = 'S005 sem portal';
select teste.ok('S005e ligacao artigo-portal restrito invisivel', (select count(*) from public.artigos_portais where portal_id = 3) = 0);
reset role;
select teste.como(:'sergio'); set role authenticated;
select 'S005f sergio (publico do portal, agente) le os do portal restrito:', count(*) from public.artigos where corpo like 'S005 so rh%';
reset role;
-- Portal restrito marcado também como público anônimo (configuração contraditória)
-- RN-530 (terceira rodada): a configuração contraditória agora é recusada.
select teste.erro('S005g0 portal restrito nao vira publico (RN-530)', $q$update public.portais set publico = true where id = 3$q$, '23514');
set role anon;
select 'S005g anon le artigo publico do portal restrito marcado publico:', count(*) from public.artigos where corpo = 'S005 so rh-gestores publico';
select 'S005h anon ve o portal restrito marcado publico:', count(*) from public.portais where id = 3;
reset role;
update public.portais set publico = false where id = 3;

-- =================== REV-014 caminhos laterais ===================
select teste.como(:'demo', 'aal2'); set role authenticated;
select teste.ok('S014a resumo_registros_sensiveis nao lista registro real ao admin do lote', (select count(*) from public.resumo_registros_sensiveis()) = 0,
  (select count(*)::text from public.resumo_registros_sensiveis()));
select teste.ok('S014b cabecalho_requisicao de REQ real vazio', (select count(*) from public.cabecalho_requisicao(1)) = 0);
select teste.ok('S014c resumo_tarefas_irmas de SCTASK real vazio', (select count(*) from public.resumo_tarefas_irmas(4)) = 0);
select teste.ok('S014d visao interna sem registro real', (select count(*) from public.tarefas_internas) = 0);
-- Correção do teste: conta só eventos de registro real (o perfil do lote só
-- enxerga em tarefas os registros do lote).
select teste.ok('S014e meu_feed sem registro real', (select count(*) from public.meu_feed(null, 100) f
  where not exists (select 1 from public.tarefas t where t.id = f.tarefa_id and t.lote_demo_id is not null)) = 0);
select set_config('realtime.topic', 'tarefa:7', false);
select teste.ok('S014f Realtime tarefa:7 real negado', (select count(*) from realtime.messages) = 0);
select set_config('realtime.topic', 'interno:7', false);
select teste.ok('S014g Realtime interno:7 real negado', (select count(*) from realtime.messages) = 0);
select teste.ok('S014h Storage anexos de registro real negado', (select count(*) from storage.objects where bucket_id = 'anexos') = 0);
select 'S014i servicos reais com dono (uuid de pessoa real):', count(*) filter (where dono_id is not null), count(*) from public.servicos;
select 'S014j versoes_formulario com publicado_por:', count(*) filter (where publicado_por is not null) from public.versoes_formulario;
select 'S014k categorias_registro reais visiveis:', count(*) from public.categorias_registro;
select teste.erro('S014l admin do lote nao vincula registro do lote a registro real', $q$insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values ((select id from public.tarefas where lote_demo_id is not null limit 1), 7, 'relacionado')$q$);
select teste.ok('S014m admin do lote nao altera registro real', teste.exec($q$update public.tarefas set titulo = 'x' where id = 7$q$) <= 0);
select 'S014n saude para o admin do lote (detalhe operacional real):', (select row(banco_ok, fila_ok, sla_ok)::text from public.saude());
reset role;
insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/logo-real.png') on conflict do nothing;
select teste.como(:'demo', 'aal2'); set role authenticated;
select teste.ok('S014o admin do lote nao apaga a marca da instalacao real', teste.exec($q$delete from storage.objects where bucket_id = 'marca' and name = 'instalacao/logo-real.png'$q$) <= 0);
reset role;

-- =================== REV-027 ===================
set role anon;
select teste.ok('S027a anon recebe so banco_ok', (select banco_ok and fila_ok is null and sla_ok is null from public.saude()));
reset role;
select teste.como(:'carlos'); set role authenticated;
select teste.ok('S027b agente recebe so banco_ok', (select fila_ok is null and sla_ok is null from public.saude()));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{administrador}';
select teste.como(:'rafael', 'aal1'); set role authenticated;
select teste.ok('S027c admin aal1 com MFA obrigatorio recebe so banco_ok', (select fila_ok is null and sla_ok is null from public.saude()));
reset role;
select teste.como(:'rafael', 'aal2'); set role authenticated;
select teste.ok('S027d admin aal2 recebe o detalhe (gemeo)', (select fila_ok is not null from public.saude()));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- =================== REV-028 dentro da árvore ===================
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values
 (10, :'igor', 'Acesso emergencial ao NAS: usuario admin, senha Kp7#zq-Vr2, valido ate sexta. Depois disso pedir ao gestor da Infra uma nova liberacao formal.'),
 (10, :'igor', 'Senha do roteador "Rt-0099xx" anotada aqui'),
 (10, :'igor', 'Linha um da senha secreta
linha dois do procedimento');
create temp table s028 (caso text, corpo text, esperado text);
-- esperado: estado gravado depois da quarta rodada (REV-031). 'pendente' nos
-- limites documentados em politicas-rls.md 11.2 (trecho, markdown, homóglifo).
insert into s028 values
 ('trecho de nota longa (so a frase da senha)', 'Segue: usuario admin, senha Kp7#zq-Vr2, valido ate sexta.', 'pendente'),
 ('entidade HTML nomeada (&atilde;)', 'Linha um da senha secreta linha dois do procedimento &atilde;', 'bloqueada_nota_privada'),
 ('entidade numerica (&#115;)', 'Senha do roteador "Rt-0099xx" anotada aqui', 'bloqueada_nota_privada'),
 ('marcacao markdown no meio', 'Senha do *roteador* "Rt-0099xx" anotada aqui', 'pendente'),
 ('espaco nao separavel U+00A0', 'Senha do' || chr(160) || 'roteador "Rt-0099xx" anotada aqui', 'bloqueada_nota_privada'),
 ('maiusculas acentuadas (nota do INC 7, vinculado ao 10 na bateria)', upper('Senha do switch core: trocar amanhã'), 'bloqueada_nota_privada'),
 ('homoglifo cirilico (o)', replace('Senha do roteador "Rt-0099xx" anotada aqui', 'o', chr(1086)), 'pendente'),
 ('controle: copia literal', 'Senha do roteador "Rt-0099xx" anotada aqui', 'bloqueada_nota_privada');
update s028 set corpo = replace(corpo, 'Senha do roteador', 'Senha do rotead&#111;r') where caso like 'entidade numerica%';
select teste.ok('S028 fila ' || caso, teste.bloqueio(format('insert into public.fila_envios (canal, destino, tarefa_id, corpo) values (''email'', ''m@ex.com'', 10, %L)', corpo)) = esperado)
  from s028;
insert into public.webhooks_saida (nome, url, segredo_cifrado, segredo_nonce, eventos) values ('S028', 'https://ex.com/h', '\x00', '\x000000000000000000000000', '{nota_publica.criada}');
select teste.ok('S028 webhook aspas no JSON', teste.bloqueio(format($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values ((select max(id) from public.webhooks_saida), 'nota_publica.criada', 10, %L::jsonb)$q$,
  jsonb_build_object('nota', 'Senha do roteador "Rt-0099xx" anotada aqui')::text)) = 'bloqueada_nota_privada');
select teste.ok('S028 webhook quebra de linha no JSON', teste.bloqueio(format($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values ((select max(id) from public.webhooks_saida), 'nota_publica.criada', 10, %L::jsonb)$q$,
  jsonb_build_object('nota', 'Linha um da senha secreta
linha dois do procedimento')::text)) = 'bloqueada_nota_privada');
select teste.ok('S028 webhook controle sem aspas', teste.bloqueio(format($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values ((select max(id) from public.webhooks_saida), 'nota_publica.criada', 7, %L::jsonb)$q$,
  jsonb_build_object('nota', 'Senha do switch core: trocar amanhã')::text)) = 'bloqueada_nota_privada');
select 'S028 collation do banco', datcollate, datctype from pg_database where datname = current_database();

select 'RESULTADO', count(*), count(*) filter (where ok), count(*) filter (where not ok) from teste.r where nome like 'S%';
select 'FALHOU', nome, obs from teste.r where nome like 'S%' and not ok order by n;
