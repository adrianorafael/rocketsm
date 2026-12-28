-- Spec 0034, entrega B (revisão da 0.44.0): a página da trilha aplica o
-- cursor na própria seleção. Na cópia de 20270114101000 o cursor só filtrava
-- os 1.001 primeiros eventos do período, e o que passava deles nunca era
-- alcançado. A seleção mora num auxiliar só, `privado.eventos_da_trilha`
-- (predicado, vínculo com destino sensível, demonstração e filtros), usado
-- pela contagem (até 1.001, sem cursor) e pela página (com cursor). Cópia
-- inteira de `public.ler_trilha_de_auditoria`; o evento e a máscara não mudam.

create or replace function privado.eventos_da_trilha(
  p_auditor boolean, p_demo boolean, p_de timestamptz, p_ate timestamptz, p_pessoa uuid, p_tarefa bigint,
  p_tabela text, p_operacao text, p_acao text, p_c_em timestamptz, p_c_id bigint, p_limite integer)
returns table (id bigint, criado_em timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select a.id, a.criado_em
    from public.auditoria a
   where a.criado_em >= p_de and a.criado_em <= p_ate
     and (p_auditor or (not a.sensivel and (a.tarefa_id is null or not privado.tarefa_sensivel(a.tarefa_id)))) -- trilha: predicado
     and (p_auditor or a.tabela <> 'vinculos_tarefas'
          or not privado.tarefa_sensivel(coalesce(a.depois ->> 'destino_id', a.antes ->> 'destino_id')::bigint)) -- trilha: vinculo sensivel
     and (p_demo or a.lote_demo_id is null) -- trilha: demonstracao
     and (p_pessoa is null or a.ator_id = p_pessoa
          or (a.tabela in ('perfis', 'papeis_usuario') and left(a.registro_id, 36) = p_pessoa::text))
     and (p_tarefa is null or a.tarefa_id = p_tarefa)
     and (p_tabela is null or a.tabela = p_tabela)
     and (p_operacao is null or a.operacao = p_operacao)
     and (p_acao is null or a.acao = p_acao)
     and (p_c_em is null or (a.criado_em, a.id) < (p_c_em, p_c_id))
   order by a.criado_em desc, a.id desc
   limit p_limite;
$$;
revoke execute on function privado.eventos_da_trilha(boolean, boolean, timestamptz, timestamptz, uuid, bigint, text, text, text, timestamptz, bigint, integer)
  from public, anon, authenticated, service_role;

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

  -- C7: a contagem para em 1.001 e não depende do cursor; a página aplica o
  -- cursor na própria seleção, então todo evento do período é alcançável.
  select count(*)::integer into v_total
    from privado.eventos_da_trilha(v_auditor, v_demo, v_de, v_ate, v_pessoa, v_tarefa, v_tabela, v_operacao, v_acao, null, null, 1001);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id, 'criado_em', a.criado_em, 'autor', (select p.nome from public.perfis p where p.id = a.ator_id),
           'ator_tipo', a.ator_tipo, 'tabela', a.tabela, 'operacao', a.operacao, 'acao', a.acao,
           'alvo', privado.alvo_da_trilha(a.tabela, a.registro_id, a.tarefa_id), 'canal', a.canal,
           'ip', host(a.ip), 'demonstracao', a.lote_demo_id is not null)
           order by k.n) filter (where k.n <= p_limite), '[]'::jsonb),
         count(*)
    into v_linhas, v_n
    from (select e.id, e.criado_em, row_number() over (order by e.criado_em desc, e.id desc) as n
            from privado.eventos_da_trilha(v_auditor, v_demo, v_de, v_ate, v_pessoa, v_tarefa, v_tabela, v_operacao, v_acao,
                                           v_c_em, v_c_id, p_limite + 1) e) k
    join public.auditoria a on a.id = k.id and a.criado_em = k.criado_em;

  if v_n > p_limite then
    select jsonb_build_object('criado_em', l -> 'criado_em', 'id', l -> 'id') into v_ultimo
      from jsonb_array_elements(v_linhas) with ordinality x (l, n) where x.n = p_limite;
  end if;
  return jsonb_build_object(
    'linhas', v_linhas,
    'proximo', v_ultimo,
    'total', least(v_total, 1000), 'total_limitado', v_total > 1000);
end;
$$;
revoke execute on function public.ler_trilha_de_auditoria(jsonb, jsonb, integer) from public, anon, service_role;
grant execute on function public.ler_trilha_de_auditoria(jsonb, jsonb, integer) to authenticated;
