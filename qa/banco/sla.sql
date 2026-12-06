-- =====================================================================
-- Spec 0005: SLA, despacho, envio, execuções e agenda (SLA01 e DSP01 em
-- diante). Migração 20261206120000. Roda depois de registros.sql, só no modo
-- de migrações e só se a migração existe. Recebe o conteúdo de
-- tests/fixtures/sla-casos.json na variável sla_casos (qa/banco/rodar.sh),
-- o mesmo arquivo que tests/unit/sla-paridade.test.ts lê (SD-111).
-- Fixtures próprias, com ids que os outros arquivos não usam.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set ag   'c0000000-0000-0000-0000-000000000001'
\set sol  'c0000000-0000-0000-0000-000000000002'
\set coo  'c0000000-0000-0000-0000-000000000003'
\set ina  'c0000000-0000-0000-0000-000000000004'
\set adm  'c0000000-0000-0000-0000-000000000005'
\set ag2  'c0000000-0000-0000-0000-000000000006'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('sla.casos', :'sla_casos', false);

-- ---------------------------------------------------------------------
-- Calendários das fixtures
-- ---------------------------------------------------------------------
create temp table cal_fixture (chave text primary key, id bigint);
insert into public.calendarios (nome, fuso, vinte_quatro_sete)
select 'Fixture ' || k, c ->> 'fuso', (c ->> 'vinte_quatro_sete')::boolean
  from jsonb_each(current_setting('sla.casos')::jsonb -> 'calendarios') as x (k, c);
insert into cal_fixture select k, (select id from public.calendarios where nome = 'Fixture ' || k)
  from jsonb_object_keys(current_setting('sla.casos')::jsonb -> 'calendarios') as k;
insert into public.horarios_expediente (calendario_id, dia_semana, inicio, fim)
select f.id, (h ->> 0)::smallint, (h ->> 1)::time, (h ->> 2)::time
  from jsonb_each(current_setting('sla.casos')::jsonb -> 'calendarios') as x (k, c)
  join cal_fixture f on f.chave = x.k, jsonb_array_elements(c -> 'horarios') h;
insert into public.feriados (calendario_id, data, nome)
select f.id, d::date, 'Feriado da fixture'
  from jsonb_each(current_setting('sla.casos')::jsonb -> 'calendarios') as x (k, c)
  join cal_fixture f on f.chave = x.k, jsonb_array_elements_text(c -> 'feriados') d;

-- ---------------------------------------------------------------------
-- Paridade com a porta TypeScript (SD-111): as mesmas fixtures
-- ---------------------------------------------------------------------
select teste.ok('SLA01.' || n || ' somar: ' || (c ->> 'nome'),
  privado.somar_minutos_uteis(f.id, (c ->> 'inicio')::timestamptz, (c ->> 'minutos')::integer) = (c ->> 'esperado')::timestamptz,
  privado.somar_minutos_uteis(f.id, (c ->> 'inicio')::timestamptz, (c ->> 'minutos')::integer)::text)
  from jsonb_array_elements(current_setting('sla.casos')::jsonb -> 'somar') with ordinality as x (c, n)
  join cal_fixture f on f.chave = c ->> 'calendario';
select teste.ok('SLA02.' || n || ' entre: ' || (c ->> 'nome'),
  privado.minutos_uteis_entre(f.id, (c ->> 'de')::timestamptz, (c ->> 'ate')::timestamptz) = (c ->> 'esperado')::integer,
  privado.minutos_uteis_entre(f.id, (c ->> 'de')::timestamptz, (c ->> 'ate')::timestamptz)::text)
  from jsonb_array_elements(current_setting('sla.casos')::jsonb -> 'entre') with ordinality as x (c, n)
  join cal_fixture f on f.chave = c ->> 'calendario';

-- Relógios das fixtures: um PRB por cenário, definição inativa (para o
-- gatilho de criação não iniciar relógio nenhum) e os eventos explícitos.
create temp table rel_fixture (n bigint primary key, relogio_id bigint, esperado jsonb, nome text);
do $$
declare
  c        jsonb;
  n        bigint;
  ev       jsonb;
  v_cal    bigint;
  v_def    bigint;
  v_def2   bigint;
  v_tarefa bigint;
  v_rel    bigint;
begin
  for c, n in select x.c, x.n from jsonb_array_elements(current_setting('sla.casos')::jsonb -> 'relogios')
                                    with ordinality as x (c, n) loop
    select id into v_cal from cal_fixture where chave = c ->> 'calendario';
    insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id,
                                       alerta_percentuais, ativo)
    values ('Fixture relógio ' || n, 'problema', 'pedido', 'resolucao', (c ->> 'meta')::integer, v_cal,
            coalesce((select array_agg(m::smallint) from jsonb_array_elements_text(c -> 'marcos') m where m::int < 100), '{}'),
            false)
    returning id into v_def;
    insert into public.tarefas (tipo, estado, titulo, prioridade)
    values ('problema', 'novo', 'PRB fixture de relógio ' || n, 'P3') returning id into v_tarefa;
    insert into public.problemas (id) values (v_tarefa);
    insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em)
    values (v_tarefa, v_def, now()) returning id into v_rel;
    for ev in select * from jsonb_array_elements(c -> 'eventos') loop
      if ev ->> 0 = 'reclassificar' then
        insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id,
                                           alerta_percentuais, ativo)
        values ('Fixture relógio ' || n || ' nova', 'problema', 'pedido', 'resolucao', (ev ->> 2)::integer, v_cal,
                (select alerta_percentuais from public.definicoes_sla where id = v_def), false)
        returning id into v_def2;
        perform privado.aplicar_evento_relogio(v_rel, 'reclassificar', (ev ->> 1)::timestamptz, v_def2);
      else
        perform privado.aplicar_evento_relogio(v_rel, ev ->> 0, (ev ->> 1)::timestamptz);
      end if;
    end loop;
    insert into rel_fixture values (n, v_rel, c -> 'esperado', c ->> 'nome');
  end loop;
end $$;
select teste.ok('SLA03.' || f.n || ' relógio: ' || f.nome,
  r.estado = f.esperado ->> 'estado'
  and r.consumido_minutos = (f.esperado ->> 'consumido')::integer
  and r.meta_minutos = (f.esperado ->> 'meta')::integer
  and r.prazo_em = (f.esperado ->> 'prazo')::timestamptz
  and r.minutos_pausados = (f.esperado ->> 'minutos_pausados')::integer
  and r.proximo_marco_percentual is not distinct from (f.esperado ->> 'proximo_marco_percentual')::smallint
  and r.proximo_marco_em is not distinct from (f.esperado ->> 'proximo_marco_em')::timestamptz
  and r.violado_por_reclassificacao = coalesce((f.esperado ->> 'violado_por_reclassificacao')::boolean, false),
  row_to_json(r)::text)
  from rel_fixture f join public.relogios_sla r on r.id = f.relogio_id;

-- ---------------------------------------------------------------------
-- Pessoas e grupos do escalonamento e do despacho
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values
 (:'ag', 'ag.sla@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'sol.sla@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'coo', 'coo.sla@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ina', 'ina.sla@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'adm', 'adm.sla@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ag2', 'ag2.sla@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email) select id, split_part(email, '@', 1), email from auth.users
 where id in (:'ag', :'sol', :'coo', :'ina', :'adm', :'ag2');
update public.perfis set ativo = false, desativado_em = now() where id = :'ina';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'ag', 'agente'), (:'coo', 'agente'), (:'ina', 'agente'), (:'adm', 'administrador'), (:'ag2', 'agente');
insert into public.grupos (nome) values ('SLA Escalonamento A'), ('SLA Escalonamento B'), ('SLA Sem Coordenador');
select set_config('sla.ga', (select id::text from public.grupos where nome = 'SLA Escalonamento A'), false);
select set_config('sla.gb', (select id::text from public.grupos where nome = 'SLA Escalonamento B'), false);
select set_config('sla.gs', (select id::text from public.grupos where nome = 'SLA Sem Coordenador'), false);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
 (current_setting('sla.ga')::bigint, :'ag', false), (current_setting('sla.ga')::bigint, :'coo', true),
 (current_setting('sla.ga')::bigint, :'ina', false), (current_setting('sla.gb')::bigint, :'ag2', false),
 (current_setting('sla.gs')::bigint, :'ag', false);

-- ---------------------------------------------------------------------
-- Escalonamento automático (RF-S02, RF-S03)
-- ---------------------------------------------------------------------
-- PRB em calendário 24x7, criado no passado: cada avaliar_slas dispara um
-- marco vencido por relógio, em ordem (SD-115).
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id, alerta_percentuais)
values ('PRB P4 escalonamento', 'problema', 'pedido', 'resolucao', 'P4', 100,
        (select id from cal_fixture where chave = 'plantao'), '{50}'),
       ('PRB P3 escalonamento', 'problema', 'pedido', 'resolucao', 'P3', 1000,
        (select id from cal_fixture where chave = 'plantao'), '{50,75}'),
       ('PRB P2 escalonamento', 'problema', 'pedido', 'resolucao', 'P2', 100,
        (select id from cal_fixture where chave = 'plantao'), '{50,75}');
insert into public.regras_escalonamento (definicao_sla_id, percentual, acao, grupo_alvo_id)
values ((select id from public.definicoes_sla where nome = 'PRB P4 escalonamento'), 50, 'subir_prioridade', null),
       ((select id from public.definicoes_sla where nome = 'PRB P2 escalonamento'), 75, 'reatribuir_grupo', current_setting('sla.gb')::bigint),
       ((select id from public.definicoes_sla where nome = 'PRB P2 escalonamento'), 75, 'notificar_grupo', null),
       ((select id from public.definicoes_sla where nome = 'PRB P2 escalonamento'), 90, 'notificar_coordenador', null);
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, grupo_atribuido_id, criado_em)
values ('problema', 'novo', 'PRB SLA sobe prioridade', 'P4', current_setting('sla.ga')::bigint, now() - interval '70 minutes'),
       ('problema', 'novo', 'PRB SLA muda de grupo', 'P2', current_setting('sla.ga')::bigint, now() - interval '80 minutes');
insert into public.problemas (id) select id from public.tarefas where titulo in ('PRB SLA sobe prioridade', 'PRB SLA muda de grupo');
commit;
update public.tarefas set responsavel_id = :'ag' where titulo = 'PRB SLA muda de grupo';
\set prb_p '(select id from public.tarefas where titulo = ''PRB SLA sobe prioridade'')'
\set prb_g '(select id from public.tarefas where titulo = ''PRB SLA muda de grupo'')'
select teste.ok('SLA10 PRB nasce com relógio da definição da prioridade',
  (select d.nome = 'PRB P4 escalonamento' from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
    where r.tarefa_id = :prb_p)
  and (select d.nome = 'PRB P2 escalonamento' from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
    where r.tarefa_id = :prb_g));

select set_config('sla.av1', privado.avaliar_slas()::text, false);
select teste.ok('SLA11 avaliar_slas conta escalonamentos e mantém as chaves antigas',
  (current_setting('sla.av1')::jsonb ?& array['recalculados', 'alertas', 'violacoes', 'escalonamentos', 'tique_atrasado'])
  and (current_setting('sla.av1')::jsonb ->> 'escalonamentos')::int >= 1);
select teste.ok('SLA12 RF-S03 subir_prioridade em 50%: P4 vira P3 e o relógio é reclassificado (RN-321)',
  (select prioridade = 'P3' from public.tarefas where id = :prb_p)
  and (select d.nome = 'PRB P3 escalonamento' and r.meta_minutos = 1000 and r.estado = 'em_curso'
         from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id where r.tarefa_id = :prb_p));
select teste.ok('SLA13 marco de 50% grava acoes e notificar no evento sla_alerta',
  (select dados -> 'acoes' = '["subir_prioridade"]'::jsonb and dados -> 'notificar' = '["grupo_atribuido"]'::jsonb
     from public.eventos_atividade where tarefa_id = :prb_p and tipo_evento = 'sla_alerta' and dados ->> 'percentual' = '50'));
select teste.ok('SLA14 evento interno prioridade_alterada com o motivo',
  (select count(*) from public.eventos_atividade where tarefa_id = :prb_p and tipo_evento = 'prioridade_alterada'
     and visibilidade = 'interna' and dados ->> 'motivo' = 'sla_escalonamento' and dados ->> 'para' = 'P3') = 1);
select teste.ok('SLA15 RN-323 50% com responsável notifica o responsável',
  (select dados -> 'notificar' = '["responsavel"]'::jsonb and dados -> 'acoes' = '[]'::jsonb
     from public.eventos_atividade where tarefa_id = :prb_g and tipo_evento = 'sla_alerta' and dados ->> 'percentual' = '50'));
select set_config('sla.av2', privado.avaliar_slas()::text, false);
select teste.ok('SLA16 RF-S03 reatribuir_grupo em 75%: grupo B e responsável fora do grupo novo sai',
  (select grupo_atribuido_id = current_setting('sla.gb')::bigint and responsavel_id is null from public.tarefas where id = :prb_g));
select teste.ok('SLA17 RN-324 75% notifica coordenador, responsável e o grupo da regra',
  (select dados -> 'notificar' @> '["coordenador", "responsavel", "grupo_atribuido"]'::jsonb
          and dados -> 'acoes' = '["reatribuir_grupo"]'::jsonb
     from public.eventos_atividade where tarefa_id = :prb_g and tipo_evento = 'sla_alerta' and dados ->> 'percentual' = '75'));
select teste.ok('SLA18 evento atribuido com motivo sla_escalonamento',
  (select count(*) from public.eventos_atividade where tarefa_id = :prb_g and tipo_evento = 'atribuido'
     and dados ->> 'motivo' = 'sla_escalonamento') = 1);
select privado.avaliar_slas();
select privado.avaliar_slas();
select teste.ok('SLA19 reexecução não repete ação: uma subida, uma reatribuição',
  (select prioridade = 'P3' from public.tarefas where id = :prb_p)
  and (select count(*) from public.eventos_atividade where tarefa_id = :prb_p and tipo_evento = 'prioridade_alterada') = 1
  and (select count(*) from public.eventos_atividade where tarefa_id = :prb_g and tipo_evento = 'atribuido'
         and dados ->> 'motivo' = 'sla_escalonamento') = 1
  and (select count(*) from public.eventos_atividade where tarefa_id = :prb_g and tipo_evento = 'sla_alerta'
         and dados ->> 'percentual' = '75') = 1);
update public.relogios_sla set proximo_marco_em = now() - interval '1 minute'
 where tarefa_id = :prb_g and proximo_marco_percentual = 90;
select privado.avaliar_slas();
select teste.ok('SLA20 marco extra de 90% com regra notificar_coordenador',
  (select dados -> 'notificar' @> '["coordenador"]'::jsonb
     from public.eventos_atividade where tarefa_id = :prb_g and tipo_evento = 'sla_alerta' and dados ->> 'percentual' = '90'));
-- Violação em 100%: grupo B sem coordenador, registro sem responsável.
update public.relogios_sla set proximo_marco_em = now() - interval '1 minute'
 where tarefa_id = :prb_g and proximo_marco_percentual = 100;
select privado.avaliar_slas();
select teste.ok('SLA21 RN-325 violação grava notificar coordenador e acoes vazias no sla_violado',
  (select dados -> 'notificar' = '["coordenador"]'::jsonb and dados -> 'acoes' = '[]'::jsonb
          and dados ->> 'sem_coordenador' = 'true'
     from public.eventos_atividade where tarefa_id = :prb_g and tipo_evento = 'sla_violado'));
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id, alerta_percentuais, ativo)
values ('PRB resposta fixture', 'problema', 'pedido', 'resposta', 60, (select id from cal_fixture where chave = 'plantao'), '{}', false);
insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em)
values (:prb_g, (select id from public.definicoes_sla where nome = 'PRB resposta fixture'), now());
select teste.ok('SLA22 RN-327 relógio de resposta: 100% notifica só o coordenador; antes de 100%, ninguém',
  (select privado.escalonar_marco(r.id, 100::smallint) -> 'notificar' = '["coordenador"]'::jsonb
          and privado.escalonar_marco(r.id, 50::smallint) -> 'notificar' = '[]'::jsonb
     from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
    where r.tarefa_id = :prb_g and d.nome = 'PRB resposta fixture'));
select teste.erro('SLA23 escalonar_marco de relógio inexistente', $q$select privado.escalonar_marco(-1, 50::smallint)$q$, 'P0002');

-- ---------------------------------------------------------------------
-- Agenda do pg_cron (RF-S04), pelo stub de qa/banco/stubs.sql
-- ---------------------------------------------------------------------
select teste.ok('SLA30 job feedsm_sla agendado uma vez a cada minuto, mesmo com a migração aplicada duas vezes',
  (select count(*) from cron.job where jobname = 'feedsm_sla') = 1
  and (select schedule = '* * * * *' and command = 'select privado.executar_job_sql(''sla'')'
         from cron.job where jobname = 'feedsm_sla'));

-- ---------------------------------------------------------------------
-- Despacho (RF-S05, RF-S06)
-- ---------------------------------------------------------------------
insert into public.regras_notificacao (nome, tipo_registro, evento, destinatarios, canais)
values ('DSP nota pública ao solicitante', 'incidente', 'nota_publica', '{solicitante,responsavel}', '{email,app}'),
       ('DSP estado interno ao grupo', 'problema', 'estado_alterado', '{solicitante,grupo_atribuido}', '{email}'),
       ('DSP violação por app', null, 'sla_violado', '{coordenador}', '{app}');
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, responsavel_id)
values ('incidente', 'novo', 'INC DSP impressora', 'P3', :'sol', current_setting('sla.ga')::bigint, :'ag'),
       ('incidente', 'novo', 'INC DSP urgente', 'P1', :'sol', current_setting('sla.ga')::bigint, :'ag');
insert into public.incidentes (id) select id from public.tarefas where titulo in ('INC DSP impressora', 'INC DSP urgente');
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id)
values ('problema', 'novo', 'PRB DSP interno', 'P3', :'sol', current_setting('sla.ga')::bigint),
       ('problema', 'novo', 'PRB DSP sem coordenador', 'P3', null, current_setting('sla.gs')::bigint);
insert into public.problemas (id) select id from public.tarefas where titulo in ('PRB DSP interno', 'PRB DSP sem coordenador');
commit;
\set inc_d '(select id from public.tarefas where titulo = ''INC DSP impressora'')'
\set inc_u '(select id from public.tarefas where titulo = ''INC DSP urgente'')'
\set prb_i '(select id from public.tarefas where titulo = ''PRB DSP interno'')'
\set prb_s '(select id from public.tarefas where titulo = ''PRB DSP sem coordenador'')'
-- Os eventos de criação desses registros não interessam aqui.
update public.eventos_atividade set despachado_em = now() where tarefa_id in (:inc_d, :inc_u, :prb_i, :prb_s);
insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
values (:inc_d, :'ag', 'nota_publica', 'publica', 'Nota pública adicionada'),
       (:prb_i, null, 'estado_alterado', 'interna', 'Estado alterado de Novo para Em análise');
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados)
values (:prb_s, 'sla_violado', 'interna', 'Violou o SLA de resolução às 10:30',
        '{"metrica": "resolucao", "notificar": ["coordenador"]}');

create temp table res_eventos (tarefa bigint, j jsonb);
begin;
insert into res_eventos select :inc_d, j from privado.reservar_eventos(100, :inc_d) j;
insert into res_eventos select :prb_i, j from privado.reservar_eventos(100, :prb_i) j;
insert into res_eventos select :prb_s, j from privado.reservar_eventos(100, :prb_s) j;
commit;
select teste.ok('DSP01 reserva devolve o evento com o registro e os destinatários',
  (select count(*) from res_eventos where tarefa = :inc_d) = 1
  and (select j -> 'registro' ->> 'numero' like 'INC%' and j -> 'evento' ->> 'tipo_evento' = 'nota_publica'
         from res_eventos where tarefa = :inc_d));
select teste.ok('DSP02 evento público: solicitante recebe e-mail e app; o autor (responsável) não recebe (RN-599)',
  (select jsonb_path_exists(j, '$.destinatarios[*] ? (@.perfil_id == $u && @.canais[*] == "email")', jsonb_build_object('u', :'sol'))
          and not jsonb_path_exists(j, '$.destinatarios[*] ? (@.perfil_id == $u)', jsonb_build_object('u', :'ag'))
     from res_eventos where tarefa = :inc_d));
select teste.ok('DSP03 evento interno: solicitante suprimido (RN-583), grupo recebe, perfil inativo fora',
  (select not jsonb_path_exists(j, '$.destinatarios[*] ? (@.perfil_id == $u)', jsonb_build_object('u', :'sol'))
          and jsonb_path_exists(j, '$.destinatarios[*] ? (@.perfil_id == $u)', jsonb_build_object('u', :'ag'))
          and jsonb_path_exists(j, '$.destinatarios[*] ? (@.perfil_id == $u)', jsonb_build_object('u', :'coo'))
          and not jsonb_path_exists(j, '$.destinatarios[*] ? (@.perfil_id == $u)', jsonb_build_object('u', :'ina'))
          and (j ->> 'suprimidos')::int >= 2
     from res_eventos where tarefa = :prb_i));
select teste.ok('DSP04 RN-326 sem coordenador, o aviso de violação vai aos administradores pelo canal da regra',
  (select jsonb_path_exists(j, '$.destinatarios[*] ? (@.perfil_id == $u && @.canais[*] == "app")', jsonb_build_object('u', :'adm'))
     from res_eventos where tarefa = :prb_s));
select teste.ok('DSP05 destinatario_pode restaura as claims de quem chamou',
  (select privado.destinatario_pode(:'sol', :inc_d, false)) and current_setting('request.jwt.claims', true) = '');
select teste.ok('DSP06 reserva não devolve evento já despachado nem de outro registro',
  (select count(*) from privado.reservar_eventos(100, :inc_u)) = 0);

-- Gravação com agrupamento de 2 minutos (RN-599).
select set_config('sla.ev1', (select id::text from public.eventos_atividade where tarefa_id = :inc_d and tipo_evento = 'nota_publica'), false);
select set_config('sla.gr1', privado.gravar_despacho(current_setting('sla.ev1')::bigint,
  jsonb_build_array(jsonb_build_object('canal', 'email', 'destino', 'sol.sla@exemplo.invalid', -- scan-secrets:allow (fixture fictícia)
    'destinatario_id', :'sol', 'assunto', 'INC DSP: nota', 'corpo', 'Nova nota no seu chamado', 'imediato', false)),
  jsonb_build_array(jsonb_build_object('destinatario_id', :'sol', 'titulo', 'Nova nota', 'texto', 'INC DSP')))::text, false);
select teste.ok('DSP07 gravar_despacho cria a linha 2 min à frente, o aviso no app e marca despachado_em',
  current_setting('sla.gr1')::jsonb ->> 'novas' = '1'
  and (select proxima_tentativa_em > now() + interval '100 seconds' and estado = 'pendente' and tipo_evento = 'incidente.nota_publica'
         and jsonb_array_length(detalhes -> 'eventos') = 1
         from public.fila_envios where tarefa_id = :inc_d)
  and (select count(*) from public.notificacoes_app where tarefa_id = :inc_d and destinatario_id = :'sol') = 1
  and (select despachado_em is not null from public.eventos_atividade where id = current_setting('sla.ev1')::bigint));
select teste.ok('DSP08 evento já despachado não grava de novo',
  (privado.gravar_despacho(current_setting('sla.ev1')::bigint, '[]', '[]') ->> 'ja_despachado')::boolean);
insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
values (:inc_d, :'ag', 'nota_publica', 'publica', 'Outra nota pública');
select set_config('sla.gr2', privado.gravar_despacho(
  (select max(id) from public.eventos_atividade where tarefa_id = :inc_d),
  jsonb_build_array(jsonb_build_object('canal', 'email', 'destino', 'sol.sla@exemplo.invalid', -- scan-secrets:allow (fixture fictícia)
    'destinatario_id', :'sol', 'assunto', 'INC DSP: nota', 'corpo', 'Segunda nota', 'imediato', false)), '[]')::text, false);
select teste.ok('DSP09 RN-599 segunda nota em 2 min é absorvida: uma linha, 2 atualizações, dois eventos',
  current_setting('sla.gr2')::jsonb ->> 'agrupadas' = '1'
  and (select count(*) from public.fila_envios where tarefa_id = :inc_d) = 1
  and (select assunto like '2 atualizações em INC%' and jsonb_array_length(detalhes -> 'eventos') = 2
         and corpo like '%Segunda nota%' from public.fila_envios where tarefa_id = :inc_d));
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo)
values (:inc_u, 'estado_alterado', 'publica', 'Estado alterado');
select privado.gravar_despacho((select max(id) from public.eventos_atividade where tarefa_id = :inc_u),
  jsonb_build_array(jsonb_build_object('canal', 'email', 'destino', 'sol.sla@exemplo.invalid', -- scan-secrets:allow (fixture fictícia)
    'destinatario_id', :'sol', 'assunto', 'INC DSP urgente', 'corpo', 'Atualização do P1', 'imediato', true)), '[]');
select teste.ok('DSP10 P1 sai na hora: proxima_tentativa_em já vencida',
  (select proxima_tentativa_em <= now() from public.fila_envios where tarefa_id = :inc_u));

-- ---------------------------------------------------------------------
-- Envio (RF-S07 a RF-S09)
-- ---------------------------------------------------------------------
-- Linha bloqueada por nota privada (REV-031), já vencida.
insert into public.notas_privadas (tarefa_id, autor_id, corpo)
values (:inc_u, :'ag', 'Senha provisória do roteador da filial: Rt-SLA-0099');
insert into public.fila_envios (canal, destino, tarefa_id, corpo, proxima_tentativa_em)
values ('email', 'sol.sla@exemplo.invalid', :inc_u, 'Resumo: Senha provisória do roteador da filial: Rt-SLA-0099', now() - interval '1 hour'); -- scan-secrets:allow (fixture fictícia)
select teste.ok('DSP11 linha com texto de nota privada nasce bloqueada',
  (select count(*) from public.fila_envios where tarefa_id = :inc_u and estado = 'bloqueada_nota_privada') = 1);
create temp table res_envios as select * from privado.reservar_envios(50, 120, :inc_u);
select teste.ok('DSP12 reserva devolve só a linha elegível, em enviando, com a tentativa somada',
  (select count(*) from res_envios) = 1
  and (select bool_and(f.estado = 'enviando' and f.tentativas = 1 and f.proxima_tentativa_em > now())
         from public.fila_envios f join res_envios r on r.id = f.id));
select privado.reservar_envios(50, 120, :inc_u);
select privado.reservar_envios(50, 120, :inc_u);
select teste.ok('DSP13 REV-031 linha bloqueada nunca é reservada nem tentada',
  (select estado = 'bloqueada_nota_privada' and tentativas = 0 from public.fila_envios
    where tarefa_id = :inc_u and estado = 'bloqueada_nota_privada'));
select teste.ok('DSP14 reserva repetida não pega a linha já reservada (skip locked e prazo da reserva)',
  (select count(*) from privado.reservar_envios(50, 120, :inc_u)) = 0);
select set_config('sla.c1', (select bool_and(privado.concluir_envio(id, 'enviado', 'prov-123')) from res_envios)::text, false);
select teste.ok('DSP15 concluir enviado grava enviado_em e id_externo',
  current_setting('sla.c1')::boolean
  and (select bool_and(estado = 'enviado' and enviado_em is not null and id_externo = 'prov-123')
         from public.fila_envios f join res_envios r on r.id = f.id));
select teste.ok('DSP16 concluir de novo não altera linha que não está em enviando',
  not (select bool_or(privado.concluir_envio(id, 'falhou', null, 'tarde')) from res_envios)
  and (select bool_and(estado = 'enviado') from public.fila_envios f join res_envios r on r.id = f.id));
select teste.ok('DSP17 concluir linha bloqueada não a tira do bloqueio',
  not (select privado.concluir_envio(id, 'enviado', 'x') from public.fila_envios
        where tarefa_id = :inc_u and estado = 'bloqueada_nota_privada'));
-- Falha transitória, sem provedor e reserva vencida, na linha agrupada do INC P3.
update public.fila_envios set proxima_tentativa_em = now() - interval '1 second' where tarefa_id = :inc_d;
select privado.reservar_envios(50, 120, :inc_d);
select set_config('sla.c2', (select privado.concluir_envio(id, 'falhou', null, 'provedor respondeu 503', now() + interval '1 minute')
     from public.fila_envios where tarefa_id = :inc_d)::text, false);
select teste.ok('DSP18 falha transitória grava falhou, o erro e a próxima tentativa',
  current_setting('sla.c2')::boolean
  and (select estado = 'falhou' and ultimo_erro = 'provedor respondeu 503' and proxima_tentativa_em > now()
         from public.fila_envios where tarefa_id = :inc_d));
update public.fila_envios set proxima_tentativa_em = now() - interval '1 second' where tarefa_id = :inc_d;
select privado.reservar_envios(50, 120, :inc_d);
select set_config('sla.c3', (select privado.concluir_envio(id, 'sem_provedor', null, null, now() + interval '1 minute')
     from public.fila_envios where tarefa_id = :inc_d)::text, false);
select teste.ok('DSP19 sem provedor volta a pendente sem gastar tentativa',
  current_setting('sla.c3')::boolean
  and (select estado = 'pendente' and tentativas = 1 from public.fila_envios where tarefa_id = :inc_d));
update public.fila_envios set estado = 'enviando', proxima_tentativa_em = now() - interval '1 second' where tarefa_id = :inc_d;
select teste.ok('DSP20 linha em enviando com a reserva vencida volta a ser elegível (SD-109)',
  (select count(*) from privado.reservar_envios(50, 120, :inc_d)) = 1);
select set_config('sla.c4', (select privado.concluir_envio(id, 'dead_letter', null, 'esgotou') from public.fila_envios where tarefa_id = :inc_d)::text, false);
select teste.ok('DSP21 escada esgotada vira dead_letter',
  current_setting('sla.c4')::boolean
  and (select estado = 'dead_letter' from public.fila_envios where tarefa_id = :inc_d)
  and (select count(*) from privado.reservar_envios(50, 120, :inc_d)) = 0);
select teste.erro('DSP22 resultado de envio inválido', $q$select privado.concluir_envio(1, 'talvez')$q$, '22023');

-- ---------------------------------------------------------------------
-- Execuções (RF-S10) e privilégios
-- ---------------------------------------------------------------------
select set_config('sla.ex1', coalesce(privado.iniciar_execucao('tique', 'schedule', 'schx_DSP_1')::text, ''), false);
select teste.ok('DSP30 mesma ocorrência do Schedules não inicia duas vezes',
  current_setting('sla.ex1') <> '' and privado.iniciar_execucao('tique', 'schedule', 'schx_DSP_1') is null);
select privado.concluir_execucao(current_setting('sla.ex1')::bigint, 'ok', 3, '{"cadencia_segundos": 60}');
select teste.ok('DSP31 conclusão grava resultado, contagem, detalhes e fim',
  (select resultado = 'ok' and itens_processados = 3 and fim_em is not null and detalhes ->> 'cadencia_segundos' = '60'
     from public.execucoes_job where id = current_setting('sla.ex1')::bigint));
select teste.ok('DSP32 sem chave, cada execução manual ganha linha própria',
  privado.iniciar_execucao('tique', 'manual') is not null and privado.iniciar_execucao('tique', 'manual') is not null);
select teste.ok('DSP33 authenticated e anon não executam as funções novas',
  not has_function_privilege('authenticated', 'privado.reservar_eventos(integer, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.gravar_despacho(bigint, jsonb, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'privado.reservar_envios(integer, integer, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.concluir_envio(bigint, text, text, text, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'privado.destinatario_pode(uuid, bigint, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'privado.escalonar_marco(bigint, smallint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.iniciar_execucao(text, text, text)', 'execute')
  and not has_function_privilege('anon', 'privado.concluir_execucao(bigint, text, integer, jsonb, text)', 'execute'));

-- PEND-029: fecho automático da execução presa (migração 20261206130000).
insert into public.execucoes_job (nome, gatilho, inicio_em, resultado)
values ('tique', 'schedule', now() - interval '10 minutes', 'em_execucao'),
       ('sla', 'pg_cron', now() - interval '10 minutes', 'em_execucao');
select set_config('sla.presas', privado.fechar_execucoes_presas('tique', 360)::text, false);
select teste.ok('DSP34 execução do tique aberta há 10 min vira erro abandonada, com fim e a marca',
  current_setting('sla.presas') = '1'
  and (select count(*) from public.execucoes_job
        where nome = 'tique' and erro = 'abandonada' and resultado = 'erro' and fim_em is not null
          and detalhes ->> 'fechada_automaticamente' = 'true') = 1);
select teste.ok('DSP35 execução recente do tique e a de outro job ficam abertas',
  (select count(*) from public.execucoes_job where nome = 'tique' and resultado = 'em_execucao') >= 2
  and not exists (select 1 from public.execucoes_job where nome = 'tique' and erro = 'abandonada'
                   and inicio_em > now() - interval '1 minute')
  and (select count(*) from public.execucoes_job where nome = 'sla' and resultado = 'em_execucao') = 1
  and privado.fechar_execucoes_presas('tique', 360) = 0);
select teste.erro('DSP36 idade abaixo de 60 s é recusada (não fecha execução viva por engano)',
  $q$select privado.fechar_execucoes_presas('tique', 5)$q$, '22023');
select teste.ok('DSP37 authenticated e anon não executam o fecho',
  not has_function_privilege('authenticated', 'privado.fechar_execucoes_presas(text, integer)', 'execute')
  and not has_function_privilege('anon', 'privado.fechar_execucoes_presas(text, integer)', 'execute'));
