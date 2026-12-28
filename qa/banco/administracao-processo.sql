-- =====================================================================
-- Spec 0033: administração de processo, SLA, parâmetros e autenticação
-- (APS, prefixo c3300000). Antes do configuracao.sql. Desativa as
-- definições de SLA dos arquivos anteriores para medir só as próprias e as
-- devolve no fim; devolve também o pausa_sla dos motivos de espera.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
reset role;
select set_config('request.jwt.claims', '', false);

select set_config('aps.defs', coalesce((select string_agg(id::text, ',') from public.definicoes_sla where ativo), ''), false);
update public.definicoes_sla set ativo = false where ativo;
select set_config('aps.pausa', (select jsonb_object_agg(codigo, pausa_sla)::text from public.motivos_espera), false);
update public.motivos_espera set pausa_sla = true where codigo = 'aguardando_usuario';
update public.motivos_espera set pausa_sla = false where codigo = 'aguardando_fornecedor';

insert into public.servicos (nome) values ('APS serviço');
select set_config('aps.srv', (select id::text from public.servicos where nome = 'APS serviço'), false);
insert into public.calendarios (nome, vinte_quatro_sete) values ('APS 24x7', true);
select set_config('aps.cal', (select id::text from public.calendarios where nome = 'APS 24x7'), false);
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id)
select x.nome, x.tipo, 'pedido', x.metrica, x.meta, current_setting('aps.cal')::bigint
  from (values ('APS INC resposta', 'incidente', 'resposta', 60),
               ('APS INC resolução', 'incidente', 'resolucao', 600),
               ('APS PRB resposta', 'problema', 'resposta', 240),
               ('APS PRB resolução', 'problema', 'resolucao', 2400)) x (nome, tipo, metrica, meta);

create function pg_temp.aps_inc(p_titulo text) returns bigint language plpgsql as $$
declare v bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, prioridade) values ('incidente', 'novo', p_titulo, 'P3') returning id into v;
  insert into public.incidentes (id) values (v);
  return v;
end $$;
create function pg_temp.aps_prb(p_titulo text) returns bigint language plpgsql as $$
declare v bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, prioridade, servico_id)
  values ('problema', 'novo', p_titulo, 'P3', current_setting('aps.srv')::bigint) returning id into v;
  insert into public.problemas (id) values (v);
  return v;
end $$;
-- Relógio da métrica de um registro.
create function pg_temp.aps_rel(p_tarefa bigint, p_metrica text) returns public.relogios_sla language sql as $$
  select r.* from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
   where r.tarefa_id = p_tarefa and d.metrica = p_metrica;
$$;

-- ---------------------------------------------------------------------
-- APS05 (emenda 1, C3): pausar e retomar decidem pelo relógio
-- ---------------------------------------------------------------------
begin;
select set_config('aps.i1', pg_temp.aps_inc('APS desliga a pausa na espera')::text, false),
       set_config('aps.i2', pg_temp.aps_inc('APS liga a pausa na espera')::text, false);
commit;
update public.tarefas set estado = 'em_atendimento' where id in (current_setting('aps.i1')::bigint, current_setting('aps.i2')::bigint);

update public.tarefas set estado = 'em_espera', motivo_espera = 'aguardando_usuario' where id = current_setting('aps.i1')::bigint;
select teste.ok('APS05c controle: motivo que pausa pausa o relógio',
  (select estado = 'pausado' and pausado_desde is not null
     from pg_temp.aps_rel(current_setting('aps.i1')::bigint, 'resolucao')));
update public.motivos_espera set pausa_sla = false where codigo = 'aguardando_usuario';
update public.tarefas set estado = 'em_atendimento', motivo_espera = null where id = current_setting('aps.i1')::bigint;
select teste.ok('APS05a desligar a pausa durante a espera: ao sair, o relógio retoma',
  (select estado = 'em_curso' and pausado_desde is null and ultimo_reinicio_em is not null and proximo_marco_em is not null
     from pg_temp.aps_rel(current_setting('aps.i1')::bigint, 'resolucao')));
update public.motivos_espera set pausa_sla = true where codigo = 'aguardando_usuario';

update public.tarefas set estado = 'em_espera', motivo_espera = 'aguardando_fornecedor' where id = current_setting('aps.i2')::bigint;
select teste.ok('APS05d controle: motivo que não pausa mantém o relógio em curso',
  (select estado = 'em_curso' and pausado_desde is null
     from pg_temp.aps_rel(current_setting('aps.i2')::bigint, 'resolucao')));
update public.motivos_espera set pausa_sla = true where codigo = 'aguardando_fornecedor';
update public.tarefas set motivo_espera = 'aguardando_usuario' where id = current_setting('aps.i2')::bigint;
select teste.ok('APS05b ligar a pausa e trocar de motivo pausa o relógio',
  (select estado = 'pausado' and pausado_desde is not null
     from pg_temp.aps_rel(current_setting('aps.i2')::bigint, 'resolucao')));
update public.tarefas set estado = 'em_atendimento', motivo_espera = null where id = current_setting('aps.i2')::bigint;
select teste.ok('APS05e controle: ao sair da espera pausada, retoma',
  (select estado = 'em_curso' and pausado_desde is null
     from pg_temp.aps_rel(current_setting('aps.i2')::bigint, 'resolucao')));
update public.motivos_espera set pausa_sla = false where codigo = 'aguardando_fornecedor';

-- ---------------------------------------------------------------------
-- APS08 (RN-303): a resposta do problema é cumprida ao sair de 'novo'
-- ---------------------------------------------------------------------
begin;
select set_config('aps.p1', pg_temp.aps_prb('APS problema em análise')::text, false),
       set_config('aps.p2', pg_temp.aps_prb('APS problema cancelado')::text, false);
commit;
select teste.ok('APS08c controle: o problema nasce com a resposta em curso',
  (select concluido_em is null and estado = 'em_curso'
     from pg_temp.aps_rel(current_setting('aps.p1')::bigint, 'resposta')));
update public.tarefas set estado = 'em_analise' where id = current_setting('aps.p1')::bigint;
select teste.ok('APS08a sair de novo cumpre a resposta e a resolução segue',
  (select estado = 'cumprido' and concluido_em is not null and proximo_marco_em is null
     from pg_temp.aps_rel(current_setting('aps.p1')::bigint, 'resposta'))
  and (select concluido_em is null from pg_temp.aps_rel(current_setting('aps.p1')::bigint, 'resolucao')));
update public.tarefas set estado = 'cancelado' where id = current_setting('aps.p2')::bigint;
select teste.ok('APS08b cancelar de novo cancela a resposta',
  (select estado = 'cancelado' from pg_temp.aps_rel(current_setting('aps.p2')::bigint, 'resposta')));

-- ---------------------------------------------------------------------
-- APS09 (C1): marco de relógio marcado não é avaliado (lote 1). Tudo numa
-- transação desfeita: avaliar_slas é global e violação não se apaga.
-- ---------------------------------------------------------------------
begin;
select set_config('aps.a', pg_temp.aps_inc('APS marcado recalculado')::text, false),
       set_config('aps.b', pg_temp.aps_inc('APS marcado pendente')::text, false),
       set_config('aps.c', pg_temp.aps_inc('APS controle vencido')::text, false);
set constraints all immediate;
update public.relogios_sla set precisa_recalculo = false where precisa_recalculo;
update public.relogios_sla set prazo_em = now() - interval '1 hour', proximo_marco_em = now() - interval '1 hour',
       proximo_marco_percentual = 100, ultimo_alerta_percentual = 75, precisa_recalculo = true
 where tarefa_id = current_setting('aps.a')::bigint
   and id = (select id from pg_temp.aps_rel(current_setting('aps.a')::bigint, 'resolucao'));
update public.relogios_sla set prazo_em = now() - interval '36500 days', proximo_marco_em = now() - interval '36500 days',
       proximo_marco_percentual = 100, ultimo_alerta_percentual = 75, precisa_recalculo = true
 where id = (select id from pg_temp.aps_rel(current_setting('aps.b')::bigint, 'resolucao'));
update public.relogios_sla set prazo_em = now() - interval '36000 days', proximo_marco_em = now() - interval '36000 days',
       proximo_marco_percentual = 100, ultimo_alerta_percentual = 75
 where id = (select id from pg_temp.aps_rel(current_setting('aps.c')::bigint, 'resolucao'));
select privado.avaliar_slas(1) is not null;
select (select not precisa_recalculo and violado_em is null and prazo_em > now()
          from pg_temp.aps_rel(current_setting('aps.a')::bigint, 'resolucao')) as aps09c,
       (select precisa_recalculo and violado_em is null
          from pg_temp.aps_rel(current_setting('aps.b')::bigint, 'resolucao')) as aps09a,
       (select violado_em is not null from pg_temp.aps_rel(current_setting('aps.c')::bigint, 'resolucao')) as aps09b
\gset
rollback;
select teste.ok('APS09a marco de relógio ainda marcado não vira violação', :'aps09a'::boolean);
select teste.ok('APS09b controle: o marco vencido sem marca é avaliado', :'aps09b'::boolean);
select teste.ok('APS09c controle: o relógio do lote é recalculado', :'aps09c'::boolean);

-- ---------------------------------------------------------------------
-- APS17 (PEND-605): o relógio com erro não derruba a etapa. Um gatilho
-- temporário em eventos_relogio_sla faz falhar o marco de um relógio e o
-- recálculo de outro; o terceiro segue. Tudo numa transação desfeita, e a
-- chamada passa por um invólucro que devolve o erro geral em vez de abortar.
-- ---------------------------------------------------------------------
create function pg_temp.aps_avaliar(p_lote int) returns jsonb language plpgsql as $$
begin
  return privado.avaliar_slas(p_lote);
exception when others then
  return jsonb_build_object('erro_geral', sqlstate);
end $$;
begin;
select set_config('aps.f1', pg_temp.aps_inc('APS marco com falha')::text, false),
       set_config('aps.f2', pg_temp.aps_inc('APS marco sem falha')::text, false),
       set_config('aps.f3', pg_temp.aps_inc('APS recálculo com falha')::text, false);
set constraints all immediate;
select set_config('aps.r1', (select id from pg_temp.aps_rel(current_setting('aps.f1')::bigint, 'resolucao'))::text, false),
       set_config('aps.r2', (select id from pg_temp.aps_rel(current_setting('aps.f2')::bigint, 'resolucao'))::text, false),
       set_config('aps.r3', (select id from pg_temp.aps_rel(current_setting('aps.f3')::bigint, 'resolucao'))::text, false);
update public.relogios_sla set precisa_recalculo = false where precisa_recalculo;
update public.relogios_sla set proximo_marco_em = now() - interval '36600 days', proximo_marco_percentual = 90,
       ultimo_alerta_percentual = 75
 where id in (current_setting('aps.r1')::bigint, current_setting('aps.r2')::bigint);
update public.relogios_sla set precisa_recalculo = true where id = current_setting('aps.r3')::bigint;
create function public.aps17_falhar() returns trigger language plpgsql as $$
begin
  if new.relogio_id in (current_setting('aps.r1')::bigint, current_setting('aps.r3')::bigint) then
    raise exception 'falha de teste' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger aps17_falhar before insert on public.eventos_relogio_sla for each row execute function public.aps17_falhar();
select set_config('aps.res', pg_temp.aps_avaliar(10)::text, false);
select (current_setting('aps.res')::jsonb ? 'erro_geral') is false
         and (select ultimo_alerta_percentual = 90 from public.relogios_sla where id = current_setting('aps.r2')::bigint) as aps17a,
       (select ultimo_alerta_percentual = 75 from public.relogios_sla where id = current_setting('aps.r1')::bigint)
         and (select precisa_recalculo from public.relogios_sla where id = current_setting('aps.r3')::bigint) as aps17b,
       coalesce((select array_agg((f ->> 'relogio_id')::bigint order by (f ->> 'relogio_id')::bigint)
                   from jsonb_array_elements(current_setting('aps.res')::jsonb -> 'relogios_com_falha') f)
                = array[current_setting('aps.r1')::bigint, current_setting('aps.r3')::bigint],
                false)
         and (select bool_and(f ->> 'erro' = 'P0001' and (select count(*) from jsonb_object_keys(f)) = 2)
                from jsonb_array_elements(current_setting('aps.res')::jsonb -> 'relogios_com_falha') f) as aps17c
\gset
rollback;
select teste.ok('APS17a o relógio sem erro é avaliado mesmo com outro falhando', :'aps17a'::boolean);
select teste.ok('APS17b o que falhou fica como estava (marco e marca de recálculo)', :'aps17b'::boolean);
select teste.ok('APS17c a resposta lista só o id e o sqlstate de cada relógio que falhou', :'aps17c'::boolean);

-- ---------------------------------------------------------------------
-- APS01 e APS06 (emenda 2): autenticação. Fixtures c3300000: 1
-- administradora, 2 administradora sem fator, 3 agente.
-- ---------------------------------------------------------------------
create function pg_temp.aps_id(p_n int) returns uuid language sql immutable as $$
  select ('c3300000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
insert into auth.users (id, email) select pg_temp.aps_id(n), teste.em('aps' || n) from generate_series(1, 3) n;
insert into public.perfis (id, nome, email)
select pg_temp.aps_id(n), 'APS pessoa ' || n, teste.em('aps' || n) from generate_series(1, 3) n;
insert into public.papeis_usuario (usuario_id, papel)
values (pg_temp.aps_id(1), 'administrador'), (pg_temp.aps_id(2), 'administrador'), (pg_temp.aps_id(3), 'agente');
select set_config('aps.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set mfa_obrigatorio_papeis = '{}' where id;
select set_config('aps.em', (select atualizado_em::text from public.instalacao), false);
grant execute on function pg_temp.aps_id(int) to authenticated;

select teste.como(pg_temp.aps_id(3)::text, 'aal2'); set role authenticated;
select teste.ok('APS01a agente não lê a autenticação',
  teste.estado('select public.ler_autenticacao_da_administracao()') = '42501');
select teste.ok('APS01b agente não grava o MFA',
  teste.ataque($q$perform public.definir_mfa_obrigatorio('{}'::text[], now(), null)$q$) = '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{administrador}' where id;
select teste.como(pg_temp.aps_id(1)::text, 'aal1'); set role authenticated;
select teste.ok('APS01c administradora em aal1 com MFA exigido não lê',
  teste.estado('select public.ler_autenticacao_da_administracao()') = '42501');
select teste.ok('APS01d administradora em aal1 com MFA exigido não grava',
  teste.ataque($q$perform public.definir_mfa_obrigatorio('{}'::text[], now(), null)$q$) = '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}' where id;
select set_config('aps.em', (select atualizado_em::text from public.instalacao), false);

select teste.como_reautenticado(pg_temp.aps_id(1)::text, 'aal2', 0);
set role authenticated;
select teste.ok('APS06h controle: administradora lê',
  (public.ler_autenticacao_da_administracao() -> 'mfa_obrigatorio_papeis') = '[]'::jsonb);
reset role;
select teste.como_reautenticado(pg_temp.aps_id(1)::text, 'aal2', 3600);
set role authenticated;
select teste.ok('APS06a sem código recente: 28R01',
  teste.ataque(format($q$perform public.definir_mfa_obrigatorio('{administrador}', %L, null)$q$, current_setting('aps.em'))) = '28R01');
reset role;
-- Fator novo (o gatilho marca a mudança agora).
insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, created_at, updated_at)
values (pg_temp.aps_id(2), 'aps', 'totp', 'verified', now(), now());
select teste.como_reautenticado(pg_temp.aps_id(2)::text, 'aal2', 0);
set role authenticated;
select teste.ok('APS06b fator novo: 28R02',
  teste.ataque(format($q$perform public.definir_mfa_obrigatorio('{administrador}', %L, null)$q$, current_setting('aps.em'))) = '28R02');
reset role;
select teste.como_reautenticado(pg_temp.aps_id(1)::text, 'aal2', 0);
set role authenticated;
select teste.ok('APS06c papel fora da lista, nulo ou repetido: 22023',
  teste.ataque(format($q$perform public.definir_mfa_obrigatorio('{gerente}', %L, null)$q$, current_setting('aps.em'))) = '22023'
  and teste.ataque(format($q$perform public.definir_mfa_obrigatorio(null, %L, null)$q$, current_setting('aps.em'))) = '22023'
  and teste.ataque(format($q$perform public.definir_mfa_obrigatorio('{agente,agente}', %L, null)$q$, current_setting('aps.em'))) = '22023'
  and teste.ataque(format($q$perform public.definir_mfa_obrigatorio(array[null]::text[], %L, null)$q$, current_setting('aps.em'))) = '22023');
select teste.ok('APS06d trava velha: 40001',
  teste.ataque($q$perform public.definir_mfa_obrigatorio('{administrador}', '2000-01-01', null)$q$) = '40001');
reset role;
select set_config('aps.aud', (select count(*)::text from public.auditoria where tabela = 'instalacao'), false);
select teste.como_reautenticado(pg_temp.aps_id(1)::text, 'aal2', 0);
set role authenticated;
select teste.ok('APS06e com código recente grava, em ordem',
  (public.definir_mfa_obrigatorio('{coordenador,administrador}', current_setting('aps.em')::timestamptz, null)
     -> 'mfa_obrigatorio_papeis') = '["administrador", "coordenador"]'::jsonb);
select teste.ok('APS06f quem ligou continua entrando (aal2)',
  (public.ler_autenticacao_da_administracao() -> 'mfa_obrigatorio_papeis') = '["administrador", "coordenador"]'::jsonb);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APS06g a troca deixa trilha',
  (select count(*) from public.auditoria where tabela = 'instalacao') > current_setting('aps.aud')::bigint);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('aps.mfa')::text[] where id;

-- ---------------------------------------------------------------------
-- Emenda 3: SLA e calendários da administração (APS01 a APS04, APS07,
-- APS10 a APS16). Administradora 1, agente 3.
-- ---------------------------------------------------------------------
create extension if not exists dblink;
-- Dados de um calendário, no formato de salvar_calendario.
create function pg_temp.aps_cal(p_nome text, p_horarios jsonb default '[]', p_fuso text default 'America/Sao_Paulo',
  p_247 boolean default false, p_ativo boolean default true, p_feriados jsonb default '[]') returns jsonb language sql immutable as $$
  select jsonb_build_object('nome', p_nome, 'fuso', p_fuso, 'vinte_quatro_sete', p_247, 'ativo', p_ativo,
                            'horarios', p_horarios, 'feriados', p_feriados);
$$;
-- Dados de uma definição, a partir da linha gravada, com as chaves trocadas.
create function pg_temp.aps_def(p_id bigint, p_troca jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('nome', d.nome, 'tipo_registro', d.tipo_registro, 'metrica', d.metrica, 'prioridade', d.prioridade,
    'duracao_minutos', d.duracao_minutos, 'calendario_id', d.calendario_id, 'estados_pausa', d.estados_pausa,
    'alerta_percentuais', d.alerta_percentuais, 'reatribuir_coordenador', d.reatribuir_coordenador, 'ativo', d.ativo) || p_troca
    from public.definicoes_sla d where d.id = p_id;
$$;
create function pg_temp.aps_salvar_cal(p_id bigint, p_dados jsonb) returns text language sql as $$
  select format('perform public.salvar_calendario(%L, %L, %L)', p_id,
                (select atualizado_em from public.calendarios where id = p_id), p_dados);
$$;
create function pg_temp.aps_salvar_def(p_id bigint, p_dados jsonb) returns text language sql as $$
  select format('perform public.salvar_definicao_sla(%L, %L, %L)', p_id,
                (select atualizado_em from public.definicoes_sla where id = p_id), p_dados);
$$;
create function pg_temp.aps_def_id(p_nome text) returns bigint language sql as $$
  select id from public.definicoes_sla where nome = p_nome and substituida_por is null order by id desc limit 1;
$$;
grant execute on all functions in schema pg_temp to authenticated;
select set_config('aps.def', pg_temp.aps_def_id('APS INC resolução')::text, false);
select set_config('aps.seg', '[{"dia_semana": 1, "inicio": "08:00", "fim": "18:00"}]', false),
       set_config('aps.um', '[{"dia_semana": 1, "inicio": "08:00", "fim": "08:01"}]', false);

-- APS01: quem não administra.
select set_config('aps.q1', pg_temp.aps_salvar_def(current_setting('aps.def')::bigint, pg_temp.aps_def(current_setting('aps.def')::bigint)), false),
       set_config('aps.q2', format('perform public.salvar_calendario(null, null, %L)', pg_temp.aps_cal('APS intrusa', current_setting('aps.seg')::jsonb)), false);
select teste.como(pg_temp.aps_id(3)::text, 'aal2'); set role authenticated;
select teste.ok('APS01e agente não lê o SLA da administração',
  teste.estado('select public.ler_sla_da_administracao()') = '42501');
select teste.ok('APS01f agente não carrega o padrão', teste.ataque('perform public.carregar_sla_padrao()') = '42501');
select teste.ok('APS01g agente não grava definição', teste.ataque(current_setting('aps.q1')) = '42501');
select teste.ok('APS01h agente não grava calendário', teste.ataque(current_setting('aps.q2')) = '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{administrador}' where id;
select teste.como(pg_temp.aps_id(1)::text, 'aal1'); set role authenticated;
select teste.ok('APS01i administradora em aal1 com MFA exigido não lê o SLA',
  teste.estado('select public.ler_sla_da_administracao()') = '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('aps.mfa')::text[] where id;

-- APS02: carga do padrão sobre tabelas vazias, numa transação desfeita.
begin;
set local session_replication_role = replica;
delete from public.regras_escalonamento;
delete from public.definicoes_sla;
delete from public.calendarios;
set local session_replication_role = origin;
insert into public.calendarios (nome, vinte_quatro_sete) values ('APS de antes', true);
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select public.carregar_sla_padrao() as carga \gset
select teste.ataque('perform public.carregar_sla_padrao()') as segunda \gset
select public.ler_sla_da_administracao() as lido \gset
reset role;
select (:'carga'::jsonb = '{"definicoes": 28, "feriados": 18}'::jsonb
        and (select count(*) from public.definicoes_sla) = 28
        and (select count(*) from public.calendarios) = 3
        and (select count(*) from public.horarios_expediente h join public.calendarios c on c.id = h.calendario_id
              where c.nome = 'Expediente padrão' and h.inicio = '08:00' and h.fim = '18:00' and h.dia_semana between 1 and 5) = 5) as aps02a,
       (select count(*) from jsonb_array_elements(:'sla_padrao'::jsonb -> 'definicoes') f
          join public.definicoes_sla d on d.nome = f ->> 'nome' and d.tipo_registro = f ->> 'tipo' and d.metrica = f ->> 'metrica'
           and d.prioridade = f ->> 'prioridade' and d.duracao_minutos = (f ->> 'minutos')::int and d.padrao_itil and d.ativo
           and d.nivel = case when d.tipo_registro in ('tarefa_catalogo', 'tarefa_incidente') then 'tarefa' else 'pedido' end
          join public.calendarios c on c.id = d.calendario_id and c.vinte_quatro_sete = (f ->> 'corrido')::boolean
         ) = 28 as aps02b,
       :'segunda' = '23505' as aps02c,
       (select count(*) = 18 from public.feriados f join public.calendarios c on c.id = f.calendario_id
          join jsonb_array_elements(:'sla_padrao'::jsonb -> 'feriados') x on to_char(f.data, 'MM-DD') = x ->> 'dia' and f.nome = x ->> 'nome'
         where c.nome = 'Expediente padrão'
           and extract(year from f.data) - extract(year from now() at time zone c.fuso) in (0, 1)) as aps02d,
       jsonb_array_length(:'lido'::jsonb -> 'definicoes') = 28 as aps02e
\gset
select set_config('request.jwt.claims', '', false);
rollback;
select teste.ok('APS02a a carga cria 28 definições, os dois calendários e o expediente', :'aps02a'::boolean);
select teste.ok('APS02b as definições são as da RN-303, com o nível pelo tipo', :'aps02b'::boolean);
select teste.ok('APS02c a segunda carga é recusada', :'aps02c'::boolean);
select teste.ok('APS02d os feriados do ano corrente e do seguinte', :'aps02d'::boolean);
select teste.ok('APS02e a leitura devolve as 28', :'aps02e'::boolean);

-- APS03 e APS07: versionar, gravar no lugar, trava e versão substituída.
insert into public.grupos (nome, definicao_sla_padrao_id) values ('APS grupo', current_setting('aps.def')::bigint);
insert into public.regras_escalonamento (definicao_sla_id, percentual, acao)
values (current_setting('aps.def')::bigint, 75, 'notificar_coordenador');
select set_config('aps.q1', pg_temp.aps_salvar_def(current_setting('aps.def')::bigint,
  pg_temp.aps_def(current_setting('aps.def')::bigint, '{"nome": "APS INC resolução", "duracao_minutos": 900}')), false),
  set_config('aps.velho', pg_temp.aps_def(current_setting('aps.def')::bigint)::text, false);
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('APS07a trava velha da definição: 40001', teste.ataque(format(
  'perform public.salvar_definicao_sla(%s, %L, %L)', current_setting('aps.def'), '2000-01-01', current_setting('aps.velho'))) = '40001');
select set_config('aps.r', public.salvar_definicao_sla(current_setting('aps.def')::bigint,
  (select atualizado_em from public.definicoes_sla where id = current_setting('aps.def')::bigint),
  pg_temp.aps_def(current_setting('aps.def')::bigint, '{"duracao_minutos": 900}'))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('aps.nova', current_setting('aps.r')::jsonb ->> 'id', false),
       set_config('aps.i3', pg_temp.aps_inc('APS depois da versão')::text, false);
select teste.ok('APS03a meta nova em definição com relógio cria versão e substitui a anterior',
  (current_setting('aps.r')::jsonb ->> 'nova_versao')::boolean and current_setting('aps.nova') <> current_setting('aps.def')
  and (select not ativo and substituida_por = current_setting('aps.nova')::bigint and duracao_minutos = 600
         from public.definicoes_sla where id = current_setting('aps.def')::bigint));
select teste.ok('APS03b o relógio antigo fica na anterior e o registro novo usa a nova',
  current_setting('aps.nova') <> current_setting('aps.def') and (select definicao_sla_id = current_setting('aps.def')::bigint and meta_minutos = 600
     from pg_temp.aps_rel(current_setting('aps.i1')::bigint, 'resolucao'))
  and (select definicao_sla_id = current_setting('aps.nova')::bigint and meta_minutos = 900
     from pg_temp.aps_rel(current_setting('aps.i3')::bigint, 'resolucao')));
select teste.ok('APS03c a versão nova leva as regras e o grupo',
  current_setting('aps.nova') <> current_setting('aps.def') and (select count(*) = 1 from public.regras_escalonamento where definicao_sla_id = current_setting('aps.nova')::bigint)
  and (select definicao_sla_padrao_id = current_setting('aps.nova')::bigint from public.grupos where nome = 'APS grupo'));
select set_config('aps.q1', pg_temp.aps_salvar_def(current_setting('aps.def')::bigint,
  pg_temp.aps_def(current_setting('aps.def')::bigint, '{"ativo": false}')), false),
  set_config('aps.q2', format('perform public.salvar_definicao_sla(null, null, %L)',
    pg_temp.aps_def(current_setting('aps.nova')::bigint, '{"nome": "APS repetida"}')), false);
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('APS13a a versão substituída não é mais editada', teste.ataque(current_setting('aps.q1')) = '40001');
select teste.ok('APS13b segunda definição ativa com a mesma chave: 23505', teste.ataque(current_setting('aps.q2')) = '23505');
select set_config('aps.r', public.salvar_definicao_sla(current_setting('aps.nova')::bigint,
  (select atualizado_em from public.definicoes_sla where id = current_setting('aps.nova')::bigint),
  pg_temp.aps_def(current_setting('aps.nova')::bigint, '{"nome": "APS INC resolução renomeada"}'))::text, false);
select teste.ok('APS03d mudar só o nome grava na própria linha',
  not (current_setting('aps.r')::jsonb ->> 'nova_versao')::boolean
  and current_setting('aps.r')::jsonb ->> 'id' = current_setting('aps.nova'));
select set_config('aps.r', public.salvar_definicao_sla(null, null, jsonb_build_object('nome', 'APS sem relógio',
  'tipo_registro', 'tarefa_mudanca', 'metrica', 'resolucao', 'prioridade', 'P4', 'duracao_minutos', 60,
  'calendario_id', current_setting('aps.cal')::bigint, 'estados_pausa', '[]'::jsonb, 'alerta_percentuais', '[50]'::jsonb,
  'reatribuir_coordenador', false, 'ativo', true))::text, false);
select set_config('aps.sr', current_setting('aps.r')::jsonb ->> 'id', false);
select set_config('aps.r', public.salvar_definicao_sla(current_setting('aps.sr')::bigint,
  (select atualizado_em from public.definicoes_sla where id = current_setting('aps.sr')::bigint),
  pg_temp.aps_def(current_setting('aps.sr')::bigint, '{"duracao_minutos": 90}'))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APS03e sem relógio, a meta nova grava na própria linha, com o nível pelo tipo',
  current_setting('aps.r')::jsonb ->> 'id' = current_setting('aps.sr')
  and (select duracao_minutos = 90 and nivel = 'tarefa' from public.definicoes_sla where id = current_setting('aps.sr')::bigint));

-- APS04: calendário.
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('APS04a sem 24x7 e sem faixa: 23514',
  teste.ataque(format('perform public.salvar_calendario(null, null, %L)', pg_temp.aps_cal('APS vazio'))) = '23514');
select teste.ok('APS04b faixas sobrepostas, invertidas ou três no dia: 23514',
  teste.ataque(format('perform public.salvar_calendario(null, null, %L)', pg_temp.aps_cal('APS x',
    '[{"dia_semana": 1, "inicio": "08:00", "fim": "12:00"}, {"dia_semana": 1, "inicio": "11:00", "fim": "18:00"}]'))) = '23514'
  and teste.ataque(format('perform public.salvar_calendario(null, null, %L)', pg_temp.aps_cal('APS x',
    '[{"dia_semana": 1, "inicio": "18:00", "fim": "08:00"}]'))) = '23514'
  and teste.ataque(format('perform public.salvar_calendario(null, null, %L)', pg_temp.aps_cal('APS x',
    '[{"dia_semana": 1, "inicio": "08:00", "fim": "09:00"}, {"dia_semana": 1, "inicio": "10:00", "fim": "11:00"}, {"dia_semana": 1, "inicio": "12:00", "fim": "13:00"}]'))) = '23514');
select teste.ok('APS04c fuso desconhecido ou data impossível: 22023',
  teste.ataque(format('perform public.salvar_calendario(null, null, %L)', pg_temp.aps_cal('APS x', current_setting('aps.seg')::jsonb, 'Lua/Base'))) = '22023'
  and teste.ataque(format('perform public.salvar_calendario(null, null, %L)', pg_temp.aps_cal('APS x', current_setting('aps.seg')::jsonb,
      p_feriados => '[{"data": "2026-02-30", "nome": "x"}]'))) = '22023');
select teste.ok('APS04d calendário usado por definição ativa não desativa',
  teste.ataque(pg_temp.aps_salvar_cal(current_setting('aps.cal')::bigint,
    pg_temp.aps_cal('APS 24x7', p_247 => true, p_ativo => false))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);
update public.relogios_sla set precisa_recalculo = false where precisa_recalculo;
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select set_config('aps.r', public.salvar_calendario(current_setting('aps.cal')::bigint,
  (select atualizado_em from public.calendarios where id = current_setting('aps.cal')::bigint),
  pg_temp.aps_cal('APS 24x7', p_247 => true))::text, false);
select set_config('aps.r2', public.salvar_calendario(current_setting('aps.cal')::bigint,
  (select atualizado_em from public.calendarios where id = current_setting('aps.cal')::bigint),
  pg_temp.aps_cal('APS 24x7 nome', p_247 => true))::text, false);
reset role;
select teste.ok('APS04e gravar igual ou só o nome não marca relógio',
  (current_setting('aps.r')::jsonb ->> 'relogios_marcados')::int = 0
  and (current_setting('aps.r2')::jsonb ->> 'relogios_marcados')::int = 0
  and not exists (select 1 from public.relogios_sla where precisa_recalculo));
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select set_config('aps.r', public.salvar_calendario(current_setting('aps.cal')::bigint,
  (select atualizado_em from public.calendarios where id = current_setting('aps.cal')::bigint),
  pg_temp.aps_cal('APS 24x7', p_fuso => 'America/Manaus', p_247 => true))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('APS04f mudar o fuso marca os relógios em curso do calendário',
  (current_setting('aps.r')::jsonb ->> 'relogios_marcados')::int > 0
  and not exists (select 1 from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
                   where d.calendario_id = current_setting('aps.cal')::bigint and r.concluido_em is null and not r.precisa_recalculo));

-- APS11 e APS12 (C2): o calendário precisa comportar as metas.
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select set_config('aps.com', public.salvar_calendario(null, null, pg_temp.aps_cal('APS comercial', current_setting('aps.seg')::jsonb)) ->> 'id', false);
select set_config('aps.min', public.salvar_calendario(null, null, pg_temp.aps_cal('APS um minuto', current_setting('aps.um')::jsonb)) ->> 'id', false);
reset role;
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id)
values ('APS PTASK comercial', 'tarefa_problema', 'tarefa', 'resolucao', 6000, current_setting('aps.com')::bigint);
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select teste.ok('APS11 encolher o expediente abaixo da meta ativa: 23514',
  teste.ataque(pg_temp.aps_salvar_cal(current_setting('aps.com')::bigint,
    pg_temp.aps_cal('APS comercial', current_setting('aps.um')::jsonb))) = '23514');
select teste.ok('APS12 meta que o calendário não comporta: 23514',
  teste.ataque(format('perform public.salvar_definicao_sla(null, null, %L)', jsonb_build_object('nome', 'APS impossível',
    'tipo_registro', 'tarefa_mudanca', 'metrica', 'resposta', 'prioridade', null, 'duracao_minutos', 525600,
    'calendario_id', current_setting('aps.min')::bigint, 'estados_pausa', '[]'::jsonb, 'alerta_percentuais', '[]'::jsonb,
    'reatribuir_coordenador', false, 'ativo', true))) = '23514');
reset role;
select set_config('request.jwt.claims', '', false);

-- APS10, APS14 e APS16: duas conexões.
select set_config('aps.conexao', format('dbname=%s user=%s host=%s port=%s', current_database(), current_user,
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
create function pg_temp.aps_abrir() returns void language plpgsql as $$
declare c text;
begin
  foreach c in array array['aps_c1', 'aps_c2'] loop
    perform dblink_connect(c, current_setting('aps.conexao'));
    perform dblink_exec(c, 'set lock_timeout = ''10s''');
    perform set_config('aps.pid_' || c, (select pid::text from dblink(c, 'select pg_backend_pid()') as t (pid int)), false);
    perform dblink_exec(c, 'begin');
  end loop;
end $$;
-- A segunda conexão espera a primeira? Devolve o evento da espera, ou 'livre'.
create function pg_temp.aps_espera() returns text language plpgsql as $$
declare
  v_ate timestamptz := clock_timestamp() + interval '5 seconds';
  v     text;
begin
  loop
    perform pg_stat_clear_snapshot();
    select a.wait_event into v from pg_stat_activity a
     where a.pid = current_setting('aps.pid_aps_c2')::int and a.wait_event_type = 'Lock'
       and current_setting('aps.pid_aps_c1')::int = any (pg_blocking_pids(a.pid));
    if v is not null then
      return v;
    end if;
    if dblink_is_busy('aps_c2') = 0 or clock_timestamp() > v_ate then
      return 'livre';
    end if;
    perform pg_sleep(0.02);
  end loop;
end $$;
create function pg_temp.aps_fechar(p_fim text) returns text language plpgsql as $$
declare v text; e text;
begin
  select r into v from dblink_get_result('aps_c2', false) as t (r text);
  e := dblink_error_message('aps_c2');
  perform * from dblink_get_result('aps_c2', false) as t (r text);
  perform dblink_exec('aps_c2', p_fim);
  perform dblink_disconnect('aps_c1');
  perform dblink_disconnect('aps_c2');
  return coalesce(v, e);
end $$;
create function pg_temp.aps_admin(p_conexao text) returns void language plpgsql as $$
begin
  perform dblink_exec(p_conexao, format('do $x$ begin perform teste.como(%L, ''aal2''); end $x$', pg_temp.aps_id(1)));
  perform dblink_exec(p_conexao, 'set role authenticated');
end $$;

-- APS10 (C1): o tique recalculando não esconde a marca. A primeira conexão
-- faz o papel do tique (limpa a marca e segura); a segunda muda o fuso.
update public.relogios_sla set precisa_recalculo = true
 where tarefa_id = current_setting('aps.i3')::bigint;
select pg_temp.aps_abrir();
select dblink_exec('aps_c1', format('update public.relogios_sla set precisa_recalculo = false where tarefa_id = %s',
  current_setting('aps.i3')));
select pg_temp.aps_admin('aps_c2');
select dblink_send_query('aps_c2', format('select public.salvar_calendario(%s, %L, %L)::text', current_setting('aps.cal'),
  (select atualizado_em from public.calendarios where id = current_setting('aps.cal')::bigint),
  pg_temp.aps_cal('APS 24x7', p_fuso => 'America/Cuiaba', p_247 => true)));
select set_config('aps.espera', pg_temp.aps_espera(), false);
select dblink_exec('aps_c1', 'commit');
select set_config('aps.r', pg_temp.aps_fechar('commit'), false);
select teste.ok('APS10 a mudança espera o tique e marca de novo o relógio',
  current_setting('aps.espera') <> 'livre'
  and (select bool_and(precisa_recalculo) from public.relogios_sla
        where tarefa_id = current_setting('aps.i3')::bigint and concluido_em is null),
  current_setting('aps.espera') || ' ' || current_setting('aps.r'));

-- APS14 (C5): duas cargas ao mesmo tempo; a segunda espera a trava consultiva.
select pg_temp.aps_abrir();
select dblink_exec('aps_c1', 'set local session_replication_role = replica');
select dblink_exec('aps_c1', 'delete from public.definicoes_sla');
select dblink_exec('aps_c1', 'delete from public.calendarios');
select dblink_exec('aps_c1', 'set local session_replication_role = origin');
select pg_temp.aps_admin('aps_c1');
select r is not null as carregou from dblink('aps_c1', 'select public.carregar_sla_padrao()::text') as t (r text) \gset
select pg_temp.aps_admin('aps_c2');
select dblink_send_query('aps_c2', 'select public.carregar_sla_padrao()::text');
select set_config('aps.espera', pg_temp.aps_espera(), false);
select dblink_exec('aps_c1', 'rollback');
select set_config('aps.r', pg_temp.aps_fechar('rollback'), false);
select teste.ok('APS14 a segunda carga espera a trava das gravações de SLA',
  :'carregou'::boolean and current_setting('aps.espera') = 'advisory', current_setting('aps.espera') || ' ' || current_setting('aps.r'));

-- APS16 (C5): o relógio que nasce durante a edição no lugar leva a meta nova.
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id)
values ('APS P1 resposta', 'incidente', 'pedido', 'resposta', 'P1', 600, current_setting('aps.cal')::bigint);
select pg_temp.aps_abrir();
select pg_temp.aps_admin('aps_c1');
select r is not null as editou from dblink('aps_c1', format('select public.salvar_definicao_sla(%s, %L, %L)::text',
  pg_temp.aps_def_id('APS P1 resposta'),
  (select atualizado_em from public.definicoes_sla where id = pg_temp.aps_def_id('APS P1 resposta')),
  pg_temp.aps_def(pg_temp.aps_def_id('APS P1 resposta'), '{"duracao_minutos": 120}'))) as t (r text) \gset
select dblink_send_query('aps_c2', $q$do $d$ declare v bigint; begin
  insert into public.tarefas (tipo, estado, titulo, prioridade) values ('incidente', 'novo', 'APS durante a edição', 'P1') returning id into v;
  insert into public.incidentes (id) values (v);
end $d$$q$);
select set_config('aps.espera', pg_temp.aps_espera(), false);
select dblink_exec('aps_c1', 'commit');
select set_config('aps.r', pg_temp.aps_fechar('commit'), false);
select teste.ok('APS16 o relógio nascido durante a edição leva a meta nova',
  :'editou'::boolean and (select r.meta_minutos = 120 from public.tarefas t cross join lateral pg_temp.aps_rel(t.id, 'resposta') r
                           where t.titulo = 'APS durante a edição'),
  current_setting('aps.espera') || ' ' || current_setting('aps.r'));

-- ---------------------------------------------------------------------
-- Devolve o que o arquivo mudou
-- ---------------------------------------------------------------------
update public.definicoes_sla set ativo = false where nome like 'APS %';
update public.definicoes_sla set ativo = true
 where id = any (string_to_array(nullif(current_setting('aps.defs'), ''), ',')::bigint[]);
update public.motivos_espera m set pausa_sla = (current_setting('aps.pausa')::jsonb ->> m.codigo)::boolean;
\echo MEDICAO
begin;
insert into public.calendarios (nome) values ('APS medida') returning id as mcal \gset
insert into public.horarios_expediente select :mcal, d, '08:00', '18:00' from generate_series(1,5) d;
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id)
values ('APS medida', 'tarefa_mudanca', 'tarefa', 'resolucao', 600, :mcal) returning id as mdef \gset
set local session_replication_role = replica;
alter table public.relogios_sla drop constraint relogios_sla_tarefa_id_definicao_sla_id_key;
insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em, iniciado_em, meta_minutos, estado)
select current_setting('aps.i1')::bigint, :mdef, now(), now(), 600, 'em_curso' from generate_series(1, 10000) g;
set local session_replication_role = origin;
analyze public.relogios_sla;
select jsonb_build_object('nome','APS medida','fuso','America/Sao_Paulo','vinte_quatro_sete',false,'ativo',true,
 'horarios', (select jsonb_agg(jsonb_build_object('dia_semana', d,'inicio','08:00','fim','18:00')) from generate_series(1,5) d),
 'feriados', (select jsonb_agg(jsonb_build_object('data', to_char(date '2027-01-01' + g*3, 'YYYY-MM-DD'), 'nome','f')) from generate_series(1,200) g)) as md \gset
select set_config('aps.md', :'md', false), set_config('aps.mt', (select atualizado_em::text from public.calendarios where id = :mcal), false);
select teste.como(pg_temp.aps_id(1)::text, 'aal2'); set role authenticated;
select set_config('aps.t0', clock_timestamp()::text, false);
select public.salvar_calendario(:mcal, current_setting('aps.mt')::timestamptz, current_setting('aps.md')::jsonb);
select 'MEDIDA ' || (clock_timestamp() - current_setting('aps.t0')::timestamptz);
reset role;
rollback;
