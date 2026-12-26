-- Spec 0030, fase A (RF-CP13, RF-CP14; seção 6.4): o despacho respeita a
-- preferência de e-mail da pessoa. A preferência só tira um canal que a regra
-- ligou: o app continua sempre, e o que não se desliga (aprovação pedida e os
-- avisos do próprio pedido ao solicitante) continua indo.
--
-- Cópia de privado.reservar_eventos de 20261217100100 com um bloco a mais,
-- depois do RN-580; o formato da resposta não muda (R10).

-- Os avisos do próprio pedido que o solicitante não desliga: a abertura (por
-- outra pessoa; o autor já não recebe) e a conclusão.
create or replace function privado.aviso_do_proprio_pedido(p_tipo text, p_evento text, p_dados jsonb) returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(
    p_evento = 'criado'
    or (p_evento = 'estado_alterado' and case p_tipo
          when 'incidente' then p_dados ->> 'para' = 'resolvido'
          when 'item_requisicao' then p_dados ->> 'para' in ('concluido', 'nao_concluido')
          when 'requisicao' then p_dados ->> 'para' = 'concluida'
          else false end), false)
$$;
revoke execute on function privado.aviso_do_proprio_pedido(text, text, jsonb) from public, anon, authenticated, service_role;

create or replace function privado.reservar_eventos(p_lote integer default 100, p_tarefa_id bigint default null)
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e          record;
  t          record;
  v_sla      boolean;
  v_canais_sla text[];
  v_dest     jsonb;
  v_supr     integer;
  d          record;
  v_interno  boolean;
  v_canais   text[];
begin
  for e in
    select ea.* from public.eventos_atividade ea
     where ea.despachado_em is null and (p_tarefa_id is null or ea.tarefa_id = p_tarefa_id)
     order by ea.id
     limit greatest(least(p_lote, 500), 1)
     for update skip locked
  loop
    select x.id, x.numero, x.titulo, x.tipo, x.prioridade, x.sensivel, x.estado, x.solicitante_id,
           x.responsavel_id, x.grupo_atribuido_id, x.servico_id, x.lote_demo_id
      into t from public.tarefas x where x.id = e.tarefa_id;
    v_sla := e.tipo_evento in ('sla_alerta', 'sla_violado');
    v_interno := e.visibilidade = 'interna';
    -- spec 0017: só as regras que casam com o registro.
    select coalesce(array_agg(distinct c), '{app,email}') into v_canais_sla
      from public.regras_notificacao rn, unnest(rn.canais) c
     where rn.ativo and rn.evento = e.tipo_evento and (rn.tipo_registro is null or rn.tipo_registro = t.tipo)
       and privado.regra_casa(rn.condicoes, t.id);
    v_dest := '[]'::jsonb;
    v_supr := 0;
    for d in
      with casadas as (
        select rn.* from public.regras_notificacao rn
         where rn.ativo and rn.evento = e.tipo_evento
           and (rn.tipo_registro is null or rn.tipo_registro = t.tipo)
           and privado.regra_casa(rn.condicoes, t.id)
      ), papeis as (
        select x.papel, v_canais_sla as canais
          from jsonb_array_elements_text(coalesce(e.dados -> 'notificar', '[]'::jsonb)) as x (papel)
         where v_sla
        union all
        select x.papel, rn.canais
          from casadas rn, unnest(rn.destinatarios) as x (papel)
         where not v_sla
      ), coordenadores as (
        select m.usuario_id from public.membros_grupo m
         join public.perfis p on p.id = m.usuario_id
         where m.grupo_id = t.grupo_atribuido_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null
           and p.lote_demo_id is not distinct from t.lote_demo_id
      ), alvo as (
        select t.solicitante_id as uid, pa.canais, false as admin from papeis pa where pa.papel = 'solicitante'
        union all
        select t.responsavel_id, pa.canais, false from papeis pa where pa.papel = 'responsavel'
        union all
        select pt.usuario_id, pa.canais, false from papeis pa
          join public.participantes_tarefa pt on pt.tarefa_id = t.id and pt.papel = pa.papel
         where pa.papel in ('beneficiario', 'observador', 'aprovador')
        union all
        select m.usuario_id, pa.canais, false from papeis pa
          join public.membros_grupo m on m.grupo_id = t.grupo_atribuido_id
         where pa.papel = 'grupo_atribuido'
        union all
        select c.usuario_id, pa.canais, false from papeis pa, coordenadores c where pa.papel = 'coordenador'
        union all
        -- RN-326: grupo sem coordenador ativo, avisa os administradores.
        select pu.usuario_id, pa.canais, true from papeis pa
          join public.papeis_usuario pu on pu.papel = 'administrador'
         where pa.papel = 'coordenador' and not exists (select 1 from coordenadores)
        -- spec 0017 (RN-471): destinatários extras das regras que casam.
        union all
        select x.uid, rn.canais, false from casadas rn, unnest(rn.pessoas) as x (uid)
        union all
        select m.usuario_id, rn.canais, false from casadas rn
          join public.membros_grupo m on m.grupo_id = any (rn.grupos_destino)
        union all
        select s.dono_id, rn.canais, false from casadas rn
          join public.servicos s on s.id = t.servico_id
         where rn.dono_servico
      )
      select a.uid, p.nome, p.email, bool_and(a.admin) as so_admin,
             array(select distinct c from unnest(array_agg(a.canais)) c order by c) as canais,
             (p.id is not null and p.ativo and p.anonimizado_em is null
               and p.lote_demo_id is not distinct from t.lote_demo_id) as perfil_ok
        from alvo a left join public.perfis p on p.id = a.uid
       where a.uid is not null and a.uid is distinct from e.ator_id   -- RN-599: o autor não recebe
       group by a.uid, p.id, p.nome, p.email, p.ativo, p.anonimizado_em, p.lote_demo_id
    loop
      if not d.perfil_ok
         or not privado.destinatario_pode(d.uid, t.id, v_interno and not d.so_admin) then
        v_supr := v_supr + 1;
        continue;
      end if;
      v_canais := d.canais;
      -- RN-580: aviso de nota privada nunca por e-mail.
      if e.tipo_evento = 'nota_privada' then
        v_canais := array_remove(v_canais, 'email');
      end if;
      -- spec 0030: a pessoa desligou o e-mail deste evento.
      if exists (select 1 from privado.preferencias_notificacao n where n.usuario_id = d.uid and n.evento = e.tipo_evento and n.canal = 'email')
         and not (d.uid is not distinct from t.solicitante_id and privado.aviso_do_proprio_pedido(t.tipo, e.tipo_evento, e.dados)) then -- preferencia
        v_canais := array_remove(v_canais, 'email');
      end if;
      if cardinality(v_canais) = 0 then
        continue;
      end if;
      v_dest := v_dest || jsonb_build_array(jsonb_build_object(
        'perfil_id', d.uid, 'nome', d.nome, 'email', d.email, 'canais', to_jsonb(v_canais)));
    end loop;
    return next jsonb_build_object(
      'evento', jsonb_build_object('id', e.id, 'id_evento', e.id_evento, 'tarefa_id', e.tarefa_id,
                                   'tipo_evento', e.tipo_evento, 'visibilidade', e.visibilidade,
                                   'resumo', e.resumo, 'dados', e.dados, 'ator_id', e.ator_id,
                                   'criado_em', e.criado_em),
      'registro', jsonb_build_object('id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'tipo', t.tipo,
                                     'prioridade', t.prioridade, 'sensivel', t.sensivel, 'estado', t.estado),
      'destinatarios', v_dest,
      'suprimidos', v_supr);
  end loop;
end;
$$;
revoke execute on function privado.reservar_eventos(integer, bigint) from public, anon, authenticated;
