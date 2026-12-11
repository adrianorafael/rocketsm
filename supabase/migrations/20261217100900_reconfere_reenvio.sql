-- =====================================================================
-- Spec 0017, correção R0017-02 (docs/09-seguranca/revisao-spec-0017.md):
-- o reenvio (RF-Z11) confere de novo o destinatário e passa pelo limite de
-- 20 e-mails por hora como um envio novo.
--
-- Antes, public.reenviar_envio voltava a pendente qualquer linha em falhou
-- ou dead_letter: a pessoa desativada, anonimizada, de outro lote ou sem
-- acesso ao registro recebia o e-mail antigo, e as linhas reenviadas
-- somavam-se às 20 da hora (a conta é pela criado_em, e a da linha velha
-- é de outra hora).
--
-- Agora, com destinatário: perfil ativo, não anonimizado, no mesmo lote da
-- linha, com o mesmo endereço (no e-mail) e, quando há registro, com a
-- permissão de leitura de hoje (privado.destinatario_pode, a mesma do
-- despacho; interno quando o evento de origem é interno, menos para o
-- administrador, como o RN-326 do despacho). Sem isso, a linha vira
-- suprimida (destinatario_inativo), a trilha registra e a resposta é
-- {"reenviado": false}. A linha de e-mail reenviada ganha criado_em de
-- agora e passa pela conta comum (privado.motivo_de_retencao_de_email):
-- acima de 20 na hora, fica retida e entra no resumo dessa hora.
--
-- Resposta com as mesmas chaves (R10: o código da 0.16.0 lê
-- {"reenviado": boolean} por esquema estrito). Cópia inteira de
-- 20261217100100 com as mudanças marcadas "R0017-02". Migração própria
-- para a Prova 22 (qa/banco/provar-regressao.sh): sem ela, falham
-- exatamente as LIM13.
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
      v_interno := exists (select 1 from public.eventos_atividade e
                            where e.id_evento = f.id_evento and e.visibilidade = 'interna')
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
