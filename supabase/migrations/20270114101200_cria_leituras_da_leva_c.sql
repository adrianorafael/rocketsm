-- =====================================================================
-- Spec 0024, leva C1 (seção 18.2): duas leituras de forma fixa do
-- incidente, para a aba Aprovações e a faixa de erro conhecido (TELA-131).
-- Só leituras, security definer: o nome do aprovador e a legibilidade do
-- artigo pelo solicitante não são legíveis pela sessão. Registro que a
-- pessoa não vê devolve null. As linhas marcadas por comentário no fim são
-- trocadas pelas provas da leva C (qa/banco/provar-regressao.sh).
-- Idempotente.
-- =====================================================================

create or replace function public.ler_aprovacoes_do_registro(p_tarefa_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- leva c: guarda
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not privado.pode_ver_tarefa(p_tarefa_id) -- leva c: ve
     or (privado.perfil_demo_isolado() and not privado.passa_restritiva_do_lote(p_tarefa_id)) then -- leva c: lote
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'numero', a.numero, 'nivel', a.nivel, 'conjunto', a.conjunto, 'estado', a.estado,
             'aprovador', (select p.nome from public.perfis p where p.id = a.aprovador_id),
             'delegado_de', (select p.nome from public.perfis p where p.id = a.delegado_de_id),
             'decidido_em', a.decidido_em, 'canal', a.canal_decisao)
           order by a.conjunto, a.nivel, a.id)
      from public.aprovacoes a where a.tarefa_id = p_tarefa_id), '[]'::jsonb);
end;
$$;

create or replace function public.erros_conhecidos_do_registro(p_tarefa_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_servico bigint;
  v_sensivel boolean;
  v_solicitante uuid;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then -- leva c: guarda
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if not privado.pode_ver_tarefa(p_tarefa_id) -- leva c: ve
     or (privado.perfil_demo_isolado() and not privado.passa_restritiva_do_lote(p_tarefa_id)) then -- leva c: lote
    return null;
  end if;
  select t.servico_id, t.sensivel, t.solicitante_id into v_servico, v_sensivel, v_solicitante
    from public.tarefas t where t.id = p_tarefa_id;
  if v_servico is null or v_sensivel then -- leva c: sensivel
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', x.id, 'numero', x.numero, 'titulo', x.titulo, 'contorno', x.contorno,
             'legivel_pelo_solicitante', x.legivel) order by x.publicado_em desc nulls last, x.id desc)
      from (
        select a.id, a.numero, a.titulo, a.contorno, a.publicado_em,
               v_solicitante is not null and privado.artigo_legivel_por(a.id, v_solicitante) as legivel -- leva c: solicitante le
          from public.artigos a
         where a.erro_conhecido and a.estado = 'publicado' and a.servico_id = v_servico
           and privado.pode_ler_artigo_interno(a.id) -- leva c: interno da base
           and (a.lote_demo_id is not null or not privado.perfil_demo_isolado()) -- leva c: lote da base
         order by a.publicado_em desc nulls last, a.id desc
         limit 3
      ) x), '[]'::jsonb);
end;
$$;

revoke execute on function public.ler_aprovacoes_do_registro(bigint), public.erros_conhecidos_do_registro(bigint)
  from public, anon, service_role;
grant execute on function public.ler_aprovacoes_do_registro(bigint), public.erros_conhecidos_do_registro(bigint)
  to authenticated;
