-- ---------------------------------------------------------------------
-- 20261227100300_cria_leituras_do_solicitante.sql
-- Spec 0025 (terceira leva do portal), M4: as leituras do solicitante que
-- precisam de nome ou de prazo (TELA-037, TELA-038, TELA-036).
--
-- Toda leitura do solicitante que precisa de nome de outra pessoa ou de
-- prazo de SLA é uma RPC de forma fixa: a RLS não deixa o solicitante ler
-- perfis de terceiros nem relogios_sla, e abrir essas tabelas mostraria
-- mais do que a tela precisa.
--
-- privado.nome_de_quem_atende(pessoa, tarefa): o nome de exibição (ou o
-- nome) de quem tem papel de atendimento e atende ESTE registro (o
-- responsável atual, membro do grupo atribuído atual ou quem já foi
-- responsável pelo evento `atribuido`); para o perfil de demonstração
-- isolado, nunca de fora do lote. Revogada da sessão (G0025-03, P-376).
--
-- public.ler_incidente_do_solicitante(numero): o INC da própria pessoa,
-- `null` para toda recusa (sem oráculo, RN-006): sem sessão, conta
-- inativa, sem MFA, inexistente, de outro tipo, de outra pessoa, ilegível
-- ou de fora do lote para o perfil isolado. Notas só públicas e visíveis;
-- andamento com texto fixo por tipo (nunca resumo, dados nem ator); prazo
-- de um relógio só, o mais recente não concluído de nível `pedido` e
-- métrica `resolucao`, sem atraso, meta, percentual nem definição.
--
-- public.previa_do_cancelamento_do_pedido(requisicao): as mesmas guardas
-- de cancelar_minha_requisicao e, para cada RITM não terminal, a mesma
-- função que decide o cancelamento (privado.solicitante_cancela_item).
--
-- public.modo_demonstracao_ativo(): verdadeiro com algum lote de
-- demonstração ativo, só para sessão de conta ativa.
--
-- Linhas de forma fixa (as Provas 107, 110, 111, 113, 114, 130, 131, 132,
-- 134 e 136 as trocam por sed; o cabeçalho não as repete).
--
-- R10: só cria funções; o código da 0.21.3 não as chama. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.nome_de_quem_atende(p_pessoa uuid, p_tarefa_id bigint) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.nome_exibicao), ''), p.nome)
    from public.perfis p
    join public.tarefas t on t.id = p_tarefa_id
   where p.id = p_pessoa
     and exists (select 1 from public.papeis_usuario pu where pu.usuario_id = p.id and pu.papel in ('agente', 'coordenador', 'gestor_de_mudancas'))
     and (t.responsavel_id = p.id or exists (select 1 from public.membros_grupo m where m.grupo_id = t.grupo_atribuido_id and m.usuario_id = p.id) or exists (select 1 from public.eventos_atividade e where e.tarefa_id = t.id and e.tipo_evento = 'atribuido' and e.dados ->> 'responsavel_para' = p.id::text))
     and not (privado.perfil_demo_isolado() and not privado.perfil_do_lote(p.id));
$$;
revoke execute on function privado.nome_de_quem_atende(uuid, bigint) from public, anon, authenticated, service_role;

create or replace function public.ler_incidente_do_solicitante(p_numero text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v           record;
  v_rel       record;
  v_prazo     jsonb;
  v_notas     jsonb;
  v_andamento jsonb;
  v_fuso      text;
  v_lote      uuid := privado.meu_lote_demo();
begin
  if v_uid is null or not privado.usuario_ativo()
     or not privado.mfa_satisfeito() then
    return null;
  end if;
  select t.* into v from public.tarefas t where t.numero = upper(btrim(coalesce(p_numero, '')));
  if not found or v.tipo <> 'incidente'
     or v.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(v.id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v.id)) then
    return null;
  end if;

  select r.estado, r.prazo_em, r.pausado_desde into v_rel
    from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
   where r.tarefa_id = v.id and d.nivel = 'pedido' and d.metrica = 'resolucao' and r.concluido_em is null
   order by r.iniciado_em desc, r.id desc
   limit 1;
  if found and not privado.estado_terminal('incidente', v.estado) then
    if v_rel.pausado_desde is not null then
      v_prazo := jsonb_build_object('situacao', 'pausado', 'previsto_em', null,
                                    'aguardando_voce', v.motivo_espera is not distinct from 'aguardando_usuario');
    elsif v_rel.estado = 'em_curso'
      and v_rel.prazo_em > now() then
      v_prazo := jsonb_build_object('situacao', 'em_curso', 'previsto_em', v_rel.prazo_em, 'aguardando_voce', false);
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'autor', x.autor, 'nome', x.nome, 'criado_em', x.criado_em,
                                               'editada', x.editada, 'corpo', x.corpo)
                            order by x.criado_em, x.id), '[]'::jsonb)
    into v_notas
    from (select n.id, n.criado_em, n.editada_em is not null as editada, n.corpo,
                 case when n.autor_id = v_uid then 'voce'
                      when n.autor_id is null or n.origem = 'sistema' then 'sistema'
                      when q.nome is not null
                        or exists (select 1 from public.papeis_usuario pu
                                    where pu.usuario_id = n.autor_id
                                      and pu.papel in ('agente', 'coordenador', 'gestor_de_mudancas')) then 'atendimento'
                      else 'participante' end as autor,
                 q.nome
            from public.notas_publicas n
            cross join lateral (
              select case when n.autor_id is not null and n.autor_id <> v_uid and n.origem <> 'sistema'
                          then privado.nome_de_quem_atende(n.autor_id, v.id) end as nome) q
           where n.tarefa_id = v.id
             and n.oculta_em is null and n.excluida_em is null
           order by n.criado_em desc, n.id desc
           limit 200) x;

  select coalesce(jsonb_agg(jsonb_build_object('tipo', x.tipo, 'texto', x.texto, 'criado_em', x.criado_em)
                            order by x.criado_em desc, x.id desc), '[]'::jsonb)
    into v_andamento
    from (
          select e.id, e.criado_em, k.tipo, f.texto
            from public.eventos_atividade e
            cross join lateral (
              select case
                       when e.tipo_evento = 'criado' then 'aberto'
                       when e.tipo_evento = 'nota_publica' then 'mensagem'
                       when e.tipo_evento <> 'estado_alterado' then null
                       when e.dados -> 'reabertura' = 'true'::jsonb then 'reaberto'
                       when e.dados ->> 'para' = 'em_atendimento' then 'em_atendimento'
                       when e.dados ->> 'para' = 'em_espera' and e.dados ->> 'motivo_espera' = 'aguardando_usuario'
                         then 'aguardando_voce'
                       when e.dados ->> 'para' = 'em_espera' then 'em_espera'
                       when e.dados ->> 'para' in ('resolvido', 'fechado', 'cancelado') then e.dados ->> 'para'
                     end as tipo) k
            cross join lateral (
              select case k.tipo
                       when 'aberto' then 'Registro aberto.'
                       when 'reaberto' then 'Registro reaberto.'
                       when 'em_atendimento' then 'A equipe está atendendo.'
                       when 'aguardando_voce' then 'Aguardando sua resposta.'
                       when 'em_espera' then 'Atendimento em espera.'
                       when 'resolvido' then 'Solução registrada. Confirme se resolveu.'
                       when 'fechado' then 'Registro encerrado.'
                       when 'cancelado' then 'Registro cancelado.'
                       when 'mensagem' then 'Nova mensagem na conversa.'
                     end as texto) f
           where e.tarefa_id = v.id and e.visibilidade = 'publica' and k.tipo is not null
           order by e.criado_em desc, e.id desc
           limit 20) x;

  select coalesce(pf.fuso, i.fuso) into v_fuso
    from public.instalacao i left join public.perfis pf on pf.id = v_uid
   limit 1;

  return jsonb_build_object(
    'id', v.id,
    'numero', v.numero,
    'estado', v.estado,
    'motivo_espera_do_solicitante',
      case when v.estado <> 'em_espera' then null
           when v.motivo_espera = 'aguardando_usuario' then 'aguardando_voce' else 'outro' end,
    'titulo', v.titulo,
    'descricao', v.descricao,
    'urgencia', v.urgencia,
    'servico', (select s.nome from public.servicos s where s.id = v.servico_id),
    'criado_em', v.criado_em,
    'resolvido_em', v.resolvido_em,
    'fechado_em', v.fechado_em,
    'versao', v.versao,
    'reaberturas', v.reaberturas,
    'demonstracao', v.lote_demo_id is not null,
    'equipe', (select g.nome from public.grupos g
                where g.id = v.grupo_atribuido_id
                  and not (privado.perfil_demo_isolado() and g.lote_demo_id is distinct from v_lote)),
    'responsavel', case when v.responsavel_id is not null then privado.nome_de_quem_atende(v.responsavel_id, v.id) end,
    'resolucao',
      case when v.estado in ('resolvido', 'fechado') then
        (select jsonb_build_object('codigo', c.rotulo, 'texto', inc.notas_resolucao,
                                   'responder_ate', inc.confirmacao_prazo_em)
           from public.incidentes inc left join public.codigos_resolucao c on c.codigo = inc.codigo_resolucao
          where inc.id = v.id) end,
    'cancelamento',
      case when v.estado = 'cancelado' then
        jsonb_build_object('motivo', (select m.rotulo from public.motivos_cancelamento m where m.id = v.motivo_cancelamento_id),
                           'observacao', v.observacao_cancelamento) end,
    'prazo', v_prazo,
    'notas', v_notas,
    'andamento', v_andamento,
    'acoes', jsonb_build_object(
      'pode_escrever', v.estado not in ('fechado', 'cancelado'),
      'pode_responder', v.estado = 'resolvido',
      'pode_cancelar', v.estado in ('novo', 'em_atendimento', 'em_espera'),
      'pode_relatar_de_novo', v.estado = 'fechado'),
    'fuso', coalesce(v_fuso, 'America/Sao_Paulo'));
end;
$$;
revoke execute on function public.ler_incidente_do_solicitante(text) from public, anon;
grant execute on function public.ler_incidente_do_solicitante(text) to authenticated;

create or replace function public.previa_do_cancelamento_do_pedido(p_requisicao_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req record;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    return null;
  end if;
  select t.id, t.tipo, t.estado, t.solicitante_id into v_req from public.tarefas t where t.id = p_requisicao_id;
  if not found or v_req.tipo <> 'requisicao'
     or v_req.solicitante_id is distinct from v_uid
     or not privado.pode_ver_tarefa(v_req.id)
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_req.id)) then
    return null;
  end if;
  if v_req.estado <> 'aberta' then
    return jsonb_build_object('aberta', false, 'itens', '[]'::jsonb);
  end if;
  return jsonb_build_object('aberta', true, 'itens', coalesce((
    select jsonb_agg(jsonb_build_object('numero', t.numero, 'titulo', t.titulo,
                                        'para_voce', i.beneficiario_id = v_uid,
                                        'sera_cancelado', privado.solicitante_cancela_item(t.id))
                     order by t.id)
      from public.tarefas t join public.itens_requisicao i on i.id = t.id
     where t.pai_id = v_req.id and t.tipo = 'item_requisicao'
       and not privado.estado_terminal(t.tipo, t.estado)), '[]'::jsonb));
end;
$$;
revoke execute on function public.previa_do_cancelamento_do_pedido(bigint) from public, anon;
grant execute on function public.previa_do_cancelamento_do_pedido(bigint) to authenticated;

create or replace function public.modo_demonstracao_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and privado.usuario_ativo()
     and exists (select 1 from public.lotes_demo l where l.estado = 'ativo');
$$;
revoke execute on function public.modo_demonstracao_ativo() from public, anon;
grant execute on function public.modo_demonstracao_ativo() to authenticated;
