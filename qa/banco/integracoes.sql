-- =====================================================================
-- Spec 0006: API REST pública e webhooks de entrada no banco (INT01 em
-- diante). Migração 20261206140000. Roda depois de sla.sql, só no modo de
-- migrações e só se a migração existe. Cada "requisição" é uma transação
-- como feedsm_integracao: autentica (grava a origem e a prova) e age.
-- Fixtures próprias, com ids e e-mails .invalid que os outros arquivos
-- não usam. Chaves e tokens são valores fictícios da própria bateria.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm     'd1000000-0000-0000-0000-000000000001'
\set sol     'd1000000-0000-0000-0000-000000000002'
\set inativo 'd1000000-0000-0000-0000-000000000003'
\set padrao  'd1000000-0000-0000-0000-000000000004'
\set agente  'd1000000-0000-0000-0000-000000000005'

reset role;
select set_config('request.jwt.claims', '', false);
insert into auth.users (id, email) values
 (:'adm', 'adm.int@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'sol.int@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'inativo', 'inativo.int@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'padrao', 'noc.int@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'agente', 'agente.int@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email) select id, split_part(email, '@', 1), email from auth.users
 where id in (:'adm', :'sol', :'inativo', :'padrao', :'agente');
update public.perfis set ativo = false where id = :'inativo';
insert into public.papeis_usuario (usuario_id, papel) values (:'adm', 'administrador'), (:'agente', 'agente');
insert into public.grupos (nome) values ('Integra A'), ('Integra B');
select set_config('int.ga', (select id::text from public.grupos where nome = 'Integra A'), false);
select set_config('int.gb', (select id::text from public.grupos where nome = 'Integra B'), false);
insert into public.membros_grupo (grupo_id, usuario_id) values (current_setting('int.ga')::bigint, :'agente');

insert into public.origens_integracao (nome, tipo, modo_autenticacao, identificador_publico, prefixo, hash_chave, escopos,
  equivalente_agente, responsavel_id, solicitante_padrao_id, grupo_padrao_id, estado, ips_permitidos, auto_resolver,
  exige_idempotencia) values
 ('INT api A', 'api_rest', 'chave_api', null, 'INTA0001', sha256('fsm_teste_INTA0001_segredoA'::bytea),
  '{incidentes:ler,incidentes:escrever,notas_publicas:escrever,registros:status}', false, :'adm', null,
  current_setting('int.ga')::bigint, 'ativa', null, false, true),
 ('INT api B', 'api_rest', 'chave_api', null, 'INTA0002', sha256('fsm_teste_INTA0002_segredoB'::bytea),
  '{incidentes:ler,incidentes:escrever}', false, :'adm', null, current_setting('int.gb')::bigint, 'ativa', null, false, true),
 ('INT api priv', 'api_rest', 'chave_api', null, 'INTA0003', sha256('fsm_teste_INTA0003_segredoC'::bytea),
  '{incidentes:ler,notas_privadas:escrever}', true, :'adm', null, current_setting('int.ga')::bigint, 'ativa', null, false, true),
 ('INT api suspensa', 'api_rest', 'chave_api', null, 'INTA0004', sha256('fsm_teste_INTA0004_segredoD'::bytea),
  '{incidentes:ler}', false, :'adm', null, null, 'suspensa', null, false, true),
 ('INT api ip', 'api_rest', 'chave_api', null, 'INTA0005', sha256('fsm_teste_INTA0005_segredoE'::bytea),
  '{incidentes:ler}', false, :'adm', null, null, 'ativa', '{10.0.0.0/8}', false, true),
 ('INT alertmanager', 'alertmanager', 'token_cabecalho', 'whk_IntegraTeste01', 'INTW0001', sha256('token-webhook-1'::bytea),
  '{incidentes:escrever}', false, :'adm', :'padrao', current_setting('int.ga')::bigint, 'ativa', null, true, false),
 ('INT generico', 'webhook_generico', 'token_cabecalho', 'whk_IntegraTeste02', 'INTW0002', sha256('token-webhook-2'::bytea),
  '{incidentes:escrever}', false, :'adm', :'padrao', current_setting('int.gb')::bigint, 'ativa', null, false, false);
insert into public.grupos_origem_integracao (origem_id, grupo_id)
select o.id, case when o.nome in ('INT api B', 'INT generico') then current_setting('int.gb')::bigint
                  else current_setting('int.ga')::bigint end
  from public.origens_integracao o where o.nome like 'INT %';
select set_config('int.oa', (select id::text from public.origens_integracao where nome = 'INT api A'), false);
select set_config('int.owh', (select id::text from public.origens_integracao where nome = 'INT alertmanager'), false);

set role feedsm_integracao;

-- ---------------------------------------------------------------------
-- Autenticação por tipo (RF-I02, RF-I12, REV-008)
-- ---------------------------------------------------------------------
begin;
select teste.ok('INT01 chave de API certa autentica e a configuração traz os escopos',
  public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0001_segredoA', '203.0.113.9') = current_setting('int.oa')::bigint
  and (public.integracao_configuracao() -> 'escopos') ? 'incidentes:escrever'
  and public.integracao_configuracao() ->> 'tipo' = 'api_rest');
commit;
begin;
select teste.ok('INT02 token de webhook não autentica na API (token cruzado)',
  public.integracao_autenticar_api('INTW0001', 'token-webhook-1', null) is null
  and public.integracao_configuracao() is null);
commit;
begin;
select teste.ok('INT03 chave de API e token de outra origem não autenticam no webhook',
  public.integracao_autenticar_webhook('whk_IntegraTeste01', 'fsm_teste_INTA0001_segredoA', null) is null
  and public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-2', null) is null
  and public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-1', null) = current_setting('int.owh')::bigint);
commit;
begin;
select teste.ok('INT04 origem suspensa com a chave certa: nulo, nada lido',
  public.integracao_autenticar_api('INTA0004', 'fsm_teste_INTA0004_segredoD', null) is null
  and (select count(*) from public.tarefas) = 0);
commit;
begin;
select teste.ok('INT05 IP fora da lista e IP ausente recusados; dentro aceito',
  public.integracao_autenticar_api('INTA0005', 'fsm_teste_INTA0005_segredoE', '203.0.113.9') is null
  and public.integracao_autenticar_api('INTA0005', 'fsm_teste_INTA0005_segredoE', null) is null
  and public.integracao_autenticar_api('INTA0005', 'fsm_teste_INTA0005_segredoE', '10.1.2.3') is not null); -- scan-secrets:allow (IP fictício)
commit;
begin;
select teste.ok('INT06 chave de outra origem com o prefixo desta: nulo',
  public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0002_segredoB', null) is null);
commit;
begin;
select teste.origem(current_setting('int.oa'), 'fsm_teste_INTA0002_segredoB');
select teste.ok('INT07 prova de outra origem gravada à mão não vale (REV-008)', public.integracao_configuracao() is null);
commit;

-- ---------------------------------------------------------------------
-- API: criar, ler, notas, status (RF-I04 a RF-I09, REV-016)
-- ---------------------------------------------------------------------
begin;
select public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0001_segredoA', null);
select set_config('int.inc1', public.integracao_criar_incidente(jsonb_build_object(
  'titulo', 'INT lentidão no ERP', 'descricao', 'Mais de 20 s', 'solicitante_email', 'SOL.int@exemplo.invalid', -- scan-secrets:allow (fixture fictícia)
  'impacto', 'medio', 'urgencia', 'alta', 'grupo', 'Integra B', 'servico_afetado', 'ERP',
  'referencia_externa', 'ERP-88231')) ->> 'numero', false);
select teste.ok('INT08 cria INC P2, novo, canal api, no grupo padrão (o pedido não é alcançado) e lê de volta',
  (public.integracao_ler_incidente(current_setting('int.inc1')) @> jsonb_build_object(
     'estado', 'novo', 'prioridade', 'P2', 'canal_abertura', 'api', 'grupo', 'Integra A', 'impacto', 'medio')));
select teste.ok('INT09 solicitante inativo: erro no campo e nada criado',
  public.integracao_criar_incidente(jsonb_build_object('titulo', 'INT inativo', 'solicitante_email', 'inativo.int@exemplo.invalid')) -- scan-secrets:allow (fixture fictícia)
    = '{"erro": "solicitante_desconhecido"}'::jsonb
  and (select count(*) from public.tarefas where titulo = 'INT inativo') = 0);
select teste.ok('INT10 sem impacto e urgência: medio e media, P3',
  public.integracao_criar_incidente(jsonb_build_object('titulo', 'INT sem impacto', 'solicitante_email', 'sol.int@exemplo.invalid')) -- scan-secrets:allow (fixture fictícia)
    @> '{"prioridade": "P3", "impacto": "medio", "urgencia": "media"}'::jsonb);
select teste.ok('INT11 nota pública pela API com o escopo',
  public.integracao_adicionar_nota(current_setting('int.inc1'), 'Fornecedor confirmou a janela', false) @> '{"visibilidade": "publica"}'::jsonb);
select teste.erro('INT12 nota privada sem notas_privadas:escrever: a política recusa',
  format($q$select public.integracao_adicionar_nota(%L, 'x', true)$q$, current_setting('int.inc1')));
select teste.ok('INT13 status com registros:status',
  (select count(*) from public.integracao_status_registro(current_setting('int.inc1'))) = 1);
commit;
reset role;
select teste.ok('INT14 INC da API com a origem, o solicitante e a nota de abertura com serviço e referência',
  (select count(*) from public.tarefas t join public.notas_privadas n on n.tarefa_id = t.id
    where t.numero = current_setting('int.inc1') and t.origem_integracao_id = current_setting('int.oa')::bigint
      and t.solicitante_id = :'sol' and n.origem = 'sistema' and n.corpo like '%ERP-88231%' and n.corpo like '%ERP%') = 1);
insert into public.notas_privadas (tarefa_id, autor_id, corpo)
select id, :'agente', 'Nota privada INT do agente' from public.tarefas where numero = current_setting('int.inc1');
set role feedsm_integracao;
begin;
select public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0001_segredoA', null);
select teste.ok('INT15 listar notas sem notas_privadas:ler: só as públicas, sem sinal das privadas',
  (select jsonb_agg(x ->> 'visibilidade') from jsonb_array_elements(public.integracao_listar_notas(current_setting('int.inc1'), 50)) x)
    = '["publica"]'::jsonb);
commit;
begin;
select public.integracao_autenticar_api('INTA0002', 'fsm_teste_INTA0002_segredoB', null);
select teste.ok('INT16 registro de outra origem fora dos grupos: leitura, notas e nota nova dão nulo (REV-016)',
  public.integracao_ler_incidente(current_setting('int.inc1')) is null
  and public.integracao_listar_notas(current_setting('int.inc1'), 10) is null
  and public.integracao_adicionar_nota(current_setting('int.inc1'), 'injetada', false) is null
  and (select count(*) from public.tarefas where numero = current_setting('int.inc1')) = 0);
commit;
begin;
select public.integracao_autenticar_api('INTA0003', 'fsm_teste_INTA0003_segredoC', null);
select teste.ok('INT17 nota privada com escrever e sem ler grava (sem returning) e não aparece na listagem',
  public.integracao_adicionar_nota(current_setting('int.inc1'), 'Privada pela API', true) @> '{"visibilidade": "privada"}'::jsonb
  and not exists (select 1 from jsonb_array_elements(public.integracao_listar_notas(current_setting('int.inc1'), 50)) x
                   where x ->> 'visibilidade' = 'privada'));
commit;

-- ---------------------------------------------------------------------
-- Idempotência (RF-I05)
-- ---------------------------------------------------------------------
begin;
select public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0001_segredoA', null);
select teste.ok('INT18 chave nova, depois em andamento na mesma transação',
  public.integracao_idempotencia_iniciar('erp-1', sha256('corpo-1'::bytea)) = '{"estado": "nova"}'::jsonb
  and public.integracao_idempotencia_iniciar('erp-1', sha256('corpo-1'::bytea)) = '{"estado": "em_andamento"}'::jsonb);
select public.integracao_idempotencia_concluir('erp-1', 201, '{"numero": "INC9999999"}');
commit;
begin;
select public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0001_segredoA', null);
select teste.ok('INT19 replay com o mesmo corpo devolve a resposta guardada; outro corpo é conflito',
  public.integracao_idempotencia_iniciar('erp-1', sha256('corpo-1'::bytea))
    = '{"estado": "concluida", "status": 201, "corpo": {"numero": "INC9999999"}}'::jsonb
  and public.integracao_idempotencia_iniciar('erp-1', sha256('corpo-2'::bytea)) = '{"estado": "conflito"}'::jsonb);
commit;
begin;
select public.integracao_autenticar_api('INTA0002', 'fsm_teste_INTA0002_segredoB', null);
select teste.ok('INT20 a mesma chave em outra origem é nova (escopo por origem)',
  public.integracao_idempotencia_iniciar('erp-1', sha256('corpo-1'::bytea)) = '{"estado": "nova"}'::jsonb);
commit;

-- ---------------------------------------------------------------------
-- Webhook: entrega, deduplicação, correlação, auto-resolução (RF-I13 a RF-I19)
-- ---------------------------------------------------------------------
begin;
select public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-1', null);
select set_config('int.ent', (public.integracao_registrar_entrega('{"version": "4"}', 16, '203.0.113.9') ->> 'id'), false);
select public.integracao_concluir_entrega(current_setting('int.ent')::bigint, 'processada', null);
select teste.ok('INT21 entrega gravada e concluída na origem',
  (select estado = 'processada' and processada_em is not null from public.entregas_recebidas where id = current_setting('int.ent')::bigint));
commit;

\set alerta1 '{"status": "disparado", "chave_deduplicacao": "am:fp-int-1", "chave_correlacao": "am:grupo-int", "titulo": "[warning] Disco INT em srv-01", "descricao": "Disco a 91%", "impacto": "medio", "urgencia": "media", "grupo": "Integra A", "link_origem": "https://prometheus.exemplo.invalid/graph", "detalhes": {"host": "srv-01"}}'
\set alerta2 '{"status": "disparado", "chave_deduplicacao": "am:fp-int-2", "chave_correlacao": "am:grupo-int", "titulo": "[critical] Réplica INT atrasada", "impacto": "alto", "urgencia": "alta"}'

begin;
select public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-1', null);
select set_config('int.r1', public.integracao_processar_alerta(:'alerta1', current_setting('int.ent')::bigint)::text, false);
select teste.ok('INT22 primeiro disparo cria INC', current_setting('int.r1')::jsonb ->> 'acao' = 'criado');
commit;
select set_config('int.incw', current_setting('int.r1')::jsonb ->> 'numero', false);
begin;
select public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-1', null);
select count(*) from generate_series(1, 39) g
 where public.integracao_processar_alerta(:'alerta1', null) ->> 'acao' = 'deduplicado';
commit;
reset role;
select teste.ok('INT23 INC do alerta: monitoramento, P3, solicitante padrão, grupo pedido e nota de abertura com o link',
  (select count(*) from public.tarefas t join public.notas_privadas n on n.tarefa_id = t.id
    where t.numero = current_setting('int.incw') and t.canal_abertura = 'monitoramento' and t.prioridade = 'P3'
      and t.solicitante_id = :'padrao' and t.grupo_atribuido_id = current_setting('int.ga')::bigint
      and n.origem = 'sistema' and n.corpo like '%prometheus.exemplo.invalid%') = 1);
select teste.ok('INT24 replay de 39 entregas iguais: um INC, 40 ocorrências no evento e no INC, nenhuma nota a mais',
  (select count(*) from public.tarefas where titulo = '[warning] Disco INT em srv-01') = 1
  and (select ocorrencias from public.eventos_recebidos where chave_deduplicacao = 'am:fp-int-1') = 40
  and (select i.ocorrencias from public.incidentes i join public.tarefas t on t.id = i.id where t.numero = current_setting('int.incw')) = 40
  and (select count(*) from public.notas_privadas n join public.tarefas t on t.id = n.tarefa_id
        where t.numero = current_setting('int.incw')) = 1);
set role feedsm_integracao;
begin;
select public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-1', null);
select set_config('int.r2', public.integracao_processar_alerta(:'alerta2', null)::text, false);
select teste.ok('INT25 alerta com outra chave e a mesma correlação anexa ao INC e sobe para P1',
  current_setting('int.r2')::jsonb = jsonb_build_object('acao', 'correlacionado', 'numero', current_setting('int.incw'))
  and (select prioridade from public.tarefas where numero = current_setting('int.incw')) = 'P1',
  current_setting('int.r2') || ' ' || (select prioridade from public.tarefas where numero = current_setting('int.incw')));
select teste.ok('INT26 resolver o primeiro com o segundo disparado: parcial, INC aberto',
  public.integracao_processar_alerta('{"status": "resolvido", "chave_deduplicacao": "am:fp-int-1"}', null) ->> 'acao' = 'resolvido_parcial'
  and (select estado from public.tarefas where numero = current_setting('int.incw')) = 'novo');
select teste.ok('INT27 resolver o último sem ação humana: INC resolvido pela origem com a nota pública padrão',
  public.integracao_processar_alerta('{"status": "resolvido", "chave_deduplicacao": "am:fp-int-2"}', null) ->> 'acao' = 'auto_resolvido');
select teste.ok('INT28 resolvido repetido e resolvido sem disparo não fazem nada',
  public.integracao_processar_alerta('{"status": "resolvido", "chave_deduplicacao": "am:fp-int-2"}', null) ->> 'acao' = 'ignorado'
  and public.integracao_processar_alerta('{"status": "resolvido", "chave_deduplicacao": "am:fp-nunca"}', null) ->> 'acao' = 'ignorado');
commit;
reset role;
select teste.ok('INT29 auto-resolução gravou estado, código e nota pública do sistema',
  (select t.estado = 'resolvido' and i.codigo_resolucao = 'resolvido_pela_origem' and t.resolvido_em is not null
     from public.tarefas t join public.incidentes i on i.id = t.id where t.numero = current_setting('int.incw'))
  and (select count(*) from public.notas_publicas n join public.tarefas t on t.id = n.tarefa_id
        where t.numero = current_setting('int.incw') and n.origem = 'sistema' and n.corpo like 'Alerta normalizado na origem às %') = 1);
set role feedsm_integracao;
begin;
select public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-1', null);
select set_config('int.r3', public.integracao_processar_alerta(:'alerta1', null)::text, false);
select teste.ok('INT30 o mesmo alerta volta a disparar dentro da janela: reabre o INC (reincidência)',
  current_setting('int.r3')::jsonb = jsonb_build_object('acao', 'reaberto', 'numero', current_setting('int.incw'))
  and (select estado from public.tarefas where numero = current_setting('int.incw')) = 'em_atendimento',
  current_setting('int.r3') || ' ' || (select estado from public.tarefas where numero = current_setting('int.incw')));
commit;
reset role;
-- Pessoa age no INC (nota privada do agente): conta como intervenção (RN-575).
insert into public.notas_privadas (tarefa_id, autor_id, corpo)
select id, :'agente', 'Olhando o disco' from public.tarefas where numero = current_setting('int.incw');
set role feedsm_integracao;
begin;
select public.integracao_autenticar_webhook('whk_IntegraTeste01', 'token-webhook-1', null);
select teste.ok('INT31 com intervenção humana a resolução só deixa a nota privada e o INC segue aberto',
  public.integracao_houve_intervencao((select id from public.tarefas where numero = current_setting('int.incw')))
  and public.integracao_processar_alerta('{"status": "resolvido", "chave_deduplicacao": "am:fp-int-1"}', null) ->> 'acao'
      = 'resolvido_com_intervencao'
  and (select estado from public.tarefas where numero = current_setting('int.incw')) = 'em_atendimento');
select teste.ok('INT32 intervenção em INC que a origem não criou é nula (tratada como intervenção)',
  public.integracao_houve_intervencao((select id from public.tarefas where numero = current_setting('int.inc1'))) is null);
commit;
begin;
select public.integracao_autenticar_webhook('whk_IntegraTeste02', 'token-webhook-2', null);
select set_config('int.rg', public.integracao_processar_alerta(
  '{"status": "disparado", "chave_deduplicacao": "gen:int-1", "titulo": "INT genérico", "grupo": "Integra A"}', null)::text, false);
select teste.ok('INT33 origem genérica: canal webhook, grupo não alcançado cai no padrão; sem auto-resolução',
  (select canal_abertura = 'webhook' and grupo_atribuido_id = current_setting('int.gb')::bigint
     from public.tarefas where numero = current_setting('int.rg')::jsonb ->> 'numero')
  and public.integracao_processar_alerta('{"status": "resolvido", "chave_deduplicacao": "gen:int-1"}', null) ->> 'acao'
      = 'resolvido_com_intervencao');
select teste.ok('INT34 a origem genérica não vê eventos, entregas nem INC da outra origem',
  (select count(*) from public.eventos_recebidos where chave_deduplicacao like 'am:%') = 0
  and (select count(*) from public.entregas_recebidas where id = current_setting('int.ent')::bigint) = 0
  and (select count(*) from public.tarefas where numero = current_setting('int.incw')) = 0);
select teste.erro('INT35 entrega em nome de outra origem recusada',
  format($q$insert into public.entregas_recebidas (origem_id, corpo, tamanho_bytes) values (%s, '{}', 2)$q$, current_setting('int.owh')));
commit;

-- ---------------------------------------------------------------------
-- Criação de origem (RF-I21) e privilégios
-- ---------------------------------------------------------------------
reset role;
select teste.como(:'adm', 'aal2'); set role authenticated;
select set_config('int.nova', public.criar_origem_integracao('INT nova AM', 'alertmanager', 'INTW0009',
  sha256('token-novo-9'::bytea), 'whk_IntegraNova0009', '{incidentes:escrever}', false,
  array[current_setting('int.ga')::bigint], current_setting('int.ga')::bigint, :'padrao', 365, 'alertmanager',
  '{"iterar_em": "$.alerts[*]", "campos": {}}', true)::text, false);
select teste.erro('INT36 escopo sensível recusado na criação',
  format($q$select public.criar_origem_integracao('INT x', 'api_rest', 'INTA0099', sha256('k'::bytea), null,
    '{notas_privadas:ler}', false, null, null, null, 365, null, null, false)$q$), '22023');
select teste.erro('INT37 tipo grafana (HMAC) recusado nesta spec',
  $q$select public.criar_origem_integracao('INT y', 'grafana', 'INTA0098', sha256('k'::bytea), 'whk_IntegraNova0098',
    '{incidentes:escrever}', false, null, null, null, 365, null, null, false)$q$, '22023');
reset role;
select teste.ok('INT38 administrador cria a origem ativa com o hash, o grupo, o mapeamento e a validade',
  (select o.estado = 'ativa' and o.modo_autenticacao = 'token_cabecalho' and o.responsavel_id = :'adm'
          and o.hash_chave = sha256('token-novo-9'::bytea) and o.auto_resolver
          and o.validade_ate > now() + interval '364 days'
          and exists (select 1 from public.grupos_origem_integracao g where g.origem_id = o.id)
          and exists (select 1 from public.mapeamentos_integracao m where m.origem_id = o.id and m.predefinicao = 'alertmanager')
     from public.origens_integracao o where o.id = current_setting('int.nova')::bigint));
select teste.como(:'agente', 'aal2'); set role authenticated;
select teste.erro('INT39 agente não cria origem',
  $q$select public.criar_origem_integracao('INT z', 'api_rest', 'INTA0097', sha256('k'::bytea), null,
    '{incidentes:ler}', false, null, null, null, 365, null, null, false)$q$);
select teste.erro('INT40 usuário não chama as funções da integração',
  $q$select public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0001_segredoA', null)$q$);
reset role;
select set_config('request.jwt.claims', '', false);
set role feedsm_integracao;
begin;
select teste.ok('INT41 a origem criada autentica pelo webhook com o token devolvido',
  public.integracao_autenticar_webhook('whk_IntegraNova0009', 'token-novo-9', null) = current_setting('int.nova')::bigint);
commit;
-- A origem criada pela função (os argumentos que criarOrigemIntegracao manda
-- para webhook: escopo incidentes:escrever e solicitante padrão) recebe e
-- processa um alerta de verdade sob a RLS do papel.
begin;
select public.integracao_autenticar_webhook('whk_IntegraNova0009', 'token-novo-9', '203.0.113.9');
select set_config('int.ent9', (public.integracao_registrar_entrega('{"alerts": []}', 14, '203.0.113.9') ->> 'id'), true);
select set_config('int.r9', public.integracao_processar_alerta(
  '{"status": "disparado", "chave_deduplicacao": "nova-9", "titulo": "Disco cheio no db-9"}', current_setting('int.ent9')::bigint)::text, true);
select public.integracao_concluir_entrega(current_setting('int.ent9')::bigint, 'processada', null);
select teste.ok('INT44 a origem criada pela função grava a entrega e cria o INC do alerta',
  current_setting('int.r9')::jsonb ->> 'acao' = 'criado'
  and (current_setting('int.r9')::jsonb ->> 'numero') like 'INC%');
commit;
select teste.erro('INT42 o papel de integração não cria origem',
  $q$select public.criar_origem_integracao('INT w', 'api_rest', 'INTA0096', sha256('k'::bytea), null,
    '{incidentes:ler}', false, null, null, null, 365, null, null, false)$q$);
reset role;
select teste.ok('INT45 a autenticação genérica antiga não existe mais (migração 20261206150000)',
  to_regprocedure('public.integracao_autenticar(text, text)') is null
  and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                   where n.nspname = 'public' and p.proname = 'integracao_autenticar'));
select teste.ok('INT43 anon e authenticated sem execução nas funções novas da integração',
  not has_function_privilege('anon', 'public.integracao_processar_alerta(jsonb, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.integracao_criar_incidente(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.integracao_autenticar_webhook(text, text, inet)', 'execute')
  and not has_function_privilege('authenticated', 'privado.integracao_incidente_alcancado(text)', 'execute')
  and not has_function_privilege('anon', 'public.criar_origem_integracao(text, text, text, bytea, text, text[], boolean, bigint[], bigint, uuid, integer, text, jsonb, boolean)', 'execute'));

-- ---------------------------------------------------------------------
-- Entrega presa em 'processando' (migração 20261206160000)
-- ---------------------------------------------------------------------
reset role;
insert into public.entregas_recebidas (origem_id, corpo, tamanho_bytes, estado, tentativas, recebida_em, erro) values
  (current_setting('int.owh')::bigint, '{"p": "velha"}', 13, 'processando', 1, now() - interval '20 minutes', null),
  (current_setting('int.owh')::bigint, '{"p": "nova"}', 12, 'processando', 1, now() - interval '2 minutes', null),
  (current_setting('int.owh')::bigint, '{"p": "pendente"}', 16, 'pendente', 0, now() - interval '20 minutes', null);
select set_config('int.presas', privado.fechar_entregas_presas(900)::text, false);
select teste.ok('INT46 entrega em processando há 20 min vira erro com o motivo e a data, sem nova tentativa',
  current_setting('int.presas')::integer = 1
  and (select estado = 'erro' and erro like 'abandonada:%' and processada_em is not null and tentativas = 1
         from public.entregas_recebidas where corpo ->> 'p' = 'velha'));
select teste.ok('INT47 entrega recente em processando e entrega pendente ficam como estão',
  (select estado from public.entregas_recebidas where corpo ->> 'p' = 'nova') = 'processando'
  and (select estado from public.entregas_recebidas where corpo ->> 'p' = 'pendente') = 'pendente'
  and privado.fechar_entregas_presas(900) = 0);
select teste.erro('INT48 idade abaixo de 600 s é recusada (não fecha entrega em processamento)',
  $q$select privado.fechar_entregas_presas(60)$q$, '22023');
select teste.ok('INT49 nenhum papel de aplicação executa o fecho das entregas',
  not has_function_privilege('anon', 'privado.fechar_entregas_presas(integer, integer)', 'execute')
  and not has_function_privilege('authenticated', 'privado.fechar_entregas_presas(integer, integer)', 'execute')
  and not has_function_privilege('feedsm_integracao', 'privado.fechar_entregas_presas(integer, integer)', 'execute'));
