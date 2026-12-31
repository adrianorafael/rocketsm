-- =====================================================================
-- Spec 0035, entrega B: citações entre artigos (RF-BC11 e RF-BC12).
--
-- `public.referencias_artigo` guarda quem cita quem, pelos links
-- `[rótulo](KB...)` do conteúdo publicado. É refeita a cada versão
-- publicada (gatilho em `versoes_artigo`, que a publicação e a restauração
-- de versão gravam), nunca por recópia de `publicar_artigo`. A sessão não lê
-- a tabela: "Citado por" sai por `public.ler_citado_por`, que filtra o que a
-- pessoa lê ANTES do teto. Os destinos dos links saem por
-- `public.resolver_artigos_citados`, que omite igualmente o que não existe
-- e o que a pessoa não lê.
--
-- Aditiva (R10): o código anterior não conhece nada daqui.
-- =====================================================================

create table if not exists public.referencias_artigo (
  artigo_id bigint not null references public.artigos (id) on delete cascade,
  citado_id bigint not null references public.artigos (id) on delete cascade,
  primary key (artigo_id, citado_id),
  constraint ck_referencias_artigo_outro check (artigo_id <> citado_id)
);
create index if not exists idx_referencias_artigo_citado on public.referencias_artigo (citado_id);
alter table public.referencias_artigo enable row level security;
revoke all on public.referencias_artigo from public, anon, authenticated, service_role;

-- Os números citados como destino de link, em maiúsculas, sem repetição, até
-- 100 (o mesmo teto de `artigosCitados` em lib/dominio/conhecimento/markdown.ts).
create or replace function privado.numeros_citados(p_texto text) returns text[]
language sql immutable set search_path = ''
as $$
  select coalesce(array_agg(n), '{}') from (
    select distinct upper(m[1]) as n
      from regexp_matches(coalesce(p_texto, ''), '\]\((KB[0-9]{7,12})\)', 'gi') m
     limit 100) x;
$$;
revoke execute on function privado.numeros_citados(text) from public, anon, authenticated, service_role;

create or replace function privado.refazer_referencias_artigo(p_artigo_id bigint, p_texto text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.referencias_artigo r where r.artigo_id = p_artigo_id;
  insert into public.referencias_artigo (artigo_id, citado_id)
  select p_artigo_id, a.id from public.artigos a
   where a.numero = any (privado.numeros_citados(p_texto)) and a.id <> p_artigo_id
  on conflict do nothing;
end;
$$;
revoke execute on function privado.refazer_referencias_artigo(bigint, text) from public, anon, authenticated, service_role;

create or replace function privado.referencias_ao_publicar() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform privado.refazer_referencias_artigo(new.artigo_id,
    concat_ws(e'\n', new.corpo, new.sintomas, new.causa, new.contorno)); -- refaz na publicacao
  return null;
end;
$$;
create or replace trigger trg_versoes_artigo_referencias after insert on public.versoes_artigo
  for each row execute function privado.referencias_ao_publicar();

-- Carga: os publicados de hoje, pelo conteúdo no ar.
do $carga$
declare
  a record;
begin
  for a in select x.id, x.corpo, x.sintomas, x.causa, x.contorno from public.artigos x where x.estado = 'publicado' loop
    perform privado.refazer_referencias_artigo(a.id, concat_ws(e'\n', a.corpo, a.sintomas, a.causa, a.contorno));
  end loop;
end;
$carga$;

-- "Citado por" (RF-BC12): os publicados que citam este e que a pessoa lê.
create or replace function public.ler_citado_por(p_artigo_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- citado: guarda
    return null;
  end if;
  if not privado.pode_ler_artigo(p_artigo_id) then -- citado: le
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('numero', x.numero, 'titulo', x.titulo) order by x.titulo, x.numero)
      from (select a.numero, a.titulo
              from public.referencias_artigo r join public.artigos a on a.id = r.artigo_id
             where r.citado_id = p_artigo_id
               and a.estado = 'publicado' -- citado: publicado
               and privado.pode_ler_artigo(a.id) -- citado: le quem cita
             order by a.titulo, a.numero
             limit 50) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.ler_citado_por(bigint) from public, anon, service_role;
grant execute on function public.ler_citado_por(bigint) to authenticated;

-- Destinos dos links (RF-BC11): os números citados que a pessoa lê, com o
-- slug. Com o portal, só os publicados nele (o link vai à página do portal).
create or replace function public.resolver_artigos_citados(p_numeros text[], p_portal_id bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- citados: guarda
    return '[]'::jsonb;
  end if;
  if cardinality(p_numeros) > 100 then
    raise exception 'números demais' using errcode = '22023', detail = 'citados';
  end if;
  if p_portal_id is not null and not privado.alcanca_portal(p_portal_id) then -- citados: alcanca o portal
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('numero', a.numero, 'slug', a.slug) order by a.numero)
      from public.artigos a
     where a.numero = any (select upper(btrim(n)) from unnest(p_numeros) n)
       and privado.pode_ler_artigo(a.id) -- citados: le
       and (p_portal_id is null
            or (a.estado = 'publicado' and a.visibilidade <> 'interno' -- citados: publicado no portal
                and exists (select 1 from public.artigos_portais ap where ap.artigo_id = a.id and ap.portal_id = p_portal_id)))
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.resolver_artigos_citados(text[], bigint) from public, anon, service_role;
grant execute on function public.resolver_artigos_citados(text[], bigint) to authenticated;
