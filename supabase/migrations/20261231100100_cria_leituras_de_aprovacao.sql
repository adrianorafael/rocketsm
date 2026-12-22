-- FeedSM: leituras da central de aprovações (spec 0028, entrega A: RF-RA01
-- a RA14, emenda do G1, E1, E3 e E4).
--
-- Quatro funções security definer, de forma fixa: a lista, a contagem, uma
-- aprovação para decidir e a delegação da própria pessoa. A decisão continua
-- só em public.decidir_aprovacao; nada aqui grava.
--
-- Quem lê o quê (privado.papel_na_aprovacao):
--   propria     é o aprovador da APR (pendente, decidida ou cancelada);
--   substituida era o titular de uma APR que outra pessoa decidiu;
--   delegada    cobre o titular: só pendente, do nível corrente, de registro
--               não sensível e sem que o titular esteja envolvido.
-- A RLS de tarefas não muda: o titular é participante e já lê o registro;
-- a delegada lê somente por aqui.

create or replace function privado.nivel_corrente(p_aprovacao_id bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.aprovacoes a
     where a.id = p_aprovacao_id
       and not exists (select 1 from public.aprovacoes b
                        where b.tarefa_id = a.tarefa_id and b.conjunto = a.conjunto
                          and b.nivel < a.nivel and b.estado = 'pendente'));
$$;
revoke execute on function privado.nivel_corrente(bigint) from public, anon, authenticated;

create or replace function privado.papel_na_aprovacao(p_aprovacao_id bigint, p_uid uuid) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when a.aprovador_id = p_uid then 'propria'
    when a.delegado_de_id = p_uid then 'substituida'
    when a.estado = 'pendente'
     and not t.sensivel
     and privado.nivel_corrente(a.id)
     and not privado.envolvido_no_registro(t.id, p_uid)
     and not privado.envolvido_no_registro(t.id, a.aprovador_id)
     and privado.delegacao_cobre(p_uid, a.aprovador_id, a.id) then 'delegada'
  end
  from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
  where a.id = p_aprovacao_id
    and (not privado.perfil_demo_isolado() or privado.tarefa_do_lote(t.id));
$$;
revoke execute on function privado.papel_na_aprovacao(bigint, uuid) from public, anon, authenticated;

-- As APR da pessoa: as pendentes em que ela decide e as que ela decidiu.
create or replace function privado.aprovacoes_da_pessoa(p_uid uuid)
returns table (id bigint, pendente boolean, delegada boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.estado = 'pendente', a.aprovador_id <> p_uid
    from public.aprovacoes a
    cross join lateral (select privado.papel_na_aprovacao(a.id, p_uid) as papel) x
   where a.estado = 'pendente'
     and (a.aprovador_id = p_uid
       or a.aprovador_id in (select d.delegante_id from public.delegacoes d
                              where d.delegado_id = p_uid and now() between d.inicio_em and d.fim_em))
     and x.papel in ('propria', 'delegada')
     and privado.nivel_corrente(a.id)
     and not privado.envolvido_no_registro(a.tarefa_id, p_uid)
     and not privado.envolvido_no_registro(a.tarefa_id, a.aprovador_id)
  union all
  select a.id, false, false
    from public.aprovacoes a
   where a.aprovador_id = p_uid and a.estado in ('aprovada', 'rejeitada')
     and privado.papel_na_aprovacao(a.id, p_uid) is not null;
$$;
revoke execute on function privado.aprovacoes_da_pessoa(uuid) from public, anon, authenticated;

-- As respostas do formulário com o rótulo da versão do RITM. Pessoa e grupo
-- saem pelo nome, opção pelo rótulo: nenhum id sai daqui.
create or replace function privado.respostas_para_leitura(p_tarefa_id bigint) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('rotulo', v.d ->> 'rotulo',
           'tipo', coalesce(v.d ->> 'tipo', 'texto'),
           'valor', case
             when coalesce(v.d ->> 'tipo', 'texto') = 'usuario' then
               coalesce((select p.nome from public.perfis p where p.id::text = r.valor #>> '{}'), 'Pessoa não encontrada')
             when v.d ->> 'tipo' = 'grupo' then
               coalesce((select g.nome from public.grupos g where g.id::text = r.valor #>> '{}'), 'Grupo não encontrado')
             when v.d ->> 'tipo' = 'sim_nao' then case when r.valor = 'true'::jsonb then 'Sim' else 'Não' end
             when v.d ->> 'tipo' in ('escolha_unica', 'escolha_multipla') then
               (select string_agg(coalesce((select o ->> 'rotulo' from jsonb_array_elements(coalesce(v.d -> 'opcoes', '[]'::jsonb)) o
                                             where o ->> 'valor' = e.x limit 1), e.x), ', ' order by e.n)
                  from jsonb_array_elements_text(case when jsonb_typeof(r.valor) = 'array' then r.valor
                                                      else jsonb_build_array(r.valor) end) with ordinality e (x, n))
             else r.valor #>> '{}' end) order by v.n), '[]'::jsonb)
    from public.itens_requisicao ir
    join public.versoes_formulario f on f.id = ir.versao_formulario_id
    cross join lateral jsonb_array_elements(f.definicao) with ordinality v (d, n)
    cross join lateral (select ir.respostas -> (v.d ->> 'nome_tecnico') as valor) r
   where ir.id = p_tarefa_id and r.valor is not null and jsonb_typeof(r.valor) <> 'null';
$$;
revoke execute on function privado.respostas_para_leitura(bigint) from public, anon, authenticated;

-- O resumo de uma APR na lista (RF-RA04). Só quem chama é a lista, que já
-- conferiu o alcance.
create or replace function privado.resumo_da_aprovacao(p_aprovacao_id bigint, p_uid uuid) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id, 'numero', a.numero, 'estado', a.estado, 'registro', t.numero, 'tipo', t.tipo, 'titulo', t.titulo,
    'nivel', a.nivel,
    'niveis_total', (select count(distinct n ->> 'nivel')::integer
                       from jsonb_array_elements(coalesce(ir.fluxo -> 'niveis', '[]'::jsonb)) n
                     having count(*) > 0),
    'prazo_em', a.prazo_em, 'criado_em', a.criado_em, 'decidido_em', a.decidido_em,
    'exige_justificativa', a.exige_justificativa,
    'delegada_por', (select p.nome from public.perfis p
                      where p.id = case when a.estado = 'pendente' and a.aprovador_id <> p_uid then a.aprovador_id
                                        when a.estado <> 'pendente' then a.delegado_de_id end),
    'solicitante', (select p.nome from public.perfis p where p.id = t.solicitante_id),
    'beneficiario', (select p.nome from public.perfis p where p.id = ir.beneficiario_id),
    'risco', m.risco, 'janela_inicio', m.janela_inicio, 'janela_fim', m.janela_fim,
    'respostas', coalesce((select jsonb_agg(x.e order by x.n)
                             from jsonb_array_elements(privado.respostas_para_leitura(t.id)) with ordinality x (e, n)
                            where x.n <= 3), '[]'::jsonb))
  from public.aprovacoes a
  join public.tarefas t on t.id = a.tarefa_id
  left join public.itens_requisicao ir on ir.id = t.id
  left join public.mudancas m on m.id = t.id
  where a.id = p_aprovacao_id;
$$;
revoke execute on function privado.resumo_da_aprovacao(bigint, uuid) from public, anon, authenticated;

create or replace function public.contar_minhas_aprovacoes() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- security definer não passa pela política restritiva de MFA: confere aqui.
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  return (select jsonb_build_object(
            'pendentes', count(*) filter (where x.pendente),
            'decididas', count(*) filter (where not x.pendente),
            'delegadas', count(*) filter (where x.pendente and x.delegada))
            from privado.aprovacoes_da_pessoa(v_uid) x);
end;
$$;

-- Página de 25 (RF-RA03). Pendentes e delegadas: prazo mais próximo
-- primeiro, sem prazo no fim, depois a mais antiga; decididas: a decisão
-- mais recente primeiro. O cursor é o número da última APR da página.
create or replace function public.listar_minhas_aprovacoes(p_aba text, p_cursor text default null) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_c_id    bigint;
  v_c_prazo timestamptz;
  v_c_criado timestamptz;
  v_c_decidido timestamptz;
  v_ids     bigint[];
  v_itens   jsonb;
  v_proximo text;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_aba is null or p_aba not in ('pendentes', 'decididas', 'delegadas') then
    raise exception 'aba inválida' using errcode = '22023';
  end if;
  if p_cursor is not null then
    select a.id, coalesce(a.prazo_em, 'infinity'), a.criado_em, a.decidido_em
      into v_c_id, v_c_prazo, v_c_criado, v_c_decidido
      from public.aprovacoes a
     where a.numero = p_cursor and privado.papel_na_aprovacao(a.id, v_uid) is not null;
    if not found then
      raise exception 'cursor inválido' using errcode = '22023';
    end if;
  end if;
  select array_agg(y.id order by y.ordem) into v_ids from (
    select x.id, row_number() over (order by
             case when p_aba = 'decididas' then a.decidido_em end desc,
             case when p_aba <> 'decididas' then coalesce(a.prazo_em, 'infinity') end,
             case when p_aba <> 'decididas' then a.criado_em end,
             case when p_aba = 'decididas' then a.id end desc, a.id) as ordem
      from privado.aprovacoes_da_pessoa(v_uid) x
      join public.aprovacoes a on a.id = x.id
     where case p_aba when 'pendentes' then x.pendente
                      when 'delegadas' then x.pendente and x.delegada
                      else not x.pendente end
       and (p_cursor is null
         or (p_aba = 'decididas' and (a.decidido_em, a.id) < (v_c_decidido, v_c_id))
         or (p_aba <> 'decididas' and (coalesce(a.prazo_em, 'infinity'), a.criado_em, a.id)
                                       > (v_c_prazo, v_c_criado, v_c_id)))
     order by ordem
     limit 26) y;
  select coalesce(jsonb_agg(privado.resumo_da_aprovacao(z.id, v_uid) order by z.n), '[]'::jsonb) into v_itens
    from unnest(v_ids) with ordinality z (id, n) where z.n <= 25;
  if cardinality(v_ids) > 25 then
    select a.numero into v_proximo from public.aprovacoes a where a.id = v_ids[25];
  end if;
  return jsonb_build_object('itens', v_itens, 'proximo', v_proximo,
                            'contagem', public.contar_minhas_aprovacoes());
end;
$$;

-- Uma APR para decidir (RF-RA12 a RA14, RN-403). Nulo em qualquer recusa: o
-- mesmo para "não existe" e "não é sua".
create or replace function public.ler_aprovacao_para_decidir(p_numero text) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  a       record;
  t       record;
  v_papel text;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select * into a from public.aprovacoes x where x.numero = p_numero;
  if not found then
    return null;
  end if;
  v_papel := privado.papel_na_aprovacao(a.id, v_uid);
  if v_papel is null then
    return null;
  end if;
  select * into t from public.tarefas x where x.id = a.tarefa_id;
  return privado.resumo_da_aprovacao(a.id, v_uid) || jsonb_build_object(
    'pode_decidir', a.estado = 'pendente' and v_papel in ('propria', 'delegada') and privado.nivel_corrente(a.id)
                    and not privado.envolvido_no_registro(a.tarefa_id, v_uid)
                    and not privado.envolvido_no_registro(a.tarefa_id, a.aprovador_id),
    'respostas', privado.respostas_para_leitura(t.id),
    'motivo_do_cancelamento', case when a.estado = 'cancelada' then case
        when a.observacao = 'Decisão do nível já tomada' then 'nivel_decidido'
        when a.observacao in ('Item cancelado', 'Item rejeitado', 'Conjunto rejeitado', 'Conjunto substituído') then 'registro_encerrado'
        else 'outro' end end,
    'decisao', case when a.estado in ('aprovada', 'rejeitada') then jsonb_build_object(
        'por', (select p.nome from public.perfis p where p.id = a.aprovador_id),
        'minha', a.aprovador_id = v_uid, 'comentario', a.comentario) end,
    'notas', case when t.tipo = 'item_requisicao' then coalesce((
        select jsonb_agg(jsonb_build_object('autor', p.nome, 'em', n.criado_em, 'corpo', n.corpo) order by n.criado_em, n.id)
          from public.notas_publicas n
          left join public.perfis p on p.id = n.autor_id
         where n.tarefa_id = t.id
           and n.oculta_em is null and n.excluida_em is null), '[]'::jsonb) else '[]'::jsonb end,
    'historico', coalesce((
        select jsonb_agg(jsonb_build_object('numero', o.numero, 'nivel', o.nivel, 'estado', o.estado,
                 'aprovador', (select p.nome from public.perfis p where p.id = o.aprovador_id),
                 'delegado_de', (select p.nome from public.perfis p where p.id = o.delegado_de_id),
                 'decidido_em', o.decidido_em, 'comentario', o.comentario) order by o.nivel, o.id)
          from public.aprovacoes o where o.tarefa_id = t.id and o.id <> a.id), '[]'::jsonb),
    'mudanca', (select jsonb_build_object('tipo_mudanca', m.tipo_mudanca, 'descricao', t.descricao,
                  'justificativa', m.justificativa, 'plano_implementacao', m.plano_implementacao,
                  'plano_teste', m.plano_teste, 'plano_reversao', m.plano_reversao)
                  from public.mudancas m where m.id = t.id));
end;
$$;

create or replace function public.ler_minha_delegacao() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'concedida', coalesce((select jsonb_agg(jsonb_build_object('pessoa', p.nome, 'fim_em', d.fim_em) order by d.fim_em, d.id)
                             from public.delegacoes d join public.perfis p on p.id = d.delegado_id
                            where d.delegante_id = v_uid and now() between d.inicio_em and d.fim_em), '[]'::jsonb),
    'recebida', coalesce((select jsonb_agg(jsonb_build_object('pessoa', p.nome, 'fim_em', d.fim_em) order by d.fim_em, d.id)
                            from public.delegacoes d join public.perfis p on p.id = d.delegante_id
                           where d.delegado_id = v_uid and now() between d.inicio_em and d.fim_em), '[]'::jsonb));
end;
$$;

revoke execute on function public.contar_minhas_aprovacoes(), public.listar_minhas_aprovacoes(text, text),
  public.ler_aprovacao_para_decidir(text), public.ler_minha_delegacao() from public, anon;
grant execute on function public.contar_minhas_aprovacoes(), public.listar_minhas_aprovacoes(text, text),
  public.ler_aprovacao_para_decidir(text), public.ler_minha_delegacao() to authenticated;
