-- ---------------------------------------------------------------------
-- 20270101100000_cria_leituras_da_base_de_conhecimento.sql
-- Spec 0029, fase A (RF-CO03, RF-CO07; TELA-126 e TELA-128): a lista da
-- base de conhecimento para quem atende, administra ou audita, e as opções
-- do editor de artigo (categorias, portais e serviços).
--
-- security definer: a lista traz o nome da categoria, o total e a marca de
-- revisão pedida (coluna fora do grant da sessão). Por isso cada linha
-- passa pela mesma função de leitura interna da base
-- (privado.pode_ler_artigo_interno) e pelo lote de demonstração, e o total
-- é contado depois desses filtros. Toda recusa por papel ou sessão sai com
-- 42501; filtro inválido, 22023.
--
-- R10: só funções novas. Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.listar_base_de_conhecimento(
  p_termo text default null, p_estado text default null, p_categoria_id bigint default null,
  p_visibilidade text default null, p_erro_conhecido boolean default null,
  p_revisao_pedida boolean default null, p_limite integer default 25, p_deslocamento integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_termo text := privado.termo_de_busca(p_termo, 2);
  q tsquery;
  v_total bigint := 0;
  v_itens jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not privado.mfa_satisfeito() then
    raise exception 'sessão sem o segundo fator' using errcode = '42501';
  end if;
  if not privado.eh_atendente() and not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if (nullif(btrim(coalesce(p_termo, '')), '') is not null and v_termo is null)
     or (p_estado is not null and p_estado not in ('rascunho', 'publicado', 'arquivado'))
     or (p_visibilidade is not null and p_visibilidade not in ('interno', 'portal', 'publico'))
     or coalesce(p_limite, 0) not between 1 and 100 or coalesce(p_deslocamento, -1) not between 0 and 10000 then
    raise exception 'filtro inválido' using errcode = '22023';
  end if;
  if v_termo is not null then
    q := privado.consulta_de_prefixo(v_termo, false);
    if q is null or numnode(q) = 0 then
      return jsonb_build_object('total', 0, 'itens', '[]'::jsonb);
    end if;
  end if;

  with visiveis as (
    select a.id, a.numero, a.titulo, a.estado, a.visibilidade, a.erro_conhecido, a.categoria_id,
           a.atualizado_em, a.revisao_pedida_em
      from public.artigos a
     where (q is null or a.busca_texto @@ q)
       and (p_estado is null or a.estado = p_estado)
       and (p_categoria_id is null or a.categoria_id = p_categoria_id)
       and (p_visibilidade is null or a.visibilidade = p_visibilidade)
       and (p_erro_conhecido is null or a.erro_conhecido = p_erro_conhecido)
       and (p_revisao_pedida is null or (a.revisao_pedida_em is not null) = p_revisao_pedida)
         and privado.pode_ler_artigo_interno(a.id)
         and (a.lote_demo_id is not null or not privado.perfil_demo_isolado())
  )
  select (select count(*) from visiveis),
         coalesce((select jsonb_agg(jsonb_build_object(
                     'numero', x.numero, 'titulo', x.titulo, 'estado', x.estado,
                     'visibilidade', x.visibilidade, 'erro_conhecido', x.erro_conhecido,
                     'categoria', c.nome, 'atualizado_em', x.atualizado_em,
                     'tem_proxima_versao', exists (select 1 from public.rascunhos_artigo r where r.artigo_id = x.id),
                     'revisao_pedida', x.revisao_pedida_em is not null)
                     order by x.atualizado_em desc, x.id desc)
                     from (select * from visiveis order by atualizado_em desc, id desc
                            limit p_limite offset p_deslocamento) x
                     left join public.categorias_conhecimento c on c.id = x.categoria_id), '[]'::jsonb)
    into v_total, v_itens;

  return jsonb_build_object('total', v_total, 'itens', v_itens);
end;
$$;

-- Opções do editor (RF-CO04, RF-CO07): só o que a pessoa pode escolher. O
-- auditor não escreve. Só id e nome (o portal também diz se é público).
create or replace function public.opcoes_do_editor_de_artigo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if not privado.mfa_satisfeito() then
    raise exception 'sessão sem o segundo fator' using errcode = '42501';
  end if;
  if not privado.eh_atendente() and not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'categorias', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome) order by c.nome, c.id)
        from public.categorias_conhecimento c
       where c.ativo
           and (privado.tem_papel('administrador') or privado.nivel_artigo_na_categoria(c.id) >= 2)
       ), '[]'::jsonb),
    'portais', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'publico', p.publico) order by p.nome, p.id)
        from public.portais p
       where p.ativo
           and (p.lote_demo_id is not null or not privado.perfil_demo_isolado())
           and privado.alcanca_portal(p.id)
       ), '[]'::jsonb),
    'servicos', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome) order by s.nome, s.id)
        from public.servicos s
       where s.ativo
           and (not privado.perfil_demo_isolado() or s.dono_id is null or privado.perfil_do_lote(s.dono_id))
       ), '[]'::jsonb));
end;
$$;

revoke execute on function
  public.listar_base_de_conhecimento(text, text, bigint, text, boolean, boolean, integer, integer),
  public.opcoes_do_editor_de_artigo()
  from public, anon, service_role;
grant execute on function
  public.listar_base_de_conhecimento(text, text, bigint, text, boolean, boolean, integer, integer),
  public.opcoes_do_editor_de_artigo()
  to authenticated;
