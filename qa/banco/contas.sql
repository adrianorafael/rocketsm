-- =====================================================================
-- Spec 0012: contas no Auth, repasse de aprovações, ciclo do convite e
-- importação de pessoas (CNT01 em diante). Migrações 20261212100000 a
-- 20261212100300. Roda por último, só no modo de migrações e só se as
-- migrações existem. Fixtures próprias, com o prefixo ce000000 nos UUIDs;
-- os e-mails são montados por teste.em (sem arroba literal no arquivo).
--
-- Prova 14 (provar-regressao.sh, CT-V08) espera que, sem a migração
-- 20261212100300 (anonimização completa), falhem daqui só as CNT14.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'ce000000-0000-0000-0000-000000000001'
\set adm2   'ce000000-0000-0000-0000-000000000002'
\set ag     'ce000000-0000-0000-0000-000000000003'
\set rod    'ce000000-0000-0000-0000-000000000004'
\set hel    'ce000000-0000-0000-0000-000000000005'
\set rod2   'ce000000-0000-0000-0000-000000000006'
\set sil    'ce000000-0000-0000-0000-000000000007'
\set sem    'ce000000-0000-0000-0000-000000000008'
\set sol    'ce000000-0000-0000-0000-000000000009'
\set carla  'ce000000-0000-0000-0000-00000000000a'
\set rafa   'ce000000-0000-0000-0000-00000000000b'
\set paula  'ce000000-0000-0000-0000-00000000000c'
\set novo   'ce000000-0000-0000-0000-00000000000d'

reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

create function teste.em(p text) returns text language sql immutable as $$
  select p || chr(64) || 'exemplo.invalid';
$$;
grant execute on function teste.em(text) to public;

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, teste.em('cnt' || right(u, 2))
  from unnest(array[:'adm', :'adm2', :'ag', :'rod', :'hel', :'rod2', :'sil', :'sem', :'sol', :'carla', :'rafa', :'paula',
                    :'novo']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa CNT ' || right(u, 2), teste.em('cnt' || right(u, 2))
  from unnest(array[:'adm', :'adm2', :'ag', :'rod', :'hel', :'rod2', :'sil', :'sem', :'sol', :'carla', :'rafa', :'paula']) u;
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'adm2', 'administrador'), (:'ag', 'agente'), (:'rod', 'agente');
update public.perfis set gestor_id = :'hel' where id = :'rod';
insert into public.departamentos (nome, gestor_id) values ('Depto CNT', :'paula');
insert into public.localizacoes (nome) values ('Local CNT');
insert into public.grupos (nome) values ('Grupo CNT');
insert into public.grupos (nome, finalidade) values ('Aprova CNT', 'aprovacao');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select id, :'sil', true from public.grupos where nome = 'Aprova CNT';
select set_config('cnt.dep', (select id::text from public.departamentos where nome = 'Depto CNT'), false);
select set_config('cnt.g_aprova', (select id::text from public.grupos where nome = 'Aprova CNT'), false);
update public.perfis set departamento_id = current_setting('cnt.dep')::bigint, departamento = 'Depto CNT' where id = :'paula';
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id)
values ('incidente', 'novo', 'INC CNT 1', 'Aprovação de teste CNT', 'P3', :'sol'),
       ('incidente', 'novo', 'INC CNT 2', 'Aprovação delegada CNT', 'P3', :'sol'),
       ('incidente', 'novo', 'INC CNT 3', 'Aprovação sem substituto CNT', 'P3', :'sol');
insert into public.incidentes (id) select id from public.tarefas where titulo like 'INC CNT %';
commit;
insert into public.aprovacoes (tarefa_id, aprovador_id, grupo_aprovacao_id, nivel, modo, prazo_em)
select t.id, x.aprovador::uuid, x.grupo, 1, x.modo, now() + interval '24 hours'
  from (values ('INC CNT 1', :'rod', current_setting('cnt.g_aprova')::bigint, 'todos'),
               ('INC CNT 1', :'hel', null::bigint, 'todos'),
               ('INC CNT 2', :'rod2', null::bigint, 'qualquer_um'),
               ('INC CNT 3', :'sem', null::bigint, 'todos')) x (titulo, aprovador, grupo, modo)
  join public.tarefas t on t.titulo = x.titulo;
-- A gestora de rod (hel) também aprova o nível do INC CNT 1 e por isso fica
-- fora do repasse; antes de desativar, rod ganha outra gestora (sil).
insert into public.delegacoes (delegante_id, delegado_id, inicio_em, fim_em, escopo)
values (:'rod2', :'sil', now() - interval '1 day', now() + interval '10 days', 'aprovacoes');

-- ---------------------------------------------------------------------
-- CNT01: estrutura
-- ---------------------------------------------------------------------
select teste.ok('CNT01a o tipo do pedido tem restrição nomeada com os quatro tipos',
  exists (select 1 from pg_constraint where conname = 'ck_pendencias_contas_tipo')
  and not exists (select 1 from pg_constraint where conname = 'pendencias_contas_tipo_check'));
select teste.ok('CNT01b troca de e-mail exige o novo endereço',
  exists (select 1 from pg_constraint where conname = 'ck_pendencias_contas_novo_email'));
select teste.ok('CNT01c categoria convites_encerrados de 30 dias',
  exists (select 1 from public.politicas_retencao where categoria = 'convites_encerrados' and acao = 'excluir'
                                                     and unidade = 'dias' and prazo = 30));
select teste.ok('CNT01d o perfil segue o e-mail do Auth por gatilho',
  exists (select 1 from pg_trigger where tgname = 'trg_auth_users_sincronizar_email'));

-- ---------------------------------------------------------------------
-- CNT02: quem chama
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag', 'aal2');
select teste.erro('CNT02a agente não troca e-mail',
  format('select public.trocar_email_usuario(%L, %L)', :'carla', teste.em('outra.cnt')), '42501');
select teste.erro('CNT02b agente não importa',
  $q$select public.importar_usuarios('[{"linha": 2}]'::jsonb, 'criar', false, false)$q$, '42501');
select teste.erro('CNT02c agente não libera convites', $q$select public.liberar_convites('{1}'::bigint[])$q$, '42501');
select teste.erro('CNT02d a sessão não chama a reserva dos pedidos', $q$select * from privado.reservar_pedidos_de_conta(10, 60)$q$, '42501');
select teste.erro('CNT02e a sessão não procura conta no Auth', $q$select privado.conta_auth_por_email('x')$q$, '42501');
select teste.erro('CNT02f a sessão não chama o repasse', format('select privado.repassar_aprovacoes(%L)', :'rod'), '42501');
select teste.como(:'adm', 'aal1');
select teste.erro('CNT02g administrador em aal1 não redefine MFA', format('select public.redefinir_mfa_usuario(%L)', :'rafa'), '42501');
reset role;

-- ---------------------------------------------------------------------
-- CNT03: troca de e-mail (RF-V08)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como_reautenticado(:'adm');
select teste.erro('CNT03a e-mail inválido', format('select public.trocar_email_usuario(%L, %L)', :'carla', 'sem-arroba'), '22023');
select teste.erro('CNT03b o mesmo e-mail', format('select public.trocar_email_usuario(%L, %L)', :'carla', upper(teste.em('cnt0a'))), '22023');
select teste.erro('CNT03c e-mail de outra pessoa', format('select public.trocar_email_usuario(%L, %L)', :'carla', teste.em('cnt0b')), '23505');
select teste.erro('CNT03d pessoa inexistente',
  format('select public.trocar_email_usuario(%L, %L)', 'ce000000-0000-0000-0000-0000000000ff', teste.em('x.cnt')), 'P0002');
select public.trocar_email_usuario(:'carla', teste.em('carla.primeira'));
select public.trocar_email_usuario(:'carla', upper(teste.em('carla.nova')));
reset role;
select teste.ok('CNT03e uma troca pendente por pessoa, a última, em minúsculas',
  (select count(*) = 1 and bool_and(novo_email = teste.em('carla.nova'))
     from public.pendencias_contas where usuario_id = :'carla' and tipo = 'trocar_email' and estado = 'pendente'));
select teste.ok('CNT03f o perfil não muda no pedido', (select email from public.perfis where id = :'carla') = teste.em('cnt0a'));
select teste.ok('CNT03g a trilha guarda a ação sem os endereços',
  exists (select 1 from public.auditoria a where a.acao = 'email_troca_pedida' and a.registro_id = :'carla'
             and a.depois::text not like '%' || chr(64) || '%'));
set role authenticated;
select teste.como_reautenticado(:'adm');
select teste.erro('CNT03h o endereço pedido para outra pessoa fica reservado',
  format('select public.trocar_email_usuario(%L, %L)', :'rafa', teste.em('carla.nova')), '23505');
reset role;

-- ---------------------------------------------------------------------
-- CNT04: o perfil segue o Auth
-- ---------------------------------------------------------------------
update auth.users set email = teste.em('carla.nova') where id = :'carla';
select teste.ok('CNT04a confirmada no Auth, o perfil muda', (select email from public.perfis where id = :'carla') = teste.em('carla.nova'));
update auth.users set email = teste.em('cnt0b') where id = :'carla';
select teste.ok('CNT04b endereço de outro perfil não é copiado', (select email from public.perfis where id = :'carla') = teste.em('carla.nova'));
update auth.users set email = 'anonimizado+' || :'carla' || chr(64) || 'feedsm.invalid' where id = :'carla';
select teste.ok('CNT04c o e-mail de anonimização do Auth não é copiado', (select email from public.perfis where id = :'carla') = teste.em('carla.nova'));

-- ---------------------------------------------------------------------
-- CNT05: redefinir MFA (RF-V09, RN-504)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como_reautenticado(:'adm');
select teste.erro('CNT05a a própria conta', format('select public.redefinir_mfa_usuario(%L)', :'adm'), '42501');
select public.redefinir_mfa_usuario(:'rafa');
select public.redefinir_mfa_usuario(:'rafa');
reset role;
select teste.ok('CNT05b um pedido de remoção dos fatores, sem repetir',
  (select count(*) from public.pendencias_contas where usuario_id = :'rafa' and tipo = 'remover_fatores' and estado = 'pendente') = 1);
select teste.ok('CNT05c as sessões da pessoa são cortadas', (select sessoes_encerradas_em is not null from public.perfis where id = :'rafa'));
select teste.ok('CNT05d a trilha registra a redefinição',
  exists (select 1 from public.auditoria where acao = 'mfa_redefinido_pelo_administrador' and registro_id = :'rafa'));

-- ---------------------------------------------------------------------
-- CNT06: a etapa `contas` lê os quatro tipos; a função antiga, só dois
-- ---------------------------------------------------------------------
insert into public.pendencias_contas (tipo, usuario_id) values ('banir', :'sem');
select teste.ok('CNT06a a função da 0.10.0 só devolve banir e desbanir',
  (select bool_and(tipo in ('banir', 'desbanir')) and count(*) >= 1 from privado.reservar_pendencias_contas(100, 1)));
update public.pendencias_contas set reservado_ate = null;
select set_config('cnt.pedidos', (select jsonb_agg(to_jsonb(r))::text from privado.reservar_pedidos_de_conta(100, 60) r), false);
select teste.ok('CNT06b a função nova devolve a troca com o e-mail atual e o novo',
  exists (select 1 from jsonb_array_elements(current_setting('cnt.pedidos')::jsonb) e
           where e ->> 'tipo' = 'trocar_email' and e ->> 'usuario_id' = :'carla'
             and e ->> 'email_atual' = teste.em('carla.nova') and e ->> 'novo_email' = teste.em('carla.nova'))
  and exists (select 1 from jsonb_array_elements(current_setting('cnt.pedidos')::jsonb) e where e ->> 'tipo' = 'remover_fatores'));
select teste.ok('CNT06c conta criada antes é achada pelo e-mail', privado.conta_auth_por_email(upper(teste.em('cnt0d'))) = :'novo');
update public.pendencias_contas set reservado_ate = null;

-- ---------------------------------------------------------------------
-- CNT07: importação (RF-V10, RF-V11, RF-323)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('cnt.imp', public.importar_usuarios(jsonb_build_array(
  jsonb_build_object('linha', 2, 'nome', 'Nova CSV', 'email', upper(teste.em('nova.csv')), 'cargo', 'Analista',
                     'departamento', 'depto cnt', 'localidade', 'Local CNT', 'email_gestor', teste.em('cnt05'),
                     'grupos', jsonb_build_array('grupo cnt'), 'papeis', jsonb_build_array('agente')),
  jsonb_build_object('linha', 3, 'nome', 'Sem arroba', 'email', 'sem-arroba'),
  jsonb_build_object('linha', 4, 'nome', 'Depto errado', 'email', teste.em('depto.csv'), 'departamento', 'Não existe'),
  jsonb_build_object('linha', 5, 'nome', 'Já existe', 'email', teste.em('cnt0b'), 'cargo', 'Outro cargo'),
  jsonb_build_object('linha', 6, 'nome', 'Amplo', 'email', teste.em('amplo.csv'), 'papeis', jsonb_build_array('administrador')),
  jsonb_build_object('linha', 7, 'nome', 'Grupo errado', 'email', teste.em('grupo.csv'), 'grupos', jsonb_build_array('Inexistente')),
  jsonb_build_object('linha', 8, 'nome', 'Papel errado', 'email', teste.em('papel.csv'), 'papeis', jsonb_build_array('auditor', 'agente')),
  jsonb_build_object('linha', 9, 'nome', 'Gestor errado', 'email', teste.em('gestor.csv'), 'email_gestor', teste.em('ninguem'))
), 'criar', false, false)::text, false);
reset role;
select teste.ok('CNT07a relatório: 1 criada, 1 ignorada, 6 erros',
  (select (v ->> 'criadas')::int = 1 and (v ->> 'ignoradas')::int = 1 and (v ->> 'atualizadas')::int = 0
          and (v ->> 'erros')::int = 6 from (select current_setting('cnt.imp')::jsonb v) x));
select teste.ok('CNT07b código de cada linha com erro',
  (select jsonb_agg(e order by (e ->> 'linha')::int) from jsonb_array_elements(current_setting('cnt.imp')::jsonb -> 'erros_por_linha') e)
  = '[{"linha": 3, "codigo": "email"}, {"linha": 4, "codigo": "departamento"}, {"linha": 6, "codigo": "papel_amplo"},
      {"linha": 7, "codigo": "grupo"}, {"linha": 8, "codigo": "papeis"}, {"linha": 9, "codigo": "gestor"}]'::jsonb);
select teste.ok('CNT07c pedido de origem csv, retido, com estrutura e grupo resolvidos pelo nome',
  exists (select 1 from public.convites_usuario c
           where c.email = teste.em('nova.csv') and c.origem = 'csv' and not c.envio_liberado
             and c.departamento_id = current_setting('cnt.dep')::bigint and c.gestor_id = :'hel'
             and c.papeis = '{agente}' and jsonb_array_length(c.grupos) = 1));
select teste.ok('CNT07d modo criar não muda quem existe', (select cargo is null from public.perfis where id = :'rafa'));
select teste.ok('CNT07e o pedido retido não é reservado',
  not exists (select 1 from privado.reservar_convites(100, 60) r where r.email = teste.em('nova.csv')));
update public.convites_usuario set reservado_ate = null;
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('cnt.imp2', public.importar_usuarios(jsonb_build_array(
  jsonb_build_object('linha', 2, 'nome', 'Rafa Atualizado', 'email', teste.em('cnt0b'), 'cargo', 'Coordenador CSV'),
  jsonb_build_object('linha', 3, 'nome', 'Nova de novo', 'email', teste.em('nova.csv')),
  jsonb_build_object('linha', 4, 'nome', 'Hel em ciclo', 'email', teste.em('cnt05'), 'email_gestor', teste.em('cnt04')),
  jsonb_build_object('linha', 5, 'nome', 'Amplo confirmado', 'email', teste.em('amplo.csv'), 'papeis', jsonb_build_array('administrador'))
), 'criar_e_atualizar', true, true)::text, false);
select teste.erro('CNT07f mais de 2.000 linhas é recusado',
  $q$select public.importar_usuarios((select jsonb_agg(jsonb_build_object('linha', g)) from generate_series(1, 2001) g), 'criar', false, false)$q$,
  '22023');
select teste.erro('CNT07g modo desconhecido', $q$select public.importar_usuarios('[{"linha": 2}]'::jsonb, 'apagar', false, false)$q$, '22023');
select set_config('cnt.liberados',
  public.liberar_convites(array(select id from public.convites_usuario where email = teste.em('nova.csv')))::text, false);
reset role;
select teste.ok('CNT07h criar e atualizar: 1 atualizada, 1 criada, 2 erros (repetido e ciclo)',
  (select (v ->> 'atualizadas')::int = 1 and (v ->> 'criadas')::int = 1 and (v ->> 'erros')::int = 2
          and v -> 'erros_por_linha' @> '[{"linha": 3, "codigo": "email_repetido"}, {"linha": 4, "codigo": "ciclo"}]'::jsonb
     from (select current_setting('cnt.imp2')::jsonb v) x));
select teste.ok('CNT07i atualização muda o cargo e não os papéis',
  (select cargo = 'Coordenador CSV' and nome = 'Rafa Atualizado' from public.perfis where id = :'rafa')
  and not exists (select 1 from public.papeis_usuario where usuario_id = :'rafa'));
select teste.ok('CNT07j com a confirmação, o papel amplo entra e o envio sai liberado',
  exists (select 1 from public.convites_usuario where email = teste.em('amplo.csv') and papeis = '{administrador}' and envio_liberado));
select teste.ok('CNT07k liberar devolve o retido à fila',
  (current_setting('cnt.liberados')::jsonb ->> 'liberados')::int = 1
  and exists (select 1 from privado.reservar_convites(100, 60) r where r.email = teste.em('nova.csv')));
select privado.concluir_convite((select id from public.convites_usuario where email = teste.em('nova.csv')), :'novo');
select teste.ok('CNT07l o perfil da importação nasce com origem csv',
  (select origem = 'csv' and troca_de_senha_pendente from public.perfis where id = :'novo'));
select teste.ok('CNT07m a importação fica na trilha sem nomes nem e-mails',
  exists (select 1 from public.auditoria a where a.acao = 'usuarios_importados'
             and a.depois::text not like '%' || chr(64) || '%' and a.depois::text not like '%Nova CSV%'));

-- ---------------------------------------------------------------------
-- CNT08: repasse das aprovações de quem é desativado (RF-V07)
-- ---------------------------------------------------------------------
update public.aprovacoes set estado = 'aprovada', decidido_em = now()
 where aprovador_id = :'hel' and tarefa_id = (select id from public.tarefas where titulo = 'INC CNT 1');
update public.perfis set gestor_id = :'sil' where id = :'rod';
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('cnt.d1', public.desativar_usuario(:'rod')::text, false);
select set_config('cnt.d2', public.desativar_usuario(:'rod2')::text, false);
select set_config('cnt.d3', public.desativar_usuario(:'sem')::text, false);
reset role;
select teste.ok('CNT08a a APR do desativado vai a cancelada com o motivo',
  exists (select 1 from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
           where t.titulo = 'INC CNT 1' and a.aprovador_id = :'rod' and a.estado = 'cancelada'
             and a.observacao = 'Aprovador desativado' and a.decidido_em is not null));
select teste.ok('CNT08b nasce a APR do gestor, no mesmo nível, grupo e modo, com prazo novo',
  exists (select 1 from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
           where t.titulo = 'INC CNT 1' and a.aprovador_id = :'sil' and a.estado = 'pendente' and a.nivel = 1
             and a.modo = 'todos' and a.grupo_aprovacao_id = current_setting('cnt.g_aprova')::bigint
             and a.prazo_em > now() + interval '23 hours' and a.observacao = 'Aprovador original desativado'));
select teste.ok('CNT08c a resposta conta o repasse',
  (current_setting('cnt.d1')::jsonb ->> 'aprovacoes_repassadas')::int = 1
  and (current_setting('cnt.d1')::jsonb ->> 'aprovacoes_sem_substituto')::int = 0);
select teste.ok('CNT08d o delegado vigente vem antes do gestor (RN-511)',
  exists (select 1 from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
           where t.titulo = 'INC CNT 2' and a.aprovador_id = :'sil' and a.estado = 'pendente' and a.modo = 'qualquer_um'));
select teste.ok('CNT08e sem substituto, a APR continua pendente e a resposta conta',
  exists (select 1 from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
           where t.titulo = 'INC CNT 3' and a.aprovador_id = :'sem' and a.estado = 'pendente')
  and (current_setting('cnt.d3')::jsonb ->> 'aprovacoes_sem_substituto')::int = 1);
select teste.ok('CNT08f os administradores são avisados da APR sem substituto',
  (select count(distinct destinatario_id) >= 2 from public.notificacoes_app
    where titulo = 'Aprovação sem substituto' and destinatario_id in (:'adm', :'adm2')));
select teste.ok('CNT08g o substituto e o coordenador do grupo de aprovação são avisados',
  exists (select 1 from public.notificacoes_app where destinatario_id = :'sil' and titulo = 'Nova aprovação')
  and exists (select 1 from public.notificacoes_app where destinatario_id = :'sil' and titulo = 'Aprovação repassada'));
set role authenticated;
select teste.como_reautenticado(:'adm');
select public.desativar_usuario(:'rod');
reset role;
select teste.ok('CNT08h desativar de novo não repassa outra vez',
  (select count(*) from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id where t.titulo = 'INC CNT 1') = 3);

-- ---------------------------------------------------------------------
-- CNT09: retenção do convite encerrado (RF-V15, PEND-063)
-- ---------------------------------------------------------------------
insert into public.convites_usuario (email, nome, modo, estado, criado_por)
values (teste.em('cancelado.cnt'), 'Convite cancelado', 'cadastro', 'cancelado', :'adm'),
       (teste.em('pendente.cnt'), 'Convite pendente', 'cadastro', 'pendente', :'adm'),
       (teste.em('falhou.cnt'), 'Convite falho', 'cadastro', 'falhou', :'adm');
update public.perfis set troca_de_senha_pendente = false where id = :'novo';
select set_config('cnt.ret', privado.executar_retencao(now() + interval '31 days')::text, false);
select teste.ok('CNT09a o cancelado e o aceito somem depois do prazo',
  not exists (select 1 from public.convites_usuario where email in (teste.em('cancelado.cnt'), teste.em('nova.csv'))));
select teste.ok('CNT09b pendente e falho ficam (ainda podem ser reenviados)',
  (select count(*) from public.convites_usuario where email in (teste.em('pendente.cnt'), teste.em('falhou.cnt'))) = 2);
select teste.ok('CNT09c a contagem da retenção traz os convites',
  (current_setting('cnt.ret')::jsonb ->> 'convites_usuario')::int >= 2);
select teste.ok('CNT09d o convite dentro do prazo fica',
  privado.convite_encerrado((select id from public.convites_usuario where email = teste.em('pendente.cnt'))) = false);

-- ---------------------------------------------------------------------
-- CNT14: anonimização completa (RF-V16, PEND-064). Prova 14.
-- ---------------------------------------------------------------------
insert into public.convites_usuario (email, nome, modo, estado, criado_por, usuario_id)
values (teste.em('cnt0c'), 'Convite antigo da Paula', 'cadastro', 'cancelado', :'adm', :'paula'),
       (upper(teste.em('cnt0c')), 'Paula outra vez', 'cadastro', 'cancelado', :'adm', null);
insert into public.pendencias_contas (tipo, usuario_id, novo_email) values ('trocar_email', :'paula', teste.em('paula.nova'));
update public.perfis set sessoes_encerradas_em = now() - interval '1 hour',
                         localizacao_id = (select id from public.localizacoes where nome = 'Local CNT') where id = :'paula';
select set_config('cnt.anon', privado.anonimizar_titular(:'paula', now(), 'teste')::text, false);
select teste.ok('CNT14a o perfil anonimizado fica sem departamento e localização',
  (select departamento_id is null and localizacao_id is null from public.perfis where id = :'paula'));
select teste.ok('CNT14b nenhum convite guarda o nome ou o e-mail da pessoa',
  not exists (select 1 from public.convites_usuario where lower(email) = teste.em('cnt0c') or usuario_id = :'paula'));
select teste.ok('CNT14c a troca de e-mail pendente some',
  not exists (select 1 from public.pendencias_contas where usuario_id = :'paula' and tipo = 'trocar_email'));
select teste.ok('CNT14d a pessoa sai da gestão do departamento',
  (select gestor_id is null from public.departamentos where nome = 'Depto CNT'));
select teste.ok('CNT14e o corte de sessões sai do perfil',
  (select sessoes_encerradas_em is null from public.perfis where id = :'paula'));
select teste.ok('CNT14f a resposta conta o que saiu',
  (current_setting('cnt.anon')::jsonb -> 'removidos' ->> 'convites')::int = 2);

select set_config('request.jwt.claims', '', false);
