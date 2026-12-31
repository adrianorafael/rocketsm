-- Spec 0035, entrega A: revisões de toda gravação com selo encadeado,
-- data de rever e "este artigo ajudou?".
--
-- Nenhuma RPC antiga é recriada (spec 0035, seção 8): as revisões nascem
-- de gatilhos em `artigos` e `rascunhos_artigo`, que toda porta atual de
-- gravação já toca (criar, salvar, restaurar versão, duplicar). As tabelas
-- novas não têm grant para a sessão: toda leitura e escrita passa por RPC
-- `security definer` desta migração, e a regra de quem lê o artigo mora em
-- `privado.pode_ler_artigo`, cópia de `artigos_select` mais a restritiva do
-- lote (mudar a política exige mudar a função).

-- 1. Colunas aditivas ---------------------------------------------------
alter table public.artigos add column if not exists rever_ate date;
alter table public.versoes_artigo add column if not exists revisao integer check (revisao >= 1);

-- 2. Revisões -----------------------------------------------------------
create table if not exists public.revisoes_artigo (
  id             bigint      generated always as identity primary key,
  artigo_id      bigint      not null references public.artigos (id) on delete cascade,
  numero         integer     not null check (numero >= 1),
  titulo         text        not null,
  resumo         text,
  corpo          text        not null,
  sintomas       text,
  causa          text,
  contorno       text,
  autor_id       uuid,
  comentario     text        check (char_length(comentario) <= 300),
  origem         text        not null check (origem in ('criacao', 'gravacao', 'restauracao', 'herdada')),
  restaurada_de  integer     check (restaurada_de >= 1),
  criado_em      timestamptz not null default now(),
  selo           text        not null check (selo ~ '^[0-9a-f]{64}$'),
  unique (artigo_id, numero)
);
alter table public.revisoes_artigo enable row level security;
revoke all on public.revisoes_artigo from public, anon, authenticated;

-- O conteúdo canônico que o selo cobre. jsonb ordena as chaves sempre do
-- mesmo jeito; a hora vai pela época (o texto do timestamptz depende do fuso
-- da conexão).
create or replace function privado.selo_da_revisao(
  p_anterior text, p_artigo bigint, p_numero integer, p_titulo text, p_resumo text, p_corpo text,
  p_sintomas text, p_causa text, p_contorno text, p_autor uuid, p_em timestamptz) returns text
language sql immutable set search_path = ''
as $$
  select encode(pg_catalog.sha256(convert_to(coalesce(p_anterior, '') || jsonb_build_object(
    'artigo', p_artigo, 'numero', p_numero, 'titulo', p_titulo, 'resumo', p_resumo, 'corpo', p_corpo,
    'sintomas', p_sintomas, 'causa', p_causa, 'contorno', p_contorno, 'autor', p_autor::text,
    'em', extract(epoch from p_em)::text)::text, 'UTF8')), 'hex');
$$;

-- Anexa uma revisão se o conteúdo mudou desde a última. A origem e o
-- comentário vêm da transação (`feedsm.origem_da_revisao`,
-- `feedsm.comentario_da_revisao`), gravados pelas RPCs desta migração; sem
-- eles, é uma gravação comum.
create or replace function privado.anexar_revisao_artigo(
  p_artigo bigint, p_titulo text, p_resumo text, p_corpo text, p_sintomas text, p_causa text,
  p_contorno text, p_autor uuid, p_origem text, p_restaurada_de integer default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  u public.revisoes_artigo;
  v_em timestamptz := now();
  v_origem text := coalesce(nullif(current_setting('feedsm.origem_da_revisao', true), ''), p_origem);
  v_comentario text := nullif(btrim(coalesce(current_setting('feedsm.comentario_da_revisao', true), '')), '');
  v_de integer := coalesce(p_restaurada_de, nullif(current_setting('feedsm.revisao_restaurada', true), '')::integer);
  v_numero integer;
begin
  select * into u from public.revisoes_artigo r where r.artigo_id = p_artigo order by r.numero desc limit 1;
  if found and u.titulo = p_titulo and u.resumo is not distinct from p_resumo and u.corpo = p_corpo
     and u.sintomas is not distinct from p_sintomas and u.causa is not distinct from p_causa
     and u.contorno is not distinct from p_contorno then
    return; -- gravar sem mudança não cria revisão (RF-BC01)
  end if;
  v_numero := coalesce(u.numero, 0) + 1;
  insert into public.revisoes_artigo (artigo_id, numero, titulo, resumo, corpo, sintomas, causa, contorno,
                                      autor_id, comentario, origem, restaurada_de, criado_em, selo)
  values (p_artigo, v_numero, p_titulo, p_resumo, p_corpo, p_sintomas, p_causa, p_contorno, p_autor,
          left(v_comentario, 300), v_origem, case when v_origem = 'restauracao' then v_de end, v_em,
          privado.selo_da_revisao(u.selo, p_artigo, v_numero, p_titulo, p_resumo, p_corpo, p_sintomas,
                                  p_causa, p_contorno, p_autor, v_em));
end;
$$;
revoke execute on function privado.anexar_revisao_artigo(bigint, text, text, text, text, text, text, uuid, text, integer),
  privado.selo_da_revisao(text, bigint, integer, text, text, text, text, text, text, uuid, timestamptz)
  from public, anon, authenticated, service_role;

-- 3. Carga das revisões herdadas (antes dos gatilhos) ---------------------
do $carga$
declare
  a record;
  v record;
  r public.rascunhos_artigo;
  u public.revisoes_artigo;
  v_n integer;
begin
  for a in select * from public.artigos order by id loop
    v_n := 0;
    u := null;
    for v in select * from public.versoes_artigo x where x.artigo_id = a.id order by x.numero_versao loop
      v_n := v_n + 1;
      insert into public.revisoes_artigo (artigo_id, numero, titulo, resumo, corpo, sintomas, causa, contorno,
                                          autor_id, origem, criado_em, selo)
      values (a.id, v_n, v.titulo, v.resumo, v.corpo, v.sintomas, v.causa, v.contorno, v.autor_id, 'herdada',
              v.publicado_em, privado.selo_da_revisao(u.selo, a.id, v_n, v.titulo, v.resumo, v.corpo, v.sintomas,
                                                      v.causa, v.contorno, v.autor_id, v.publicado_em))
      returning * into u;
      update public.versoes_artigo set revisao = v_n where id = v.id;
    end loop;
    select * into r from public.rascunhos_artigo x where x.artigo_id = a.id;
    if r.artigo_id is not null then
      a.titulo := r.titulo; a.resumo := r.resumo; a.corpo := r.corpo;
      a.sintomas := r.sintomas; a.causa := r.causa; a.contorno := r.contorno;
    end if;
    if v_n = 0 or r.artigo_id is not null then
      if u.id is null or not (u.titulo = a.titulo and u.resumo is not distinct from a.resumo and u.corpo = a.corpo
                              and u.sintomas is not distinct from a.sintomas and u.causa is not distinct from a.causa
                              and u.contorno is not distinct from a.contorno) then
        v_n := v_n + 1;
        insert into public.revisoes_artigo (artigo_id, numero, titulo, resumo, corpo, sintomas, causa, contorno,
                                            autor_id, origem, criado_em, selo)
        values (a.id, v_n, a.titulo, a.resumo, a.corpo, a.sintomas, a.causa, a.contorno, a.autor_id, 'herdada',
                now(), privado.selo_da_revisao(u.selo, a.id, v_n, a.titulo, a.resumo, a.corpo, a.sintomas,
                                                a.causa, a.contorno, a.autor_id, now()));
      end if;
    end if;
  end loop;
end;
$carga$;

-- 4. Gatilhos que anexam ------------------------------------------------
create or replace function privado.revisao_ao_gravar_artigo() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform privado.anexar_revisao_artigo(new.id, new.titulo, new.resumo, new.corpo, new.sintomas, new.causa,
                                          new.contorno, coalesce(auth.uid(), new.autor_id), 'criacao');
  elsif new.estado = 'rascunho' then
    perform privado.anexar_revisao_artigo(new.id, new.titulo, new.resumo, new.corpo, new.sintomas, new.causa,
                                          new.contorno, coalesce(auth.uid(), new.autor_id), 'gravacao');
  end if;
  return null;
end;
$$;
create or replace trigger trg_artigos_revisao after insert or update of titulo, resumo, corpo, sintomas, causa, contorno
  on public.artigos for each row execute function privado.revisao_ao_gravar_artigo();

create or replace function privado.revisao_ao_gravar_rascunho() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform privado.anexar_revisao_artigo(new.artigo_id, new.titulo, new.resumo, new.corpo, new.sintomas, new.causa,
                                        new.contorno, coalesce(auth.uid(), new.editado_por_id), 'gravacao');
  return null;
end;
$$;
create or replace trigger trg_rascunhos_artigo_revisao after insert or update on public.rascunhos_artigo
  for each row execute function privado.revisao_ao_gravar_rascunho();

-- A versão publicada aponta a revisão que está no ar: a de conteúdo igual ao
-- da versão. Na publicação comum é a última. Na restauração de versão pela
-- RPC da spec 0029 (`restaurar_versao_artigo`, que copia a versão antiga em
-- `artigos` publicado, onde o gatilho dos artigos não anexa), o conteúdo
-- difere da última e entra uma revisão de restauração antes.
create or replace function privado.marcar_revisao_publicada() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_de integer;
begin
  if new.revisao is null then
    if new.restaurada_de is not null then
      select x.revisao into v_de from public.versoes_artigo x
       where x.artigo_id = new.artigo_id and x.numero_versao = new.restaurada_de;
    end if;
    perform privado.anexar_revisao_artigo(new.artigo_id, new.titulo, new.resumo, new.corpo, new.sintomas, new.causa,
                                          new.contorno, coalesce(auth.uid(), new.autor_id),
                                          case when new.restaurada_de is null then 'gravacao' else 'restauracao' end, v_de);
    select max(r.numero) into new.revisao from public.revisoes_artigo r where r.artigo_id = new.artigo_id; -- versao no ar
  end if;
  return new;
end;
$$;
create or replace trigger trg_versoes_artigo_revisao before insert on public.versoes_artigo
  for each row execute function privado.marcar_revisao_publicada();

-- 5. Revisão imutável (RF-BC02): também para o dono. O `delete` só passa na
-- cascata do artigo (lote de demonstração removido), quando o artigo já
-- não existe.
create or replace function privado.recusar_mudanca_de_revisao() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.artigos a where a.id = old.artigo_id) then
    return old;
  end if;
  raise exception 'revisão não muda nem some' using errcode = '55000';
end;
$$;
create or replace trigger trg_revisoes_artigo_imutavel before update or delete on public.revisoes_artigo
  for each row execute function privado.recusar_mudanca_de_revisao(); -- revisao imutavel
create or replace trigger trg_revisoes_artigo_sem_truncate before truncate on public.revisoes_artigo
  for each statement execute function privado.recusar_mudanca_de_revisao();
revoke execute on function privado.revisao_ao_gravar_artigo(), privado.revisao_ao_gravar_rascunho(),
  privado.marcar_revisao_publicada(), privado.recusar_mudanca_de_revisao()
  from public, anon, authenticated, service_role;

-- 6. Avaliações (RF-BC06) -------------------------------------------------
create table if not exists public.avaliacoes_artigo (
  artigo_id      bigint      not null references public.artigos (id) on delete cascade,
  pessoa_id      uuid        not null references public.perfis (id) on delete cascade,
  ajudou         boolean     not null,
  comentario     text        check (char_length(comentario) <= 1000),
  atualizado_em  timestamptz not null default now(),
  primary key (artigo_id, pessoa_id)
);
alter table public.avaliacoes_artigo enable row level security;
revoke all on public.avaliacoes_artigo from public, anon, authenticated;
create index if not exists idx_avaliacoes_artigo_pessoa on public.avaliacoes_artigo (pessoa_id);

-- Anonimização do titular: o comentário é texto livre da pessoa.
create or replace function privado.limpar_avaliacoes_do_anonimizado() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.avaliacoes_artigo set comentario = null where pessoa_id = new.id and comentario is not null;
  return null;
end;
$$;
create or replace trigger trg_perfis_limpar_avaliacoes after update of anonimizado_em on public.perfis
  for each row when (new.anonimizado_em is not null and old.anonimizado_em is null)
  execute function privado.limpar_avaliacoes_do_anonimizado();
revoke execute on function privado.limpar_avaliacoes_do_anonimizado() from public, anon, authenticated, service_role;

-- 7. Quem lê o artigo (cópia de `artigos_select` mais o lote) -------------
create or replace function privado.pode_ler_artigo(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select ((a.estado = 'publicado' and a.visibilidade in ('portal', 'publico') and privado.artigo_alcanca_portal(a.id))
            or privado.pode_ler_artigo_interno(a.id))
       and (not privado.perfil_demo_isolado() or a.lote_demo_id is not null) -- lote do leitor
      from public.artigos a where a.id = p_artigo_id), false);
$$;
revoke execute on function privado.pode_ler_artigo(bigint) from public, anon, authenticated, service_role;

-- 8. RPCs ---------------------------------------------------------------
-- Gravar com comentário: delega a `salvar_artigo` (cópia vigente da spec
-- 0010), que continua a porta da gravação.
create or replace function public.salvar_artigo_com_comentario(
  p_artigo_id bigint, p_versao integer, p_titulo text, p_corpo text, p_comentario text default null,
  p_resumo text default null, p_categoria_id bigint default null, p_servico_id bigint default null,
  p_palavras_chave text[] default '{}', p_erro_conhecido boolean default false, p_problema_id bigint default null,
  p_sintomas text default null, p_causa text default null, p_contorno text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if char_length(coalesce(p_comentario, '')) > 300 then
    raise exception 'comentário longo' using errcode = '22023', detail = 'comentario';
  end if;
  perform set_config('feedsm.comentario_da_revisao', coalesce(p_comentario, ''), true);
  return public.salvar_artigo(p_artigo_id, p_versao, p_titulo, p_corpo, p_resumo, p_categoria_id, p_servico_id,
                              p_palavras_chave, p_erro_conhecido, p_problema_id, p_sintomas, p_causa, p_contorno,
                              p_id_correlacao);
end;
$$;

-- Histórico (RF-BC04): quem vê os bastidores do artigo.
create or replace function public.ler_historico_artigo(p_artigo_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- historico: guarda
    return null;
  end if;
  if not privado.le_bastidores_artigo(p_artigo_id) or not privado.pode_ler_artigo(p_artigo_id) then -- historico: bastidores
    return null;
  end if;
  return jsonb_build_object(
    'revisoes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'numero', r.numero, 'titulo', r.titulo, 'origem', r.origem, 'comentario', r.comentario,
               'restaurada_de', r.restaurada_de, 'criado_em', r.criado_em,
               'autor', (select case when p.anonimizado_em is null then coalesce(p.nome_exibicao, p.nome) end
                           from public.perfis p where p.id = r.autor_id),
               'publicada', exists (select 1 from public.versoes_artigo v
                                     where v.artigo_id = r.artigo_id and v.revisao = r.numero),
               'no_ar', (select a.versao_publicada is not null and r.numero = (
                           select v.revisao from public.versoes_artigo v
                            where v.artigo_id = a.id and v.numero_versao = a.versao_publicada)
                           from public.artigos a where a.id = r.artigo_id))
               order by r.numero desc)
        from public.revisoes_artigo r where r.artigo_id = p_artigo_id), '[]'::jsonb),
    'pode_restaurar', privado.pode_editar_artigo(p_artigo_id),
    'pode_conferir', privado.tem_papel('administrador') and privado.sessao_aal2());
end;
$$;

-- Uma revisão inteira, para comparar e restaurar.
create or replace function public.ler_revisao_artigo(p_artigo_id bigint, p_numero integer)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- revisao: guarda
    return null;
  end if;
  if not privado.le_bastidores_artigo(p_artigo_id) or not privado.pode_ler_artigo(p_artigo_id) then -- revisao: bastidores
    return null;
  end if;
  return (select jsonb_build_object('numero', r.numero, 'titulo', r.titulo, 'resumo', r.resumo, 'corpo', r.corpo,
                                    'sintomas', r.sintomas, 'causa', r.causa, 'contorno', r.contorno,
                                    'criado_em', r.criado_em)
            from public.revisoes_artigo r where r.artigo_id = p_artigo_id and r.numero = p_numero);
end;
$$;

-- Restaurar (RF-BC04): grava o conteúdo antigo pela porta atual, como
-- revisão nova de origem `restauracao`.
create or replace function public.restaurar_revisao_artigo(
  p_artigo_id bigint, p_versao integer, p_numero integer, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  a public.artigos;
  r public.revisoes_artigo;
  x public.rascunhos_artigo;
begin
  select * into a from public.artigos where id = p_artigo_id;
  select * into r from public.revisoes_artigo where artigo_id = p_artigo_id and numero = p_numero;
  if a.id is null or r.id is null or not privado.pode_ler_artigo(p_artigo_id) then -- restaurar: le
    raise exception 'revisão não encontrada' using errcode = 'P0002';
  end if;
  select * into x from public.rascunhos_artigo where artigo_id = p_artigo_id;
  perform set_config('feedsm.origem_da_revisao', 'restauracao', true);
  perform set_config('feedsm.revisao_restaurada', p_numero::text, true);
  return public.salvar_artigo(p_artigo_id, p_versao, r.titulo, r.corpo, r.resumo,
           coalesce(x.categoria_id, a.categoria_id), coalesce(x.servico_id, a.servico_id),
           coalesce(x.palavras_chave, a.palavras_chave), a.erro_conhecido, a.problema_id,
           r.sintomas, r.causa, r.contorno, p_id_correlacao);
end;
$$;

-- Conferir selos (RF-BC03): administrador em aal2. Devolve a primeira
-- revisão que não bate, ou nulo.
create or replace function public.conferir_selos_artigo(p_artigo_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  r public.revisoes_artigo;
  v_anterior text;
  v_total integer := 0;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or not privado.tem_papel('administrador') or not privado.sessao_aal2() then -- selos: guarda
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  for r in select * from public.revisoes_artigo x where x.artigo_id = p_artigo_id order by x.numero loop
    v_total := v_total + 1;
    if r.selo <> privado.selo_da_revisao(v_anterior, r.artigo_id, r.numero, r.titulo, r.resumo, r.corpo,
                                         r.sintomas, r.causa, r.contorno, r.autor_id, r.criado_em) then -- selos: recalcula
      return jsonb_build_object('revisoes', v_total, 'quebrada_em', r.numero);
    end if;
    v_anterior := r.selo;
  end loop;
  return jsonb_build_object('revisoes', v_total, 'quebrada_em', null);
end;
$$;

-- Rever até (RF-BC05): quem edita; hoje até 3 anos, ou nulo.
create or replace function public.definir_rever_ate_artigo(
  p_artigo_id bigint, p_data date, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.artigos;
begin
  perform privado.entrar_na_base(p_id_correlacao);
  v := privado.artigo_para_gravar(p_artigo_id);
  if not privado.pode_editar_artigo(v.id) then -- rever: edita
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if p_data is not null and (p_data < current_date or p_data > current_date + interval '3 years') then
    raise exception 'data fora da faixa' using errcode = '22023', detail = 'rever_ate';
  end if;
  update public.artigos set rever_ate = p_data where id = v.id;
  return jsonb_build_object('rever_ate', p_data);
end;
$$;

-- Avaliar (RF-BC06): quem lê o artigo publicado.
create or replace function public.avaliar_artigo(
  p_numero text, p_ajudou boolean, p_comentario text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
  p_artigo_id bigint := (select a.id from public.artigos a where a.numero = upper(btrim(p_numero)));
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- avaliar: guarda
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  if p_ajudou is null or not privado.pode_ler_artigo(p_artigo_id)
     or not exists (select 1 from public.artigos a where a.id = p_artigo_id and a.estado = 'publicado') then -- avaliar: le
    raise exception 'artigo não encontrado' using errcode = 'P0002';
  end if;
  if char_length(coalesce(v_comentario, '')) > 1000 then
    raise exception 'comentário longo' using errcode = '22023', detail = 'comentario';
  end if;
  if not (select l.cabe from privado.reservar_tentativa_de_limite('avaliar_artigo:' || v_uid::text, 60, 30, false) l) then
    raise exception 'muitas tentativas' using errcode = '54000';
  end if;
  insert into public.avaliacoes_artigo (artigo_id, pessoa_id, ajudou, comentario, atualizado_em)
  values (p_artigo_id, v_uid, p_ajudou, case when not p_ajudou then v_comentario end, now())
  on conflict (artigo_id, pessoa_id) do update
     set ajudou = excluded.ajudou, comentario = excluded.comentario, atualizado_em = excluded.atualizado_em;
  return jsonb_build_object('ajudou', p_ajudou);
end;
$$;

-- O que a leitura do artigo acrescenta (RF-BC05, RF-BC06): a minha
-- resposta para todos que leem; contagem e comentários só para quem vê os
-- bastidores.
create or replace function public.ler_extras_do_artigo(p_numero text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  p_artigo_id bigint := (select a.id from public.artigos a where a.numero = upper(btrim(p_numero)));
  v_bastidores boolean;
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- extras: guarda
    return null;
  end if;
  if not privado.pode_ler_artigo(p_artigo_id) then -- extras: le
    return null;
  end if;
  v_bastidores := privado.le_bastidores_artigo(p_artigo_id);
  return jsonb_build_object(
    'rever_ate', case when v_bastidores then (select a.rever_ate from public.artigos a where a.id = p_artigo_id) end,
    'minha', (select jsonb_build_object('ajudou', v.ajudou, 'comentario', v.comentario)
                from public.avaliacoes_artigo v where v.artigo_id = p_artigo_id and v.pessoa_id = v_uid),
    'avaliacoes', case when v_bastidores then jsonb_build_object(
       'sim', (select count(*) from public.avaliacoes_artigo v where v.artigo_id = p_artigo_id and v.ajudou),
       'nao', (select count(*) from public.avaliacoes_artigo v where v.artigo_id = p_artigo_id and not v.ajudou),
       'comentarios', coalesce((select jsonb_agg(jsonb_build_object('comentario', v.comentario, 'em', v.atualizado_em)
                                                 order by v.atualizado_em desc)
                                  from (select * from public.avaliacoes_artigo v
                                         where v.artigo_id = p_artigo_id and not v.ajudou and v.comentario is not null
                                         order by v.atualizado_em desc limit 50) v), '[]'::jsonb)) end); -- extras: bastidores
end;
$$;

-- Meu trabalho na base (RF-BC08): rascunhos meus e publicados a rever nas
-- categorias em que escrevo, até 50 de cada.
create or replace function public.ler_meu_trabalho_na_base()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- meu trabalho: guarda
    return null;
  end if;
  return jsonb_build_object(
    'rascunhos', coalesce((
      select jsonb_agg(jsonb_build_object('numero', x.numero, 'titulo', x.titulo, 'atualizado_em', x.em) order by x.em desc)
        from (select a.numero, coalesce(r.titulo, a.titulo) as titulo, coalesce(r.atualizado_em, a.atualizado_em) as em
                from public.artigos a left join public.rascunhos_artigo r on r.artigo_id = a.id
               where a.estado <> 'arquivado'
                 and (a.estado = 'rascunho' or r.artigo_id is not null)
                 and coalesce(r.editado_por_id, a.autor_id) = v_uid
                 and privado.pode_ler_artigo(a.id)
               order by 3 desc limit 50) x), '[]'::jsonb),
    'a_rever', coalesce((
      select jsonb_agg(jsonb_build_object('numero', x.numero, 'titulo', x.titulo, 'rever_ate', x.rever_ate) order by x.rever_ate)
        from (select a.numero, a.titulo, a.rever_ate from public.artigos a
               where a.estado = 'publicado' and a.rever_ate is not null and a.rever_ate < current_date
                 and privado.pode_editar_artigo(a.id) and privado.pode_ler_artigo(a.id)
               order by a.rever_ate limit 50) x), '[]'::jsonb));
end;
$$;

revoke execute on function
  public.salvar_artigo_com_comentario(bigint, integer, text, text, text, text, bigint, bigint, text[], boolean, bigint, text, text, text, uuid),
  public.ler_historico_artigo(bigint), public.ler_revisao_artigo(bigint, integer),
  public.restaurar_revisao_artigo(bigint, integer, integer, uuid), public.conferir_selos_artigo(bigint),
  public.definir_rever_ate_artigo(bigint, date, uuid), public.avaliar_artigo(text, boolean, text),
  public.ler_extras_do_artigo(text), public.ler_meu_trabalho_na_base()
  from public, anon, service_role;
grant execute on function
  public.salvar_artigo_com_comentario(bigint, integer, text, text, text, text, bigint, bigint, text[], boolean, bigint, text, text, text, uuid),
  public.ler_historico_artigo(bigint), public.ler_revisao_artigo(bigint, integer),
  public.restaurar_revisao_artigo(bigint, integer, integer, uuid), public.conferir_selos_artigo(bigint),
  public.definir_rever_ate_artigo(bigint, date, uuid), public.avaliar_artigo(text, boolean, text),
  public.ler_extras_do_artigo(text), public.ler_meu_trabalho_na_base()
  to authenticated;
