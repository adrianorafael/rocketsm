-- =====================================================================
-- Spec 0017: limite de e-mails por hora, alcance das regras, filtro por
-- grupo no webhook, teste, reenvio e canal com problema (LIM01 em
-- diante). Migrações 20261217100000 a 20261217101300 (de 20261217100400 a
-- 20261217101100, da 0.16.1, as correções da revisão: LIM04e, LIM05h, LIM12
-- a LIM16; 20261217101200 e 20261217101300, da 0.17.1, as da reconferência:
-- LIM13e e LIM17). Recebe
-- tests/fixtures/regras-casos.json (regras_casos), o mesmo arquivo do
-- Vitest (CT-Z02). Fixtures próprias, com o prefixo c7000000 nos UUIDs.
-- Roda antes de configuracao.sql.
--
-- Prova 19 (provar-regressao.sh, CT-Z07) espera que, sem as migrações
-- 20261217100200 e 20261217100800 (o gatilho do limite), falhem daqui só
-- as LIM04, LIM14a, LIM14b e LIM14d. Prova 20 (CT-Z08) espera que, sem
-- 20261217100300 (a guarda das condições), falhem só as LIM08. Provas 21
-- a 30: LIM12, LIM13 (com a LIM13e), LIM14b, LIM14a e LIM14b, LIM15 e
-- LIM17, LIM16a, LIM05h e LIM14c, LIM14d, LIM13e e LIM17. As verificações
-- do resumo inserem as linhas já retidas, para não dependerem do gatilho. As horas do limite são fixas (2026-01-05) ou
-- ficam numa transação só (now() é o início dela), para a virada da hora
-- durante o ensaio não mudar o resultado.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm     'c7000000-0000-0000-0000-000000000001'
\set aud     'c7000000-0000-0000-0000-000000000002'
\set ator    'c7000000-0000-0000-0000-000000000003'
\set dona    'c7000000-0000-0000-0000-000000000004'
\set extra   'c7000000-0000-0000-0000-000000000005'
\set fora    'c7000000-0000-0000-0000-000000000006'
\set inativo 'c7000000-0000-0000-0000-000000000007'
\set membro  'c7000000-0000-0000-0000-000000000008'
\set sol     'c7000000-0000-0000-0000-000000000009'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('lim.casos', :'regras_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- LIM01: paridade da conferência das condições com a porta TypeScript (CT-Z02)
-- ---------------------------------------------------------------------
select teste.ok('LIM01.' || n || ' condições: ' || (c ->> 'nome'),
  privado.condicoes_de_regra_invalidas(c -> 'condicoes') is not distinct from (c ->> 'motivo'))
  from jsonb_array_elements(current_setting('lim.casos')::jsonb -> 'condicoes') with ordinality x (c, n);

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupos, serviço e registros
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'lim' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'ator', :'dona', :'extra', :'fora', :'inativo', :'membro', :'sol']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa LIM ' || right(u, 2), 'lim' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'ator', :'dona', :'extra', :'fora', :'inativo', :'membro', :'sol']) u;
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'ator', 'agente'), (:'dona', 'agente'), (:'extra', 'agente'),
 (:'inativo', 'agente'), (:'membro', 'agente');
insert into public.grupos (nome) values ('Redes LIM'), ('Banco LIM');
select set_config('lim.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('redes', 'Redes LIM'), ('banco', 'Banco LIM')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id) values
 (current_setting('lim.g_redes')::bigint, :'ator'), (current_setting('lim.g_redes')::bigint, :'dona'),
 (current_setting('lim.g_redes')::bigint, :'extra'), (current_setting('lim.g_redes')::bigint, :'inativo'),
 (current_setting('lim.g_banco')::bigint, :'membro');
insert into public.servicos (nome, dono_id) values ('ERP LIM', :'dona'), ('Portal LIM', null);
select set_config('lim.s_erp', (select id::text from public.servicos where nome = 'ERP LIM'), false);
select set_config('lim.s_portal', (select id::text from public.servicos where nome = 'Portal LIM'), false);

begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, servico_id)
select 'incidente', 'novo', x.titulo, x.p, :'sol', current_setting('lim.g_' || x.g)::bigint,
       nullif(current_setting('lim.s_' || x.s, true), '')::bigint
  from (values ('INC LIM P1 ERP', 'P1', 'redes', 'erp'), ('INC LIM P2 ERP', 'P2', 'redes', 'erp'),
               ('INC LIM P1 Portal', 'P1', 'redes', 'portal'), ('INC LIM grave', 'P3', 'redes', 'portal'),
               ('INC LIM banco', 'P3', 'banco', 'portal')) x (titulo, p, g, s);
insert into public.incidentes (id) select id from public.tarefas where titulo like 'INC LIM %';
update public.incidentes set incidente_grave = true where id = (select id from public.tarefas where titulo = 'INC LIM grave');
commit;
select set_config('lim.t_' || x.k, (select id::text from public.tarefas where titulo = x.n), false)
  from (values ('p1erp', 'INC LIM P1 ERP'), ('p2erp', 'INC LIM P2 ERP'), ('p1portal', 'INC LIM P1 Portal'),
               ('grave', 'INC LIM grave'), ('banco', 'INC LIM banco')) x (k, n);
update public.perfis set ativo = false, desativado_em = now() where id = :'inativo';

-- Uma linha de e-mail como o dono a gravaria; devolve o estado gravado.
create function pg_temp.email(p_destino text, p_tipo text, p_quando timestamptz, p_tarefa bigint default null)
returns text language sql as $$
  insert into public.fila_envios (tipo_evento, canal, destino, tarefa_id, assunto, corpo, criado_em)
  values (p_tipo, 'email', p_destino, p_tarefa, 'Assunto LIM', 'Corpo LIM', p_quando)
  returning estado;
$$;

-- ---------------------------------------------------------------------
-- LIM02: RPCs por papel e privilégios (RF-Z07 a RF-Z13)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ator', 'aal2');
select teste.erro('LIM02a agente não lê o alcance da regra', $q$select public.ler_alcance_regra_notificacao(1)$q$, '42501');
select teste.erro('LIM02b agente não grava o alcance da regra',
  $q$select public.definir_alcance_regra_notificacao(1, now(), '{}', '{}', '{}', false)$q$, '42501');
select teste.erro('LIM02c agente não lê os grupos do webhook', $q$select public.ler_grupos_webhook_saida(1)$q$, '42501');
select teste.erro('LIM02d agente não grava os grupos do webhook',
  $q$select public.definir_grupos_webhook_saida(1, '{}', now())$q$, '42501');
select teste.erro('LIM02e agente não envia teste do modelo', $q$select public.enviar_teste_modelo(1)$q$, '42501');
select teste.erro('LIM02f agente não envia evento de teste', $q$select public.enviar_evento_teste_webhook(1)$q$, '42501');
select teste.erro('LIM02g agente não reenvia', $q$select public.reenviar_envio(1)$q$, '42501');
select teste.erro('LIM02h agente não lê os canais com problema', $q$select public.ler_canais_com_problema()$q$, '42501');
select teste.como(:'aud', 'aal2');
select teste.ok('LIM02i auditor lê os canais com problema', jsonb_typeof(public.ler_canais_com_problema()) = 'array');
select teste.erro('LIM02j auditor não reenvia', $q$select public.reenviar_envio(1)$q$, '42501');
select set_config('request.jwt.claims', '', false);
select teste.erro('LIM02k sem sessão não lê', $q$select public.ler_canais_com_problema()$q$, '42501');
reset role;
select teste.ok('LIM02l anon não executa as RPCs novas e a sessão não executa nada novo de privado',
  not has_function_privilege('anon', 'public.ler_alcance_regra_notificacao(bigint)', 'execute')
  and not has_function_privilege('anon', 'public.definir_alcance_regra_notificacao(bigint, timestamptz, jsonb, uuid[], bigint[], boolean, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.reenviar_envio(bigint, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.ler_canais_com_problema()', 'execute')
  and not has_function_privilege('anon', 'public.enviar_teste_modelo(bigint, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.enviar_evento_teste_webhook(bigint, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.definir_grupos_webhook_saida(bigint, bigint[], timestamptz, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'privado.gerar_resumos_email(timestamptz, integer)', 'execute')
  and not has_function_privilege('authenticated', 'privado.email_conta_no_limite(text, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.marcar_canal_com_problema(bigint, text)', 'execute')
  and not has_function_privilege('authenticated', 'privado.regra_casa(jsonb, bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.condicoes_de_regra_invalidas(jsonb)', 'execute'));
select teste.ok('LIM02m a sessão não lê a tabela do canal com problema',
  not has_table_privilege('authenticated', 'privado.canais_com_problema', 'select')
  and not has_table_privilege('anon', 'privado.canais_com_problema', 'select'));

-- ---------------------------------------------------------------------
-- LIM03: as 20 primeiras da hora saem e as isenções nunca contam (RF-Z02)
-- ---------------------------------------------------------------------
select set_config('lim.estados', (select string_agg(pg_temp.email('lim-a@exemplo.invalid', 'incidente.atribuido', -- scan-secrets:allow (fixture fictícia)
  timestamptz '2026-01-05 10:00:00+00' + make_interval(mins => i * 2)), ',' order by i)
  from generate_series(0, 19) i), false);
select teste.ok('LIM03a as 20 primeiras linhas da hora ficam pendentes',
  current_setting('lim.estados') = array_to_string(array_fill('pendente'::text, array[20]), ','));
select teste.ok('LIM03b aprovação pedida, decidida e lembrete não são retidas',
  pg_temp.email('lim-a@exemplo.invalid', 'requisicao.aprovacao_solicitada', '2026-01-05 10:45:00+00') = 'pendente' -- scan-secrets:allow (fixture fictícia)
  and pg_temp.email('lim-a@exemplo.invalid', 'aprovacao.aprovacao_decidida', '2026-01-05 10:46:00+00') = 'pendente' -- scan-secrets:allow (fixture fictícia)
  and pg_temp.email('lim-a@exemplo.invalid', 'aprovacao.lembrete', '2026-01-05 10:47:00+00') = 'pendente'); -- scan-secrets:allow (fixture fictícia)
select teste.ok('LIM03c incidente grave, resumo e teste para mim não são retidos',
  pg_temp.email('lim-a@exemplo.invalid', 'incidente.estado_alterado', '2026-01-05 10:48:00+00', -- scan-secrets:allow (fixture fictícia)
                current_setting('lim.t_grave')::bigint) = 'pendente'
  and pg_temp.email('lim-a@exemplo.invalid', 'notificacao.resumo', '2026-01-05 10:49:00+00') = 'pendente' -- scan-secrets:allow (fixture fictícia)
  and pg_temp.email('lim-a@exemplo.invalid', 'notificacao.teste', '2026-01-05 10:50:00+00') = 'pendente'); -- scan-secrets:allow (fixture fictícia)
select teste.ok('LIM03d outra hora e outro endereço começam do zero',
  pg_temp.email('lim-a@exemplo.invalid', 'incidente.atribuido', '2026-01-05 11:00:00+00') = 'pendente' -- scan-secrets:allow (fixture fictícia)
  and pg_temp.email('lim-b@exemplo.invalid', 'incidente.atribuido', '2026-01-05 10:51:00+00') = 'pendente'); -- scan-secrets:allow (fixture fictícia)
select teste.ok('LIM03e o Teams e a linha bloqueada não contam',
  (select count(*) from public.fila_envios where lower(destino) = 'lim-a@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
     and criado_em >= '2026-01-05 10:00:00+00' and criado_em < '2026-01-05 11:00:00+00') = 26);

-- ---------------------------------------------------------------------
-- LIM04: a 21ª linha da hora fica retida, também para o dono (RF-Z01; Prova 19)
-- ---------------------------------------------------------------------
select set_config('lim.e21', pg_temp.email('lim-a@exemplo.invalid', 'incidente.atribuido', '2026-01-05 10:52:00+00'), false); -- scan-secrets:allow (fixture fictícia)
select teste.ok('LIM04a a 21ª linha que conta fica retida, com o motivo',
  current_setting('lim.e21') = 'retida'
  and exists (select 1 from public.fila_envios where lower(destino) = 'lim-a@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
                 and criado_em = '2026-01-05 10:52:00+00' and estado = 'retida' and motivo_supressao = 'limite_por_hora'));
select teste.ok('LIM04b o mesmo endereço em maiúsculas também é retido',
  pg_temp.email('LIM-A@Exemplo.Invalid', 'incidente.criado', '2026-01-05 10:53:00+00') = 'retida'); -- scan-secrets:allow (fixture fictícia)
-- O despacho e o aviso da administração, na hora atual: as 20 anteriores e a
-- chamada na mesma transação, com o mesmo now().
begin;
insert into public.fila_envios (tipo_evento, canal, destino, assunto, corpo)
select 'incidente.atribuido', 'email', 'lim04@exemplo.invalid', 'Assunto LIM', 'Corpo LIM' from generate_series(1, 20); -- scan-secrets:allow (fixture fictícia)
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo)
values (current_setting('lim.t_banco')::bigint, 'atribuido', 'publica', 'Evento LIM04');
select set_config('lim.gd', privado.gravar_despacho((select max(id) from public.eventos_atividade where resumo = 'Evento LIM04'),
  jsonb_build_array(jsonb_build_object('canal', 'email', 'destino', 'lim04@exemplo.invalid', 'destinatario_id', :'dona', -- scan-secrets:allow (fixture fictícia)
    'assunto', 'Despacho LIM04', 'corpo', 'Corpo LIM04', 'imediato', true)), '[]'::jsonb)::text, true);
select privado.avisar_pessoas(array[:'adm'::uuid], 'Aviso LIM04', 'Texto LIM04');
insert into public.fila_envios (tipo_evento, canal, destino, assunto, corpo)
select 'conta.aviso', 'email', 'lim01@exemplo.invalid', 'Assunto LIM', 'Corpo LIM' from generate_series(1, 20); -- scan-secrets:allow (fixture fictícia)
select privado.avisar_pessoas(array[:'adm'::uuid], 'Aviso LIM04b', 'Texto LIM04b');
commit;
select teste.ok('LIM04c a linha do despacho que passa de 20 na hora fica retida',
  (select estado from public.fila_envios where assunto = 'Despacho LIM04') = 'retida');
select teste.ok('LIM04d o aviso por e-mail da administração que passa de 20 na hora fica retido',
  (select f.estado from public.fila_envios f where f.tipo_evento = 'conta.aviso' and f.destinatario_id = :'adm'
      and f.corpo like '%Texto LIM04b%') = 'retida');

-- R0017-07: a linha que o dono grava já em falhou (reservar_envios a pega) também conta.
insert into public.fila_envios (tipo_evento, canal, destino, assunto, corpo, estado, criado_em)
values ('incidente.atribuido', 'email', 'lim-a@exemplo.invalid', 'Falhou LIM04e', 'Corpo LIM', 'falhou', '2026-01-05 10:54:00+00'); -- scan-secrets:allow (fixture fictícia)
select teste.ok('LIM04e a linha que nasce falhou depois de 20 na hora também fica retida',
  (select estado || ':' || motivo_supressao from public.fila_envios where assunto = 'Falhou LIM04e') = 'retida:limite_por_hora');

-- ---------------------------------------------------------------------
-- LIM05: o resumo da hora (RF-Z03). As linhas entram já retidas.
-- ---------------------------------------------------------------------
insert into public.fila_envios (tipo_evento, canal, destino, destinatario_id, tarefa_id, assunto, corpo, estado, criado_em)
select 'incidente.atribuido', 'email', 'lim05@exemplo.invalid', :'dona', -- scan-secrets:allow (fixture fictícia)
       case when i <= 3 then current_setting('lim.t_p1erp')::bigint when i <= 5 then current_setting('lim.t_p2erp')::bigint end,
       'Atualização ' || i, 'Corpo LIM05', 'retida', timestamptz '2026-01-05 10:41:00+00' + make_interval(mins => i)
  from generate_series(1, 6) i;
insert into public.fila_envios (tipo_evento, canal, destino, destinatario_id, assunto, corpo, estado, criado_em)
values ('incidente.atribuido', 'email', 'lim07@exemplo.invalid', :'inativo', 'Inativo', 'Corpo', 'retida', '2026-01-05 10:42:00+00'), -- scan-secrets:allow (fixture fictícia)
       ('incidente.atribuido', 'email', 'lim05@exemplo.invalid', :'dona', 'Hora seguinte', 'Corpo', 'retida', '2026-01-05 11:01:00+00'); -- scan-secrets:allow (fixture fictícia)
select set_config('lim.r0', privado.gerar_resumos_email('2026-01-05 10:59:59+00')::text, false);
select teste.ok('LIM05a antes da virada nenhum resumo da hora sai',
  not exists (select 1 from public.fila_envios where tipo_evento = 'notificacao.resumo' and lower(destino) = 'lim05@exemplo.invalid')); -- scan-secrets:allow (fixture fictícia)
select set_config('lim.r1', privado.gerar_resumos_email('2026-01-05 11:00:30+00')::text, false);
select teste.ok('LIM05b depois da virada, um resumo único com a contagem e os números',
  (select count(*) from public.fila_envios where tipo_evento = 'notificacao.resumo'
     and lower(destino) = 'lim05@exemplo.invalid') = 1 -- scan-secrets:allow (fixture fictícia)
  and exists (select 1 from public.fila_envios f where f.tipo_evento = 'notificacao.resumo'
                 and lower(f.destino) = 'lim05@exemplo.invalid' and f.estado = 'pendente' and f.destinatario_id = :'dona' -- scan-secrets:allow (fixture fictícia)
                 and f.assunto = 'Você tem 6 atualizações em 2 registros'
                 and f.corpo like '%' || (select numero from public.tarefas where id = current_setting('lim.t_p1erp')::bigint) || ': Atualização 1%'
                 and f.corpo like '%- Atualização 6%'));
select teste.ok('LIM05c as retidas da hora passam a resumida com o id do resumo; a da hora seguinte espera',
  (select count(*) from public.fila_envios where lower(destino) = 'lim05@exemplo.invalid' and estado = 'resumida' -- scan-secrets:allow (fixture fictícia)
     and detalhes ? 'resumo') = 6
  and (select estado from public.fila_envios where assunto = 'Hora seguinte') = 'retida');
select teste.ok('LIM05d o retido de pessoa inativa é suprimido, sem resumo',
  (select estado || ':' || motivo_supressao from public.fila_envios where assunto = 'Inativo') = 'suprimida:destinatario_inativo'
  and not exists (select 1 from public.fila_envios where tipo_evento = 'notificacao.resumo' and destinatario_id = :'inativo'));
select set_config('lim.r2', privado.gerar_resumos_email('2026-01-05 11:01:30+00')::text, false);
select teste.ok('LIM05e a segunda passada na mesma hora não duplica',
  (select count(*) from public.fila_envios where tipo_evento = 'notificacao.resumo'
     and lower(destino) = 'lim05@exemplo.invalid') = 1); -- scan-secrets:allow (fixture fictícia)
-- O mesmo resumo regravado (o tique repetido depois de uma falha) não entra de novo.
update public.fila_envios set estado = 'retida' where assunto = 'Atualização 6';
select set_config('lim.r3', privado.gerar_resumos_email('2026-01-05 11:02:00+00')::text, false);
select teste.ok('LIM05f a retida que volta na mesma hora cai no mesmo id e não duplica o resumo',
  (select count(*) from public.fila_envios where tipo_evento = 'notificacao.resumo'
     and lower(destino) = 'lim05@exemplo.invalid') = 1 -- scan-secrets:allow (fixture fictícia)
  and (select estado from public.fila_envios where assunto = 'Atualização 6') = 'resumida');
select teste.ok('LIM05g a função devolve só contagens',
  (current_setting('lim.r1')::jsonb ->> 'resumidas')::integer >= 6
  and (current_setting('lim.r1')::jsonb ->> 'suprimidas')::integer >= 1
  and (select array_agg(k order by k) from jsonb_object_keys(current_setting('lim.r1')::jsonb) k)
      = array['resumidas', 'resumos', 'suprimidas']);

-- R0017-05: a retida da hora 10 gravada depois do resumo dessa hora (a
-- transação que começou antes da virada) vai a um resumo complementar, que
-- a lista; nunca vira resumida sem estar num resumo.
insert into public.fila_envios (tipo_evento, canal, destino, destinatario_id, assunto, corpo, estado, criado_em)
values ('incidente.atribuido', 'email', 'lim05@exemplo.invalid', :'dona', 'Atrasada LIM05h', 'Corpo', 'retida', -- scan-secrets:allow (fixture fictícia)
        '2026-01-05 10:59:59+00');
select set_config('lim.r4', privado.gerar_resumos_email('2026-01-05 11:03:00+00')::text, false);
select teste.ok('LIM05h a retida gravada depois do resumo da hora vai a um resumo complementar que a lista',
  (select estado from public.fila_envios where assunto = 'Atrasada LIM05h') = 'resumida'
  and exists (select 1 from public.fila_envios r, public.fila_envios a
               where a.assunto = 'Atrasada LIM05h' and r.tipo_evento = 'notificacao.resumo'
                 and r.id_evento::text = a.detalhes ->> 'resumo' and r.corpo like '%- Atrasada LIM05h%'
                 and r.assunto = 'Você tem 1 atualização do FeedSM' and r.corpo not like '%Atualização 1%')
  and (select count(*) from public.fila_envios where tipo_evento = 'notificacao.resumo'
         and lower(destino) = 'lim05@exemplo.invalid') = 2 -- scan-secrets:allow (fixture fictícia)
  and (current_setting('lim.r4')::jsonb ->> 'resumos')::integer = 1);

-- ---------------------------------------------------------------------
-- LIM06: alcance das regras pelas RPCs (RF-Z07)
-- ---------------------------------------------------------------------
insert into public.regras_notificacao (nome, tipo_registro, evento, destinatarios, canais)
values ('Regra LIM P1 ERP', 'incidente', 'criado', '{responsavel}', '{email,app}'),
       ('Regra LIM nota', null, 'nota_privada', '{grupo_atribuido}', '{app}');
select set_config('lim.r_erp', (select id::text from public.regras_notificacao where nome = 'Regra LIM P1 ERP'), false);
select set_config('lim.r_nota', (select id::text from public.regras_notificacao where nome = 'Regra LIM nota'), false);
select set_config('lim.v_nota', (select atualizado_em::text from public.regras_notificacao where nome = 'Regra LIM nota'), false);
select set_config('lim.v_w', '', false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('lim.a0', public.ler_alcance_regra_notificacao(current_setting('lim.r_erp')::bigint)::text, false);
select teste.ok('LIM06a a regra nasce sem condição nem extra',
  current_setting('lim.a0')::jsonb -> 'condicoes' = '{}'::jsonb and current_setting('lim.a0')::jsonb -> 'pessoas' = '[]'::jsonb
  and current_setting('lim.a0')::jsonb -> 'grupos' = '[]'::jsonb and not (current_setting('lim.a0')::jsonb ->> 'dono_servico')::boolean);
select teste.erro('LIM06b condição fora do formato recusada antes do banco gravar',
  format($q$select public.definir_alcance_regra_notificacao(%s, %L, '{"tipo": ["incidente"]}', '{}', '{}', false)$q$,
    current_setting('lim.r_erp'), current_setting('lim.a0')::jsonb ->> 'atualizado_em'), '22023');
select teste.erro('LIM06c pessoa inexistente recusada',
  format($q$select public.definir_alcance_regra_notificacao(%s, %L, '{}', array['c7000000-0000-0000-0000-0000000000ff']::uuid[], '{}', false)$q$,
    current_setting('lim.r_erp'), current_setting('lim.a0')::jsonb ->> 'atualizado_em'), '22023');
select teste.erro('LIM06d grupo inexistente recusado',
  format($q$select public.definir_alcance_regra_notificacao(%s, %L, '{}', '{}', array[-1]::bigint[], false)$q$,
    current_setting('lim.r_erp'), current_setting('lim.a0')::jsonb ->> 'atualizado_em'), '22023');
select teste.erro('LIM06e versão velha recusada',
  format($q$select public.definir_alcance_regra_notificacao(%s, now() - interval '1 day', '{}', '{}', '{}', false)$q$,
    current_setting('lim.r_erp')), '40001');
select teste.erro('LIM06f regra inexistente', $q$select public.ler_alcance_regra_notificacao(-1)$q$, 'P0002');
select teste.erro('LIM06g regra de nota privada não aceita destinatário extra',
  format($q$select public.definir_alcance_regra_notificacao(%s, %L, '{}', array[%L]::uuid[], '{}', false)$q$,
    current_setting('lim.r_nota'), current_setting('lim.v_nota'), :'extra'), '23514');
select set_config('lim.a1', public.definir_alcance_regra_notificacao(current_setting('lim.r_erp')::bigint,
  (current_setting('lim.a0')::jsonb ->> 'atualizado_em')::timestamptz,
  jsonb_build_object('prioridades', jsonb_build_array('P1'), 'servicos', jsonb_build_array(current_setting('lim.s_erp')::bigint)),
  array[:'extra', :'fora', :'inativo', :'extra']::uuid[],
  array[current_setting('lim.g_redes')::bigint, current_setting('lim.g_banco')::bigint], true)::text, false);
select teste.ok('LIM06h grava condições, pessoas sem repetição, grupos e o dono do serviço',
  current_setting('lim.a1')::jsonb -> 'condicoes' -> 'prioridades' = '["P1"]'::jsonb
  and jsonb_array_length(current_setting('lim.a1')::jsonb -> 'pessoas') = 3
  and jsonb_array_length(current_setting('lim.a1')::jsonb -> 'grupos') = 2
  and (current_setting('lim.a1')::jsonb ->> 'dono_servico')::boolean
  and not (current_setting('lim.a1')::text like '%exemplo.invalid%'));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- LIM07: o alcance decide quem recebe no despacho (RF-Z05, RF-Z06)
-- ---------------------------------------------------------------------
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, ator_id)
select current_setting('lim.t_' || k)::bigint, 'criado', 'publica', 'Evento LIM07 ' || k, :'ator'
  from unnest(array['p1erp', 'p2erp', 'p1portal']) k;
create temp table lim_reserva as
select current_setting('lim.t_' || k)::bigint as tarefa, k, r
  from unnest(array['p1erp', 'p2erp', 'p1portal']) k, privado.reservar_eventos(50, current_setting('lim.t_' || k)::bigint) r
 where r -> 'evento' ->> 'resumo' like 'Evento LIM07%';
create function pg_temp.recebe(p_k text, p_uid uuid) returns boolean language sql as $$
  select exists (select 1 from lim_reserva x, jsonb_array_elements(x.r -> 'destinatarios') d
                  where x.k = p_k and (d ->> 'perfil_id')::uuid = p_uid);
$$;
select teste.ok('LIM07a INC P1 do ERP: a dona do serviço, a pessoa extra e o grupo de destino recebem',
  pg_temp.recebe('p1erp', :'dona') and pg_temp.recebe('p1erp', :'extra'));
select teste.ok('LIM07b INC P2 do mesmo serviço e INC P1 de outro serviço: nenhum extra',
  not pg_temp.recebe('p2erp', :'dona') and not pg_temp.recebe('p2erp', :'extra')
  and not pg_temp.recebe('p1portal', :'dona') and not pg_temp.recebe('p1portal', :'extra'));
select teste.ok('LIM07c o autor do evento não recebe, mesmo membro do grupo de destino',
  not pg_temp.recebe('p1erp', :'ator'));
select teste.ok('LIM07d pessoa inativa, pessoa sem acesso ao registro e membro de grupo sem acesso não recebem',
  not pg_temp.recebe('p1erp', :'inativo') and not pg_temp.recebe('p1erp', :'fora') and not pg_temp.recebe('p1erp', :'membro')
  and (select (r ->> 'suprimidos')::integer from lim_reserva where k = 'p1erp') >= 3);
select teste.ok('LIM07e o extra recebe pelos canais da regra',
  exists (select 1 from lim_reserva x, jsonb_array_elements(x.r -> 'destinatarios') d
           where x.k = 'p1erp' and (d ->> 'perfil_id')::uuid = :'extra' and d -> 'canais' = '["app", "email"]'::jsonb));
update public.eventos_atividade set despachado_em = now() where resumo like 'Evento LIM07%';

-- ---------------------------------------------------------------------
-- LIM08: guarda das condições, também para o dono (RF-Z04; Prova 20).
-- Se o ataque passar, o efeito é desfeito.
-- ---------------------------------------------------------------------
select teste.erro('LIM08a o dono grava condição com chave desconhecida',
  format($q$do $x$ begin
    update public.regras_notificacao set condicoes = '{"solicitante": ["x"]}' where id = %s;
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('lim.r_erp')), '23514');
select teste.erro('LIM08b o dono grava lista vazia',
  format($q$do $x$ begin
    update public.regras_notificacao set condicoes = '{"grupos": []}' where id = %s;
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('lim.r_erp')), '23514');
select teste.erro('LIM08c o dono grava prioridade fora da matriz',
  format($q$do $x$ begin
    update public.regras_notificacao set condicoes = '{"prioridades": ["P9"]}' where id = %s;
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('lim.r_erp')), '23514');
select teste.erro('LIM08d o dono grava id em texto',
  $q$do $x$ begin
    insert into public.regras_notificacao (nome, evento, destinatarios, canais, condicoes)
    values ('Ataque LIM', 'criado', '{responsavel}', '{app}', '{"servicos": ["1 or true"]}');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('LIM08e o dono grava lista no lugar do objeto',
  format($q$do $x$ begin
    update public.regras_notificacao set condicoes = '[1]' where id = %s;
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('lim.r_erp')), '23514');

-- ---------------------------------------------------------------------
-- LIM09: filtro por grupo no webhook de saída (RF-Z08)
-- ---------------------------------------------------------------------
insert into public.webhooks_saida (nome, url, segredo_cifrado, segredo_nonce, eventos) values
 ('Redes LIM', 'https://hooks.exemplo.com.br/lim', '\xab', decode(repeat('01', 12), 'hex'), array['incidente.criado']),
 ('Inativo LIM', 'https://hooks.exemplo.com.br/lim2', '\xab', decode(repeat('01', 12), 'hex'), array['incidente.criado']);
update public.webhooks_saida set estado = 'desativada' where nome = 'Inativo LIM';
select set_config('lim.w', (select id::text from public.webhooks_saida where nome = 'Redes LIM'), false);
select set_config('lim.w_off', (select id::text from public.webhooks_saida where nome = 'Inativo LIM'), false);
select set_config('lim.v_w', (select atualizado_em::text from public.webhooks_saida where nome = 'Redes LIM'), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('LIM09a grupo inexistente recusado',
  format($q$select public.definir_grupos_webhook_saida(%s, array[-5]::bigint[], %L)$q$, current_setting('lim.w'),
    current_setting('lim.v_w')), '22023');
select teste.erro('LIM09b versão velha recusada',
  format($q$select public.definir_grupos_webhook_saida(%s, '{}', now() - interval '1 day')$q$, current_setting('lim.w')), '40001');
select set_config('lim.wg', public.definir_grupos_webhook_saida(current_setting('lim.w')::bigint,
  array[current_setting('lim.g_redes')::bigint, current_setting('lim.g_redes')::bigint],
  (public.ler_grupos_webhook_saida(current_setting('lim.w')::bigint) ->> 'atualizado_em')::timestamptz)::text, false);
select teste.ok('LIM09c grava os grupos sem repetição e devolve os nomes',
  current_setting('lim.wg')::jsonb -> 'grupos' = jsonb_build_array(jsonb_build_object('id', current_setting('lim.g_redes')::bigint,
                                                                                     'nome', 'Redes LIM')));
reset role;
select set_config('request.jwt.claims', '', false);
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo)
values (current_setting('lim.t_banco')::bigint, 'criado', 'publica', 'Evento LIM09 banco'),
       (current_setting('lim.t_p2erp')::bigint, 'criado', 'publica', 'Evento LIM09 redes');
select set_config('lim.n_banco', privado.enfileirar_webhooks((select id from public.eventos_atividade where resumo = 'Evento LIM09 banco'))::text, false);
select set_config('lim.n_redes', privado.enfileirar_webhooks((select id from public.eventos_atividade where resumo = 'Evento LIM09 redes'))::text, false);
select teste.ok('LIM09d registro de outro grupo não vai à assinatura filtrada',
  not exists (select 1 from public.entregas_webhook e join public.eventos_atividade a on a.id_evento = e.id_evento
               where a.resumo = 'Evento LIM09 banco' and e.webhook_id = current_setting('lim.w')::bigint));
select teste.ok('LIM09e registro do grupo filtrado vai',
  exists (select 1 from public.entregas_webhook e join public.eventos_atividade a on a.id_evento = e.id_evento
           where a.resumo = 'Evento LIM09 redes' and e.webhook_id = current_setting('lim.w')::bigint));
update public.eventos_atividade set despachado_em = now() where resumo like 'Evento LIM09%';

-- ---------------------------------------------------------------------
-- LIM10: enviar teste do modelo e do webhook (RF-Z09, RF-Z10)
-- ---------------------------------------------------------------------
select set_config('lim.m_aviso', (select id::text from public.modelos_mensagem where codigo = 'aviso_conta_email'), false);
select set_config('lim.m_outro', coalesce((select min(id)::text from public.modelos_mensagem where canal <> 'email'), ''), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('lim.t1', public.enviar_teste_modelo(current_setting('lim.m_aviso')::bigint)::text, false);
select teste.erro('LIM10a modelo que não é de e-mail recusado',
  format($q$select public.enviar_teste_modelo(%s)$q$, coalesce(nullif(current_setting('lim.m_outro'), ''), '-1')),
  case when current_setting('lim.m_outro') <> '' then '22023' else 'P0002' end);
select teste.erro('LIM10b modelo inexistente', $q$select public.enviar_teste_modelo(-1)$q$, 'P0002');
select set_config('lim.tw', public.enviar_evento_teste_webhook(current_setting('lim.w')::bigint)::text, false);
select teste.erro('LIM10c webhook inativo recusado',
  format($q$select public.enviar_evento_teste_webhook(%s)$q$, current_setting('lim.w_off')), '22023');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('LIM10d o teste vai ao e-mail do próprio administrador, renderizado com valores de exemplo',
  exists (select 1 from public.fila_envios f
           where f.tipo_evento = 'notificacao.teste' and f.destinatario_id = :'adm'
             and f.destino = 'lim01@exemplo.invalid' and f.assunto like '[Teste] %' -- scan-secrets:allow (fixture fictícia)
             and f.corpo like '%Este é um envio de teste.%' and f.corpo not like '%{{%'));
select teste.ok('LIM10e o evento de teste do webhook tem carga sintética, sem registro',
  exists (select 1 from public.entregas_webhook e
           where e.webhook_id = current_setting('lim.w')::bigint and e.evento = 'feedsm.teste' and e.tarefa_id is null
             and (e.carga ->> 'teste')::boolean and e.estado = 'pendente'));
select teste.ok('LIM10f feedsm.teste não é assinável',
  (select count(*) from public.webhooks_saida where 'feedsm.teste' = any (eventos)) = 0
  and teste.bloqueio($q$update public.webhooks_saida set eventos = array['feedsm.teste'] where nome = 'Redes LIM'$q$) = 'erro 23514');
select teste.ok('LIM10g os testes viram ACAO na trilha',
  exists (select 1 from public.auditoria where operacao = 'ACAO' and acao = 'modelo_testado' and ator_id = :'adm')
  and exists (select 1 from public.auditoria where operacao = 'ACAO' and acao = 'webhook_testado' and ator_id = :'adm'
                and registro_id = current_setting('lim.w')));

-- ---------------------------------------------------------------------
-- LIM11: reenvio e canal com problema (RF-Z11 a RF-Z13)
-- ---------------------------------------------------------------------
insert into public.fila_envios (tipo_evento, canal, destino, destinatario_id, assunto, corpo, estado, tentativas, ultimo_erro)
values ('incidente.criado', 'email', 'lim05@exemplo.invalid', :'extra', 'Definitiva LIM', 'Corpo', 'dead_letter', 1, 'resend:422'), -- scan-secrets:allow (fixture fictícia)
       ('incidente.criado', 'email', 'lim05@exemplo.invalid', :'extra', 'Enviado LIM', 'Corpo', 'enviado', 1, null), -- scan-secrets:allow (fixture fictícia)
       ('incidente.criado', 'email', 'lim05@exemplo.invalid', :'extra', 'Pendente LIM', 'Corpo', 'pendente', 0, null); -- scan-secrets:allow (fixture fictícia)
select set_config('lim.f_' || x.k, (select id::text from public.fila_envios where assunto = x.n), false)
  from (values ('def', 'Definitiva LIM'), ('env', 'Enviado LIM'), ('pend', 'Pendente LIM')) x (k, n);
select teste.ok('LIM11a só marca linha de e-mail em dead_letter com destinatário',
  privado.marcar_canal_com_problema(current_setting('lim.f_def')::bigint, 'resend:422')
  and not privado.marcar_canal_com_problema(current_setting('lim.f_pend')::bigint, 'x')
  and not privado.marcar_canal_com_problema(-1, 'x'));
set role authenticated;
select teste.como(:'aud', 'aal2');
select set_config('lim.cp', public.ler_canais_com_problema()::text, false);
select teste.ok('LIM11b a leitura mostra nome, canal e código, sem endereço',
  exists (select 1 from jsonb_array_elements(current_setting('lim.cp')::jsonb) c
           where (c ->> 'usuario_id')::uuid = :'extra' and c ->> 'canal' = 'email' and c ->> 'codigo' = 'resend:422'
             and c ->> 'nome' = 'Pessoa LIM 05')
  and current_setting('lim.cp') not like '%exemplo.invalid%');
select teste.como(:'adm', 'aal2');
select teste.erro('LIM11c envio já enviado não é reenviável',
  format($q$select public.reenviar_envio(%s)$q$, current_setting('lim.f_env')), '22023');
select teste.erro('LIM11d envio pendente não é reenviável',
  format($q$select public.reenviar_envio(%s)$q$, current_setting('lim.f_pend')), '22023');
select teste.erro('LIM11e envio inexistente', $q$select public.reenviar_envio(-1)$q$, 'P0002');
select set_config('lim.re', public.reenviar_envio(current_setting('lim.f_def')::bigint)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('LIM11f o reenvio volta a linha a pendente com zero tentativas e desmarca o canal',
  (select estado || ':' || tentativas from public.fila_envios where id = current_setting('lim.f_def')::bigint) = 'pendente:0'
  and not exists (select 1 from privado.canais_com_problema where usuario_id = :'extra'));
select teste.ok('LIM11g o reenvio vira ACAO na trilha, sem endereço nem corpo',
  exists (select 1 from public.auditoria where operacao = 'ACAO' and acao = 'envio_reenviado' and ator_id = :'adm'
            and registro_id = current_setting('lim.f_def'))
  and not exists (select 1 from public.auditoria where acao = 'envio_reenviado'
                    and (coalesce(depois, '{}')::text like '%exemplo.invalid%' or coalesce(depois, '{}')::text like '%Corpo%')));
update public.fila_envios set estado = 'dead_letter' where id = current_setting('lim.f_def')::bigint;
select set_config('lim.m2', privado.marcar_canal_com_problema(current_setting('lim.f_def')::bigint, 'resend:422')::text, false);
update public.fila_envios set estado = 'enviando' where id = current_setting('lim.f_pend')::bigint;
update public.fila_envios set estado = 'enviado' where id = current_setting('lim.f_pend')::bigint;
select teste.ok('LIM11h o próximo envio bem-sucedido ao mesmo destinatário desmarca o canal',
  current_setting('lim.m2')::boolean and not exists (select 1 from privado.canais_com_problema where usuario_id = :'extra'));
select set_config('lim.m3', privado.marcar_canal_com_problema(current_setting('lim.f_def')::bigint, 'resend:422')::text, false);
update public.perfis set anonimizado_em = now() where id = :'fora';
insert into privado.canais_com_problema (usuario_id, canal, codigo) values (:'fora', 'email', 'resend:422');
update public.perfis set anonimizado_em = null where id = :'fora';
update public.perfis set anonimizado_em = now() where id = :'fora';
select teste.ok('LIM11i a anonimização tira a marca da pessoa',
  current_setting('lim.m3')::boolean and not exists (select 1 from privado.canais_com_problema where usuario_id = :'fora'));
delete from privado.canais_com_problema where usuario_id = :'extra';

-- ---------------------------------------------------------------------
-- LIM12: o limite de 5 testes por hora mora no banco (R0017-01; Prova 21).
-- O LIM10 já gastou dois (um de cada); o limite é dos dois juntos.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('lim.t12', (select count(public.enviar_teste_modelo(current_setting('lim.m_aviso')::bigint))
                                from generate_series(1, 3))::text, false);
select teste.erro('LIM12a o sexto teste da hora pelo modelo é recusado pela RPC, sem a Server Action',
  format($q$select public.enviar_teste_modelo(%s)$q$, current_setting('lim.m_aviso')), '54000');
select teste.erro('LIM12b o sexto teste da hora pelo webhook também (os dois contam juntos)',
  format($q$select public.enviar_evento_teste_webhook(%s)$q$, current_setting('lim.w')), '54000');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('LIM12c só os cinco testes da hora chegaram à fila e às entregas',
  current_setting('lim.t12') = '3'
  and (select count(*) from public.fila_envios where tipo_evento = 'notificacao.teste' and destinatario_id = :'adm') = 4
  and (select count(*) from public.entregas_webhook
        where webhook_id = current_setting('lim.w')::bigint and evento = 'feedsm.teste') = 1);

-- ---------------------------------------------------------------------
-- LIM13: o reenvio confere o destinatário de novo e passa pelo limite
-- (R0017-02; Prova 22)
-- ---------------------------------------------------------------------
insert into public.fila_envios (tipo_evento, canal, destino, destinatario_id, tarefa_id, assunto, corpo, estado, tentativas, ultimo_erro, criado_em)
values ('incidente.criado', 'email', 'lim07@exemplo.invalid', :'inativo', null, 'Reenvio inativo LIM13', 'Corpo', 'dead_letter', 1, 'x', now() - interval '1 day'), -- scan-secrets:allow (fixture fictícia)
       ('incidente.criado', 'email', 'lim08@exemplo.invalid', :'membro', current_setting('lim.t_p1erp')::bigint, -- scan-secrets:allow (fixture fictícia)
        'Reenvio sem acesso LIM13', 'Corpo', 'dead_letter', 1, 'x', now() - interval '1 day'),
       ('incidente.criado', 'email', 'lim02-antigo@exemplo.invalid', :'aud', null, 'Reenvio outro endereço LIM13', 'Corpo', -- scan-secrets:allow (fixture fictícia)
        'falhou', 1, 'x', now() - interval '1 day'),
       ('incidente.criado', 'email', 'lim09@exemplo.invalid', :'sol', current_setting('lim.t_p1erp')::bigint, -- scan-secrets:allow (fixture fictícia)
        'Reenvio acima do limite LIM13', 'Corpo', 'dead_letter', 1, 'x', now() - interval '1 day');
select set_config('lim.f13_' || x.k, (select id::text from public.fila_envios where assunto = x.n), false)
  from (values ('inativo', 'Reenvio inativo LIM13'), ('acesso', 'Reenvio sem acesso LIM13'),
               ('endereco', 'Reenvio outro endereço LIM13'), ('limite', 'Reenvio acima do limite LIM13')) x (k, n);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('lim.re13', jsonb_build_object(
  'inativo', public.reenviar_envio(current_setting('lim.f13_inativo')::bigint),
  'acesso', public.reenviar_envio(current_setting('lim.f13_acesso')::bigint),
  'endereco', public.reenviar_envio(current_setting('lim.f13_endereco')::bigint))::text,
  false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('LIM13a pessoa desativada: o reenvio suprime a linha e responde reenviado falso',
  (select estado || ':' || motivo_supressao from public.fila_envios where assunto = 'Reenvio inativo LIM13') = 'suprimida:destinatario_inativo'
  and current_setting('lim.re13')::jsonb -> 'inativo' = '{"reenviado": false}'::jsonb);
select teste.ok('LIM13b pessoa sem acesso ao registro hoje: o reenvio suprime',
  (select estado from public.fila_envios where assunto = 'Reenvio sem acesso LIM13') = 'suprimida'
  and current_setting('lim.re13')::jsonb -> 'acesso' = '{"reenviado": false}'::jsonb);
select teste.ok('LIM13c endereço que não é mais o do perfil: o reenvio suprime',
  (select estado from public.fila_envios where assunto = 'Reenvio outro endereço LIM13') = 'suprimida'
  and current_setting('lim.re13')::jsonb -> 'endereco' = '{"reenviado": false}'::jsonb);
-- Na mesma transação (o mesmo now()): 20 linhas da hora e o reenvio da de ontem.
begin;
insert into public.fila_envios (tipo_evento, canal, destino, assunto, corpo)
select 'incidente.atribuido', 'email', 'lim09@exemplo.invalid', 'Assunto LIM13', 'Corpo LIM' from generate_series(1, 20); -- scan-secrets:allow (fixture fictícia)
set local role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('lim.re13d', public.reenviar_envio(current_setting('lim.f13_limite')::bigint)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('lim.e13d', (select estado || ':' || motivo_supressao || ':' || (criado_em = now())::text
  from public.fila_envios where assunto = 'Reenvio acima do limite LIM13'), false);
commit;
select teste.ok('LIM13d o reenvio de e-mail conta como envio novo: acima de 20 na hora atual fica retido',
  current_setting('lim.e13d') = 'retida:limite_por_hora:true'
  and current_setting('lim.re13d')::jsonb = '{"reenviado": true}'::jsonb);
-- LIM13e (R0017-11; Prova 29): a linha agrupada pelo despacho leva um
-- evento interno em detalhes.eventos, além do público da linha. A
-- solicitante vê o registro, mas não o interno: o reenvio suprime. A linha
-- só com eventos públicos (e um elemento que não é id) continua reenviada.
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, despachado_em)
values (current_setting('lim.t_p1erp')::bigint, 'nota_publica', 'publica', 'Evento LIM13e público 1', now()),
       (current_setting('lim.t_p1erp')::bigint, 'nota_publica', 'publica', 'Evento LIM13e público 2', now()),
       (current_setting('lim.t_p1erp')::bigint, 'sla_violado', 'interna', 'Evento LIM13e interno', now());
select set_config('lim.ev13e_' || x.k, (select id_evento::text from public.eventos_atividade where resumo = x.n), false)
  from (values ('p1', 'Evento LIM13e público 1'), ('p2', 'Evento LIM13e público 2'),
               ('int', 'Evento LIM13e interno')) x (k, n);
insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, tarefa_id, assunto, corpo,
                                estado, tentativas, ultimo_erro, criado_em, detalhes)
values (current_setting('lim.ev13e_p1')::uuid, 'incidente.nota_publica', 'email', 'lim09@exemplo.invalid', :'sol', -- scan-secrets:allow (fixture fictícia)
        current_setting('lim.t_p1erp')::bigint, 'Reenvio agrupado interno LIM13e', 'Corpo', 'dead_letter', 1, 'x',
        now() - interval '1 day',
        jsonb_build_object('eventos', jsonb_build_array(current_setting('lim.ev13e_p1'), current_setting('lim.ev13e_int')))),
       (current_setting('lim.ev13e_p2')::uuid, 'incidente.nota_publica', 'email', 'lim09@exemplo.invalid', :'sol', -- scan-secrets:allow (fixture fictícia)
        current_setting('lim.t_p1erp')::bigint, 'Reenvio agrupado público LIM13e', 'Corpo', 'dead_letter', 1, 'x',
        now() - interval '1 day',
        jsonb_build_object('eventos', jsonb_build_array(current_setting('lim.ev13e_p2'), 'lixo')));
select set_config('lim.f13e_' || x.k, (select id::text from public.fila_envios where assunto = x.n), false)
  from (values ('interno', 'Reenvio agrupado interno LIM13e'), ('publico', 'Reenvio agrupado público LIM13e')) x (k, n);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('lim.re13e', jsonb_build_object(
  'interno', public.reenviar_envio(current_setting('lim.f13e_interno')::bigint),
  'publico', public.reenviar_envio(current_setting('lim.f13e_publico')::bigint))::text,
  false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('LIM13e evento interno agrupado na linha: quem não lê o interno hoje não recebe de novo',
  (select estado || ':' || motivo_supressao from public.fila_envios where assunto = 'Reenvio agrupado interno LIM13e') = 'suprimida:destinatario_inativo'
  and current_setting('lim.re13e')::jsonb -> 'interno' = '{"reenviado": false}'::jsonb
  and current_setting('lim.re13e')::jsonb -> 'publico' = '{"reenviado": true}'::jsonb,
  current_setting('lim.re13e'));

-- ---------------------------------------------------------------------
-- LIM14: a trava por endereço nunca espera (R0017-03) e vale na corrida
-- (R0017-06). Duas conexões de verdade pelo dblink (contrib do Postgres),
-- com horas fixas. Provas 23 (trava que espera: deadlock) e 24 (sem trava).
-- ---------------------------------------------------------------------
create extension if not exists dblink;
select set_config('lim.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect('lim_c1', current_setting('lim.conexao'));
select dblink_connect('lim_c2', current_setting('lim.conexao'));
select dblink_exec('lim_c1', 'set lock_timeout = ''10s''');
select dblink_exec('lim_c2', 'set lock_timeout = ''10s''');
create function pg_temp.linhas(p_destino text, p_n integer, p_hora text) returns text language sql as $$
  select format($i$insert into public.fila_envios (tipo_evento, canal, destino, assunto, corpo, criado_em)
                   select 'incidente.atribuido', 'email', %L, 'Corrida LIM14', 'Corpo', %L::timestamptz
                     from generate_series(1, %s)$i$, p_destino, p_hora, p_n);
$$;
create function pg_temp.resultado(p_conexao text) returns text language plpgsql as $$
declare
  v text;
begin
  select x into v from dblink_get_result(p_conexao, false) as t (x text);
  perform 1 from dblink_get_result(p_conexao, false) as t (x text);
  return coalesce(v, '') || '|' || dblink_error_message(p_conexao);
end;
$$;
-- LIM14a: a conexão 1 grava 15 sem confirmar; a 2 tenta mais 15 para o mesmo
-- endereço e só conta depois que a 1 confirma.
select dblink_exec('lim_c1', 'begin');
select dblink_exec('lim_c1', pg_temp.linhas('lim-corrida@exemplo.invalid', 15, '2026-01-05 12:00:00+00')); -- scan-secrets:allow (fixture fictícia)
select dblink_send_query('lim_c2', pg_temp.linhas('lim-corrida@exemplo.invalid', 15, '2026-01-05 12:00:00+00')); -- scan-secrets:allow (fixture fictícia)
select pg_sleep(0.3);
select dblink_exec('lim_c1', 'commit');
select set_config('lim.c14a', pg_temp.resultado('lim_c2'), false);
select teste.ok('LIM14a duas transações simultâneas de 15 e-mails para o mesmo endereço: 20 pendentes e 10 retidas',
  (select count(*) filter (where estado = 'pendente') || ':' || count(*) filter (where estado = 'retida')
     from public.fila_envios where destino = 'lim-corrida@exemplo.invalid') = '20:10', -- scan-secrets:allow (fixture fictícia)
  current_setting('lim.c14a'));
-- LIM14b: A depois B na conexão 1, B depois A na 2, ao mesmo tempo.
select dblink_exec('lim_c1', 'begin');
select dblink_exec('lim_c2', 'begin');
select dblink_exec('lim_c1', pg_temp.linhas('lim-ida@exemplo.invalid', 1, '2026-01-05 13:00:00+00')); -- scan-secrets:allow (fixture fictícia)
select dblink_exec('lim_c2', pg_temp.linhas('lim-volta@exemplo.invalid', 1, '2026-01-05 13:00:00+00')); -- scan-secrets:allow (fixture fictícia)
select dblink_send_query('lim_c1', pg_temp.linhas('lim-volta@exemplo.invalid', 1, '2026-01-05 13:00:00+00')); -- scan-secrets:allow (fixture fictícia)
select dblink_send_query('lim_c2', pg_temp.linhas('lim-ida@exemplo.invalid', 1, '2026-01-05 13:00:00+00')); -- scan-secrets:allow (fixture fictícia)
select set_config('lim.c14b', pg_temp.resultado('lim_c1') || ' / ' || pg_temp.resultado('lim_c2'), false);
select dblink_exec('lim_c1', 'commit');
select dblink_exec('lim_c2', 'commit');
select teste.ok('LIM14b endereços em ordem inversa em duas transações: nenhum deadlock, as duas linhas em disputa ficam retidas por trava ocupada',
  current_setting('lim.c14b') = 'INSERT 0 1|OK / INSERT 0 1|OK'
  and (select count(*) from public.fila_envios where destino in ('lim-ida@exemplo.invalid', 'lim-volta@exemplo.invalid') -- scan-secrets:allow (fixture fictícia)
         and estado = 'retida' and motivo_supressao = 'limite_trava_ocupada') = 2
  and (select count(*) from public.fila_envios where destino in ('lim-ida@exemplo.invalid', 'lim-volta@exemplo.invalid') -- scan-secrets:allow (fixture fictícia)
         and estado = 'pendente') = 2,
  current_setting('lim.c14b'));
select dblink_disconnect('lim_c1');
select dblink_disconnect('lim_c2');
-- LIM14c: o tique decide de novo a retida por trava ocupada, na hora dela.
insert into public.fila_envios (tipo_evento, canal, destino, assunto, corpo, estado, motivo_supressao, criado_em)
values ('incidente.atribuido', 'email', 'lim-trava@exemplo.invalid', 'Trava cabe LIM14c', 'Corpo', 'retida', 'limite_trava_ocupada', -- scan-secrets:allow (fixture fictícia)
        '2026-01-05 13:10:00+00'),
       ('incidente.atribuido', 'email', 'lim-a@exemplo.invalid', 'Trava não cabe LIM14c', 'Corpo', 'retida', 'limite_trava_ocupada', -- scan-secrets:allow (fixture fictícia)
        '2026-01-05 10:58:00+00');
select set_config('lim.r14c', privado.gerar_resumos_email('2026-01-05 10:59:00+00')::text, false);
select teste.ok('LIM14c o tique decide de novo a retida por trava ocupada: cabe, volta a pendente; não cabe, espera o resumo da hora',
  (select estado || ':' || coalesce(motivo_supressao, '') from public.fila_envios where assunto = 'Trava cabe LIM14c') = 'pendente:'
  and (select estado || ':' || motivo_supressao from public.fila_envios where assunto = 'Trava não cabe LIM14c') = 'retida:limite_por_hora'
  and not exists (select 1 from public.fila_envios where motivo_supressao = 'limite_trava_ocupada' and estado = 'retida'
                     and destino in ('lim-trava@exemplo.invalid', 'lim-a@exemplo.invalid', -- scan-secrets:allow (fixture fictícia)
                                     'lim-ida@exemplo.invalid', 'lim-volta@exemplo.invalid'))); -- scan-secrets:allow (fixture fictícia)
-- LIM14d (R0017-06): fora de READ COMMITTED a conta não enxergaria a outra
-- transação; a linha é retida como trava ocupada e o tique decide.
begin isolation level repeatable read;
select set_config('lim.rr', pg_temp.email('lim-rr@exemplo.invalid', 'incidente.atribuido', '2026-01-05 14:00:00+00'), false); -- scan-secrets:allow (fixture fictícia)
commit;
select teste.ok('LIM14d em REPEATABLE READ o e-mail que conta fica retido por trava ocupada',
  current_setting('lim.rr') = 'retida'
  and (select motivo_supressao from public.fila_envios where destino = 'lim-rr@exemplo.invalid') = 'limite_trava_ocupada'); -- scan-secrets:allow (fixture fictícia)

-- ---------------------------------------------------------------------
-- LIM15: o aviso de segurança da conta e a aprovação repassada não contam
-- (R0017-04; Prova 25). As linhas dos arquivos anteriores
-- (administracao.sql e contas.sql) já saíram pelos caminhos reais.
-- ---------------------------------------------------------------------
select teste.ok('LIM15a "Papéis de administração alterados" sai como conta.seguranca',
  exists (select 1 from public.fila_envios where tipo_evento = 'conta.seguranca' and corpo like '%agora são:%')
  and not exists (select 1 from public.fila_envios where tipo_evento = 'conta.aviso' and corpo like '%agora são:%'));
select teste.ok('LIM15b "Nova aprovação" do repasse sai como aprovacao.repassada',
  exists (select 1 from public.fila_envios where tipo_evento = 'aprovacao.repassada'
            and corpo like '%chegou a você porque o aprovador anterior foi desativado%')
  and not exists (select 1 from public.fila_envios where tipo_evento = 'conta.aviso'
                    and corpo like '%chegou a você porque o aprovador anterior foi desativado%'));
select set_config('lim.e15', (select string_agg(pg_temp.email('lim-seg@exemplo.invalid', 'conta.aviso', -- scan-secrets:allow (fixture fictícia)
  timestamptz '2026-01-05 15:00:00+00' + make_interval(mins => i)), ',') from generate_series(0, 19) i), false);
select teste.ok('LIM15c depois de 20 e-mails na hora, o aviso de segurança e a aprovação repassada continuam pendentes',
  pg_temp.email('lim-seg@exemplo.invalid', 'conta.seguranca', '2026-01-05 15:30:00+00') = 'pendente' -- scan-secrets:allow (fixture fictícia)
  and pg_temp.email('lim-seg@exemplo.invalid', 'aprovacao.repassada', '2026-01-05 15:31:00+00') = 'pendente' -- scan-secrets:allow (fixture fictícia)
  and not privado.email_conta_no_limite('conta.seguranca', null));

-- ---------------------------------------------------------------------
-- LIM17: o aviso de segurança da conta sem rajada (R0017-12; Prova 30).
-- Por destinatário e pessoa afetada, um e-mail a cada 10 minutos; os
-- seguintes da janela ficam na fila como suprimidos e o aviso no app sai
-- sempre. As 30 chamadas da sondagem T18, numa transação.
-- ---------------------------------------------------------------------
\set alvo  'c7000000-0000-0000-0000-000000000010'
\set alvo2 'c7000000-0000-0000-0000-000000000011'
insert into auth.users (id, email)
select u::uuid, 'lim' || right(u, 2) || '@exemplo.invalid' from unnest(array[:'alvo', :'alvo2']) u; -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa LIM ' || right(u, 2), 'lim' || right(u, 2) || '@exemplo.invalid' from unnest(array[:'alvo', :'alvo2']) u; -- scan-secrets:allow (fixture fictícia)
create function pg_temp.seguranca(p_afetado uuid) returns table (destinatario_id uuid, pendentes bigint, suprimidas bigint, app bigint)
language sql as $$
  select f.destinatario_id,
         count(*) filter (where f.estado = 'pendente'),
         count(*) filter (where f.estado = 'suprimida' and f.motivo_supressao = 'seguranca_na_janela'),
         (select count(*) from public.notificacoes_app n
           where n.destinatario_id = f.destinatario_id and n.titulo = 'Papéis de administração alterados'
             and (n.texto like 'Os papéis de ' || (select nome from public.perfis where id = p_afetado) || ' agora são:%'
                  or n.texto like 'Os papéis da conta ' || (select email from public.perfis where id = p_afetado) || ' agora são:%'))
    from public.fila_envios f
   where f.canal = 'email' and f.tipo_evento = 'conta.seguranca' and f.detalhes ->> 'pessoa_afetada' = p_afetado::text
   group by f.destinatario_id;
$$;
begin;
set local role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('lim.n17', count(public.definir_papeis_usuario(:'alvo',
  case when i % 2 = 1 then array['auditor'] else '{}'::text[] end, true))::text, false)
  from generate_series(1, 30) i;
reset role;
select set_config('request.jwt.claims', '', false);
commit;
select teste.ok('LIM17a 30 trocas de papel em seguida: cada administrador recebe um e-mail, 29 ficam suprimidos na janela e o app recebe os 30 avisos',
  current_setting('lim.n17') = '30'
  and (select count(*) from pg_temp.seguranca(:'alvo')) > 0
  and not exists (select 1 from pg_temp.seguranca(:'alvo') s where s.pendentes <> 1 or s.suprimidas <> 29 or s.app <> 30),
  (select string_agg(pendentes || '/' || suprimidas || '/' || app, ' ') from pg_temp.seguranca(:'alvo')));
-- A janela passa (a hora de criação e, desde a 0.20.3, o último e-mail em
-- privado.janelas_de_aviso recuam 11 minutos) e outra troca chega; logo
-- depois, a troca de outra pessoa afetada.
update public.fila_envios set criado_em = criado_em - interval '11 minutes'
 where tipo_evento = 'conta.seguranca' and detalhes ->> 'pessoa_afetada' = :'alvo';
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes'
 where afetado_id = :'alvo';
set role authenticated;
select teste.como_reautenticado(:'adm');
select public.definir_papeis_usuario(:'alvo', array['auditor'], true) is not null;
select public.definir_papeis_usuario(:'alvo2', array['auditor'], true) is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('LIM17b passados 10 minutos, a troca seguinte manda outro e-mail',
  (select count(*) from pg_temp.seguranca(:'alvo')) > 0
  and not exists (select 1 from pg_temp.seguranca(:'alvo') s where s.pendentes <> 2 or s.suprimidas <> 29 or s.app <> 31));
select teste.ok('LIM17c a janela é por pessoa afetada: a troca de outra pessoa na mesma janela manda o próprio e-mail',
  (select count(*) from pg_temp.seguranca(:'alvo2')) > 0
  and (select count(*) from pg_temp.seguranca(:'alvo2')) = (select count(*) from pg_temp.seguranca(:'alvo'))
  and not exists (select 1 from pg_temp.seguranca(:'alvo2') s where s.pendentes <> 1 or s.suprimidas <> 0 or s.app <> 1));

-- ---------------------------------------------------------------------
-- LIM16: o casamento compara os ids como número (R0017-08)
-- ---------------------------------------------------------------------
select teste.ok('LIM16a grupo e serviço em número não canônico (2.0, 2e0) casam como o inteiro',
  privado.regra_casa(format('{"grupos": [%s.0]}', current_setting('lim.g_redes'))::jsonb, current_setting('lim.t_p1erp')::bigint)
  and privado.regra_casa(format('{"servicos": [%se0]}', current_setting('lim.s_erp'))::jsonb, current_setting('lim.t_p1erp')::bigint)
  and privado.condicoes_de_regra_invalidas(format('{"grupos": [%s.0]}', current_setting('lim.g_redes'))::jsonb) is null);
select teste.ok('LIM16b o número não canônico de outro grupo continua não casando',
  not privado.regra_casa(format('{"grupos": [%s.0]}', current_setting('lim.g_banco'))::jsonb, current_setting('lim.t_p1erp')::bigint));

reset role;
select set_config('request.jwt.claims', '', false);
