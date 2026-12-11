-- =====================================================================
-- Spec 0016: canal do Teams pelo despacho, recifragem da chave de dados e
-- avisos de conta pelos modelos (CAN01 em diante). Migrações
-- 20261216100000 a 20261216100300. Recebe tests/fixtures/canais-casos.json
-- (canais_casos), o mesmo arquivo do Vitest (CT-Y02). Fixtures próprias,
-- com o prefixo ca000000 nos UUIDs. Roda antes de configuracao.sql.
--
-- Prova 18 (provar-regressao.sh, CT-Y07) espera que, sem a migração
-- 20261216100300 (a guarda da fila do canal), falhem daqui só as CAN08.
-- Cada ataque da CAN08 desfaz o próprio efeito se passar (MUD13).
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'ca000000-0000-0000-0000-000000000001'
\set aud    'ca000000-0000-0000-0000-000000000002'
\set carlos 'ca000000-0000-0000-0000-000000000003'
\set coord  'ca000000-0000-0000-0000-000000000004'
\set sol    'ca000000-0000-0000-0000-000000000005'
\set inativo 'ca000000-0000-0000-0000-000000000006'
\set demo   'ca000000-0000-0000-0000-000000000007'
\set lote   'ca000000-0000-0000-0000-0000000000d0'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('can.casos', :'canais_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- CAN01: paridade com a porta TypeScript (CT-Y02)
-- ---------------------------------------------------------------------
select teste.ok('CAN01.m' || n || ' modelo: ' || (c ->> 'nome'),
  privado.modelo_invalido(c ->> 'codigo', c ->> 'canal', c ->> 'assunto', c ->> 'corpo') is not distinct from (c ->> 'motivo'))
  from jsonb_array_elements(current_setting('can.casos')::jsonb -> 'modelos') with ordinality x (c, n);
select teste.ok('CAN01.r' || n || ' renderização: ' || (c ->> 'nome'),
  privado.renderizar_modelo(c ->> 'texto', c -> 'valores') is not distinct from (c ->> 'esperado'))
  from jsonb_array_elements(current_setting('can.casos')::jsonb -> 'renderizacoes') with ordinality x (c, n);

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupos com e sem canal, registros
-- ---------------------------------------------------------------------
insert into public.lotes_demo (id, descricao) values (:'lote', 'Lote CAN');
insert into auth.users (id, email)
select u::uuid, 'can' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'carlos', :'coord', :'sol', :'inativo', :'demo']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa CAN ' || right(u, 2), 'can' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'coord', :'sol', :'inativo', :'demo']) u;
insert into public.perfis (id, nome, email)
values (:'carlos', 'Carlos CAN', 'can03@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
update public.perfis set ativo = false, desativado_em = now() where id = :'inativo';
update public.perfis set lote_demo_id = :'lote' where id = :'demo';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'carlos', 'agente'), (:'coord', 'agente'), (:'coord', 'coordenador');

insert into public.grupos (nome, canal_chat, canal_teams_url_cifrada, canal_teams_url_nonce, canal_teams_versao_chave,
                           canal_teams_url_final)
values ('Redes CAN', 'teams', decode(repeat('ab', 40), 'hex'), decode(repeat('01', 12), 'hex'), 1, 'abcd'),
       ('Inativo CAN', 'teams', decode(repeat('ac', 40), 'hex'), decode(repeat('02', 12), 'hex'), 1, 'abce'),
       ('Servidores CAN', 'teams', decode(repeat('ad', 40), 'hex'), decode(repeat('03', 12), 'hex'), 1, 'abcf');
insert into public.grupos (nome) values ('Sem canal CAN');
insert into public.grupos (nome, canal_chat, canal_teams_url_cifrada, canal_teams_url_nonce, canal_teams_versao_chave,
                           canal_teams_url_final, lote_demo_id)
values ('Demo CAN', 'teams', decode(repeat('ae', 40), 'hex'), decode(repeat('04', 12), 'hex'), 1, 'abcg', :'lote');
select set_config('can.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('redes', 'Redes CAN'), ('inativo', 'Inativo CAN'), ('serv', 'Servidores CAN'), ('sem', 'Sem canal CAN'),
               ('demo', 'Demo CAN')) x (k, n);
update public.grupos set canal_eventos = array['registro_criado', 'sla_violado', 'incidente_grave',
                                                'atribuido_sem_responsavel']
 where id in (current_setting('can.g_inativo')::bigint, current_setting('can.g_demo')::bigint);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
 (current_setting('can.g_redes')::bigint, :'coord', true), (current_setting('can.g_redes')::bigint, :'carlos', false),
 (current_setting('can.g_serv')::bigint, :'carlos', false);

begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, lote_demo_id)
select 'incidente', 'novo', x.titulo, 'P3', :'sol', current_setting('can.g_' || x.g)::bigint,
       case when x.g = 'demo' then :'lote'::uuid end
  from (values ('INC CAN redes', 'redes'), ('INC CAN grave', 'redes'), ('INC CAN sem canal', 'sem'),
               ('INC CAN inativo', 'inativo'), ('INC CAN demo', 'demo')) x (titulo, g);
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, responsavel_id)
select 'incidente', 'novo', x.titulo, 'P3', :'sol', current_setting('can.g_' || x.g)::bigint, :'carlos'
  from (values ('INC CAN Carlos 1', 'redes'), ('INC CAN Carlos 2', 'redes'), ('INC CAN Carlos 3', 'serv')) x (titulo, g);
insert into public.incidentes (id) select id from public.tarefas where titulo like 'INC CAN %';
update public.incidentes set incidente_grave = true where id = (select id from public.tarefas where titulo = 'INC CAN grave');
commit;
update public.grupos set ativo = false where id = current_setting('can.g_inativo')::bigint;
select set_config('can.t_' || x.k, (select id::text from public.tarefas where titulo = x.n), false)
  from (values ('redes', 'INC CAN redes'), ('grave', 'INC CAN grave'), ('sem', 'INC CAN sem canal'),
               ('inativo', 'INC CAN inativo'), ('demo', 'INC CAN demo')) x (k, n);

-- Um evento de atividade de um registro; devolve o id.
create function pg_temp.evento(p_tarefa text, p_tipo text) returns bigint language sql as $$
  insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo)
  values (current_setting('can.t_' || p_tarefa)::bigint, p_tipo,
          case when p_tipo = 'nota_privada' then 'interna' else 'publica' end, 'Evento CAN')
  returning id;
$$;

-- ---------------------------------------------------------------------
-- CAN02: eventos do canal pelas RPCs, por papel (RF-Y04)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'carlos', 'aal2');
select teste.erro('CAN02a agente não lê os eventos do canal',
  format($q$select public.ler_eventos_canal_grupo(%s)$q$, current_setting('can.g_redes')), '42501');
select teste.erro('CAN02b agente não grava os eventos do canal',
  format($q$select public.definir_eventos_canal_grupo(%s, array['sla_violado'], now())$q$, current_setting('can.g_redes')), '42501');
select teste.como(:'aud', 'aal2');
select teste.erro('CAN02c auditor não lê os eventos do canal',
  format($q$select public.ler_eventos_canal_grupo(%s)$q$, current_setting('can.g_redes')), '42501');
select set_config('request.jwt.claims', '', false);
select teste.erro('CAN02d sem sessão não lê',
  format($q$select public.ler_eventos_canal_grupo(%s)$q$, current_setting('can.g_redes')), '42501');
select teste.como(:'adm', 'aal2');
select set_config('can.l', public.ler_eventos_canal_grupo(current_setting('can.g_redes')::bigint)::text, false);
select teste.ok('CAN02e o administrador lê o canal, os eventos (vazios por padrão) e a lista permitida',
  (current_setting('can.l')::jsonb ->> 'canal_chat') = 'teams' and (current_setting('can.l')::jsonb ->> 'definido')::boolean
  and current_setting('can.l')::jsonb -> 'eventos' = '[]'::jsonb
  and jsonb_array_length(current_setting('can.l')::jsonb -> 'permitidos') = 5);
select teste.erro('CAN02f grupo sem o canal do Teams recusado',
  format($q$select public.definir_eventos_canal_grupo(%s, array['sla_violado'], %L)$q$, current_setting('can.g_sem'),
    (select atualizado_em::text from public.grupos where nome = 'Sem canal CAN')), '22023');
select teste.erro('CAN02g evento fora da lista recusado',
  format($q$select public.definir_eventos_canal_grupo(%s, array['nota_privada'], %L)$q$, current_setting('can.g_redes'),
    current_setting('can.l')::jsonb ->> 'atualizado_em'), '23514');
select teste.erro('CAN02h versão velha recusada',
  format($q$select public.definir_eventos_canal_grupo(%s, array['sla_violado'], now() - interval '1 day')$q$,
    current_setting('can.g_redes')), '40001');
select set_config('can.d', public.definir_eventos_canal_grupo(current_setting('can.g_redes')::bigint,
  array['sla_violado', 'registro_criado', 'sla_violado', 'incidente_grave'],
  (current_setting('can.l')::jsonb ->> 'atualizado_em')::timestamptz)::text, false);
select teste.ok('CAN02i grava sem repetição e em ordem',
  current_setting('can.d')::jsonb -> 'eventos' = '["incidente_grave", "registro_criado", "sla_violado"]'::jsonb);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CAN02j a gravação vira ACAO na trilha, sem a URL',
  exists (select 1 from public.auditoria where tabela = 'grupos' and registro_id = current_setting('can.g_redes')
            and operacao = 'ACAO' and acao = 'canal_eventos_definidos' and ator_id = :'adm')
  and not exists (select 1 from public.auditoria where tabela = 'grupos' and registro_id = current_setting('can.g_redes')
                    and (coalesce(depois, '{}') ? 'canal_teams_url_cifrada' or coalesce(antes, '{}') ? 'canal_teams_url_cifrada')));
select teste.ok('CAN02k a sessão não lê os eventos do canal direto da tabela',
  not has_column_privilege('authenticated', 'public.grupos', 'canal_eventos', 'select')
  and not has_column_privilege('anon', 'public.grupos', 'canal_eventos', 'select'));
select teste.ok('CAN02l a sessão não executa nenhuma função nova de privado',
  not has_function_privilege('authenticated', 'privado.destinos_de_canal(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.canal_teams_para_envio(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.dados_a_recifrar(integer, integer)', 'execute')
  and not has_function_privilege('authenticated', 'privado.regravar_dado_cifrado(text, text, text, bytea, bytea, bytea, integer)', 'execute')
  and not has_function_privilege('authenticated', 'privado.enfileirar_aviso_por_email(uuid[], text, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'privado.avisar_desativacao(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'privado.renderizar_modelo(text, jsonb)', 'execute')
  and not has_function_privilege('anon', 'privado.variaveis_da_familia(text)', 'execute')
  and not has_function_privilege('anon', 'public.ler_eventos_canal_grupo(bigint)', 'execute')
  and not has_function_privilege('anon', 'public.definir_eventos_canal_grupo(bigint, text[], timestamptz, uuid)', 'execute'));

-- ---------------------------------------------------------------------
-- CAN03: quem recebe o evento no canal, decidido no banco (RF-Y06)
-- ---------------------------------------------------------------------
-- Os eventos são criados antes, em comandos próprios: a função stable lê o
-- instantâneo do início do comando e não veria o insert do mesmo comando.
select set_config('can.e_redes_criado', pg_temp.evento('redes', 'criado')::text, false);
select set_config('can.e_redes_sla_alerta', pg_temp.evento('redes', 'sla_alerta')::text, false);
select set_config('can.e_redes_atribuido', pg_temp.evento('redes', 'atribuido')::text, false);
select set_config('can.e_redes_sla_violado', pg_temp.evento('redes', 'sla_violado')::text, false);
select set_config('can.e_grave_estado_alterado', pg_temp.evento('grave', 'estado_alterado')::text, false);
select set_config('can.e_grave_criado', pg_temp.evento('grave', 'criado')::text, false);
select set_config('can.e_grave_nota_privada', pg_temp.evento('grave', 'nota_privada')::text, false);
select set_config('can.e_sem_criado', pg_temp.evento('sem', 'criado')::text, false);
select set_config('can.e_inativo_criado', pg_temp.evento('inativo', 'criado')::text, false);
select set_config('can.e_demo_criado', pg_temp.evento('demo', 'criado')::text, false);
select teste.ok('CAN03a registro criado vai ao grupo com o evento ligado',
  privado.destinos_de_canal(current_setting('can.e_redes_criado')::bigint)
  = jsonb_build_array(jsonb_build_object('grupo_id', current_setting('can.g_redes')::bigint, 'eventos', '["registro_criado"]'::jsonb)));
select teste.ok('CAN03b evento desligado no grupo não sai',
  privado.destinos_de_canal(current_setting('can.e_redes_sla_alerta')::bigint) = '[]'::jsonb
  and privado.destinos_de_canal(current_setting('can.e_redes_atribuido')::bigint) = '[]'::jsonb);
select teste.ok('CAN03c SLA violado',
  privado.destinos_de_canal(current_setting('can.e_redes_sla_violado')::bigint) -> 0 -> 'eventos' = '["sla_violado"]'::jsonb);
select teste.ok('CAN03d incidente grave: estado alterado e criado (dois eventos do canal, uma linha só)',
  privado.destinos_de_canal(current_setting('can.e_grave_estado_alterado')::bigint) -> 0 -> 'eventos' = '["incidente_grave"]'::jsonb
  and privado.destinos_de_canal(current_setting('can.e_grave_criado')::bigint)
      = jsonb_build_array(jsonb_build_object('grupo_id', current_setting('can.g_redes')::bigint,
                                             'eventos', '["incidente_grave", "registro_criado"]'::jsonb)));
select teste.ok('CAN03e nota privada nunca vai ao canal',
  privado.destinos_de_canal(current_setting('can.e_grave_nota_privada')::bigint) = '[]'::jsonb);
select teste.ok('CAN03f grupo sem canal, grupo inativo e registro do lote de demonstração não saem',
  privado.destinos_de_canal(current_setting('can.e_sem_criado')::bigint) = '[]'::jsonb
  and privado.destinos_de_canal(current_setting('can.e_inativo_criado')::bigint) = '[]'::jsonb
  and privado.destinos_de_canal(current_setting('can.e_demo_criado')::bigint) = '[]'::jsonb
  and privado.destinos_de_canal(-1) = '[]'::jsonb);
update public.grupos set canal_eventos = array['atribuido_sem_responsavel'] where id = current_setting('can.g_serv')::bigint;
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id)
values ('incidente', 'novo', 'INC CAN fila', 'P3', :'sol', current_setting('can.g_serv')::bigint);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'INC CAN fila';
commit;
select set_config('can.t_fila', (select id::text from public.tarefas where titulo = 'INC CAN fila'), false);
select set_config('can.e_fila_atribuido', pg_temp.evento('fila', 'atribuido')::text, false);
select teste.ok('CAN03g atribuído sem responsável vai ao canal',
  privado.destinos_de_canal(current_setting('can.e_fila_atribuido')::bigint) -> 0 -> 'eventos' = '["atribuido_sem_responsavel"]'::jsonb);
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo)
select id, 'atribuido', 'publica', 'Evento CAN' from public.tarefas where titulo = 'INC CAN Carlos 3';
select teste.ok('CAN03h registro com responsável não é "atribuído sem responsável"',
  privado.destinos_de_canal((select max(e.id) from public.eventos_atividade e join public.tarefas t on t.id = e.tarefa_id
                              where t.titulo = 'INC CAN Carlos 3')) = '[]'::jsonb);

-- ---------------------------------------------------------------------
-- CAN04: o canal no envio (RF-Y07)
-- ---------------------------------------------------------------------
select teste.ok('CAN04a grupo com o canal devolve o texto cifrado e o nonce em hex',
  privado.canal_teams_para_envio(current_setting('can.g_redes')::bigint)
  = jsonb_build_object('cifrado', repeat('ab', 40), 'nonce', repeat('01', 12)));
select teste.ok('CAN04b grupo sem canal, inativo, do lote ou inexistente devolve nulo',
  privado.canal_teams_para_envio(current_setting('can.g_sem')::bigint) is null
  and privado.canal_teams_para_envio(current_setting('can.g_inativo')::bigint) is null
  and privado.canal_teams_para_envio(current_setting('can.g_demo')::bigint) is null
  and privado.canal_teams_para_envio(-1) is null);

-- ---------------------------------------------------------------------
-- CAN05: recifragem das respostas sensíveis (RF-Y03, PEND-103)
-- ---------------------------------------------------------------------
select set_config('can.item', coalesce((select min(id)::text from public.itens_requisicao), ''), false);
select teste.ok('CAN05a há um item de requisição do ensaio para a fixture', current_setting('can.item') <> '');
insert into public.respostas_sensiveis (item_requisicao_id, nome_tecnico, valor_cifrado, nonce, versao_chave)
values (current_setting('can.item')::bigint, 'documento_can', decode(repeat('aa', 30), 'hex'), decode(repeat('05', 12), 'hex'), 1);
select set_config('can.chave', current_setting('can.item') || ':documento_can', false);
select teste.ok('CAN05b a lista traz o que está abaixo da versão atual, com a chave composta',
  exists (select 1 from privado.dados_a_recifrar(2, 50) s
           where s ->> 'chave' = current_setting('can.chave') and s ->> 'tabela' = 'respostas_sensiveis'
             and s ->> 'coluna' = 'valor_cifrado' and s ->> 'cifrado' = repeat('aa', 30) and s ->> 'nonce' = repeat('05', 12)
             and (s ->> 'versao')::integer = 1)
  and not exists (select 1 from privado.dados_a_recifrar(1, 50) s where s ->> 'chave' = current_setting('can.chave')));
select teste.ok('CAN05c o lote é limitado',
  (select count(*) from privado.dados_a_recifrar(2, 0)) <= 1
  and (select count(*) from privado.dados_a_recifrar(2, 100000)) <= 500);
select teste.ok('CAN05d nonce antigo diferente não grava (troca no caminho)',
  not privado.regravar_dado_cifrado('respostas_sensiveis', 'valor_cifrado', current_setting('can.chave'),
        decode(repeat('09', 12), 'hex'), decode(repeat('bb', 30), 'hex'), decode(repeat('06', 12), 'hex'), 2));
select set_config('can.regravou', privado.regravar_dado_cifrado('respostas_sensiveis', 'valor_cifrado', current_setting('can.chave'),
    decode(repeat('05', 12), 'hex'), decode(repeat('bb', 30), 'hex'), decode(repeat('06', 12), 'hex'), 2)::text, false);
select teste.ok('CAN05e com o nonce antigo certo grava a versão nova',
  current_setting('can.regravou')::boolean
  and (select versao_chave = 2 and valor_cifrado = decode(repeat('bb', 30), 'hex') and nonce = decode(repeat('06', 12), 'hex')
         from public.respostas_sensiveis
        where item_requisicao_id = current_setting('can.item')::bigint and nome_tecnico = 'documento_can')
  and not exists (select 1 from privado.dados_a_recifrar(2, 500) s where s ->> 'chave' = current_setting('can.chave')));
select teste.erro('CAN05f coluna fora da lista fechada recusada',
  $q$select privado.regravar_dado_cifrado('perfis', 'email', '1:x', decode(repeat('05', 12), 'hex'),
    decode(repeat('bb', 30), 'hex'), decode(repeat('06', 12), 'hex'), 2)$q$, '22023');
select teste.erro('CAN05g chave fora do formato recusada',
  $q$select privado.regravar_dado_cifrado('respostas_sensiveis', 'valor_cifrado', '1:x:y', decode(repeat('05', 12), 'hex'),
    decode(repeat('bb', 30), 'hex'), decode(repeat('06', 12), 'hex'), 2)$q$, '22023');
select teste.erro('CAN05h nonce novo fora de 12 bytes e versão zero recusados',
  $q$select privado.regravar_dado_cifrado('respostas_sensiveis', 'valor_cifrado', '1:x', decode(repeat('05', 12), 'hex'),
    decode(repeat('bb', 30), 'hex'), decode(repeat('06', 11), 'hex'), 2)$q$, '22023');
select teste.erro('CAN05i versão zero recusada',
  $q$select privado.regravar_dado_cifrado('respostas_sensiveis', 'valor_cifrado', '1:x', decode(repeat('05', 12), 'hex'),
    decode(repeat('bb', 30), 'hex'), decode(repeat('06', 12), 'hex'), 0)$q$, '22023');
delete from public.respostas_sensiveis where item_requisicao_id = current_setting('can.item')::bigint and nome_tecnico = 'documento_can';

-- ---------------------------------------------------------------------
-- CAN06: avisos por e-mail pelo modelo (RF-Y11, PEND-061)
-- ---------------------------------------------------------------------
select privado.avisar_pessoas(array[:'adm', :'aud', :'inativo', :'demo']::uuid[], 'Título CAN', 'Texto CAN {{aviso.titulo}}');
select teste.ok('CAN06a e-mail conta.aviso a quem está ativo, fora do lote, com o modelo de fábrica',
  (select count(*) from public.fila_envios where tipo_evento = 'conta.aviso' and assunto = 'Título CAN'
      and destinatario_id in (:'adm', :'aud')) = 2
  and (select corpo from public.fila_envios where tipo_evento = 'conta.aviso' and assunto = 'Título CAN'
        and destinatario_id = :'adm') = E'Texto CAN {{aviso.titulo}}\n\nMensagem automática do FeedSM.'
  and (select destino from public.fila_envios where tipo_evento = 'conta.aviso' and assunto = 'Título CAN'
        and destinatario_id = :'adm') = (select email from public.perfis where id = :'adm'));
select teste.ok('CAN06b nada para a pessoa inativa nem para a do lote de demonstração',
  not exists (select 1 from public.fila_envios where tipo_evento = 'conta.aviso' and destinatario_id in (:'inativo', :'demo')));
select teste.ok('CAN06c o aviso no aplicativo continua',
  (select count(*) from public.notificacoes_app where titulo = 'Título CAN' and destinatario_id in (:'adm', :'aud')) = 2);
update public.modelos_mensagem set assunto = 'Aviso: {{ aviso.titulo }}', corpo = '{{aviso.texto}} | fim'
 where codigo = 'aviso_conta_email';
select privado.avisar_pessoas(array[:'adm']::uuid[], 'Segundo CAN', 'Texto {{aviso.texto}}');
select teste.ok('CAN06d o modelo editado vale, numa passada só',
  exists (select 1 from public.fila_envios where tipo_evento = 'conta.aviso' and destinatario_id = :'adm'
            and assunto = 'Aviso: Segundo CAN' and corpo = 'Texto {{aviso.texto}} | fim'));
update public.modelos_mensagem set ativo = false where codigo = 'aviso_conta_email';
select privado.avisar_pessoas(array[:'adm']::uuid[], 'Terceiro CAN', 'Texto três');
select teste.ok('CAN06e modelo inativo: o texto fixo',
  exists (select 1 from public.fila_envios where tipo_evento = 'conta.aviso' and destinatario_id = :'adm'
            and assunto = 'Terceiro CAN' and corpo = E'Texto três\n\nMensagem automática do FeedSM.'));
update public.modelos_mensagem set ativo = true, assunto = assunto_fabrica, corpo = corpo_fabrica where codigo = 'aviso_conta_email';
select teste.ok('CAN06f o webhook desativado por falhas manda um e-mail só, pelo caminho do aviso',
  not exists (select 1 from public.fila_envios where tipo_evento = 'conta.aviso' and assunto like 'Webhook de saída desativado%')
  and not exists (select 1 from public.fila_envios where tipo_evento = 'webhook.desativado'
                   group by destinatario_id, corpo having count(*) > 1));
select teste.ok('CAN06g os modelos de aviso e de conta não entram no despacho',
  not exists (select 1 from jsonb_array_elements(privado.modelos_ativos()) m
               where m ->> 'codigo' like 'aviso\_%' or m ->> 'codigo' like 'conta\_%')
  and privado.modelo_de_conta('conta_convite_email') is not null
  and privado.modelo_de_conta('conta_definir_senha_email') is not null);

-- ---------------------------------------------------------------------
-- CAN07: aviso de desativação aos coordenadores (RF-Y12, RN-511, RN-042)
-- ---------------------------------------------------------------------
select set_config('can.antes_carlos', (select count(*)::text from public.notificacoes_app where destinatario_id = :'carlos'), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('can.des', public.desativar_usuario(:'carlos')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CAN07a a resposta da desativação mantém as chaves',
  (current_setting('can.des')::jsonb ->> 'ativo')::boolean = false
  and current_setting('can.des')::jsonb ? 'aprovacoes_repassadas');
select teste.ok('CAN07b a coordenadora de Redes recebe o aviso no aplicativo e o e-mail pelo modelo',
  exists (select 1 from public.notificacoes_app where destinatario_id = :'coord'
            and titulo = 'Registros abertos de pessoa desativada'
            and texto like '%Carlos CAN%2 registro(s)%Redes CAN%')
  and exists (select 1 from public.fila_envios where destinatario_id = :'coord' and tipo_evento = 'conta.aviso'
                and assunto = 'Registros abertos de pessoa desativada' and corpo like '%Carlos CAN%Redes CAN%'));
select teste.ok('CAN07c grupo sem coordenador: os administradores',
  exists (select 1 from public.notificacoes_app where destinatario_id = :'adm'
            and titulo = 'Registros abertos de pessoa desativada' and texto like '%1 registro(s)%Servidores CAN%'));
select teste.ok('CAN07d a pessoa desativada não recebe nada',
  (select count(*) from public.notificacoes_app where destinatario_id = :'carlos')::text = current_setting('can.antes_carlos')
  and not exists (select 1 from public.fila_envios where destinatario_id = :'carlos' and tipo_evento = 'conta.aviso'));
select set_config('can.n', (select count(*)::text from public.notificacoes_app where titulo = 'Registros abertos de pessoa desativada'), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select public.desativar_usuario(:'carlos');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('CAN07e repetir a desativação não avisa de novo',
  (select count(*)::text from public.notificacoes_app where titulo = 'Registros abertos de pessoa desativada') = current_setting('can.n'));

-- ---------------------------------------------------------------------
-- CAN08: guarda da fila do canal, também para o dono (RF-Y08; Prova 18).
-- Se o ataque passar, o efeito é desfeito.
-- ---------------------------------------------------------------------
select teste.erro('CAN08a linha do Teams com a URL no destino',
  $q$do $x$ begin
    insert into public.fila_envios (tipo_evento, canal, destino, corpo)
    values ('incidente.criado', 'teams', 'https://exemplo.logic.azure.test/workflows/x', 'Corpo CAN');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('CAN08b linha do Teams para grupo sem canal',
  format($q$do $x$ begin
    insert into public.fila_envios (tipo_evento, canal, destino, corpo) values ('incidente.criado', 'teams', 'grupo:%s', 'Corpo CAN');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('can.g_sem')), '23514');
select teste.erro('CAN08c linha do Teams para grupo inativo',
  format($q$do $x$ begin
    insert into public.fila_envios (tipo_evento, canal, destino, corpo) values ('incidente.criado', 'teams', 'grupo:%s', 'Corpo CAN');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('can.g_inativo')), '23514');
select teste.erro('CAN08d linha do Teams do lote de demonstração',
  format($q$do $x$ begin
    insert into public.fila_envios (tipo_evento, canal, destino, corpo, lote_demo_id)
    values ('incidente.criado', 'teams', 'grupo:%s', 'Corpo CAN', %L);
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('can.g_redes'), :'lote'), '23514');
select teste.erro('CAN08e linha do Teams de registro do lote',
  format($q$do $x$ begin
    insert into public.fila_envios (tipo_evento, canal, destino, corpo, tarefa_id)
    values ('incidente.criado', 'teams', 'grupo:%s', 'Corpo CAN', %s);
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('can.g_redes'), current_setting('can.t_demo')), '23514');
select teste.erro('CAN08f linha do Teams de nota privada',
  format($q$do $x$ begin
    insert into public.fila_envios (tipo_evento, canal, destino, corpo) values ('incidente.nota_privada', 'teams', 'grupo:%s', 'Corpo CAN');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('can.g_redes')), '23514');
select teste.erro('CAN08g e-mail trocado para o Teams com a URL',
  $q$do $x$ declare v bigint; begin
    insert into public.fila_envios (tipo_evento, canal, destino, corpo) values ('conta.aviso', 'email', 'destino-can', 'Corpo CAN')
    returning id into v;
    update public.fila_envios set canal = 'teams', destino = 'https://exemplo.logic.azure.test/workflows/y' where id = v;
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');

-- ---------------------------------------------------------------------
-- CAN09: o despacho grava a linha do canal sem destinatário (RF-Y06)
-- ---------------------------------------------------------------------
select set_config('can.ev', pg_temp.evento('redes', 'sla_violado')::text, false);
select set_config('can.gd', privado.gravar_despacho(current_setting('can.ev')::bigint,
  jsonb_build_array(jsonb_build_object('canal', 'teams', 'destino', 'grupo:' || current_setting('can.g_redes'),
    'destinatario_id', null, 'assunto', '[INC] SLA violado', 'corpo', 'Corpo do canal CAN', 'imediato', true)),
  '[]'::jsonb)::text, false);
select teste.ok('CAN09a a linha do Teams entra na fila com grupo:<id> e sem destinatário',
  (current_setting('can.gd')::jsonb ->> 'novas')::integer = 1
  and exists (select 1 from public.fila_envios
               where canal = 'teams' and destino = 'grupo:' || current_setting('can.g_redes') and destinatario_id is null
                 and corpo = 'Corpo do canal CAN' and estado = 'pendente' and proxima_tentativa_em <= now()));
select teste.ok('CAN09b nenhuma linha do Teams guarda URL',
  not exists (select 1 from public.fila_envios where canal = 'teams' and destino !~ '^grupo:[0-9]+$'));
delete from public.fila_envios where canal = 'teams' and corpo = 'Corpo do canal CAN';

reset role;
select set_config('request.jwt.claims', '', false);
