-- =====================================================================
-- Spec 0008: LGPD no servidor (LGP01 em diante). Retenção por categoria,
-- anonimização de titular e de registro, trilha redigida, pedidos do
-- titular e exportação dos próprios dados. Migrações 20261208100000 a
-- 20261208100300. Roda depois de catalogo.sql, só no modo de migrações e só
-- se as migrações existem. Recebe tests/fixtures/lgpd-casos.json
-- (lgpd_casos), o mesmo arquivo do Vitest. Fixtures próprias, com o prefixo
-- f1000000 nos UUIDs.
--
-- Prova 9 (provar-regressao.sh, CT-L17) espera que, com o filtro do titular
-- sabotado em exportar_meus_dados, falhem só LGP12a e LGP12b; a Prova 10
-- (CT-L18) espera que, sem 20261208100100, falhem só LGP05h, LGP09l, LGP09m e
-- LGP11a (trilha redigida e chave das tabelas novas).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'f1000000-0000-0000-0000-000000000001'
\set aud    'f1000000-0000-0000-0000-000000000002'
\set ana    'f1000000-0000-0000-0000-000000000003'
\set bia    'f1000000-0000-0000-0000-000000000004'
\set ag     'f1000000-0000-0000-0000-000000000005'
\set saulo  'f1000000-0000-0000-0000-000000000006'
\set eli    'f1000000-0000-0000-0000-000000000007'
\set velho  'f1000000-0000-0000-0000-000000000008'
\set velho2 'f1000000-0000-0000-0000-000000000009'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('lgp.casos', :'lgpd_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- Paridade com a porta TypeScript (CT-L07)
-- ---------------------------------------------------------------------
select teste.ok('LGP01.' || n || ' corte: ' || (c ->> 'nome'),
  privado.corte_por_prazo((c ->> 'agora')::timestamptz, c ->> 'unidade', (c ->> 'prazo')::integer)
    = (c ->> 'esperado')::timestamptz,
  privado.corte_por_prazo((c ->> 'agora')::timestamptz, c ->> 'unidade', (c ->> 'prazo')::integer)::text)
  from jsonb_array_elements(current_setting('lgp.casos')::jsonb -> 'cortes') with ordinality as x (c, n);

-- ---------------------------------------------------------------------
-- Política de retenção e finalidades (CT-L16, RF-L01 a RF-L03)
-- ---------------------------------------------------------------------
select teste.ok('LGP02a treze categorias (a décima terceira, convites_encerrados, da spec 0012), cada uma com finalidade e prazo dentro dos limites',
  (select count(*) = 13 and bool_and(p.prazo between p.minimo and p.maximo)
          and bool_and(exists (select 1 from public.finalidades_tratamento f where f.codigo = p.finalidade))
     from public.politicas_retencao p));
select teste.ok('LGP02b prazos iniciais vindos da instalação (registros e auditoria em anos)',
  (select prazo from public.politicas_retencao where categoria = 'registros_fechados')
    = (select retencao_registros_anos from public.instalacao limit 1)
  and (select prazo from public.politicas_retencao where categoria = 'notificacoes')
    = (select retencao_notificacoes_dias from public.instalacao limit 1));
select teste.ok('LGP02c corte da categoria usa o prazo da tabela',
  privado.corte_retencao('registros_fechados', '2026-12-06T10:00:00Z')
    = privado.corte_por_prazo('2026-12-06T10:00:00Z', 'anos',
                              (select prazo from public.politicas_retencao where categoria = 'registros_fechados')));
update public.politicas_retencao set ativo = false where categoria = 'eventos_limite';
select teste.ok('LGP02d categoria inativa não tem corte', privado.corte_retencao('eventos_limite', now()) is null);
update public.politicas_retencao set ativo = true where categoria = 'eventos_limite';
select teste.ok('LGP02e categoria inexistente não tem corte', privado.corte_retencao('nao_existe', now()) is null);
update public.instalacao set retencao_notificacoes_dias = 200;
select teste.ok('LGP02f a coluna antiga da instalação continua valendo (propagada)',
  (select prazo from public.politicas_retencao where categoria = 'notificacoes') = 200);
update public.instalacao set retencao_notificacoes_dias = 180;
select teste.ok('LGP02g política com prazo fora dos limites é recusada pelo banco',
  teste.exec($q$update public.politicas_retencao set prazo = 3 where categoria = 'eventos_limite'$q$) = -1);
select teste.ok('LGP03a finalidades com base legal proposta e sem confirmação',
  (select count(*) >= 5 and bool_and(base_legal_proposta is not null) and bool_and(base_legal is null)
     from public.finalidades_tratamento));

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupo, calendário e registros
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'lgp' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'ana', :'bia', :'ag', :'saulo', :'eli', :'velho', :'velho2']) u;
insert into public.perfis (id, nome, email) values
 (:'adm', 'Adm LGP', 'lgp01@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'aud', 'Aud LGP', 'lgp02@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ana', 'Ana LGP', 'lgp03@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'bia', 'Bia LGP', 'lgp04@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ag', 'Agente Zeca LGP', 'lgp05@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'eli', 'Eli LGP', 'lgp07@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'velho', 'Velho LGP', 'lgp08@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'velho2', 'Velho Dois LGP', 'lgp09@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email, telefone, cargo, departamento, gestor_id, foto_caminho) values
 (:'saulo', 'Saulo Saida LGP', 'lgp06@exemplo.invalid', '+55 11 90000-0006', 'Analista', 'Financeiro', -- scan-secrets:allow (fixture fictícia)
  :'adm', 'perfis/f1000000-0000-0000-0000-000000000006.png');
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'ag', 'agente'), (:'saulo', 'agente');
insert into public.grupos (nome) values ('Atendimento LGP');
select set_config('lgp.g', (select id::text from public.grupos where nome = 'Atendimento LGP'), false);
insert into public.membros_grupo (grupo_id, usuario_id) values
 (current_setting('lgp.g')::bigint, :'ag'), (current_setting('lgp.g')::bigint, :'saulo');
insert into public.notificacoes_app (destinatario_id, titulo) values (:'saulo', 'Aviso para Saulo LGP');
insert into public.calendarios (nome, fuso, vinte_quatro_sete) values ('Calendario LGP', 'America/Sao_Paulo', true);
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id)
select 'SLA LGP', 'incidente', 'pedido', 'resolucao', 'P3', 240, id from public.calendarios where nome = 'Calendario LGP';

begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id, responsavel_id)
values ('incidente', 'novo', 'INC LGP da Ana', 'Descricao da Ana LGP', 'P3', :'ana', current_setting('lgp.g')::bigint, :'ag'),
       ('incidente', 'novo', 'INC LGP da Bia', 'Descricao da Bia LGP', 'P3', :'bia', current_setting('lgp.g')::bigint, :'ag'),
       ('incidente', 'novo', 'INC LGP com Saulo', 'Saulo atende', 'P3', :'bia', current_setting('lgp.g')::bigint, :'saulo'),
       ('incidente', 'novo', 'INC LGP para anonimizar', 'Titulo secreto LGP', 'P2', :'ana', current_setting('lgp.g')::bigint, :'ag'),
       ('incidente', 'novo', 'INC LGP aberto', 'Aberto LGP', 'P3', :'velho2', current_setting('lgp.g')::bigint, null),
       ('incidente', 'novo', 'INC LGP ligado a PRB aberto', 'Ligado LGP', 'P3', :'bia', current_setting('lgp.g')::bigint, null),
       ('incidente', 'novo', 'INC LGP vencido', 'Vencido LGP', 'P4', :'bia', current_setting('lgp.g')::bigint, null);
insert into public.incidentes (id) select id from public.tarefas where titulo like 'INC LGP %';
insert into public.tarefas (tipo, estado, titulo, prioridade, grupo_atribuido_id)
values ('problema', 'novo', 'PRB LGP aberto', 'P3', current_setting('lgp.g')::bigint);
insert into public.problemas (id) select id from public.tarefas where titulo = 'PRB LGP aberto';
commit;
-- Ids guardados: a anonimização troca o título e apaga a descrição.
select set_config('lgp.' || x.chave, (select id::text from public.tarefas where titulo = x.titulo), false)
  from (values ('inc_ana', 'INC LGP da Ana'), ('inc_bia', 'INC LGP da Bia'), ('inc_saulo', 'INC LGP com Saulo'),
               ('inc_anon', 'INC LGP para anonimizar'), ('inc_aberto', 'INC LGP aberto'),
               ('inc_lig', 'INC LGP ligado a PRB aberto'), ('inc_venc', 'INC LGP vencido'), ('prb', 'PRB LGP aberto')) x (chave, titulo);
\set inc_ana    '(current_setting(''lgp.inc_ana'')::bigint)'
\set inc_bia    '(current_setting(''lgp.inc_bia'')::bigint)'
\set inc_saulo  '(current_setting(''lgp.inc_saulo'')::bigint)'
\set inc_anon   '(current_setting(''lgp.inc_anon'')::bigint)'
\set inc_aberto '(current_setting(''lgp.inc_aberto'')::bigint)'
\set inc_lig    '(current_setting(''lgp.inc_lig'')::bigint)'
\set inc_venc   '(current_setting(''lgp.inc_venc'')::bigint)'
\set prb        '(current_setting(''lgp.prb'')::bigint)'
insert into public.vinculos_tarefas (origem_id, destino_id, tipo) select :inc_lig, :prb, 'causado_por';
insert into public.notas_publicas (tarefa_id, autor_id, corpo) values
 (:inc_ana, :'ana', 'NOTA-DA-ANA'), (:inc_ana, :'ag', 'RESPOSTA-DO-ATENDIMENTO'),
 (:inc_bia, :'bia', 'NOTA-DA-BIA'), (:inc_anon, :'ana', 'Nota publica secreta LGP');
insert into public.notas_publicas (tarefa_id, autor_id, corpo, oculta_em) values (:inc_ana, :'ag', 'NOTA-OCULTA', now());
insert into public.notas_publicas (tarefa_id, autor_id, corpo, excluida_em) values (:inc_ana, :'ana', 'NOTA-EXCLUIDA', now());
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values
 (:inc_ana, :'ag', 'SEGREDO-PRIVADO'), (:inc_anon, :'ag', 'Nota privada secreta LGP');
insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho)
select :inc_anon, 'publica', 'tarefas/' || (:inc_anon) || '/print.png', 'print.png', 'image/png', 10;
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel) select :inc_anon, :'bia', 'observador';
insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em, meta_minutos, violado_em)
select :inc_anon, d.id, now() - interval '1 hour', 240, now() - interval '1 hour'
  from public.definicoes_sla d where d.nome = 'SLA LGP';
update public.tarefas set estado = 'fechado' where id in (:inc_anon, :inc_lig, :inc_venc);
select teste.ok('LGP00 fixtures: três INC fechados e os demais abertos',
  (select count(*) from public.tarefas where titulo like 'INC LGP %' and fechado_em is not null) = 3);

-- ---------------------------------------------------------------------
-- RLS das tabelas novas (CT-L16)
-- ---------------------------------------------------------------------
select teste.ok('LGP04a RLS ligada nas três tabelas novas',
  (select bool_and(relrowsecurity) and count(*) = 3 from pg_class
    where oid in ('public.finalidades_tratamento'::regclass, 'public.politicas_retencao'::regclass,
                  'public.pendencias_lgpd_externas'::regclass)));
select teste.ok('LGP04b pendências sem política permissiva e sem grant para a sessão',
  not exists (select 1 from pg_policy where polrelid = 'public.pendencias_lgpd_externas'::regclass and polpermissive)
  and not has_table_privilege('authenticated', 'public.pendencias_lgpd_externas', 'select'));
select teste.ok('LGP04c o titular não insere pedido direto (prazo é do banco)',
  not has_table_privilege('authenticated', 'public.solicitacoes_titular', 'insert')
  and not has_column_privilege('authenticated', 'public.solicitacoes_titular', 'prazo_em', 'insert'));
set role anon;
select teste.ok('LGP04d finalidades legíveis sem sessão (política de privacidade)',
  (select count(*) from public.finalidades_tratamento) >= 5);
select teste.erro('LGP04e política de retenção não é legível sem sessão',
  $q$select count(*) from public.politicas_retencao$q$);
reset role;
select teste.como(:'ana'); set role authenticated;
select teste.ok('LGP04f usuário comum não lê a política de retenção',
  (select count(*) from public.politicas_retencao) = 0);
select teste.erro('LGP04g ninguém marca o próprio perfil como anonimizado',
  format($q$update public.perfis set anonimizado_em = now() where id = %L$q$, :'ana'));
select teste.erro('LGP04h ninguém marca um registro como anonimizado',
  format($q$update public.tarefas set anonimizado_em = now() where id = %s$q$, :inc_ana));
select teste.erro('LGP04i a sessão não chama a anonimização interna',
  format($q$select privado.anonimizar_titular(%L, now(), 'x')$q$, :'bia'));
select teste.erro('LGP04j a sessão não chama a retenção interna', $q$select privado.executar_retencao(now())$q$);
reset role;
select teste.como(:'aud'); set role authenticated;
select teste.ok('LGP04k auditor lê a política de retenção', (select count(*) from public.politicas_retencao) = 13);
reset role;
select teste.como(:'adm', 'aal2'); set role authenticated;
select teste.ok('LGP04l administrador lê a política de retenção', (select count(*) from public.politicas_retencao) = 13);
select teste.erro('LGP04m nem o administrador altera a política por update direto',
  $q$update public.politicas_retencao set prazo = 7 where categoria = 'notificacoes'$q$);
select teste.erro('LGP04n nem o administrador lê as pendências externas',
  $q$select count(*) from public.pendencias_lgpd_externas$q$);
reset role;

-- ---------------------------------------------------------------------
-- RPCs de administração: prazo e base legal (CT-L16, RF-L02, RF-L03)
-- ---------------------------------------------------------------------
select teste.como(:'adm', 'aal1'); set role authenticated;
select teste.erro('LGP05a alterar prazo exige aal2',
  $q$select public.alterar_politica_retencao('notificacoes', 90, 'Motivo valido de teste')$q$);
reset role;
select teste.como(:'aud', 'aal2'); set role authenticated;
select teste.erro('LGP05b auditor não altera prazo',
  $q$select public.alterar_politica_retencao('notificacoes', 90, 'Motivo valido de teste')$q$);
select teste.erro('LGP06a auditor não registra base legal',
  $q$select public.registrar_base_legal('prestar_servico', 'Execução de contrato', 'Motivo valido de teste')$q$);
reset role;
select teste.como(:'adm', 'aal2'); set role authenticated;
select teste.erro('LGP05c motivo curto',
  $q$select public.alterar_politica_retencao('notificacoes', 90, 'curto')$q$, '22023');
select teste.erro('LGP05d prazo fora dos limites (eventos_limite é fixo em 1 dia)',
  $q$select public.alterar_politica_retencao('eventos_limite', 2, 'Motivo valido de teste')$q$, '22023');
select teste.erro('LGP05e categoria inexistente',
  $q$select public.alterar_politica_retencao('nao_existe', 2, 'Motivo valido de teste')$q$, 'P0002');
select teste.ok('LGP05f prazo dentro dos limites é gravado',
  public.alterar_politica_retencao('notificacoes', 90, 'Reduzir o prazo de avisos') ->> 'prazo' = '90');
select teste.erro('LGP06b finalidade inexistente',
  $q$select public.registrar_base_legal('nao_existe', 'Execução de contrato', 'Motivo valido de teste')$q$, 'P0002');
select teste.erro('LGP06c base legal vazia',
  $q$select public.registrar_base_legal('prestar_servico', '  ', 'Motivo valido de teste')$q$, '22023');
select teste.ok('LGP06d base legal registrada pelo administrador',
  public.registrar_base_legal('prestar_servico', 'Execução de contrato (art. 7º, V)', 'Decisão do comitê') ->> 'codigo'
    = 'prestar_servico');
reset role;
select teste.ok('LGP05g prazo alterado e auditado com o motivo',
  (select prazo from public.politicas_retencao where categoria = 'notificacoes') = 90
  and exists (select 1 from public.auditoria where acao = 'lgpd.alterar_retencao' and registro_id = 'notificacoes'
                 and ator_id = :'adm' and depois ->> 'motivo' = 'Reduzir o prazo de avisos'
                 and (depois ->> 'de')::integer = 180));
select teste.ok('LGP05h a linha do gatilho identifica a categoria (chave das tabelas novas na trilha)',
  exists (select 1 from public.auditoria where tabela = 'politicas_retencao' and operacao = 'UPDATE'
             and registro_id = 'notificacoes'));
select teste.ok('LGP06e base legal com quem confirmou e quando, auditada',
  (select base_legal like 'Execução de contrato%' and confirmada_por = :'adm' and confirmada_em is not null
     from public.finalidades_tratamento where codigo = 'prestar_servico')
  and exists (select 1 from public.auditoria where acao = 'lgpd.registrar_base_legal' and registro_id = 'prestar_servico'));
update public.politicas_retencao set prazo = 180 where categoria = 'notificacoes';

-- ---------------------------------------------------------------------
-- Pseudônimo (CT-L16, RF-L08)
-- ---------------------------------------------------------------------
select teste.ok('LGP07a pseudônimo no formato da RN-612 e determinístico',
  privado.pseudonimo(:'saulo') ~ '^Pessoa anonimizada [0-9A-F]{4}$'
  and privado.pseudonimo(:'saulo') = privado.pseudonimo(:'saulo'));
select teste.ok('LGP07b pessoas diferentes, pseudônimos diferentes',
  privado.pseudonimo(:'saulo') <> privado.pseudonimo(:'eli'));

-- ---------------------------------------------------------------------
-- Pedidos do titular (CT-L16, RF-L14, RF-L15)
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.erro('LGP08a sem sessão não pede', $q$select public.pedir_direito_titular('correcao', '{"nome":"X"}')$q$);
reset role;
select teste.como(:'ana'); set role authenticated;
select set_config('lgp.p1', public.pedir_direito_titular('correcao', '{"nome":" Ana Corrigida "}', 'Nome errado')::text, false);
select set_config('lgp.p2', public.pedir_direito_titular('correcao', '{"cargo":"Outro"}')::text, false);
select teste.erro('LGP08b campo fora da lista', $q$select public.pedir_direito_titular('correcao', '{"email":"x@y"}')$q$, '22023');
select teste.erro('LGP08c correção sem campos', $q$select public.pedir_direito_titular('correcao', '{}')$q$, '22023');
select teste.erro('LGP08d campo vazio', $q$select public.pedir_direito_titular('correcao', '{"nome":"  "}')$q$, '22023');
select teste.erro('LGP08e eliminação não leva campos',
  $q$select public.pedir_direito_titular('eliminacao', '{"nome":"X"}')$q$, '22023');
select teste.erro('LGP08f tipo fora da lista', $q$select public.pedir_direito_titular('acesso')$q$, '22023');
select teste.erro('LGP08g titular não lê a fila', $q$select public.fila_pedidos_titular()$q$);
reset role;
select teste.ok('LGP08h pedido gravado com titular, campos aparados e prazo de 15 dias do banco',
  (select titular_id = :'ana' and tipo = 'correcao' and estado = 'recebida' and campos = '{"nome":"Ana Corrigida"}'::jsonb
          and prazo_em = criado_em + interval '15 days'
     from public.solicitacoes_titular where id = (current_setting('lgp.p1')::jsonb ->> 'id')::bigint));
select teste.ok('LGP08i pedido repetido devolve o aberto, sem duplicar',
  (current_setting('lgp.p2')::jsonb ->> 'ja_existia')::boolean
  and current_setting('lgp.p2')::jsonb ->> 'id' = current_setting('lgp.p1')::jsonb ->> 'id'
  and (select count(*) from public.solicitacoes_titular where titular_id = :'ana') = 1
  and (select count(*) from public.auditoria where acao = 'lgpd.pedido'
         and registro_id = current_setting('lgp.p1')::jsonb ->> 'id') = 1);
select teste.como(:'eli'); set role authenticated;
select set_config('lgp.p_eli', public.pedir_direito_titular('eliminacao', null, 'Saí da empresa')::text, false);
reset role;
select teste.como(:'aud'); set role authenticated;
select teste.ok('LGP08j auditor lê a fila, por prazo, com o nome e sem atraso',
  (select count(*) = 2 and bool_and(not (e ->> 'atrasado')::boolean)
     from jsonb_array_elements(public.fila_pedidos_titular()) e where e ->> 'titular_id' in (:'ana', :'eli'))
  and exists (select 1 from jsonb_array_elements(public.fila_pedidos_titular()) e where e ->> 'titular' = 'Ana LGP'));
select teste.erro('LGP08k auditor não atende pedido',
  format($q$select public.atender_pedido_titular(%s, 'em_analise')$q$, current_setting('lgp.p1')::jsonb ->> 'id'));
reset role;
select teste.como(:'adm', 'aal2'); set role authenticated;
select teste.ok('LGP08l administrador põe em análise',
  public.atender_pedido_titular((current_setting('lgp.p1')::jsonb ->> 'id')::bigint, 'em_analise') ->> 'estado' = 'em_analise');
select teste.erro('LGP08m fechar exige resposta',
  format($q$select public.atender_pedido_titular(%s, 'atendida', 'ok')$q$, current_setting('lgp.p1')::jsonb ->> 'id'), '22023');
select teste.ok('LGP08n administrador atende com resposta',
  public.atender_pedido_titular((current_setting('lgp.p1')::jsonb ->> 'id')::bigint, 'atendida',
                                'Nome corrigido no cadastro.') ->> 'estado' = 'atendida');
select teste.erro('LGP08o pedido fechado não muda',
  format($q$select public.atender_pedido_titular(%s, 'negada', 'Mudou de ideia agora')$q$,
         current_setting('lgp.p1')::jsonb ->> 'id'), '23514');
select teste.erro('LGP08p eliminação não fecha como atendida sem anonimizar',
  format($q$select public.atender_pedido_titular(%s, 'atendida', 'Atendido sem anonimizar')$q$,
         current_setting('lgp.p_eli')::jsonb ->> 'id'), '23514');
select teste.erro('LGP08q pedido inexistente',
  $q$select public.atender_pedido_titular(999999999, 'em_analise')$q$, 'P0002');
reset role;
select teste.ok('LGP08r atendimento gravado com quem, quando e a resposta, auditado',
  (select atendida_por = :'adm' and atendida_em is not null and resposta = 'Nome corrigido no cadastro.'
     from public.solicitacoes_titular where id = (current_setting('lgp.p1')::jsonb ->> 'id')::bigint)
  and (select count(*) from public.auditoria where acao = 'lgpd.atender_pedido'
         and registro_id = current_setting('lgp.p1')::jsonb ->> 'id') = 2);
select teste.como(:'ana'); set role authenticated;
select teste.ok('LGP08s titular pede outra correção depois de fechada',
  not (public.pedir_direito_titular('correcao', '{"cargo":"Analista"}') ->> 'ja_existia')::boolean);
reset role;

-- ---------------------------------------------------------------------
-- Anonimização do titular (CT-L16, RF-L08, RF-L09, RF-L11)
-- ---------------------------------------------------------------------
select set_config('lgp.trilha_antes',
  (select count(*)::text from public.auditoria where tabela = 'perfis' and registro_id = :'saulo'), false);
select teste.como(:'adm', 'aal1'); set role authenticated;
select teste.erro('LGP09a anonimizar exige aal2',
  format($q$select public.anonimizar_titular(%L, 'lgp06@exemplo.invalid', null, 'Desligamento confirmado')$q$, :'saulo')); -- scan-secrets:allow (fixture fictícia)
reset role;
select teste.como(:'adm', 'aal2'); set role authenticated;
select teste.erro('LGP09b confirmação errada',
  format($q$select public.anonimizar_titular(%L, 'outro@exemplo.invalid', null, 'Desligamento confirmado')$q$, :'saulo'), '22023'); -- scan-secrets:allow (fixture fictícia)
select teste.erro('LGP09c não anonimiza a si mesmo',
  format($q$select public.anonimizar_titular(%L, 'lgp01@exemplo.invalid', null, 'Desligamento confirmado')$q$, :'adm'), '22023'); -- scan-secrets:allow (fixture fictícia)
select teste.erro('LGP09d responsável por registro aberto bloqueia',
  format($q$select public.anonimizar_titular(%L, 'LGP06@exemplo.invalid', null, 'Desligamento confirmado')$q$, :'saulo'), '23514'); -- scan-secrets:allow (fixture fictícia)
reset role;
select set_config('lgp.bloq', privado.anonimizar_titular(:'saulo', now(), 'teste')::text, false);
select teste.ok('LGP09e bloqueio devolve o número e não muda nada',
  (current_setting('lgp.bloq')::jsonb -> 'registros')
    = jsonb_build_array((select numero from public.tarefas where id = :inc_saulo))
  and (select nome = 'Saulo Saida LGP' and anonimizado_em is null from public.perfis where id = :'saulo'));
update public.tarefas set estado = 'fechado' where id = :inc_saulo;
select teste.como(:'adm', 'aal2'); set role authenticated;
select set_config('lgp.res_saulo',
  public.anonimizar_titular(:'saulo', ' LGP06@exemplo.invalid ', null, 'Desligamento confirmado')::text, false); -- scan-secrets:allow (fixture fictícia)
select teste.erro('LGP09f segunda vez é recusada',
  format($q$select public.anonimizar_titular(%L, 'x', null, 'Desligamento confirmado')$q$, :'saulo'), '23514');
reset role;
select teste.ok('LGP09g perfil com pseudônimo e sem contato, inativo',
  (select nome = privado.pseudonimo(:'saulo') and email = 'anonimizado+' || id::text || '@feedsm.invalid'
          and telefone is null and cargo is null and departamento is null and gestor_id is null
          and foto_caminho is null and not ativo and anonimizado_em is not null
     from public.perfis where id = :'saulo')
  and current_setting('lgp.res_saulo')::jsonb ->> 'estado' = 'anonimizado');
select teste.ok('LGP09h papéis, grupos e avisos removidos',
  not exists (select 1 from public.papeis_usuario where usuario_id = :'saulo')
  and not exists (select 1 from public.membros_grupo where usuario_id = :'saulo')
  and not exists (select 1 from public.notificacoes_app where destinatario_id = :'saulo'));
select teste.ok('LGP09i registros mantêm o id e passam a exibir o pseudônimo',
  (select p.nome from public.tarefas t join public.perfis p on p.id = t.responsavel_id where t.id = :inc_saulo)
    = privado.pseudonimo(:'saulo'));
select teste.ok('LGP09j pendências da conta no Auth e da foto',
  exists (select 1 from public.pendencias_lgpd_externas where tipo = 'auth_anonimizar' and alvo = :'saulo'
             and concluida_em is null)
  and exists (select 1 from public.pendencias_lgpd_externas where tipo = 'storage_remover'
                 and alvo = 'perfis/f1000000-0000-0000-0000-000000000006.png'));
select teste.ok('LGP09k linha ACAO com o pseudônimo, o motivo e as contagens, sem o nome',
  exists (select 1 from public.auditoria where acao = 'lgpd.anonimizar_titular' and registro_id = :'saulo'
             and ator_id = :'adm' and depois ->> 'pseudonimo' = privado.pseudonimo(:'saulo')
             and depois ->> 'motivo' = 'Desligamento confirmado' and (depois -> 'removidos' ->> 'papeis')::integer = 1
             and depois::text not like '%Saulo%'));
select teste.ok('LGP09l a alteração do perfil entra na trilha redigida, sem nome nem e-mail',
  exists (select 1 from public.auditoria where tabela = 'perfis' and registro_id = :'saulo' and operacao = 'UPDATE'
             and acao = 'lgpd.redigido' and antes is null and depois -> 'colunas' ? 'nome')
  and not exists (select 1 from public.auditoria a where a.tabela = 'perfis' and a.registro_id = :'saulo'
                     and a.id > (select min(x.id) from public.auditoria x where x.acao = 'lgpd.anonimizar_titular'
                                   and x.registro_id = :'saulo') - 50
                     and a.operacao = 'UPDATE' and coalesce(a.antes::text, '') || coalesce(a.depois::text, '') like '%Saulo%'));
update public.perfis set tema = 'escuro' where id = :'saulo';
select teste.ok('LGP09m alteração posterior do perfil anonimizado também sai redigida',
  (select acao = 'lgpd.redigido' and antes is null from public.auditoria
    where tabela = 'perfis' and registro_id = :'saulo' order by id desc limit 1));
select teste.ok('LGP09n a trilha antiga não muda: a inclusão do perfil guarda o nome até a partição vencer',
  exists (select 1 from public.auditoria where tabela = 'perfis' and registro_id = :'saulo' and operacao = 'INSERT'
             and depois ->> 'nome' = 'Saulo Saida LGP')
  and (select count(*) from public.auditoria where tabela = 'perfis' and registro_id = :'saulo')
      > current_setting('lgp.trilha_antes')::bigint);
select teste.ok('LGP09o a leitura da trilha antiga passa pela máscara: pseudônimo e sem contato',
  (select privado.mascarar_carga_auditoria('perfis', :'saulo', null, depois) ->> 'nome' = privado.pseudonimo(:'saulo')
          and privado.mascarar_carga_auditoria('perfis', :'saulo', null, depois) -> 'telefone' = 'null'::jsonb
          and privado.mascarar_carga_auditoria('perfis', :'saulo', null, depois)::text not like '%Saulo%'
     from public.auditoria where tabela = 'perfis' and registro_id = :'saulo' and operacao = 'INSERT' limit 1)
  and privado.mascarar_carga_auditoria('perfis', :'ana', null, '{"nome":"Ana LGP"}') ->> 'nome' = 'Ana LGP');
select teste.ok('LGP09p a função interna é idempotente',
  privado.anonimizar_titular(:'saulo', now(), 'teste') ->> 'estado' = 'ja_anonimizado'
  and privado.anonimizar_titular('f1000000-0000-0000-0000-0000000000ff', now(), 'teste') ->> 'estado' = 'nao_encontrado');

-- Eliminação a pedido: fecha o pedido como atendido (RF-L09).
select teste.como(:'adm', 'aal2'); set role authenticated;
select teste.erro('LGP09q pedido de outra pessoa não serve',
  format($q$select public.anonimizar_titular(%L, 'lgp04@exemplo.invalid', %s, 'Pedido do titular')$q$, :'bia', -- scan-secrets:allow (fixture fictícia)
         current_setting('lgp.p_eli')::jsonb ->> 'id'), 'P0002');
select public.anonimizar_titular(:'eli', 'lgp07@exemplo.invalid', (current_setting('lgp.p_eli')::jsonb ->> 'id')::bigint, -- scan-secrets:allow (fixture fictícia)
                                 'Pedido do titular');
reset role;
select teste.ok('LGP09r pedido de eliminação fechado como atendido com a resposta da RN-613',
  (select estado = 'atendida' and atendida_por = :'adm' and resposta like 'Pedido atendido por anonimização%'
     from public.solicitacoes_titular where id = (current_setting('lgp.p_eli')::jsonb ->> 'id')::bigint)
  and (select anonimizado_em is not null from public.perfis where id = :'eli'));

-- ---------------------------------------------------------------------
-- Anonimização de registro (CT-L16, RF-L10, RF-L11)
-- ---------------------------------------------------------------------
select set_config('lgp.relogios', (select string_agg(row(r.*)::text, ';' order by r.id) from public.relogios_sla r
                                     where r.tarefa_id = :inc_anon), false);
select set_config('lgp.antes', (select row(numero, tipo, estado, prioridade, grupo_atribuido_id, criado_em, fechado_em)::text
                                  from public.tarefas where id = :inc_anon), false);
select teste.ok('LGP10a registro aberto não é anonimizado', privado.anonimizar_registro(:inc_aberto, now()) is null
  and (select titulo = 'INC LGP aberto' and anonimizado_em is null from public.tarefas where id = :inc_aberto));
select teste.ok('LGP10b registro ligado a PRB aberto espera o vínculo fechar',
  privado.anonimizar_registro(:inc_lig, now()) is null
  and (select anonimizado_em is null from public.tarefas where id = :inc_lig));
select set_config('lgp.res_reg', privado.anonimizar_registro(:inc_anon, now())::text, false);
select teste.ok('LGP10c conteúdo e pessoas saem do registro',
  (select titulo = 'Registro anonimizado' and descricao is null and solicitante_id is null and responsavel_id is null
          and aberto_por_id is null and anonimizado_em is not null
     from public.tarefas where id = :inc_anon));
select teste.ok('LGP10d notas, anexos, participantes e eventos apagados',
  not exists (select 1 from public.notas_publicas where tarefa_id = :inc_anon)
  and not exists (select 1 from public.notas_privadas where tarefa_id = :inc_anon)
  and not exists (select 1 from public.anexos where tarefa_id = :inc_anon)
  and not exists (select 1 from public.participantes_tarefa where tarefa_id = :inc_anon)
  and not exists (select 1 from public.eventos_atividade where tarefa_id = :inc_anon)
  and (current_setting('lgp.res_reg')::jsonb ->> 'anexos')::integer = 1);
select teste.ok('LGP10e número, tipo, estado, prioridade, grupo e datas preservados (relatórios)',
  (select row(numero, tipo, estado, prioridade, grupo_atribuido_id, criado_em, fechado_em)::text
     from public.tarefas where id = :inc_anon) = current_setting('lgp.antes'));
select teste.ok('LGP10f relógios e violação de SLA preservados sem mudança',
  (select string_agg(row(r.*)::text, ';' order by r.id) from public.relogios_sla r where r.tarefa_id = :inc_anon)
    = current_setting('lgp.relogios')
  and exists (select 1 from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
               where r.tarefa_id = :inc_anon and d.nome = 'SLA LGP' and r.violado_em is not null));
select teste.ok('LGP10g arquivo do anexo vai para a fila de remoção do Storage',
  exists (select 1 from public.pendencias_lgpd_externas where tipo = 'storage_remover' and bucket = 'anexos'
             and alvo = 'tarefas/' || current_setting('lgp.inc_anon') || '/print.png'));
select teste.ok('LGP10h segunda anonimização não faz nada', privado.anonimizar_registro(:inc_anon, now()) is null);
select teste.ok('LGP11a a trilha da anonimização sai redigida, sem o conteúdo',
  exists (select 1 from public.auditoria where tarefa_id = :inc_anon and tabela = 'tarefas' and acao = 'lgpd.redigido'
             and antes is null and depois -> 'colunas' ? 'titulo')
  and not exists (select 1 from public.auditoria where tarefa_id = :inc_anon and operacao in ('UPDATE', 'DELETE')
                     and acao is distinct from 'ACAO'
                     and coalesce(antes::text, '') || coalesce(depois::text, '') like '%secret%'
                     and criado_em >= (select anonimizado_em from public.tarefas where id = :inc_anon)));
select teste.ok('LGP11b a trilha antiga do registro fica, lida pela máscara',
  exists (select 1 from public.auditoria where tarefa_id = :inc_anon and operacao = 'INSERT'
             and depois::text like '%Titulo secreto LGP%')
  and privado.mascarar_carga_auditoria('tarefas', current_setting('lgp.inc_anon'), :inc_anon,
                                       '{"descricao":"Titulo secreto LGP"}') = '{"lgpd":"mascarado"}'::jsonb);

-- ---------------------------------------------------------------------
-- Exportação dos próprios dados (CT-L16, RF-L12, RF-L13; Prova 9, CT-L17: LGP12)
-- ---------------------------------------------------------------------
insert into public.acessos_dado_pessoal (leitor_id, titular_id, recurso, finalidade)
values (:'ag', :'ana', 'perfil_completo', 'Atendimento LGP'), (:'ana', :'ana', 'perfil_completo', 'Proprio LGP');
select teste.ok('LGP12z respostas do RITM: variável usuario vira voce ou outra_pessoa',
  privado.respostas_para_titular(jsonb_build_object('quem', :'ana', 'outro', :'bia', 'setor', 'rh'),
    '[{"nome_tecnico":"quem","tipo":"usuario"},{"nome_tecnico":"outro","tipo":"usuario"},{"nome_tecnico":"setor","tipo":"texto"}]',
    :'ana') = '{"quem":"voce","outro":"outra_pessoa","setor":"rh"}'::jsonb);
select set_config('request.jwt.claims', '', false);
set role anon;
select teste.erro('LGP13a sem sessão não exporta', $q$select public.exportar_meus_dados()$q$);
reset role;
select teste.como(:'ana'); set role authenticated;
select set_config('lgp.exp', public.exportar_meus_dados()::text, false);
reset role;
select teste.ok('LGP13b formato, perfil e preferências do titular',
  (select e ->> 'formato' = 'feedsm.meus-dados.v1' and e -> 'perfil' ->> 'email' = 'lgp03@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
          and e -> 'perfil' ->> 'id' = :'ana' and e ? 'preferencias' and jsonb_typeof(e -> 'papeis') = 'array'
     from (select current_setting('lgp.exp')::jsonb e) x));
-- O agente alcança a fila inteira pela RLS (divergência 7): a exportação
-- dele não leva nenhum registro que ele só atende.
select teste.como(:'ag'); set role authenticated;
select set_config('lgp.exp_ag', public.exportar_meus_dados()::text, false);
reset role;
select teste.ok('LGP12a só os registros do titular; quem só atende exporta nenhum',
  (select jsonb_agg(r ->> 'titulo') from jsonb_array_elements(current_setting('lgp.exp')::jsonb -> 'registros') r)
    = '["INC LGP da Ana"]'::jsonb
  and current_setting('lgp.exp_ag')::jsonb -> 'registros' = '[]'::jsonb);
select teste.ok('LGP12b nada de registro, nota ou pessoa de terceiro',
  current_setting('lgp.exp') not like '%NOTA-DA-BIA%' and current_setting('lgp.exp') not like '%Bia LGP%'
  and current_setting('lgp.exp') not like '%Descricao da Bia%');
select teste.ok('LGP13c notas públicas visíveis, com autoria voce ou atendimento',
  (select r -> 'notas_publicas' from jsonb_array_elements(current_setting('lgp.exp')::jsonb -> 'registros') r
    where r ->> 'titulo' = 'INC LGP da Ana')
    @> '[{"corpo":"NOTA-DA-ANA","autoria":"voce"},{"corpo":"RESPOSTA-DO-ATENDIMENTO","autoria":"atendimento"}]'::jsonb
  and (select jsonb_array_length(r -> 'notas_publicas')
         from jsonb_array_elements(current_setting('lgp.exp')::jsonb -> 'registros') r
        where r ->> 'titulo' = 'INC LGP da Ana') = 2
  and (select r ->> 'solicitante' = 'voce' and r -> 'seu_papel' = '["solicitante"]'
         from jsonb_array_elements(current_setting('lgp.exp')::jsonb -> 'registros') r
        where r ->> 'titulo' = 'INC LGP da Ana'));
select teste.ok('LGP13d sem nota privada, oculta ou excluída',
  current_setting('lgp.exp') not like '%SEGREDO-PRIVADO%' and current_setting('lgp.exp') not like '%NOTA-OCULTA%'
  and current_setting('lgp.exp') not like '%NOTA-EXCLUIDA%');
select teste.ok('LGP13e sem o atendente: nem nome, nem id, nem autor',
  current_setting('lgp.exp') not like '%Zeca%' and current_setting('lgp.exp') not like '%' || :'ag' || '%'
  and current_setting('lgp.exp') not like '%autor_id%' and current_setting('lgp.exp') not like '%responsavel%');
select teste.ok('LGP13f acessos de terceiros sem o leitor; os próprios não entram',
  (select jsonb_array_length(e -> 'acessos_de_terceiros') = 1
          and e -> 'acessos_de_terceiros' -> 0 = jsonb_build_object('recurso', 'perfil_completo',
                                                                    'acessado_em', e -> 'acessos_de_terceiros' -> 0 -> 'acessado_em')
     from (select current_setting('lgp.exp')::jsonb e) x));
select teste.ok('LGP13g pedidos do titular com a resposta',
  (select bool_or(p ->> 'resposta' = 'Nome corrigido no cadastro.')
     from jsonb_array_elements(current_setting('lgp.exp')::jsonb -> 'pedidos') p));
select teste.ok('LGP13h registro anonimizado não volta na exportação',
  current_setting('lgp.exp') not like '%Titulo secreto%');
select teste.como(:'ana'); set role authenticated;
select public.exportar_meus_dados() is not null;
select public.exportar_meus_dados() is not null;
select teste.erro('LGP13i quarta exportação em 24 horas é recusada (vale pela Data API)',
  $q$select public.exportar_meus_dados()$q$, '54000');
reset role;
select teste.ok('LGP13j cada exportação deixa um acesso e uma linha ACAO',
  (select count(*) from public.acessos_dado_pessoal where leitor_id = :'ana' and titular_id = :'ana'
     and recurso = 'direito_titular' and referencia = 'exportacao') = 3
  and (select count(*) from public.auditoria where acao = 'lgpd.exportar' and registro_id = :'ana') = 3
  and (select bool_and(depois ? 'registros' and depois::text not like '%Ana LGP%') from public.auditoria
        where acao = 'lgpd.exportar' and registro_id = :'ana'));
select teste.como(:'bia'); set role authenticated;
select teste.ok('LGP13k o limite é por titular',
  public.exportar_meus_dados() -> 'perfil' ->> 'id' = :'bia');
reset role;

-- Daqui em diante, sem sessão: o job roda como sistema.
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- Pendências externas (CT-L16, RF-L07)
-- ---------------------------------------------------------------------
select set_config('lgp.pend', (select string_agg(id::text, ',') from privado.reservar_pendencias_lgpd(500, 60)), false);
select teste.ok('LGP14a reserva devolve as abertas e não as entrega de novo dentro da reserva',
  current_setting('lgp.pend') <> ''
  and not exists (select 1 from privado.reservar_pendencias_lgpd(500, 60)));
select set_config('lgp.p_auth', (select id::text from public.pendencias_lgpd_externas
                                   where tipo = 'auth_anonimizar' and alvo = :'saulo'), false);
-- Chamada guardada antes da conferência: o Postgres não garante a ordem
-- dentro de uma expressão (AGENTS.md).
select set_config('lgp.c1', privado.concluir_pendencia_lgpd(current_setting('lgp.p_auth')::bigint, 'falha', 'erro de rede')::text, false);
select teste.ok('LGP14b falha conta tentativa, guarda o erro e solta a reserva',
  current_setting('lgp.c1')::boolean
  and (select tentativas = 1 and ultimo_erro = 'erro de rede' and reservada_ate is null and concluida_em is null
         from public.pendencias_lgpd_externas where id = current_setting('lgp.p_auth')::bigint));
select set_config('lgp.c2', privado.concluir_pendencia_lgpd(current_setting('lgp.p_auth')::bigint, 'sem_adaptador')::text, false);
select teste.ok('LGP14c sem adaptador não gasta tentativa',
  current_setting('lgp.c2')::boolean
  and (select tentativas = 1 and concluida_em is null from public.pendencias_lgpd_externas
        where id = current_setting('lgp.p_auth')::bigint));
select set_config('lgp.c3', privado.concluir_pendencia_lgpd(current_setting('lgp.p_auth')::bigint, 'ok')::text, false);
select set_config('lgp.c4', privado.concluir_pendencia_lgpd(current_setting('lgp.p_auth')::bigint, 'ok')::text, false);
select teste.ok('LGP14d concluída uma vez; a segunda não muda nada',
  current_setting('lgp.c3')::boolean and not current_setting('lgp.c4')::boolean
  and (select concluida_em is not null from public.pendencias_lgpd_externas where id = current_setting('lgp.p_auth')::bigint));
select teste.erro('LGP14e resultado fora da lista',
  format($q$select privado.concluir_pendencia_lgpd(%s, 'talvez')$q$, current_setting('lgp.p_auth')), '22023');

-- ---------------------------------------------------------------------
-- Retenção por categoria, em lote e com limite (CT-L16, RF-L05)
-- ---------------------------------------------------------------------
insert into public.eventos_limite (chave, criado_em) values
 ('lgp:velho1', now() - interval '2 days'), ('lgp:velho2', now() - interval '3 days'), ('lgp:novo', now());
insert into public.notificacoes_app (destinatario_id, titulo, criado_em) values
 (:'ana', 'Aviso velho LGP', now() - interval '200 days'), (:'ana', 'Aviso novo LGP', now() - interval '10 days');
insert into public.execucoes_job (nome, inicio_em, fim_em, resultado, gatilho) values
 ('lgp_teste', now() - interval '40 days', now() - interval '40 days', 'ok', 'manual'),
 ('lgp_teste', now() - interval '5 days', now() - interval '5 days', 'ok', 'manual');
insert into public.solicitacoes_titular (titular_id, tipo, estado, prazo_em, atendida_em, criado_em, resposta) values
 (:'bia', 'acesso', 'atendida', now() - interval '6 years', now() - interval '6 years', now() - interval '6 years', 'Pedido antigo LGP'),
 (:'bia', 'informacao', 'recebida', now() - interval '6 years', null, now() - interval '6 years', 'Pedido aberto antigo LGP');
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, criado_em, despachado_em)
select :inc_bia, 'nota_publica', 'publica', r, now() - interval '3 years', d
  from (values ('Evento despachado LGP', now() - interval '3 years'), ('Evento pendente LGP', null::timestamptz)) v (r, d);
select set_config('lgp.acao_antes', (select count(*)::text from public.auditoria where acao = 'retencao.executar'), false);
select set_config('lgp.r1', privado.executar_retencao(now(), 1, 0, 0)::text, false);
select teste.ok('LGP15a lote de 1: apaga um por tabela e informa o que restou',
  (current_setting('lgp.r1')::jsonb ->> 'eventos_limite')::integer = 1
  and (current_setting('lgp.r1')::jsonb ->> 'restantes')::integer >= 1
  and (select count(*) from public.eventos_limite where chave like 'lgp:velho%') = 1);
select teste.ok('LGP15b limite zero não anonimiza registro nem titular',
  (current_setting('lgp.r1')::jsonb ->> 'registros_anonimizados')::integer = 0
  and (current_setting('lgp.r1')::jsonb ->> 'titulares_anonimizados')::integer = 0);
select set_config('lgp.r2', privado.executar_retencao(now(), 5000, 0, 0)::text, false);
select teste.ok('LGP15c só o vencido sai: eventos de limite, avisos e execuções',
  not exists (select 1 from public.eventos_limite where chave like 'lgp:velho%')
  and exists (select 1 from public.eventos_limite where chave = 'lgp:novo')
  and not exists (select 1 from public.notificacoes_app where titulo = 'Aviso velho LGP')
  and exists (select 1 from public.notificacoes_app where titulo = 'Aviso novo LGP')
  and (select count(*) from public.execucoes_job where nome = 'lgp_teste') = 1);
select teste.ok('LGP15d pedido do titular: sai o atendido vencido, fica o aberto',
  not exists (select 1 from public.solicitacoes_titular where resposta = 'Pedido antigo LGP')
  and exists (select 1 from public.solicitacoes_titular where resposta = 'Pedido aberto antigo LGP'));
select teste.ok('LGP15e evento sai só depois de despachado',
  not exists (select 1 from public.eventos_atividade where resumo = 'Evento despachado LGP')
  and exists (select 1 from public.eventos_atividade where resumo = 'Evento pendente LGP'));
select teste.ok('LGP15f cada execução grava uma linha ACAO de sistema com as contagens',
  (select count(*) from public.auditoria where acao = 'retencao.executar')
    = current_setting('lgp.acao_antes')::bigint + 2
  and (select ator_tipo = 'sistema' and depois ? 'restantes' and depois ? 'auditoria_particoes_vencidas'
         from public.auditoria where acao = 'retencao.executar' order by id desc limit 1));

-- Registros e perfis vencidos: o relógio anda cinco anos e um dia.
update public.perfis set ativo = false, desativado_em = now() where id in (:'velho', :'velho2');
select set_config('lgp.futuro', (now() + interval '5 years 1 day')::text, false);
select set_config('lgp.aud_total', (select count(*)::text from public.auditoria), false);
select set_config('lgp.r3', privado.executar_retencao(current_setting('lgp.futuro')::timestamptz, 5000, 1000, 500)::text, false);
select teste.ok('LGP16a registro fechado vencido é anonimizado; o ligado a PRB aberto é adiado',
  (select anonimizado_em is not null and titulo = 'Registro anonimizado' from public.tarefas where id = :inc_venc)
  and (select anonimizado_em is null from public.tarefas where id = :inc_lig)
  and (current_setting('lgp.r3')::jsonb ->> 'registros_adiados')::integer >= 1);
select teste.ok('LGP16b registro aberto não é tocado',
  (select anonimizado_em is null and titulo = 'INC LGP aberto' from public.tarefas where id = :inc_aberto));
select teste.ok('LGP16c perfil inativo vencido é anonimizado pela retenção',
  (select anonimizado_em is not null and nome = privado.pseudonimo(:'velho') from public.perfis where id = :'velho')
  and exists (select 1 from public.auditoria where acao = 'lgpd.anonimizar_titular' and registro_id = :'velho'
                 and depois ->> 'origem' = 'retencao' and ator_tipo = 'sistema'));
select teste.ok('LGP16d perfil inativo com registro aberto é adiado',
  (select anonimizado_em is null and nome = 'Velho Dois LGP' from public.perfis where id = :'velho2')
  and (current_setting('lgp.r3')::jsonb ->> 'titulares_adiados')::integer >= 1);
select teste.ok('LGP16e auditoria e acessos só sinalizados: nada apagado da trilha',
  (select count(*) from public.auditoria) > current_setting('lgp.aud_total')::bigint
  and jsonb_typeof(current_setting('lgp.r3')::jsonb -> 'auditoria_particoes_vencidas') = 'array'
  and (current_setting('lgp.r3')::jsonb ->> 'acessos_dado_pessoal_vencidos')::integer >= 0);
select set_config('lgp.r4', privado.executar_retencao(current_setting('lgp.futuro')::timestamptz, 5000, 1000, 500)::text, false);
select teste.ok('LGP16f idempotente: a segunda execução não anonimiza de novo',
  (current_setting('lgp.r4')::jsonb ->> 'registros_anonimizados')::integer = 0
  and (current_setting('lgp.r4')::jsonb ->> 'titulares_anonimizados')::integer = 0);
