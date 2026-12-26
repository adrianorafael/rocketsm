-- Spec 0028, entrega C (E6): o repasse na desativação de quem aprova não
-- devolve a aprovação a quem abriu o pedido em nome. Cópia inteira de
-- privado.repassar_aprovacoes da 20261231100350, mesma assinatura e mesmas
-- chaves. Compatível com o código anterior (R10).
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
    select x.*, t.tipo as tipo_tarefa, t.numero as numero_tarefa, t.solicitante_id, t.aberto_por_id, t.sensivel, ir.beneficiario_id, ir.item_catalogo_id
      from public.aprovacoes x
      join public.tarefas t on t.id = x.tarefa_id
      left join public.itens_requisicao ir on ir.id = x.tarefa_id
     where x.aprovador_id = p_usuario and x.estado = 'pendente'
     order by x.id
     for update of x
  loop
    v_excluidos := array_remove(array[p_usuario, a.solicitante_id, a.beneficiario_id,
        case when a.tipo_tarefa = 'item_requisicao' and a.aberto_por_id <> a.solicitante_id then a.aberto_por_id end], null)
      || coalesce((select array_agg(o.aprovador_id) from public.aprovacoes o
                    where o.tarefa_id = a.tarefa_id and o.conjunto = a.conjunto and o.nivel = a.nivel
                      and o.id <> a.id and o.estado in ('pendente', 'aprovada')), '{}');
    -- RN-511: o delegado vigente primeiro. Registro sensível nunca passa pela
    -- delegação (RN-030, PEND-555): segue para o substituto.
    v_sub := null;
    if not a.sensivel then
      select d.delegado_id into v_sub
        from public.delegacoes d join public.perfis p on p.id = d.delegado_id and p.ativo and p.anonimizado_em is null
       where d.delegante_id = p_usuario and privado.delegacao_cobre(d.delegado_id, p_usuario, a.id)
         and not (d.delegado_id = any (v_excluidos))
       order by d.inicio_em, d.id limit 1;
    end if;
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
