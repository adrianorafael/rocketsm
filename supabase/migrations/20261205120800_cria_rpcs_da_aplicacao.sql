-- ---------------------------------------------------------------------
-- 20261205120800_cria_rpcs_da_aplicacao.sql
-- RPCs chamadas pela aplicação, inclusive public.saude() (SD-087, REV-027).
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seção 26, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 26. RPCs da aplicação (visao-de-arquitetura.md SD-022 e 5.1;
--     observabilidade-e-operacao.md SD-087)
-- ---------------------------------------------------------------------
-- Ficam depois da seção 24 para os grants valerem. Nomes provisórios das
-- RPCs vêm do system design.

-- Verificação de saúde para /api/saude (SD-087): só três booleanos, sem
-- versão, nome de tabela ou contagem. Executável por anon; a rota aplica o
-- limite de taxa por IP. "Fila atrasada" = item de fila_envios ou
-- entregas_webhook com a tentativa vencida há mais de 15 minutos; "SLA em
-- dia" = execução ok de 'sla' ou 'tique' terminada nos últimos 5 minutos.
-- REV-027: para anon e para quem não é administrador nem auditor, só
-- banco_ok; fila_ok e sla_ok voltam nulos, para não dizer a um anônimo
-- quando o despachante ou o SLA estão parados. O detalhe fica no painel
-- técnico (SD-084), lido com sessão de administrador.
create or replace function public.saude()
returns table (banco_ok boolean, fila_ok boolean, sla_ok boolean)
language sql stable
security definer
set search_path = ''
as $$
  with quem as (select (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
                        and privado.mfa_satisfeito() as detalhe)
  select true,
    case when quem.detalhe then
      not exists (select 1 from public.fila_envios f
                   where f.estado in ('pendente', 'falhou', 'enviando')
                     and f.proxima_tentativa_em < now() - interval '15 minutes')
      and not exists (select 1 from public.entregas_webhook e
                       where e.estado in ('pendente', 'falhou', 'enviando')
                         and e.proxima_tentativa_em < now() - interval '15 minutes')
    end,
    case when quem.detalhe then
      exists (select 1 from public.execucoes_job j
               where j.nome in ('sla', 'tique') and j.resultado in ('ok', 'parcial')
                 and j.fim_em > now() - interval '5 minutes')
    end
  from quem;
$$;
revoke execute on function public.saude() from public;
grant execute on function public.saude() to anon, authenticated;

-- Submissão do carrinho (visao-de-arquitetura.md 5.1, RN de catálogo e
-- carrinho, RN-400 a RN-405): numa transação só, a REQ, um RITM por linha do
-- carrinho (cada linha tem um beneficiário), as aprovações do primeiro nível,
-- as tarefas iniciais do modelo quando não há aprovação, os relógios de SLA
-- (pelos gatilhos da seção 13.1) e os eventos de atividade (outbox). Um RITM
-- sem REQ nunca existe.
-- security definer, e não invoker como propõe o system design: com invoker,
-- o solicitante precisaria de insert direto em aprovacoes, em SCTASK e em
-- grupos_sensiveis_tarefa, que politicas-rls.md não abre. A função confere
-- por conta própria quem chama (auth.uid(), ativo, dono do carrinho) e o
-- direito de pedir cada item (publicado, no portal do carrinho, e
-- acessos_item_catalogo.pode_solicitar pelos grupos da pessoa).
-- Respostas sensíveis não passam por aqui: o servidor cifra e grava em
-- respostas_sensiveis depois (RN-625). Condição de etapa do modelo
-- (etapas_modelo_tarefas.condicao) e os níveis seguintes de aprovação ficam
-- com a função de avanço do workflow (a especificar).
create or replace function public.submeter_carrinho(p_carrinho_id bigint, p_titulo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_carrinho  record;
  v_linha     record;
  v_etapa     record;
  v_regra     record;
  v_qtd       integer;
  v_req_id    bigint;
  v_req_num   text;
  v_ritm_id   bigint;
  v_ritm_num  text;
  v_task_id   bigint;
  v_nivel     record;
  v_aprovadores uuid[];
  v_aprovador uuid;
  v_original  uuid;
  v_excluidos uuid[];
  v_obs       text;
  v_min_ordem smallint;
  v_sensivel  boolean;
  v_itens     jsonb := '[]'::jsonb;
begin
  -- security definer não passa pela política restritiva de MFA: confere aqui.
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select c.* into v_carrinho from public.carrinhos c
   where c.id = p_carrinho_id and c.usuario_id = v_uid
   for update;
  if not found then
    raise exception 'carrinho não encontrado' using errcode = 'P0002';
  end if;
  select count(*) into v_qtd from public.itens_carrinho ic where ic.carrinho_id = p_carrinho_id;
  if v_qtd = 0 then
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
                    left join public.perfis b on b.id = ic.beneficiario_id
                   where ic.carrinho_id = p_carrinho_id
                     and (i.lote_demo_id is null or (ic.beneficiario_id is not null and b.lote_demo_id is null)))) then
    raise exception 'pedido fora do lote de demonstração' using errcode = '42501';
  end if;

  -- Direito de pedir cada linha, antes de criar qualquer coisa.
  for v_linha in
    select ic.*, i.publicado, i.nome, vf.item_catalogo_id as item_da_versao
      from public.itens_carrinho ic
      join public.itens_catalogo i on i.id = ic.item_catalogo_id
      join public.versoes_formulario vf on vf.id = ic.versao_formulario_id
     where ic.carrinho_id = p_carrinho_id
  loop
    if not v_linha.publicado
       or v_linha.item_da_versao <> v_linha.item_catalogo_id
       or not exists (select 1 from public.itens_catalogo_portais ip
                       where ip.item_catalogo_id = v_linha.item_catalogo_id and ip.portal_id = v_carrinho.portal_id)
       or ( exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = v_linha.item_catalogo_id)
            and not exists (select 1 from public.acessos_item_catalogo a
                             where a.item_catalogo_id = v_linha.item_catalogo_id and a.pode_solicitar
                               and a.grupo_id = any (privado.meus_grupos())) )
    then
      raise exception 'item não disponível para solicitação' using errcode = '42501';
    end if;
    if not exists (select 1 from public.perfis p
                    where p.id = v_linha.beneficiario_id and p.ativo and p.anonimizado_em is null) then
      raise exception 'beneficiário inválido' using errcode = '22023';
    end if;
  end loop;

  -- REV-026: a REQ não é sensível (os RITM é que são); com item sensível no
  -- carrinho, o título livre do solicitante é ignorado e vale o padrão.
  select coalesce(bool_or(i.sensivel), false) into v_sensivel
    from public.itens_carrinho ic join public.itens_catalogo i on i.id = ic.item_catalogo_id
   where ic.carrinho_id = p_carrinho_id;
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, canal_abertura, portal_id)
  values ('requisicao', 'aberta',
          left(coalesce(case when not v_sensivel then nullif(btrim(p_titulo), '') end, 'Pedido com ' || v_qtd || ' ' ||
               case when v_qtd = 1 then 'item' else 'itens' end), 200),
          v_uid, v_uid, 'portal', v_carrinho.portal_id)
  returning id, numero into v_req_id, v_req_num;
  insert into public.requisicoes (id) values (v_req_id);
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
  values (v_req_id, v_uid, 'criado', 'publica', 'Pedido ' || v_req_num || ' enviado');

  for v_linha in
    select ic.*, i.nome, i.grupo_padrao_id, i.sensivel, i.grupo_restrito_id, i.modelo_tarefas_id,
           i.aprovador_substituto_id
      from public.itens_carrinho ic
      join public.itens_catalogo i on i.id = ic.item_catalogo_id
     where ic.carrinho_id = p_carrinho_id
     order by ic.id
  loop
    -- Nasce em aguardando_aprovacao e só passa a 'aberto' depois da extensão,
    -- para o gatilho de SLA achar a definição específica do item.
    insert into public.tarefas (tipo, pai_id, estado, titulo, prioridade, solicitante_id, aberto_por_id,
                                grupo_atribuido_id, canal_abertura, portal_id, sensivel, grupo_restrito_id)
    values ('item_requisicao', v_req_id, 'aguardando_aprovacao', left(v_linha.nome, 200), 'P3', v_uid, v_uid,
            v_linha.grupo_padrao_id, 'portal', v_carrinho.portal_id, v_linha.sensivel, v_linha.grupo_restrito_id)
    returning id, numero into v_ritm_id, v_ritm_num;
    insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id,
                                         quantidade, respostas)
    values (v_ritm_id, v_linha.item_catalogo_id, v_linha.versao_formulario_id, v_linha.beneficiario_id,
            v_linha.quantidade, v_linha.respostas);
    insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
    select v_ritm_id, g.grupo_id from public.grupos_acesso_sensivel g
     where g.item_catalogo_id = v_linha.item_catalogo_id
    on conflict do nothing;
    insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
    values (v_ritm_id, v_uid, 'criado', 'publica', 'Item ' || v_ritm_num || ' criado no pedido ' || v_req_num);

    select n.* into v_nivel from public.niveis_aprovacao n
     where n.item_catalogo_id = v_linha.item_catalogo_id and n.ativo
     order by n.nivel limit 1;
    if found then
      -- Primeiro nível (RN-401): uma APR por aprovador resolvido. Solicitante
      -- e beneficiário nunca aprovam (RN-415, RN-416, REV-002): saem do grupo
      -- e, em regra de pessoa, a APR vai pela sequência de substituição.
      v_aprovadores := '{}';
      v_excluidos := array[v_uid, v_linha.beneficiario_id];
      for v_regra in select r.* from public.regras_aprovacao r where r.nivel_id = v_nivel.id order by r.id loop
        for v_original in
          select distinct x from (
            select v_regra.pessoa_id as x where v_regra.tipo_aprovador = 'pessoa_fixa'
            union all
            select m.usuario_id from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
             where v_regra.tipo_aprovador = 'grupo' and m.grupo_id = v_regra.grupo_id and p.ativo
            union all
            select p.gestor_id from public.perfis p
             where v_regra.tipo_aprovador = 'gestor_beneficiario' and p.id = v_linha.beneficiario_id
            union all
            select p.gestor_id from public.perfis p
             where v_regra.tipo_aprovador = 'gestor_solicitante' and p.id = v_uid
            union all
            select s.dono_id from public.servicos s
             where v_regra.tipo_aprovador = 'dono_servico' and s.id = v_regra.servico_id
          ) y where x is not null
        loop
          v_aprovador := v_original;
          v_obs := null;
          if v_original = any (v_excluidos) then
            if v_regra.tipo_aprovador = 'grupo' then
              continue;  -- RN-416: só sai da lista; grupo vazio cai na substituição abaixo
            end if;
            v_aprovador := privado.substituto_aprovacao(v_original, v_linha.item_catalogo_id,
                                                        v_excluidos || v_aprovadores);
            v_obs := case when v_original = v_uid then 'Aprovador original é o solicitante'
                          else 'Aprovador original é o beneficiário' end;
            if v_aprovador is null then
              raise exception 'item sem aprovador fora do pedido: %', v_linha.nome using errcode = '22023';
            end if;
          end if;
          if v_aprovador = any (v_aprovadores) then
            continue;
          end if;
          v_aprovadores := v_aprovadores || v_aprovador;
          insert into public.aprovacoes (tarefa_id, aprovador_id, grupo_aprovacao_id, regra_aprovacao_id,
                                         tipo_aprovador, nivel, modo, prazo_em, observacao, exige_justificativa)
          values (v_ritm_id, v_aprovador, case when v_regra.tipo_aprovador = 'grupo' then v_regra.grupo_id end,
                  v_regra.id, v_regra.tipo_aprovador, v_nivel.nivel, v_nivel.modo,
                  now() + make_interval(hours => v_nivel.prazo_horas), v_obs, v_nivel.exige_justificativa);
        end loop;
      end loop;
      if cardinality(v_aprovadores) = 0 then
        v_aprovador := privado.substituto_aprovacao(null, v_linha.item_catalogo_id, v_excluidos);
        if v_aprovador is null then
          raise exception 'item sem aprovador resolvido: %', v_linha.nome using errcode = '22023';
        end if;
        insert into public.aprovacoes (tarefa_id, aprovador_id, tipo_aprovador, nivel, modo, prazo_em, observacao,
                                       exige_justificativa)
        values (v_ritm_id, v_aprovador, 'pessoa_fixa', v_nivel.nivel, v_nivel.modo,
                now() + make_interval(hours => v_nivel.prazo_horas), 'Aprovador substituto do item',
                v_nivel.exige_justificativa);
      end if;
      insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
      values (v_ritm_id, v_uid, 'aprovacao_solicitada', 'publica', 'Aprovação solicitada para ' || v_ritm_num);
    else
      update public.tarefas set estado = 'aberto' where id = v_ritm_id;
      -- Tarefas iniciais do modelo: a menor ordem nasce aberta, as demais
      -- pendentes (RN-329: pendente não conta SLA).
      select min(e.ordem) into v_min_ordem from public.etapas_modelo_tarefas e
       where e.modelo_id = v_linha.modelo_tarefas_id;
      for v_etapa in
        select e.* from public.etapas_modelo_tarefas e
         where e.modelo_id = v_linha.modelo_tarefas_id order by e.ordem, e.id
      loop
        insert into public.tarefas (tipo, pai_id, estado, titulo, descricao, prioridade, solicitante_id,
                                    aberto_por_id, grupo_atribuido_id, canal_abertura, portal_id,
                                    sensivel, grupo_restrito_id)
        values ('tarefa_catalogo', v_ritm_id, case when v_etapa.ordem = v_min_ordem then 'aberta' else 'pendente' end,
                v_etapa.titulo, v_etapa.descricao, 'P3', v_uid, v_uid, v_etapa.grupo_id, 'portal',
                v_carrinho.portal_id, v_linha.sensivel, v_linha.grupo_restrito_id)
        returning id into v_task_id;
        insert into public.tarefas_catalogo (id, etapa_modelo_id, ordem) values (v_task_id, v_etapa.id, v_etapa.ordem);
        insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
        select v_task_id, g.grupo_id from public.grupos_sensiveis_tarefa g where g.tarefa_id = v_ritm_id
        on conflict do nothing;
      end loop;
    end if;
    v_itens := v_itens || to_jsonb(v_ritm_num);
  end loop;

  delete from public.itens_carrinho where carrinho_id = p_carrinho_id;
  return jsonb_build_object('requisicao', v_req_num, 'itens', v_itens);
end;
$$;
revoke execute on function public.submeter_carrinho(bigint, text) from public, anon;
grant execute on function public.submeter_carrinho(bigint, text) to authenticated;

-- Ações pelo Slack em nome do usuário vinculado (SD-022, RN-590 a RN-593).
-- ESBOÇO A PROVAR na prova de conceito da Fase 2, com ADR própria. A rota
-- confere a assinatura do Slack, resolve (workspace, usuário Slack) para o
-- usuário FeedSM e chama estas funções pelo papel feedsm_integracao com a
-- origem do tipo 'chat'. Para reaplicar as MESMAS regras de RLS sem duplicar
-- funções auxiliares, a função troca, só dentro da transação, os claims lidos
-- por auth.uid() pelos do usuário vinculado e devolve os anteriores no fim.
-- A provar: que auth.uid() do Supabase lê request.jwt.claim.sub e
-- request.jwt.claims (as duas são gravadas); que nenhum outro caminho confia
-- nesses claims dentro da transação. MFA (política restritiva da seção 5.1 de
-- politicas-rls.md) não se aplica ao chat; por isso aprovação com
-- justificativa obrigatória e de mudança emergencial não é aceita aqui
-- (RN-591), e rejeitar só pelo app.
-- REV-009: o usuário vem do par (workspace, usuário Slack) da interação
-- assinada, conferido contra a instalação ligada à origem de chat; nunca de
-- um id passado pelo chamador. Assinaturas antigas removidas.
drop function if exists public.assumir_pelo_chat(bigint, uuid);
drop function if exists public.decidir_aprovacao_pelo_chat(bigint, uuid, text);
drop function if exists privado.chat_preparar(uuid);

create or replace function privado.chat_preparar(p_workspace text, p_slack_user_id text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior text := coalesce(current_setting('request.jwt.claims', true), '');
  v_usuario  uuid;
begin
  if privado.origem_atual() is null
     or not exists (select 1 from public.origens_integracao o
                     where o.id = privado.origem_atual() and o.tipo = 'chat' and 'chat:acoes' = any (o.escopos))
     or not exists (select 1 from public.instalacoes_slack s
                     where s.origem_id = privado.origem_atual() and s.id_workspace = p_workspace and s.ativa) then
    raise exception 'origem não autorizada' using errcode = '42501';
  end if;
  select ie.usuario_id into v_usuario from public.identidades_externas ie
   where ie.provedor = 'slack' and ie.id_workspace = p_workspace and ie.id_externo = p_slack_user_id;
  if v_usuario is null then
    raise exception 'usuário sem vínculo com o Slack' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims',
                     json_build_object('sub', v_usuario, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_usuario::text, true);
  perform set_config('feedsm.canal', 'slack', true);
  if not privado.usuario_ativo() then
    raise exception 'usuário inativo' using errcode = '42501';
  end if;
  return v_anterior;
end;
$$;
revoke execute on function privado.chat_preparar(text, text) from public, anon, authenticated;

create or replace function privado.chat_encerrar(p_anterior text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('request.jwt.claims', coalesce(p_anterior, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('feedsm.canal', '', true);
end;
$$;
revoke execute on function privado.chat_encerrar(text) from public, anon, authenticated;

create or replace function public.assumir_pelo_chat(p_tarefa_id bigint, p_workspace text, p_slack_user_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior text;
  v_uid      uuid;
  v_t        record;
begin
  v_anterior := privado.chat_preparar(p_workspace, p_slack_user_id);
  v_uid := auth.uid();
  if not privado.eh_atendente() or not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'sem permissão para assumir' using errcode = '42501';
  end if;
  select t.id, t.numero, t.tipo, t.estado, t.responsavel_id into v_t
    from public.tarefas t where t.id = p_tarefa_id for update;
  if privado.estado_para_sla(v_t.tipo, v_t.estado) then
    raise exception 'registro encerrado' using errcode = 'P0001';
  end if;
  -- RN-592: repetição e corrida respondem sem alterar.
  if v_t.responsavel_id = v_uid then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_responsavel', 'numero', v_t.numero);
  elsif v_t.responsavel_id is not null then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_assumido', 'numero', v_t.numero, 'responsavel_id', v_t.responsavel_id);
  end if;
  update public.tarefas
     set responsavel_id = v_uid,
         estado = case when estado in ('novo', 'aberto', 'aberta') then 'em_atendimento' else estado end
   where id = p_tarefa_id;
  perform privado.chat_encerrar(v_anterior);
  return jsonb_build_object('resultado', 'assumido', 'numero', v_t.numero);
end;
$$;
revoke execute on function public.assumir_pelo_chat(bigint, text, text) from public, anon, authenticated;
grant execute on function public.assumir_pelo_chat(bigint, text, text) to feedsm_integracao;

create or replace function public.decidir_aprovacao_pelo_chat(p_aprovacao_id bigint, p_workspace text,
                                                              p_slack_user_id text, p_decisao text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior  text;
  v_uid       uuid;
  v_a         record;
begin
  v_anterior := privado.chat_preparar(p_workspace, p_slack_user_id);
  v_uid := auth.uid();
  if p_decisao <> 'aprovada' then
    raise exception 'pelo chat só se aprova; rejeição exige comentário no app' using errcode = '22023';
  end if;
  select a.*, t.tipo as tipo_tarefa into v_a
    from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
   where a.id = p_aprovacao_id
     and ( a.aprovador_id = v_uid
        or exists (select 1 from public.delegacoes d
                    where d.delegado_id = v_uid and d.delegante_id = a.aprovador_id
                      and now() between d.inicio_em and d.fim_em) )
   for update of a;
  if not found then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  if v_a.estado <> 'pendente' then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_decidida', 'numero', v_a.numero, 'estado', v_a.estado,
                              'decidido_em', v_a.decidido_em);
  end if;
  if exists (select 1 from public.aprovacoes b
              where b.tarefa_id = v_a.tarefa_id and b.conjunto = v_a.conjunto
                and b.nivel < v_a.nivel and b.estado = 'pendente') then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415, RN-420 (REV-002): nem o decisor nem o titular podem ser
  -- solicitante ou beneficiário do registro.
  if privado.envolvido_no_registro(v_a.tarefa_id, v_uid)
     or privado.envolvido_no_registro(v_a.tarefa_id, v_a.aprovador_id)
     -- REV-029: perfil do lote em instalação mista só decide APR do lote.
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_a.tarefa_id)) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-426, RN-591: exige justificativa ou mudança emergencial, só pelo app.
  if v_a.exige_justificativa then
    raise exception 'aprovação que exige justificativa só pelo app' using errcode = '42501';
  end if;
  if v_a.tipo_tarefa = 'mudanca'
     and exists (select 1 from public.mudancas m where m.id = v_a.tarefa_id and m.tipo_mudanca = 'emergencial') then
    raise exception 'aprovação de mudança emergencial só pelo app' using errcode = '42501';
  end if;
  update public.aprovacoes
     set estado = 'aprovada', decidido_em = now(), canal_decisao = 'slack',
         delegado_de_id = case when v_a.aprovador_id <> v_uid then v_a.aprovador_id end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
  perform privado.chat_encerrar(v_anterior);
  return jsonb_build_object('resultado', 'aprovada', 'numero', v_a.numero);
end;
$$;
revoke execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) to feedsm_integracao;
