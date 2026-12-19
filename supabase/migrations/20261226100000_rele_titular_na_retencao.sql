-- ---------------------------------------------------------------------
-- 20261226100000_rele_titular_na_retencao.sql
-- PEND-361 (spec 0021, emenda da PEND-358, nota da revisão da 0.21.3;
-- R0213-01).
--
-- privado.executar_retencao lia os perfis desativados há mais que o prazo
-- sem trava e chamava privado.anonimizar_titular para cada um. A
-- anonimização trava a linha, mas não relê `ativo` nem `desativado_em`: um
-- administrador que reativou a conta entre a leitura e a trava via a conta
-- anonimizada (perda irreversível), e, com a conta de administrador, o
-- gatilho do último administrador abortava a execução inteira (55P03 com a
-- trava dos administradores ocupada, 23514 quando ela sustentava a
-- contagem).
--
-- Cópia inteira de 20261212100200 (a última; nenhuma prova a remove), com
-- duas mudanças só no bloco dos titulares:
-- 1. antes de anonimizar, o perfil é relido com `for update` pela mesma
--    condição da lista (inativo, não anonimizado, desativado antes do
--    corte, fora de lote de demonstração); fora dela, sai da execução sem
--    contar. A linha da releitura é de forma fixa (a Prova 102 a troca).
-- 2. cada titular roda num bloco `begin ... exception when others`: a falha
--    de um volta só o dele, conta em `titulares_adiados`, entra na lista
--    nova `titulares_com_falha` (os sqlstates, sem id) e na trilha
--    (`retencao.titular_falhou`, só o id e o sqlstate). A Prova 103 troca
--    a linha do `exception`.
-- privado.anonimizar_titular não se recria (a Prova 14 remove a migração
-- dela): a releitura fica no chamador. A retenção continua sem a trava dos
-- administradores: o titular relido está inativo, e o gatilho só conta o
-- administrador que estava valendo.
-- R10: mesma assinatura e grants; a chave nova da resposta é uma lista, que
-- `itensDe` e `somarContagens` (0.21.3) não somam. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.executar_retencao(
  p_agora timestamptz, p_lote integer default 500, p_limite_registros integer default 100,
  p_limite_titulares integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lote      integer := least(greatest(coalesce(p_lote, 500), 1), 5000);
  v_lim_reg   integer := least(greatest(coalesce(p_limite_registros, 100), 0), 1000);
  v_lim_tit   integer := least(greatest(coalesce(p_limite_titulares, 50), 0), 500);
  c           jsonb := '{}'::jsonb;
  v_corte     timestamptz;
  v_corte2    timestamptz;
  n           bigint;
  v_restantes bigint := 0;
  v_feitos    integer;
  v_adiados   integer;
  r           record;
  v_res       jsonb;
  v_partes    jsonb;
  v_falhas    jsonb := '[]'::jsonb;
begin
  -- Exclusões em lote. Cada bloco: apaga até v_lote e soma o que sobrou.
  v_corte := privado.corte_retencao('eventos_atividade', p_agora);
  delete from public.eventos_atividade e
   using (select x.id from public.eventos_atividade x
           where x.criado_em < v_corte and x.despachado_em is not null order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos_atividade', n);
  v_restantes := v_restantes + (select count(*) from public.eventos_atividade x
                                 where x.criado_em < v_corte and x.despachado_em is not null);

  v_corte := privado.corte_retencao('notificacoes', p_agora);
  delete from public.notificacoes_app e
   using (select x.id from public.notificacoes_app x where x.criado_em < v_corte order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('notificacoes_app', n);
  v_restantes := v_restantes + (select count(*) from public.notificacoes_app x where x.criado_em < v_corte);
  delete from public.fila_envios e
   using (select x.id from public.fila_envios x
           where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('fila_envios', n);
  v_restantes := v_restantes + (select count(*) from public.fila_envios x
                                 where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou'));

  v_corte := privado.corte_retencao('integracoes', p_agora);
  delete from public.eventos_recebidos e
   using (select x.id from public.eventos_recebidos x where x.visto_em < v_corte order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos_recebidos', n);
  v_restantes := v_restantes + (select count(*) from public.eventos_recebidos x where x.visto_em < v_corte);
  delete from public.entregas_webhook e
   using (select x.id from public.entregas_webhook x
           where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('entregas_webhook', n);
  v_restantes := v_restantes + (select count(*) from public.entregas_webhook x
                                 where x.criado_em < v_corte and x.estado not in ('pendente', 'enviando', 'falhou'));

  v_corte := privado.corte_retencao('entregas_recebidas', p_agora);
  delete from public.entregas_recebidas e
   using (select x.id from public.entregas_recebidas x
           where x.recebida_em < v_corte and x.estado in ('processada', 'erro', 'descartada') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('entregas_recebidas', n);
  v_restantes := v_restantes + (select count(*) from public.entregas_recebidas x
                                 where x.recebida_em < v_corte and x.estado in ('processada', 'erro', 'descartada'));

  v_corte := privado.corte_retencao('eventos_limite', p_agora);
  delete from public.eventos_limite e
   using (select x.id from public.eventos_limite x where x.criado_em < v_corte order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('eventos_limite', n);
  v_restantes := v_restantes + (select count(*) from public.eventos_limite x where x.criado_em < v_corte);

  v_corte := privado.corte_retencao('lembretes_enviados', p_agora);
  delete from public.lembretes_enviados e
   using (select x.chave from public.lembretes_enviados x where x.enviado_em < v_corte order by x.chave limit v_lote) a
   where e.chave = a.chave;
  get diagnostics n = row_count; c := c || jsonb_build_object('lembretes_enviados', n);
  v_restantes := v_restantes + (select count(*) from public.lembretes_enviados x where x.enviado_em < v_corte);

  v_corte := privado.corte_retencao('execucoes_job', p_agora);
  delete from public.execucoes_job e
   using (select x.id from public.execucoes_job x
           where x.inicio_em < v_corte and x.resultado <> 'em_execucao' order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('execucoes_job', n);
  v_restantes := v_restantes + (select count(*) from public.execucoes_job x
                                 where x.inicio_em < v_corte and x.resultado <> 'em_execucao');

  v_corte := privado.corte_retencao('solicitacoes_titular', p_agora);
  delete from public.solicitacoes_titular e
   using (select x.id from public.solicitacoes_titular x
           where x.atendida_em < v_corte and x.estado in ('atendida', 'negada') order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('solicitacoes_titular', n);
  v_restantes := v_restantes + (select count(*) from public.solicitacoes_titular x
                                 where x.atendida_em < v_corte and x.estado in ('atendida', 'negada'));

  -- Spec 0012 (PEND-063): pedido de conta encerrado há mais que o prazo.
  -- Encerrado: cancelado; enviado com a senha já definida; ou da pessoa
  -- anonimizada ou desativada. Pendente, falho e enviado à espera da senha
  -- ficam (ainda podem ser reenviados).
  v_corte := privado.corte_retencao('convites_encerrados', p_agora);
  delete from public.convites_usuario e
   using (select x.id from public.convites_usuario x
           where x.atualizado_em < v_corte and privado.convite_encerrado(x.id) order by x.id limit v_lote) a
   where e.id = a.id;
  get diagnostics n = row_count; c := c || jsonb_build_object('convites_usuario', n);
  v_restantes := v_restantes + (select count(*) from public.convites_usuario x
                                 where x.atualizado_em < v_corte and privado.convite_encerrado(x.id));

  -- Registros vencidos (RN-615). A janela de leitura é maior que o limite
  -- para o registro adiado não travar os que vêm depois dele.
  v_corte := privado.corte_retencao('registros_fechados', p_agora);
  v_feitos := 0; v_adiados := 0;
  for r in select t.id from public.tarefas t
            where t.fechado_em < v_corte and t.anonimizado_em is null
            order by t.fechado_em, t.id limit v_lim_reg * 5 loop
    exit when v_feitos >= v_lim_reg;
    v_res := privado.anonimizar_registro(r.id, p_agora);
    if v_res is null then v_adiados := v_adiados + 1; else v_feitos := v_feitos + 1; end if;
  end loop;
  c := c || jsonb_build_object('registros_anonimizados', v_feitos, 'registros_adiados', v_adiados);
  v_restantes := v_restantes + greatest((select count(*) from public.tarefas t
                                          where t.fechado_em < v_corte and t.anonimizado_em is null) - v_adiados, 0);

  -- Perfis desativados há mais que o prazo, sem registro aberto ligado (RN-616).
  -- PEND-361 (R0213-01): a lista acima é lida sem trava. Cada titular é
  -- relido sob trava da linha antes de anonimizar: quem foi reativado (ou
  -- anonimizado, ou desativado de novo) depois da leitura sai da execução.
  -- Cada titular roda num bloco próprio: a falha de um (a trava da linha
  -- que não veio no lock_timeout, o gatilho do último administrador) volta
  -- só o que foi dele, conta como adiado e fica na trilha, e a execução
  -- segue. query_canceled (statement_timeout) não é pego.
  v_corte := privado.corte_retencao('perfis_inativos', p_agora);
  v_feitos := 0; v_adiados := 0;
  for r in select p.id from public.perfis p
            where not p.ativo and p.anonimizado_em is null and p.desativado_em < v_corte and p.lote_demo_id is null
            order by p.desativado_em, p.id limit v_lim_tit * 5 loop
    exit when v_feitos >= v_lim_tit;
    if exists (select 1 from public.tarefas t
                where t.fechado_em is null and (t.solicitante_id = r.id or t.responsavel_id = r.id))
       or exists (select 1 from public.itens_requisicao ir join public.tarefas t on t.id = ir.id
                   where ir.beneficiario_id = r.id and t.fechado_em is null) then
      v_adiados := v_adiados + 1;
      continue;
    end if;
    begin
      perform 1 from public.perfis p where p.id = r.id and not p.ativo and p.anonimizado_em is null and p.desativado_em < v_corte and p.lote_demo_id is null for update;
      -- Fora da condição agora: não está mais na conta de `restantes`.
      if found then
        v_res := privado.anonimizar_titular(r.id, p_agora, 'retencao');
        if v_res ->> 'estado' = 'anonimizado' then v_feitos := v_feitos + 1; else v_adiados := v_adiados + 1; end if;
      end if;
    exception when others then
      v_adiados := v_adiados + 1;
      v_falhas := v_falhas || to_jsonb(sqlstate);
      perform privado.registrar_acao_lgpd('retencao.titular_falhou', 'perfis', r.id::text,
                                          jsonb_build_object('erro', sqlstate));
    end;
  end loop;
  c := c || jsonb_build_object('titulares_anonimizados', v_feitos, 'titulares_adiados', v_adiados,
                               'titulares_com_falha', v_falhas);
  v_restantes := v_restantes + greatest((select count(*) from public.perfis p
                                          where not p.ativo and p.anonimizado_em is null and p.desativado_em < v_corte
                                            and p.lote_demo_id is null) - v_adiados, 0);

  -- Só sinalizar (RN-618): partição anual inteira vencida e a contagem de
  -- acessos_dado_pessoal, que não é particionada e não aceita delete.
  v_corte := privado.corte_retencao('auditoria', p_agora);
  select coalesce(jsonb_agg(x.relname order by x.relname), '[]'::jsonb) into v_partes
    from (select c2.relname, pg_get_expr(c2.relpartbound, c2.oid) as limite
            from pg_catalog.pg_inherits i join pg_catalog.pg_class c2 on c2.oid = i.inhrelid
           where i.inhparent = 'public.auditoria'::regclass) x
   where x.limite like 'FOR VALUES FROM%'
     and substring(x.limite from 'TO \(''([^'']+)''\)')::timestamptz <= v_corte;
  v_corte2 := privado.corte_retencao('acessos_dado_pessoal', p_agora);
  c := c || jsonb_build_object('auditoria_particoes_vencidas', v_partes,
                               'acessos_dado_pessoal_vencidos',
                               (select count(*) from public.acessos_dado_pessoal a where a.acessado_em < v_corte2));
  c := c || jsonb_build_object('restantes', v_restantes);

  perform privado.registrar_acao_lgpd('retencao.executar', 'politicas_retencao', 'retencao', c);
  return c;
end;
$$;
revoke execute on function privado.executar_retencao(timestamptz, integer, integer, integer) from public, anon, authenticated;
