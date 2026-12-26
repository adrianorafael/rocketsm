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
-- Devolve o que o arquivo mudou
-- ---------------------------------------------------------------------
update public.definicoes_sla set ativo = false where calendario_id = current_setting('aps.cal')::bigint;
update public.definicoes_sla set ativo = true
 where id = any (string_to_array(nullif(current_setting('aps.defs'), ''), ',')::bigint[]);
update public.motivos_espera m set pausa_sla = (current_setting('aps.pausa')::jsonb ->> m.codigo)::boolean;
