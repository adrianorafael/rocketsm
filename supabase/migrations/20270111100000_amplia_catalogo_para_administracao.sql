-- =====================================================================
-- Spec 0032 (entrega A), migração 1: colunas só aditivas (seção 7.3), a
-- porta SQL da definição do formulário e da condição da etapa (emenda do
-- G1, C3) e a vitrine anônima que respeita "quem vê" (C1, PEND-610).
--
-- R10: nenhuma coluna existente muda; o código anterior não lê as novas.
-- A porta TypeScript é lib/dominio/catalogo/definicao.ts, provada pelas
-- mesmas fixtures (tests/fixtures/definicao-casos.json, ensaio ADC01).
-- =====================================================================

alter table public.variaveis_item add column if not exists obrigatoria_quando jsonb;
alter table public.itens_catalogo add column if not exists rascunho_salvo_em timestamptz;
alter table public.categorias_catalogo add column if not exists atualizado_em timestamptz not null default now();
alter table public.modelos_tarefas add column if not exists atualizado_em timestamptz not null default now();

create or replace trigger trg_categorias_catalogo_atualizado_em before update on public.categorias_catalogo
  for each row execute function privado.definir_atualizado_em();
create or replace trigger trg_modelos_tarefas_atualizado_em before update on public.modelos_tarefas
  for each row execute function privado.definir_atualizado_em();

-- ---------------------------------------------------------------------
-- C3: a definição do formulário. Devolve o primeiro problema na ordem da
-- lista, {"posicao": n, "codigo": c} (posição 0 é a lista inteira), ou nulo.
-- ---------------------------------------------------------------------
create or replace function privado.ausente_na_definicao(p jsonb, p_chave text) returns boolean
language sql immutable set search_path = ''
as $$
  select not (p ? p_chave) or jsonb_typeof(p -> p_chave) = 'null';
$$;

create or replace function privado.texto_da_definicao(p jsonb, p_min integer, p_max integer) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_typeof(p) = 'string' and char_length(p #>> '{}') between p_min and p_max, false);
$$;

create or replace function privado.inteiro_da_definicao(p jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_typeof(p) = 'number' and (p #>> '{}') ~ '^-?[0-9]+$', false);
$$;

create or replace function privado.opcoes_da_definicao_validas(p jsonb) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  o jsonb;
  v_valores text[] := '{}';
  v_ativas integer := 0;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 100 then
    return false;
  end if;
  for o in select x from jsonb_array_elements(p) x loop
    if jsonb_typeof(o) <> 'object'
       or exists (select 1 from jsonb_object_keys(o) k where k not in ('valor', 'rotulo', 'ativa')) then
      return false;
    end if;
    if not privado.texto_da_definicao(o -> 'valor', 1, 100) or (o ->> 'valor') = any (v_valores) then
      return false;
    end if;
    v_valores := v_valores || (o ->> 'valor');
    if not privado.texto_da_definicao(o -> 'rotulo', 1, 160) then
      return false;
    end if;
    if not privado.ausente_na_definicao(o, 'ativa') and jsonb_typeof(o -> 'ativa') <> 'boolean' then
      return false;
    end if;
    if (o -> 'ativa') is distinct from 'false'::jsonb then
      v_ativas := v_ativas + 1;
    end if;
  end loop;
  return v_ativas > 0;
end;
$$;

create or replace function privado.validacao_da_definicao_valida(p_tipo text, p jsonb) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  k text;
  v jsonb;
  v_regra text;
  v_min numeric;
  v_max numeric;
  v_par text[];
begin
  if jsonb_typeof(p) is distinct from 'object' then
    return false;
  end if;
  for k, v in select e.key, e.value from jsonb_each(p) e loop
    select r.regra, r.minimo, r.maximo into v_regra, v_min, v_max
      from (values ('texto', 'max_caracteres', 'inteiro', 1::numeric, 4000::numeric),
                   ('texto_longo', 'max_caracteres', 'inteiro', 1, 4000),
                   ('numero', 'minimo', 'numero', -1e15, 1e15),
                   ('numero', 'maximo', 'numero', -1e15, 1e15),
                   ('numero', 'inteiro', 'booleano', null, null),
                   ('data', 'min_dias', 'inteiro', -36500, 36500),
                   ('data', 'max_dias', 'inteiro', -36500, 36500),
                   ('escolha_multipla', 'min_escolhas', 'inteiro', 0, 100),
                   ('escolha_multipla', 'max_escolhas', 'inteiro', 0, 100)) r (tipo, chave, regra, minimo, maximo)
     where r.tipo = p_tipo and r.chave = k;
    if not found then
      return false;
    end if;
    if v_regra = 'booleano' then
      if jsonb_typeof(v) <> 'boolean' then
        return false;
      end if;
      continue;
    end if;
    if jsonb_typeof(v) <> 'number' then
      return false;
    end if;
    if v_regra = 'inteiro' and not privado.inteiro_da_definicao(v) then
      return false;
    end if;
    if (v #>> '{}')::numeric not between v_min and v_max then -- faixa da validacao
      return false;
    end if;
  end loop;
  v_par := case p_tipo when 'numero' then array['minimo', 'maximo'] when 'data' then array['min_dias', 'max_dias']
                       when 'escolha_multipla' then array['min_escolhas', 'max_escolhas'] end;
  if v_par is not null and jsonb_typeof(p -> v_par[1]) = 'number' and jsonb_typeof(p -> v_par[2]) = 'number'
     and (p ->> v_par[1])::numeric > (p ->> v_par[2])::numeric then
    return false;
  end if;
  return true;
end;
$$;

-- Comparação com a forma comum: objeto só com variavel, operador e valor, e variavel texto.
create or replace function privado.forma_da_comparacao(c jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select jsonb_typeof(c) = 'object'
     and not exists (select 1 from jsonb_object_keys(c) k where k not in ('variavel', 'operador', 'valor'))
     and coalesce(jsonb_typeof(c -> 'variavel') = 'string', false);
$$;

create or replace function privado.problema_da_condicao_na_definicao(p jsonb, p_anteriores jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  c jsonb;
  v_tipo text;
  v_op text;
  v_valor jsonb;
  v_cabe boolean;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 10 then
    return 'condicao';
  end if;
  for c in select x from jsonb_array_elements(p) x loop
    if not privado.forma_da_comparacao(c) then
      return 'condicao';
    end if;
    v_tipo := p_anteriores ->> (c ->> 'variavel');
    if v_tipo is null then -- variavel anterior
      return 'referencia';
    end if;
    v_op := c ->> 'operador';
    if v_op is null or v_op not in ('igual', 'diferente', 'contem', 'preenchida', 'nao_preenchida', 'maior', 'menor')
       or (v_op = 'contem' and v_tipo not in ('texto', 'texto_longo', 'escolha_multipla'))
       or (v_op in ('maior', 'menor') and v_tipo not in ('numero', 'data', 'data_hora')) then
      return 'operador';
    end if;
    if v_op in ('preenchida', 'nao_preenchida') then
      if c ? 'valor' then
        return 'valor';
      end if;
      continue;
    end if;
    if not (c ? 'valor') then
      return 'valor';
    end if;
    v_valor := c -> 'valor';
    v_cabe := case
             when v_tipo in ('numero', 'grupo') then jsonb_typeof(v_valor) = 'number'
             when v_tipo = 'sim_nao' then jsonb_typeof(v_valor) = 'boolean'
             when v_tipo = 'escolha_multipla' and v_op = 'contem' then jsonb_typeof(v_valor) = 'string'
             when v_tipo = 'escolha_multipla' then jsonb_typeof(v_valor) = 'array'
               and not exists (select 1 from jsonb_array_elements(v_valor) e where jsonb_typeof(e) <> 'string')
             else jsonb_typeof(v_valor) = 'string'
           end;
    if not v_cabe then -- exige valor
      return 'valor';
    end if;
  end loop;
  return null;
end;
$$;

create or replace function privado.problema_da_variavel(v jsonb, p_anteriores jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_tipo text;
  v_chave text;
  v_p text;
begin
  if jsonb_typeof(v) is distinct from 'object' then
    return 'formato';
  end if;
  if exists (select 1 from jsonb_object_keys(v) k
              where k not in ('nome_tecnico', 'rotulo', 'ajuda', 'tipo', 'obrigatoria', 'obrigatoria_quando',
                              'condicao_visibilidade', 'opcoes', 'validacao', 'sensivel')) then
    return 'chave';
  end if;
  if jsonb_typeof(v -> 'nome_tecnico') is distinct from 'string' or (v ->> 'nome_tecnico') !~ '^[a-z][a-z0-9_]{0,59}$' then
    return 'nome';
  end if;
  if p_anteriores ? (v ->> 'nome_tecnico') then
    return 'nome_repetido';
  end if;
  if (v ->> 'nome_tecnico') in ('beneficiario', 'solicitante') then
    return 'nome_reservado';
  end if;
  if not privado.texto_da_definicao(v -> 'rotulo', 1, 160) then
    return 'rotulo';
  end if;
  if not privado.ausente_na_definicao(v, 'ajuda') and not privado.texto_da_definicao(v -> 'ajuda', 0, 500) then
    return 'ajuda';
  end if;
  v_tipo := case when jsonb_typeof(v -> 'tipo') = 'string' then v ->> 'tipo' end;
  if v_tipo is null or v_tipo not in ('texto', 'texto_longo', 'numero', 'data', 'data_hora', 'escolha_unica',
                                      'escolha_multipla', 'sim_nao', 'usuario', 'grupo', 'email') then
    return 'tipo';
  end if;
  if (not privado.ausente_na_definicao(v, 'obrigatoria') and jsonb_typeof(v -> 'obrigatoria') <> 'boolean')
     or (not privado.ausente_na_definicao(v, 'sensivel') and jsonb_typeof(v -> 'sensivel') <> 'boolean') then
    return 'booleano';
  end if;
  if (v -> 'sensivel') = 'true'::jsonb then
    return 'sensivel';
  end if;
  if (case when v_tipo in ('escolha_unica', 'escolha_multipla') then not privado.opcoes_da_definicao_validas(v -> 'opcoes')
           else not privado.ausente_na_definicao(v, 'opcoes') end) then
    return 'opcoes';
  end if;
  if not privado.ausente_na_definicao(v, 'validacao') and not privado.validacao_da_definicao_valida(v_tipo, v -> 'validacao') then
    return 'validacao';
  end if;
  foreach v_chave in array array['obrigatoria_quando', 'condicao_visibilidade'] loop
    if not privado.ausente_na_definicao(v, v_chave) then
      v_p := privado.problema_da_condicao_na_definicao(v -> v_chave, p_anteriores);
      if v_p is not null then
        return v_p;
      end if;
    end if;
  end loop;
  return null;
end;
$$;

create or replace function privado.problema_da_definicao(p jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare
  v jsonb;
  i integer := 0;
  v_anteriores jsonb := '{}';
  v_codigo text;
begin
  if jsonb_typeof(p) is distinct from 'array' then
    return jsonb_build_object('posicao', 0, 'codigo', 'formato');
  end if;
  if jsonb_array_length(p) > 50 then
    return jsonb_build_object('posicao', 0, 'codigo', 'quantidade');
  end if;
  if octet_length(p::text) > 262144 then
    return jsonb_build_object('posicao', 0, 'codigo', 'tamanho');
  end if;
  for v in select x from jsonb_array_elements(p) x loop
    i := i + 1;
    v_codigo := privado.problema_da_variavel(v, v_anteriores);
    if v_codigo is not null then
      return jsonb_build_object('posicao', i, 'codigo', v_codigo);
    end if;
    v_anteriores := v_anteriores || jsonb_build_object(v ->> 'nome_tecnico', v ->> 'tipo');
  end loop;
  return null;
end;
$$;

-- C3, item 9: condição da etapa do modelo (sem a variável anterior).
create or replace function privado.problema_da_condicao(p jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  c jsonb;
  v_op text;
  v_valor jsonb;
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return null;
  end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 10 then
    return 'condicao';
  end if;
  for c in select x from jsonb_array_elements(p) x loop
    if not privado.forma_da_comparacao(c) or (c ->> 'variavel') !~ '^[a-z][a-z0-9_]{0,59}$' then
      return 'condicao';
    end if;
    v_op := c ->> 'operador';
    if v_op is null or v_op not in ('igual', 'diferente', 'contem', 'preenchida', 'nao_preenchida', 'maior', 'menor') then
      return 'operador';
    end if;
    if v_op in ('preenchida', 'nao_preenchida') then
      if c ? 'valor' then
        return 'valor';
      end if;
      continue;
    end if;
    v_valor := c -> 'valor';
    if not (c ? 'valor') or not (
         jsonb_typeof(v_valor) in ('string', 'number', 'boolean')
         or (jsonb_typeof(v_valor) = 'array'
             and not exists (select 1 from jsonb_array_elements(v_valor) e where jsonb_typeof(e) <> 'string'))) then
      return 'valor';
    end if;
  end loop;
  return null;
end;
$$;

-- G0032-14: nenhuma função nova de privado é executável fora do dono.
revoke execute on function privado.ausente_na_definicao(jsonb, text), privado.texto_da_definicao(jsonb, integer, integer),
  privado.inteiro_da_definicao(jsonb), privado.opcoes_da_definicao_validas(jsonb),
  privado.validacao_da_definicao_valida(text, jsonb), privado.forma_da_comparacao(jsonb),
  privado.problema_da_condicao_na_definicao(jsonb, jsonb), privado.problema_da_variavel(jsonb, jsonb),
  privado.problema_da_definicao(jsonb), privado.problema_da_condicao(jsonb)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- C1, item 2 (PEND-610): item com "quem vê" restrito nunca é vitrine
-- anônima, também o que já está gravado. Dela dependem formulario_do_item
-- anônimo e a política anônima de itens_catalogo_portais; a política
-- anônima de itens_catalogo passa a chamá-la.
-- ---------------------------------------------------------------------
create or replace function privado.item_vitrine_anonima(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.itens_catalogo i
                  where i.id = p_item_id and i.publicado and i.publico_anonimo and not i.sensivel
                    and not exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = i.id)); -- vitrine sem quem ve
$$;

drop policy if exists itens_catalogo_select_anon on public.itens_catalogo;
create policy itens_catalogo_select_anon on public.itens_catalogo
  for select to anon
  using (
    privado.item_vitrine_anonima(id)
    and exists (select 1 from public.itens_catalogo_portais ip
                  join public.portais p on p.id = ip.portal_id
                 where ip.item_catalogo_id = itens_catalogo.id and p.publico and p.ativo)
  );
