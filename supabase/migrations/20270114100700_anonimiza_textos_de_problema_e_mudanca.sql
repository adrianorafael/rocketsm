-- FeedSM: a anonimização de registro limpa também os textos que as specs
-- 0009, 0026 e 0027 acrescentaram ao problema e à mudança depois da 0008, e o
-- autor do escalonamento da spec 0024 (PEND-529). Antes, o registro anonimizado
-- ficava com a solução definitiva, as justificativas, as lições e a revisão
-- pós-implementação escritas por pessoas, e com quem escalou e quem revisou.
-- Ficam o que sustenta indicadores: tipo, risco, resultado, método e origem.
--
-- Cópia inteira de privado.anonimizar_registro de 20261208100200, com a mesma
-- assinatura e o mesmo formato da resposta (R10); muda só o bloco das tabelas
-- de extensão. Coluna nova de texto livre numa extensão de registro entra
-- aqui no mesmo commit.

create or replace function privado.anonimizar_registro(p_tarefa bigint, p_agora timestamptz) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := '{}'::jsonb;
  n bigint;
begin
  perform 1 from public.tarefas t where t.id = p_tarefa for update;
  if not privado.registro_pode_anonimizar(p_tarefa) then
    return null;
  end if;
  -- Primeiro a marca: a partir daqui a trilha do registro sai redigida.
  update public.tarefas set anonimizado_em = p_agora where id = p_tarefa;

  -- Storage depois, pela pendência: o caminho fica guardado até a remoção.
  insert into public.pendencias_lgpd_externas (tipo, bucket, alvo)
  select 'storage_remover', 'anexos', a.caminho from public.anexos a where a.tarefa_id = p_tarefa
  on conflict do nothing;
  delete from public.anexos where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('anexos', n);
  delete from public.notas_publicas where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('notas_publicas', n);
  delete from public.notas_privadas where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('notas_privadas', n);
  delete from public.respostas_sensiveis where item_requisicao_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('respostas_sensiveis', n);
  delete from public.mensagens_email where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('mensagens_email', n);

  -- Ligações anuláveis ficam nulas (não há perfil técnico sem linha em
  -- auth.users, divergência 10); beneficiário e aprovador seguem até a
  -- anonimização da própria pessoa.
  update public.tarefas
     set titulo = 'Registro anonimizado', descricao = null, sistemas_afetados = null,
         observacao_cancelamento = null,
         motivo_ajuste_prioridade = case when prioridade_ajustada then 'Registro anonimizado' end,
         solicitante_id = null, aberto_por_id = null, responsavel_id = null
   where id = p_tarefa;
  update public.incidentes set notas_resolucao = null, resolvido_por_id = null, chave_correlacao = null
   where id = p_tarefa;
  update public.problemas
     set causa_raiz = null, solucao_contorno = null,
         solucao_definitiva = null, justificativa_sem_mudanca = null, justificativa_fechamento = null -- textos novos do problema
   where id = p_tarefa;
  update public.mudancas
     set justificativa = null, plano_implementacao = null, plano_reversao = null, plano_teste = null,
         justificativa_sem_teste = null, justificativa_risco = null, justificativa_emergencia = null,
         justificativa_conflito = null, justificativa_fora_do_prazo = null, justificativa_inicio = null,
         aviso_congelamento = null, excecao_congelamento = null, motivo_reversao = null, licoes = null,
         revisao_pos_implementacao = null, revisado_por_id = null, excecao_congelamento_por_id = null -- textos novos da mudanca
   where id = p_tarefa;
  update public.escalonamentos set autor_id = null where tarefa_id = p_tarefa and autor_id is not null; -- autor do escalonamento
  update public.requisicoes set comentario = null where id = p_tarefa and comentario is not null;
  update public.itens_requisicao set respostas = '{}'::jsonb where id = p_tarefa and respostas <> '{}'::jsonb;
  update public.aprovacoes set comentario = null, observacao = null
   where tarefa_id = p_tarefa and (comentario is not null or observacao is not null);

  delete from public.participantes_tarefa where tarefa_id = p_tarefa;
  -- Por último: leva também o evento "atribuido" que a troca de responsável
  -- acabou de gerar, que assim nunca é despachado.
  delete from public.eventos_atividade where tarefa_id = p_tarefa;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos', n);
  return c;
end;
$$;
revoke execute on function privado.anonimizar_registro(bigint, timestamptz) from public, anon, authenticated;
