-- Spec 0035, entrega C (RF-BC22): imagens do artigo numa tabela própria,
-- lidas pela mesma regra de leitura do artigo (ADR 0003 do Feed Wiki: uma
-- permissão só). Aditiva: nenhuma função antiga muda (R10).
--
-- A sessão não lê nem grava a tabela: só as duas RPCs `security definer`.
-- O tipo vem dos primeiros bytes (PNG, JPEG, GIF ou WebP; nunca SVG), com a
-- porta TypeScript em `lib/dominio/conhecimento/imagens.ts` e as mesmas
-- fixtures (`tests/fixtures/imagens-casos.json`). Os bytes passam pela Data
-- API em base64 (o tamanho do corpo aceito pela Data API está a verificar).

create table if not exists public.imagens_artigo (
  id uuid primary key default gen_random_uuid(),
  artigo_id bigint not null references public.artigos (id) on delete cascade,
  tipo text not null check (tipo in ('image/png', 'image/jpeg', 'image/gif', 'image/webp')),
  conteudo bytea not null check (octet_length(conteudo) between 1 and 3145728),
  criado_por uuid references public.perfis (id),
  criado_em timestamptz not null default now()
);
create index if not exists idx_imagens_artigo_artigo on public.imagens_artigo (artigo_id);
alter table public.imagens_artigo enable row level security;
revoke all on public.imagens_artigo from public, anon, authenticated;

-- O tipo pelos primeiros bytes; nulo para o resto (SVG incluído).
create or replace function privado.tipo_da_imagem(p_bytes bytea) returns text
language sql immutable set search_path = ''
as $$
  select case
    when substring(p_bytes from 1 for 8) = '\x89504e470d0a1a0a'::bytea then 'image/png'
    when substring(p_bytes from 1 for 3) = '\xffd8ff'::bytea then 'image/jpeg'
    when substring(p_bytes from 1 for 6) in ('\x474946383761'::bytea, '\x474946383961'::bytea) then 'image/gif'
    when octet_length(p_bytes) >= 12 and substring(p_bytes from 1 for 4) = '\x52494646'::bytea
         and substring(p_bytes from 9 for 4) = '\x57454250'::bytea then 'image/webp'
  end
$$;
revoke execute on function privado.tipo_da_imagem(bytea) from public, anon, authenticated, service_role;

-- Envia uma imagem ao artigo que a pessoa edita.
create or replace function public.anexar_imagem_artigo(p_artigo_id bigint, p_base64 text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_base(null); -- imagem: guarda
  v public.artigos := privado.artigo_para_gravar(p_artigo_id);
  v_bytes bytea;
  v_tipo text;
  v_id uuid;
begin
  if not privado.pode_editar_artigo(v.id) then -- imagem: edita
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_base64 is null or length(p_base64) > 4194304 then
    raise exception 'imagem grande demais' using errcode = '22023', detail = 'tamanho';
  end if;
  begin
    v_bytes := decode(p_base64, 'base64');
  exception when others then
    raise exception 'imagem inválida' using errcode = '22023', detail = 'tipo';
  end;
  -- Redundante com o teto do base64 acima e com o check da tabela: sem prova própria.
  if octet_length(v_bytes) not between 1 and 3145728 then -- imagem: tamanho
    raise exception 'imagem grande demais' using errcode = '22023', detail = 'tamanho';
  end if;
  v_tipo := privado.tipo_da_imagem(v_bytes);
  if v_tipo is null then -- imagem: tipo
    raise exception 'imagem inválida' using errcode = '22023', detail = 'tipo';
  end if;
  if (select count(*) from public.imagens_artigo i where i.artigo_id = v.id) >= 200 then -- imagem: teto
    raise exception 'imagens demais no artigo' using errcode = '23514', detail = 'teto';
  end if;
  if not (select l.cabe from privado.reservar_tentativa_de_limite('imagem_artigo:' || v_uid::text, 3600, 60, false) l) then -- imagem: limite
    raise exception 'muitas imagens' using errcode = '54000';
  end if;
  insert into public.imagens_artigo (artigo_id, tipo, conteudo, criado_por)
  values (v.id, v_tipo, v_bytes, v_uid)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'tipo', v_tipo);
end;
$$;
revoke execute on function public.anexar_imagem_artigo(bigint, text) from public, anon;
grant execute on function public.anexar_imagem_artigo(bigint, text) to authenticated;

-- A imagem para quem lê o artigo; nulo para o resto (igual a inexistente).
create or replace function public.ler_imagem_artigo(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.imagens_artigo;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- imagem lida: guarda
    return null;
  end if;
  select * into v from public.imagens_artigo i where i.id = p_id;
  if not found or not privado.pode_ler_artigo(v.artigo_id) then -- imagem lida: le
    return null;
  end if;
  return jsonb_build_object('tipo', v.tipo, 'base64', encode(v.conteudo, 'base64'));
end;
$$;
revoke execute on function public.ler_imagem_artigo(uuid) from public, anon;
grant execute on function public.ler_imagem_artigo(uuid) to authenticated;
