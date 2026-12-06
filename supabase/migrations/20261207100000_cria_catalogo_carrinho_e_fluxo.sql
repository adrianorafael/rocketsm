-- ---------------------------------------------------------------------
-- 20261207100000_cria_catalogo_carrinho_e_fluxo.sql
-- Spec 0007: portal, catálogo, formulário dinâmico, carrinho e submissão
-- (RF-C01 a RF-C11, RF-C14, RF-C19).
--
--   1. Colunas novas, todas com padrão compatível com o código anterior:
--      marcas do item (por pessoa, aceita outra pessoa, quantidade máxima),
--      beneficiários da linha por pessoa, etapa obrigatória, fluxo guardado
--      no RITM (RN-097), chave de envio e comentário da REQ, escopo da
--      delegação (RN-419, RN-422).
--   2. Formulário dinâmico no banco (o banco é a barreira): condição,
--      validação e saneamento das respostas, iguais à porta TypeScript de
--      lib/dominio/catalogo/formulario.ts, provadas pelas mesmas fixtures
--      (tests/fixtures/formulario-casos.json).
--   3. Dias úteis pelo calendário de expediente, com feriados (PEND-027),
--      iguais a diasUteisEntre de lib/dominio/sla/calendario.ts.
--   4. Fluxo do item: aprovações de um nível (uma função só, na submissão e
--      no avanço, REV-002) e tarefas do modelo (RN-090 a RN-093).
--   5. Leituras definer: portal pelo slug, formulário do item e
--      disponibilidade do carrinho.
--   6. submeter_carrinho com dois parâmetros novos opcionais (chave e
--      comentário): a chamada antiga continua valendo e a resposta mantém
--      requisicao e itens.
--
-- R10: aditiva. Colunas novas com padrão; a única função removida é a
-- assinatura antiga de submeter_carrinho, substituída por uma que aceita a
-- mesma chamada. A restrição de escopo da delegação só cresce.
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Colunas
-- ---------------------------------------------------------------------
alter table public.itens_catalogo
  add column if not exists por_pessoa boolean not null default false,
  add column if not exists aceita_outra_pessoa boolean not null default true,
  add column if not exists quantidade_maxima smallint not null default 1;
do $$ begin
  alter table public.itens_catalogo
    add constraint ck_itens_catalogo_quantidade_maxima check (quantidade_maxima between 1 and 50);
exception when duplicate_object then null; end $$;

alter table public.itens_carrinho
  add column if not exists beneficiarios uuid[],
  add column if not exists atualizado_em timestamptz not null default now();
do $$ begin
  alter table public.itens_carrinho
    add constraint ck_itens_carrinho_beneficiarios
    check (beneficiarios is null or cardinality(beneficiarios) between 1 and 25);
exception when duplicate_object then null; end $$;
create or replace trigger trg_itens_carrinho_atualizado_em before update on public.itens_carrinho
  for each row execute function privado.definir_atualizado_em();

alter table public.etapas_modelo_tarefas
  add column if not exists obrigatoria boolean not null default true;
alter table public.etapas_modelo_tarefas alter column grupo_id drop not null;
alter table public.tarefas_catalogo
  add column if not exists obrigatoria boolean not null default true;

alter table public.itens_requisicao
  add column if not exists fluxo jsonb;

alter table public.requisicoes
  add column if not exists chave_envio uuid,
  add column if not exists comentario text;
do $$ begin
  alter table public.requisicoes add constraint uq_requisicoes_chave_envio unique (chave_envio);
exception when duplicate_object or duplicate_table then null; end $$;
do $$ begin
  alter table public.requisicoes add constraint ck_requisicoes_comentario check (char_length(comentario) <= 2000);
exception when duplicate_object then null; end $$;

alter table public.delegacoes
  add column if not exists itens_catalogo_ids bigint[],
  add column if not exists inclui_pendentes boolean not null default true;
alter table public.delegacoes drop constraint if exists delegacoes_escopo_check;
alter table public.delegacoes drop constraint if exists ck_delegacoes_escopo;
alter table public.delegacoes add constraint ck_delegacoes_escopo
  check (escopo in ('aprovacoes', 'requisicoes', 'mudancas', 'itens')
         and ((escopo = 'itens') = (itens_catalogo_ids is not null and cardinality(itens_catalogo_ids) > 0)));

-- ---------------------------------------------------------------------
-- 2. Formulário dinâmico
-- ---------------------------------------------------------------------
-- Uma comparação da condição (RN-062). Igual a compara() da porta.
create or replace function privado.comparacao_verdadeira(p_c jsonb, p_s jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_var     text := p_c ->> 'variavel';
  v_presente boolean := p_s ? coalesce(p_c ->> 'variavel', '');
  v         jsonb := p_s -> v_var;
  v_alvo    jsonb := p_c -> 'valor';
begin
  case p_c ->> 'operador'
    when 'preenchida' then return v_presente;
    when 'nao_preenchida' then return not v_presente;
    when 'igual' then return v_presente and v = v_alvo;
    when 'diferente' then return not (v_presente and v_alvo is not null and v = v_alvo);
    when 'contem' then
      if jsonb_typeof(v) = 'array' then
        return exists (select 1 from jsonb_array_elements(v) x where x = v_alvo);
      end if;
      return jsonb_typeof(v) = 'string' and jsonb_typeof(v_alvo) = 'string'
             and strpos(v #>> '{}', v_alvo #>> '{}') > 0;
    when 'maior', 'menor' then
      if jsonb_typeof(v) = 'number' and jsonb_typeof(v_alvo) = 'number' then
        return case when p_c ->> 'operador' = 'maior' then (v #>> '{}')::numeric > (v_alvo #>> '{}')::numeric
                    else (v #>> '{}')::numeric < (v_alvo #>> '{}')::numeric end;
      elsif jsonb_typeof(v) = 'string' and jsonb_typeof(v_alvo) = 'string' then
        return case when p_c ->> 'operador' = 'maior' then (v #>> '{}') collate "C" > (v_alvo #>> '{}') collate "C"
                    else (v #>> '{}') collate "C" < (v_alvo #>> '{}') collate "C" end;
      end if;
      return false;
    else return false;
  end case;
end;
$$;
revoke execute on function privado.comparacao_verdadeira(jsonb, jsonb) from public, anon, authenticated;

-- Condição inteira: nula é verdadeira; fora do formato (não lista) é falsa.
create or replace function privado.condicao_verdadeira(p_condicao jsonb, p_saneadas jsonb) returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_condicao is null or jsonb_typeof(p_condicao) = 'null' then true
    when jsonb_typeof(p_condicao) <> 'array' then false
    else not exists (select 1 from jsonb_array_elements(p_condicao) c
                      where not privado.comparacao_verdadeira(c, coalesce(p_saneadas, '{}'::jsonb)))
  end;
$$;
revoke execute on function privado.condicao_verdadeira(jsonb, jsonb) from public, anon, authenticated;

-- Apara só espaço, tabulação e quebras de linha (a porta faz o mesmo).
create or replace function privado.aparar(p text) returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(p, E' \t\n\r');
$$;
revoke execute on function privado.aparar(text) from public, anon, authenticated;

-- Data AAAA-MM-DD válida (ano de 1 a 9999).
create or replace function privado.data_valida(p text) returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v date;
begin
  if p !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or substr(p, 1, 4) = '0000' then
    return null;
  end if;
  v := p::date;
  return case when to_char(v, 'YYYY-MM-DD') = p then v end;
exception when others then
  return null;
end;
$$;
revoke execute on function privado.data_valida(text) from public, anon, authenticated;

-- Código de erro do valor presente de uma variável, ou nulo se válido.
-- Igual a esquemaDaVariavel da porta, na mesma ordem de conferência.
create or replace function privado.erro_do_valor(p_var jsonb, p_valor jsonb, p_hoje date, p_existencia boolean)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- Definição anterior à spec 0007 sem tipo: texto (R10).
  v_tipo  text := coalesce(p_var ->> 'tipo', 'texto');
  v_lim   jsonb := coalesce(nullif(p_var -> 'validacao', 'null'::jsonb), '{}'::jsonb);
  v_texto text;
  v_num   numeric;
  v_data  date;
  v_m     text[];
  v_max   integer;
  v_n     integer;
begin
  if v_tipo in ('texto', 'texto_longo', 'email') then
    if jsonb_typeof(p_valor) <> 'string' then return 'tipo'; end if;
    v_texto := privado.aparar(p_valor #>> '{}');
    v_max := case v_tipo when 'texto' then least(255, coalesce((v_lim ->> 'max_caracteres')::integer, 255))
                         when 'texto_longo' then least(4000, coalesce((v_lim ->> 'max_caracteres')::integer, 4000))
                         else 254 end;
    if char_length(v_texto) > v_max then return 'muito_longo'; end if;
    if v_tipo = 'email' and v_texto !~ '^[^ \t\r\n@]+@[^ \t\r\n@]+\.[^ \t\r\n@]+$' then return 'formato'; end if;
    return null;
  elsif v_tipo = 'numero' then
    if jsonb_typeof(p_valor) <> 'number' then return 'tipo'; end if;
    v_num := (p_valor #>> '{}')::numeric;
    if coalesce((v_lim ->> 'inteiro')::boolean, false) and v_num <> trunc(v_num) then return 'nao_inteiro'; end if;
    if (v_lim ->> 'minimo') is not null and v_num < (v_lim ->> 'minimo')::numeric then return 'abaixo_do_minimo'; end if;
    if (v_lim ->> 'maximo') is not null and v_num > (v_lim ->> 'maximo')::numeric then return 'acima_do_maximo'; end if;
    return null;
  elsif v_tipo = 'data' then
    if jsonb_typeof(p_valor) <> 'string' then return 'tipo'; end if;
    v_data := privado.data_valida(p_valor #>> '{}');
    if v_data is null then return 'tipo'; end if;
    if (v_lim ->> 'min_dias') is not null and v_data < p_hoje + (v_lim ->> 'min_dias')::integer then return 'antes_do_minimo'; end if;
    if (v_lim ->> 'max_dias') is not null and v_data > p_hoje + (v_lim ->> 'max_dias')::integer then return 'depois_do_maximo'; end if;
    return null;
  elsif v_tipo = 'data_hora' then
    if jsonb_typeof(p_valor) <> 'string' then return 'tipo'; end if;
    v_m := regexp_match(p_valor #>> '{}',
      '^([0-9]{4}-[0-9]{2}-[0-9]{2})T([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?(?:Z|[+-][0-9]{2}:[0-9]{2})$');
    if v_m is null or privado.data_valida(v_m[1]) is null or v_m[2]::integer >= 24 or v_m[3]::integer >= 60
       or coalesce(v_m[4], '0')::integer >= 60 then
      return 'tipo';
    end if;
    return null;
  elsif v_tipo = 'escolha_unica' then
    if jsonb_typeof(p_valor) <> 'string' then return 'tipo'; end if;
    if not exists (select 1 from jsonb_array_elements(coalesce(nullif(p_var -> 'opcoes', 'null'::jsonb), '[]'::jsonb)) o
                    where o ->> 'valor' = p_valor #>> '{}' and coalesce(o -> 'ativa', 'true'::jsonb) <> 'false'::jsonb) then
      return 'opcao_invalida';
    end if;
    return null;
  elsif v_tipo = 'escolha_multipla' then
    if jsonb_typeof(p_valor) <> 'array'
       or exists (select 1 from jsonb_array_elements(p_valor) x where jsonb_typeof(x) <> 'string')
       or (select count(*) <> count(distinct x) from jsonb_array_elements(p_valor) x) then
      return 'tipo';
    end if;
    if exists (select 1 from jsonb_array_elements_text(p_valor) x
                where not exists (select 1 from jsonb_array_elements(coalesce(nullif(p_var -> 'opcoes', 'null'::jsonb), '[]'::jsonb)) o
                                   where o ->> 'valor' = x and coalesce(o -> 'ativa', 'true'::jsonb) <> 'false'::jsonb)) then
      return 'opcao_invalida';
    end if;
    v_n := jsonb_array_length(p_valor);
    if (v_lim ->> 'min_escolhas') is not null and v_n < (v_lim ->> 'min_escolhas')::integer then return 'poucas_escolhas'; end if;
    if (v_lim ->> 'max_escolhas') is not null and v_n > (v_lim ->> 'max_escolhas')::integer then return 'muitas_escolhas'; end if;
    return null;
  elsif v_tipo = 'sim_nao' then
    return case when jsonb_typeof(p_valor) = 'boolean' then null else 'tipo' end;
  elsif v_tipo = 'usuario' then
    if jsonb_typeof(p_valor) <> 'string'
       or (p_valor #>> '{}') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      return 'tipo';
    end if;
    if p_existencia and not exists (select 1 from public.perfis p
                                     where p.id = (p_valor #>> '{}')::uuid and p.ativo and p.anonimizado_em is null) then
      return 'inexistente';
    end if;
    return null;
  elsif v_tipo = 'grupo' then
    if jsonb_typeof(p_valor) <> 'number' then return 'tipo'; end if;
    v_num := (p_valor #>> '{}')::numeric;
    if v_num <> trunc(v_num) or v_num < 1 then return 'tipo'; end if;
    if p_existencia and not exists (select 1 from public.grupos g where g.id = v_num and g.ativo) then
      return 'inexistente';
    end if;
    return null;
  end if;
  return 'nao_suportado';
end;
$$;
revoke execute on function privado.erro_do_valor(jsonb, jsonb, date, boolean) from public, anon, authenticated;

-- Valida e saneia (RN-061 a RN-065), igual a validarRespostas da porta, mas
-- para no primeiro erro: devolve {"respostas": {...}} ou
-- {"campo": "...", "codigo": "..."}. p_existencia confere pessoa e grupo
-- ativos (a porta não confere; as fixtures de paridade passam falso).
create or replace function privado.validar_respostas(p_definicao jsonb, p_respostas jsonb, p_hoje date,
                                                     p_existencia boolean default true)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_saneadas    jsonb := '{}'::jsonb;
  v_var         jsonb;
  v_nome        text;
  v_valor       jsonb;
  v_obrigatoria boolean;
  v_vazio       boolean;
  v_erro        text;
  v_tipo        text;
  v_resp        jsonb := case when jsonb_typeof(p_respostas) = 'object' then p_respostas else '{}'::jsonb end;
begin
  if p_definicao is null or jsonb_typeof(p_definicao) <> 'array' then
    return jsonb_build_object('campo', '', 'codigo', 'nao_suportado');
  end if;
  for v_var in select d from jsonb_array_elements(p_definicao) with ordinality x (d, n) order by n loop
    v_nome := v_var ->> 'nome_tecnico';
    v_tipo := coalesce(v_var ->> 'tipo', 'texto');
    if not privado.condicao_verdadeira(v_var -> 'condicao_visibilidade', v_saneadas) then
      continue;
    end if;
    v_valor := v_resp -> v_nome;
    v_obrigatoria := coalesce(v_var -> 'obrigatoria', 'false'::jsonb) = 'true'::jsonb
      or (coalesce(jsonb_typeof(v_var -> 'obrigatoria_quando'), 'null') <> 'null'
          and privado.condicao_verdadeira(v_var -> 'obrigatoria_quando', v_saneadas));
    v_vazio := v_valor is null or jsonb_typeof(v_valor) = 'null'
      or (jsonb_typeof(v_valor) = 'string' and privado.aparar(v_valor #>> '{}') = '')
      or (jsonb_typeof(v_valor) = 'array' and jsonb_array_length(v_valor) = 0);
    if v_tipo = 'anexo' or coalesce(v_var -> 'sensivel', 'false'::jsonb) = 'true'::jsonb then
      if v_vazio and not v_obrigatoria then
        continue;
      end if;
      return jsonb_build_object('campo', v_nome, 'codigo', 'nao_suportado');
    end if;
    if v_vazio then
      if v_obrigatoria then
        return jsonb_build_object('campo', v_nome, 'codigo', 'obrigatoria');
      end if;
      continue;
    end if;
    v_erro := privado.erro_do_valor(v_var, v_valor, p_hoje, p_existencia);
    if v_erro is not null then
      return jsonb_build_object('campo', v_nome, 'codigo', v_erro);
    end if;
    if v_tipo = 'sim_nao' and v_obrigatoria and v_valor = 'false'::jsonb then
      return jsonb_build_object('campo', v_nome, 'codigo', 'obrigatoria');
    end if;
    v_saneadas := v_saneadas || jsonb_build_object(v_nome, case
      when v_tipo in ('texto', 'texto_longo', 'email') then to_jsonb(privado.aparar(v_valor #>> '{}'))
      when v_tipo = 'usuario' then to_jsonb(lower(v_valor #>> '{}'))
      else v_valor end);
  end loop;
  return jsonb_build_object('respostas', v_saneadas);
end;
$$;
revoke execute on function privado.validar_respostas(jsonb, jsonb, date, boolean) from public, anon, authenticated;

-- Hoje no fuso da instalação (datas relativas do formulário).
create or replace function privado.hoje_da_instalacao() returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone coalesce((select i.fuso from public.instalacao i limit 1), 'America/Sao_Paulo'))::date;
$$;
revoke execute on function privado.hoje_da_instalacao() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Dias úteis pelo calendário (PEND-027, RF-C19)
-- ---------------------------------------------------------------------
-- Dias depois do dia de p_de até o dia de p_ate, inclusive, com expediente
-- e sem feriado, no fuso do calendário. 24x7 conta todos os dias. Sem
-- calendário: segunda a sexta, sem feriados, no fuso da instalação.
create or replace function privado.dias_uteis_entre(p_calendario_id bigint, p_de timestamptz, p_ate timestamptz)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_fuso text;
  v_247  boolean := false;
  v_de   date;
  v_ate  date;
begin
  if p_de is null or p_ate is null then
    return 0;
  end if;
  if p_calendario_id is not null then
    select c.fuso, c.vinte_quatro_sete into v_fuso, v_247 from public.calendarios c where c.id = p_calendario_id;
    if not found then
      raise exception 'calendario inexistente' using errcode = 'P0002';
    end if;
  else
    v_fuso := coalesce((select i.fuso from public.instalacao i limit 1), 'America/Sao_Paulo');
  end if;
  v_de := (p_de at time zone v_fuso)::date;
  v_ate := (p_ate at time zone v_fuso)::date;
  if v_ate <= v_de then
    return 0;
  end if;
  return (select count(*)::integer from generate_series(v_de + 1, v_ate, interval '1 day') g (d)
           where v_247
              or (p_calendario_id is null and extract(isodow from g.d) < 6)
              or (p_calendario_id is not null
                  and exists (select 1 from public.horarios_expediente h
                               where h.calendario_id = p_calendario_id and h.dia_semana = extract(dow from g.d)::smallint)
                  and not exists (select 1 from public.feriados f
                                   where f.calendario_id = p_calendario_id and f.data = g.d::date)));
end;
$$;
revoke execute on function privado.dias_uteis_entre(bigint, timestamptz, timestamptz) from public, anon, authenticated;

-- Calendário do registro (premissa P-proposta-1): o da definição do relógio
-- de resolução; sem relógio, o da definição aplicável; sem ela, o do grupo
-- atribuído; sem nada, nulo (segunda a sexta).
create or replace function privado.calendario_do_registro(p_tarefa_id bigint) returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select d.calendario_id from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
      where r.tarefa_id = p_tarefa_id and d.metrica = 'resolucao' order by r.id desc limit 1),
    (select d.calendario_id from public.definicoes_sla d where d.id = privado.definicao_sla_aplicavel(p_tarefa_id, 'resolucao')),
    (select g.calendario_id from public.tarefas t join public.grupos g on g.id = t.grupo_atribuido_id
      where t.id = p_tarefa_id));
$$;
revoke execute on function privado.calendario_do_registro(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Fluxo do item
-- ---------------------------------------------------------------------
-- Fluxo vigente do item (RN-097): níveis ativos com as regras e etapas do
-- modelo. Guardado no RITM na submissão; mudar o item depois não o altera.
create or replace function privado.fluxo_do_item(p_item_id bigint) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'grupo_padrao_id', i.grupo_padrao_id,
    'niveis', coalesce((
      select jsonb_agg(jsonb_build_object(
               'nivel', n.nivel, 'modo', n.modo, 'prazo_horas', n.prazo_horas,
               'exige_justificativa', n.exige_justificativa,
               'regras', coalesce((select jsonb_agg(jsonb_build_object(
                                     'id', r.id, 'tipo_aprovador', r.tipo_aprovador, 'grupo_id', r.grupo_id,
                                     'pessoa_id', r.pessoa_id, 'servico_id', r.servico_id) order by r.id)
                                     from public.regras_aprovacao r where r.nivel_id = n.id), '[]'::jsonb))
             order by n.nivel)
        from public.niveis_aprovacao n where n.item_catalogo_id = i.id and n.ativo), '[]'::jsonb),
    'etapas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'ordem', e.ordem, 'titulo', e.titulo, 'descricao', e.descricao,
               'grupo_id', e.grupo_id, 'condicao', e.condicao, 'obrigatoria', e.obrigatoria)
             order by e.ordem, e.id)
        from public.etapas_modelo_tarefas e where e.modelo_id = i.modelo_tarefas_id), '[]'::jsonb))
  from public.itens_catalogo i where i.id = p_item_id;
$$;
revoke execute on function privado.fluxo_do_item(bigint) from public, anon, authenticated;

-- Cria as APR de um nível do fluxo guardado no RITM (RN-401 a RN-403).
-- A única função que cria APR de item (REV-002): solicitante e
-- beneficiário nunca aprovam (RN-415, RN-416); saem do grupo e, em regra de
-- pessoa, a APR vai pela sequência de substituição, com o motivo na
-- observação. Devolve quantas APR criou; 0 se o nível não existe.
create or replace function privado.criar_aprovacoes_nivel(p_ritm_id bigint, p_nivel smallint) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ritm        record;
  v_nivel       jsonb;
  v_regra       jsonb;
  v_original    uuid;
  v_aprovador   uuid;
  v_aprovadores uuid[] := '{}';
  v_excluidos   uuid[];
  v_obs         text;
  v_tipo        text;
begin
  select t.id, t.numero, t.solicitante_id, ir.beneficiario_id, ir.item_catalogo_id, i.nome,
         coalesce(ir.fluxo, privado.fluxo_do_item(ir.item_catalogo_id)) as fluxo
    into v_ritm
    from public.tarefas t
    join public.itens_requisicao ir on ir.id = t.id
    join public.itens_catalogo i on i.id = ir.item_catalogo_id
   where t.id = p_ritm_id;
  if not found then
    raise exception 'item de requisição inexistente' using errcode = 'P0002';
  end if;
  select n into v_nivel from jsonb_array_elements(v_ritm.fluxo -> 'niveis') n
   where (n ->> 'nivel')::smallint = p_nivel;
  if v_nivel is null then
    return 0;
  end if;
  v_excluidos := array[v_ritm.solicitante_id, v_ritm.beneficiario_id];
  for v_regra in select r from jsonb_array_elements(v_nivel -> 'regras') r loop
    v_tipo := v_regra ->> 'tipo_aprovador';
    for v_original in
      select distinct x from (
        select (v_regra ->> 'pessoa_id')::uuid as x where v_tipo = 'pessoa_fixa'
        union all
        select m.usuario_id from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
         where v_tipo = 'grupo' and m.grupo_id = (v_regra ->> 'grupo_id')::bigint and p.ativo
        union all
        select p.gestor_id from public.perfis p where v_tipo = 'gestor_beneficiario' and p.id = v_ritm.beneficiario_id
        union all
        select p.gestor_id from public.perfis p where v_tipo = 'gestor_solicitante' and p.id = v_ritm.solicitante_id
        union all
        select s.dono_id from public.servicos s where v_tipo = 'dono_servico' and s.id = (v_regra ->> 'servico_id')::bigint
      ) y where x is not null
    loop
      v_aprovador := v_original;
      v_obs := null;
      if v_original = any (v_excluidos) then
        if v_tipo = 'grupo' then
          continue;  -- RN-416: só sai da lista; grupo vazio cai na substituição abaixo
        end if;
        v_aprovador := privado.substituto_aprovacao(v_original, v_ritm.item_catalogo_id, v_excluidos || v_aprovadores);
        v_obs := case when v_original = v_ritm.solicitante_id then 'Aprovador original é o solicitante'
                      else 'Aprovador original é o beneficiário' end;
        if v_aprovador is null then
          raise exception 'item sem aprovador fora do pedido: %', v_ritm.nome using errcode = '22023';
        end if;
      end if;
      if v_aprovador = any (v_aprovadores) then
        continue;
      end if;
      v_aprovadores := v_aprovadores || v_aprovador;
      insert into public.aprovacoes (tarefa_id, aprovador_id, grupo_aprovacao_id, regra_aprovacao_id, tipo_aprovador,
                                     nivel, modo, prazo_em, observacao, exige_justificativa)
      values (p_ritm_id, v_aprovador, case when v_tipo = 'grupo' then (v_regra ->> 'grupo_id')::bigint end,
              (select r.id from public.regras_aprovacao r where r.id = (v_regra ->> 'id')::bigint),
              v_tipo, p_nivel, v_nivel ->> 'modo',
              now() + make_interval(hours => coalesce((v_nivel ->> 'prazo_horas')::integer, 48)), v_obs,
              coalesce((v_nivel ->> 'exige_justificativa')::boolean, false));
    end loop;
  end loop;
  if cardinality(v_aprovadores) = 0 then
    v_aprovador := privado.substituto_aprovacao(null, v_ritm.item_catalogo_id, v_excluidos);
    if v_aprovador is null then
      raise exception 'item sem aprovador resolvido: %', v_ritm.nome using errcode = '22023';
    end if;
    insert into public.aprovacoes (tarefa_id, aprovador_id, tipo_aprovador, nivel, modo, prazo_em, observacao,
                                   exige_justificativa)
    values (p_ritm_id, v_aprovador, 'pessoa_fixa', p_nivel, v_nivel ->> 'modo',
            now() + make_interval(hours => coalesce((v_nivel ->> 'prazo_horas')::integer, 48)),
            'Aprovador substituto do item', coalesce((v_nivel ->> 'exige_justificativa')::boolean, false));
    v_aprovadores := array[v_aprovador];
  end if;
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
  values (p_ritm_id, privado.ator_atual(), 'aprovacao_solicitada', 'publica',
          'Aprovação solicitada para ' || v_ritm.numero || case when p_nivel > 1 then ' (nível ' || p_nivel || ')' else '' end);
  return cardinality(v_aprovadores);
end;
$$;
revoke execute on function privado.criar_aprovacoes_nivel(bigint, smallint) from public, anon, authenticated;

-- Texto com {{variavel}}, {{beneficiario}} e {{solicitante}} trocados
-- (RN-090). Marcador sem valor sai vazio.
create or replace function privado.preencher_modelo(p_texto text, p_respostas jsonb, p_beneficiario text,
                                                    p_solicitante text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_texto text := p_texto;
  v_chave text;
  v_valor jsonb;
begin
  if v_texto is null then
    return null;
  end if;
  for v_chave, v_valor in select k, v from jsonb_each(coalesce(p_respostas, '{}'::jsonb)) e (k, v) loop
    v_texto := replace(v_texto, '{{' || v_chave || '}}', case jsonb_typeof(v_valor)
      when 'array' then (select string_agg(x, ', ') from jsonb_array_elements_text(v_valor) x)
      when 'boolean' then case when v_valor = 'true'::jsonb then 'Sim' else 'Não' end
      else v_valor #>> '{}' end);
  end loop;
  v_texto := replace(replace(v_texto, '{{beneficiario}}', coalesce(p_beneficiario, '')),
                     '{{solicitante}}', coalesce(p_solicitante, ''));
  return regexp_replace(v_texto, '\{\{[a-z][a-z0-9_]*\}\}', '', 'g');
end;
$$;
revoke execute on function privado.preencher_modelo(text, jsonb, text, text) from public, anon, authenticated;

-- SCTASK do fluxo guardado (RN-090 a RN-093, RN-107): condição por variável
-- avaliada uma vez; grupo da etapa ou o padrão do item; a menor etapa
-- criada nasce aberta e as demais pendentes (etapa sem tarefa é pulada).
create or replace function privado.criar_tarefas_item(p_ritm_id bigint) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ritm   record;
  v_etapa  jsonb;
  v_min    smallint;
  v_task   bigint;
  v_titulo text;
  v_n      integer := 0;
begin
  select t.id, t.solicitante_id, t.portal_id, t.sensivel, t.grupo_restrito_id, ir.respostas,
         coalesce(ir.fluxo, privado.fluxo_do_item(ir.item_catalogo_id)) as fluxo,
         (select p.nome from public.perfis p where p.id = ir.beneficiario_id) as nome_beneficiario,
         (select p.nome from public.perfis p where p.id = t.solicitante_id) as nome_solicitante
    into v_ritm
    from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
   where t.id = p_ritm_id;
  if not found or exists (select 1 from public.tarefas f where f.pai_id = p_ritm_id and f.tipo = 'tarefa_catalogo') then
    return 0;
  end if;
  select min((e ->> 'ordem')::smallint) into v_min
    from jsonb_array_elements(v_ritm.fluxo -> 'etapas') e
   where privado.condicao_verdadeira(e -> 'condicao', v_ritm.respostas);
  for v_etapa in
    select e from jsonb_array_elements(v_ritm.fluxo -> 'etapas') with ordinality x (e, n)
     where privado.condicao_verdadeira(e -> 'condicao', v_ritm.respostas)
     order by (e ->> 'ordem')::smallint, n
  loop
    v_titulo := nullif(btrim(privado.preencher_modelo(v_etapa ->> 'titulo', v_ritm.respostas,
                                                      v_ritm.nome_beneficiario, v_ritm.nome_solicitante)), '');
    insert into public.tarefas (tipo, pai_id, estado, titulo, descricao, prioridade, solicitante_id, aberto_por_id,
                                grupo_atribuido_id, canal_abertura, portal_id, sensivel, grupo_restrito_id)
    values ('tarefa_catalogo', p_ritm_id,
            case when (v_etapa ->> 'ordem')::smallint = v_min then 'aberta' else 'pendente' end,
            left(coalesce(v_titulo, v_etapa ->> 'titulo'), 200),
            left(privado.preencher_modelo(v_etapa ->> 'descricao', v_ritm.respostas,
                                          v_ritm.nome_beneficiario, v_ritm.nome_solicitante), 20000),
            'P3', v_ritm.solicitante_id, v_ritm.solicitante_id,
            coalesce((v_etapa ->> 'grupo_id')::bigint, (v_ritm.fluxo ->> 'grupo_padrao_id')::bigint),
            'portal', v_ritm.portal_id, v_ritm.sensivel, v_ritm.grupo_restrito_id)
    returning id into v_task;
    insert into public.tarefas_catalogo (id, etapa_modelo_id, ordem, obrigatoria)
    values (v_task, (select e.id from public.etapas_modelo_tarefas e where e.id = (v_etapa ->> 'id')::bigint),
            (v_etapa ->> 'ordem')::smallint, coalesce((v_etapa ->> 'obrigatoria')::boolean, true));
    insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
    select v_task, g.grupo_id from public.grupos_sensiveis_tarefa g where g.tarefa_id = p_ritm_id
    on conflict do nothing;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function privado.criar_tarefas_item(bigint) from public, anon, authenticated;

-- Prazo típico do pedido do item (RN-096, RF-C10): a definição de
-- resolução de RITM que se aplicaria, na ordem de definicao_sla_aplicavel.
create or replace function privado.prazo_do_item(p_item_id bigint, p_prioridade text default 'P3') returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('minutos', d.duracao_minutos, 'calendario_id', d.calendario_id,
                            'vinte_quatro_sete', c.vinte_quatro_sete,
                            'minutos_por_dia', coalesce((
                              select max(x.total) from (
                                select sum(extract(epoch from (h.fim - h.inicio)) / 60)::integer as total
                                  from public.horarios_expediente h where h.calendario_id = d.calendario_id
                                 group by h.dia_semana) x), 1440))
    from public.definicoes_sla d join public.calendarios c on c.id = d.calendario_id
   where d.tipo_registro = 'item_requisicao' and d.metrica = 'resolucao' and d.ativo
     and (d.prioridade is null or d.prioridade = p_prioridade)
     and (d.item_catalogo_id is null or d.item_catalogo_id = p_item_id)
   order by (d.item_catalogo_id is not null) desc, (d.prioridade is not null) desc, d.id
   limit 1;
$$;
revoke execute on function privado.prazo_do_item(bigint, text) from public, anon, authenticated;

-- Detalhe do RITM para a confirmação (RN-082): item, beneficiário, estado,
-- prazo do relógio de resolução e próximo passo. Nunca notas nem tarefas.
create or replace function privado.detalhes_do_item(p_ritm_id bigint) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'numero', t.numero,
    'item', i.nome,
    'beneficiario', b.nome,
    'estado', t.estado,
    'prazo', (select r.prazo_em from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
               where r.tarefa_id = t.id and d.metrica = 'resolucao' order by r.id desc limit 1),
    'proximo', case
      when t.estado = 'aguardando_aprovacao' then 'Aguardando aprovação de ' || coalesce((
        select string_agg(p.nome, ', ' order by p.nome) from public.aprovacoes a join public.perfis p on p.id = a.aprovador_id
         where a.tarefa_id = t.id and a.estado = 'pendente'
           and a.nivel = (select min(a2.nivel) from public.aprovacoes a2 where a2.tarefa_id = t.id and a2.estado = 'pendente')),
        'aprovador')
      when t.estado in ('aberto', 'em_atendimento') then 'Em fila do grupo ' || coalesce(g.nome, 'de atendimento')
      else null end)
  from public.tarefas t
  join public.itens_requisicao ir on ir.id = t.id
  join public.itens_catalogo i on i.id = ir.item_catalogo_id
  join public.perfis b on b.id = ir.beneficiario_id
  left join public.grupos g on g.id = t.grupo_atribuido_id
  where t.id = p_ritm_id;
$$;
revoke execute on function privado.detalhes_do_item(bigint) from public, anon, authenticated;

-- Beneficiários efetivos da linha: a lista, no item por pessoa; o único,
-- nos demais.
create or replace function privado.beneficiarios_da_linha(p_por_pessoa boolean, p_lista uuid[], p_unico uuid)
returns uuid[]
language sql
immutable
set search_path = ''
as $$
  select case when p_por_pessoa and p_lista is not null then p_lista else array[p_unico] end;
$$;
revoke execute on function privado.beneficiarios_da_linha(boolean, uuid[], uuid) from public, anon, authenticated;

-- Motivo de a linha estar indisponível (RN-075, RF-C08), ou nulo. Lê sem RLS;
-- quem chama já conferiu que o carrinho é da pessoa da sessão.
create or replace function privado.motivo_indisponivel(p_linha_id bigint) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
  v_benef uuid[];
  b uuid;
begin
  select ic.*, c.portal_id, c.usuario_id, i.publicado, i.por_pessoa, i.aceita_outra_pessoa, i.quantidade_maxima,
         vf.item_catalogo_id as item_da_versao
    into v
    from public.itens_carrinho ic
    join public.carrinhos c on c.id = ic.carrinho_id
    join public.itens_catalogo i on i.id = ic.item_catalogo_id
    join public.versoes_formulario vf on vf.id = ic.versao_formulario_id
   where ic.id = p_linha_id;
  if not found then
    return 'inexistente';
  end if;
  if not v.publicado then
    return 'despublicado';
  end if;
  if v.item_da_versao <> v.item_catalogo_id then
    return 'versao_invalida';
  end if;
  if not exists (select 1 from public.itens_catalogo_portais ip
                  where ip.item_catalogo_id = v.item_catalogo_id and ip.portal_id = v.portal_id) then
    return 'fora_do_portal';
  end if;
  if exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = v.item_catalogo_id)
     and not exists (select 1 from public.acessos_item_catalogo a
                      where a.item_catalogo_id = v.item_catalogo_id and a.pode_solicitar
                        and a.grupo_id = any (privado.meus_grupos())) then
    return 'sem_permissao';
  end if;
  if (v.por_pessoa and v.quantidade <> 1) or (not v.por_pessoa and v.quantidade > v.quantidade_maxima) then
    return 'quantidade_invalida';
  end if;
  v_benef := privado.beneficiarios_da_linha(v.por_pessoa, v.beneficiarios, v.beneficiario_id);
  if (select count(distinct x) from unnest(v_benef) x) <> cardinality(v_benef) then
    return 'beneficiario_repetido';
  end if;
  foreach b in array v_benef loop
    if not exists (select 1 from public.perfis p where p.id = b and p.ativo and p.anonimizado_em is null) then
      return 'beneficiario_inativo';
    end if;
    if b <> v.usuario_id and not v.aceita_outra_pessoa then
      return 'outra_pessoa';
    end if;
    -- RN-075: beneficiário fora do público "quem vê" do item.
    if exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = v.item_catalogo_id)
       and not exists (select 1 from public.acessos_item_catalogo a
                        where a.item_catalogo_id = v.item_catalogo_id and a.pode_ver
                          and a.grupo_id in (select m.grupo_id from public.membros_grupo m where m.usuario_id = b
                                             union
                                             select f.id from public.grupos f join public.membros_grupo m on m.grupo_id = f.pai_id
                                              where m.usuario_id = b and f.visivel_para_grupo_pai)) then
      return 'beneficiario_sem_acesso';
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function privado.motivo_indisponivel(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Leituras definer
-- ---------------------------------------------------------------------
-- Portal pelo slug (RF-C01, ADR 0026). Anônimo: só público e ativo. Logado:
-- o que alcança. Slug antigo devolve {"redirecionar": slug atual}. Fora do
-- alcance e inexistente: nulo.
create or replace function public.portal_por_slug(p_slug text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_logado boolean := auth.uid() is not null and privado.usuario_ativo() and privado.mfa_satisfeito();
  p record;
  v_atual text;
begin
  select x.* into p from public.portais x where x.slug = p_slug;
  if not found then
    select x.slug into v_atual from public.slugs_antigos_portal s join public.portais x on x.id = s.portal_id
     where s.slug = p_slug and x.ativo and ((v_logado and privado.alcanca_portal(x.id)) or x.publico);
    return case when v_atual is null then null else jsonb_build_object('redirecionar', v_atual) end;
  end if;
  if not p.ativo or not ((v_logado and privado.alcanca_portal(p.id)) or p.publico) then
    return null;
  end if;
  return jsonb_build_object('id', p.id, 'slug', p.slug, 'nome', p.nome, 'descricao', p.descricao,
                            'publico', p.publico, 'texto_boas_vindas', p.texto_boas_vindas,
                            'cor_primaria', p.cor_primaria, 'cor_secundaria', p.cor_secundaria);
end;
$$;
revoke execute on function public.portal_por_slug(text) from public;
grant execute on function public.portal_por_slug(text) to anon, authenticated;

-- Formulário do item (RF-C03): versão vigente, marcas, pode_solicitar e
-- prazo típico. Anônimo: só item da vitrine anônima, sem pedir. Item que a
-- pessoa não vê: nulo.
create or replace function public.formulario_do_item(p_item_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_logado boolean := auth.uid() is not null and privado.usuario_ativo() and privado.mfa_satisfeito();
  i record;
  v_versao record;
begin
  if p_item_id is null or not ((v_logado and privado.pode_ver_item(p_item_id))
                               or (not v_logado and privado.item_vitrine_anonima(p_item_id)
                                   and exists (select 1 from public.itens_catalogo_portais ip
                                                 join public.portais p on p.id = ip.portal_id
                                                where ip.item_catalogo_id = p_item_id and p.publico and p.ativo))) then
    return null;
  end if;
  select x.* into i from public.itens_catalogo x where x.id = p_item_id;
  select v.id, v.versao, v.definicao into v_versao from public.versoes_formulario v
   where v.item_catalogo_id = p_item_id
   order by (v.id = i.versao_formulario_atual_id) desc, v.versao desc limit 1;
  return jsonb_build_object(
    'id', i.id, 'nome', i.nome, 'descricao_curta', i.descricao_curta, 'descricao', i.descricao,
    'por_pessoa', i.por_pessoa, 'aceita_outra_pessoa', i.aceita_outra_pessoa,
    'quantidade_maxima', i.quantidade_maxima,
    'versao_formulario_id', v_versao.id, 'versao', v_versao.versao,
    'definicao', coalesce(v_versao.definicao, '[]'::jsonb),
    'pode_solicitar', v_logado and v_versao.id is not null and (
       not exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = i.id)
       or exists (select 1 from public.acessos_item_catalogo a
                   where a.item_catalogo_id = i.id and a.pode_solicitar and a.grupo_id = any (privado.meus_grupos()))),
    'prazo', privado.prazo_do_item(i.id),
    'hoje', privado.hoje_da_instalacao());
end;
$$;
revoke execute on function public.formulario_do_item(bigint) from public;
grant execute on function public.formulario_do_item(bigint) to anon, authenticated;

-- Disponibilidade e prazo de cada linha do próprio carrinho (RF-C08,
-- RF-C10). Carrinho de outra pessoa: lista vazia.
create or replace function public.disponibilidade_carrinho(p_carrinho_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('linha', ic.id, 'item', ic.item_catalogo_id,
                                        'motivo', privado.motivo_indisponivel(ic.id),
                                        'prazo', privado.prazo_do_item(ic.item_catalogo_id)) order by ic.id)
      from public.itens_carrinho ic join public.carrinhos c on c.id = ic.carrinho_id
     where ic.carrinho_id = p_carrinho_id and c.usuario_id = v_uid), '[]'::jsonb);
end;
$$;
revoke execute on function public.disponibilidade_carrinho(bigint) from public, anon;
grant execute on function public.disponibilidade_carrinho(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Submissão (RF-C09)
-- ---------------------------------------------------------------------
-- security definer pelos motivos da versão anterior (20261205120800): o
-- solicitante não tem insert em aprovacoes, SCTASK nem
-- grupos_sensiveis_tarefa. Confere quem chama, o carrinho, o portal, o lote,
-- cada linha (indisponível é pulada e fica no carrinho, RN-075, RN-077), o
-- limite (RN-070) e o formulário vigente de cada linha (RN-064: falha aborta
-- tudo, com a linha e o campo no detalhe do erro).
drop function if exists public.submeter_carrinho(bigint, text);
create or replace function public.submeter_carrinho(p_carrinho_id bigint, p_titulo text default null,
                                                    p_chave uuid default null, p_comentario text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_carrinho   record;
  v_linha      record;
  v_validas    bigint[] := '{}';
  v_ignoradas  bigint[] := '{}';
  v_versao     record;
  v_val        jsonb;
  v_qtd_linhas integer := 0;
  v_qtd_itens  integer := 0;
  v_req_id     bigint;
  v_req_num    text;
  v_ritm_id    bigint;
  v_ritm_num   text;
  v_benef      uuid;
  v_sensivel   boolean;
  v_comentario text := nullif(btrim(p_comentario), '');
  v_hoje       date := privado.hoje_da_instalacao();
  v_itens      jsonb := '[]'::jsonb;
  v_detalhes   jsonb := '[]'::jsonb;
  v_ritms      bigint[] := '{}';
begin
  -- security definer não passa pela política restritiva de MFA: confere aqui.
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if char_length(v_comentario) > 2000 then
    raise exception 'comentário longo demais' using errcode = '22023';
  end if;
  -- RN-079: a mesma chave devolve a mesma REQ; de outra pessoa, não existe.
  if p_chave is not null then
    select r.id, t.numero, t.solicitante_id into v_req_id, v_req_num, v_benef
      from public.requisicoes r join public.tarefas t on t.id = r.id where r.chave_envio = p_chave;
    if found then
      if v_benef is distinct from v_uid then
        raise exception 'carrinho não encontrado' using errcode = 'P0002';
      end if;
      select coalesce(jsonb_agg(to_jsonb(t.numero) order by t.id), '[]'::jsonb),
             coalesce(jsonb_agg(privado.detalhes_do_item(t.id) order by t.id), '[]'::jsonb)
        into v_itens, v_detalhes
        from public.tarefas t where t.pai_id = v_req_id and t.tipo = 'item_requisicao';
      return jsonb_build_object('requisicao', v_req_num, 'itens', v_itens, 'detalhes', v_detalhes,
                                'ignoradas', '[]'::jsonb, 'repetido', true);
    end if;
  end if;
  select c.* into v_carrinho from public.carrinhos c
   where c.id = p_carrinho_id and c.usuario_id = v_uid
   for update;
  if not found then
    raise exception 'carrinho não encontrado' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.itens_carrinho ic where ic.carrinho_id = p_carrinho_id) then
    raise exception 'carrinho vazio' using errcode = '22023';
  end if;
  -- Público do portal (RN-530, REV-005): fora dele, o portal não existe.
  if not privado.alcanca_portal(v_carrinho.portal_id) then
    raise exception 'carrinho não encontrado' using errcode = 'P0002';
  end if;
  -- REV-029: a função lê sem RLS; o perfil do lote em instalação mista só
  -- pede em portal do lote, item do lote e para beneficiário do lote.
  if privado.perfil_demo_isolado() and (
       not exists (select 1 from public.portais p where p.id = v_carrinho.portal_id and p.lote_demo_id is not null)
       or exists (select 1 from public.itens_carrinho ic
                    join public.itens_catalogo i on i.id = ic.item_catalogo_id
                   where ic.carrinho_id = p_carrinho_id
                     and (i.lote_demo_id is null
                          or exists (select 1 from unnest(privado.beneficiarios_da_linha(i.por_pessoa, ic.beneficiarios,
                                                                                           ic.beneficiario_id)) x
                                       left join public.perfis b on b.id = x
                                      where b.lote_demo_id is null)))) then
    raise exception 'pedido fora do lote de demonstração' using errcode = '42501';
  end if;

  -- Linhas disponíveis, limite e formulário vigente, antes de criar nada.
  for v_linha in
    select ic.*, i.por_pessoa, i.nome, i.versao_formulario_atual_id
      from public.itens_carrinho ic join public.itens_catalogo i on i.id = ic.item_catalogo_id
     where ic.carrinho_id = p_carrinho_id order by ic.id
  loop
    if privado.motivo_indisponivel(v_linha.id) is not null then
      v_ignoradas := v_ignoradas || v_linha.id;
      continue;
    end if;
    v_validas := v_validas || v_linha.id;
    v_qtd_linhas := v_qtd_linhas + 1;
    v_qtd_itens := v_qtd_itens + case when v_linha.por_pessoa
      then cardinality(privado.beneficiarios_da_linha(true, v_linha.beneficiarios, v_linha.beneficiario_id))
      else v_linha.quantidade end;
    select v.id, v.definicao into v_versao from public.versoes_formulario v
     where v.item_catalogo_id = v_linha.item_catalogo_id
     order by (v.id = v_linha.versao_formulario_atual_id) desc, v.versao desc limit 1;
    v_val := privado.validar_respostas(v_versao.definicao, v_linha.respostas, v_hoje, true);
    if v_val ? 'codigo' then
      raise exception 'formulário inválido na linha %', v_linha.id using errcode = '22023',
        detail = jsonb_build_object('linha', v_linha.id, 'campo', v_val ->> 'campo', 'codigo', v_val ->> 'codigo')::text;
    end if;
  end loop;
  if cardinality(v_validas) = 0 then
    raise exception 'nenhuma linha disponível para solicitação' using errcode = '42501';
  end if;
  -- RN-070, P-044: de novo aqui, para o caso de o gatilho do carrinho faltar.
  if v_qtd_linhas > 20 or v_qtd_itens > 50 then
    raise exception 'O carrinho aceita até 20 linhas ou 50 itens.' using errcode = '23514';
  end if;
  -- Modo maioria (RN-406) é da Fase 2: falha fechada.
  if exists (select 1 from public.itens_carrinho ic join public.niveis_aprovacao n on n.item_catalogo_id = ic.item_catalogo_id
              where ic.id = any (v_validas) and n.ativo and n.modo = 'maioria') then
    raise exception 'item com aprovação por maioria ainda não pode ser pedido' using errcode = '22023';
  end if;

  -- REV-026: a REQ não é sensível (os RITM é que são); com item sensível no
  -- carrinho, o título livre do solicitante é ignorado e vale o padrão.
  select coalesce(bool_or(i.sensivel), false) into v_sensivel
    from public.itens_carrinho ic join public.itens_catalogo i on i.id = ic.item_catalogo_id
   where ic.id = any (v_validas);
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, canal_abertura, portal_id)
  values ('requisicao', 'aberta',
          left(coalesce(case when not v_sensivel then nullif(btrim(p_titulo), '') end, 'Pedido com ' || v_qtd_itens || ' ' ||
               case when v_qtd_itens = 1 then 'item' else 'itens' end), 200),
          v_uid, v_uid, 'portal', v_carrinho.portal_id)
  returning id, numero into v_req_id, v_req_num;
  insert into public.requisicoes (id, chave_envio, comentario) values (v_req_id, p_chave, v_comentario);
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
  values (v_req_id, v_uid, 'criado', 'publica', 'Pedido ' || v_req_num || ' enviado');

  for v_linha in
    select ic.*, i.nome, i.grupo_padrao_id, i.sensivel, i.grupo_restrito_id, i.por_pessoa, i.versao_formulario_atual_id
      from public.itens_carrinho ic join public.itens_catalogo i on i.id = ic.item_catalogo_id
     where ic.id = any (v_validas) order by ic.id
  loop
    select v.id, v.definicao into v_versao from public.versoes_formulario v
     where v.item_catalogo_id = v_linha.item_catalogo_id
     order by (v.id = v_linha.versao_formulario_atual_id) desc, v.versao desc limit 1;
    v_val := privado.validar_respostas(v_versao.definicao, v_linha.respostas, v_hoje, true);
    -- RN-081: um RITM por beneficiário no item por pessoa.
    foreach v_benef in array privado.beneficiarios_da_linha(v_linha.por_pessoa, v_linha.beneficiarios,
                                                            v_linha.beneficiario_id) loop
      -- Nasce em aguardando_aprovacao e só passa a 'aberto' depois da
      -- extensão, para o gatilho de SLA achar a definição do item.
      insert into public.tarefas (tipo, pai_id, estado, titulo, prioridade, solicitante_id, aberto_por_id,
                                  grupo_atribuido_id, canal_abertura, portal_id, sensivel, grupo_restrito_id)
      values ('item_requisicao', v_req_id, 'aguardando_aprovacao', left(v_linha.nome, 200), 'P3', v_uid, v_uid,
              v_linha.grupo_padrao_id, 'portal', v_carrinho.portal_id, v_linha.sensivel, v_linha.grupo_restrito_id)
      returning id, numero into v_ritm_id, v_ritm_num;
      insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id, quantidade,
                                           respostas, fluxo)
      values (v_ritm_id, v_linha.item_catalogo_id, v_versao.id, v_benef, v_linha.quantidade,
              v_val -> 'respostas', privado.fluxo_do_item(v_linha.item_catalogo_id));
      insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
      select v_ritm_id, g.grupo_id from public.grupos_acesso_sensivel g where g.item_catalogo_id = v_linha.item_catalogo_id
      on conflict do nothing;
      insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
      values (v_ritm_id, v_uid, 'criado', 'publica', 'Item ' || v_ritm_num || ' criado no pedido ' || v_req_num);
      -- RN-078: o comentário geral é a primeira nota pública de cada RITM.
      if v_comentario is not null then
        insert into public.notas_publicas (tarefa_id, autor_id, corpo) values (v_ritm_id, v_uid, v_comentario);
      end if;
      if privado.criar_aprovacoes_nivel(v_ritm_id, (select min((n ->> 'nivel')::smallint)
                                                       from public.itens_requisicao ir, jsonb_array_elements(ir.fluxo -> 'niveis') n
                                                      where ir.id = v_ritm_id)) = 0 then
        update public.tarefas set estado = 'aberto' where id = v_ritm_id;
        perform privado.criar_tarefas_item(v_ritm_id);
      end if;
      v_ritms := v_ritms || v_ritm_id;
      v_itens := v_itens || to_jsonb(v_ritm_num);
    end loop;
  end loop;
  delete from public.itens_carrinho where id = any (v_validas);
  select coalesce(jsonb_agg(privado.detalhes_do_item(x) order by n), '[]'::jsonb) into v_detalhes
    from unnest(v_ritms) with ordinality u (x, n);
  return jsonb_build_object('requisicao', v_req_num, 'itens', v_itens, 'detalhes', v_detalhes,
                            'ignoradas', to_jsonb(v_ignoradas));
end;
$$;
revoke execute on function public.submeter_carrinho(bigint, text, uuid, text) from public, anon;
grant execute on function public.submeter_carrinho(bigint, text, uuid, text) to authenticated;
