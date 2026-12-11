-- =====================================================================
-- Spec 0017, correção R0017-04 (docs/09-seguranca/revisao-spec-0017.md):
-- dois avisos da administração deixam de contar no limite de 20 e-mails
-- por hora (premissa proposta no relatório da correção):
-- - o aviso de segurança da conta, "Papéis de administração alterados"
--   (RN-517), passa a sair como conta.seguranca, isento em
--   privado.email_conta_no_limite: o alerta que detecta abuso de conta não
--   espera o resumo da hora;
-- - a "Nova aprovação" do repasse (aprovador desativado, spec 0012) passa a
--   sair como aprovacao.repassada, que o prefixo aprovacao.* já isenta
--   (RF-Z02, RN-463).
--
-- Migração própria para a Prova 25 (qa/banco/provar-regressao.sh): sem
-- ela, os dois avisos saem como conta.aviso e contam, e falham exatamente
-- as LIM15.
--
-- Nenhuma assinatura muda (R10). privado.avisar_pessoas_com_tipo é nova
-- (um quarto parâmetro com padrão na função antiga criaria uma sobrecarga
-- ambígua); privado.avisar_pessoas passa a chamá-la com conta.aviso.
-- Cópias inteiras, cada uma com a mudança marcada "R0017-04":
-- privado.email_conta_no_limite (20261217100100), privado.avisar_pessoas
-- (20261216100200), public.definir_papeis_usuario (20261211100100) e
-- privado.repassar_aprovacoes (20261212100100). Nenhuma delas é sabotada
-- ou removida por uma prova anterior.
-- =====================================================================

-- Cópia de 20261217100100 (R0017-04: conta.seguranca isento).
create or replace function privado.email_conta_no_limite(p_tipo_evento text, p_tarefa bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not (
    -- R0017-04: conta.seguranca (RN-517) também não conta.
    coalesce(p_tipo_evento, '') in ('notificacao.resumo', 'notificacao.teste', 'conta.seguranca')
    or coalesce(p_tipo_evento, '') like 'aprovacao.%'
    or coalesce(p_tipo_evento, '') like '%.aprovacao\_solicitada'
    or coalesce(p_tipo_evento, '') like '%.aprovacao\_decidida'
    or (p_tarefa is not null and exists (select 1 from public.incidentes i where i.id = p_tarefa and i.incidente_grave)));
$$;
revoke execute on function privado.email_conta_no_limite(text, bigint) from public, anon, authenticated;

-- Cópia de privado.avisar_pessoas de 20261216100200 com o tipo do e-mail
-- como parâmetro (R0017-04).
create or replace function privado.avisar_pessoas_com_tipo(p_destinatarios uuid[], p_titulo text, p_texto text, p_tipo text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notificacoes_app (destinatario_id, titulo, texto)
  select distinct d, left(p_titulo, 200), left(p_texto, 1000)
    from unnest(coalesce(p_destinatarios, '{}')) d
    join public.perfis p on p.id = d and p.ativo and p.anonimizado_em is null;
  perform privado.enfileirar_aviso_por_email(p_destinatarios, p_titulo, p_texto, coalesce(p_tipo, 'conta.aviso'));
end;
$$;
revoke execute on function privado.avisar_pessoas_com_tipo(uuid[], text, text, text) from public, anon, authenticated;

-- O aviso comum continua conta.aviso.
create or replace function privado.avisar_pessoas(p_destinatarios uuid[], p_titulo text, p_texto text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform privado.avisar_pessoas_com_tipo(p_destinatarios, p_titulo, p_texto, 'conta.aviso');
end;
$$;
revoke execute on function privado.avisar_pessoas(uuid[], text, text) from public, anon, authenticated;

-- Cópia de 20261211100100 (R0017-04: o aviso sai como conta.seguranca).
create or replace function public.definir_papeis_usuario(
  p_usuario uuid, p_papeis text[], p_confirmacao boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v_novos text[] := privado.papeis_validos(p_papeis);
  v_atuais text[];
  v_admin_mudou boolean;
  v_nome text;
  v_cortou boolean := false;
begin
  perform privado.perfil_para_gravar(p_usuario);
  select coalesce(array_agg(pu.papel order by pu.papel), '{}') into v_atuais
    from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante';
  if exists (select 1 from unnest(v_novos) n where n in ('administrador', 'auditor') and not n = any (v_atuais))
     and not coalesce(p_confirmacao, false) then
    raise exception 'confirmação ausente' using errcode = '22023';
  end if;
  delete from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante' and not pu.papel = any (v_novos);
  insert into public.papeis_usuario (usuario_id, papel, concedido_por)
  select p_usuario, n, v_uid from unnest(v_novos) n
  on conflict (usuario_id, papel) do nothing;
  v_admin_mudou := ('administrador' = any (v_atuais)) <> ('administrador' = any (v_novos));
  if v_admin_mudou and p_usuario <> v_uid then
    perform privado.cortar_sessoes(p_usuario);
    v_cortou := true;
  end if;
  if v_admin_mudou or (('auditor' = any (v_atuais)) <> ('auditor' = any (v_novos))) then
    select p.nome into v_nome from public.perfis p where p.id = p_usuario;
    -- R0017-04: aviso de segurança da conta (RN-517), fora do limite por hora.
    perform privado.avisar_pessoas_com_tipo(
      array(select pu.usuario_id from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
             where pu.papel = 'administrador' and p.ativo and pu.usuario_id <> v_uid),
      'Papéis de administração alterados',
      format('Os papéis de %s agora são: %s.', v_nome,
             coalesce(nullif(array_to_string(v_novos, ', '), ''), 'solicitante')),
      'conta.seguranca');
  end if;
  return jsonb_build_object('id', p_usuario, 'papeis', to_jsonb(v_novos), 'sessoes_encerradas', v_cortou);
end;
$$;

-- Cópia de 20261212100100 (R0017-04: "Nova aprovação" sai como aprovacao.repassada).
create or replace function privado.repassar_aprovacoes(p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  a            record;
  v_excluidos  uuid[];
  v_sub        uuid;
  v_novo       bigint;
  v_numero     text;
  v_repassadas integer := 0;
  v_sem        integer := 0;
  v_coord      uuid[];
begin
  for a in
    select x.*, t.tipo as tipo_tarefa, t.numero as numero_tarefa, t.solicitante_id, ir.beneficiario_id, ir.item_catalogo_id
      from public.aprovacoes x
      join public.tarefas t on t.id = x.tarefa_id
      left join public.itens_requisicao ir on ir.id = x.tarefa_id
     where x.aprovador_id = p_usuario and x.estado = 'pendente'
     order by x.id
     for update of x
  loop
    v_excluidos := array_remove(array[p_usuario, a.solicitante_id, a.beneficiario_id], null)
      || coalesce((select array_agg(o.aprovador_id) from public.aprovacoes o
                    where o.tarefa_id = a.tarefa_id and o.conjunto = a.conjunto and o.nivel = a.nivel
                      and o.id <> a.id and o.estado in ('pendente', 'aprovada')), '{}');
    -- RN-511: o delegado vigente primeiro.
    select d.delegado_id into v_sub
      from public.delegacoes d join public.perfis p on p.id = d.delegado_id and p.ativo and p.anonimizado_em is null
     where d.delegante_id = p_usuario and privado.delegacao_cobre(d.delegado_id, p_usuario, a.id)
       and not (d.delegado_id = any (v_excluidos))
     order by d.inicio_em, d.id limit 1;
    -- RN-415: gestor, substituto do item, coordenador do grupo padrão.
    if v_sub is null then
      v_sub := privado.substituto_aprovacao(p_usuario, a.item_catalogo_id, v_excluidos);
    end if;
    -- Mudança: os gestores de mudança (spec 0009).
    if v_sub is null and a.tipo_tarefa = 'mudanca' then
      select pu.usuario_id into v_sub
        from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id and p.ativo and p.anonimizado_em is null
       where pu.papel = 'gestor_de_mudancas' and not (pu.usuario_id = any (v_excluidos))
       order by pu.usuario_id limit 1;
    end if;

    if v_sub is null then
      v_sem := v_sem + 1;
      perform privado.avisar_pessoas(
        (select array_agg(pu.usuario_id) from public.papeis_usuario pu where pu.papel = 'administrador'),
        'Aprovação sem substituto',
        a.numero || ' de ' || a.numero_tarefa || ' ficou com uma pessoa desativada e não há substituto. Escolha quem decide.');
      continue;
    end if;

    update public.aprovacoes
       set estado = 'cancelada', decidido_em = now(), observacao = 'Aprovador desativado'
     where id = a.id;
    insert into public.aprovacoes (tarefa_id, aprovador_id, grupo_aprovacao_id, regra_aprovacao_id, tipo_aprovador,
                                   conjunto, nivel, modo, prazo_em, observacao, exige_justificativa, lote_demo_id)
    values (a.tarefa_id, v_sub, a.grupo_aprovacao_id, a.regra_aprovacao_id, a.tipo_aprovador, a.conjunto, a.nivel,
            a.modo, now() + greatest(coalesce(a.prazo_em - a.criado_em, interval '48 hours'), interval '1 hour'),
            'Aprovador original desativado', a.exige_justificativa, a.lote_demo_id)
    returning id, numero into v_novo, v_numero;
    v_repassadas := v_repassadas + 1;

    select array_agg(m.usuario_id) into v_coord
      from public.membros_grupo m where m.grupo_id = a.grupo_aprovacao_id and m.eh_coordenador;
    -- R0017-04: a aprovação repassada é aprovação (RF-Z02), fora do limite por hora.
    perform privado.avisar_pessoas_com_tipo(array[v_sub], 'Nova aprovação',
      v_numero || ' de ' || a.numero_tarefa || ' chegou a você porque o aprovador anterior foi desativado.',
      'aprovacao.repassada');
    perform privado.avisar_pessoas(v_coord, 'Aprovação repassada',
      a.numero || ' de ' || a.numero_tarefa || ' foi repassada como ' || v_numero || ' porque o aprovador foi desativado.');
  end loop;
  return jsonb_build_object('aprovacoes_repassadas', v_repassadas, 'aprovacoes_sem_substituto', v_sem);
end;
$$;
revoke execute on function privado.repassar_aprovacoes(uuid) from public, anon, authenticated;
