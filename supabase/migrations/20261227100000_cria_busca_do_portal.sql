-- ---------------------------------------------------------------------
-- 20261227100000_cria_busca_do_portal.sql
-- Spec 0025 (terceira leva do portal), M1: a busca do portal (TELA-012,
-- RN-760, RN-762, RN-763).
--
-- public.buscar_no_portal é `security invoker`: a RLS da pessoa decide os
-- itens do catálogo e os artigos (um item restrito a outro grupo não
-- aparece nem conta no total). A função só acrescenta os filtros do portal:
-- item publicado e ligado a ele; artigo publicado, com visibilidade
-- `portal` ou `publico` e ligado a ele (nunca o interno, também para quem
-- atende e para o administrador, que o leem pela RLS).
--
-- O portal é obrigatório e precisa estar ao alcance da pessoa
-- (`privado.alcanca_portal`); sem isso, 22023 (G0025-08). O termo passa
-- por `privado.termo_de_busca(p_termo, 2)` e `privado.consulta_de_prefixo`
-- (spec 0010). O vetor do item é calculado na consulta (nome A, descrição
-- curta B, descrição C), sem coluna nem índice novo.
--
-- Número legível (RN-763): `req`, `ritm` ou `inc` seguido de dígitos (com
-- ou sem zeros à esquerda e espaço) vira o número no formato de
-- privado.gerar_numero (prefixo e no mínimo sete dígitos) e `registro` sai
-- só quando a pessoa é a solicitante (a REQ, só deste portal) ou a
-- beneficiária do RITM; senão, nulo, sem revelar a existência (RN-762).
--
-- R10: só cria função; o código da 0.21.3 não a chama. Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.buscar_no_portal(
  p_portal_id bigint, p_termo text, p_tipo text default null,
  p_limite integer default 10, p_deslocamento integer default 0)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_termo      text := privado.termo_de_busca(p_termo, 2);
  q            tsquery;
  v_partes     text[];
  v_numero     text;
  v_registro   jsonb;
  v_servicos   jsonb := '[]'::jsonb;
  v_artigos    jsonb := '[]'::jsonb;
  v_total_s    integer := 0;
  v_total_a    integer := 0;
begin
  if v_termo is null
     or (p_tipo is not null and p_tipo not in ('servicos', 'artigos'))
     or coalesce(p_limite, 0) not between 1 and 50
     or coalesce(p_deslocamento, -1) not between 0 and 1000
     or p_portal_id is null
     or not privado.alcanca_portal(p_portal_id) then
    raise exception 'busca inválida' using errcode = '22023';
  end if;

  v_partes := regexp_match(lower(v_termo), '^(req|ritm|inc)\s*0*([0-9]{1,10})$');
  if v_partes is not null then
    v_numero := upper(v_partes[1]) || lpad(v_partes[2], greatest(7, length(v_partes[2])), '0');
    select jsonb_build_object('numero', t.numero) into v_registro
      from public.tarefas t
     where t.numero = v_numero
       and ((t.tipo = 'requisicao' and t.solicitante_id = v_uid and t.portal_id = p_portal_id)
            or (t.tipo = 'incidente' and t.solicitante_id = v_uid)
            or (t.tipo = 'item_requisicao'
                and (t.solicitante_id = v_uid
                     or exists (select 1 from public.itens_requisicao i
                                 where i.id = t.id and i.beneficiario_id = v_uid))))
     limit 1;
  end if;

  q := privado.consulta_de_prefixo(v_termo, false);
  if q is not null and numnode(q) > 0 then
    if p_tipo is null or p_tipo = 'servicos' then
      with achados as (
        select i.id, i.nome, i.descricao_curta,
               ts_rank(v.vetor, q) as nota
          from public.itens_catalogo i
          cross join lateral (
            select setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(i.nome, '')), 'A')
                || setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(i.descricao_curta, '')), 'B')
                || setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(i.descricao, '')), 'C') as vetor) v
         where i.publicado
           and exists (select 1 from public.itens_catalogo_portais ip
                        where ip.item_catalogo_id = i.id and ip.portal_id = p_portal_id)
           and v.vetor @@ q
      )
      select (select count(*)::integer from achados),
             coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome,
                                                           'descricao_curta', x.descricao_curta)
                                        order by x.nota desc, x.nome, x.id)
                         from (select * from achados order by nota desc, nome, id
                               limit p_limite offset p_deslocamento) x), '[]'::jsonb)
        into v_total_s, v_servicos;
    end if;
    if p_tipo is null or p_tipo = 'artigos' then
      with achados as (
        select a.numero, a.slug, a.titulo, a.resumo, a.revisado_em, a.id,
               ts_rank(a.busca_texto, q) as nota
          from public.artigos a
         where a.estado = 'publicado'
           and a.visibilidade in ('portal', 'publico')
           and exists (select 1 from public.artigos_portais ap
                        where ap.artigo_id = a.id and ap.portal_id = p_portal_id)
           and a.busca_texto @@ q
      )
      select (select count(*)::integer from achados),
             coalesce((select jsonb_agg(jsonb_build_object('numero', x.numero, 'slug', x.slug, 'titulo', x.titulo,
                                                           'resumo', x.resumo)
                                        order by x.nota desc, x.revisado_em desc nulls last, x.id desc)
                         from (select * from achados order by nota desc, revisado_em desc nulls last, id desc
                               limit p_limite offset p_deslocamento) x), '[]'::jsonb)
        into v_total_a, v_artigos;
    end if;
  end if;

  return jsonb_build_object('servicos', v_servicos, 'artigos', v_artigos,
                            'total_servicos', v_total_s, 'total_artigos', v_total_a,
                            'registro', v_registro);
end;
$$;
revoke execute on function public.buscar_no_portal(bigint, text, text, integer, integer) from public, anon;
grant execute on function public.buscar_no_portal(bigint, text, text, integer, integer) to authenticated;
