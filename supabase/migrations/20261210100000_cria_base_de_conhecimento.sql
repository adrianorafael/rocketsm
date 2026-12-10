-- ---------------------------------------------------------------------
-- 20261210100000_cria_base_de_conhecimento.sql
-- Spec 0010: base de conhecimento no servidor, sem telas (RF-K01 a RF-K20).
--
--   1. Colunas novas em artigos (slug, resumo, palavras-chave, serviço,
--      campos do erro conhecido, versão de trava, versão publicada,
--      arquivamento, duplicação, revisão pedida e o vetor de busca
--      completo) e em categorias_conhecimento (ordem, ícone, grupo dono).
--   2. Tabelas novas, cada uma com RLS, as restritivas _mfa e
--      _demo_isolado e as políticas no mesmo arquivo:
--      categorias_conhecimento_portais, versoes_artigo (imutável),
--      rascunhos_artigo (a próxima versão em edição) e vinculos_artigo.
--   3. Funções de acesso (RF-327: em KB, "atender" é criar, editar,
--      publicar e arquivar artigos das categorias do grupo; "ler" é ler
--      rascunhos e arquivados).
--   4. Guardas do banco, que leem dados e não quem chama: transições do
--      artigo (rascunho, publicado, arquivado), requisitos da publicação,
--      erro conhecido ligado a PRB não cancelado e um só publicado por PRB,
--      árvore de categorias com dois níveis, versão imutável.
--   5. Vetor de busca (título A, palavras-chave B, resumo C, corpo e
--      campos do erro conhecido D) mantido por gatilho: array_to_string é
--      stable no Postgres 16 e não entra em coluna gerada.
--
-- A leitura de artigos pela sessão muda em 20261210100100 (migração
-- própria para a Prova 12) e as RPCs ficam em 20261210100200.
--
-- R10: aditiva. Colunas novas anuláveis ou com padrão; a coluna gerada
-- busca continua igual. Linhas antigas recebem slug pelo número e o vetor
-- novo. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Colunas novas
-- ---------------------------------------------------------------------
alter table public.categorias_conhecimento
  add column if not exists ordem    integer not null default 0 check (ordem between 0 and 10000),
  add column if not exists icone    text    check (icone ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(icone) <= 40),
  -- Grupo dono (RF-327): quem atende KB por ele cria, edita, publica e arquiva.
  add column if not exists grupo_id bigint  references public.grupos (id) on delete set null;
create index if not exists idx_categorias_conhecimento_grupo on public.categorias_conhecimento (grupo_id);

alter table public.artigos
  add column if not exists slug              text        check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  add column if not exists resumo            text        check (char_length(resumo) <= 500),
  add column if not exists palavras_chave    text[]      not null default '{}'
                                                         check (cardinality(palavras_chave) <= 20),
  add column if not exists servico_id        bigint      references public.servicos (id) on delete set null,
  add column if not exists sintomas          text        check (char_length(sintomas) <= 10000),
  add column if not exists causa             text        check (char_length(causa) <= 10000),
  add column if not exists contorno          text        check (char_length(contorno) <= 10000),
  -- Trava otimista das RPCs (RN-018 aplicada ao artigo).
  add column if not exists versao            integer     not null default 1 check (versao >= 1),
  -- Número da última versão publicada (RN-721); nulo antes da primeira.
  add column if not exists versao_publicada  integer     check (versao_publicada >= 1),
  -- Data da última revisão (RF-280): a última publicação ou restauração.
  add column if not exists revisado_em       timestamptz,
  add column if not exists arquivado_em      timestamptz,
  add column if not exists arquivado_por_id  uuid        references public.perfis (id) on delete set null,
  add column if not exists duplicado_de_id   bigint      references public.artigos (id) on delete set null,
  -- Faixa "revise o erro conhecido" quando o PRB fecha (RF-284).
  add column if not exists revisao_pedida_em timestamptz,
  add column if not exists busca_texto       tsvector;
create unique index if not exists uq_artigos_slug on public.artigos (slug) where slug is not null;
create index if not exists idx_artigos_servico on public.artigos (servico_id);
create index if not exists idx_artigos_busca_texto on public.artigos using gin (busca_texto);
-- RN-725: um PRB tem no máximo um artigo de erro conhecido publicado.
create unique index if not exists uq_artigos_erro_conhecido_publicado on public.artigos (problema_id)
  where erro_conhecido and estado = 'publicado';

-- ---------------------------------------------------------------------
-- 2. Tabelas novas
-- ---------------------------------------------------------------------
-- Categoria associada a portais (RF-282): só aparece na navegação deles.
create table if not exists public.categorias_conhecimento_portais (
  categoria_id bigint not null references public.categorias_conhecimento (id) on delete cascade,
  portal_id    bigint not null references public.portais (id) on delete cascade,
  primary key (categoria_id, portal_id)
);
alter table public.categorias_conhecimento_portais enable row level security;
create index if not exists idx_categorias_conhecimento_portais_portal on public.categorias_conhecimento_portais (portal_id);

-- Versão publicada (RN-721, RF-287): uma linha por publicação ou
-- restauração, nunca alterada. Sem chave estrangeira para pessoa e
-- categoria: um "set null" viraria update, que o gatilho recusa (o
-- padrão de versoes_notas_privadas). Some só em cascata do artigo
-- (lote de demonstração).
create table if not exists public.versoes_artigo (
  id              bigint      generated always as identity primary key,
  artigo_id       bigint      not null references public.artigos (id) on delete cascade,
  numero_versao   integer     not null check (numero_versao >= 1),
  titulo          text        not null check (char_length(titulo) between 1 and 200),
  resumo          text        check (char_length(resumo) <= 500),
  corpo           text        not null check (char_length(corpo) between 1 and 100000),
  palavras_chave  text[]      not null default '{}',
  sintomas        text        check (char_length(sintomas) <= 10000),
  causa           text        check (char_length(causa) <= 10000),
  contorno        text        check (char_length(contorno) <= 10000),
  categoria_id    bigint,
  visibilidade    text        not null check (visibilidade in ('interno', 'portal', 'publico')),
  autor_id        uuid,
  restaurada_de   integer     check (restaurada_de >= 1),
  publicado_em    timestamptz not null default now(),
  constraint uq_versoes_artigo unique (artigo_id, numero_versao)
);
alter table public.versoes_artigo enable row level security;
create or replace trigger trg_versoes_artigo_imutavel before update on public.versoes_artigo
  for each row execute function privado.bloquear_alteracao_append_only();

-- Próxima versão em edição de um artigo publicado (RN-721): leitores
-- continuam na versão publicada até a próxima publicação.
create table if not exists public.rascunhos_artigo (
  artigo_id       bigint      primary key references public.artigos (id) on delete cascade,
  titulo          text        not null check (char_length(titulo) between 1 and 200),
  resumo          text        check (char_length(resumo) <= 500),
  corpo           text        not null check (char_length(corpo) between 1 and 100000),
  palavras_chave  text[]      not null default '{}' check (cardinality(palavras_chave) <= 20),
  sintomas        text        check (char_length(sintomas) <= 10000),
  causa           text        check (char_length(causa) <= 10000),
  contorno        text        check (char_length(contorno) <= 10000),
  categoria_id    bigint      references public.categorias_conhecimento (id) on delete set null,
  servico_id      bigint      references public.servicos (id) on delete set null,
  editado_por_id  uuid        references public.perfis (id) on delete set null,
  atualizado_em   timestamptz not null default now()
);
alter table public.rascunhos_artigo enable row level security;

-- Vínculo do artigo com INC, RITM ou PRB (RN-728, RF-286).
create table if not exists public.vinculos_artigo (
  id                  bigint      generated always as identity primary key,
  artigo_id           bigint      not null references public.artigos (id) on delete cascade,
  tarefa_id           bigint      not null references public.tarefas (id) on delete cascade,
  usado_na_resolucao  boolean     not null default false,
  vinculado_por_id    uuid        references public.perfis (id) on delete set null,
  criado_em           timestamptz not null default now(),
  constraint uq_vinculos_artigo unique (artigo_id, tarefa_id)
);
alter table public.vinculos_artigo enable row level security;
create index if not exists idx_vinculos_artigo_tarefa on public.vinculos_artigo (tarefa_id);

-- ---------------------------------------------------------------------
-- 3. Funções de acesso. STABLE, security definer, search_path vazio, como
-- as da migração 20261205120500: leem sem RLS e servem às políticas sem
-- recursão.
-- ---------------------------------------------------------------------
-- Nível KB da pessoa pelo grupo dono da categoria (RF-327), em número:
-- 0 nenhum (ou categoria sem grupo, ou a pessoa fora dele), 1 ler, 2
-- atender, 3 ler todos (que, como nos registros, atende os do grupo).
create or replace function privado.nivel_artigo_na_categoria(p_categoria_id bigint) returns smallint
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.nivel_grupo_tipo(c.grupo_id, 'artigo')
      from public.categorias_conhecimento c
     where c.id = p_categoria_id and c.grupo_id is not null
       and c.grupo_id = any (privado.meus_grupos())), 0)::smallint;
$$;

-- Bastidores do artigo (rascunho, arquivado, próxima versão): autor
-- atendente, quem lê KB pelo grupo da categoria, administrador e auditor.
create or replace function privado.le_bastidores_artigo(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.usuario_ativo() and (
         privado.papeis_atuais() && array['administrador', 'auditor']::text[]
      or (privado.eh_atendente()
          and (a.autor_id = (select auth.uid()) or privado.nivel_artigo_na_categoria(a.categoria_id) >= 1)))
      from public.artigos a where a.id = p_artigo_id), false);
$$;

-- Leitura interna (RN-722): todo atendente lê o publicado, inclusive o
-- interno; os bastidores seguem a função anterior.
create or replace function privado.pode_ler_artigo_interno(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.le_bastidores_artigo(p_artigo_id)
      or (privado.eh_atendente()
          and exists (select 1 from public.artigos a where a.id = p_artigo_id and a.estado = 'publicado'));
$$;

-- Editar o conteúdo (RN-720, RF-327): administrador; ou atendente que
-- atende KB pelo grupo da categoria; ou o autor atendente do rascunho
-- ainda sem categoria. Arquivado não se edita (RN-729).
create or replace function privado.pode_editar_artigo(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.usuario_ativo() and a.estado <> 'arquivado' and (
         privado.tem_papel('administrador')
      or (privado.eh_atendente()
          and (privado.nivel_artigo_na_categoria(a.categoria_id) >= 2
               or (a.categoria_id is null and a.autor_id = (select auth.uid())))))
      from public.artigos a where a.id = p_artigo_id), false);
$$;

-- Publicar (RN-720, workflows-por-tipo.md seção 8): quem edita, com a
-- categoria escolhida; visibilidade pública só o coordenador do grupo da
-- categoria ou o administrador (RN-053); erro conhecido só o coordenador
-- do grupo do PRB ou o administrador (RN-203, RN-207).
create or replace function privado.pode_publicar_artigo(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.pode_editar_artigo(a.id) and (
         privado.tem_papel('administrador')
      or (privado.nivel_artigo_na_categoria(a.categoria_id) >= 2
          and (a.visibilidade <> 'publico'
               or privado.coordena_grupo((select c.grupo_id from public.categorias_conhecimento c where c.id = a.categoria_id)))
          and (not a.erro_conhecido
               or privado.coordena_grupo((select t.grupo_atribuido_id from public.tarefas t where t.id = a.problema_id)))))
      from public.artigos a where a.id = p_artigo_id), false);
$$;

-- Arquivar (workflows-por-tipo.md seção 8): autor, coordenador do grupo da
-- categoria ou administrador; erro conhecido de PRB ainda aberto, só o
-- coordenador do grupo do PRB ou o administrador.
create or replace function privado.pode_arquivar_artigo(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.usuario_ativo() and a.estado <> 'arquivado' and (
         privado.tem_papel('administrador')
      or (privado.eh_atendente()
          and (a.autor_id = (select auth.uid())
               or privado.coordena_grupo((select c.grupo_id from public.categorias_conhecimento c where c.id = a.categoria_id)))
          and (not a.erro_conhecido or a.estado = 'rascunho'
               or coalesce((select t.estado in ('fechado', 'cancelado') from public.tarefas t where t.id = a.problema_id), true)
               or privado.coordena_grupo((select t.grupo_atribuido_id from public.tarefas t where t.id = a.problema_id)))))
      from public.artigos a where a.id = p_artigo_id), false);
$$;

-- Linhas do lote de demonstração (RN-665), pela chave do artigo e do portal.
create or replace function privado.artigo_do_lote(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.artigos a where a.id = p_artigo_id and a.lote_demo_id is not null);
$$;
create or replace function privado.portal_do_lote(p_portal_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.portais p where p.id = p_portal_id and p.lote_demo_id is not null);
$$;

-- Público do portal para outra pessoa (RN-728: o link na nota pública só
-- vale se o solicitante e o beneficiário abrem o artigo). Mesma regra de
-- privado.alcanca_portal, com os grupos dela (diretos e os filhos
-- visíveis ao pai, P-017).
create or replace function privado.pessoa_alcanca_portal(p_usuario_id uuid, p_portal_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.perfis u where u.id = p_usuario_id and u.ativo and u.anonimizado_em is null)
     and exists (
       select 1 from public.portais p
        where p.id = p_portal_id and p.ativo
          and ( exists (select 1 from public.papeis_usuario pu where pu.usuario_id = p_usuario_id and pu.papel = 'administrador')
             or not exists (select 1 from public.publico_portal pp where pp.portal_id = p.id)
             or exists (select 1 from public.publico_portal pp
                         where pp.portal_id = p.id
                           and pp.grupo_id in (select m.grupo_id from public.membros_grupo m where m.usuario_id = p_usuario_id
                                               union
                                               select f.id from public.grupos f
                                                 join public.membros_grupo m on m.grupo_id = f.pai_id
                                                where m.usuario_id = p_usuario_id and f.visivel_para_grupo_pai)) ));
$$;

-- Artigo legível por uma pessoa (RN-722, RN-728): publicado, em portal ou
-- público, ligado a um portal que ela alcança.
create or replace function privado.artigo_legivel_por(p_artigo_id bigint, p_usuario_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.artigos a
      join public.artigos_portais ap on ap.artigo_id = a.id
     where a.id = p_artigo_id and a.estado = 'publicado' and a.visibilidade in ('portal', 'publico')
       and privado.pessoa_alcanca_portal(p_usuario_id, ap.portal_id));
$$;

revoke execute on function privado.nivel_artigo_na_categoria(bigint), privado.le_bastidores_artigo(bigint),
  privado.pode_ler_artigo_interno(bigint), privado.pode_editar_artigo(bigint), privado.pode_publicar_artigo(bigint),
  privado.pode_arquivar_artigo(bigint), privado.artigo_do_lote(bigint), privado.portal_do_lote(bigint),
  privado.pessoa_alcanca_portal(uuid, bigint), privado.artigo_legivel_por(bigint, uuid)
  from public, anon;
-- As políticas chamam estas com a identidade da sessão.
grant execute on function privado.le_bastidores_artigo(bigint), privado.pode_ler_artigo_interno(bigint),
  privado.artigo_do_lote(bigint), privado.portal_do_lote(bigint)
  to authenticated;

-- ---------------------------------------------------------------------
-- 4. Guardas do banco
-- ---------------------------------------------------------------------
-- Transições do artigo (workflows-por-tipo.md seção 8, RN-729). A mesma
-- tabela de lib/dominio/conhecimento/maquina.ts, provada pelas fixtures de
-- tests/fixtures/conhecimento-casos.json.
create or replace function privado.transicao_artigo_valida(p_de text, p_para text) returns boolean
language sql immutable set search_path = ''
as $$
  select (p_de, p_para) in (('rascunho', 'publicado'), ('rascunho', 'arquivado'), ('publicado', 'arquivado'));
$$;

-- Termo de busca e de sugestão (RN-760, RN-726): mesmas regras de
-- lib/dominio/conhecimento/busca.ts. Devolve o termo aparado, ou nulo.
create or replace function privado.termo_de_busca(p_termo text, p_minimo integer) returns text
language sql immutable set search_path = ''
as $$
  select case when char_length(t) between p_minimo and 200 then t end
    from (select btrim(regexp_replace(coalesce(p_termo, ''), '\s+', ' ', 'g')) as t) x;
$$;

-- Consulta de prefixo a partir das palavras do termo, nunca do texto cru
-- (cada palavra entre aspas; separa por espaço e pontuação, que não
-- dependem da localidade para letras acentuadas). p_ou: qualquer palavra
-- (sugestão, RN-726); senão todas (busca). p_pesos restringe as partes
-- (sugestão: título, palavras-chave e resumo).
create or replace function privado.consulta_de_prefixo(p_termo text, p_ou boolean, p_pesos text default '')
returns tsquery
language sql stable set search_path = ''
as $$
  select case when count(*) = 0 then null
    else to_tsquery('public.feedsm_portugues'::regconfig,
                    string_agg(quote_literal(w) || ':*' || p_pesos, case when p_ou then ' | ' else ' & ' end))
    end
    from (select w from regexp_split_to_table(lower(coalesce(p_termo, '')), '[[:space:][:punct:]]+') w
           where w <> '' limit 12) x;
$$;

-- Slug do título (RF-017): minúsculas sem acento, hífens, até 80
-- caracteres. Mapa fixo de acentos: não depende do unaccent nem da
-- localidade do banco.
create or replace function privado.slug_do_titulo(p_titulo text) returns text
language sql immutable set search_path = ''
as $$
  select coalesce(nullif(btrim(left(s, 80), '-'), ''), 'artigo')
    from (select btrim(regexp_replace(
                   translate(lower(coalesce(p_titulo, '')),
                             'áàâãäåéèêëíìîïóòôõöúùûüçñýÿÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑÝ',
                             'aaaaaaeeeeiiiiooooouuuucnyyaaaaaaeeeeiiiiooooouuuucny'),
                   '[^a-z0-9]+', '-', 'g'), '-') as s) x;
$$;

-- Vetor de busca completo e slug inicial (antes de gravar).
create or replace function privado.preparar_artigo() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.slug is null then
    new.slug := lower(new.numero);
  end if;
  new.busca_texto :=
       setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(new.titulo, '')), 'A')
    || setweight(to_tsvector('public.feedsm_portugues'::regconfig, array_to_string(new.palavras_chave, ' ')), 'B')
    || setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(new.resumo, '')), 'C')
    || setweight(to_tsvector('public.feedsm_portugues'::regconfig,
                             concat_ws(' ', new.corpo, new.sintomas, new.causa, new.contorno)), 'D');
  return new;
end;
$$;
revoke execute on function privado.preparar_artigo() from public, anon, authenticated;
-- Depois de trg_artigos_numero (ordem alfabética): o número já existe.
create or replace trigger trg_artigos_preparar before insert or update on public.artigos
  for each row execute function privado.preparar_artigo();

-- Linhas antigas: vetor novo (o gatilho acima preenche) e slug pelo
-- número, antes das guardas e da trilha (na primeira aplicação elas ainda
-- não existem; na segunda, nenhuma linha casa).
update public.artigos set slug = coalesce(slug, lower(numero)) where busca_texto is null or slug is null;

-- Guardas de dados (valem para RPC, Data API e dono): transição pelo
-- grafo; publicar exige título, corpo e categoria (RN-720); erro conhecido
-- exige PRB de verdade e não cancelado (RN-725); arquivado não muda
-- (RN-729), salvo a marca de revisão gravada pelo sistema.
create or replace function privado.conferir_artigo() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_prb record;
begin
  if tg_op = 'UPDATE' and old.estado = 'arquivado'
     and (new.estado, new.titulo, new.corpo, new.resumo, new.palavras_chave, new.categoria_id, new.servico_id,
          new.visibilidade, new.erro_conhecido, new.problema_id, new.sintomas, new.causa, new.contorno, new.slug)
         is distinct from
         (old.estado, old.titulo, old.corpo, old.resumo, old.palavras_chave, old.categoria_id, old.servico_id,
          old.visibilidade, old.erro_conhecido, old.problema_id, old.sintomas, old.causa, old.contorno, old.slug) then
    raise exception 'artigo arquivado não muda' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.estado is distinct from old.estado
     and not privado.transicao_artigo_valida(old.estado, new.estado) then
    raise exception 'transição de artigo inválida' using errcode = '23514';
  end if;
  if new.problema_id is not null and (tg_op = 'INSERT' or new.problema_id is distinct from old.problema_id) then
    select t.tipo, t.estado into v_prb from public.tarefas t where t.id = new.problema_id;
    if v_prb.tipo is distinct from 'problema' then
      raise exception 'erro conhecido só se liga a problema' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.estado = 'publicado'
     and (old.estado <> 'publicado' or new.versao_publicada is distinct from old.versao_publicada) then
    if new.categoria_id is null or btrim(new.titulo) = '' or btrim(new.corpo) = '' then
      raise exception 'publicar exige título, corpo e categoria' using errcode = '23514';
    end if;
    if new.erro_conhecido then
      select t.estado into v_prb from public.tarefas t where t.id = new.problema_id;
      if v_prb.estado is null or v_prb.estado = 'cancelado' then
        raise exception 'erro conhecido exige problema não cancelado' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_artigo() from public, anon, authenticated;
create or replace trigger trg_artigos_conferir before insert or update on public.artigos
  for each row execute function privado.conferir_artigo();

-- Árvore de categorias com dois níveis (RF-282): o pai não tem pai, e
-- categoria com filhas não vira filha.
create or replace function privado.conferir_categoria_conhecimento() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.pai_id is not null then
    if new.pai_id = new.id
       or exists (select 1 from public.categorias_conhecimento c where c.id = new.pai_id and c.pai_id is not null)
       or (tg_op = 'UPDATE' and exists (select 1 from public.categorias_conhecimento f where f.pai_id = new.id)) then
      raise exception 'categoria de conhecimento tem dois níveis' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_categoria_conhecimento() from public, anon, authenticated;
create or replace trigger trg_categorias_conhecimento_niveis before insert or update on public.categorias_conhecimento
  for each row execute function privado.conferir_categoria_conhecimento();

-- Trilha (RN-723: quem mudou a visibilidade, de qual para qual). O corpo e
-- os textos longos ficam nas versões; a trilha guarda os metadados.
create or replace trigger trg_auditoria_artigos after insert or update or delete on public.artigos
  for each row execute function privado.registrar_auditoria('corpo', 'sintomas', 'causa', 'contorno', 'busca_texto', 'versao');
create or replace trigger trg_auditoria_categorias_conhecimento after insert or update or delete on public.categorias_conhecimento
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_vinculos_artigo after insert or update or delete on public.vinculos_artigo
  for each row execute function privado.registrar_auditoria();


-- ---------------------------------------------------------------------
-- 5. Privilégios e políticas das tabelas novas. Nenhuma escrita direta:
-- tudo passa pelas RPCs de 20261210100200.
-- ---------------------------------------------------------------------
revoke all on public.categorias_conhecimento_portais, public.versoes_artigo, public.rascunhos_artigo,
  public.vinculos_artigo from public, anon, authenticated;
grant select on public.categorias_conhecimento_portais, public.versoes_artigo, public.rascunhos_artigo,
  public.vinculos_artigo to authenticated;
grant select on public.categorias_conhecimento_portais to anon;

do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['categorias_conhecimento_portais', 'versoes_artigo', 'rascunhos_artigo', 'vinculos_artigo'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_mfa', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using ((select privado.mfa_satisfeito()))',
      v_tabela || '_mfa', v_tabela);
  end loop;
end;
$$;

drop policy if exists categorias_conhecimento_portais_select on public.categorias_conhecimento_portais;
create policy categorias_conhecimento_portais_select on public.categorias_conhecimento_portais
  for select to authenticated
  using (privado.alcanca_portal(portal_id) or (select privado.eh_atendente()));
drop policy if exists categorias_conhecimento_portais_select_anon on public.categorias_conhecimento_portais;
create policy categorias_conhecimento_portais_select_anon on public.categorias_conhecimento_portais
  for select to anon
  using (exists (select 1 from public.portais p where p.id = portal_id and p.publico and p.ativo));
drop policy if exists categorias_conhecimento_portais_demo_isolado on public.categorias_conhecimento_portais;
create policy categorias_conhecimento_portais_demo_isolado on public.categorias_conhecimento_portais
  as restrictive for all to authenticated
  using (not (select privado.perfil_demo_isolado()) or privado.portal_do_lote(portal_id))
  with check (not (select privado.perfil_demo_isolado()) or privado.portal_do_lote(portal_id));

drop policy if exists versoes_artigo_select on public.versoes_artigo;
create policy versoes_artigo_select on public.versoes_artigo
  for select to authenticated using (privado.pode_ler_artigo_interno(artigo_id));
drop policy if exists rascunhos_artigo_select on public.rascunhos_artigo;
create policy rascunhos_artigo_select on public.rascunhos_artigo
  for select to authenticated using (privado.le_bastidores_artigo(artigo_id));
-- RN-724: o vínculo só aparece a quem abre o registro.
drop policy if exists vinculos_artigo_select on public.vinculos_artigo;
create policy vinculos_artigo_select on public.vinculos_artigo
  for select to authenticated
  using (privado.pode_ver_tarefa(tarefa_id) and privado.pode_ler_artigo_interno(artigo_id));

do $$
declare
  v_par text[];
  v_cond text;
begin
  foreach v_par slice 1 in array array[
    ['versoes_artigo', 'privado.artigo_do_lote(artigo_id)'],
    ['rascunhos_artigo', 'privado.artigo_do_lote(artigo_id)'],
    ['vinculos_artigo', '(privado.artigo_do_lote(artigo_id) and privado.tarefa_do_lote(tarefa_id))']]
  loop
    v_cond := 'not (select privado.perfil_demo_isolado()) or ' || v_par[2];
    execute format('drop policy if exists %I on public.%I', v_par[1] || '_demo_isolado', v_par[1]);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
      v_par[1] || '_demo_isolado', v_par[1], v_cond, v_cond);
  end loop;
end;
$$;

-- Categorias no portal público (RF-017, RF-282): o visitante lê as
-- categorias ativas ligadas a um portal público e ativo.
grant select (id, nome, pai_id, ordem, icone, ativo) on public.categorias_conhecimento to anon;
drop policy if exists categorias_conhecimento_select_anon on public.categorias_conhecimento;
create policy categorias_conhecimento_select_anon on public.categorias_conhecimento
  for select to anon
  using (ativo and exists (select 1 from public.categorias_conhecimento_portais cp
                             join public.portais p on p.id = cp.portal_id
                            where cp.categoria_id = categorias_conhecimento.id and p.publico and p.ativo));
