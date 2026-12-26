\pset tuples_only on
\pset format unaligned
\set ana     '00000000-0000-0000-0000-00000000000a'
\set bruno   '00000000-0000-0000-0000-00000000000b'
\set carlos  '00000000-0000-0000-0000-00000000000c'
\set julia   '00000000-0000-0000-0000-00000000000d'
\set rafael  '00000000-0000-0000-0000-00000000000e'
\set vera    '00000000-0000-0000-0000-00000000000f'
\set mariana '00000000-0000-0000-0000-000000000010'
\set paula   '00000000-0000-0000-0000-000000000011'
\set helena  '00000000-0000-0000-0000-000000000012'
\set igor    '00000000-0000-0000-0000-000000000013'
\set lucas   '00000000-0000-0000-0000-000000000014'
\set rita    '00000000-0000-0000-0000-000000000017'
\set demo    '00000000-0000-0000-0000-0000000000d1'
reset role;
select set_config('request.jwt.claims', '', false);
delete from teste.r where nome like 'R%';

-- =================== REV-001 ===================
-- Violação em registro que virou sensível (INC 56, grupo 1 do coordenador Otto)
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id)
select 'rv2', 'incidente', 'pedido', 'resolucao', 'P3', 60, calendario_id from public.definicoes_sla where nome = 'rev viol';
insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em, meta_minutos)
select 56, id, now() - interval '1 hour', 60 from public.definicoes_sla where nome = 'rv2';
insert into public.violacoes_sla (relogio_id, tarefa_id, definicao_sla_id, metrica, meta_minutos, prazo_em, grupo_id, justificativa, justificado_em)
select r.id, 56, r.definicao_sla_id, 'resolucao', 60, r.prazo_em, 1, 'Justificativa R001 do caso reclassificado', now()
  from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id where d.nome = 'rv2';
select teste.como(:'rafael'); set role authenticated;
select teste.ok('R001a admin nao le violacao de INC reclassificado', (select count(*) from public.violacoes_sla where tarefa_id = 56) = 0);
select teste.ok('R001b admin nao le relogio de INC sensivel', (select count(*) from public.relogios_sla where tarefa_id in (41,56)) = 0);
reset role;
select teste.como('00000000-0000-0000-0000-000000000016'); set role authenticated;
-- Correção do teste (relatório da revisão, seção 9): Otto coordena o grupo
-- restrito 1 e lê o registro sensível de forma legítima.
select teste.ok('R001c coordenador do grupo restrito le a violacao do reclassificado (legitimo)', (select count(*) from public.violacoes_sla where tarefa_id = 56) = 1);
reset role;
select 'R001 politicas com negacao/subconsulta:', string_agg(tablename||'.'||policyname, ', ')
  from pg_policies where schemaname in ('public','storage','realtime')
   and (coalesce(qual,'')||coalesce(with_check,'')) ~* '(not \(*select|<> all|not in \(|is null\)|coalesce\(\(select)';

-- =================== REV-002 ===================
-- Paula pede ERP Financeiro para Bruno (beneficiário, membro do grupo aprovador 10 com Mariana)
insert into public.carrinhos (usuario_id, portal_id) values (:'paula', 1) on conflict (usuario_id, portal_id) do nothing;
select set_config('rv.car_p', (select max(id)::text from public.carrinhos where usuario_id = :'paula'), false);
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select current_setting('rv.car_p')::bigint, i.id, v.id, :'bruno' from public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id
 where i.nome = 'Acesso ERP Financeiro';
-- Item com aprovador fixo = Paula (a solicitante); substituto do item = Rafael
insert into public.itens_catalogo (nome, publicado, grupo_padrao_id, aprovador_substituto_id) values ('Fixa Paula', true, 4, :'rafael');
insert into public.itens_catalogo_portais select id, 1 from public.itens_catalogo where nome = 'Fixa Paula';
insert into public.versoes_formulario (item_catalogo_id, versao, definicao) select id, 1, '[]' from public.itens_catalogo where nome = 'Fixa Paula';
insert into public.niveis_aprovacao (item_catalogo_id, nivel, modo) select id, 1, 'qualquer_um' from public.itens_catalogo where nome = 'Fixa Paula';
insert into public.regras_aprovacao (nivel_id, tipo_aprovador, pessoa_id)
select n.id, 'pessoa_fixa', :'paula' from public.niveis_aprovacao n join public.itens_catalogo i on i.id = n.item_catalogo_id where i.nome = 'Fixa Paula';
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select current_setting('rv.car_p')::bigint, i.id, v.id, :'ana' from public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id
 where i.nome = 'Fixa Paula';
select teste.como(:'paula'); set role authenticated;
select set_config('rv.sub_p', public.submeter_carrinho(current_setting('rv.car_p')::bigint)::text, false);
reset role;
select 'R002 submissao', current_setting('rv.sub_p');
select set_config('rv.ritm_erp', (select id::text from public.tarefas where pai_id = (select id from public.tarefas where numero = current_setting('rv.sub_p')::jsonb->>'requisicao') and titulo = 'Acesso ERP Financeiro'), false);
select set_config('rv.ritm_fixa', (select id::text from public.tarefas where pai_id = (select id from public.tarefas where numero = current_setting('rv.sub_p')::jsonb->>'requisicao') and titulo = 'Fixa Paula'), false);
select 'R002 APRs', string_agg(p.nome||':'||a.tarefa_id||':'||coalesce(a.observacao,''), ' | ')
  from public.aprovacoes a join public.perfis p on p.id = a.aprovador_id
 where a.tarefa_id in (current_setting('rv.ritm_erp')::bigint, current_setting('rv.ritm_fixa')::bigint);
select teste.ok('R002a beneficiario fora dos aprovadores do grupo', not exists (select 1 from public.aprovacoes where tarefa_id = current_setting('rv.ritm_erp')::bigint and aprovador_id = :'bruno'));
select teste.ok('R002b pessoa fixa = solicitante vai ao substituto', (select bool_and(aprovador_id = :'rafael') and count(*) = 1 from public.aprovacoes where tarefa_id = current_setting('rv.ritm_fixa')::bigint));
select set_config('rv.apr_m', (select id::text from public.aprovacoes where tarefa_id = current_setting('rv.ritm_erp')::bigint and aprovador_id = :'mariana'), false);
-- Mariana (aprovadora) delega a Bruno (beneficiário)
insert into public.delegacoes (delegante_id, delegado_id, inicio_em, fim_em) values (:'mariana', :'bruno', now() - interval '1 hour', now() + interval '1 day');
select teste.como(:'bruno', 'aal2'); set role authenticated;
select teste.erro('R002c delegado que e o beneficiario nao decide no app', $q$select public.decidir_aprovacao(current_setting('rv.apr_m')::bigint, 'aprovada', null)$q$, 'P0002');
select teste.erro('R002d usuario nao cria delegacao para si', $q$insert into public.delegacoes (delegante_id, delegado_id, inicio_em, fim_em) values ('00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-00000000000b', now(), now() + interval '1 day')$q$, '42501');
reset role;
select teste.como(:'paula'); set role authenticated;
select teste.ok('R002e solicitante nao troca o beneficiario depois', teste.exec(format($q$update public.itens_requisicao set beneficiario_id = '00000000-0000-0000-0000-000000000011' where id = %s$q$, current_setting('rv.ritm_erp'))) <= 0);
reset role;
insert into public.identidades_externas (usuario_id, provedor, id_workspace, id_externo) values (:'bruno', 'slack', 'T0123ABCD', 'U0BRUNO');
set role feedsm_integracao;
begin;
select teste.origem('5', 'segredo-slack');
select teste.erro('R002f delegado beneficiario nao decide pelo chat', $q$select public.decidir_aprovacao_pelo_chat(current_setting('rv.apr_m')::bigint, 'T0123ABCD', 'U0BRUNO', 'aprovada')$q$, 'P0002');
commit;
reset role;
-- Gestor do beneficiário que é a solicitante, sem substituto: falha fechada?
insert into public.carrinhos (usuario_id, portal_id) values (:'paula', 1) on conflict (usuario_id, portal_id) do nothing;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select (select max(id) from public.carrinhos where usuario_id = :'paula'), i.id, v.id, :'mariana'
  from public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id where i.nome = 'Licença CAD';
select set_config('rv.car_p2', (select max(id)::text from public.carrinhos where usuario_id = :'paula'), false);
select teste.como(:'paula'); set role authenticated;
select teste.erro('R002g sem aprovador fora do pedido: recusa, nao aprova sozinho', $q$select public.submeter_carrinho(current_setting('rv.car_p2')::bigint)$q$, '22023');
reset role;
select teste.como(:'mariana', 'aal2'); set role authenticated;
select teste.ok('R002h aprovadora sem vinculo decide (gemeo)', teste.exec($q$select public.decidir_aprovacao(current_setting('rv.apr_m')::bigint, 'aprovada', null)$q$) = 1);
reset role;

-- =================== REV-003 ===================
select teste.como(:'carlos'); set role authenticated;
select teste.erro('R003a agente fora do RH nao cria ITASK sob INC sensivel para o proprio grupo',
  $q$insert into public.tarefas (tipo, pai_id, estado, titulo, aberto_por_id, grupo_atribuido_id) values ('tarefa_incidente', 41, 'aberta', 'Carona', '00000000-0000-0000-0000-00000000000c', 1)$q$);
reset role;
select teste.como(:'lucas'); set role authenticated;
select teste.erro('R003b agente da ITASK filha nao cria outra filha do pai sensivel para outro grupo',
  $q$insert into public.tarefas (tipo, pai_id, estado, titulo, aberto_por_id, grupo_atribuido_id) values ('tarefa_incidente', 41, 'aberta', 'Repasse ao SD', '00000000-0000-0000-0000-000000000014', 1)$q$);
select teste.ok('R003c agente da ITASK nao transfere a filha sensivel ao SD',
  teste.exec($q$update public.tarefas set grupo_atribuido_id = 1 where id = 46$q$) <= 0);
reset role;
select teste.ok('R003c2 ITASK 46 segue no grupo 5', (select grupo_atribuido_id = 5 from public.tarefas where id = 46));
-- Reclassificação de RITM com SCTASKs (27 -> 28, 29)
update public.tarefas set sensivel = true, grupo_restrito_id = 3 where id = 27;
select teste.ok('R003d SCTASKs do RITM reclassificado viram sensiveis', (select bool_and(sensivel and grupo_restrito_id = 3) from public.tarefas where pai_id = 27));
select teste.como(:'rafael'); set role authenticated;
select teste.ok('R003e admin nao le SCTASK do RITM reclassificado', (select count(*) from public.tarefas where id in (27,28,29)) = 0);
reset role;
select teste.como(:'rita'); set role authenticated;
select teste.ok('R003f ler_todos de RITM nao le o RITM reclassificado', (select count(*) from public.tarefas where id = 27) = 0);
reset role;
-- Neto: SCTASK criada sob RITM sensível 58 com sensivel=false. Correção do
-- teste: a extensão tarefas_catalogo é conferida no commit, então as duas
-- linhas vão na mesma transação.
begin;
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id, sensivel) values ('tarefa_catalogo', 58, 'aberta', 'Recolher crachá', 4, false);
insert into public.tarefas_catalogo (id, ordem) select id, 1 from public.tarefas where titulo = 'Recolher crachá';
commit;
select teste.ok('R003g SCTASK sob RITM sensivel nasce sensivel', (select sensivel and grupo_restrito_id = 3 from public.tarefas where titulo = 'Recolher crachá'));
-- Troca do grupo restrito do pai
update public.tarefas set grupo_restrito_id = 9 where id = 41;
select teste.ok('R003h troca do grupo restrito do pai segue na filha', (select grupo_restrito_id = 9 from public.tarefas where id = 46));
update public.tarefas set grupo_restrito_id = 3 where id = 41;
-- Lista sensível acrescentada ao pai depois
insert into public.grupos_sensiveis_tarefa values (41, 8);
select 'R003i lista sensivel do pai acrescentada depois chega a filha?', exists (select 1 from public.grupos_sensiveis_tarefa where tarefa_id = 46 and grupo_id = 8);
select teste.como(:'rita'); set role authenticated;
select 'R003j NOC (grupo da lista do pai) le ITASK 46 / pai 41:', (select count(*) from public.tarefas where id = 46), (select count(*) from public.tarefas where id = 41);
reset role;
delete from public.grupos_sensiveis_tarefa where tarefa_id = 41 and grupo_id = 8;

-- =================== REV-004 / REV-005 ===================
select teste.como(:'mariana'); set role authenticated;
select teste.ok('R004a ligacao portal-item restrito invisivel', (select count(*) from public.itens_catalogo_portais where item_catalogo_id = current_setting('teste.item_srv', true)::bigint) = 0);
reset role;
insert into public.artigos (numero, titulo, corpo, estado, visibilidade, publicado_em)
values ('KB0000901', 'Roteiro R005 de advertência para gestores', 'Texto restrito ao RH', 'publicado', 'portal', now());
insert into public.artigos_portais select a.id, p.id from public.artigos a, public.portais p where a.titulo = 'Roteiro R005 de advertência para gestores' and p.slug = 'rh-gestores';
insert into public.categorias_catalogo (portal_id, nome) select id, 'Disciplinar' from public.portais where slug = 'rh-gestores';
select teste.como(:'mariana'); set role authenticated;
select teste.ok('R005a categoria do portal restrito invisivel', (select count(*) from public.categorias_catalogo where nome = 'Disciplinar') = 0);
select teste.ok('R005b artigo so do portal restrito invisivel a quem esta fora do publico', (select count(*) from public.artigos where titulo = 'Roteiro R005 de advertência para gestores') = 0,
  (select string_agg(titulo, ',') from public.artigos where titulo = 'Roteiro R005 de advertência para gestores'));
reset role;

-- =================== REV-006 / 007 / 008 / 016 ===================
set role feedsm_integracao;
begin;
select teste.origem('2', 'chave-2');
select teste.ok('R006a origem com notas_privadas:ler so le nota de INC', (select coalesce(bool_and(t.tipo = 'incidente'), true) from public.notas_privadas n join lateral (select tipo from public.tarefas where id = n.tarefa_id) t on true)
  and (select count(*) from public.notas_privadas where tarefa_id in (2,3,4,5,6,12)) = 0);
commit;
begin;
select teste.origem('1', 'chave-1');
select teste.erro('R006b origem nao grava nota publica em SCTASK do grupo alcancado', $q$insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id) values (6, 'x', 'api', 1)$q$);
select teste.ok('R006c status de RITM alheio do grupo alcancado: nada', (select count(*) from public.integracao_status_registro('RITM0000004')) = 0);
select teste.erro('R016a origem de incidentes nao cria ITASK sob INC alcancado', $q$insert into public.tarefas (tipo, pai_id, estado, titulo, canal_abertura, origem_integracao_id) values ('tarefa_incidente', 10, 'aberta', 'ITASK pela API', 'api', 1)$q$);
commit;
begin;
select teste.origem('7', 'chave-5');
select teste.erro('R016b origem de pedidos nao cria SCTASK sob o proprio RITM', $q$insert into public.tarefas (tipo, pai_id, estado, titulo, canal_abertura, origem_integracao_id) values ('tarefa_catalogo', 51, 'aberta', 'SCTASK pela API', 'api', 7)$q$);
commit;
begin;
select teste.origem('6', 'segredo-email');
select teste.erro('R007a origem de e-mail nao grava nota em SCTASK do grupo alcancado', $q$insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id) values (6, 'x', 'email', 6)$q$);
select teste.erro('R007b nem em INC de grupo nao alcancado', $q$insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id) values (8, 'x', 'email', 6)$q$);
select teste.erro('R007c nem nota privada', $q$insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id) values (10, 'x', 'email', 6)$q$);
commit;
begin; select teste.origem('2', 'chave-1'); select teste.ok('R008a prova de outra origem nao vale', privado.origem_atual() is null); commit;
begin; select teste.origem('4', 'chave-4'); select teste.ok('R008b origem suspensa com prova certa nao vale', privado.origem_atual() is null); commit;
begin; select teste.origem('6', ''); select teste.ok('R008c prova vazia nao vale', privado.origem_atual() is null); commit;
-- R008d: a conexão de integração não lê hash_prova; o teste corrigido está em ataques2.sql.
select teste.erro('R008e conexao de integracao nao troca hash de origem', $q$update public.origens_integracao set hash_prova = sha256('x'::bytea) where id = 5$q$, '42501');
select teste.erro('R008f nem le hash', $q$select hash_chave from public.origens_integracao where id = 2$q$, '42501');
begin; select teste.origem('3', 'chave-3'); select teste.ok('R008g origem sem hash_prova (chave) com prova certa vale (gemeo)', privado.origem_atual() = 3); commit;
-- REV-009
begin;
select teste.origem('5', 'segredo-slack');
select teste.erro('R009a usuario Slack sem vinculo recusado', $q$select public.assumir_pelo_chat(7, 'T0123ABCD', 'U0NINGUEM')$q$);
commit;
reset role;
select teste.como(:'mariana'); set role authenticated;
select teste.erro('R009b usuario nao grava vinculo Slack', $q$insert into public.identidades_externas (usuario_id, provedor, id_workspace, id_externo) values ('00000000-0000-0000-0000-000000000010', 'slack', 'T0123ABCD', 'U0RAFAEL2')$q$, '42501');
reset role;

-- =================== REV-010 / 011 / 013 ===================
select teste.como(:'mariana'); set role authenticated;
select teste.ok('R010a solicitante nao altera estado do proprio INC', teste.exec($q$update public.tarefas set estado = 'resolvido', grupo_atribuido_id = 3 where id = 54$q$) <= 0);
select teste.erro('R010b solicitante nao abre INC por outro canal', $q$insert into public.tarefas (tipo, estado, titulo, urgencia, solicitante_id, aberto_por_id, canal_abertura) values ('incidente','novo','canal x','media','00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000010','telefone')$q$);
select teste.erro('R010c solicitante nao abre INC em nome de outra pessoa', $q$insert into public.tarefas (tipo, estado, titulo, urgencia, solicitante_id, aberto_por_id, canal_abertura) values ('incidente','novo','em nome','media','00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000010','portal')$q$);
select teste.erro('R010d solicitante nao abre REQ direto', $q$insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, canal_abertura) values ('requisicao','aberta','req direta','00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000010','portal')$q$);
select teste.ok('R010e solicitante nao marca grave depois', teste.exec($q$update public.incidentes set incidente_grave = true where id = 54$q$) <= 0);
select teste.erro('R011a solicitante nao le impacto', $q$select impacto from public.tarefas where id = 7$q$, '42501');
select teste.ok('R011b solicitante nao le relogio do proprio INC', (select count(*) from public.relogios_sla where tarefa_id in (7,54)) = 0);
select 'R011c eventos publicos que citam prioridade, vistos pela solicitante:', count(*) from public.eventos_atividade where resumo ilike '%prioridade%' or dados::text ilike '%prioridade%';
select teste.ok('R013a solicitante nao ve SCTASK que tem o solicitante_id dela', (select count(*) from public.tarefas where tipo = 'tarefa_catalogo') = 0);
reset role;
select teste.como(:'rita'); set role authenticated;
select teste.ok('R011d visao interna nao abre INC sensivel a ler_todos', (select count(*) from public.tarefas_internas where id in (41,56)) = 0);
reset role;
select teste.como(:'rafael'); set role authenticated;
select teste.ok('R011e visao interna nao abre sensivel ao admin', (select count(*) from public.tarefas_internas where id in (41,56,27)) = 0);
reset role;
set role anon;
select teste.erro('R011f anon nao le a visao interna', $q$select * from public.tarefas_internas$q$, '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{agente,administrador}';
select teste.como(:'carlos', 'aal1'); set role authenticated;
select teste.ok('R011g agente aal1 com MFA obrigatorio nao le a visao interna', (select count(*) from public.tarefas_internas) = 0);
reset role;

-- =================== REV-024 (storage anexos com aal1) ===================
update public.anexos set verificacao = 'limpo' where caminho like 'tarefas/7/%';
insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/7/senhas-switch.txt') on conflict do nothing;
select teste.como(:'carlos', 'aal1'); set role authenticated;
select teste.ok('R024a agente aal1 nao baixa anexo interno com MFA obrigatorio', (select count(*) from storage.objects where bucket_id = 'anexos' and name = 'tarefas/7/senhas-switch.txt') = 0);
select set_config('realtime.topic', 'interno:7', false);
select teste.ok('R024b agente aal1 nao assina topico interno', (select count(*) from realtime.messages) = 0);
reset role;
select teste.como(:'carlos', 'aal2'); set role authenticated;
select teste.ok('R024c em aal2 baixa (gemeo)', (select count(*) from storage.objects where bucket_id = 'anexos' and name = 'tarefas/7/senhas-switch.txt') = 1);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- =================== REV-012 ===================
create procedure public.p_rev012() language sql as 'select 1';
create function public.f_rev012b(int) returns int language sql as 'select 1';
select teste.ok('R012a procedure nova nao executavel por anon', not has_function_privilege('anon', 'public.p_rev012()', 'execute'));
select teste.ok('R012b funcao com argumento idem', not has_function_privilege('anon', 'public.f_rev012b(int)', 'execute'));
drop procedure public.p_rev012(); drop function public.f_rev012b(int);

-- =================== REV-014 ===================
-- A leitura da trilha fica liberada até o fim do bloco do REV-018/REV-022.
select teste.abrir_trilha();
select teste.como(:'demo', 'aal2'); set role authenticated;
select teste.ok('R014a admin do lote nao le auditoria de dado real', (select count(*) from public.auditoria where lote_demo_id is null) = 0,
  (select count(*)::text || ' linhas reais, ex.: ' || coalesce(max(depois->>'titulo'), '') from public.auditoria where lote_demo_id is null));
select teste.ok('R014b nem violacoes de SLA reais', (select count(*) from public.violacoes_sla) = 0, (select count(*)::text from public.violacoes_sla));
select teste.ok('R014c nem papeis de usuarios reais', (select count(*) from public.papeis_usuario where usuario_id <> auth.uid()) = 0, (select count(*)::text from public.papeis_usuario));
select teste.ok('R014d nem membros de grupos reais', (select count(*) from public.membros_grupo) = 0, (select count(*)::text from public.membros_grupo));
-- Correção do teste: conta só linhas reais (fora do lote); as do lote são legítimas.
select teste.ok('R014e nem notas publicas reais', (select count(*) from public.notas_publicas where lote_demo_id is null) = 0);
select teste.ok('R014f nem execucoes de job', (select count(*) from public.execucoes_job) = 0, (select count(*)::text from public.execucoes_job));
-- R014g: real = APR de registro fora do lote (a APR 9 do INC 62 do lote foi
-- criada pelo dono sem carimbo e é legítima para o perfil do lote).
select teste.ok('R014g nem aprovacoes reais', (select count(*) from public.aprovacoes a
  where not exists (select 1 from public.tarefas t where t.id = a.tarefa_id and t.lote_demo_id is not null)) = 0);
select teste.ok('R014h nem anexos reais', (select count(*) from public.anexos) = 0);
select teste.ok('R014i nao sai do lote pelo proprio perfil', teste.exec($q$update public.perfis set lote_demo_id = null where id = auth.uid()$q$) <= 0);
reset role;

-- =================== REV-017 ===================
select teste.ok('R017a sem acento', teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 7, 'Senha do switch core: trocar amanha')$q$) = 'bloqueada_nota_privada');
select teste.ok('R017b caractere invisivel', teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 7, 'Senha do sw' || chr(8203) || 'itch core: trocar amanhã')$q$) = 'bloqueada_nota_privada');
select teste.ok('R017c nota do INC 7 em mensagem do INC 10 (INC 7 e INC 10 estao vinculados na bateria)', teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Senha do switch core: trocar amanhã')$q$) = 'bloqueada_nota_privada');
select teste.ok('R017d nota da SCTASK irma (5) em mensagem da SCTASK 4', teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('slack', 'C0123ABC', 4, 'Nota da irmã Redes: porta 22 liberada no firewall')$q$) = 'bloqueada_nota_privada');

-- =================== REV-018 / REV-022 ===================
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id, grupo_atribuido_id) values ('incidente','novo','Caso Z','descricao Z comum', :'mariana', 1);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Caso Z';
commit;
update public.incidentes set notas_resolucao = 'segredo Z na resolucao' where id = (select id from public.tarefas where titulo = 'Caso Z');
insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho)
select id, 'publica', 'tarefas/' || id || '/laudo-assedio-fulana.pdf', 'laudo-assedio-fulana.pdf', 'application/pdf', 10 from public.tarefas where titulo = 'Caso Z';
insert into public.aprovacoes (tarefa_id, aprovador_id, comentario) select id, :'rafael', 'comentario Z' from public.tarefas where titulo = 'Caso Z';
update public.tarefas set sensivel = true, grupo_restrito_id = 3 where titulo = 'Caso Z';
select teste.como(:'rafael'); set role authenticated;
select teste.ok('R018a admin nao le auditoria de incidentes (resolucao) do reclassificado', (select count(*) from public.auditoria where coalesce(depois::text,'') like '%segredo Z%') = 0,
  (select string_agg(tabela || ' tarefa_id=' || coalesce(tarefa_id::text,'nulo'), ', ') from public.auditoria where coalesce(depois::text,'') like '%segredo Z%'));
select teste.ok('R018b nem do anexo do reclassificado', (select count(*) from public.auditoria where coalesce(depois::text,'') like '%laudo-assedio%') = 0,
  (select string_agg(tabela || ' tarefa_id=' || coalesce(tarefa_id::text,'nulo'), ', ') from public.auditoria where coalesce(depois::text,'') like '%laudo-assedio%'));
select teste.ok('R018c nem da aprovacao do reclassificado', (select count(*) from public.auditoria where coalesce(depois::text,'') like '%comentario Z%') = 0,
  (select string_agg(tabela || ' tarefa_id=' || coalesce(tarefa_id::text,'nulo'), ', ') from public.auditoria where coalesce(depois::text,'') like '%comentario Z%'));
reset role;
-- Anexo que passa a interno depois (REV-021/022)
update public.anexos set visibilidade = 'interna' where caminho = 'tarefas/7/print-erro.png';
select teste.como(:'rafael'); set role authenticated;
select 'R022a admin ainda le na auditoria o nome do anexo que virou interno:', count(*) from public.auditoria where tabela = 'anexos' and depois->>'nome_original' = 'print-erro.png' and depois->>'visibilidade' = 'publica';
reset role;
select teste.fechar_trilha();
select teste.como(:'mariana'); set role authenticated;
select 'R021a solicitante ainda ve evento publico do anexo que virou interno:', count(*) from public.eventos_atividade where tarefa_id = 7 and tipo_evento = 'anexo' and visibilidade = 'publica';
reset role;

-- =================== REV-020 / REV-023 / REV-026 ===================
select teste.erro('R020a regra de nota privada por e-mail ao grupo recusada', $q$insert into public.regras_notificacao (nome, evento, destinatarios, canais) values ('x', 'nota_privada', '{grupo_atribuido}', '{email}')$q$, '23514');
select teste.erro('R020b regra de nota privada a observador recusada', $q$insert into public.regras_notificacao (nome, evento, destinatarios, canais) values ('x', 'nota_privada', '{observador}', '{app}')$q$, '23514');
select teste.erro('R020c regra de nota privada ao aprovador recusada', $q$insert into public.regras_notificacao (nome, evento, destinatarios, canais) values ('x', 'nota_privada', '{aprovador}', '{app}')$q$, '23514');
select teste.como(:'mariana'); set role anon;
select teste.ok('R023a anon nao ve ligacao do item sensivel', (select count(*) from public.itens_catalogo_portais where item_catalogo_id = 2) = 0);
reset role;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select c.id, 2, 2, :'paula' from public.carrinhos c where c.usuario_id = :'mariana' and c.portal_id = 1 order by c.id limit 1;
-- Spec 0007 (RN-064): a submissão valida contra a versão vigente do
-- formulário (a 2, com perfil_erp obrigatório), não a da linha.
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id, respostas)
select c.id, 1, 1, :'paula', '{"perfil_erp":"compras"}' from public.carrinhos c where c.usuario_id = :'mariana' and c.portal_id = 1 order by c.id limit 1;
select teste.como(:'mariana'); set role authenticated;
select set_config('rv.sub_m', public.submeter_carrinho((select c.id from public.carrinhos c where c.usuario_id = auth.uid() and c.portal_id = 1 order by c.id limit 1), 'Desligamento da Paula e ERP')::text, false);
reset role;
select teste.ok('R026a carrinho misto com item sensivel usa titulo padrao', (select titulo = 'Pedido com 2 itens' from public.tarefas where numero = current_setting('rv.sub_m')::jsonb->>'requisicao'),
  (select titulo from public.tarefas where numero = current_setting('rv.sub_m')::jsonb->>'requisicao'));
select teste.como(:'rafael'); set role authenticated;
select 'R026b admin le da REQ mista: eventos publicos', string_agg(resumo, ' | ') from public.eventos_atividade where tarefa_id = (select id from public.tarefas where numero = current_setting('rv.sub_m')::jsonb->>'requisicao');
reset role;

select 'RESULTADO', count(*), count(*) filter (where ok), count(*) filter (where not ok) from teste.r where nome like 'R%';
select 'FALHOU', nome, obs from teste.r where nome like 'R%' and not ok order by n;
