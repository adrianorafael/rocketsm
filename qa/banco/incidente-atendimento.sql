-- =====================================================================
-- Spec 0024, leva A1 (RF-IN02 a RF-IN09, RF-IN40 a RF-IN48 e as C16 e
-- C17 do G1): as guardas do incidente no banco, o duplicado, o desfazer
-- vínculo, a cópia da solução e o fechamento automático. Prefixo
-- c2700000; e-mails por teste.em. Cada verificação confere também o
-- caminho legítimo. Ataque vai por pg_temp.ain (desfeito sempre, com as
-- restrições adiadas cobradas antes).
--
-- Provas (qa/banco/provar-regressao.sh): 170 a 182, 284 a 298 e 299 (a
-- lista fechada da C17); leva A2: 183 a 189, 280, 281 e 283.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
reset role;
select set_config('request.jwt.claims', '', false);
create extension if not exists dblink;

-- Executa o comando num bloco que sempre é desfeito. 'aceito' quando nada
-- recusou (nem na hora das restrições adiadas); senão, o sqlstate.
create function teste.ain(p_sql text) returns text language plpgsql as $f$
begin
  execute 'do $ain$ begin ' || p_sql
    || '; set constraints all immediate; raise exception using errcode = ''ZZ999''; end $ain$';
  return 'aceito';
exception
  when sqlstate 'ZZ999' then return 'aceito';
  when others then return sqlstate;
end $f$;
grant execute on function teste.ain(text) to public;

create function pg_temp.ain_id(p_n int) returns uuid language sql immutable as $$
  select ('c2700000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
grant execute on function pg_temp.ain_id(int) to public;

-- ---------------------------------------------------------------------
-- Fixtures: 1 Rafaela (agente, A), 2 Joana (coordenadora, A), 3 Otávio
-- (agente, B), 4 Carla (solicitante), 5 Gestor de mudanças, 6 Demo
-- (agente, A, isolado), 7 Lia (agente, A, segunda conexão).
-- ---------------------------------------------------------------------
insert into public.lotes_demo (id, descricao, estado) values (pg_temp.ain_id(900), 'Lote AIN', 'ativo');
insert into auth.users (id, email)
select pg_temp.ain_id(n), teste.em('ain' || n) from generate_series(1, 7) n;
insert into public.perfis (id, nome, email)
select pg_temp.ain_id(n),
       (array['Rafaela AIN', 'Joana AIN', 'Otávio AIN', 'Carla AIN', 'Gestor AIN', 'Demo AIN', 'Lia AIN'])[n],
       teste.em('ain' || n)
  from generate_series(1, 7) n;
update public.perfis set lote_demo_id = pg_temp.ain_id(900) where id = pg_temp.ain_id(6);
insert into public.papeis_usuario (usuario_id, papel) values
  (pg_temp.ain_id(1), 'agente'), (pg_temp.ain_id(2), 'coordenador'), (pg_temp.ain_id(3), 'agente'),
  (pg_temp.ain_id(5), 'gestor_de_mudancas'), (pg_temp.ain_id(6), 'agente'), (pg_temp.ain_id(7), 'agente');
insert into public.grupos (nome) values ('AIN A'), ('AIN B');
select set_config('ain.ga', (select id::text from public.grupos where nome = 'AIN A'), false);
select set_config('ain.gb', (select id::text from public.grupos where nome = 'AIN B'), false);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
  (current_setting('ain.ga')::bigint, pg_temp.ain_id(1), false),
  (current_setting('ain.ga')::bigint, pg_temp.ain_id(2), true),
  (current_setting('ain.ga')::bigint, pg_temp.ain_id(6), false),
  (current_setting('ain.ga')::bigint, pg_temp.ain_id(7), false),
  (current_setting('ain.gb')::bigint, pg_temp.ain_id(3), false);
insert into public.categorias_registro (tipo, nome) values ('incidente', 'AIN');
select set_config('ain.cat', (select id::text from public.categorias_registro where nome = 'AIN'), false);

-- INC novo do grupo A (ou do grupo dado), solicitado pela Carla.
create function pg_temp.ain_novo(p_titulo text, p_itask boolean default false, p_grupo bigint default null)
returns bigint language plpgsql as $$
declare v bigint; v_g bigint := coalesce(p_grupo, current_setting('ain.ga')::bigint);
begin
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, categoria_id)
  values ('incidente', 'novo', p_titulo, pg_temp.ain_id(4), v_g, current_setting('ain.cat')::bigint)
  returning id into v;
  insert into public.incidentes (id) values (v);
  if p_itask then
    insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
    values ('tarefa_incidente', v, 'aberta', p_titulo || ' filha', v_g);
  end if;
  return v;
end $$;
-- INC resolvido pelo dono, com solução.
create function pg_temp.ain_resolvido(p_titulo text) returns bigint language plpgsql as $$
declare v bigint := pg_temp.ain_novo(p_titulo);
begin
  update public.incidentes set codigo_resolucao = 'resolvido_definitivo',
         notas_resolucao = 'Solução de fixture bem descrita' where id = v;
  update public.tarefas set estado = 'resolvido' where id = v;
  return v;
end $$;
-- Problema e mudança avulsos.
create function pg_temp.ain_problema(p_titulo text) returns bigint language plpgsql as $$
declare v bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id)
  values ('problema', 'novo', p_titulo, current_setting('ain.ga')::bigint) returning id into v;
  insert into public.problemas (id) values (v);
  return v;
end $$;
create function pg_temp.ain_mudanca(p_titulo text, p_estado text) returns bigint language plpgsql as $$
declare v bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, responsavel_id)
  values ('mudanca', 'rascunho', p_titulo, current_setting('ain.ga')::bigint, pg_temp.ain_id(1)) returning id into v;
  insert into public.mudancas (id, tipo_mudanca) values (v, 'emergencial');
  if p_estado <> 'rascunho' then
    set local session_replication_role = replica;
    update public.tarefas set estado = p_estado where id = v;
    set local session_replication_role = origin;
  end if;
  return v;
end $$;
create function pg_temp.ain_como(p_n int) returns void language sql as $$
  select teste.como(pg_temp.ain_id(p_n)::text, 'aal2');
$$;
create function pg_temp.ain_vinc(p_o bigint, p_d bigint, p_tipo text) returns text language sql as $$
  select teste.ain(format('insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, %L)', p_o, p_d, p_tipo));
$$;
grant execute on function pg_temp.ain_vinc(bigint, bigint, text) to public;

-- =====================================================================
-- AIN01 (170, 284, 297): vínculo de duplicado e fechamento do aberto
-- =====================================================================
begin;
select set_config('ain.a', pg_temp.ain_novo('AIN a', true)::text, false),
       set_config('ain.b', pg_temp.ain_novo('AIN b')::text, false),
       set_config('ain.c', pg_temp.ain_novo('AIN c')::text, false),
       set_config('ain.d', pg_temp.ain_novo('AIN d')::text, false),
       set_config('ain.r', pg_temp.ain_resolvido('AIN r')::text, false),
       set_config('ain.fe', pg_temp.ain_resolvido('AIN fe')::text, false);
update public.tarefas set estado = 'fechado' where id = current_setting('ain.fe')::bigint;
commit;
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN01a agente não fecha incidente aberto sem vínculo de duplicado',
  teste.ain(format('update public.tarefas set estado = ''fechado'' where id = %s', current_setting('ain.b'))) = '23514');
select teste.ok('AIN01b nem pela RPC de mudança de estado',
  teste.ain(format('perform public.mudar_estado_registro(%s, 1, ''fechado'')', current_setting('ain.b'))) = '23514');
select teste.ok('AIN01c legítimo: vincular como duplicado e fechar',
  teste.ain(format('perform public.vincular_registros(%s, %s, ''duplicado_de''); perform public.mudar_estado_registro(%s, 1, ''fechado'')',
                   current_setting('ain.b'), current_setting('ain.c'), current_setting('ain.b'))) = 'aceito');
select teste.ok('AIN01d um só original: o segundo vínculo duplicado_de é recusado',
  teste.ain(format('insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, ''duplicado_de''), (%s, %s, ''duplicado_de'')',
                   current_setting('ain.b'), current_setting('ain.c'), current_setting('ain.b'), current_setting('ain.d'))) = '23514');
select teste.ok('AIN01e sem cadeia: o original de um duplicado não vira duplicado',
  teste.ain(format('insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, ''duplicado_de''), (%s, %s, ''duplicado_de'')',
                   current_setting('ain.b'), current_setting('ain.c'), current_setting('ain.c'), current_setting('ain.d'))) = '23514');
select teste.ok('AIN01f resolvido não vira duplicado',
  pg_temp.ain_vinc(current_setting('ain.r')::bigint, current_setting('ain.c')::bigint, 'duplicado_de') = '23514');
reset role;
select pg_temp.ain_como(3);
set role authenticated;
select teste.ok('AIN01g quem não atende a origem recebe 42501 com a origem e o alvo em qualquer estado (C16)',
  pg_temp.ain_vinc(current_setting('ain.b')::bigint, current_setting('ain.c')::bigint, 'duplicado_de') = '42501'
  and pg_temp.ain_vinc(current_setting('ain.r')::bigint, current_setting('ain.c')::bigint, 'duplicado_de') = '42501'
  and pg_temp.ain_vinc(current_setting('ain.fe')::bigint, current_setting('ain.c')::bigint, 'duplicado_de') = '42501'
  and pg_temp.ain_vinc(current_setting('ain.b')::bigint, current_setting('ain.fe')::bigint, 'duplicado_de') = '42501',
  concat_ws(' ', pg_temp.ain_vinc(current_setting('ain.b')::bigint, current_setting('ain.c')::bigint, 'duplicado_de'),
                 pg_temp.ain_vinc(current_setting('ain.r')::bigint, current_setting('ain.c')::bigint, 'duplicado_de'),
                 pg_temp.ain_vinc(current_setting('ain.fe')::bigint, current_setting('ain.c')::bigint, 'duplicado_de'),
                 pg_temp.ain_vinc(current_setting('ain.b')::bigint, current_setting('ain.fe')::bigint, 'duplicado_de')));
reset role;
select pg_temp.ain_como(6);
set role authenticated;
select teste.ok('AIN01h o perfil de demonstração isolado recebe 42501 sobre registro real (C16)',
  pg_temp.ain_vinc(current_setting('ain.b')::bigint, current_setting('ain.fe')::bigint, 'duplicado_de') = '42501');
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente'] where id;
select teste.como(pg_temp.ain_id(1)::text, 'aal1');
set local role authenticated;
select pg_temp.ain_vinc(current_setting('ain.b')::bigint, current_setting('ain.fe')::bigint, 'duplicado_de') as mfa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN01i sem o segundo fator exigido, 42501 também com o alvo fechado (C16)', :'mfa' = '42501', :'mfa');

-- O vínculo já criado pela aba Vínculos não impede o fechamento, e a
-- resposta tem as chaves que o esquema estrito do app lê.
select set_config('request.jwt.claims', '', false);
begin;
select set_config('ain.h', pg_temp.ain_novo('AIN h')::text, false),
       set_config('ain.ho', pg_temp.ain_novo('AIN ho')::text, false);
commit;
select pg_temp.ain_como(1);
set role authenticated;
select public.vincular_registros(current_setting('ain.h')::bigint, current_setting('ain.ho')::bigint, 'duplicado_de');
-- A recusa vira resposta vazia: o erro aqui abortaria o arquivo (Prova 297).
do $h$ begin
  perform set_config('ain.resp', public.marcar_duplicado(current_setting('ain.h')::bigint,
    (select versao from public.tarefas where id = current_setting('ain.h')::bigint),
    (select numero from public.tarefas where id = current_setting('ain.ho')::bigint))::text, false);
exception when others then
  perform set_config('ain.resp', '{}', false);
end $h$;
select teste.ok('AIN01h legítimo: vínculo já criado, marcar_duplicado com o mesmo original fecha e responde no formato do app',
  (select string_agg(k, ',' order by k) from jsonb_object_keys(current_setting('ain.resp')::jsonb) k)
    = 'estado,id,numero,original,tarefas_canceladas,versao'
  and (select estado from public.tarefas where id = current_setting('ain.h')::bigint) = 'fechado'
  and (select count(*) from public.vinculos_tarefas where origem_id = current_setting('ain.h')::bigint) = 1);
reset role;

-- =====================================================================
-- AIN02 (171, 295, 172, 173, 293): duplicado e desfazer
-- =====================================================================
begin;
select set_config('ain.itask', (select id::text from public.tarefas where pai_id = current_setting('ain.a')::bigint), false);
commit;
select pg_temp.ain_como(1);
set role authenticated;
select public.marcar_duplicado(current_setting('ain.a')::bigint,
  (select versao from public.tarefas where id = current_setting('ain.a')::bigint),
  (select lower(numero) from public.tarefas where id = current_setting('ain.c')::bigint)) as dup \gset
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN02a marcar_duplicado fecha, devolve o original e cancela a tarefa aberta',
  (:'dup'::jsonb ->> 'estado') = 'fechado' and (:'dup'::jsonb ->> 'tarefas_canceladas')::int = 1
  and (select estado from public.tarefas where id = current_setting('ain.a')::bigint) = 'fechado'
  and (select estado from public.tarefas where id = current_setting('ain.itask')::bigint) = 'cancelada'
  and (select codigo_resolucao from public.incidentes where id = current_setting('ain.a')::bigint) = 'duplicado', :'dup');
select teste.ok('AIN02b nota pública no duplicado e privada no original, só com os números',
  exists (select 1 from public.notas_publicas n where n.tarefa_id = current_setting('ain.a')::bigint and n.origem = 'sistema' and n.corpo like 'Seu registro foi unificado ao INC%')
  and exists (select 1 from public.notas_privadas n where n.tarefa_id = current_setting('ain.c')::bigint and n.origem = 'sistema' and n.corpo like 'INC% foi marcado como duplicado%')
  and not exists (select 1 from public.notas_publicas n where n.tarefa_id = current_setting('ain.a')::bigint and n.corpo like 'Solução:%'));
select set_config('ain.vdup', (select id::text from public.vinculos_tarefas where origem_id = current_setting('ain.a')::bigint and tipo = 'duplicado_de'), false);
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN02c duplicado de origem fechada não se desfaz',
  teste.ain(format('perform public.desfazer_vinculo(%s)', current_setting('ain.vdup'))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);
-- Relacionado em aberto: a autoridade e o caminho legítimo.
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
values (current_setting('ain.b')::bigint, current_setting('ain.d')::bigint, 'relacionado');
select set_config('ain.vrel', (select id::text from public.vinculos_tarefas where origem_id = current_setting('ain.b')::bigint and tipo = 'relacionado'), false);
select pg_temp.ain_como(3);
set role authenticated;
select set_config('ain.fora', teste.ain(format('perform public.desfazer_vinculo(%s)', current_setting('ain.vrel'))), false);
reset role;
select pg_temp.ain_como(4);
set role authenticated;
select teste.ok('AIN02d quem não atende a origem não desfaz o vínculo, nem quem lê as duas pontas',
  current_setting('ain.fora') = 'P0002'
  and teste.ain(format('perform public.desfazer_vinculo(%s)', current_setting('ain.vrel'))) = 'P0002');
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente'] where id;
select teste.como(pg_temp.ain_id(1)::text, 'aal1');
set local role authenticated;
select teste.ain(format('perform public.desfazer_vinculo(%s)', current_setting('ain.vrel'))) as mfa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN02e desfazer sem o segundo fator exigido é recusado', :'mfa' = '42501', :'mfa');
select pg_temp.ain_como(1);
set role authenticated;
select public.desfazer_vinculo(current_setting('ain.vrel')::bigint) \g /dev/null
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN02f legítimo: o relacionado sai e a linha do tempo ganha o evento interno desfeito',
  not exists (select 1 from public.vinculos_tarefas where id = current_setting('ain.vrel')::bigint)
  and exists (select 1 from public.eventos_atividade e where e.tarefa_id = current_setting('ain.b')::bigint
               and e.tipo_evento = 'vinculo' and e.visibilidade = 'interna' and e.dados ->> 'acao' = 'desfeito'));

-- =====================================================================
-- AIN03 (174): causado_por para mudança, e o aviso no app
-- =====================================================================
begin;
select set_config('ain.chgr', pg_temp.ain_mudanca('AIN chg rascunho', 'rascunho')::text, false),
       set_config('ain.chgi', pg_temp.ain_mudanca('AIN chg implementando', 'em_implementacao')::text, false),
       set_config('ain.e', pg_temp.ain_novo('AIN e')::text, false);
commit;
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN03a causado_por de mudança em rascunho é recusado',
  pg_temp.ain_vinc(current_setting('ain.e')::bigint, current_setting('ain.chgr')::bigint, 'causado_por') = '23514');
select public.vincular_registros(current_setting('ain.e')::bigint, current_setting('ain.chgi')::bigint, 'causado_por') \g /dev/null
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN03b legítimo: em implementação vincula e avisa o responsável e o gestor no app, só com os números',
  (select count(*) from public.notificacoes_app n
    where n.tarefa_id = current_setting('ain.chgi')::bigint and n.titulo like 'CHG% causou o INC%'
      and n.destinatario_id in (pg_temp.ain_id(1), pg_temp.ain_id(5))) = 2);

-- =====================================================================
-- AIN04 (176, 177, 285, 291, 296): resolver
-- =====================================================================
begin;
select set_config('ain.f', pg_temp.ain_novo('AIN f', true)::text, false),
       set_config('ain.g', pg_temp.ain_novo('AIN g')::text, false),
       set_config('ain.sg', pg_temp.ain_novo('AIN sg')::text, false),
       set_config('ain.ok', pg_temp.ain_novo('AIN ok')::text, false),
       set_config('ain.prb', pg_temp.ain_problema('AIN prb')::text, false),
       set_config('ain.int', pg_temp.ain_novo('AIN alerta', false, (select id from public.grupos where nome = 'Integra A'))::text, false);
commit;
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN04a resolver sem código é recusado, pela atualização direta e pela RPC',
  teste.ain(format('update public.tarefas set estado = ''resolvido'' where id = %s', current_setting('ain.g'))) = '23514'
  and teste.ain(format('perform public.mudar_estado_registro(%s, 1, ''resolvido'')', current_setting('ain.g'))) = '23514');
select teste.ok('AIN04b resolver com código e tarefa aberta é recusado',
  teste.ain(format('update public.incidentes set codigo_resolucao = ''resolvido_definitivo'', notas_resolucao = ''Solução completa e bem detalhada'' where id = %s; update public.tarefas set estado = ''resolvido'' where id = %s',
                   current_setting('ain.f'), current_setting('ain.f'))) = '23514');
select teste.ok('AIN04c incidente não nasce com campos de resolução',
  teste.ain(format('insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, solicitante_id, aberto_por_id, urgencia, canal_abertura) values (''incidente'', ''novo'', ''forjado'', %s, auth.uid(), auth.uid(), ''media'', ''agente''); insert into public.incidentes (id, codigo_resolucao, notas_resolucao, resolvido_por_id) values (currval(pg_get_serial_sequence(''public.tarefas'', ''id'')), ''resolvido_pela_origem'', ''Forjada antes de atender ninguém'', auth.uid())',
                   current_setting('ain.ga'))) = '23514');
select teste.ok('AIN04d legítimo: resolver_incidente com código e solução',
  teste.ain(format('perform public.resolver_incidente(%s, 1, ''resolvido_definitivo'', ''Solução completa e bem detalhada'')', current_setting('ain.g'))) = 'aceito');
reset role;
select set_config('request.jwt.claims', '', false);
set session_replication_role = replica;
update public.tarefas set estado = 'causa_identificada', responsavel_id = pg_temp.ain_id(1) where id = current_setting('ain.prb')::bigint;
update public.problemas set causa_raiz = 'Causa raiz de fixture bem descrita' where id = current_setting('ain.prb')::bigint;
update public.tarefas set grupo_atribuido_id = null, responsavel_id = pg_temp.ain_id(1) where id = current_setting('ain.sg')::bigint;
set session_replication_role = origin;
insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values
  (current_setting('ain.sg')::bigint, current_setting('ain.prb')::bigint, 'causado_por'),
  (current_setting('ain.ok')::bigint, current_setting('ain.prb')::bigint, 'causado_por');
select pg_temp.ain_como(1);
set role authenticated;
select teste.estado(format('do $x$ begin perform public.resolver_problema(%s, %s, ''Correção definitiva aplicada no servidor'', ''Sem necessidade de mudança neste caso'', null, null); set constraints all immediate; end $x$',
  current_setting('ain.prb'), (select versao from public.tarefas where id = current_setting('ain.prb')::bigint))) as res \gset
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN04e resolver_problema marca o INC sem grupo como pendente e resolve os outros',
  (select estado from public.tarefas where id = current_setting('ain.ok')::bigint) = 'resolvido'
  and (select estado from public.tarefas where id = current_setting('ain.sg')::bigint) = 'novo', :'res');
select set_config('ain.oa', (select id::text from public.origens_integracao where nome = 'INT api A'), false);
begin;
set local role feedsm_integracao;
select public.integracao_autenticar_api('INTA0001', 'fsm_teste_INTA0001_segredoA', null) \g /dev/null
select teste.ain(format('update public.tarefas set estado = ''resolvido'' where id = %s', current_setting('ain.int'))) as sem,
       teste.ain(format('update public.incidentes set codigo_resolucao = ''resolvido_pela_origem'' where id = %s; update public.tarefas set estado = ''resolvido'' where id = %s',
                        current_setting('ain.int'), current_setting('ain.int'))) as com \gset
rollback;
reset role;
select teste.ok('AIN04f o alerta normalizado sem código é recusado; com o código da origem passa',
  :'sem' = '23514' and :'com' = 'aceito', :'sem' || ' ' || :'com');

-- =====================================================================
-- AIN05 (180, 181, 182, 286, 287, 290, 294): resolvido
-- =====================================================================
begin;
select set_config('ain.h', pg_temp.ain_resolvido('AIN h')::text, false),
       set_config('ain.o1', pg_temp.ain_novo('AIN o1')::text, false),
       set_config('ain.d1', pg_temp.ain_novo('AIN d1')::text, false),
       set_config('ain.o2', pg_temp.ain_novo('AIN o2')::text, false),
       set_config('ain.d2', pg_temp.ain_novo('AIN d2')::text, false),
       set_config('ain.so', pg_temp.ain_novo('AIN so')::text, false),
       set_config('ain.o3', pg_temp.ain_novo('AIN o3')::text, false),
       set_config('ain.d3', pg_temp.ain_novo('AIN d3')::text, false);
commit;
select confirmacao_prazo_em as prazo0 from public.incidentes where id = current_setting('ain.h')::bigint \gset
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN05a só o solicitante confirma: o agente não fecha o resolvido',
  teste.ain(format('update public.tarefas set estado = ''fechado'' where id = %s', current_setting('ain.h'))) = '42501');
update public.incidentes set confirmacao_prazo_em = now() + interval '1 second', resolvido_por_id = pg_temp.ain_id(3)
 where id = current_setting('ain.h')::bigint;
select teste.ok('AIN05b prazo e autor enviados pela sessão são descartados',
  (select confirmacao_prazo_em = :'prazo0'::timestamptz and resolvido_por_id is distinct from pg_temp.ain_id(3)
     from public.incidentes where id = current_setting('ain.h')::bigint));
select teste.ok('AIN05c código e solução de resolvido não mudam',
  teste.ain(format('update public.incidentes set codigo_resolucao = null, notas_resolucao = null where id = %s', current_setting('ain.h'))) = '23514');
select teste.ok('AIN05d resolvido não perde grupo nem categoria',
  teste.ain(format('update public.tarefas set grupo_atribuido_id = null where id = %s', current_setting('ain.h'))) = '23514'
  and teste.ain(format('perform public.classificar_registro(%s, (select versao from public.tarefas where id = %s), ''t'', null, null, null, null)', current_setting('ain.h'), current_setting('ain.h'))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select pg_temp.ain_como(4);
set role authenticated;
select teste.ok('AIN05e legítimo: o solicitante confirma e fecha',
  teste.ain(format('perform public.responder_solucao_incidente(%s, (select versao from public.tarefas where id = %s), true)', current_setting('ain.h'), current_setting('ain.h'))) = 'aceito');
reset role;
select pg_temp.ain_como(1);
set role authenticated;
select public.resolver_incidente(current_setting('ain.so')::bigint, 1, 'resolvido_definitivo', 'Solução completa e bem detalhada') \g /dev/null
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN05f prazo em dias úteis e autor de quem resolveu, gravados pelo banco',
  (select confirmacao_prazo_em > now() + interval '2 days' and resolvido_por_id = pg_temp.ain_id(1)
     from public.incidentes where id = current_setting('ain.so')::bigint));
select pg_temp.ain_como(1);
set role authenticated;
update public.tarefas set estado = 'em_atendimento' where id = current_setting('ain.so')::bigint;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN05g a reabertura limpa prazo, código, solução e autor',
  (select confirmacao_prazo_em is null and codigo_resolucao is null and notas_resolucao is null and resolvido_por_id is null
     from public.incidentes where id = current_setting('ain.so')::bigint));
-- Propagação: só a quem fechou como duplicado; sensível ou sem solução usa o texto fixo.
update public.tarefas set sensivel = true, grupo_restrito_id = current_setting('ain.ga')::bigint
 where id = current_setting('ain.o2')::bigint;
select pg_temp.ain_como(1);
set role authenticated;
select public.vincular_registros(current_setting('ain.d1')::bigint, current_setting('ain.o1')::bigint, 'duplicado_de') \g /dev/null
select public.mudar_estado_registro(current_setting('ain.d1')::bigint, 1, 'fechado') \g /dev/null
select public.vincular_registros(current_setting('ain.d2')::bigint, current_setting('ain.o2')::bigint, 'duplicado_de') \g /dev/null
select public.mudar_estado_registro(current_setting('ain.d2')::bigint, 1, 'fechado') \g /dev/null
select public.vincular_registros(current_setting('ain.d3')::bigint, current_setting('ain.o1')::bigint, 'duplicado_de') \g /dev/null
select public.resolver_incidente(current_setting('ain.o1')::bigint, (select versao from public.tarefas where id = current_setting('ain.o1')::bigint), 'resolvido_definitivo', 'Solução do original bem descrita') \g /dev/null
select public.resolver_incidente(current_setting('ain.o2')::bigint, (select versao from public.tarefas where id = current_setting('ain.o2')::bigint), 'resolvido_definitivo', 'Segredo da vítima que não pode vazar') \g /dev/null
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN05h a solução chega ao duplicado fechado',
  exists (select 1 from public.notas_publicas where tarefa_id = current_setting('ain.d1')::bigint and corpo = 'Solução: Solução do original bem descrita'));
select teste.ok('AIN05i o vínculo que não fechou como duplicado não recebe a solução',
  not exists (select 1 from public.notas_publicas where tarefa_id = current_setting('ain.d3')::bigint));
select teste.ok('AIN05j o texto de original sensível não vai ao duplicado: vai o aviso fixo',
  exists (select 1 from public.notas_publicas where tarefa_id = current_setting('ain.d2')::bigint and corpo = 'O registro que trata este assunto foi resolvido.')
  and not exists (select 1 from public.notas_publicas where tarefa_id = current_setting('ain.d2')::bigint and corpo like '%vítima%'));
begin;
select set_config('ain.o4', pg_temp.ain_novo('AIN o4')::text, false), set_config('ain.d4', pg_temp.ain_novo('AIN d4')::text, false);
commit;
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
values (current_setting('ain.d4')::bigint, current_setting('ain.o4')::bigint, 'duplicado_de');
update public.tarefas set estado = 'fechado' where id = current_setting('ain.d4')::bigint;
update public.incidentes set codigo_resolucao = 'resolvido_pela_origem' where id = current_setting('ain.o4')::bigint;
update public.tarefas set estado = 'resolvido' where id = current_setting('ain.o4')::bigint;
select teste.ok('AIN05k original sem solução usa o texto fixo',
  exists (select 1 from public.notas_publicas where tarefa_id = current_setting('ain.d4')::bigint and corpo = 'O registro que trata este assunto foi resolvido.')
  and not exists (select 1 from public.notas_publicas where tarefa_id = current_setting('ain.d4')::bigint and corpo like 'Solução:%'));

-- =====================================================================
-- AIN06 (178, 288): prioridade e piso
-- =====================================================================
begin;
select set_config('ain.p1', pg_temp.ain_novo('AIN p1')::text, false),
       set_config('ain.p2', pg_temp.ain_novo('AIN p2')::text, false),
       set_config('ain.p4', pg_temp.ain_novo('AIN p4')::text, false);
commit;
update public.tarefas set prioridade = 'P1' where id in (current_setting('ain.p1')::bigint, current_setting('ain.p2')::bigint);
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN06a a sessão não nasce nem muda fora da matriz',
  teste.ain(format('insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, solicitante_id, aberto_por_id, urgencia, prioridade, canal_abertura) values (''incidente'', ''novo'', ''p'', %s, auth.uid(), auth.uid(), ''media'', ''P1'', ''agente'')', current_setting('ain.ga'))) = '23514'
  and teste.ain(format('update public.tarefas set prioridade = ''P1'' where id = %s', current_setting('ain.p4'))) = '23514'
  and teste.ain(format('update public.tarefas set impacto = ''alto'', urgencia = ''alta'' where id = %s', current_setting('ain.p4'))) = '23514');
select teste.ok('AIN06b agente não baixa a prioridade elevada, nem em duas etapas',
  teste.ain(format('update public.tarefas set prioridade = ''P4'' where id = %s', current_setting('ain.p1'))) = '23514'
  and teste.ain(format('update public.tarefas set impacto = ''alto'', urgencia = ''alta'', prioridade = ''P1'' where id = %s; update public.tarefas set impacto = ''baixo'', urgencia = ''media'', prioridade = ''P4'' where id = %s',
                       current_setting('ain.p2'), current_setting('ain.p2'))) = '23514');
select teste.ok('AIN06c legítimo: repetir o mesmo valor na elevada e mudar urgência com a prioridade da matriz',
  teste.ain(format('update public.tarefas set urgencia = urgencia where id = %s', current_setting('ain.p1'))) = 'aceito'
  and teste.ain(format('update public.tarefas set urgencia = ''alta'', prioridade = ''P3'' where id = %s; update public.tarefas set urgencia = ''media'', prioridade = ''P4'' where id = %s',
                       current_setting('ain.p4'), current_setting('ain.p4'))) = 'aceito');
reset role;
select pg_temp.ain_como(2);
set role authenticated;
select teste.ok('AIN06d o coordenador baixa a elevada à matriz e não grava fora dela',
  teste.ain(format('update public.tarefas set prioridade = ''P4'' where id = %s', current_setting('ain.p1'))) = 'aceito'
  and teste.ain(format('update public.tarefas set prioridade = ''P2'' where id = %s', current_setting('ain.p4'))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);

-- =====================================================================
-- AIN07 (179, 292, 293, 298): grave e reaberto
-- =====================================================================
begin;
select set_config('ain.gr', pg_temp.ain_novo('AIN grave')::text, false),
       set_config('ain.gres', pg_temp.ain_resolvido('AIN grave resolvido')::text, false),
       set_config('ain.rb', pg_temp.ain_resolvido('AIN reaberto')::text, false),
       set_config('ain.rbo', pg_temp.ain_novo('AIN original do reaberto')::text, false),
       set_config('ain.prb2', pg_temp.ain_problema('AIN prb2')::text, false);
update public.tarefas set estado = 'em_atendimento' where id = current_setting('ain.rb')::bigint;
commit;
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN07a agente não marca incidente grave, nem na abertura nem depois',
  teste.ain(format('update public.incidentes set incidente_grave = true where id = %s', current_setting('ain.gr'))) = '42501'
  and teste.ain(format('insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id, solicitante_id, aberto_por_id, urgencia, canal_abertura) values (''incidente'', ''novo'', ''g'', %s, auth.uid(), auth.uid(), ''media'', ''agente''); insert into public.incidentes (id, incidente_grave) values (currval(pg_get_serial_sequence(''public.tarefas'', ''id'')), true)', current_setting('ain.ga'))) = '42501');
select teste.ok('AIN07b reaberto: o agente não fecha como duplicado nem cancela',
  teste.ain(format('perform public.vincular_registros(%s, %s, ''duplicado_de''); perform public.mudar_estado_registro(%s, (select versao from public.tarefas where id = %s), ''fechado'')',
                   current_setting('ain.rb'), current_setting('ain.rbo'), current_setting('ain.rb'), current_setting('ain.rb'))) = '42501'
  and teste.ain(format('update public.tarefas set estado = ''cancelado'' where id = %s', current_setting('ain.rb'))) = '42501');
select teste.ok('AIN07c legítimo: o agente cancela incidente que nunca foi reaberto',
  teste.ain(format('update public.tarefas set estado = ''cancelado'' where id = %s', current_setting('ain.p4'))) = 'aceito');
reset role;
select pg_temp.ain_como(2);
set role authenticated;
select teste.ok('AIN07d legítimo: o coordenador declara grave, fecha o reaberto como duplicado e o cancela',
  teste.ain(format('update public.incidentes set incidente_grave = true where id = %s', current_setting('ain.gr'))) = 'aceito'
  and teste.ain(format('perform public.vincular_registros(%s, %s, ''duplicado_de''); perform public.mudar_estado_registro(%s, (select versao from public.tarefas where id = %s), ''fechado'')',
                       current_setting('ain.rb'), current_setting('ain.rbo'), current_setting('ain.rb'), current_setting('ain.rb'))) = 'aceito'
  and teste.ain(format('update public.tarefas set estado = ''cancelado'' where id = %s', current_setting('ain.rb'))) = 'aceito');
reset role;
begin;
select set_config('ain.tr', pg_temp.ain_resolvido('AIN trilha')::text, false);
update public.tarefas set estado = 'em_atendimento' where id = current_setting('ain.tr')::bigint;
commit;
select pg_temp.ain_como(2);
set role authenticated;
update public.tarefas set estado = 'cancelado' where id = current_setting('ain.tr')::bigint;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN07f o coordenador cancela o reaberto e a gravação fica na trilha, com o autor',
  exists (select 1 from public.auditoria a where a.tabela = 'tarefas' and a.registro_id = current_setting('ain.tr')
           and a.depois ->> 'estado' = 'cancelado' and a.ator_id = pg_temp.ain_id(2)));
select set_config('request.jwt.claims', '', false);
set session_replication_role = replica;
update public.incidentes set incidente_grave = true where id = current_setting('ain.gres')::bigint;
set session_replication_role = origin;
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
values (current_setting('ain.gres')::bigint, current_setting('ain.prb2')::bigint, 'causado_por');
select set_config('ain.vprb', (select id::text from public.vinculos_tarefas where origem_id = current_setting('ain.gres')::bigint and tipo = 'causado_por'), false);
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN07e o último causado_por de grave resolvido não sai',
  teste.ain(format('perform public.desfazer_vinculo(%s)', current_setting('ain.vprb'))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);

-- =====================================================================
-- AIN08 (175, 289): fechamento automático e reincidência
-- =====================================================================
begin;
select set_config('ain.j1', pg_temp.ain_resolvido('AIN job vencido')::text, false),
       set_config('ain.j2', pg_temp.ain_resolvido('AIN job no prazo')::text, false),
       set_config('ain.j3', pg_temp.ain_resolvido('AIN job reaberto no meio')::text, false);
commit;
update public.incidentes set confirmacao_prazo_em = now() - interval '2 hours' where id = current_setting('ain.j1')::bigint;
update public.incidentes set confirmacao_prazo_em = now() - interval '1 hour' where id = current_setting('ain.j3')::bigint;
-- Ao fechar o primeiro, o terceiro é reaberto: a releitura tem de pulá-lo.
create function teste.ain_reabre_j3() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.id = current_setting('ain.j1')::bigint then
    update public.tarefas set estado = 'em_atendimento' where id = current_setting('ain.j3')::bigint;
  end if;
  return null;
end $$;
create trigger ain_reabre_j3 after update of estado on public.tarefas
  for each row when (new.estado = 'fechado') execute function teste.ain_reabre_j3();
select privado.fechar_incidentes_confirmados(500) as job \gset
drop trigger ain_reabre_j3 on public.tarefas;
drop function teste.ain_reabre_j3();
select teste.ok('AIN08a o job fecha o vencido, deixa o no prazo e devolve as contagens',
  (select estado from public.tarefas where id = current_setting('ain.j1')::bigint) = 'fechado'
  and (select estado from public.tarefas where id = current_setting('ain.j2')::bigint) = 'resolvido'
  and (:'job'::jsonb ->> 'falhas')::int = 0 and (:'job'::jsonb ->> 'fechados')::int >= 1, :'job');
select teste.ok('AIN08b o reaberto entre a lista e a vez não é fechado',
  (select estado from public.tarefas where id = current_setting('ain.j3')::bigint) = 'em_atendimento', :'job');
-- Criado depois do job, para uma prova que o sabote não mexer nele.
begin;
select set_config('ain.rc', pg_temp.ain_resolvido('AIN reincidente')::text, false);
commit;
update public.tarefas set estado = 'em_atendimento' where id = current_setting('ain.rc')::bigint;
update public.incidentes set codigo_resolucao = 'resolvido_definitivo', notas_resolucao = 'Solução de fixture bem descrita' where id = current_setting('ain.rc')::bigint;
update public.tarefas set estado = 'resolvido' where id = current_setting('ain.rc')::bigint;
update public.tarefas set estado = 'em_atendimento' where id = current_setting('ain.rc')::bigint;
select teste.ok('AIN08c a segunda reabertura avisa o coordenador no app',
  exists (select 1 from public.notificacoes_app where tarefa_id = current_setting('ain.rc')::bigint
           and destinatario_id = pg_temp.ain_id(2) and titulo like 'INC% foi reaberto pela segunda vez'));

-- =====================================================================
-- AIN09: travas do par e do original, por duas conexões
-- =====================================================================
begin;
select set_config('ain.x', pg_temp.ain_novo('AIN x')::text, false), set_config('ain.y', pg_temp.ain_novo('AIN y')::text, false),
       set_config('ain.w', pg_temp.ain_novo('AIN w')::text, false), set_config('ain.z', pg_temp.ain_novo('AIN z')::text, false);
commit;
select set_config('ain.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect(c, current_setting('ain.conexao')) from unnest(array['ain_c1', 'ain_c2']) c;
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['ain_c1', 'ain_c2']) c;
select set_config('ain.pid_c2', (select pid::text from dblink('ain_c2', 'select pg_backend_pid()') as t (pid int)), false);
select dblink_exec('ain_c1', format('do $x$ begin perform teste.como(%L, ''aal2''); end $x$', pg_temp.ain_id(1)));
select dblink_exec('ain_c2', format('do $x$ begin perform teste.como(%L, ''aal2''); end $x$', pg_temp.ain_id(7)));
select dblink_exec(c, 'set role authenticated') from unnest(array['ain_c1', 'ain_c2']) c;
-- Espera a segunda conexão terminar ou ficar presa numa trava.
create function pg_temp.ain_aguarda() returns void language plpgsql as $$
declare v_ate timestamptz := clock_timestamp() + interval '6 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    exit when dblink_is_busy('ain_c2') = 0;
    exit when exists (select 1 from pg_stat_activity a
                       where a.pid = current_setting('ain.pid_c2')::int and a.wait_event_type = 'Lock');
    exit when clock_timestamp() > v_ate;
    perform pg_sleep(0.02);
  end loop;
end $$;
-- Vínculos cruzados ao mesmo tempo: um deles é recusado.
select dblink_exec('ain_c1', 'begin');
select dblink_exec('ain_c1', format('insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, ''duplicado_de'')',
  current_setting('ain.x'), current_setting('ain.y')));
select dblink_exec('ain_c2', 'begin');
select dblink_send_query('ain_c2', format('do $x$ begin insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, ''duplicado_de''); end $x$',
  current_setting('ain.y'), current_setting('ain.x')));
select pg_temp.ain_aguarda();
select dblink_exec('ain_c1', 'commit');
select pg_temp.ain_aguarda();
select * from dblink_get_result('ain_c2', false) as t (status text) \g /dev/null
select set_config('ain.erro', dblink_error_message('ain_c2'), false);
select * from dblink_get_result('ain_c2', false) as t (status text) \g /dev/null
-- commit: se a segunda não foi recusada, o vínculo dela fica e a contagem acusa.
select dblink_exec('ain_c2', 'commit', false);
select teste.ok('AIN09a duplicados cruzados em paralelo não passam os dois',
  (select count(*) from public.vinculos_tarefas where tipo = 'duplicado_de'
    and origem_id in (current_setting('ain.x')::bigint, current_setting('ain.y')::bigint)) = 1,
  current_setting('ain.erro'));
-- Fechar o duplicado enquanto o original é resolvido: a nota não se perde.
select dblink_exec('ain_c1', 'begin');
-- Pela atualização direta: o `for update` da RPC já esperaria na chave
-- estrangeira do vínculo e esconderia a falta da trava.
select dblink_exec('ain_c1', format('update public.incidentes set codigo_resolucao = ''resolvido_definitivo'', notas_resolucao = ''Solução do original em paralelo'' where id = %s', current_setting('ain.z')));
select dblink_exec('ain_c1', format('update public.tarefas set estado = ''resolvido'' where id = %s', current_setting('ain.z')));
select dblink_exec('ain_c2', 'begin');
select dblink_send_query('ain_c2', format('select public.marcar_duplicado(%s, 1, %L)::text', current_setting('ain.w'),
  (select numero from public.tarefas where id = current_setting('ain.z')::bigint)));
select pg_temp.ain_aguarda();
select dblink_exec('ain_c1', 'commit');
select pg_temp.ain_aguarda();
select * from dblink_get_result('ain_c2', false) as t (r text) \g /dev/null
select * from dblink_get_result('ain_c2', false) as t (r text) \g /dev/null
select dblink_exec('ain_c2', 'commit');
select dblink_disconnect(c) from unnest(array['ain_c1', 'ain_c2']) c;
select teste.ok('AIN09b o duplicado fechado durante a resolução do original recebe a solução',
  (select estado from public.tarefas where id = current_setting('ain.w')::bigint) = 'fechado'
  and exists (select 1 from public.notas_publicas where tarefa_id = current_setting('ain.w')::bigint
               and corpo = 'Solução: Solução do original em paralelo'));

-- =====================================================================
-- AIN10 (C17, Prova 299): lista fechada das security definer que gravam
-- =====================================================================
select teste.ok('AIN10 só as funções da lista gravam em tarefas, incidentes ou vínculos com o poder do dono',
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'privado') and p.prosecdef
       and regexp_replace(regexp_replace(p.prosrc, '/\*.*?\*/', ' ', 'g'), '--[^\n]*', ' ', 'g')
           ~* '(update|insert\s+into|delete\s+from)\s+(only\s+)?("?public"?\.)?"?(tarefas|incidentes|vinculos_tarefas)\M'
       and n.nspname || '.' || p.proname <> all (:'lista_c17'::text[])),
  (select string_agg(n.nspname || '.' || p.proname, ', ' order by 1) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'privado') and p.prosecdef
      and regexp_replace(regexp_replace(p.prosrc, '/\*.*?\*/', ' ', 'g'), '--[^\n]*', ' ', 'g')
          ~* '(update|insert\s+into|delete\s+from)\s+(only\s+)?("?public"?\.)?"?(tarefas|incidentes|vinculos_tarefas)\M'
      and n.nspname || '.' || p.proname <> all (:'lista_c17'::text[])));

-- =====================================================================
-- Leva A2. AIN11 (189): o formato da nota
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
begin;
select set_config('ain.n', pg_temp.ain_novo('AIN notas', true)::text, false),
       set_config('ain.no', pg_temp.ain_novo('AIN notas outra')::text, false);
commit;
select set_config('ain.it', (select id::text from public.tarefas where pai_id = current_setting('ain.n')::bigint), false);
select pg_temp.ain_como(1);
set role authenticated;
select set_config('ain.n1', public.adicionar_nota_formatada(current_setting('ain.n')::bigint, '**resposta** ao solicitante', false)->>'id', false),
       set_config('ain.n2', public.adicionar_nota_formatada(current_setting('ain.n')::bigint, 'interna *formatada*', true)->>'id', false),
       set_config('ain.n3', public.adicionar_nota(current_setting('ain.n')::bigint, 'nota de texto', false)->>'id', false);
select teste.ok('AIN11a o atendente grava nota formatada, e a RPC antiga grava texto',
  (select formato from public.notas_publicas where id = current_setting('ain.n1')::bigint) = 'markdown_nota'
  and (select formato from public.notas_privadas where id = current_setting('ain.n2')::bigint) = 'markdown_nota'
  and (select formato from public.notas_publicas where id = current_setting('ain.n3')::bigint) = 'texto');
reset role;
select pg_temp.ain_como(4);
set role authenticated;
select teste.ok('AIN11b o solicitante não grava markdown_nota direto (política restritiva)',
  teste.ain(format('insert into public.notas_publicas (tarefa_id, corpo, formato) values (%s, ''x'', ''markdown_nota'')', current_setting('ain.n'))) = '42501');
select teste.ok('AIN11c legítimo: o solicitante continua respondendo em texto',
  teste.ain(format('insert into public.notas_publicas (tarefa_id, corpo, formato) values (%s, ''resposta'', ''texto'')', current_setting('ain.n'))) = 'aceito'
  and teste.ain(format('perform public.adicionar_nota(%s, ''resposta'', false)', current_setting('ain.n'))) = 'aceito');
select teste.ok('AIN11d o solicitante não chama a nota formatada',
  teste.ain(format('perform public.adicionar_nota_formatada(%s, ''x'', false)', current_setting('ain.n'))) = '42501');
reset role;
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN11e formato fora da lista é recusado',
  teste.ain(format('insert into public.notas_publicas (tarefa_id, corpo, formato) values (%s, ''x'', ''html'')', current_setting('ain.n'))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AIN12 (186, 187, 188): editar e excluir
-- ---------------------------------------------------------------------
select pg_temp.ain_como(4);
set role authenticated;
select set_config('ain.ns', public.adicionar_nota(current_setting('ain.n')::bigint, 'pergunta do solicitante', false)->>'id', false);
reset role;
select set_config('request.jwt.claims', '', false);
begin;
insert into public.notas_publicas (tarefa_id, autor_id, corpo) values
  (current_setting('ain.n')::bigint, pg_temp.ain_id(1), 'Solução: texto da solução'),
  (current_setting('ain.n')::bigint, pg_temp.ain_id(1), 'nota velha do agente'),
  (current_setting('ain.n')::bigint, pg_temp.ain_id(6), 'nota do perfil de demonstração no real');
insert into public.notas_publicas (tarefa_id, autor_id, origem, corpo) values
  (current_setting('ain.n')::bigint, pg_temp.ain_id(1), 'sistema', 'nota do sistema');
update public.notas_publicas set criado_em = now() - interval '16 minutes' where corpo = 'nota velha do agente';
commit;
select set_config('ain.sol', (select id::text from public.notas_publicas where corpo = 'Solução: texto da solução'), false),
       set_config('ain.velha', (select id::text from public.notas_publicas where corpo = 'nota velha do agente'), false),
       set_config('ain.demo', (select id::text from public.notas_publicas where corpo = 'nota do perfil de demonstração no real'), false),
       set_config('ain.sis', (select id::text from public.notas_publicas where corpo = 'nota do sistema'), false);
create function pg_temp.ain_edit(p_nota text, p_privada boolean default false) returns text language sql as $$
  select teste.ain(format('perform public.editar_nota(%s, %L, %L)', p_nota, p_privada, 'texto corrigido'));
$$;
create function pg_temp.ain_excl(p_nota text, p_privada boolean default false) returns text language sql as $$
  select teste.ain(format('perform public.excluir_nota(%s, %L)', p_nota, p_privada));
$$;
grant execute on function pg_temp.ain_edit(text, boolean), pg_temp.ain_excl(text, boolean) to public;
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN12a legítimo: o autor edita e exclui a própria nota dentro do prazo, pública e privada',
  pg_temp.ain_edit(current_setting('ain.n1')) = 'aceito' and pg_temp.ain_excl(current_setting('ain.n1')) = 'aceito'
  and pg_temp.ain_edit(current_setting('ain.n2'), true) = 'aceito' and pg_temp.ain_excl(current_setting('ain.n2'), true) = 'aceito');
select teste.ok('AIN12b depois de 15 minutos não edita nem exclui',
  pg_temp.ain_edit(current_setting('ain.velha')) = '23514' and pg_temp.ain_excl(current_setting('ain.velha')) = '23514',
  concat_ws(' ', pg_temp.ain_edit(current_setting('ain.velha')), pg_temp.ain_excl(current_setting('ain.velha'))));
select teste.ok('AIN12c a nota Solução do incidente não se edita nem se exclui (C14)',
  pg_temp.ain_edit(current_setting('ain.sol')) = '23514' and pg_temp.ain_excl(current_setting('ain.sol')) = '23514');
select teste.ok('AIN12d nota de sistema não se edita nem se exclui',
  pg_temp.ain_edit(current_setting('ain.sis')) = '23514' and pg_temp.ain_excl(current_setting('ain.sis')) = '23514');
select teste.ok('AIN12e o agente não edita a nota do solicitante (C14)',
  pg_temp.ain_edit(current_setting('ain.ns')) = 'P0002' and pg_temp.ain_excl(current_setting('ain.ns')) = 'P0002');
reset role;
select pg_temp.ain_como(7);
set role authenticated;
select teste.ok('AIN12f outro agente do mesmo grupo não edita a nota alheia',
  pg_temp.ain_edit(current_setting('ain.n3')) = 'P0002' and pg_temp.ain_excl(current_setting('ain.n3')) = 'P0002',
  concat_ws(' ', pg_temp.ain_edit(current_setting('ain.n3')), pg_temp.ain_excl(current_setting('ain.n3'))));
reset role;
select pg_temp.ain_como(4);
set role authenticated;
select teste.ok('AIN12g legítimo: o solicitante edita e exclui a própria nota',
  pg_temp.ain_edit(current_setting('ain.ns')) = 'aceito' and pg_temp.ain_excl(current_setting('ain.ns')) = 'aceito');
reset role;
select pg_temp.ain_como(6);
set role authenticated;
select teste.ok('AIN12h o perfil de demonstração isolado não edita nota sobre registro real',
  pg_temp.ain_edit(current_setting('ain.demo')) = 'P0002' and pg_temp.ain_excl(current_setting('ain.demo')) = 'P0002',
  concat_ws(' ', pg_temp.ain_edit(current_setting('ain.demo')), pg_temp.ain_excl(current_setting('ain.demo'))));
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente'] where id;
select teste.como(pg_temp.ain_id(1)::text, 'aal1');
set local role authenticated;
select pg_temp.ain_edit(current_setting('ain.n3')) as mfa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN12i sem o segundo fator exigido, 42501', :'mfa' = '42501', :'mfa');
-- Quem perde a leitura do registro não edita mais o que escreveu.
-- (num incidente sem ITASK: a tarefa do grupo dá leitura do pai)
select pg_temp.ain_como(1);
set role authenticated;
select set_config('ain.no1', public.adicionar_nota(current_setting('ain.no')::bigint, 'nota antes de mudar de grupo', false)->>'id', false);
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.tarefas set grupo_atribuido_id = current_setting('ain.gb')::bigint where id = current_setting('ain.no')::bigint;
select teste.como(pg_temp.ain_id(1)::text, 'aal2');
set local role authenticated;
select concat_ws(' ', pg_temp.ain_edit(current_setting('ain.no1')), pg_temp.ain_excl(current_setting('ain.no1'))) as cego \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN12j sem ler mais o registro, o autor não edita nem exclui', :'cego' = 'P0002 P0002', :'cego');
begin;
update public.tarefas set estado = 'cancelado' where id = current_setting('ain.n')::bigint;
select teste.como(pg_temp.ain_id(1)::text, 'aal2');
set local role authenticated;
select pg_temp.ain_edit(current_setting('ain.n3')) as enc \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN12k registro encerrado não se edita', :'enc' = '23514', :'enc');

-- ---------------------------------------------------------------------
-- AIN13 (185): a linha do tempo completa
-- ---------------------------------------------------------------------
select pg_temp.ain_como(1);
set role authenticated;
select set_config('ain.ni', public.adicionar_nota(current_setting('ain.it')::bigint, 'nota da tarefa', true)->>'id', false),
       set_config('ain.nx', public.adicionar_nota_formatada(current_setting('ain.n')::bigint, 'apagada e secreta', false)->>'id', false);
select public.excluir_nota(current_setting('ain.nx')::bigint, false) \g /dev/null
create function pg_temp.ain_lt(p_id text, p_tarefas boolean, p_filtro text default 'tudo') returns jsonb language sql as $$
  select public.ler_linha_do_tempo(p_id::bigint, p_filtro, p_tarefas, null, 50);
$$;
select teste.ok('AIN13a a nota da ITASK só entra com o filtro, com o número da tarefa',
  (select count(*) from jsonb_array_elements(pg_temp.ain_lt(current_setting('ain.n'), true) -> 'itens') e
    where e ->> 'texto' = 'nota da tarefa' and e ->> 'tarefa_numero' = (select numero from public.tarefas where id = current_setting('ain.it')::bigint)) = 1
  and (select count(*) from jsonb_array_elements(pg_temp.ain_lt(current_setting('ain.n'), false) -> 'itens') e
    where e ->> 'texto' = 'nota da tarefa') = 0);
select teste.ok('AIN13b o corpo de nota excluída não sai, e o marcador sai',
  (select count(*) from jsonb_array_elements(pg_temp.ain_lt(current_setting('ain.n'), true) -> 'itens') e
    where e ->> 'texto' = 'apagada e secreta') = 0
  and (select count(*) from jsonb_array_elements(pg_temp.ain_lt(current_setting('ain.n'), true) -> 'itens') e
        where (e ->> 'nota_id') = current_setting('ain.nx') and e ->> 'excluida_em' is not null and e ->> 'texto' is null
          and not (e ->> 'alteravel')::boolean) = 1);
select teste.ok('AIN13f a linha do tempo só marca como alterável o que editar_nota aceitaria',
  (select jsonb_object_agg(e ->> 'nota_id' || ':' || (e ->> 'tipo'), e -> 'alteravel')
     from jsonb_array_elements(pg_temp.ain_lt(current_setting('ain.n'), false, 'notas') -> 'itens') e
    where e ->> 'nota_id' in (current_setting('ain.n3'), current_setting('ain.sol'), current_setting('ain.velha'), current_setting('ain.sis'))
      and e ->> 'tipo' = 'nota_publica')
  = jsonb_build_object(current_setting('ain.n3') || ':nota_publica', true, current_setting('ain.sol') || ':nota_publica', false,
                       current_setting('ain.velha') || ':nota_publica', false, current_setting('ain.sis') || ':nota_publica', false));
select teste.ok('AIN13c a paginação não repete nem pula',
  (with recursive p(itens, prox) as (
     select r -> 'itens', r -> 'proximo' from public.ler_linha_do_tempo(current_setting('ain.n')::bigint, 'tudo', true, null, 2) r
     union all
     select r.v -> 'itens', r.v -> 'proximo' from p
       cross join lateral (select public.ler_linha_do_tempo(current_setting('ain.n')::bigint, 'tudo', true, p.prox, 2) as v) r
      where jsonb_typeof(p.prox) = 'array')
   select count(*) = count(distinct (e ->> 'tipo') || ':' || (e ->> 'id'))
          and count(*) = jsonb_array_length(pg_temp.ain_lt(current_setting('ain.n'), true) -> 'itens')
     from p, jsonb_array_elements(p.itens) e));
reset role;
select pg_temp.ain_como(3);
set role authenticated;
select teste.ok('AIN13d quem não lê o interno não recebe a linha do tempo',
  public.ler_linha_do_tempo(current_setting('ain.n')::bigint, 'tudo', true, null, 30) is null);
reset role;
select pg_temp.ain_como(4);
set role authenticated;
select teste.ok('AIN13e o solicitante recebe 42501',
  teste.ain(format('perform public.ler_linha_do_tempo(%s, ''tudo'', true, null, 30)', current_setting('ain.n'))) = '42501');
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AIN14 (183, 184, 280, 281): o histórico de campos
-- ---------------------------------------------------------------------
begin;
select set_config('ain.h1', pg_temp.ain_novo('AIN histórico antigo')::text, false),
       set_config('ain.h2', pg_temp.ain_novo('AIN histórico vizinho')::text, false),
       set_config('ain.h3', pg_temp.ain_novo('AIN histórico escondido', false, current_setting('ain.gb')::bigint)::text, false),
       set_config('ain.h4', pg_temp.ain_novo('AIN histórico anonimizar')::text, false);
update public.tarefas set sensivel = true, grupo_restrito_id = current_setting('ain.gb')::bigint where id = current_setting('ain.h3')::bigint;
commit;
begin;
select set_config('request.jwt.claims', '', false);
select teste.como(pg_temp.ain_id(2)::text, 'aal2');
update public.tarefas set titulo = 'AIN histórico novo', grupo_atribuido_id = current_setting('ain.gb')::bigint where id = current_setting('ain.h1')::bigint;
update public.tarefas set grupo_atribuido_id = current_setting('ain.ga')::bigint where id = current_setting('ain.h1')::bigint;
update public.tarefas set titulo = 'AIN segredo antes do apagamento' where id = current_setting('ain.h4')::bigint;
update public.tarefas set titulo = 'AIN título final' where id = current_setting('ain.h4')::bigint;
insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values
  (current_setting('ain.h1')::bigint, current_setting('ain.h2')::bigint, 'relacionado'),
  (current_setting('ain.h3')::bigint, current_setting('ain.h1')::bigint, 'relacionado');
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values (current_setting('ain.h1')::bigint, pg_temp.ain_id(2), 'corpo que não vai à trilha');
select set_config('request.jwt.claims', '', false);
commit;
create function pg_temp.ain_hist(p_id text) returns jsonb language sql as $$
  select public.ler_historico_do_registro(p_id::bigint, null, 50);
$$;
grant execute on function pg_temp.ain_hist(text) to public;
select pg_temp.ain_como(1);
set role authenticated;
select set_config('ain.hist', pg_temp.ain_hist(current_setting('ain.h1'))::text, false);
select teste.ok('AIN14a o histórico traz o campo, de e para, com o nome do grupo e quem mudou',
  exists (select 1 from jsonb_array_elements(current_setting('ain.hist')::jsonb -> 'itens') i, jsonb_array_elements(i -> 'mudancas') m
           where m ->> 'campo' = 'grupo_atribuido_id' and m ->> 'de' = 'AIN A' and m ->> 'para' = 'AIN B' and i ->> 'quem' = 'Joana AIN'
             and i ->> 'tipo_de_ator' = 'usuario'));
select teste.ok('AIN14b só os campos da lista, sem ip, canal, correlação, lote nem piso',
  not exists (select 1 from jsonb_array_elements(current_setting('ain.hist')::jsonb -> 'itens') i, jsonb_array_elements(i -> 'mudancas') m
           where i ->> 'objeto' = 'registro' and m ->> 'campo' not in ('estado', 'motivo_espera', 'prioridade', 'impacto', 'urgencia',
             'grupo_atribuido_id', 'responsavel_id', 'categoria_id', 'servico_id', 'titulo', 'descricao', 'sistemas_afetados',
             'solicitante_id', 'motivo_cancelamento_id', 'incidente_grave', 'codigo_resolucao'))
  and (select count(*) from jsonb_array_elements(current_setting('ain.hist')::jsonb -> 'itens') i where i ->> 'objeto' = 'registro') > 0
  and current_setting('ain.hist') !~ '"(ip|canal|id_correlacao|ator_id|lote_demo_id|corpo)"'
  and current_setting('ain.hist') not like '%corpo que não vai à trilha%',
  current_setting('ain.hist'));
select teste.ok('AIN14c o vínculo com registro legível sai, o do sensível que a pessoa não lê não sai, a nota só diz a operação',
  exists (select 1 from jsonb_array_elements(current_setting('ain.hist')::jsonb -> 'itens') i
           where i ->> 'objeto' = 'vinculo' and i -> 'mudancas' -> 0 ->> 'para' = (select numero from public.tarefas where id = current_setting('ain.h2')::bigint))
  and (select count(*) from jsonb_array_elements(current_setting('ain.hist')::jsonb -> 'itens') i where i ->> 'objeto' = 'vinculo') = 1
  and exists (select 1 from jsonb_array_elements(current_setting('ain.hist')::jsonb -> 'itens') i
           where i ->> 'objeto' = 'nota_privada' and i -> 'mudancas' = '[]'::jsonb),
  current_setting('ain.hist'));
select teste.ok('AIN14d a paginação de um em um cobre tudo, sem repetir, apesar das linhas filtradas',
  (with recursive p(itens, prox) as (
     select r -> 'itens', r -> 'proximo' from public.ler_historico_do_registro(current_setting('ain.h1')::bigint, null, 1) r
     union all
     select r.v -> 'itens', r.v -> 'proximo' from p
       cross join lateral (select public.ler_historico_do_registro(current_setting('ain.h1')::bigint, (p.prox #>> '{}')::bigint, 1) as v) r
      where jsonb_typeof(p.prox) = 'number')
   select count(*) = count(distinct e ->> 'id') and count(*) = jsonb_array_length(current_setting('ain.hist')::jsonb -> 'itens')
          and min(jsonb_array_length(p.itens)) = 1
     from p, jsonb_array_elements(p.itens) e));
reset role;
select pg_temp.ain_como(3);
set role authenticated;
select teste.ok('AIN14e quem não lê o interno do registro recebe P0002',
  teste.ain(format('perform public.ler_historico_do_registro(%s, null, 10)', current_setting('ain.h2'))) = 'P0002');
reset role;
select pg_temp.ain_como(4);
set role authenticated;
select teste.ok('AIN14f o solicitante recebe 42501',
  teste.ain(format('perform public.ler_historico_do_registro(%s, null, 10)', current_setting('ain.h1'))) = '42501');
reset role;
select pg_temp.ain_como(6);
set role authenticated;
select teste.ok('AIN14g o perfil de demonstração isolado não lê o histórico de registro real',
  teste.ain(format('perform public.ler_historico_do_registro(%s, null, 10)', current_setting('ain.h1'))) = 'P0002');
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente'] where id;
select teste.como(pg_temp.ain_id(1)::text, 'aal1');
set local role authenticated;
select teste.ain(format('perform public.ler_historico_do_registro(%s, null, 10)', current_setting('ain.h1'))) as mfa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN14h sem o segundo fator exigido, 42501', :'mfa' = '42501', :'mfa');
-- A linha escrita antes da anonimização guarda o título; a leitura mascara.
begin;
set local session_replication_role = replica;
update public.tarefas set anonimizado_em = now() where id = current_setting('ain.h4')::bigint;
commit;
select teste.ok('AIN14i a trilha ainda guarda o texto anterior (a máscara é da leitura)',
  exists (select 1 from public.auditoria a where a.tarefa_id = current_setting('ain.h4')::bigint
            and a.depois ->> 'titulo' = 'AIN segredo antes do apagamento'));
select pg_temp.ain_como(1);
set role authenticated;
select set_config('ain.histm', pg_temp.ain_hist(current_setting('ain.h4'))::text, false);
select teste.ok('AIN14j registro anonimizado não devolve o que a anonimização apaga',
  current_setting('ain.histm') not like '%AIN segredo antes do apagamento%' and current_setting('ain.histm') not like '%AIN histórico anonimizar%',
  current_setting('ain.histm'));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AIN15 (283, e a 282 como verificação): a tarefa de incidente
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values (pg_temp.ain_id(8), teste.em('ain8'));
insert into public.perfis (id, nome, email) values (pg_temp.ain_id(8), 'Auditora AIN', teste.em('ain8'));
insert into public.papeis_usuario (usuario_id, papel) values (pg_temp.ain_id(8), 'auditor');
select set_config('ain.itn', (select numero from public.tarefas where id = current_setting('ain.it')::bigint), false),
       set_config('ain.nn', (select numero from public.tarefas where id = current_setting('ain.n')::bigint), false);
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN15a o atendente lê a ITASK com o pai',
  (select r ->> 'numero' = current_setting('ain.itn') and r -> 'pai' ->> 'numero' = current_setting('ain.nn') and (r ->> 'pode_atender')::boolean
     from public.ler_tarefa_de_incidente(current_setting('ain.itn')) r));
select teste.ok('AIN15b incidente e número inexistente não são tarefa',
  public.ler_tarefa_de_incidente(current_setting('ain.nn')) is null and public.ler_tarefa_de_incidente('ITASK9999999') is null);
select teste.ok('AIN15c a ITASK só aceita nota privada (RN-368)',
  teste.ain(format('perform public.adicionar_nota_formatada(%s, ''x'', false)', current_setting('ain.it'))) = '42501'
  and teste.ain(format('perform public.adicionar_nota_formatada(%s, ''x'', true)', current_setting('ain.it'))) = 'aceito');
reset role;
select pg_temp.ain_como(8);
set role authenticated;
select teste.ok('AIN15d o auditor lê mas não atende: a tela da tarefa não abre para ele',
  teste.ain(format('perform public.ler_tarefa_de_incidente(%L)', current_setting('ain.itn'))) = '42501');
reset role;
select pg_temp.ain_como(3);
set role authenticated;
select teste.ok('AIN15e agente de outro grupo não lê a ITASK, e a linha do tempo do pai não traz a nota dela (RLS, 282)',
  public.ler_tarefa_de_incidente(current_setting('ain.itn')) is null
  and public.ler_linha_do_tempo(current_setting('ain.n')::bigint, 'tudo', true, null, 30) is null
  and (select count(*) from public.notas_privadas where tarefa_id = current_setting('ain.it')::bigint) = 0);
reset role;
select pg_temp.ain_como(1);
set role authenticated;
select set_config('ain.r', teste.ain(format(
  'perform public.cancelar_registro(%s, %s, %s, null)', current_setting('ain.it'),
  (select versao from public.tarefas where id = current_setting('ain.it')::bigint),
  (select id from public.motivos_cancelamento where tipo = 'tarefa_incidente' and rotulo = 'Não é mais necessária'))), false);
select teste.ok('AIN15f a ITASK se cancela com motivo próprio (PEND-512)',
  current_setting('ain.r') = 'aceito'
  and (select estado from public.tarefas where id = current_setting('ain.it')::bigint) = 'cancelada',
  current_setting('ain.r'));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AIN16 (C15): formatos das notas do solicitante
-- ---------------------------------------------------------------------
select pg_temp.ain_como(1);
set role authenticated;
select set_config('ain.nf', public.adicionar_nota_formatada(current_setting('ain.n')::bigint, 'resposta *formatada* viva', false)->>'id', false);
reset role;
select pg_temp.ain_como(4);
set role authenticated;
select teste.ok('AIN16a o solicitante recebe só os ids das notas formatadas visíveis',
  public.formatos_das_notas_do_incidente(current_setting('ain.nn'))
    = jsonb_build_object('ids', jsonb_build_array(current_setting('ain.n1')::bigint, current_setting('ain.nf')::bigint)),
  public.formatos_das_notas_do_incidente(current_setting('ain.nn'))::text);
select teste.ok('AIN16b número que não é incidente recebe nulo',
  public.formatos_das_notas_do_incidente(current_setting('ain.itn')) is null
  and public.formatos_das_notas_do_incidente('INC9999999') is null
  and public.formatos_das_notas_do_incidente(null) is null);
reset role;
select pg_temp.ain_como(1);
set role authenticated;
select teste.ok('AIN16c o pedido de outra pessoa recebe nulo, também a quem atende',
  public.formatos_das_notas_do_incidente(current_setting('ain.nn')) is null);
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.instalacao set mfa_obrigatorio_papeis = array['agente'] where id;
insert into public.papeis_usuario (usuario_id, papel) values (pg_temp.ain_id(4), 'agente');
select teste.como(pg_temp.ain_id(4)::text, 'aal1');
set local role authenticated;
select coalesce(public.formatos_das_notas_do_incidente(current_setting('ain.nn'))::text, 'nulo') as mfa \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.perfis set ativo = false where id = pg_temp.ain_id(4);
select teste.como(pg_temp.ain_id(4)::text, 'aal2');
set local role authenticated;
select coalesce(public.formatos_das_notas_do_incidente(current_setting('ain.nn'))::text, 'nulo') as inat \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
begin;
update public.perfis set lote_demo_id = pg_temp.ain_id(900) where id = pg_temp.ain_id(4);
select teste.como(pg_temp.ain_id(4)::text, 'aal2');
set local role authenticated;
select coalesce(public.formatos_das_notas_do_incidente(current_setting('ain.nn'))::text, 'nulo') as demo \gset
rollback;
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AIN16d sem segundo fator e em demonstração cruzada recebe nulo',
  :'mfa' = 'nulo' and :'demo' = 'nulo', concat_ws(' ', :'mfa', :'demo'));
-- Separada: a Prova 77 tira a conta ativa de privado.usuario_ativo.
select teste.ok('AIN16e conta inativa recebe nulo', :'inat' = 'nulo', :'inat');

-- ---------------------------------------------------------------------
-- AIN17 (CT-IN12): o portão de nota privada em saída e a formatação
-- ---------------------------------------------------------------------
begin;
select set_config('ain.p', pg_temp.ain_novo('AIN portão')::text, false);
insert into public.notas_privadas (tarefa_id, autor_id, corpo, formato) values
  (current_setting('ain.p')::bigint, pg_temp.ain_id(1), E'**Senha** do `cofre` é [zebra azul](https://a.example)\n- trocar amanhã', 'markdown_nota');
commit;
create function pg_temp.ain_saida(p_corpo text) returns text language plpgsql as $$
declare v text;
begin
  insert into public.fila_envios (canal, destino, tarefa_id, corpo)
  values ('email', 'm' || chr(64) || 'ex.com', current_setting('ain.p')::bigint, p_corpo) returning estado into v;
  return v;
end $$;
begin;
select teste.ok('AIN17a a saída com o texto formatado literal é bloqueada',
  pg_temp.ain_saida(E'**Senha** do `cofre` é [zebra azul](https://a.example)\n- trocar amanhã') = 'bloqueada_nota_privada');
select teste.ok('AIN17b e também o texto como a tela mostra, sem as marcas',
  pg_temp.ain_saida(E'Senha do cofre é zebra azul\ntrocar amanhã') = 'bloqueada_nota_privada');
select teste.ok('AIN17c legítimo: texto sem relação segue pendente',
  pg_temp.ain_saida('Seu registro foi atualizado.') = 'pendente');
rollback;
