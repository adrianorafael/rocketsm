-- =====================================================================
-- Spec 0017, correção R0017-11 (docs/09-seguranca/revisao-spec-0017.md,
-- seção 6.3; PEND-188): o reenvio decide se a mensagem é interna por todos
-- os eventos que ela leva, não só pelo da linha.
--
-- O despacho agrupa no mesmo e-mail os eventos seguintes do registro
-- (privado.gravar_despacho, 20261206120000): o id_evento da linha é o do
-- primeiro, e detalhes.eventos lista todos, como texto. Antes, um primeiro
-- evento público com um interno agrupado no corpo saía de novo para quem
-- perdeu o acesso interno depois do despacho. Agora, se o evento da linha
-- ou qualquer um de detalhes.eventos for interno, a conferência de hoje
-- (privado.destinatario_pode) pede o acesso interno; sem ele, a linha vira
-- suprimida (destinatario_inativo) e a resposta é {"reenviado": false}.
-- detalhes.eventos que não seja lista (linha forjada pelo dono) vale como
-- lista vazia; elemento que não seja um id de evento não casa com nenhum.
--
-- Cópia inteira de 20261217100900 com a mudança marcada "R0017-11"; mesma
-- assinatura e mesmas chaves na resposta (R10). Migração própria para a
-- Prova 29 (qa/banco/provar-regressao.sh): sem ela, falha exatamente a
-- LIM13e. A Prova 22 remove as duas (esta recria a função de 100900).
-- =====================================================================
create or replace function public.reenviar_envio(p_id bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  f public.fila_envios;
  p public.perfis;
  v_pode boolean := true;
  v_interno boolean;
  v_motivo text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into f from public.fila_envios x where x.id = p_id for update;
  if not found then
    raise exception 'envio não encontrado' using errcode = 'P0002';
  end if;
  if f.estado not in ('falhou', 'dead_letter') then
    raise exception 'envio não reenviável' using errcode = '22023';
  end if;
  -- R0017-02: o destinatário ainda pode receber?
  if f.destinatario_id is not null then
    select * into p from public.perfis x where x.id = f.destinatario_id;
    v_pode := found and p.ativo and p.anonimizado_em is null
              and p.lote_demo_id is not distinct from f.lote_demo_id
              and (f.canal <> 'email' or lower(coalesce(p.email, '')) = lower(f.destino));
    if v_pode and f.tarefa_id is not null then
      -- R0017-11: interno quando o evento da linha ou qualquer evento
      -- agrupado nela (detalhes.eventos) for interno.
      v_interno := exists (select 1 from public.eventos_atividade e
                            where e.visibilidade = 'interna'
                              and (e.id_evento = f.id_evento
                                   or e.id_evento::text in (
                                        select x from jsonb_array_elements_text(
                                          case when jsonb_typeof(f.detalhes -> 'eventos') = 'array'
                                               then f.detalhes -> 'eventos' else '[]'::jsonb end) x)))
                   and not exists (select 1 from public.papeis_usuario pu
                                    where pu.usuario_id = f.destinatario_id and pu.papel = 'administrador');
      v_pode := privado.destinatario_pode(f.destinatario_id, f.tarefa_id, v_interno);
    end if;
  end if;
  if not v_pode then
    update public.fila_envios set estado = 'suprimida', motivo_supressao = 'destinatario_inativo' where id = p_id;
    perform privado.registrar_acao_de_pessoas('envio_reenviado', 'fila_envios', f.id::text,
      jsonb_build_object('canal', f.canal, 'estado_anterior', f.estado, 'resultado', 'suprimida'));
    return jsonb_build_object('reenviado', false);
  end if;
  -- R0017-02: o e-mail reenviado conta como envio novo, na hora de agora.
  if f.canal = 'email' then
    v_motivo := privado.motivo_de_retencao_de_email(f.destino, f.tipo_evento, f.tarefa_id, now(), f.id);
  end if;
  update public.fila_envios
     set estado = case when v_motivo is null then 'pendente' else 'retida' end,
         motivo_supressao = v_motivo,
         tentativas = 0, proxima_tentativa_em = now(),
         criado_em = case when f.canal = 'email' then now() else f.criado_em end
   where id = p_id;
  if f.destinatario_id is not null then
    delete from privado.canais_com_problema where usuario_id = f.destinatario_id and canal = f.canal;
  end if;
  perform privado.registrar_acao_de_pessoas('envio_reenviado', 'fila_envios', f.id::text,
    jsonb_build_object('canal', f.canal, 'estado_anterior', f.estado,
                       'resultado', case when v_motivo is null then 'pendente' else 'retida' end));
  return jsonb_build_object('reenviado', true);
end;
$$;
