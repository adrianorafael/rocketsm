-- ---------------------------------------------------------------------
-- 20261212100300_completa_anonimizacao.sql
-- Spec 0012 (RF-V16, PEND-064): a anonimização (spec 0008) passa a limpar
-- departamento_id, localizacao_id e sessoes_encerradas_em do perfil (spec
-- 0011), apagar os pedidos de conta da pessoa (pelo id e pelo e-mail
-- anterior) e as trocas de e-mail pendentes, e tirá-la da gestão de
-- departamentos. Recriada com a mesma assinatura e o corpo de
-- 20261208100200 mais esses passos. Migração própria para a Prova 14: sem
-- ela, o convite guarda o nome e o e-mail de quem foi anonimizado.
--
-- R10: mesma assinatura e a mesma resposta, com três chaves a mais em
-- `removidos`. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.anonimizar_titular(
  p_titular uuid, p_agora timestamptz, p_origem text, p_pedido bigint default null, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v          record;
  v_bloqueio jsonb;
  v_pseudo   text;
  v_removidos jsonb := '{}'::jsonb;
  n          bigint;
begin
  select p.id, p.nome, p.email, p.foto_caminho, p.anonimizado_em into v from public.perfis p where p.id = p_titular for update;
  if not found then
    return jsonb_build_object('estado', 'nao_encontrado');
  end if;
  if v.anonimizado_em is not null then
    return jsonb_build_object('estado', 'ja_anonimizado', 'pseudonimo', v.nome);
  end if;
  select jsonb_agg(x.numero order by x.numero) into v_bloqueio
    from (select t.numero from public.tarefas t where t.responsavel_id = p_titular and t.fechado_em is null
          union
          select a.numero from public.aprovacoes a where a.aprovador_id = p_titular and a.estado = 'pendente') x;
  if v_bloqueio is not null then
    return jsonb_build_object('estado', 'bloqueado', 'registros', v_bloqueio);
  end if;

  v_pseudo := privado.pseudonimo(p_titular);
  -- anonimizado_em na mesma instrução: a linha da trilha já sai redigida.
  update public.perfis
     set nome = v_pseudo, email = 'anonimizado+' || p_titular::text || '@feedsm.invalid',
         telefone = null, cargo = null, departamento = null, localidade = null, gestor_id = null,
         nome_exibicao = null, foto_caminho = null, fuso = null, vip = false, ativo = false,
         -- Spec 0012 (PEND-064): os ids de estrutura e o corte de sessões.
         departamento_id = null, localizacao_id = null, sessoes_encerradas_em = null,
         desativado_em = coalesce(desativado_em, p_agora), anonimizado_em = p_agora
   where id = p_titular;

  delete from public.papeis_usuario where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('papeis', n);
  delete from public.membros_grupo where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('grupos', n);
  delete from public.identidades_externas where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('identidades_externas', n);
  delete from public.visoes_salvas where dono_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('visoes_salvas', n);
  delete from public.itens_carrinho where beneficiario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('linhas_de_carrinho', n);
  delete from public.carrinhos where usuario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('carrinhos', n);
  -- RN-612: as delegações vigentes e futuras; as passadas ficam como histórico.
  delete from public.delegacoes where (delegante_id = p_titular or delegado_id = p_titular) and fim_em > p_agora;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('delegacoes', n);
  delete from public.respostas_sensiveis rs
   using public.itens_requisicao ir
   where rs.item_requisicao_id = ir.id and ir.beneficiario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('respostas_sensiveis', n);
  -- Spec 0012 (PEND-064): os pedidos de conta da pessoa (pelo id e pelo
  -- e-mail anterior), as trocas de e-mail pendentes e a gestão de
  -- departamento.
  delete from public.convites_usuario
   where usuario_id = p_titular or lower(email) = lower(v.email);
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('convites', n);
  delete from public.pendencias_contas where usuario_id = p_titular and tipo = 'trocar_email';
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('trocas_de_email', n);
  update public.departamentos set gestor_id = null where gestor_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('gestao_de_departamentos', n);
  delete from public.notificacoes_app where destinatario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('notificacoes', n);
  delete from public.fila_envios where destinatario_id = p_titular;
  get diagnostics n = row_count; v_removidos := v_removidos || jsonb_build_object('envios', n);

  -- Fora da transação: a conta no Auth (e-mail, banimento, fatores,
  -- sessões) e a foto. Ficam na fila até o adaptador concluir.
  insert into public.pendencias_lgpd_externas (tipo, bucket, alvo)
  values ('auth_anonimizar', null, p_titular::text)
  on conflict do nothing;
  if v.foto_caminho is not null then
    insert into public.pendencias_lgpd_externas (tipo, bucket, alvo)
    values ('storage_remover', null, v.foto_caminho)
    on conflict do nothing;
  end if;

  perform privado.registrar_acao_lgpd('lgpd.anonimizar_titular', 'perfis', p_titular::text,
    jsonb_build_object('pseudonimo', v_pseudo, 'origem', p_origem, 'pedido_id', p_pedido,
                       'motivo', nullif(btrim(p_motivo), ''), 'removidos', v_removidos));
  return jsonb_build_object('estado', 'anonimizado', 'pseudonimo', v_pseudo, 'removidos', v_removidos);
end;
$$;
revoke execute on function privado.anonimizar_titular(uuid, timestamptz, text, bigint, text) from public, anon, authenticated;
