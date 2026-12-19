-- ---------------------------------------------------------------------
-- 20261227100100_cria_lista_de_artigos_do_portal.sql
-- Spec 0025 (terceira leva do portal), M2: a lista da base de conhecimento
-- do portal (TELA-020).
--
-- public.listar_artigos_do_portal é `security invoker` (a RLS da pessoa
-- decide o que ela lê) e só devolve artigo publicado, com visibilidade
-- `portal` ou `publico`, ligado ao portal pedido: nunca o interno, nunca o
-- de outro portal, também para quem atende e para o administrador. Sem
-- termo e sem categoria, lista todos por `revisado_em`; com termo, por
-- relevância; a categoria inclui as filhas, como public.buscar_artigos (que
-- fica como está, R10). Devolve o total, o nome do assunto e o tempo de
-- leitura (`greatest(1, ceil(palavras / 200))`), sem o corpo.
--
-- O portal é obrigatório e precisa estar ao alcance da pessoa
-- (`privado.alcanca_portal`); sem isso, 22023 (G0025-08: com o portal nulo,
-- a lógica de buscar_artigos listaria sem o filtro do portal).
--
-- R10: só cria função; o código da 0.21.3 não a chama. Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.listar_artigos_do_portal(
  p_portal_id bigint, p_termo text default null, p_categoria_id bigint default null,
  p_limite integer default 20, p_deslocamento integer default 0)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_termo text := privado.termo_de_busca(p_termo, 2);
  q       tsquery;
  v_total integer := 0;
  v_lista jsonb := '[]'::jsonb;
begin
  if (nullif(btrim(coalesce(p_termo, '')), '') is not null and v_termo is null)
     or coalesce(p_limite, 0) not between 1 and 50
     or coalesce(p_deslocamento, -1) not between 0 and 1000
     or p_portal_id is null
     or not privado.alcanca_portal(p_portal_id) then
    raise exception 'lista inválida' using errcode = '22023';
  end if;
  if v_termo is not null then
    q := privado.consulta_de_prefixo(v_termo, false);
    if q is null or numnode(q) = 0 then
      return jsonb_build_object('artigos', '[]'::jsonb, 'total', 0);
    end if;
  end if;
  with achados as (
    select a.id, a.numero, a.slug, a.titulo, a.resumo, a.erro_conhecido, a.categoria_id, a.revisado_em,
           c.nome as categoria,
           greatest(1, ceil(coalesce(array_length(regexp_split_to_array(btrim(a.corpo), '\s+'), 1), 0) / 200.0))::integer
             as minutos_de_leitura,
           case when q is null then 0 else ts_rank(a.busca_texto, q) end as nota
      from public.artigos a
      left join public.categorias_conhecimento c on c.id = a.categoria_id
     where a.estado = 'publicado'
       and a.visibilidade in ('portal', 'publico')
       and exists (select 1 from public.artigos_portais ap where ap.artigo_id = a.id and ap.portal_id = p_portal_id)
       and (q is null or a.busca_texto @@ q)
       and (p_categoria_id is null or a.categoria_id = p_categoria_id
            or a.categoria_id in (select f.id from public.categorias_conhecimento f where f.pai_id = p_categoria_id))
  )
  select (select count(*)::integer from achados),
         coalesce((select jsonb_agg(jsonb_build_object('numero', x.numero, 'slug', x.slug, 'titulo', x.titulo,
                                                       'resumo', x.resumo, 'erro_conhecido', x.erro_conhecido,
                                                       'categoria_id', x.categoria_id, 'categoria', x.categoria,
                                                       'revisado_em', x.revisado_em,
                                                       'minutos_de_leitura', x.minutos_de_leitura)
                                    order by x.nota desc, x.revisado_em desc nulls last, x.id desc)
                     from (select * from achados order by nota desc, revisado_em desc nulls last, id desc
                           limit p_limite offset p_deslocamento) x), '[]'::jsonb)
    into v_total, v_lista;
  return jsonb_build_object('artigos', v_lista, 'total', v_total);
end;
$$;
revoke execute on function public.listar_artigos_do_portal(bigint, text, bigint, integer, integer) from public, anon;
grant execute on function public.listar_artigos_do_portal(bigint, text, bigint, integer, integer) to authenticated;
