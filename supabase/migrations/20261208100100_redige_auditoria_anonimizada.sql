-- ---------------------------------------------------------------------
-- 20261208100100_redige_auditoria_anonimizada.sql
-- Spec 0008 (RF-L11, ADR 0033 proposta): a trilha não muda, mas não copia o
-- que a anonimização apaga.
--
-- privado.registrar_auditoria, recriada com a mesma assinatura e o mesmo
-- contrato, ganha a redação: linha de registro anonimizado (a própria
-- tarefas, as extensões, notas, anexos e aprovações, achadas pelo
-- tarefa_id como antes) e de perfil anonimizado grava só as chaves das
-- colunas alteradas, com acao 'lgpd.redigido' e sem antes. O sinal é
-- anonimizado_em, que só as funções de privado gravam (sem grant para
-- authenticated): ninguém liga a redação para esconder uma alteração comum.
-- Também passa a dar a chave natural das duas tabelas novas sem id.
--
-- Migração própria para a Prova 10 (qa/banco/provar-regressao.sh): sem ela,
-- a anonimização copia o nome para a trilha e as verificações de redação
-- falham.
--
-- R10: recria a função com a mesma assinatura; nenhum gatilho muda.
-- Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.registrar_auditoria() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes   jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_depois  jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_linha   jsonb := coalesce(v_depois, v_antes);
  v_omitir  text[] := coalesce(tg_argv::text[], '{}') || array['busca', 'atualizado_em'];
  v_origem  bigint := nullif(current_setting('feedsm.origem_id', true), '')::bigint;
  v_tipo    text;
  v_tarefa  bigint;
  v_lote    uuid;
  v_sensivel boolean;
  v_registro text;
  v_canal   text;
  v_anon    boolean := false;
  v_colunas jsonb;
begin
  v_tipo := case when v_origem is not null then 'integracao'
                 when auth.uid() is null then 'sistema' else 'usuario' end;
  v_antes  := v_antes - v_omitir;
  v_depois := v_depois - v_omitir;
  if tg_op = 'UPDATE' and v_antes = v_depois then
    return null;
  end if;
  v_tarefa := case when tg_table_name = 'tarefas' then (v_linha ->> 'id')::bigint
                   when tg_table_name = 'vinculos_tarefas' then (v_linha ->> 'origem_id')::bigint
                   else (v_linha ->> 'tarefa_id')::bigint end;
  if tg_table_name in ('requisicoes', 'itens_requisicao', 'tarefas_catalogo', 'incidentes',
                       'problemas', 'mudancas', 'tarefas_mudanca') then
    v_tarefa := (v_linha ->> 'id')::bigint;
  end if;
  select t.sensivel, t.lote_demo_id, t.anonimizado_em is not null into v_sensivel, v_lote, v_anon
    from public.tarefas t where t.id = v_tarefa;
  -- Spec 0008 (RF-L11): linha de registro anonimizado, ou de perfil
  -- anonimizado, não copia para a trilha o que a anonimização apaga.
  if tg_table_name = 'perfis' and v_linha ->> 'anonimizado_em' is not null then
    v_anon := true;
  end if;
  v_anon := coalesce(v_anon, false);
  -- Anexo interno: nome e caminho só para quem lê o interno; a linha fica
  -- restrita como as de registro sensível (o administrador não lê, REV-022).
  if tg_table_name = 'anexos' and v_linha ->> 'visibilidade' = 'interna' then
    v_sensivel := true;
  end if;
  v_lote := coalesce((v_linha ->> 'lote_demo_id')::uuid, v_lote,
                     nullif(current_setting('feedsm.lote_demo_id', true), '')::uuid);
  -- Chave do registro auditado: id, ou a chave natural das tabelas sem id.
  v_registro := coalesce(v_linha ->> 'id',
                         case tg_table_name
                           when 'membros_grupo' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'usuario_id')
                           when 'acessos_grupo_tipo' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'tipo')
                           when 'limites_wip' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'tipo') || ':' || (v_linha ->> 'estado')
                           when 'configuracoes_kanban_grupo' then v_linha ->> 'grupo_id'
                           when 'matriz_prioridade' then (v_linha ->> 'impacto') || ':' || (v_linha ->> 'urgencia')
                           when 'papeis_usuario' then (v_linha ->> 'usuario_id') || ':' || (v_linha ->> 'papel')
                           when 'grupos_origem_integracao' then (v_linha ->> 'origem_id') || ':' || (v_linha ->> 'grupo_id')
                           when 'parametros' then v_linha ->> 'chave'
                           when 'finalidades_tratamento' then v_linha ->> 'codigo'
                           when 'politicas_retencao' then v_linha ->> 'categoria'
                         end, '?');
  v_canal := nullif(btrim(current_setting('feedsm.canal', true)), '');
  if v_canal is not null and v_canal not in ('app', 'api', 'webhook', 'email', 'slack', 'teams', 'sistema') then
    v_canal := null;
  end if;
  -- Redação: só as chaves das colunas alteradas (ou de todas, na inclusão e
  -- na exclusão), sem os valores. A linha antiga da trilha não muda.
  if v_anon then
    select coalesce(jsonb_agg(k order by k), '[]'::jsonb) into v_colunas
      from (select k from jsonb_object_keys(coalesce(v_depois, v_antes)) k
             where tg_op <> 'UPDATE' or (v_antes -> k) is distinct from (v_depois -> k)) x;
    v_antes := null;
    v_depois := jsonb_build_object('lgpd', 'redigido', 'colunas', v_colunas);
  end if;
  insert into public.auditoria (ator_id, ator_tipo, origem_integracao_id, tabela, registro_id, tarefa_id,
                                operacao, acao, antes, depois, sensivel, lote_demo_id, canal, id_correlacao)
  values (auth.uid(), v_tipo, v_origem, tg_table_name, v_registro, v_tarefa,
          tg_op, case when v_anon then 'lgpd.redigido' end, v_antes, v_depois, coalesce(v_sensivel, false), v_lote, v_canal,
          privado.id_correlacao_atual());
  return null;
end;
$$;
revoke execute on function privado.registrar_auditoria() from public, anon, authenticated;
