-- =====================================================================
-- Versão 0.20.3 (PEND-296, PEND-263 e PEND-285): os avisos de segurança
-- da conta que as RPCs mandam (papéis, segundo fator cadastrado, bloqueado
-- e desbloqueado) saem por privado.avisar_seguranca_por_tipo
-- (20261222100000), com texto fixo e a janela de 10 minutos por
-- destinatário, pessoa afetada e tipo em privado.janelas_de_aviso (AVS01
-- em diante).
--   AVS01: o texto fixo, com o modelo aviso_conta_email neutralizado pelo
--     dono (o que a sessão da administração faz sem reautenticação).
--   AVS02: um tipo não segura outro (o desbloqueio não suprime o bloqueio
--     seguinte nem o cadastro do fator, PEND-263).
--   AVS03: o desbloqueio sem tentativa removida não manda e-mail nem abre
--     janela (PEND-285).
--   AVS04: o reenvio de um e-mail antigo não move a janela (R0021-46).
--   AVS05: a função nova recusa tipo desconhecido e não é executável por
--     ninguém além do dono (R0020-21).
-- A Prova 64 remove as cópias dos chamadores (20261222100100 a
-- 20261222100400) e espera as AVS01 a AVS04 e a PRV09i; a 65 lê a janela
-- de fila_envios.criado_em (AVS04); a 66 tira a janela (LIM17a, LIM17b e
-- ENT06c).
-- Roda depois de administracao-telas.sql e antes de configuracao.sql, só
-- com a migração 20261222100000. Não roda o tique: as pessoas daqui não
-- recebem os avisos de texto fixo do relógio dos fatores nem da senha.
-- Fixtures próprias, com o prefixo c2200000 nos UUIDs. Devolve o modelo
-- aviso_conta_email como estava.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm1  'c2200000-0000-0000-0000-000000000001'
\set adm2  'c2200000-0000-0000-0000-000000000002'
\set alvo  'c2200000-0000-0000-0000-000000000003'
\set alvo2 'c2200000-0000-0000-0000-000000000004'
\set alvo3 'c2200000-0000-0000-0000-000000000005'
\set alvo4 'c2200000-0000-0000-0000-000000000006'

reset role;
select set_config('request.jwt.claims', '', false);

insert into auth.users (id, email)
select u::uuid, 'avs' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'adm1', :'adm2', :'alvo', :'alvo2', :'alvo3', :'alvo4']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa AVS ' || right(u, 2), 'avs' || right(u, 2) || chr(64) || 'exemplo.invalid'
  from unnest(array[:'adm1', :'adm2', :'alvo', :'alvo2', :'alvo3', :'alvo4']) u;
insert into public.papeis_usuario (usuario_id, papel) values (:'adm1', 'administrador'), (:'adm2', 'administrador');

-- O modelo neutralizado: assunto e corpo sem as variáveis do aviso.
select set_config('avs.modelo', coalesce((select jsonb_build_object('assunto', assunto, 'corpo', corpo)::text
                                            from public.modelos_mensagem where codigo = 'aviso_conta_email'), ''), false);
update public.modelos_mensagem set assunto = 'FeedSM', corpo = 'Mensagem automática do FeedSM.' where codigo = 'aviso_conta_email';

-- O e-mail mais recente de um tipo (de qualquer um, com p_aviso nulo) para a pessoa.
create function pg_temp.ultimo(p_dest uuid, p_afetado uuid, p_aviso text) returns public.fila_envios
language sql as $$
  select f.* from public.fila_envios f
   where f.canal = 'email' and f.tipo_evento = 'conta.seguranca' and f.destinatario_id = p_dest
     and f.detalhes ->> 'pessoa_afetada' = p_afetado::text
     and (p_aviso is null or coalesce(f.detalhes ->> 'aviso', '') = p_aviso)
   order by f.id desc limit 1;
$$;

-- ---------------------------------------------------------------------
-- O bloqueio, o desbloqueio e o bloqueio seguinte da mesma pessoa.
-- ---------------------------------------------------------------------
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'alvo' from generate_series(1, 50);
select teste.como(:'alvo', 'aal1');
set role authenticated;
select set_config('avs.b1', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select teste.como_reautenticado(:'adm1');
set role authenticated;
select set_config('avs.d1', public.desbloquear_segundo_fator_usuario(:'alvo') ->> 'tentativas_removidas', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS01a o e-mail do bloqueio sai com o texto fixo, com o modelo neutralizado',
  current_setting('avs.b1') = 'true'
  and (select count(*) > 0 and bool_and(f.estado = 'pendente' and f.assunto = 'Verificação em duas etapas bloqueada hoje'
                                         and f.corpo like 'Houve muitas tentativas de código%ficou bloqueada.%'
                                         and f.corpo like '%Mensagem automática do FeedSM.')
         from public.fila_envios f
        where f.destinatario_id = :'alvo' and f.detalhes ->> 'aviso' = 'segundo_fator_bloqueado'),
  current_setting('avs.b1'));
select teste.ok('AVS01b o e-mail do desbloqueio sai com o texto fixo, logo depois do bloqueio',
  current_setting('avs.d1')::integer = 50
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_desbloqueado')).estado = 'pendente'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_desbloqueado')).corpo
        like 'O bloqueio da verificação em duas etapas da sua conta foi retirado por quem administra%',
  current_setting('avs.d1'));

-- Passados os 10 minutos do bloqueio (a janela e a fila recuam 11 minutos),
-- um bloqueio novo, minutos depois do desbloqueio.
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes'
 where afetado_id = :'alvo' and aviso = 'segundo_fator_bloqueado';
update public.fila_envios set criado_em = criado_em - interval '11 minutes'
 where destinatario_id = :'alvo' and detalhes ->> 'aviso' = 'segundo_fator_bloqueado';
insert into public.eventos_limite (chave) select 'segundo_fator_dia:' || :'alvo' from generate_series(1, 50);
select teste.como(:'alvo', 'aal1');
set role authenticated;
select set_config('avs.b2', public.registrar_teto_do_segundo_fator(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS02a o desbloqueio recente não suprime o e-mail do bloqueio seguinte (PEND-263)',
  current_setting('avs.b2') = 'true'
  and (select count(*) from public.fila_envios f
        where f.destinatario_id = :'alvo' and f.detalhes ->> 'aviso' = 'segundo_fator_bloqueado') = 2
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_bloqueado')).estado = 'pendente'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_bloqueado')).criado_em > now() - interval '1 minute',
  current_setting('avs.b2'));

-- O cadastro do fator, logo depois do desbloqueio e do bloqueio (R0020-17).
select set_config('session_replication_role', 'replica', false);
insert into auth.mfa_factors (user_id, factor_type, status, created_at) values (:'alvo', 'totp', 'verified', now() - interval '1 minute');
select set_config('session_replication_role', 'origin', false);
select set_config('request.jwt.claims', json_build_object('sub', :'alvo', 'role', 'authenticated', 'aal', 'aal2',
  'session_id', 'c2200000-5e55-0000-0000-000000000001',
  'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - 5)))::text, false);
set role authenticated;
select set_config('avs.c1', public.registrar_segundo_fator_cadastrado(null)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS01c o e-mail do cadastro do fator sai com o texto fixo',
  current_setting('avs.c1') = 'true'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_cadastrado')).assunto = 'Verificação em duas etapas ativada'
  and (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_cadastrado')).corpo
        like 'Um aplicativo autenticador foi cadastrado na sua conta.%',
  current_setting('avs.c1'));
select teste.ok('AVS02b o desbloqueio e o bloqueio recentes não suprimem o e-mail do cadastro do fator (R0020-17)',
  (pg_temp.ultimo(:'alvo', :'alvo', 'segundo_fator_cadastrado')).estado = 'pendente'
  and (select count(*) from privado.janelas_de_aviso
        where destinatario_id = :'alvo' and afetado_id = :'alvo'
          and ultimo_email_em > now() - interval '10 minutes') = 3);

-- ---------------------------------------------------------------------
-- O aviso dos papéis: a conta pelo e-mail, nunca pelo nome.
-- ---------------------------------------------------------------------
update public.perfis set nome = 'Nome Trocado AVS' where id = :'alvo3';
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.definir_papeis_usuario(:'alvo3', array['auditor'], true) is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS01d o e-mail dos papéis sai com o texto fixo, com o e-mail da conta e sem o nome',
  (select count(*) > 0 and bool_and(f.estado = 'pendente' and f.assunto = 'Papéis de administração alterados'
                                     and f.corpo like 'Os papéis da conta ' || (select email from public.perfis where id = :'alvo3')
                                                      || ' agora são: auditor.%'
                                     and f.corpo not like '%Nome Trocado AVS%')
     from public.fila_envios f
    where f.destinatario_id = :'adm2' and f.detalhes ->> 'pessoa_afetada' = :'alvo3')
  and not exists (select 1 from public.fila_envios f
                   where f.destinatario_id = :'adm1' and f.detalhes ->> 'pessoa_afetada' = :'alvo3'));

-- ---------------------------------------------------------------------
-- AVS03: desbloqueio sem tentativa removida (PEND-285).
-- ---------------------------------------------------------------------
select teste.como_reautenticado(:'adm1');
set role authenticated;
select set_config('avs.d2', public.desbloquear_segundo_fator_usuario(:'alvo2') ->> 'tentativas_removidas', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS03a sem tentativa removida: a trilha e o aviso no app, sem e-mail e sem janela',
  current_setting('avs.d2') = '0'
  and exists (select 1 from public.auditoria a where a.acao = 'segundo_fator_desbloqueado_pelo_administrador'
                and a.registro_id = :'alvo2')
  and (select count(*) from public.notificacoes_app n
        where n.destinatario_id = :'alvo2' and n.titulo = 'Verificação em duas etapas desbloqueada') > 0
  and not exists (select 1 from public.fila_envios f where f.destinatario_id = :'alvo2')
  and not exists (select 1 from privado.janelas_de_aviso j where j.afetado_id = :'alvo2'),
  current_setting('avs.d2'));
insert into public.eventos_limite (chave) values ('segundo_fator:' || :'alvo2');
select teste.como_reautenticado(:'adm1');
set role authenticated;
select set_config('avs.d3', public.desbloquear_segundo_fator_usuario(:'alvo2') ->> 'tentativas_removidas', false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS03b o desbloqueio seguinte, com tentativa removida, manda o e-mail',
  current_setting('avs.d3') = '1'
  and (select count(*) from public.fila_envios f where f.destinatario_id = :'alvo2') = 1
  and (pg_temp.ultimo(:'alvo2', :'alvo2', 'segundo_fator_desbloqueado')).estado = 'pendente',
  current_setting('avs.d3'));

-- ---------------------------------------------------------------------
-- AVS04: o reenvio não move a janela (R0021-46). O e-mail dos papéis de
-- alvo4 para adm2 falha de vez; 11 minutos depois, a administração o
-- reenvia (criado_em vira agora) e, em seguida, troca os papéis de novo.
-- ---------------------------------------------------------------------
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.definir_papeis_usuario(:'alvo4', array['auditor'], true) is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('avs.r_id', coalesce((pg_temp.ultimo(:'adm2', :'alvo4', null)).id::text, '0'), false);
update public.fila_envios set estado = 'dead_letter', criado_em = criado_em - interval '11 minutes'
 where id = current_setting('avs.r_id')::bigint;
update privado.janelas_de_aviso set ultimo_email_em = ultimo_email_em - interval '11 minutes' where afetado_id = :'alvo4';
select set_config('avs.r_janela', (select ultimo_email_em::text from privado.janelas_de_aviso
                                    where destinatario_id = :'adm2' and afetado_id = :'alvo4' and aviso = 'papeis_alterados'), false);
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.reenviar_envio(t.x) is not null from (select nullif(current_setting('avs.r_id'), '0')::bigint as x) t where t.x is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('avs.r_ok', (
  (select estado from public.fila_envios where id = current_setting('avs.r_id')::bigint) not in ('falhou', 'dead_letter')
  and (select ultimo_email_em::text from privado.janelas_de_aviso
        where destinatario_id = :'adm2' and afetado_id = :'alvo4' and aviso = 'papeis_alterados') = current_setting('avs.r_janela'))::text,
  false);
select teste.como_reautenticado(:'adm1');
set role authenticated;
select public.definir_papeis_usuario(:'alvo4', '{}'::text[], true) is not null;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AVS04a o reenvio não move a janela, e a troca seguinte, 11 minutos depois do e-mail anterior, manda o e-mail',
  current_setting('avs.r_ok') = 'true'
  and (select count(*) from public.fila_envios f
        where f.destinatario_id = :'adm2' and f.detalhes ->> 'pessoa_afetada' = :'alvo4') = 2
  and (pg_temp.ultimo(:'adm2', :'alvo4', null)).id <> current_setting('avs.r_id')::bigint
  and (pg_temp.ultimo(:'adm2', :'alvo4', null)).estado = 'pendente',
  current_setting('avs.r_ok'));

-- ---------------------------------------------------------------------
-- AVS05: tipo fechado e nenhuma execução fora do dono (R0020-21).
-- ---------------------------------------------------------------------
select teste.erro('AVS05a tipo desconhecido é recusado',
  format('select privado.avisar_seguranca_por_tipo(%L, %L)', :'alvo', 'qualquer'), '22023');
select teste.ok('AVS05b nenhuma execução para anon, authenticated nem service_role',
  to_regprocedure('privado.avisar_seguranca_por_tipo(uuid, text, boolean)') is not null
  and not has_function_privilege('anon', 'privado.avisar_seguranca_por_tipo(uuid, text, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'privado.avisar_seguranca_por_tipo(uuid, text, boolean)', 'execute')
  and not has_function_privilege('service_role', 'privado.avisar_seguranca_por_tipo(uuid, text, boolean)', 'execute'));

-- O modelo de volta.
update public.modelos_mensagem set assunto = current_setting('avs.modelo')::jsonb ->> 'assunto',
                                   corpo = current_setting('avs.modelo')::jsonb ->> 'corpo'
 where codigo = 'aviso_conta_email' and current_setting('avs.modelo') <> '';
