-- ---------------------------------------------------------------------
-- 20270102100000_filtra_invisiveis_no_prefiltro_da_busca.sql
-- R0290-01 (PEND-457), spec 0029, emenda da revisão: a busca global contava,
-- por diferença em "total" e "mais", o registro sensível e a nota privada que
-- a pessoa não lê, porque o teto de 100 chamadas às funções de autorização
-- (e o de 500 candidatos) era gasto antes de tirar os invisíveis. O
-- pré-filtro passa a ser igual a privado.pode_ver_tarefa (com a trava do
-- sensível) e, para a nota privada, a privado.pode_ler_interno. As chamadas
-- por registro continuam, como segunda conferência. Mudar uma das duas
-- funções exige mudar o pré-filtro (e passa_trava_sensivel também).
--
-- Cópia inteira de public.buscar_global (de 20270101100100): a próxima cópia
-- parte daqui. R10: mesma assinatura e mesma forma de resposta. Idempotente.
-- As Provas 128, 129, 230 a 238, 240 a 244 e 282 (provar-regressao.sh)
-- trocam linhas inteiras deste arquivo.
-- ---------------------------------------------------------------------

create or replace function public.buscar_global(
  p_termo text, p_grupo text default null, p_tipo text default null, p_estado text default null,
  p_dias integer default null, p_limite integer default 10, p_deslocamento integer default 0)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
-- O plano depende dos valores (termo raro ou frequente, alcance).
set plan_cache_mode = force_custom_plan
as $$
declare
  c_teto_de_casamentos constant integer := 5000;
  c_teto_de_candidatos constant integer := 500;
  c_teto_de_chamadas constant integer := 100;
  c_teto_de_contagem constant integer := 101;
  v_uid uuid := auth.uid();
  v_termo text := privado.termo_de_busca(p_termo, 2);
  v_numero text;
  q tsquery;
  v_cabe boolean;
  v_papeis text[];
  v_total_ve boolean;
  v_auditor boolean;
  v_admin boolean;
  v_atendente boolean;
  v_gestor boolean;
  v_alcance text[];
  v_atender text[];
  v_tipos text[];
  v_diretos bigint[];
  v_demo boolean;
  v_desde timestamptz;
  v_casados bigint[];
  v_muitos boolean;
  v_ids bigint[];
  r record;
  v_chamadas integer := 0;
  v_ve boolean;
  v_interno boolean;
  v_nome_do_grupo text;
  v_registros jsonb := '[]'::jsonb;
  v_n_registros integer := 0;
  v_mais_registros boolean := false;
  v_artigos jsonb := '[]'::jsonb;
  v_n_artigos integer := 0;
  v_mais_artigos boolean := false;
  v_pessoas jsonb := '[]'::jsonb;
  v_n_pessoas integer := 0;
  v_palavras text[];
  v_email text;
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not privado.mfa_satisfeito() then
    raise exception 'sessão sem o segundo fator' using errcode = '42501';
  end if;
  v_papeis := privado.papeis_atuais();
  if not (v_papeis && array['agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor']::text[]) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;

  if v_termo is null
     or (p_grupo is not null and p_grupo not in ('registros', 'artigos', 'pessoas'))
     or (p_tipo is not null and (p_grupo is distinct from 'registros' or p_tipo not in (
          'requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente',
          'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca')))
     or (p_estado is not null and (p_tipo is null or not exists (
          select 1 from public.estados_por_tipo e where e.tipo = p_tipo and e.estado = p_estado)))
     or (p_dias is not null and p_dias not in (7, 30, 90))
     or coalesce(p_limite, 0) not between 1 and 25 or coalesce(p_deslocamento, -1) not between 0 and 75 then
    raise exception 'filtro inválido' using errcode = '22023';
  end if;

  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('busca:' || v_uid::text, 60, 60, false) l;
  if not v_cabe then
    return jsonb_build_object('limitado', true);
  end if;

  v_auditor := 'auditor' = any (v_papeis);
  v_admin := 'administrador' = any (v_papeis);
  v_total_ve := v_auditor or v_admin;
  v_atendente := privado.eh_atendente();
  v_gestor := 'gestor_de_mudancas' = any (v_papeis);
  v_alcance := privado.acessos_atribuidos('ler');
  v_atender := privado.acessos_atribuidos('atender');
  v_tipos := privado.tipos_ler_todos();
  v_diretos := privado.meus_grupos_diretos();
  v_demo := privado.perfil_demo_isolado();
  v_desde := now() - make_interval(days => coalesce(p_dias, 0));
  v_numero := privado.numero_da_busca(v_termo);
  q := privado.consulta_de_prefixo(v_termo, false);
  if q is not null and numnode(q) = 0 then
    q := null;
  end if;

  -- Registros. Primeiro os candidatos (o que casa e a pessoa pode ver, até o
  -- teto, o mais recente primeiro); depois onde casou, um a um. O pré-filtro
  -- precisa ser igual a privado.pode_ver_tarefa e a privado.pode_ler_interno,
  -- não um superconjunto: candidato invisível gasta os tetos e a diferença em
  -- "total" e "mais" o conta (R0290-01).
  if p_grupo is null or p_grupo = 'registros' then
    v_casados := array(
      select x.id from (
        select t.id from public.tarefas t where t.numero = v_numero
        union all
        select t.id from public.tarefas t where t.busca @@ q
        union all
        select n.tarefa_id from public.notas_publicas n where n.busca @@ q
        union all
        select n.tarefa_id from public.notas_privadas n where n.busca @@ q and (v_auditor or v_atendente)
      ) x limit c_teto_de_casamentos + 1);
    v_muitos := v_numero is null and cardinality(v_casados) > c_teto_de_casamentos;

    v_ids := array(
      select t.id from public.tarefas t
       where (v_muitos or t.id = any (v_casados))
         and (p_tipo is null or t.tipo = p_tipo)
         and (p_estado is null or t.estado = p_estado)
         and (p_dias is null or t.atualizado_em > v_desde)
         -- Restritiva de demonstração, a mesma de tarefas_demo_isolado.
         and (not v_demo or (t.lote_demo_id is not null and (t.grupo_atribuido_id is null or privado.grupo_do_lote(t.grupo_atribuido_id)) and (t.solicitante_id is null or privado.perfil_do_lote(t.solicitante_id)) and (t.responsavel_id is null or privado.perfil_do_lote(t.responsavel_id))))
         -- Trava do registro sensível, a mesma de privado.passa_trava_sensivel.
         and (not t.sensivel
              or v_auditor
              or t.responsavel_id = v_uid
              or t.grupo_restrito_id = any (v_diretos)
              or t.grupo_atribuido_id = any (v_diretos)
              or exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = v_uid)
              or exists (select 1 from public.grupos_sensiveis_tarefa gs where gs.tarefa_id = t.id and gs.grupo_id = any (v_diretos))
              or exists (select 1 from public.tarefas s where s.pai_id = t.id
                          and s.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                          and (s.grupo_atribuido_id = any (v_diretos) or s.responsavel_id = v_uid))
              or (t.tipo <> 'item_requisicao' and exists (select 1 from public.tarefas pai where pai.id = t.pai_id
                          and (pai.grupo_atribuido_id = any (v_diretos) or pai.responsavel_id = v_uid))))
         -- Alcance, o mesmo de privado.pode_ver_tarefa.
         and (v_total_ve
              or exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = v_uid and p.papel = 'aprovador')
              or (t.tipo in ('requisicao', 'item_requisicao', 'incidente') and t.solicitante_id = v_uid)
              or (t.tipo in ('requisicao', 'item_requisicao', 'incidente', 'problema', 'mudanca')
                  and exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = v_uid
                                and p.papel in ('solicitante', 'beneficiario', 'observador')))
              or (v_atendente and (
                    (t.grupo_atribuido_id::text || ':' || t.tipo) = any (v_alcance)
                    or t.responsavel_id = v_uid
                    or t.tipo = any (v_tipos)
                    or (v_gestor and t.tipo in ('mudanca', 'tarefa_mudanca'))
                    or (t.tipo = 'item_requisicao' and exists (select 1 from public.tarefas f where f.pai_id = t.id and f.tipo = 'tarefa_catalogo'
                                and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_alcance) or f.responsavel_id = v_uid)))
                    or (t.tipo in ('incidente', 'problema', 'mudanca') and exists (select 1 from public.tarefas f where f.pai_id = t.id
                                and f.tipo in ('tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                                and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_alcance) or f.responsavel_id = v_uid)))
                    or (t.tipo = 'requisicao' and exists (select 1 from public.tarefas f where f.pai_id = t.id
                                and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_alcance) or f.responsavel_id = v_uid)))
                    or (t.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                        and exists (select 1 from public.tarefas pai where pai.id = t.pai_id
                                and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (v_alcance) or pai.responsavel_id = v_uid))))))
         -- Casa no registro, numa nota pública viva ou, só para quem lê o
         -- interno dele (o mesmo de privado.pode_ler_interno), numa privada.
         -- O offset 0 mantém a consulta por registro no percurso.
         and (t.busca @@ q
              or t.numero = v_numero
              or exists (select 1 from public.notas_publicas n where n.tarefa_id = t.id and n.busca @@ q and coalesce(n.oculta_em, n.excluida_em) is null and (not v_demo or n.lote_demo_id is not null or privado.tarefa_do_lote(n.tarefa_id)) offset 0)
              or ((v_auditor
                   or (v_atendente and (
                         (t.grupo_atribuido_id::text || ':' || t.tipo) = any (v_atender)
                         or t.responsavel_id = v_uid
                         or (v_gestor and t.tipo in ('mudanca', 'tarefa_mudanca'))
                         or exists (select 1 from public.tarefas pai where pai.id = t.pai_id
                                     and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (v_atender) or pai.responsavel_id = v_uid))
                         or exists (select 1 from public.tarefas f where f.pai_id = t.id
                                     and f.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema')
                                     and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (v_atender) or f.responsavel_id = v_uid)
                                     and (not (f.sensivel or v_demo) or privado.passa_trava_sensivel(f.id))))))
                  and exists (select 1 from public.notas_privadas n where n.tarefa_id = t.id and n.busca @@ q and coalesce(n.oculta_em, n.excluida_em) is null and (not v_demo or n.lote_demo_id is not null or privado.tarefa_do_lote(n.tarefa_id)) offset 0)))
       order by (t.numero = v_numero) desc nulls last, t.atualizado_em desc, t.id desc
       limit c_teto_de_candidatos + 1);
    if cardinality(v_ids) > c_teto_de_candidatos then
      v_mais_registros := true;
      v_ids := v_ids[1:c_teto_de_candidatos];
    end if;

    for r in
      select t.id, t.numero, t.titulo, t.tipo, t.estado, t.sensivel, t.grupo_atribuido_id, t.atualizado_em,
             coalesce(t.busca @@ q, false) or coalesce(t.numero = v_numero, false) as no_registro,
             exists (select 1 from public.notas_publicas n
                      where n.tarefa_id = t.id and n.busca @@ q and coalesce(n.oculta_em, n.excluida_em) is null
                        and (not v_demo or n.lote_demo_id is not null or privado.tarefa_do_lote(n.tarefa_id))) as na_publica,
             coalesce(t.numero = v_numero, false) as exato
        from unnest(v_ids) with ordinality u (id, posicao)
        join public.tarefas t on t.id = u.id
       order by u.posicao
    loop
      -- Atalhos de tarefas_select: decide sem chamar a função.
      v_ve := not r.sensivel and (v_total_ve or (v_atendente and coalesce((r.grupo_atribuido_id::text || ':' || r.tipo) = any (v_alcance), false)));
      if not v_ve then
        if v_chamadas >= c_teto_de_chamadas then
          v_mais_registros := true;
          continue;
        end if;
        v_chamadas := v_chamadas + 1;
        v_ve := privado.pode_ver_tarefa(r.id);
      end if;
      continue when not v_ve;
      v_interno := null;
      -- Candidato só pela nota privada: vale com a leitura interna.
      if not (r.no_registro or r.na_publica) then
        v_interno := not r.sensivel and (v_auditor or (v_atendente and coalesce((r.grupo_atribuido_id::text || ':' || r.tipo) = any (v_atender), false)));
        if not v_interno then
          if v_chamadas >= c_teto_de_chamadas then
            v_mais_registros := true;
            continue;
          end if;
          v_chamadas := v_chamadas + 1;
          v_interno := privado.pode_ler_interno(r.id);
        end if;
        continue when not v_interno;
      end if;
      v_n_registros := v_n_registros + 1;
      if v_n_registros > p_deslocamento and v_n_registros <= p_deslocamento + p_limite then
        v_nome_do_grupo := null;
        if r.grupo_atribuido_id is not null then
          if v_interno is null then
            v_interno := not r.sensivel and (v_auditor or (v_atendente and coalesce((r.grupo_atribuido_id::text || ':' || r.tipo) = any (v_atender), false)));
            if not v_interno and v_chamadas < c_teto_de_chamadas then
              v_chamadas := v_chamadas + 1;
              v_interno := privado.pode_ler_interno(r.id);
            end if;
          end if;
          if v_interno then
            select g.nome into v_nome_do_grupo from public.grupos g
             where g.id = r.grupo_atribuido_id and (not v_demo or g.lote_demo_id is not null);
          end if;
        end if;
        v_registros := v_registros || jsonb_build_object(
          'numero', r.numero, 'titulo', r.titulo, 'tipo', r.tipo, 'estado', r.estado,
          'grupo', v_nome_do_grupo, 'atualizado_em', r.atualizado_em,
          'onde', case when r.no_registro then 'registro' when r.na_publica then 'nota_publica' else 'nota_privada' end,
          'exato', r.exato);
      end if;
      exit when v_n_registros >= c_teto_de_contagem;
    end loop;
  end if;

  -- Artigos: só publicados (D-08) que a pessoa lê, do lote no perfil isolado.
  if (p_grupo is null or p_grupo = 'artigos') then
    with candidatos as materialized (
      select a.id, a.numero, a.titulo, a.atualizado_em, a.revisado_em,
             coalesce(a.numero = v_numero, false) as exato,
             coalesce(ts_rank(a.busca_texto, q), 0) as relevancia
        from public.artigos a
       where (a.busca_texto @@ q or a.numero = v_numero)
         and a.estado = 'publicado'
         and (a.lote_demo_id is not null or not v_demo)
         and (p_dias is null or a.atualizado_em > v_desde)
       order by coalesce(a.numero = v_numero, false) desc, coalesce(ts_rank(a.busca_texto, q), 0) desc,
                a.revisado_em desc nulls last, a.id desc
       limit c_teto_de_candidatos + 1
    ), visiveis as (
      select k.*, row_number() over (order by k.exato desc, k.relevancia desc, k.revisado_em desc nulls last, k.id desc) as posicao
        from (select * from candidatos c
               where privado.pode_ler_artigo_interno(c.id)
               order by c.exato desc, c.relevancia desc, c.revisado_em desc nulls last, c.id desc
               limit c_teto_de_contagem) k
    )
    select (select count(*) from visiveis),
           (select count(*) from candidatos) > c_teto_de_candidatos,
           coalesce((select jsonb_agg(jsonb_build_object(
                       'numero', v.numero, 'titulo', v.titulo, 'atualizado_em', v.atualizado_em, 'exato', v.exato)
                       order by v.posicao)
                       from visiveis v
                      where v.posicao > p_deslocamento and v.posicao <= p_deslocamento + p_limite), '[]'::jsonb)
      into v_n_artigos, v_mais_artigos, v_artigos;
  end if;

  -- Pessoas: fora dos filtros de registro. Nunca anonimizada nem telefone;
  -- inativa só para o administrador; o id só para o administrador.
  if (p_grupo is null or p_grupo = 'pessoas') and p_tipo is null and p_estado is null and p_dias is null then
    v_palavras := array(select w from regexp_split_to_table(privado.normalizar_para_busca(v_termo), '[^a-z0-9]+') w where w <> '' limit 12);
    if strpos(v_termo, '@') > 0 then
      v_email := lower(replace(replace(replace(v_termo, '\', '\\'), '%', '\%'), '_', '\_')) || '%';
    end if;
    if v_email is not null or cardinality(v_palavras) > 0 then
      with achadas as (
        select p.id, p.nome, p.email, p.departamento, p.cargo, p.ativo,
               row_number() over (order by p.nome, p.id) as posicao
          from public.perfis p
         cross join lateral (select ' ' || regexp_replace(privado.normalizar_para_busca(
                 concat_ws(' ', p.nome, p.departamento, split_part(p.email, '@', 1))), '[^a-z0-9]+', ' ', 'g') as texto) z
         where p.anonimizado_em is null
           and (p.ativo or v_admin)
           and (not v_demo or p.lote_demo_id is not null or p.id = v_uid)
           and case when v_email is not null then lower(p.email) like v_email
               else not exists (select 1 from unnest(v_palavras) w where strpos(z.texto, ' ' || w) = 0)
               end
         order by p.nome, p.id
         limit c_teto_de_contagem
      )
      select (select count(*) from achadas),
             coalesce((select jsonb_agg(jsonb_build_object(
                         'id', case when v_admin then a.id end, 'nome', a.nome, 'email', a.email,
                         'departamento', a.departamento, 'cargo', a.cargo, 'inativa', not a.ativo)
                         order by a.posicao)
                         from achadas a
                        where a.posicao > p_deslocamento and a.posicao <= p_deslocamento + p_limite), '[]'::jsonb)
        into v_n_pessoas, v_pessoas;
    end if;
  end if;

  return jsonb_build_object(
    'registros', jsonb_build_object('total', v_n_registros, 'mais', v_mais_registros, 'itens', v_registros),
    'artigos', jsonb_build_object('total', v_n_artigos, 'mais', v_mais_artigos, 'itens', v_artigos),
    'pessoas', jsonb_build_object('total', v_n_pessoas, 'mais', false, 'itens', v_pessoas));
end;
$$;

revoke execute on function public.buscar_global(text, text, text, text, integer, integer, integer)
  from public, anon, service_role;
grant execute on function public.buscar_global(text, text, text, text, integer, integer, integer)
  to authenticated;
