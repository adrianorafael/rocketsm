-- =====================================================================
-- Spec 0017, correção R0017-08 (docs/09-seguranca/revisao-spec-0017.md):
-- privado.regra_casa compara os ids das condições como número.
--
-- As duas portas da conferência (motivoDasCondicoes e
-- privado.condicoes_de_regra_invalidas) aceitam o número não canônico
-- (2.0, 2e0), porque conferem o valor; o JSON.parse do TypeScript nem
-- distingue 2.0 de 2. Mas o casamento comparava o texto, e {"grupos":
-- [2.0]} nunca casava com o grupo 2: a regra deixava de valer em silêncio.
-- Agora o casamento compara o valor numérico, e as duas portas e o banco
-- concordam (fixture "número não canônico vale como inteiro" em
-- tests/fixtures/regras-casos.json; LIM16 no ensaio).
--
-- Cópia inteira de 20261217100000 com a mudança marcada "R0017-08". Mesma
-- assinatura (R10). Nenhuma prova sabota esta função.
-- =====================================================================
create or replace function privado.regra_casa(p_condicoes jsonb, p_tarefa bigint) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  t record;
  v_item bigint;
begin
  if p_condicoes is null or p_condicoes = '{}'::jsonb then
    return true;
  end if;
  select x.prioridade, x.grupo_atribuido_id, x.servico_id into t from public.tarefas x where x.id = p_tarefa;
  if not found then
    return false;
  end if;
  if p_condicoes ? 'prioridades'
     and (t.prioridade is null or not (p_condicoes -> 'prioridades') ? t.prioridade) then
    return false;
  end if;
  -- R0017-08: ids comparados como número (2.0 vale como 2).
  if p_condicoes ? 'grupos' and (t.grupo_atribuido_id is null
     or not exists (select 1 from jsonb_array_elements(p_condicoes -> 'grupos') g
                     where jsonb_typeof(g) = 'number' and (g #>> '{}')::numeric = t.grupo_atribuido_id)) then
    return false;
  end if;
  if p_condicoes ? 'servicos' and (t.servico_id is null
     or not exists (select 1 from jsonb_array_elements(p_condicoes -> 'servicos') s
                     where jsonb_typeof(s) = 'number' and (s #>> '{}')::numeric = t.servico_id)) then
    return false;
  end if;
  if p_condicoes ? 'itens_catalogo' then
    select ir.item_catalogo_id into v_item from public.itens_requisicao ir where ir.id = p_tarefa;
    if v_item is null or not exists (select 1 from jsonb_array_elements(p_condicoes -> 'itens_catalogo') i
                                      where jsonb_typeof(i) = 'number' and (i #>> '{}')::numeric = v_item) then
      return false;
    end if;
  end if;
  return true;
end;
$$;
revoke execute on function privado.regra_casa(jsonb, bigint) from public, anon, authenticated;
