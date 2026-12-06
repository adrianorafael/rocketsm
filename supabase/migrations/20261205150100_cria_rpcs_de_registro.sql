-- ---------------------------------------------------------------------
-- 20261205150100_cria_rpcs_de_registro.sql
-- Spec 0004, RPCs dos casos de uso de registros (RF-N07 a RF-N15) e a
-- leitura dos sinais da decisão (public.contexto_de_acao).
--
-- Regra geral (ADR 0025): security invoker. A RPC grava como a pessoa da
-- sessão, sob a RLS e os grants por coluna; o grafo de estados, os carimbos
-- e os eventos vêm dos gatilhos de 20261205150000. A RPC só junta numa
-- transação o que o caso de uso grava junto (estado e nota, resolução e
-- nota de solução) e confere a versão lida (RN-018).
-- Exceções, security definer:
--   public.contexto_de_acao: lê sinais que a RLS esconderia (filhas de outro
--     grupo), só para quem já vê o registro, e mascara os internos para quem
--     não lê o interno;
--   public.responder_solucao_incidente e public.cancelar_meu_incidente: o
--     solicitante não tem política de update em tarefas (desvio 1 da spec).
--   privado.cancelar_filhas_abertas: cancela as tarefas filhas abertas de
--     quem pode atender o pai (RF-N15), inclusive as de outro grupo.
--
-- SQLSTATE devolvido (lib/dados/registros.ts traduz):
--   P0002 registro não encontrado ou fora do alcance; 40001 versão
--   desatualizada; 22023 entrada inválida; 23514 regra do banco; 42501
--   permissão (RLS); 23505 vínculo repetido; 23503 referência inexistente.
--
-- R10: aditiva. Só funções novas e uma política nova (tarefas_mudanca_insert,
-- tabela e política no mesmo arquivo da regra que a usa). Idempotente.
-- ---------------------------------------------------------------------

-- CTASK nasce pela RPC criar_tarefa_filha, como a pessoa (mesmo padrão de
-- incidentes_insert): a base acabou de ser aberta por ela.
drop policy if exists tarefas_mudanca_insert on public.tarefas_mudanca;
create policy tarefas_mudanca_insert on public.tarefas_mudanca
  for insert to authenticated
  with check (exists (select 1 from public.tarefas t
                       where t.id = tarefas_mudanca.id and t.aberto_por_id = (select auth.uid())
                         and t.criado_em > now() - interval '1 minute'));

-- Cancelar com motivo (RF-N15): a política tarefas_update decide as linhas.
grant update (motivo_cancelamento_id, observacao_cancelamento) on public.tarefas to authenticated;

-- ---------------------------------------------------------------------
-- Apoio
-- ---------------------------------------------------------------------
-- Correlação da requisição (ADR 0012): a Server Action passa o id e os
-- eventos da transação o carregam (eventos_atividade.id_correlacao).
create or replace function privado.marcar_correlacao(p_id_correlacao uuid) returns void
language sql
volatile
set search_path = ''
as $$
  select set_config('feedsm.id_correlacao', coalesce(p_id_correlacao::text, ''), true);
$$;
revoke execute on function privado.marcar_correlacao(uuid) from public, anon;
grant execute on function privado.marcar_correlacao(uuid) to authenticated;

-- RN-006: o responsável é membro do grupo atribuído.
create or replace function privado.pessoa_no_grupo(p_grupo_id bigint, p_usuario_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
                  where m.grupo_id = p_grupo_id and m.usuario_id = p_usuario_id and p.ativo);
$$;
revoke execute on function privado.pessoa_no_grupo(bigint, uuid) from public, anon;
grant execute on function privado.pessoa_no_grupo(bigint, uuid) to authenticated;

create or replace function privado.estado_cancelado(p_tipo text) returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_tipo in ('incidente', 'item_requisicao', 'problema') then 'cancelado' else 'cancelada' end;
$$;
revoke execute on function privado.estado_cancelado(text) from public, anon;
grant execute on function privado.estado_cancelado(text) to authenticated;

-- Motivo de cancelamento ativo do tipo, para o uso pedido (RN-118).
create or replace function privado.motivo_cancelamento_valido(p_motivo_id bigint, p_tipo text, p_uso text,
                                                               p_observacao text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.motivos_cancelamento m
                  where m.id = p_motivo_id and m.tipo = p_tipo and m.ativo
                    and m.uso in (p_uso, 'ambos')
                    and (not m.exige_texto or nullif(btrim(p_observacao), '') is not null));
$$;
revoke execute on function privado.motivo_cancelamento_valido(bigint, text, text, text) from public, anon;
grant execute on function privado.motivo_cancelamento_valido(bigint, text, text, text) to authenticated;

-- Cancela as tarefas filhas abertas do registro (RF-N15). Só para quem pode
-- atender o pai, ou para o solicitante do INC pelas funções definer.
create or replace function privado.cancelar_filhas_abertas(p_pai_id bigint) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if not privado.pode_atender_tarefa(p_pai_id)
     and not exists (select 1 from public.tarefas t
                      where t.id = p_pai_id and t.tipo = 'incidente' and t.solicitante_id = auth.uid()
                        and t.estado = 'cancelado') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  update public.tarefas f
     set estado = 'cancelada', motivo_espera = null,
         observacao_cancelamento = 'Cancelada com o registro pai'
   where f.pai_id = p_pai_id
     and f.tipo in ('tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca', 'tarefa_catalogo')
     and not privado.estado_terminal(f.tipo, f.estado);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke execute on function privado.cancelar_filhas_abertas(bigint) from public, anon;
grant execute on function privado.cancelar_filhas_abertas(bigint) to authenticated;

-- Dias em resolvido antes de fechar sozinho (RN-165, parâmetro editável).
create or replace function privado.dias_confirmacao_incidente() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select case when (p.valor #>> '{}') ~ '^[0-9]{1,3}$' then (p.valor #>> '{}')::integer end
                     from public.parametros p where p.chave = 'incidente_dias_confirmacao'), 3);
$$;
revoke execute on function privado.dias_confirmacao_incidente() from public, anon;
grant execute on function privado.dias_confirmacao_incidente() to authenticated;

-- ---------------------------------------------------------------------
-- Leitura dos sinais da decisão (RF-N01: quem e guardas)
-- ---------------------------------------------------------------------
-- Nulo se a pessoa não vê o registro (o caso de uso responde 404, RF-083).
-- Sem leitura interna, os sinais internos (grupo, responsável, filhas,
-- vínculos, grave) saem nulos: o solicitante recebe só o que já vê.
create or replace function public.contexto_de_acao(p_tarefa_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  t         record;
  v_interno boolean;
  v_pai     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or p_tarefa_id is null or not privado.pode_ver_tarefa(p_tarefa_id) then
    return null;
  end if;
  select x.* into t from public.tarefas x where x.id = p_tarefa_id;
  v_interno := privado.pode_ler_interno(t.id);
  select p.tipo, p.estado into v_pai from public.tarefas p where p.id = t.pai_id;
  return jsonb_build_object(
    'id', t.id,
    'numero', t.numero,
    'tipo', t.tipo,
    'estado', t.estado,
    'versao', t.versao,
    'motivo_espera', t.motivo_espera,
    'variante', privado.variante_mudanca(t.id),
    'pai_id', t.pai_id,
    'pai_tipo', v_pai.tipo,
    'pai_terminal', case when t.pai_id is null then null else privado.estado_terminal(v_pai.tipo, v_pai.estado) end,
    'lote_demo_id', t.lote_demo_id,
    'categoria_preenchida', t.categoria_id is not null,
    'termino_em', t.fechado_em,
    'eh_solicitante', t.solicitante_id = v_uid,
    'eh_beneficiario', exists (select 1 from public.itens_requisicao i where i.id = t.id and i.beneficiario_id = v_uid),
    'pode_atender', privado.eh_atendente() and privado.pode_atender_tarefa(t.id),
    'coordena', t.grupo_atribuido_id is not null and privado.coordena_grupo(t.grupo_atribuido_id),
    'gestor_de_mudancas', privado.tem_papel('gestor_de_mudancas'),
    'eh_responsavel', t.responsavel_id = v_uid,
    'pode_ler_interno', v_interno,
    'pode_escrever_interno', privado.pode_escrever_interno(t.id),
    'grupo_atribuido_id', case when v_interno then t.grupo_atribuido_id end,
    'responsavel_id', case when v_interno then t.responsavel_id end,
    'filhas_abertas', case when v_interno then (
        select count(*) from public.tarefas f
         where f.pai_id = t.id
           and f.tipo in ('tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca', 'tarefa_catalogo')
           and not privado.estado_terminal(f.tipo, f.estado)) end,
    'incidente_grave', case when v_interno then (select i.incidente_grave from public.incidentes i where i.id = t.id) end,
    'tem_problema_vinculado', case when v_interno then exists (
        select 1 from public.vinculos_tarefas v join public.tarefas d on d.id = v.destino_id
         where v.origem_id = t.id and v.tipo = 'causado_por' and d.tipo = 'problema') end,
    'vinculo_pai_id', case when v_interno then (
        select v.origem_id from public.vinculos_tarefas v where v.destino_id = t.id and v.tipo = 'pai_filho' limit 1) end,
    'tem_filhos_por_vinculo', case when v_interno then exists (
        select 1 from public.vinculos_tarefas v where v.origem_id = t.id and v.tipo = 'pai_filho') end,
    'duplicado_de_id', case when v_interno then (
        select v.destino_id from public.vinculos_tarefas v where v.origem_id = t.id and v.tipo = 'duplicado_de' limit 1) end
  );
end;
$$;
revoke execute on function public.contexto_de_acao(bigint) from public, anon;
grant execute on function public.contexto_de_acao(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Registrar incidente (RF-N07, RF-080)
-- ---------------------------------------------------------------------
-- Sem RETURNING: a política de leitura relê a linha por função, que ainda
-- não a enxerga no mesmo comando. O id vem da sequência da identidade.
create or replace function public.registrar_incidente(
  p_titulo text, p_descricao text, p_solicitante_id uuid, p_impacto text, p_urgencia text, p_grupo_id bigint,
  p_categoria_id bigint default null, p_servico_id bigint default null, p_sistemas_afetados text default null,
  p_responsavel_id uuid default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_responsavel_id is not null and not privado.pessoa_no_grupo(p_grupo_id, p_responsavel_id) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
                              canal_abertura)
  values ('incidente', 'novo', p_titulo, p_descricao, p_impacto, p_urgencia, p_solicitante_id, auth.uid(),
          p_grupo_id, p_responsavel_id, p_categoria_id, p_servico_id, p_sistemas_afetados, 'agente');
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  insert into public.incidentes (id) values (v_id);
  return (select jsonb_build_object('id', t.id, 'numero', t.numero, 'estado', t.estado, 'versao', t.versao)
            from public.tarefas t where t.id = v_id);
end;
$$;
revoke execute on function public.registrar_incidente(text, text, uuid, text, text, bigint, bigint, bigint, text, uuid, uuid)
  from public, anon;
grant execute on function public.registrar_incidente(text, text, uuid, text, text, bigint, bigint, bigint, text, uuid, uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- Mudar estado (RF-N08) com a nota que a transição exige
-- ---------------------------------------------------------------------
create or replace function public.mudar_estado_registro(
  p_tarefa_id bigint, p_versao integer, p_estado text, p_motivo_espera text default null,
  p_nota text default null, p_nota_publica boolean default false, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  update public.tarefas
     set estado = p_estado,
         motivo_espera = case when p_estado = 'em_espera' then p_motivo_espera end
   where id = p_tarefa_id;
  if nullif(btrim(p_nota), '') is not null then
    -- Tarefa filha só tem nota privada (RN-368).
    if p_nota_publica and v.tipo not in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') then
      insert into public.notas_publicas (tarefa_id, corpo) values (p_tarefa_id, p_nota);
    else
      insert into public.notas_privadas (tarefa_id, corpo) values (p_tarefa_id, p_nota);
    end if;
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', p_estado, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.mudar_estado_registro(bigint, integer, text, text, text, boolean, uuid) from public, anon;
grant execute on function public.mudar_estado_registro(bigint, integer, text, text, text, boolean, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Atribuir grupo e responsável (RF-N09, RN-006 a RN-009)
-- ---------------------------------------------------------------------
-- Sem RETURNING: depois de transferir para outro grupo, a pessoa pode deixar
-- de ver o registro (RN-009); `visivel` diz se ainda vê.
create or replace function public.atribuir_registro(
  p_tarefa_id bigint, p_versao integer, p_grupo_id bigint, p_responsavel_id uuid default null,
  p_motivo text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
  v_responsavel uuid := p_responsavel_id;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.grupo_atribuido_id, t.responsavel_id into v
    from public.tarefas t where t.id = p_tarefa_id for update;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if p_grupo_id is null then
    raise exception 'grupo obrigatório' using errcode = '22023';
  end if;
  if v.grupo_atribuido_id is not null and p_grupo_id is distinct from v.grupo_atribuido_id
     and nullif(btrim(p_motivo), '') is null then
    raise exception 'motivo da reatribuição obrigatório' using errcode = '22023';
  end if;
  if v_responsavel is not null and not privado.pessoa_no_grupo(p_grupo_id, v_responsavel) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  if p_grupo_id = v.grupo_atribuido_id and v_responsavel is not distinct from v.responsavel_id then
    raise exception 'nada mudou' using errcode = '22023';
  end if;
  perform set_config('feedsm.motivo_reatribuicao', coalesce(left(btrim(p_motivo), 500), ''), true);
  update public.tarefas set grupo_atribuido_id = p_grupo_id, responsavel_id = v_responsavel where id = p_tarefa_id;
  perform set_config('feedsm.motivo_reatribuicao', '', true);
  return jsonb_build_object('id', p_tarefa_id, 'versao', p_versao + 1, 'visivel', privado.pode_ver_tarefa(p_tarefa_id));
end;
$$;
revoke execute on function public.atribuir_registro(bigint, integer, bigint, uuid, text, uuid) from public, anon;
grant execute on function public.atribuir_registro(bigint, integer, bigint, uuid, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Criar tarefa filha (RF-N10, RF-163)
-- ---------------------------------------------------------------------
create or replace function public.criar_tarefa_filha(
  p_pai_id bigint, p_titulo text, p_descricao text, p_grupo_id bigint, p_responsavel_id uuid default null,
  p_fase text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_pai  record;
  v_tipo text;
  v_id   bigint;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.tipo, t.estado, t.solicitante_id into v_pai from public.tarefas t where t.id = p_pai_id;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  v_tipo := case v_pai.tipo when 'incidente' then 'tarefa_incidente' when 'problema' then 'tarefa_problema'
                            when 'mudanca' then 'tarefa_mudanca' end;
  if v_tipo is null or privado.estado_terminal(v_pai.tipo, v_pai.estado) then
    raise exception 'o registro não aceita tarefa nova' using errcode = '23514';
  end if;
  if v_tipo = 'tarefa_mudanca' and (p_fase is null or p_fase not in ('planejamento', 'implementacao', 'teste', 'revisao')) then
    raise exception 'fase obrigatória' using errcode = '22023';
  end if;
  if p_responsavel_id is not null and not privado.pessoa_no_grupo(p_grupo_id, p_responsavel_id) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  insert into public.tarefas (tipo, pai_id, estado, titulo, descricao, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, responsavel_id, canal_abertura)
  values (v_tipo, p_pai_id, 'aberta', p_titulo, p_descricao, v_pai.solicitante_id, auth.uid(),
          p_grupo_id, p_responsavel_id, 'agente');
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  if v_tipo = 'tarefa_mudanca' then
    insert into public.tarefas_mudanca (id, fase) values (v_id, p_fase);
  end if;
  return jsonb_build_object('id', v_id, 'numero', (select t.numero from public.tarefas t where t.id = v_id),
                            'tipo', v_tipo, 'estado', 'aberta', 'versao', 1);
end;
$$;
revoke execute on function public.criar_tarefa_filha(bigint, text, text, bigint, uuid, text, uuid) from public, anon;
grant execute on function public.criar_tarefa_filha(bigint, text, text, bigint, uuid, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Nota pública e privada (RF-N11, RF-180, RF-181)
-- ---------------------------------------------------------------------
create or replace function public.adicionar_nota(
  p_tarefa_id bigint, p_corpo text, p_privada boolean, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_estado text;
  v_tipo   text;
  v_id     bigint;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.estado, t.tipo into v_estado, v_tipo from public.tarefas t where t.id = p_tarefa_id;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if p_privada then
    insert into public.notas_privadas (tarefa_id, corpo) values (p_tarefa_id, p_corpo) returning id into v_id;
  else
    -- RN-011: registro encerrado não recebe nota pública.
    if privado.estado_terminal(v_tipo, v_estado) then
      raise exception 'registro encerrado' using errcode = '23514';
    end if;
    insert into public.notas_publicas (tarefa_id, corpo) values (p_tarefa_id, p_corpo) returning id into v_id;
  end if;
  return jsonb_build_object('id', v_id, 'tarefa_id', p_tarefa_id, 'privada', p_privada);
end;
$$;
revoke execute on function public.adicionar_nota(bigint, text, boolean, uuid) from public, anon;
grant execute on function public.adicionar_nota(bigint, text, boolean, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Vincular registros (RF-N12): regras no gatilho, alcance na RLS
-- ---------------------------------------------------------------------
create or replace function public.vincular_registros(
  p_origem_id bigint, p_destino_id bigint, p_tipo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (p_origem_id, p_destino_id, p_tipo)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'origem_id', p_origem_id, 'destino_id', p_destino_id, 'tipo', p_tipo);
end;
$$;
revoke execute on function public.vincular_registros(bigint, bigint, text, uuid) from public, anon;
grant execute on function public.vincular_registros(bigint, bigint, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Resolver incidente (RF-N13, RF-085, RN-162)
-- ---------------------------------------------------------------------
create or replace function public.resolver_incidente(
  p_tarefa_id bigint, p_versao integer, p_codigo text, p_solucao text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
  v_dias integer;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'incidente' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if not exists (select 1 from public.codigos_resolucao c
                  where c.codigo = p_codigo and c.tipo = 'incidente' and c.ativo and not c.de_sistema)
     or char_length(btrim(coalesce(p_solucao, ''))) not between 20 and 5000 then
    raise exception 'código ou solução inválidos' using errcode = '22023';
  end if;
  v_dias := privado.dias_confirmacao_incidente();
  update public.incidentes
     set codigo_resolucao = p_codigo, notas_resolucao = btrim(p_solucao), resolvido_por_id = auth.uid(),
         confirmacao_prazo_em = now() + make_interval(days => coalesce(v_dias, 3))
   where id = p_tarefa_id;
  update public.tarefas set estado = 'resolvido', motivo_espera = null where id = p_tarefa_id;
  insert into public.notas_publicas (tarefa_id, corpo) values (p_tarefa_id, 'Solução: ' || btrim(p_solucao));
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'resolvido', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.resolver_incidente(bigint, integer, text, text, uuid) from public, anon;
grant execute on function public.resolver_incidente(bigint, integer, text, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Cancelar (RF-N15, RF-093): atendente
-- ---------------------------------------------------------------------
create or replace function public.cancelar_registro(
  p_tarefa_id bigint, p_versao integer, p_motivo_id bigint, p_observacao text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
  v_estado text;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if not privado.motivo_cancelamento_valido(p_motivo_id, v.tipo, 'agente', p_observacao) then
    raise exception 'motivo de cancelamento inválido' using errcode = '22023';
  end if;
  v_estado := privado.estado_cancelado(v.tipo);
  update public.tarefas
     set estado = v_estado, motivo_espera = null, motivo_cancelamento_id = p_motivo_id,
         observacao_cancelamento = nullif(btrim(p_observacao), '')
   where id = p_tarefa_id;
  if v.tipo in ('incidente', 'problema', 'mudanca') then
    perform privado.cancelar_filhas_abertas(p_tarefa_id);
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.cancelar_registro(bigint, integer, bigint, text, uuid) from public, anon;
grant execute on function public.cancelar_registro(bigint, integer, bigint, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Solicitante: confirmar ou recusar a solução (RF-N14, RN-165, RN-166)
-- ---------------------------------------------------------------------
-- security definer (desvio 1): confere aqui o que a RLS conferiria.
create or replace function public.responder_solucao_incidente(
  p_tarefa_id bigint, p_versao integer, p_resolvido boolean, p_motivo text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado, t.solicitante_id into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'incidente' or v.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(p_tarefa_id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_tarefa_id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado <> 'resolvido' then
    raise exception 'o incidente não está resolvido' using errcode = '23514';
  end if;
  if p_resolvido then
    update public.tarefas set estado = 'fechado' where id = p_tarefa_id;
  else
    if char_length(btrim(coalesce(p_motivo, ''))) not between 1 and 20000 then
      raise exception 'motivo obrigatório' using errcode = '22023';
    end if;
    update public.tarefas set estado = 'em_atendimento' where id = p_tarefa_id;
    insert into public.notas_publicas (tarefa_id, autor_id, corpo) values (p_tarefa_id, v_uid, btrim(p_motivo));
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', case when p_resolvido then 'fechado' else 'em_atendimento' end,
                            'versao', p_versao + 1);
end;
$$;
revoke execute on function public.responder_solucao_incidente(bigint, integer, boolean, text, uuid) from public, anon;
grant execute on function public.responder_solucao_incidente(bigint, integer, boolean, text, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Solicitante: cancelar o próprio incidente antes de resolvido (RN-161)
-- ---------------------------------------------------------------------
create or replace function public.cancelar_meu_incidente(
  p_tarefa_id bigint, p_versao integer, p_motivo_id bigint, p_observacao text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado, t.solicitante_id into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'incidente' or v.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(p_tarefa_id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(p_tarefa_id)) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then
    raise exception 'o incidente não pode mais ser cancelado' using errcode = '23514';
  end if;
  if not privado.motivo_cancelamento_valido(p_motivo_id, 'incidente', 'solicitante', p_observacao) then
    raise exception 'motivo de cancelamento inválido' using errcode = '22023';
  end if;
  update public.tarefas
     set estado = 'cancelado', motivo_espera = null, motivo_cancelamento_id = p_motivo_id,
         observacao_cancelamento = nullif(btrim(p_observacao), '')
   where id = p_tarefa_id;
  perform privado.cancelar_filhas_abertas(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'cancelado', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.cancelar_meu_incidente(bigint, integer, bigint, text, uuid) from public, anon;
grant execute on function public.cancelar_meu_incidente(bigint, integer, bigint, text, uuid) to authenticated;
