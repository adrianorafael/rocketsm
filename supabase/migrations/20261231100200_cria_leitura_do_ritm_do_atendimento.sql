-- Spec 0028, entrega B (RF-RA15 a RA21): a parte do RITM que o console não
-- tira de ler_registro_do_atendimento (cabeçalho, grupo e relógios): item,
-- respostas, beneficiário, REQ (número e data, nunca o estado), itens irmãos
-- visíveis, SCTASK (inteiras ou no resumo da RN-115), aprovações, o que a
-- pessoa pode e a versão. Forma fixa, security definer, null em toda recusa de
-- alcance. Compatível com o código anterior (R10): só cria função.
-- Os itens do pedido que a pessoa da sessão pode cancelar. Uso interno.
create or replace function privado.itens_cancelaveis_pelo_agente(p_requisicao_id bigint)
returns table (id bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id from public.tarefas t
   where t.pai_id = p_requisicao_id and t.tipo = 'item_requisicao'
     and not privado.estado_terminal(t.tipo, t.estado)
     and privado.pode_atender_tarefa(t.id) -- cancelaveis
     and (not privado.perfil_demo_isolado() or privado.tarefa_do_lote(t.id));
$$;
revoke execute on function privado.itens_cancelaveis_pelo_agente(bigint) from public, anon, authenticated;

create or replace function public.ler_ritm_do_atendimento(p_numero text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v     record;
  v_req record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select t.id, t.numero, t.pai_id, t.estado, t.versao, t.solicitante_id, t.responsavel_id, t.grupo_atribuido_id
    into v from public.tarefas t where t.numero = p_numero and t.tipo = 'item_requisicao';
  if not found
     or not privado.eh_atendente()
     or not (privado.pode_ver_tarefa(v.id) and privado.pode_ler_interno(v.id))
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v.id)) then
    return null;
  end if;
  select t.numero, t.criado_em into v_req from public.tarefas t where t.id = v.pai_id;
  return jsonb_build_object(
    'id', v.id,
    'numero', v.numero,
    'versao', v.versao,
    'item', (select jsonb_build_object('nome', i.nome, 'quantidade', ir.quantidade)
               from public.itens_requisicao ir join public.itens_catalogo i on i.id = ir.item_catalogo_id
              where ir.id = v.id),
    'solicitante', (select p.nome from public.perfis p where p.id = v.solicitante_id),
    'beneficiario', (select p.nome from public.itens_requisicao ir join public.perfis p on p.id = ir.beneficiario_id
                      where ir.id = v.id),
    'requisicao', case when v_req.numero is not null then
        jsonb_build_object('numero', v_req.numero, 'criado_em', v_req.criado_em) end,
    'respostas', privado.respostas_para_leitura(v.id),
    'itens_irmaos', coalesce((
        select jsonb_agg(jsonb_build_object('numero', i.numero, 'titulo', i.titulo, 'estado', i.estado) order by i.id)
          from public.tarefas i
         where i.pai_id = v.pai_id and i.tipo = 'item_requisicao' and i.id <> v.id
           and privado.pode_ver_tarefa(i.id) -- irmaos
           and (not privado.perfil_demo_isolado() or privado.tarefa_do_lote(i.id))), '[]'::jsonb),
    'tarefas', coalesce((
        select jsonb_agg(
                 jsonb_build_object(
                   'numero', s.numero, 'titulo', s.titulo, 'estado', s.estado, 'etapa', tc.ordem,
                   'grupo_nome', (select g.nome from public.grupos g where g.id = s.grupo_atribuido_id),
                   'aguarda', case when s.estado = 'pendente' then (
                       select o.numero from public.tarefas o join public.tarefas_catalogo oc on oc.id = o.id
                        where o.pai_id = v.id and oc.ordem < tc.ordem and oc.obrigatoria
                          and not privado.estado_terminal(o.tipo, o.estado)
                        order by oc.ordem, o.id limit 1) end,
                   'completa', x.completa)
                 || case when x.completa then jsonb_build_object(
                      'responsavel_nome', (select p.nome from public.perfis p where p.id = s.responsavel_id),
                      'prazo_em', case when s.estado <> 'pendente' then (
                          select r.prazo_em from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
                           where r.tarefa_id = s.id and d.metrica = 'resolucao' order by r.id desc limit 1) end)
                    else '{}'::jsonb end
                 order by tc.ordem, s.id)
          from public.tarefas s
          join public.tarefas_catalogo tc on tc.id = s.id
          cross join lateral (select privado.pode_ver_tarefa(s.id) as completa) x
         where s.pai_id = v.id and s.tipo = 'tarefa_catalogo'), '[]'::jsonb),
    'aprovacoes', coalesce((
        select jsonb_agg(jsonb_build_object('numero', a.numero, 'nivel', a.nivel, 'estado', a.estado,
                 'aprovador', (select p.nome from public.perfis p where p.id = a.aprovador_id),
                 'delegado_de', (select p.nome from public.perfis p where p.id = a.delegado_de_id),
                 'decidido_em', a.decidido_em, 'canal', a.canal_decisao) order by a.nivel, a.id)
          from public.aprovacoes a where a.tarefa_id = v.id), '[]'::jsonb),
    'pode', jsonb_build_object(
        'atender', privado.pode_atender_tarefa(v.id),
        'assumir', privado.pode_atender_tarefa(v.id) and v.responsavel_id is null and v.grupo_atribuido_id is not null
                   and privado.pessoa_no_grupo(v.grupo_atribuido_id, v_uid)
                   and not privado.estado_terminal('item_requisicao', v.estado),
        -- A spec 0004 recusa concluir com qualquer SCTASK aberta.
        'concluir', privado.pode_atender_tarefa(v.id) and v.estado in ('aberto', 'em_atendimento', 'em_espera')
                    and not exists (select 1 from public.tarefas s
                                     where s.pai_id = v.id and s.tipo = 'tarefa_catalogo'
                                       and not privado.estado_terminal(s.tipo, s.estado)),
        'cancelar', exists (select 1 from privado.itens_cancelaveis_pelo_agente(v.pai_id)),
        'nota', privado.pode_escrever_interno(v.id)));
end;
$$;
revoke execute on function public.ler_ritm_do_atendimento(text) from public, anon;
grant execute on function public.ler_ritm_do_atendimento(text) to authenticated;
