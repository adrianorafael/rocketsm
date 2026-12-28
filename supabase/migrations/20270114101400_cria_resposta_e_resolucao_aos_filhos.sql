-- =====================================================================
-- Spec 0024, leva C2b (seção 18.3, RF-IN31): no incidente pai, a resposta
-- vai também aos filhos abertos e a resolução do pai resolve os filhos,
-- também os que quem resolve não lê.
--
-- Filho é o destino de um vínculo `pai_filho` cuja origem é o pai. As
-- funções são security definer: a RLS não vale, então a guarda, o "vê" e o
-- "atende" do pai são conferidos aqui. A conferência adiada da resolução
-- (`trg_tarefas_guardar_resolucao`) só entra na fila quando `current_user`
-- é `authenticated`, e aqui não entra: `privado.recusa_da_resolucao_do_filho`
-- repete as condições de `privado.guardar_resolucao` (cópia vigente em
-- 20270114100400), e o ensaio AIC17 compara as duas. Mudar uma exige mudar
-- a outra. O filho restrito nunca é tocado: conta como recusado.
--
-- A resposta só traz contagens: nem número, nem id, nem a mensagem do erro
-- de um filho que a pessoa talvez não leia. As linhas marcadas por
-- comentário no fim são trocadas pelas provas da leva C. Idempotente.
-- =====================================================================

-- O que impede resolver o filho, ou null. Mesmas condições da guarda da
-- resolução, mais o estado aberto; o código e a solução são os do pai.
create or replace function privado.recusa_da_resolucao_do_filho(p_filho bigint, p_codigo text, p_solucao text)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when t.estado not in ('novo', 'em_atendimento', 'em_espera') then 'estado'
    when t.sensivel then 'restrito' -- filhos: restrito
    when not exists (select 1 from public.codigos_resolucao c
                      where c.codigo = p_codigo and c.tipo = 'incidente' and c.ativo and not c.de_sistema) then 'codigo'
    when char_length(btrim(coalesce(p_solucao, ''))) not between 20 and 5000 then 'solucao'
    when t.grupo_atribuido_id is null or t.categoria_id is null then 'grupo_ou_categoria' -- filhos: categoria
    when privado.filhas_abertas(t.id) > 0 then 'tarefas_abertas' -- filhos: tarefas abertas
    when i.incidente_grave and not i.sem_analise_de_causa and not exists (
           select 1 from public.vinculos_tarefas v join public.tarefas p on p.id = v.destino_id
            where v.origem_id = t.id and v.tipo = 'causado_por' and p.tipo = 'problema') then 'grave_sem_problema' -- filhos: grave
  end
    from public.tarefas t join public.incidentes i on i.id = t.id
   where t.id = p_filho;
$$;
revoke execute on function privado.recusa_da_resolucao_do_filho(bigint, text, text) from public, anon, authenticated, service_role;

-- Os filhos abertos do pai, por id. Resolvido não é terminal no incidente
-- (reabre), mas também não é aberto: fica de fora.
create or replace function privado.filhos_abertos(p_pai bigint) returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(t.id order by t.id), '{}')
    from public.vinculos_tarefas v join public.tarefas t on t.id = v.destino_id
   where v.tipo = 'pai_filho' and v.origem_id = p_pai and t.tipo = 'incidente'
     and t.estado in ('novo', 'em_atendimento', 'em_espera'); -- filhos: abertos
$$;
revoke execute on function privado.filhos_abertos(bigint) from public, anon, authenticated, service_role;

-- Abre a ação no pai: guarda, trava em ordem de id (o pai e os filhos
-- juntos, como `guardar_vinculo` trava o par), "vê", "atende", limite e teto.
create or replace function privado.abrir_acao_nos_filhos(p_pai bigint, p_chave text) returns bigint[]
language plpgsql security definer set search_path = ''
as $$
declare
  v_filhos bigint[];
  v_cabe boolean;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- filhos: guarda
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tarefas t where t.id = p_pai and t.tipo = 'incidente')
     or not privado.pode_ver_tarefa(p_pai) then -- filhos: ve
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if not privado.pode_atender_tarefa(p_pai) then -- filhos: atende
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  -- Cada chamada pode gravar até 100 notas: limite por pessoa, também pela Data API.
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite(p_chave || auth.uid()::text, 3600, 20, false) l; -- filhos: limite
  if not v_cabe then
    raise exception 'limite de ações nos filhos' using errcode = '54000', detail = 'limite';
  end if;
  v_filhos := privado.filhos_abertos(p_pai);
  perform 1 from public.tarefas t where t.id = p_pai or t.id = any (v_filhos) order by t.id for no key update;
  -- Relê depois da trava: um filho pode ter sido encerrado ou desvinculado.
  v_filhos := privado.filhos_abertos(p_pai);
  if cardinality(v_filhos) > 100 then -- filhos: teto
    raise exception 'mais de 100 filhos abertos' using errcode = '54000', detail = 'teto';
  end if;
  return v_filhos;
end;
$$;
revoke execute on function privado.abrir_acao_nos_filhos(bigint, text) from public, anon, authenticated, service_role;

-- A resposta pública do pai vai, como nota pública, a cada filho aberto e
-- não restrito, numa transação só (o pai recebe a dele pela porta de sempre).
create or replace function public.responder_aos_filhos(p_pai_id bigint, p_corpo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_filhos bigint[];
  v_filho bigint;
  v_respondidos integer := 0;
  v_recusados integer := 0;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  if char_length(btrim(coalesce(p_corpo, ''))) not between 1 and 20000 then
    raise exception 'resposta inválida' using errcode = '22023';
  end if;
  v_filhos := privado.abrir_acao_nos_filhos(p_pai_id, 'responder_filhos:');
  foreach v_filho in array v_filhos loop
    if (select t.sensivel from public.tarefas t where t.id = v_filho) then -- filhos: resposta ao restrito
      v_recusados := v_recusados + 1;
      continue;
    end if;
    insert into public.notas_publicas (tarefa_id, corpo, formato) values (v_filho, p_corpo, 'markdown_nota');
    v_respondidos := v_respondidos + 1;
  end loop;
  return jsonb_build_object('respondidos', v_respondidos, 'recusados', v_recusados);
end;
$$;

-- Depois de o pai ser resolvido pela porta de sempre, resolve os filhos com
-- o código e a solução dele. Cada filho num bloco próprio: o que a guarda
-- recusa é pulado e contado; erro de trava ou de conflito sobe.
create or replace function public.resolver_com_filhos(p_pai_id bigint, p_versao integer, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_filhos bigint[];
  v_filho bigint;
  v record;
  v_motivo text;
  v_resolvidos integer := 0;
  v_recusados integer := 0;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  v_filhos := privado.abrir_acao_nos_filhos(p_pai_id, 'resolver_filhos:');
  select t.numero, t.versao, t.estado, i.codigo_resolucao, i.notas_resolucao into v
    from public.tarefas t join public.incidentes i on i.id = t.id where t.id = p_pai_id;
  if v.versao is distinct from p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado <> 'resolvido' then -- filhos: pai resolvido
    raise exception 'o pai não está resolvido' using errcode = '23514', detail = 'pai';
  end if;
  foreach v_filho in array v_filhos loop
    v_motivo := privado.recusa_da_resolucao_do_filho(v_filho, v.codigo_resolucao, v.notas_resolucao); -- filhos: recusa
    if v_motivo is not null then
      v_recusados := v_recusados + 1;
      continue;
    end if;
    begin
      -- O mesmo que `resolver_incidente`: o prazo e o autor vêm de `carimbar_resolucao`.
      update public.incidentes set codigo_resolucao = v.codigo_resolucao, notas_resolucao = btrim(v.notas_resolucao)
       where id = v_filho;
      update public.tarefas set estado = 'resolvido', motivo_espera = null where id = v_filho;
      insert into public.notas_publicas (tarefa_id, corpo) values (v_filho, 'Solução: ' || btrim(v.notas_resolucao));
      insert into public.notas_privadas (tarefa_id, origem, corpo)
      values (v_filho, 'sistema', 'Resolvido junto com o incidente pai ' || v.numero || '.');
      v_resolvidos := v_resolvidos + 1;
    exception when sqlstate '23514' or sqlstate '22023' then
      v_recusados := v_recusados + 1;
    end;
  end loop;
  return jsonb_build_object('resolvidos', v_resolvidos, 'recusados', v_recusados);
end;
$$;

-- Quantos filhos abertos o pai tem, para o texto do botão: o mesmo conjunto
-- das duas funções, também os que a pessoa não lê (só a contagem sai).
create or replace function public.contar_filhos_abertos(p_pai_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_filhos bigint[];
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not privado.pode_ver_tarefa(p_pai_id) or not privado.pode_atender_tarefa(p_pai_id) then -- filhos: contagem
    return null;
  end if;
  v_filhos := privado.filhos_abertos(p_pai_id);
  return jsonb_build_object('abertos', cardinality(v_filhos),
    'restritos', (select count(*) from public.tarefas t where t.id = any (v_filhos) and t.sensivel));
end;
$$;

revoke execute on function public.responder_aos_filhos(bigint, text, uuid), public.resolver_com_filhos(bigint, integer, uuid),
  public.contar_filhos_abertos(bigint) from public, anon, service_role;
grant execute on function public.responder_aos_filhos(bigint, text, uuid), public.resolver_com_filhos(bigint, integer, uuid),
  public.contar_filhos_abertos(bigint) to authenticated;
