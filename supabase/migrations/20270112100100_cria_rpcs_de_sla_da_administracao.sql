-- Spec 0033, seção 6 e emenda 3: a administração do SLA e dos calendários
-- (TELA-218 a 220). Todas as gravações passam pela mesma trava consultiva
-- (21033, 1) depois da guarda e só rodam em READ COMMITTED (G0033-07).

-- G0033-07 (c): a meta é lida com a definição travada, para o relógio não
-- nascer com a meta antiga e o calendário novo. Cópia de
-- privado.preparar_relogio_sla (20261205120200) com o bloqueio.
create or replace function privado.preparar_relogio_sla() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.meta_minutos is null then
    select d.duracao_minutos into new.meta_minutos from public.definicoes_sla d where d.id = new.definicao_sla_id for key share;
  end if;
  return new;
end;
$$;
revoke execute on function privado.preparar_relogio_sla() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Leitura da TELA-218 a 220, sem as versões substituídas.
-- ---------------------------------------------------------------------
create or replace function public.ler_sla_da_administracao() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null); -- leitura de sla
  return jsonb_build_object(
    'fuso_padrao', (select i.fuso from public.instalacao i where i.id),
    'definicoes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', d.id, 'nome', d.nome, 'tipo_registro', d.tipo_registro, 'nivel', d.nivel, 'metrica', d.metrica,
        'prioridade', d.prioridade, 'item_catalogo_id', d.item_catalogo_id, 'duracao_minutos', d.duracao_minutos,
        'calendario_id', d.calendario_id, 'estados_pausa', d.estados_pausa, 'alerta_percentuais', d.alerta_percentuais,
        'padrao_itil', d.padrao_itil, 'reatribuir_coordenador', d.reatribuir_coordenador, 'ativo', d.ativo,
        'atualizado_em', d.atualizado_em,
        'relogios_em_curso', (select count(*) from public.relogios_sla r where r.definicao_sla_id = d.id and r.concluido_em is null),
        'tem_relogios', exists (select 1 from public.relogios_sla r where r.definicao_sla_id = d.id))
        order by d.tipo_registro, d.metrica, d.prioridade nulls last, d.id)
      from public.definicoes_sla d where d.substituida_por is null), '[]'::jsonb),
    'calendarios', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.nome, 'fuso', c.fuso, 'vinte_quatro_sete', c.vinte_quatro_sete, 'ativo', c.ativo,
        'atualizado_em', c.atualizado_em,
        'horarios', coalesce((select jsonb_agg(jsonb_build_object('dia_semana', h.dia_semana,
              'inicio', to_char(h.inicio, 'HH24:MI'), 'fim', to_char(h.fim, 'HH24:MI')) order by h.dia_semana, h.inicio)
            from public.horarios_expediente h where h.calendario_id = c.id), '[]'::jsonb),
        'feriados', coalesce((select jsonb_agg(jsonb_build_object('data', f.data, 'nome', f.nome) order by f.data)
            from public.feriados f where f.calendario_id = c.id), '[]'::jsonb),
        'relogios_em_curso', (select count(*) from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
             where d.calendario_id = c.id and r.concluido_em is null),
        'definicoes_ativas', (select count(*) from public.definicoes_sla d where d.calendario_id = c.id and d.ativo))
        order by c.nome, c.id)
      from public.calendarios c), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------
-- "Carregar padrão FeedSM" (RF-PS04, RF-PS05; RN-303): só sem definição
-- nenhuma. Calendários próprios, mesmo que haja outros; feriados fixos do ano
-- corrente e do seguinte no fuso da instalação.
-- ---------------------------------------------------------------------
create or replace function public.carregar_sla_padrao(p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_fuso text;
  v_ano  integer;
  v_exp  bigint;
  v_247  bigint;
  v_defs integer;
  v_fer  integer;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- gravacao de sla
  perform pg_advisory_xact_lock(21033, 1); -- trava do sla: carga
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'isolamento não suportado' using errcode = '25000';
  end if;
  if exists (select 1 from public.definicoes_sla) then
    raise exception 'já existem definições' using errcode = '23505'; -- segunda carga
  end if;
  select i.fuso into v_fuso from public.instalacao i where i.id;
  v_ano := extract(year from now() at time zone v_fuso)::integer;
  insert into public.calendarios (nome, fuso) values ('Expediente padrão', v_fuso) returning id into v_exp;
  insert into public.calendarios (nome, fuso, vinte_quatro_sete) values ('24x7', v_fuso, true) returning id into v_247;
  insert into public.horarios_expediente (calendario_id, dia_semana, inicio, fim)
  select v_exp, dia, '08:00', '18:00' from generate_series(1, 5) dia;
  insert into public.feriados (calendario_id, data, nome)
  select v_exp, (ano || '-' || f.dia)::date, f.nome
    from generate_series(v_ano, v_ano + 1) ano cross join (values
      ('01-01', 'Confraternização Universal'),
      ('04-21', 'Tiradentes'),
      ('05-01', 'Dia do Trabalho'),
      ('09-07', 'Independência do Brasil'),
      ('10-12', 'Nossa Senhora Aparecida'),
      ('11-02', 'Finados'),
      ('11-15', 'Proclamação da República'),
      ('11-20', 'Dia Nacional de Zumbi e da Consciência Negra'),
      ('12-25', 'Natal')) f (dia, nome);
  get diagnostics v_fer = row_count;
  insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id, padrao_itil)
  select x.nome, x.tipo, case when x.tipo in ('tarefa_catalogo', 'tarefa_incidente') then 'tarefa' else 'pedido' end,
         x.metrica, x.prioridade, x.minutos, case when x.corrido then v_247 else v_exp end, true
    from (values
      ('INC P1 resposta', 'incidente', 'resposta', 'P1', 15, true),
      ('INC P2 resposta', 'incidente', 'resposta', 'P2', 30, false),
      ('INC P3 resposta', 'incidente', 'resposta', 'P3', 240, false),
      ('INC P4 resposta', 'incidente', 'resposta', 'P4', 480, false),
      ('INC P1 resolução', 'incidente', 'resolucao', 'P1', 240, true),
      ('INC P2 resolução', 'incidente', 'resolucao', 'P2', 480, false),
      ('INC P3 resolução', 'incidente', 'resolucao', 'P3', 1800, false),
      ('INC P4 resolução', 'incidente', 'resolucao', 'P4', 3000, false),
      ('RITM P1 resposta', 'item_requisicao', 'resposta', 'P1', 60, false),
      ('RITM P2 resposta', 'item_requisicao', 'resposta', 'P2', 240, false),
      ('RITM P3 resposta', 'item_requisicao', 'resposta', 'P3', 480, false),
      ('RITM P4 resposta', 'item_requisicao', 'resposta', 'P4', 960, false),
      ('RITM P1 resolução', 'item_requisicao', 'resolucao', 'P1', 480, false),
      ('RITM P2 resolução', 'item_requisicao', 'resolucao', 'P2', 1200, false),
      ('RITM P3 resolução', 'item_requisicao', 'resolucao', 'P3', 3000, false),
      ('RITM P4 resolução', 'item_requisicao', 'resolucao', 'P4', 6000, false),
      ('SCTASK P1 resolução', 'tarefa_catalogo', 'resolucao', 'P1', 240, false),
      ('SCTASK P2 resolução', 'tarefa_catalogo', 'resolucao', 'P2', 480, false),
      ('SCTASK P3 resolução', 'tarefa_catalogo', 'resolucao', 'P3', 1200, false),
      ('SCTASK P4 resolução', 'tarefa_catalogo', 'resolucao', 'P4', 2400, false),
      ('ITASK P1 resolução', 'tarefa_incidente', 'resolucao', 'P1', 120, true),
      ('ITASK P2 resolução', 'tarefa_incidente', 'resolucao', 'P2', 240, false),
      ('ITASK P3 resolução', 'tarefa_incidente', 'resolucao', 'P3', 960, false),
      ('ITASK P4 resolução', 'tarefa_incidente', 'resolucao', 'P4', 1920, false),
      ('PRB P1 resposta', 'problema', 'resposta', 'P1', 240, false),
      ('PRB P2 resposta', 'problema', 'resposta', 'P2', 480, false),
      ('PRB P3 resposta', 'problema', 'resposta', 'P3', 1200, false),
      ('PRB P4 resposta', 'problema', 'resposta', 'P4', 2400, false)) x (nome, tipo, metrica, prioridade, minutos, corrido);
  get diagnostics v_defs = row_count;
  return jsonb_build_object('definicoes', v_defs, 'feriados', v_fer);
end;
$$;

-- ---------------------------------------------------------------------
-- Criar, editar ou versionar uma definição (RF-PS06, RF-PS08; G0033-03, 06).
-- ---------------------------------------------------------------------
create or replace function public.salvar_definicao_sla(
  p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v           public.definicoes_sla;
  v_novo      public.definicoes_sla;
  v_nome      text;
  v_tipo      text;
  v_metrica   text;
  v_prior     text;
  v_minutos   integer;
  v_calendario bigint;
  v_pausa     text[];
  v_alertas   smallint[];
  v_reatribuir boolean;
  v_ativo     boolean;
  v_mudou     boolean := false;
  v_cal_ativo boolean;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- gravacao de sla
  perform pg_advisory_xact_lock(21033, 1); -- trava do sla: definicao
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'isolamento não suportado' using errcode = '25000';
  end if;
  if jsonb_typeof(p_dados) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(p_dados) k where k not in ('nome', 'tipo_registro', 'metrica', 'prioridade',
          'duracao_minutos', 'calendario_id', 'estados_pausa', 'alerta_percentuais', 'reatribuir_coordenador', 'ativo'))
     or jsonb_typeof(p_dados -> 'nome') is distinct from 'string'
     or jsonb_typeof(p_dados -> 'duracao_minutos') is distinct from 'number'
     or jsonb_typeof(p_dados -> 'calendario_id') is distinct from 'number'
     or jsonb_typeof(p_dados -> 'estados_pausa') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'alerta_percentuais') is distinct from 'array'
     or jsonb_typeof(p_dados -> 'reatribuir_coordenador') is distinct from 'boolean'
     or jsonb_typeof(p_dados -> 'ativo') is distinct from 'boolean'
     or not coalesce(jsonb_typeof(p_dados -> 'prioridade') in ('string', 'null'), false)
     or not coalesce(p_dados ->> 'duracao_minutos' ~ '^[0-9]{1,6}$', false)
     or not coalesce(p_dados ->> 'calendario_id' ~ '^[0-9]{1,18}$', false)
     or exists (select 1 from jsonb_array_elements(p_dados -> 'estados_pausa') e where e is distinct from '"em_espera"'::jsonb)
     or exists (select 1 from jsonb_array_elements(p_dados -> 'alerta_percentuais') e
                 where jsonb_typeof(e) <> 'number' or e #>> '{}' !~ '^[1-9][0-9]?$') then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  v_nome := btrim(p_dados ->> 'nome');
  v_tipo := p_dados ->> 'tipo_registro';
  v_metrica := p_dados ->> 'metrica';
  v_prior := p_dados ->> 'prioridade';
  v_minutos := (p_dados ->> 'duracao_minutos')::integer;
  v_calendario := (p_dados ->> 'calendario_id')::bigint;
  v_pausa := array(select distinct e from jsonb_array_elements_text(p_dados -> 'estados_pausa') e);
  v_alertas := array(select e::smallint from jsonb_array_elements_text(p_dados -> 'alerta_percentuais') e order by 1);
  v_reatribuir := (p_dados ->> 'reatribuir_coordenador')::boolean;
  v_ativo := (p_dados ->> 'ativo')::boolean;
  if char_length(v_nome) not between 1 and 120 or v_minutos not between 1 and 525600
     or v_tipo is null or v_tipo not in ('incidente', 'item_requisicao', 'tarefa_catalogo', 'tarefa_incidente',
                                          'problema', 'tarefa_problema', 'tarefa_mudanca')
     or v_metrica is null or v_metrica not in ('resposta', 'resolucao')
     or (v_prior is not null and v_prior not in ('P1', 'P2', 'P3', 'P4'))
     or cardinality(v_alertas) > 10
     or cardinality(v_alertas) <> (select count(distinct a) from unnest(v_alertas) a) then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;

  if p_id is not null then
    select * into v from public.definicoes_sla d where d.id = p_id for update;
    if not found then
      raise exception 'definição inexistente' using errcode = 'P0002';
    end if;
    if v.substituida_por is not null then
      raise exception 'definição substituída' using errcode = '40001'; -- versao substituida
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'definição alterada' using errcode = '40001';
    end if;
    if v.tipo_registro <> v_tipo or v.metrica <> v_metrica then
      raise exception 'tipo e métrica não mudam' using errcode = '22023';
    end if;
  end if;

  select c.ativo into v_cal_ativo from public.calendarios c where c.id = v_calendario;
  if not found then
    raise exception 'calendário inexistente' using errcode = '22023';
  end if;
  if not v_cal_ativo and (v_ativo or v.calendario_id is distinct from v_calendario) then
    raise exception 'calendário inativo' using errcode = '23514'; -- calendario inativo
  end if;

  -- definicao_sla_aplicavel desempata pelo menor id: uma segunda ativa igual nunca valeria.
  if v_ativo and exists (select 1 from public.definicoes_sla d
       where d.ativo and d.tipo_registro = v_tipo and d.metrica = v_metrica and d.id is distinct from p_id
         and coalesce(d.prioridade, '') = coalesce(v_prior, '')
         and coalesce(d.item_catalogo_id, 0) = coalesce(v.item_catalogo_id, 0)) then
    raise exception 'chave repetida' using errcode = '23505'; -- chave repetida
  end if;

  if p_id is not null then
    v_mudou := v.duracao_minutos <> v_minutos or v.calendario_id <> v_calendario
      or v.prioridade is distinct from v_prior
      or array(select unnest(v.estados_pausa) order by 1) <> array(select unnest(v_pausa) order by 1)
      or array(select unnest(v.alerta_percentuais) order by 1) <> v_alertas
      or v.reatribuir_coordenador <> v_reatribuir;
  end if;

  if p_id is null then
    insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id,
      estados_pausa, alerta_percentuais, reatribuir_coordenador, ativo)
    values (v_nome, v_tipo, case when v_tipo in ('incidente', 'item_requisicao', 'problema') then 'pedido' else 'tarefa' end,
      v_metrica, v_prior, v_minutos, v_calendario, v_pausa, v_alertas, v_reatribuir, v_ativo)
    returning * into v_novo;
  elsif v_mudou and exists (select 1 from public.relogios_sla r where r.definicao_sla_id = p_id) then -- versiona
    insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, item_catalogo_id, duracao_minutos,
      calendario_id, estados_pausa, alerta_percentuais, reatribuir_coordenador, ativo)
    values (v_nome, v_tipo, v.nivel, v_metrica, v_prior, v.item_catalogo_id, v_minutos, v_calendario, v_pausa, v_alertas,
      v_reatribuir, v_ativo)
    returning * into v_novo;
    update public.definicoes_sla set ativo = false, substituida_por = v_novo.id where id = p_id;
    insert into public.regras_escalonamento (definicao_sla_id, percentual, acao, grupo_alvo_id, ativo)
    select v_novo.id, e.percentual, e.acao, e.grupo_alvo_id, e.ativo from public.regras_escalonamento e
     where e.definicao_sla_id = p_id order by e.id;
    update public.grupos set definicao_sla_padrao_id = v_novo.id where definicao_sla_padrao_id = p_id;
  else
    update public.definicoes_sla set nome = v_nome, prioridade = v_prior, duracao_minutos = v_minutos,
      calendario_id = v_calendario, estados_pausa = v_pausa, alerta_percentuais = v_alertas,
      reatribuir_coordenador = v_reatribuir, ativo = v_ativo, padrao_itil = padrao_itil and not v_mudou
     where id = p_id returning * into v_novo;
  end if;

  begin
    perform privado.somar_minutos_uteis(v_calendario, now(), v_minutos); -- capacidade da definicao
  exception when raise_exception then
    raise exception 'o calendário não comporta a meta' using errcode = '23514';
  end;
  return jsonb_build_object('id', v_novo.id, 'nova_versao', p_id is not null and v_novo.id <> p_id,
                            'atualizado_em', v_novo.atualizado_em);
end;
$$;

-- ---------------------------------------------------------------------
-- Criar ou editar um calendário (RF-PS09 a RF-PS11; G0033-01 a 03, 08).
-- Grava só a diferença de faixas e feriados e, se o tempo mudou, marca TODOS
-- os relógios em curso, sem olhar a marca: o update espera o tique que esteja
-- recalculando e marca de novo.
-- ---------------------------------------------------------------------
create or replace function public.salvar_calendario(
  p_id bigint, p_atualizado_em timestamptz, p_dados jsonb, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v           public.calendarios;
  v_id        bigint := p_id;
  v_nome      text;
  v_fuso      text;
  v_247       boolean;
  v_ativo     boolean;
  v_horarios  jsonb;
  v_feriados  jsonb;
  v_tempo     boolean := false;
  v_outros    boolean := false;
  v_n         integer;
  v_marcados  integer := 0;
  v_meta      integer;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- gravacao de sla
  perform pg_advisory_xact_lock(21033, 1); -- trava do sla: calendario
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'isolamento não suportado' using errcode = '25000';
  end if;
  v_horarios := p_dados -> 'horarios';
  v_feriados := p_dados -> 'feriados';
  if jsonb_typeof(p_dados) is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(p_dados) k
                 where k not in ('nome', 'fuso', 'vinte_quatro_sete', 'ativo', 'horarios', 'feriados'))
     or jsonb_typeof(p_dados -> 'nome') is distinct from 'string'
     or jsonb_typeof(p_dados -> 'fuso') is distinct from 'string'
     or jsonb_typeof(p_dados -> 'vinte_quatro_sete') is distinct from 'boolean'
     or jsonb_typeof(p_dados -> 'ativo') is distinct from 'boolean'
     or jsonb_typeof(v_horarios) is distinct from 'array'
     or jsonb_typeof(v_feriados) is distinct from 'array' then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  if jsonb_array_length(v_horarios) > 14 or jsonb_array_length(v_feriados) > 500 then
    raise exception 'faixas ou feriados demais' using errcode = '23514'; -- tetos do calendario
  end if;
  if exists (select 1 from jsonb_array_elements(v_horarios) h
              where jsonb_typeof(h) <> 'object'
                 or not coalesce(h ->> 'dia_semana' ~ '^[0-6]$', false)
                 or not coalesce(h ->> 'inicio' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', false)
                 or not coalesce(h ->> 'fim' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', false))
     or exists (select 1 from jsonb_array_elements(v_feriados) f
              where jsonb_typeof(f) <> 'object'
                 or not coalesce(f ->> 'data' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$', false)
                 or not coalesce(char_length(btrim(f ->> 'nome')) between 1 and 80, false))
     or (select count(*) - count(distinct f ->> 'data') from jsonb_array_elements(v_feriados) f) > 0 then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  -- Data impossível (30 de fevereiro) falha no cast.
  begin
    perform (f ->> 'data')::date from jsonb_array_elements(v_feriados) f;
  exception when datetime_field_overflow or invalid_datetime_format then
    raise exception 'data inválida' using errcode = '22023';
  end;
  v_nome := btrim(p_dados ->> 'nome');
  v_fuso := p_dados ->> 'fuso';
  v_247 := (p_dados ->> 'vinte_quatro_sete')::boolean;
  v_ativo := (p_dados ->> 'ativo')::boolean;
  if char_length(v_nome) not between 1 and 80
     or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_fuso) then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(v_horarios) h where (h ->> 'fim')::time <= (h ->> 'inicio')::time)
     or exists (select 1 from jsonb_array_elements(v_horarios) h group by h ->> 'dia_semana' having count(*) > 2)
     or exists (select 1 from jsonb_array_elements(v_horarios) with ordinality a (h, i)
                  join jsonb_array_elements(v_horarios) with ordinality b (h, i) on b.i > a.i
                 where a.h ->> 'dia_semana' = b.h ->> 'dia_semana'
                   and (a.h ->> 'inicio')::time < (b.h ->> 'fim')::time and (b.h ->> 'inicio')::time < (a.h ->> 'fim')::time) then
    raise exception 'faixas inválidas' using errcode = '23514';
  end if;
  if not v_247 and jsonb_array_length(v_horarios) = 0 then
    raise exception 'calendário sem expediente' using errcode = '23514'; -- sem faixa
  end if;

  if p_id is not null then
    select * into v from public.calendarios c where c.id = p_id for no key update;
    if not found then
      raise exception 'calendário inexistente' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'calendário alterado' using errcode = '40001';
    end if;
    if not v_ativo and exists (select 1 from public.definicoes_sla d where d.calendario_id = p_id and d.ativo) then
      raise exception 'calendário em uso' using errcode = '23514'; -- calendario em uso
    end if;
    v_tempo := v.fuso is distinct from v_fuso or v.vinte_quatro_sete is distinct from v_247; -- marca por fuso
    v_outros := v.nome is distinct from v_nome or v.ativo is distinct from v_ativo
      or v.fuso is distinct from v_fuso or v.vinte_quatro_sete is distinct from v_247;
  else
    insert into public.calendarios (nome, fuso, vinte_quatro_sete, ativo)
    values (v_nome, v_fuso, v_247, v_ativo) returning id into v_id;
  end if;

  delete from public.horarios_expediente h where h.calendario_id = v_id and not exists (
    select 1 from jsonb_array_elements(v_horarios) n where (n ->> 'dia_semana')::smallint = h.dia_semana
       and (n ->> 'inicio')::time = h.inicio and (n ->> 'fim')::time = h.fim);
  get diagnostics v_n = row_count;
  v_tempo := v_tempo or v_n > 0;
  insert into public.horarios_expediente (calendario_id, dia_semana, inicio, fim)
  select v_id, (n ->> 'dia_semana')::smallint, (n ->> 'inicio')::time, (n ->> 'fim')::time
    from jsonb_array_elements(v_horarios) n
   where not exists (select 1 from public.horarios_expediente h where h.calendario_id = v_id
           and h.dia_semana = (n ->> 'dia_semana')::smallint and h.inicio = (n ->> 'inicio')::time);
  get diagnostics v_n = row_count;
  v_tempo := v_tempo or v_n > 0;
  delete from public.feriados f where f.calendario_id = v_id and not exists (
    select 1 from jsonb_array_elements(v_feriados) n where (n ->> 'data')::date = f.data);
  get diagnostics v_n = row_count;
  v_tempo := v_tempo or v_n > 0;
  update public.feriados f set nome = btrim(n ->> 'nome') from jsonb_array_elements(v_feriados) n
   where f.calendario_id = v_id and f.data = (n ->> 'data')::date and f.nome <> btrim(n ->> 'nome');
  get diagnostics v_n = row_count;
  v_outros := v_outros or v_n > 0;
  insert into public.feriados (calendario_id, data, nome)
  select v_id, (n ->> 'data')::date, btrim(n ->> 'nome') from jsonb_array_elements(v_feriados) n
   where not exists (select 1 from public.feriados f where f.calendario_id = v_id and f.data = (n ->> 'data')::date);
  get diagnostics v_n = row_count;
  v_tempo := v_tempo or v_n > 0;

  if p_id is not null and (v_tempo or v_outros) then
    update public.calendarios set nome = v_nome, fuso = v_fuso, vinte_quatro_sete = v_247, ativo = v_ativo
     where id = v_id;
  end if;
  if p_id is not null and v_tempo then
    update public.relogios_sla r set precisa_recalculo = true
     where r.concluido_em is null -- remarca todos
       and r.definicao_sla_id in (select d.id from public.definicoes_sla d where d.calendario_id = v_id);
    get diagnostics v_marcados = row_count;
  end if;

  -- G0033-03: a maior meta das definições ativas e dos relógios em curso cabe.
  select greatest(
      (select max(d.duracao_minutos) from public.definicoes_sla d where d.calendario_id = v_id and d.ativo),
      (select max(r.meta_minutos) from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
        where d.calendario_id = v_id and r.concluido_em is null)) into v_meta;
  if v_meta is not null then
    begin
      perform privado.somar_minutos_uteis(v_id, now(), v_meta); -- capacidade do calendario
    exception when raise_exception then
      raise exception 'o calendário não comporta as metas' using errcode = '23514';
    end;
  end if;
  select * into v from public.calendarios c where c.id = v_id;
  return jsonb_build_object('id', v_id, 'relogios_marcados', v_marcados, 'atualizado_em', v.atualizado_em);
end;
$$;

revoke execute on function public.ler_sla_da_administracao() from public, anon;
revoke execute on function public.carregar_sla_padrao(uuid) from public, anon;
revoke execute on function public.salvar_definicao_sla(bigint, timestamptz, jsonb, uuid) from public, anon;
revoke execute on function public.salvar_calendario(bigint, timestamptz, jsonb, uuid) from public, anon;
grant execute on function public.ler_sla_da_administracao() to authenticated;
grant execute on function public.carregar_sla_padrao(uuid) to authenticated;
grant execute on function public.salvar_definicao_sla(bigint, timestamptz, jsonb, uuid) to authenticated;
grant execute on function public.salvar_calendario(bigint, timestamptz, jsonb, uuid) to authenticated;
