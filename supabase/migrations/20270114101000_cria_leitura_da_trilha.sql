-- FeedSM: leitura da trilha de auditoria (spec 0034, entrega B, seção 18;
-- TELA-235). A sessão não lê `public.auditoria` pela Data API desde a entrega
-- A: estas são as únicas leituras, com o predicado da `auditoria_select`, a
-- máscara da LGPD e o registro de acesso a dado pessoal.

-- C6: a máscara da linha. Não recria `mascarar_carga_auditoria`; acrescenta
-- a linha de convite cujo convite sumiu ou cuja pessoa foi anonimizada.
create or replace function privado.mascarar_linha_da_trilha(
  p_tabela text, p_registro text, p_tarefa bigint, p_carga jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_carga is null then
    return null;
  end if;
  if p_tabela = 'convites_usuario' -- trilha: mascara do convite
     and (p_registro !~ '^[0-9]+$'
          or not exists (select 1 from public.convites_usuario c
                          where c.id = p_registro::bigint
                            and not exists (select 1 from public.perfis p
                                             where p.id = c.usuario_id and p.anonimizado_em is not null))) then
    return jsonb_build_object('lgpd', 'mascarado');
  end if;
  return privado.mascarar_carga_auditoria(p_tabela, p_registro, p_tarefa, p_carga);
end;
$$;
revoke execute on function privado.mascarar_linha_da_trilha(text, text, bigint, jsonb) from public, anon, authenticated, service_role;

-- O alvo da linha, nunca lido da carga.
create or replace function privado.alvo_da_trilha(p_tabela text, p_registro text, p_tarefa bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select t.numero from public.tarefas t where t.id = p_tarefa),
    case when p_tabela in ('perfis', 'papeis_usuario') and left(p_registro, 36) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         then (select p.nome from public.perfis p where p.id = left(p_registro, 36)::uuid) end,
    p_tabela);
$$;
revoke execute on function privado.alvo_da_trilha(text, text, bigint) from public, anon, authenticated, service_role;

create or replace function public.ler_trilha_de_auditoria(
  p_filtros jsonb, p_cursor jsonb default null, p_limite integer default 50)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_auditor  boolean;
  v_de       timestamptz;
  v_ate      timestamptz;
  v_pessoa   uuid;
  v_numero   text;
  v_tarefa   bigint;
  v_tabela   text;
  v_operacao text;
  v_acao     text;
  v_demo     boolean;
  v_c_em     timestamptz;
  v_c_id     bigint;
  v_total    integer;
  v_linhas   jsonb;
  v_ultimo   jsonb;
  v_n        integer;
  v_pos      bigint;
  v_ems      timestamptz[];
  v_ids      bigint[];
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- trilha: guarda
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  v_auditor := privado.tem_papel('auditor');
  if not (v_auditor or privado.tem_papel('administrador')) then -- trilha: papel
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_filtros is null or jsonb_typeof(p_filtros) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_filtros) k
                 where k not in ('de', 'ate', 'pessoa', 'numero', 'tabela', 'operacao', 'acao', 'demo')) then
    raise exception 'filtros inválidos' using errcode = '22023';
  end if;
  if p_limite is null or p_limite < 1 or p_limite > 100 then
    raise exception 'limite inválido' using errcode = '22023';
  end if;
  begin
    v_de := (p_filtros ->> 'de')::timestamptz;
    v_ate := (p_filtros ->> 'ate')::timestamptz;
    v_pessoa := nullif(p_filtros ->> 'pessoa', '')::uuid;
    v_demo := coalesce((p_filtros ->> 'demo')::boolean, false);
    if p_cursor is not null then
      v_c_em := (p_cursor ->> 'criado_em')::timestamptz;
      v_c_id := (p_cursor ->> 'id')::bigint;
    end if;
  exception when others then
    raise exception 'filtros inválidos' using errcode = '22023';
  end;
  if v_de is null or v_ate is null or v_ate < v_de or v_ate - v_de > interval '92 days'
     or (p_cursor is not null and (v_c_em is null or v_c_id is null)) then
    raise exception 'período inválido' using errcode = '22023';
  end if;
  v_numero := nullif(btrim(p_filtros ->> 'numero'), '');
  v_tabela := nullif(p_filtros ->> 'tabela', '');
  v_operacao := nullif(p_filtros ->> 'operacao', '');
  v_acao := nullif(p_filtros ->> 'acao', '');
  if char_length(coalesce(v_numero, '')) > 20 or char_length(coalesce(v_tabela, '')) > 60
     or char_length(coalesce(v_acao, '')) > 60 or char_length(coalesce(v_operacao, '')) > 10 then
    raise exception 'filtros inválidos' using errcode = '22023';
  end if;
  if v_numero is not null then
    select t.id into v_tarefa from public.tarefas t where t.numero = upper(v_numero);
    if v_tarefa is null then
      return jsonb_build_object('linhas', '[]'::jsonb, 'proximo', null, 'total', 0, 'total_limitado', false);
    end if;
  end if;

  -- C5: o registro de acesso não depende do cursor nem de outro parâmetro.
  if v_pessoa is not null then -- trilha: acesso por pessoa
    insert into public.acessos_dado_pessoal (leitor_id, titular_id, recurso, finalidade)
    values (v_uid, v_pessoa, 'auditoria', 'Consulta da trilha filtrada por pessoa');
  end if;
  if v_tarefa is not null and privado.tarefa_sensivel(v_tarefa) then -- trilha: acesso ao sensivel
    insert into public.acessos_dado_pessoal (leitor_id, tarefa_id, recurso, referencia, finalidade)
    values (v_uid, v_tarefa, 'registro_sensivel', upper(v_numero), 'Consulta da trilha filtrada por registro sensível');
  end if;

  -- C7: predicado, demonstração e vínculo antes da contagem e do cursor.
  select coalesce(array_agg(x.criado_em order by x.criado_em desc, x.id desc), '{}'),
         coalesce(array_agg(x.id order by x.criado_em desc, x.id desc), '{}')
    into v_ems, v_ids
    from (select a.id, a.criado_em
            from public.auditoria a
           where a.criado_em >= v_de and a.criado_em <= v_ate
             and (v_auditor or (not a.sensivel and (a.tarefa_id is null or not privado.tarefa_sensivel(a.tarefa_id)))) -- trilha: predicado
             and (v_auditor or a.tabela <> 'vinculos_tarefas'
                  or not privado.tarefa_sensivel(coalesce(a.depois ->> 'destino_id', a.antes ->> 'destino_id')::bigint)) -- trilha: vinculo sensivel
             and (v_demo or a.lote_demo_id is null) -- trilha: demonstracao
             and (v_pessoa is null or a.ator_id = v_pessoa
                  or (a.tabela in ('perfis', 'papeis_usuario') and left(a.registro_id, 36) = v_pessoa::text))
             and (v_tarefa is null or a.tarefa_id = v_tarefa)
             and (v_tabela is null or a.tabela = v_tabela)
             and (v_operacao is null or a.operacao = v_operacao)
             and (v_acao is null or a.acao = v_acao)
           order by a.criado_em desc, a.id desc
           limit 1001) x;
  v_total := cardinality(v_ids);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'criado_em', a.criado_em, 'autor', (select p.nome from public.perfis p where p.id = a.ator_id),
           'ator_tipo', a.ator_tipo, 'tabela', a.tabela, 'operacao', a.operacao, 'acao', a.acao,
           'alvo', privado.alvo_da_trilha(a.tabela, a.registro_id, a.tarefa_id), 'canal', a.canal,
           'ip', host(a.ip), 'demonstracao', a.lote_demo_id is not null)
           order by k.n), '[]'::jsonb), count(*), max(k.n)
    into v_linhas, v_n, v_pos
    from (select u.em, u.id, u.n from unnest(v_ems, v_ids) with ordinality u (em, id, n)
           where p_cursor is null or (u.em, u.id) < (v_c_em, v_c_id)
           order by u.n
           limit p_limite) k
    join public.auditoria a on a.id = k.id and a.criado_em = k.em;

  if v_n = p_limite and v_pos < v_total then
    v_ultimo := jsonb_build_object('criado_em', v_ems[v_pos], 'id', v_ids[v_pos]);
  end if;
  return jsonb_build_object(
    'linhas', v_linhas,
    'proximo', v_ultimo,
    'total', least(v_total, 1000), 'total_limitado', v_total > 1000);
end;
$$;
revoke execute on function public.ler_trilha_de_auditoria(jsonb, jsonb, integer) from public, anon, service_role;
grant execute on function public.ler_trilha_de_auditoria(jsonb, jsonb, integer) to authenticated;

create or replace function public.ler_evento_de_auditoria(p_id bigint, p_criado_em text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_auditor boolean;
  v_em      timestamptz;
  a         record;
  v_antes   jsonb;
  v_depois  jsonb;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- evento: guarda
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  v_auditor := privado.tem_papel('auditor');
  if not (v_auditor or privado.tem_papel('administrador')) then -- evento: papel
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  begin
    v_em := p_criado_em::timestamptz;
  exception when others then
    return null;
  end;
  select * into a from public.auditoria x
   where x.id = p_id and x.criado_em = v_em
     and (v_auditor or (not x.sensivel and (x.tarefa_id is null or not privado.tarefa_sensivel(x.tarefa_id)))) -- evento: predicado
     and (v_auditor or x.tabela <> 'vinculos_tarefas'
          or not privado.tarefa_sensivel(coalesce(x.depois ->> 'destino_id', x.antes ->> 'destino_id')::bigint)); -- evento: vinculo sensivel
  if not found then
    return null;
  end if;
  if a.sensivel or (a.tarefa_id is not null and privado.tarefa_sensivel(a.tarefa_id)) then -- evento: acesso ao sensivel
    insert into public.acessos_dado_pessoal (leitor_id, tarefa_id, recurso, referencia, finalidade)
    values (v_uid, a.tarefa_id, 'registro_sensivel', 'auditoria:' || a.id, 'Leitura de evento de registro sensível na trilha');
  end if;
  v_antes := privado.mascarar_linha_da_trilha(a.tabela, a.registro_id, a.tarefa_id, a.antes);
  v_depois := privado.mascarar_linha_da_trilha(a.tabela, a.registro_id, a.tarefa_id, a.depois);
  return jsonb_build_object(
    'id', a.id, 'criado_em', a.criado_em, 'autor', (select p.nome from public.perfis p where p.id = a.ator_id),
    'ator_tipo', a.ator_tipo, 'tabela', a.tabela, 'operacao', a.operacao, 'acao', a.acao,
    'alvo', privado.alvo_da_trilha(a.tabela, a.registro_id, a.tarefa_id), 'canal', a.canal,
    'ip', host(a.ip), 'demonstracao', a.lote_demo_id is not null,
    'antes', v_antes, 'depois', v_depois,
    'campos', coalesce((select jsonb_agg(k order by k) from (
                 select k from jsonb_object_keys(coalesce(case when jsonb_typeof(v_antes) = 'object' then v_antes end, '{}'::jsonb)) k
                 union
                 select k from jsonb_object_keys(coalesce(case when jsonb_typeof(v_depois) = 'object' then v_depois end, '{}'::jsonb)) k) c
               where (v_antes -> c.k) is distinct from (v_depois -> c.k)), '[]'::jsonb));
end;
$$;
revoke execute on function public.ler_evento_de_auditoria(bigint, text) from public, anon, service_role;
grant execute on function public.ler_evento_de_auditoria(bigint, text) to authenticated;
