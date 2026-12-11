-- ---------------------------------------------------------------------
-- 20261213100000_amplia_configuracao_de_processo.sql
-- Spec 0013: o que a configuração da instalação e do processo precisa no
-- esquema antes das RPCs (20261213100100).
--
--   1. Regras com porta TypeScript (duas portas, fixtures comuns em
--      tests/fixtures/configuracao-casos.json): valor do parâmetro, matriz
--      completa, hierarquia de categoria e avaliação do checklist.
--   2. Trava otimista (RN-533 b): atualizado_em nas listas editadas linha
--      a linha; a matriz usa o hash do conteúdo.
--   3. Colunas novas: sistemas do serviço, os quatro últimos caracteres da
--      URL do Teams e a data da conclusão do go-live.
--   4. Tabelas novas (versões da matriz e confirmações do go-live), cada
--      uma com RLS, as restritivas _mfa e _demo_isolado e leitura por
--      administrador e auditor. Nenhuma escrita direta.
--   5. Guardas de dado (valem para o dono): hierarquia de categoria e
--      grupo e dono do serviço. O valor do parâmetro tem migração própria
--      (20261213100200, Prova 15).
--   6. Trilha das listas que ainda não tinham (RN-533 c).
--
-- R10: só colunas com padrão, tabelas, funções e gatilhos novos; nenhuma
-- coluna removida, nenhuma assinatura muda. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Regras puras (porta TypeScript em lib/dominio/configuracao/)
-- ---------------------------------------------------------------------
-- Valor do parâmetro (RF-344, painel 3.11; divergências 1 e 11 da spec).
-- Devolve nulo quando vale, ou o motivo: chave (desconhecida), inteiro
-- (não é inteiro), faixa, lista (lista de tipos malformada) ou ativo (tipo
-- de conteúdo ativo). Porta: motivoDoParametroInvalido.
create or replace function privado.parametro_invalido(p_chave text, p_valor jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_minimo integer;
  v_maximo integer;
  v_numero numeric;
  v_tipos text[];
begin
  if p_chave = 'anexo_tipos_permitidos' then
    if p_valor is null or jsonb_typeof(p_valor) <> 'array' then
      return 'lista';
    end if;
    if exists (select 1 from jsonb_array_elements(p_valor) e where jsonb_typeof(e) <> 'string') then
      return 'lista';
    end if;
    select coalesce(array_agg(e), '{}') into v_tipos from jsonb_array_elements_text(p_valor) e;
    if cardinality(v_tipos) not between 1 and 50
       or exists (select 1 from unnest(v_tipos) t where t !~ '^[a-z]+/[a-z0-9][a-z0-9.+-]{0,99}$')
       or (select count(distinct t) from unnest(v_tipos) t) <> cardinality(v_tipos) then
      return 'lista';
    end if;
    if v_tipos && array['text/html', 'application/xhtml+xml', 'image/svg+xml', 'text/javascript',
                        'application/javascript', 'application/x-msdownload']::text[] then
      return 'ativo';
    end if;
    return null;
  end if;
  select f.minimo, f.maximo into v_minimo, v_maximo
    from (values ('incidente_dias_confirmacao', 1, 10), ('anexo_tamanho_maximo_mb', 1, 25),
                 ('itens_por_pagina', 10, 100), ('carrinho_validade_dias', 1, 90),
                 ('nota_janela_edicao_minutos', 1, 60)) f (chave, minimo, maximo)
   where f.chave = p_chave;
  if not found then
    return 'chave';
  end if;
  if p_valor is null or jsonb_typeof(p_valor) <> 'number' then
    return 'inteiro';
  end if;
  v_numero := (p_valor #>> '{}')::numeric;
  if v_numero <> trunc(v_numero) then
    return 'inteiro';
  end if;
  if v_numero < v_minimo or v_numero > v_maximo then
    return 'faixa';
  end if;
  return null;
end;
$$;

-- Matriz completa (RF-350, RN-300): as nove combinações, cada uma uma vez,
-- com prioridade P1 a P4. Porta: matrizDePrioridadeValida.
create or replace function privado.matriz_prioridade_valida(p_celulas jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_typeof(p_celulas) = 'array'
    and jsonb_array_length(p_celulas) = 9
    and not exists (select 1 from jsonb_array_elements(p_celulas) c
                     where jsonb_typeof(c) <> 'object'
                        or coalesce(c ->> 'impacto', '') not in ('alto', 'medio', 'baixo')
                        or coalesce(c ->> 'urgencia', '') not in ('alta', 'media', 'baixa')
                        or coalesce(c ->> 'prioridade', '') not in ('P1', 'P2', 'P3', 'P4'))
    and (select count(distinct (c ->> 'impacto') || ':' || (c ->> 'urgencia')) from jsonb_array_elements(p_celulas) c) = 9,
    false);
$$;

-- Hierarquia de categoria (RF-338, divergência 2): nulo quando vale, ou o
-- motivo na ordem ciclo, tipo, pai_inativo, profundidade. p_nivel_do_pai é
-- 0 sem pai; p_altura_abaixo é 0 para a folha. Porta:
-- hierarquiaDeCategoriaValida.
create or replace function privado.hierarquia_de_categoria_valida(
  p_nivel_do_pai integer, p_altura_abaixo integer, p_pai_mesmo_tipo boolean, p_pai_ativo boolean, p_cria_ciclo boolean)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_cria_ciclo then 'ciclo'
    when p_nivel_do_pai > 0 and not p_pai_mesmo_tipo then 'tipo'
    when p_nivel_do_pai > 0 and not p_pai_ativo then 'pai_inativo'
    when p_nivel_do_pai + 1 + p_altura_abaixo > 3 then 'profundidade'
  end;
$$;

-- Avaliação do checklist de go-live (RF-353, RN-544, RN-548; divergências
-- 7 a 10). Recebe os fatos e devolve cada item com o tipo e a situação, na
-- ordem da tela, e se pode concluir. Fato ausente reprova (falha fechada).
-- Porta: avaliarChecklist.
create or replace function privado.avaliar_go_live(p_fatos jsonb) returns jsonb
language sql immutable set search_path = ''
as $$
  with f as (
    select coalesce((p_fatos ->> 'nome_configurado')::boolean, false) as nome,
           coalesce((p_fatos ->> 'bootstrap_concluido')::boolean, false) as bootstrap,
           coalesce((p_fatos ->> 'administradores_ativos')::integer, 0) as administradores,
           coalesce((p_fatos ->> 'mfa_administradores')::boolean, false) as mfa,
           coalesce((p_fatos ->> 'permite_demo')::boolean, true) as permite_demo,
           coalesce((p_fatos ->> 'modo_demo_ativo')::boolean, true) as modo_demo,
           coalesce((p_fatos ->> 'lotes_demo_ativos')::integer, 1) as lotes,
           coalesce((p_fatos ->> 'encarregado')::boolean, false) as encarregado,
           coalesce((p_fatos ->> 'bases_legais_confirmadas')::boolean, false) as bases,
           coalesce((p_fatos ->> 'chaves_sem_validade')::integer, 1) as chaves,
           array(select jsonb_array_elements_text(coalesce(p_fatos -> 'confirmados', '[]'::jsonb))) as confirmados
  ),
  itens as (
    select x.ordem, x.item, x.tipo, x.ok
      from f, lateral (values
        (1, 'nome_da_empresa', 'automatico', f.nome),
        (2, 'primeiro_administrador', 'automatico', f.bootstrap),
        (3, 'segundo_administrador', 'automatico', f.administradores >= 2),
        (4, 'mfa_administradores', 'automatico', f.mfa),
        (5, 'demonstracao_bloqueada', 'automatico', not f.permite_demo and not f.modo_demo and f.lotes = 0),
        (6, 'politica_de_privacidade', 'automatico', f.encarregado and f.bases),
        (7, 'chaves_com_validade', 'automatico', f.chaves = 0),
        (8, 'backup_agendado', 'manual', 'backup_agendado' = any (f.confirmados)),
        (9, 'restauracao_ensaiada', 'manual', 'restauracao_ensaiada' = any (f.confirmados)),
        (10, 'dominio_de_email', 'manual', 'dominio_de_email' = any (f.confirmados)),
        (11, 'gancho_de_token', 'manual', 'gancho_de_token' = any (f.confirmados)),
        (12, 'retencao_revisada', 'manual', 'retencao_revisada' = any (f.confirmados)),
        (13, 'login_revisado', 'manual', 'login_revisado' = any (f.confirmados))
      ) x (ordem, item, tipo, ok)
  )
  select jsonb_build_object(
    'itens', (select jsonb_agg(jsonb_build_object('item', i.item, 'tipo', i.tipo, 'ok', i.ok) order by i.ordem) from itens i),
    'concluivel', (select bool_and(i.ok) from itens i));
$$;

revoke execute on function privado.parametro_invalido(text, jsonb), privado.matriz_prioridade_valida(jsonb),
  privado.hierarquia_de_categoria_valida(integer, integer, boolean, boolean, boolean), privado.avaliar_go_live(jsonb)
  from public, anon;
grant execute on function privado.parametro_invalido(text, jsonb), privado.matriz_prioridade_valida(jsonb),
  privado.hierarquia_de_categoria_valida(integer, integer, boolean, boolean, boolean), privado.avaliar_go_live(jsonb)
  to authenticated;

-- Hash do conteúdo da matriz (RN-533 b): a trava da gravação inteira.
create or replace function privado.hash_matriz_prioridade() returns text
language sql stable security definer set search_path = ''
as $$
  select md5(coalesce(string_agg(m.impacto || ':' || m.urgencia || ':' || m.prioridade, ',' order by m.impacto, m.urgencia), ''))
    from public.matriz_prioridade m;
$$;
revoke execute on function privado.hash_matriz_prioridade() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Trava otimista nas listas editadas linha a linha (divergência 3)
-- ---------------------------------------------------------------------
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['estados_por_tipo', 'motivos_espera', 'codigos_resolucao', 'motivos_cancelamento',
                                  'categorias_registro', 'servicos'] loop
    execute format('alter table public.%I add column if not exists atualizado_em timestamptz not null default now()', v_tabela);
    execute format('create or replace trigger %I before update on public.%I '
                   'for each row execute function privado.definir_atualizado_em()', 'trg_' || v_tabela || '_atualizado_em', v_tabela);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Colunas novas
-- ---------------------------------------------------------------------
-- RF-338: sistemas afetados como lista simples ligada ao serviço.
alter table public.servicos add column if not exists sistemas text[] not null default '{}';
do $$ begin
  alter table public.servicos add constraint ck_servicos_sistemas check (cardinality(sistemas) <= 50);
exception when duplicate_object then null; end $$;

-- RF-341: o painel mostra só os quatro últimos caracteres da URL do Teams;
-- o resto fica cifrado (ADR 0023). Fora do grant de leitura da sessão.
alter table public.grupos add column if not exists canal_teams_url_final text;
do $$ begin
  alter table public.grupos add constraint ck_grupos_teams_final check (
    (canal_teams_url_final is null or canal_teams_url_final ~ '^[!-~]{4}$')
    and (canal_teams_url_final is null) = (canal_teams_url_cifrada is null));
exception when duplicate_object then null; end $$;

-- RF-353: quando o go-live foi concluído (fora do grant de leitura). Quem
-- concluiu fica na trilha de instalacao: coluna de pessoa em instalacao, que
-- todo logado lê sem a restritiva do lote, derrubaria o x014p (REV-014).
alter table public.instalacao add column if not exists go_live_concluido_em timestamptz;

-- ---------------------------------------------------------------------
-- 4. Tabelas novas
-- ---------------------------------------------------------------------
-- RF-350: cada gravação da matriz com mudança vira uma versão, com a matriz
-- inteira (divergência 4). A vigente na migração é a versão 1.
create table if not exists public.versoes_matriz_prioridade (
  id          bigint      generated always as identity primary key,
  celulas     jsonb       not null check (privado.matriz_prioridade_valida(celulas)),
  criado_por  uuid        references public.perfis (id) on delete set null,
  criado_em   timestamptz not null default now()
);
alter table public.versoes_matriz_prioridade enable row level security;
create index if not exists idx_versoes_matriz_criado_por on public.versoes_matriz_prioridade (criado_por);
insert into public.versoes_matriz_prioridade (celulas)
select jsonb_agg(jsonb_build_object('impacto', m.impacto, 'urgencia', m.urgencia, 'prioridade', m.prioridade)
                 order by m.impacto, m.urgencia)
  from public.matriz_prioridade m
 where not exists (select 1 from public.versoes_matriz_prioridade)
having count(*) = 9;

-- RF-353: confirmação dos itens manuais do checklist, com nome e data.
create table if not exists public.confirmacoes_go_live (
  item           text        primary key check (item in ('backup_agendado', 'restauracao_ensaiada', 'dominio_de_email',
                                                         'gancho_de_token', 'retencao_revisada', 'login_revisado')),
  confirmado_por uuid        references public.perfis (id) on delete set null,
  confirmado_em  timestamptz not null default now(),
  observacao     text        check (char_length(observacao) <= 300)
);
alter table public.confirmacoes_go_live enable row level security;
create index if not exists idx_confirmacoes_go_live_por on public.confirmacoes_go_live (confirmado_por);

revoke all on public.versoes_matriz_prioridade, public.confirmacoes_go_live from public, anon, authenticated;
grant select on public.versoes_matriz_prioridade, public.confirmacoes_go_live to authenticated;

do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['versoes_matriz_prioridade', 'confirmacoes_go_live'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_mfa', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using ((select privado.mfa_satisfeito()))',
      v_tabela || '_mfa', v_tabela);
    execute format('drop policy if exists %I on public.%I', v_tabela || '_demo_isolado', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated '
      || 'using (not (select privado.perfil_demo_isolado())) with check (not (select privado.perfil_demo_isolado()))',
      v_tabela || '_demo_isolado', v_tabela);
    execute format('drop policy if exists %I on public.%I', v_tabela || '_select', v_tabela);
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select privado.usuario_ativo()) '
      || 'and (select privado.papeis_atuais()) && array[''administrador'', ''auditor'']::text[])',
      v_tabela || '_select', v_tabela);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Guardas de dado
-- ---------------------------------------------------------------------
-- Categoria (RF-338, RN-030; divergências 2, 15 e 16): tipo imutável;
-- pai do mesmo tipo, ativo e sem ciclo quando muda; até três níveis com a
-- subárvore; sensível com grupo de atendimento ativo; não desativa com
-- subcategoria ativa.
create or replace function privado.conferir_categoria() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_pai record;
  v_atual bigint;
  v_nivel integer := 0;
  v_altura integer := 0;
  v_ciclo boolean := false;
  v_passos integer := 0;
  v_motivo text;
begin
  if tg_op = 'UPDATE' and new.tipo <> old.tipo then
    raise exception 'tipo da categoria não muda' using errcode = '23514';
  end if;
  select null::text as tipo, null::boolean as ativo into v_pai;
  if new.pai_id is not null then
    select c.tipo, c.ativo into v_pai from public.categorias_registro c where c.id = new.pai_id;
    v_atual := new.pai_id;
    while v_atual is not null and v_passos < 50 loop
      if tg_op = 'UPDATE' and v_atual = new.id then
        v_ciclo := true;
        exit;
      end if;
      v_nivel := v_nivel + 1;
      v_passos := v_passos + 1;
      select c.pai_id into v_atual from public.categorias_registro c where c.id = v_atual;
    end loop;
  end if;
  if tg_op = 'UPDATE' and not v_ciclo then
    with recursive abaixo (id, nivel) as (
      select c.id, 1 from public.categorias_registro c where c.pai_id = new.id
      union all
      select c.id, a.nivel + 1 from public.categorias_registro c join abaixo a on c.pai_id = a.id where a.nivel < 10)
    select coalesce(max(nivel), 0) into v_altura from abaixo;
  end if;
  v_motivo := privado.hierarquia_de_categoria_valida(
    v_nivel, v_altura, new.pai_id is null or v_pai.tipo = new.tipo,
    new.pai_id is null or coalesce(v_pai.ativo, false) or (tg_op = 'UPDATE' and new.pai_id is not distinct from old.pai_id),
    v_ciclo);
  if v_motivo is not null then
    raise exception 'hierarquia de categoria: %', v_motivo using errcode = '23514';
  end if;
  if new.sensivel and (tg_op = 'INSERT' or not old.sensivel or new.grupo_restrito_id is distinct from old.grupo_restrito_id)
     and not exists (select 1 from public.grupos g
                      where g.id = new.grupo_restrito_id and g.ativo and g.finalidade = 'atendimento') then
    raise exception 'grupo da categoria sensível' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and old.ativo and not new.ativo
     and exists (select 1 from public.categorias_registro c where c.pai_id = new.id and c.ativo) then
    raise exception 'subcategoria ativa' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_categoria() from public, anon, authenticated;
drop trigger if exists trg_categorias_registro_conferir on public.categorias_registro;
create trigger trg_categorias_registro_conferir before insert or update on public.categorias_registro
  for each row execute function privado.conferir_categoria();

-- Serviço (RF-338, RN-028): grupo de suporte de atendimento ativo e dono
-- ativo, conferidos só quando mudam (o dado antigo continua lendo).
create or replace function privado.conferir_servico() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.grupo_suporte_id is not null
     and (tg_op = 'INSERT' or new.grupo_suporte_id is distinct from old.grupo_suporte_id)
     and not exists (select 1 from public.grupos g
                      where g.id = new.grupo_suporte_id and g.ativo and g.finalidade = 'atendimento') then
    raise exception 'grupo de suporte' using errcode = '23514';
  end if;
  if new.dono_id is not null
     and (tg_op = 'INSERT' or new.dono_id is distinct from old.dono_id)
     and not exists (select 1 from public.perfis p where p.id = new.dono_id and p.ativo and p.anonimizado_em is null) then
    raise exception 'dono do serviço' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_servico() from public, anon, authenticated;
drop trigger if exists trg_servicos_conferir on public.servicos;
create trigger trg_servicos_conferir before insert or update on public.servicos
  for each row execute function privado.conferir_servico();

-- ---------------------------------------------------------------------
-- 6. Trilha (RN-533 c): as listas que ainda não tinham e as tabelas novas
-- ---------------------------------------------------------------------
create or replace trigger trg_auditoria_estados_por_tipo after insert or update or delete on public.estados_por_tipo
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_motivos_espera after insert or update or delete on public.motivos_espera
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_categorias_registro after insert or update or delete on public.categorias_registro
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_servicos after insert or update or delete on public.servicos
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_versoes_matriz after insert or update or delete on public.versoes_matriz_prioridade
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_confirmacoes_go_live after insert or update or delete on public.confirmacoes_go_live
  for each row execute function privado.registrar_auditoria();
