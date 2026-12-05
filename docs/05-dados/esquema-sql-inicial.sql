-- =====================================================================
-- NOTA (2026-12-05, spec 0002): a fonte canônica do banco agora é
-- supabase/migrations/. Este arquivo virou referência histórica: foi
-- cortado em migrações por seção, sem reordenar instruções, e o pg_dump
-- --schema-only dos dois caminhos saiu idêntico. Mudança de banco entra
-- como migração nova, não aqui. Para ensaiar este arquivo:
-- qa/banco/rodar.sh --docs
-- =====================================================================
-- FeedSM: esquema SQL inicial
-- RASCUNHO DA FASE 1. NAO E MIGRACAO.
--
-- Propósito: fixar nomes, tipos, chaves, índices, funções de numeração,
-- auditoria imutável, estado derivado da REQ e a habilitação de RLS em
-- todas as tabelas, para que o modelo de dados (modelo-de-dados.md) e as
-- políticas (politicas-rls.md) falem da mesma coisa. Na Fase 4 este
-- arquivo é quebrado em migrações versionadas do Supabase CLI
-- (supabase/migrations/<timestamp>_<descricao>.sql), cada tabela nova com
-- RLS, grants e políticas no mesmo arquivo (regra P13 da skill) e o
-- caminho expandir, migrar, contrair (R10).
--
-- Convenções (skill development-pattern-for-web-apps, schema.sql.template):
--   1. Domínio fechado em text + CHECK ou tabela de domínio, nunca ENUM.
--   2. RLS ligada logo depois de cada CREATE TABLE.
--   3. Índice em toda chave estrangeira e em toda coluna usada por política.
--   4. Datas em timestamptz (UTC); fuso de exibição vem de instalacao.fuso.
--   5. Funções security definer ficam no schema "privado" (não exposto na
--      Data API), com set search_path = '' e nomes qualificados.
--   6. Sem tenant_id (D-022: single-tenant por instalação).
--   7. Senha nunca fica no app: usuários vivem em auth.users (Supabase Auth).
--
-- Desvios conscientes da skill (cada um vira ADR, ver relatório):
--   a. perfis NÃO apaga em cascata a partir de auth.users: registros de
--      atendimento pertencem à empresa; o titular é anonimizado
--      (retencao-e-lgpd.md, RN-612, RN-615 e RN-616).
--   b. O papel anon lê o catálogo de portais públicos (P-007), por grants de
--      coluna e políticas próprias (politicas-rls.md, seção 6).
--   c. A autorização das políticas lê papéis e grupos de TABELAS, por funções
--      STABLE; o claim no JWT serve à interface (autenticacao-e-papeis.md).
--
--   d. Rotas de integração usam o papel Postgres feedsm_integracao, sem
--      BYPASSRLS, com políticas por origem (P-021, politicas-rls.md, seção 8).
--
-- Testado em: 2026-12-05, Postgres 16.15 local com stubs mínimos dos schemas
-- auth, storage e realtime; aplicado duas vezes seguidas junto com os blocos
-- de politicas-rls.md e exercitado por 479 verificações da bateria (Fase 2,
-- quatro rodadas da revisão independente e RN-717) e 141 dos ataques da revisora, todas
-- passando (politicas-rls.md, seção 11.3; rodar com qa/banco/rodar.sh). Não
-- testado contra um projeto Supabase real.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensões e schemas
-- ---------------------------------------------------------------------
-- pgcrypto fornece digest() para o hash dos tokens de integração.
-- No Supabase ela já vem instalada no schema "extensions" (a verificar no
-- projeto: supabase.com/docs/guides/database/extensions).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Busca sem acento (ADR 0024, SD-133): configuração public.feedsm_portugues,
-- cópia de portuguese com o dicionário unaccent antes de portuguese_stem.
-- Criada de forma condicional: se a extensão unaccent não estiver disponível
-- (disponibilidade no Supabase a verificar em
-- supabase.com/docs/guides/database/extensions), a configuração nasce igual
-- a portuguese, sem tirar acento, e as colunas geradas continuam válidas; a
-- migração seguinte acrescenta o mapeamento quando a extensão existir. O
-- dicionário é procurado pelo schema em que a extensão o criou.
do $$
declare
  v_schema_dic text;
begin
  if exists (select 1 from pg_available_extensions where name = 'unaccent') then
    create extension if not exists unaccent with schema extensions;
  end if;
  if not exists (select 1 from pg_ts_config c join pg_namespace n on n.oid = c.cfgnamespace
                  where c.cfgname = 'feedsm_portugues' and n.nspname = 'public') then
    create text search configuration public.feedsm_portugues (copy = pg_catalog.portuguese);
  end if;
  select n.nspname into v_schema_dic
    from pg_ts_dict d join pg_namespace n on n.oid = d.dictnamespace
   where d.dictname = 'unaccent' limit 1;
  if v_schema_dic is not null then
    execute format('alter text search configuration public.feedsm_portugues '
                   'alter mapping for hword, hword_part, word with %I.unaccent, pg_catalog.portuguese_stem',
                   v_schema_dic);
  end if;
end $$;

-- Schema privado: funções auxiliares de RLS, gatilhos e sequências.
-- Não entra na lista de schemas expostos da Data API.
create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, anon, service_role;

-- ---------------------------------------------------------------------
-- 1. Funções utilitárias sem dependência de tabela
-- ---------------------------------------------------------------------
-- Identificador de correlação da requisição (SD-081, observabilidade): a
-- camada de dados grava set_config('feedsm.id_correlacao', <uuid>, true) na
-- transação; colunas id_correlacao usam esta função como padrão. Valor
-- ausente ou malformado vira nulo, sem erro.
create or replace function privado.id_correlacao_atual() returns uuid
language plpgsql stable
set search_path = ''
as $$
declare
  v_txt text := nullif(btrim(current_setting('feedsm.id_correlacao', true)), '');
begin
  if v_txt is null or v_txt !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  return v_txt::uuid;
end;
$$;
grant execute on function privado.id_correlacao_atual() to authenticated, anon, service_role;

create or replace function privado.definir_atualizado_em() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Instalação, marca e parâmetros
-- ---------------------------------------------------------------------
-- Linha única (id sempre true). Configurações da instalação e identidade
-- visual da instalação (a de cada portal fica em portais).
create table if not exists public.instalacao (
  id                        boolean     primary key default true check (id),
  nome_empresa              text        not null check (char_length(nome_empresa) between 1 and 120),
  nome_exibido              text        not null default 'FeedSM' check (char_length(nome_exibido) between 1 and 60),
  fuso                      text        not null default 'America/Sao_Paulo',
  idioma                    text        not null default 'pt-BR' check (idioma in ('pt-BR')),
  logo_caminho              text        check (char_length(logo_caminho) <= 500),
  favicon_caminho           text        check (char_length(favicon_caminho) <= 500),
  cor_primaria              text        not null default '#1F4E79' check (cor_primaria ~ '^#[0-9A-Fa-f]{6}$'),
  cor_secundaria            text        not null default '#F2A900' check (cor_secundaria ~ '^#[0-9A-Fa-f]{6}$'),
  remetente_email_nome      text        check (char_length(remetente_email_nome) <= 80),
  dpo_nome                  text        check (char_length(dpo_nome) <= 120),
  dpo_email                 text        check (char_length(dpo_email) <= 254),
  mfa_obrigatorio_papeis    text[]      not null default '{}',
  login_senha_ativo         boolean     not null default true,
  login_google_ativo        boolean     not null default false,
  login_microsoft_ativo     boolean     not null default false,
  login_saml_ativo          boolean     not null default false,
  dominios_sso              text[]      not null default '{}',
  provisionamento_jit       boolean     not null default false,
  convites_ativos           boolean     not null default true,
  retencao_registros_anos   smallint    not null default 5 check (retencao_registros_anos between 1 and 20),
  retencao_auditoria_anos   smallint    not null default 5 check (retencao_auditoria_anos between 1 and 20),
  retencao_logs_dias        smallint    not null default 90 check (retencao_logs_dias between 7 and 730),
  retencao_notificacoes_dias smallint   not null default 180 check (retencao_notificacoes_dias between 7 and 730),
  modo_demo_ativo           boolean     not null default false,
  -- Instalação dedicada à demonstração (RN-657, RN-665). Falso = instalação
  -- mista: perfil do lote só alcança dado do lote (REV-014, passa_trava_sensivel).
  demo_dedicada             boolean     not null default false,
  -- Padrões citados no painel (painel-de-administracao.md): grupo que recebe
  -- o que chega sem grupo e comitê de mudanças padrão. FKs na seção 4.
  grupo_padrao_atendimento_id bigint,
  grupo_cab_padrao_id       bigint,
  bootstrap_concluido_em    timestamptz,
  criado_em                 timestamptz not null default now(),
  atualizado_em             timestamptz not null default now()
);
alter table public.instalacao enable row level security;
create or replace trigger trg_instalacao_atualizado_em before update on public.instalacao
  for each row execute function privado.definir_atualizado_em();

-- Parâmetros gerais chave/valor (prazo de confirmação do INC, itens por
-- página, limite de anexo etc.).
create table if not exists public.parametros (
  chave         text        primary key check (char_length(chave) between 1 and 100),
  valor         jsonb       not null,
  descricao     text        check (char_length(descricao) <= 300),
  atualizado_em timestamptz not null default now()
);
alter table public.parametros enable row level security;
create or replace trigger trg_parametros_atualizado_em before update on public.parametros
  for each row execute function privado.definir_atualizado_em();

-- ---------------------------------------------------------------------
-- 3. Modo demonstração (P-008): lotes rastreáveis
-- ---------------------------------------------------------------------
create table if not exists public.lotes_demo (
  id             uuid        primary key default gen_random_uuid(),
  descricao      text        not null check (char_length(descricao) between 1 and 200),
  estado         text        not null default 'carregando'
                             check (estado in ('carregando', 'ativo', 'removendo', 'removido', 'falhou')),
  carregado_por  uuid,
  carregado_em   timestamptz not null default now(),
  removido_em    timestamptz,
  totais         jsonb       not null default '{}'::jsonb
);
alter table public.lotes_demo enable row level security;

-- ---------------------------------------------------------------------
-- 4. Pessoas: perfis, papéis, grupos
-- ---------------------------------------------------------------------
-- Perfil ligado a auth.users pelo mesmo id. ON DELETE RESTRICT: apagar o
-- usuário do Auth não pode levar junto os registros de atendimento. A
-- remoção de titular é anonimização (retencao-e-lgpd.md).
create table if not exists public.perfis (
  id              uuid        primary key references auth.users (id) on delete restrict,
  nome            text        not null check (char_length(nome) between 1 and 120),
  email           text        not null check (char_length(email) between 3 and 254),
  telefone        text        check (char_length(telefone) <= 30),
  cargo           text        check (char_length(cargo) <= 120),
  departamento    text        check (char_length(departamento) <= 120),
  localidade      text        check (char_length(localidade) <= 120),
  gestor_id       uuid        references public.perfis (id) on delete set null,
  vip             boolean     not null default false,
  ativo           boolean     not null default true,
  desativado_em   timestamptz,
  anonimizado_em  timestamptz,
  origem          text        not null default 'manual'
                              check (origem in ('manual', 'convite', 'csv', 'sso_jit', 'seed', 'demo')),
  nome_exibicao   text        check (char_length(nome_exibicao) <= 120),
  foto_caminho    text        check (char_length(foto_caminho) <= 300),
  -- Preferências (RN-765 a RN-769). A cookie de tema não guarda dado pessoal.
  pagina_inicial  text        not null default 'feed' check (pagina_inicial in ('feed', 'paineis', 'portal')),
  painel_inicial  text        not null default 'meu_trabalho' check (painel_inicial in ('meu_trabalho', 'operacional')),
  portal_inicial_id bigint,
  tema            text        not null default 'sistema' check (tema in ('claro', 'escuro', 'sistema')),
  densidade       text        not null default 'confortavel' check (densidade in ('confortavel', 'compacta')),
  fuso            text,
  lote_demo_id    uuid        references public.lotes_demo (id) on delete cascade,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
alter table public.perfis enable row level security;
create unique index if not exists uq_perfis_email on public.perfis (lower(email)) where anonimizado_em is null;
create index if not exists idx_perfis_gestor on public.perfis (gestor_id);
create index if not exists idx_perfis_lote_demo on public.perfis (lote_demo_id) where lote_demo_id is not null;
create index if not exists idx_perfis_nome_trgm on public.perfis (lower(nome));
create or replace trigger trg_perfis_atualizado_em before update on public.perfis
  for each row execute function privado.definir_atualizado_em();

-- Papéis de fábrica (P-013). Todo usuário tem "solicitante" implícito; a
-- tabela guarda os papéis adicionais. Fonte de verdade para a RLS.
create table if not exists public.papeis_usuario (
  usuario_id   uuid        not null references public.perfis (id) on delete cascade,
  papel        text        not null check (papel in ('solicitante', 'agente', 'coordenador',
                                                     'gestor_de_mudancas', 'administrador', 'auditor')),
  concedido_por uuid       references public.perfis (id) on delete set null,
  concedido_em timestamptz not null default now(),
  primary key (usuario_id, papel)
);
alter table public.papeis_usuario enable row level security;
create index if not exists idx_papeis_usuario_papel on public.papeis_usuario (papel);
create index if not exists idx_papeis_usuario_concedido_por on public.papeis_usuario (concedido_por);

create table if not exists public.grupos (
  id                       bigint      generated always as identity primary key,
  nome                     text        not null check (char_length(nome) between 1 and 120),
  descricao                text        check (char_length(descricao) <= 500),
  finalidade               text        not null default 'atendimento'
                                       check (finalidade in ('atendimento', 'aprovacao', 'cab')),
  email                    text        check (char_length(email) <= 254),
  pai_id                   bigint      references public.grupos (id) on delete set null,
  visivel_para_grupo_pai   boolean     not null default false,
  restrito                 boolean     not null default false,
  atribuicao               text        not null default 'manual'
                                       check (atribuicao in ('manual', 'rodizio')),
  -- RF-325: calendário de expediente, canal de chat e SLA de tarefa padrão.
  -- FKs para calendarios e definicoes_sla na seção 6 (criadas depois).
  calendario_id            bigint,
  definicao_sla_padrao_id  bigint,
  canal_chat               text        not null default 'nenhum'
                                       check (canal_chat in ('nenhum', 'slack', 'teams')),
  canal_slack_id           text        check (canal_slack_id ~ '^[A-Z0-9]{8,20}$'),
  -- URL do fluxo do Teams Workflows: segredo recuperável (CTRL-018), cifrado
  -- no servidor e omitido da auditoria.
  canal_teams_url_cifrada  bytea,
  -- Formato da ADR 0023: nonce de 12 bytes e versão da chave de cifragem.
  canal_teams_url_nonce    bytea       check (octet_length(canal_teams_url_nonce) = 12),
  canal_teams_versao_chave smallint    check (canal_teams_versao_chave > 0),
  ativo                    boolean     not null default true,
  lote_demo_id             uuid        references public.lotes_demo (id) on delete cascade,
  criado_em                timestamptz not null default now(),
  atualizado_em            timestamptz not null default now(),
  constraint ck_grupos_pai_diferente check (pai_id is null or pai_id <> id),
  constraint ck_grupos_canal check (
    (canal_chat <> 'slack' or canal_slack_id is not null)
    and (canal_chat <> 'teams' or canal_teams_url_cifrada is not null)),
  constraint ck_grupos_teams_cifra check (
    (canal_teams_url_cifrada is null) = (canal_teams_url_nonce is null)
    and (canal_teams_url_cifrada is null) = (canal_teams_versao_chave is null))
);
alter table public.grupos enable row level security;
create unique index if not exists uq_grupos_nome on public.grupos (lower(nome));
create index if not exists idx_grupos_pai on public.grupos (pai_id);
create index if not exists idx_grupos_lote_demo on public.grupos (lote_demo_id) where lote_demo_id is not null;
create or replace trigger trg_grupos_atualizado_em before update on public.grupos
  for each row execute function privado.definir_atualizado_em();

do $$ begin
  alter table public.instalacao
    add constraint fk_instalacao_grupo_padrao foreign key (grupo_padrao_atendimento_id)
    references public.grupos (id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.instalacao
    add constraint fk_instalacao_grupo_cab foreign key (grupo_cab_padrao_id)
    references public.grupos (id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.membros_grupo (
  grupo_id       bigint      not null references public.grupos (id) on delete cascade,
  usuario_id     uuid        not null references public.perfis (id) on delete cascade,
  eh_coordenador boolean     not null default false,
  recebe_rodizio boolean     not null default true,
  adicionado_em  timestamptz not null default now(),
  primary key (grupo_id, usuario_id)
);
alter table public.membros_grupo enable row level security;
-- usuario_id em primeiro: é a coluna que as funções de RLS filtram.
create index if not exists idx_membros_grupo_usuario on public.membros_grupo (usuario_id, grupo_id);

-- Nível de acesso de um grupo a um tipo de registro (RF-327), quatro níveis:
--   nenhum             : nem os atribuídos ao grupo
--   ler_atribuidos     : lê os atribuídos ao grupo, não altera
--   atender_atribuidos : lê e atende os atribuídos ao grupo (padrão sem linha)
--   ler_todos          : lê todos do tipo e atende os atribuídos ao grupo
-- Sem linha vale atender_atribuidos (premissa da consolidação, relatório).
create table if not exists public.acessos_grupo_tipo (
  grupo_id    bigint not null references public.grupos (id) on delete cascade,
  tipo        text   not null check (tipo in ('requisicao', 'item_requisicao', 'tarefa_catalogo',
                                              'incidente', 'tarefa_incidente', 'problema',
                                              'tarefa_problema', 'mudanca', 'tarefa_mudanca', 'artigo')),
  nivel       text   not null check (nivel in ('nenhum', 'ler_atribuidos', 'atender_atribuidos', 'ler_todos')),
  primary key (grupo_id, tipo)
);
alter table public.acessos_grupo_tipo enable row level security;

create table if not exists public.delegacoes (
  id            bigint      generated always as identity primary key,
  delegante_id  uuid        not null references public.perfis (id) on delete cascade,
  delegado_id   uuid        not null references public.perfis (id) on delete cascade,
  escopo        text        not null default 'aprovacoes' check (escopo in ('aprovacoes')),
  inicio_em     timestamptz not null,
  fim_em        timestamptz not null,
  motivo        text        check (char_length(motivo) <= 300),
  criado_em     timestamptz not null default now(),
  constraint ck_delegacoes_periodo check (fim_em > inicio_em),
  constraint ck_delegacoes_pessoas check (delegante_id <> delegado_id)
);
alter table public.delegacoes enable row level security;
create index if not exists idx_delegacoes_delegado on public.delegacoes (delegado_id, inicio_em, fim_em);
create index if not exists idx_delegacoes_delegante on public.delegacoes (delegante_id);

-- ---------------------------------------------------------------------
-- 5. Domínios configuráveis (rótulos, não listas: P-002)
-- ---------------------------------------------------------------------
create table if not exists public.estados_por_tipo (
  tipo      text     not null,
  estado    text     not null,
  rotulo    text     not null check (char_length(rotulo) between 1 and 60),
  terminal  boolean  not null default false,
  ordem     smallint not null,
  primary key (tipo, estado)
);
alter table public.estados_por_tipo enable row level security;

create table if not exists public.motivos_espera (
  codigo      text    primary key check (codigo in ('aguardando_usuario', 'aguardando_fornecedor',
                                                     'aguardando_mudanca', 'aguardando_aprovacao', 'outro')),
  rotulo      text    not null check (char_length(rotulo) between 1 and 60),
  pausa_sla   boolean not null default true,
  ativo       boolean not null default true
);
alter table public.motivos_espera enable row level security;

create table if not exists public.matriz_prioridade (
  impacto    text not null check (impacto in ('alto', 'medio', 'baixo')),
  urgencia   text not null check (urgencia in ('alta', 'media', 'baixa')),
  prioridade text not null check (prioridade in ('P1', 'P2', 'P3', 'P4')),
  primary key (impacto, urgencia)
);
alter table public.matriz_prioridade enable row level security;

-- Códigos de resolução (RN-163, RF-339): domínio editável. O administrador
-- muda rótulo, inativa e cria códigos; os de sistema (de_sistema) não mudam
-- de valor nem são inativados. incidentes.codigo_resolucao aponta para cá.
create table if not exists public.codigos_resolucao (
  codigo      text     primary key check (codigo ~ '^[a-z][a-z0-9_]{2,59}$'),
  tipo        text     not null default 'incidente' check (tipo in ('incidente', 'problema')),
  rotulo      text     not null check (char_length(rotulo) between 1 and 80),
  de_sistema  boolean  not null default false,
  ativo       boolean  not null default true,
  ordem       smallint not null default 0,
  constraint ck_codigos_resolucao_sistema check (not de_sistema or ativo)
);
alter table public.codigos_resolucao enable row level security;

-- Motivos de cancelamento (RN-118, RF-339): domínio editável por tipo.
create table if not exists public.motivos_cancelamento (
  id          bigint   generated always as identity primary key,
  tipo        text     not null check (tipo in ('requisicao', 'item_requisicao', 'tarefa_catalogo',
                                                'incidente', 'tarefa_incidente', 'problema',
                                                'tarefa_problema', 'mudanca', 'tarefa_mudanca')),
  rotulo      text     not null check (char_length(rotulo) between 1 and 80),
  uso         text     not null default 'ambos' check (uso in ('solicitante', 'agente', 'ambos')),
  exige_texto boolean  not null default false,
  ativo       boolean  not null default true,
  ordem       smallint not null default 0
);
alter table public.motivos_cancelamento enable row level security;
create unique index if not exists uq_motivos_cancelamento on public.motivos_cancelamento (tipo, lower(rotulo));

-- Categoria de incidente pode ser sensível (RN-030): o registro nasce com
-- sensivel = true e grupo_restrito_id da categoria.
create table if not exists public.categorias_registro (
  id        bigint  generated always as identity primary key,
  tipo      text    not null check (tipo in ('incidente', 'problema', 'mudanca', 'item_requisicao')),
  nome      text    not null check (char_length(nome) between 1 and 80),
  pai_id    bigint  references public.categorias_registro (id) on delete restrict,
  sensivel  boolean not null default false,
  grupo_restrito_id bigint references public.grupos (id) on delete restrict,
  ativo     boolean not null default true,
  constraint ck_categorias_registro_sensivel check (not sensivel or grupo_restrito_id is not null)
);
alter table public.categorias_registro enable row level security;
create index if not exists idx_categorias_registro_pai on public.categorias_registro (pai_id);
create index if not exists idx_categorias_registro_grupo_restrito on public.categorias_registro (grupo_restrito_id);
create unique index if not exists uq_categorias_registro on public.categorias_registro (tipo, lower(nome), coalesce(pai_id, 0));

-- CMDB leve: serviço afetado é campo simples. dono_id alimenta a regra de
-- aprovação "dono do serviço" (RN-402) e RF-338.
create table if not exists public.servicos (
  id                bigint  generated always as identity primary key,
  nome              text    not null check (char_length(nome) between 1 and 120),
  descricao         text    check (char_length(descricao) <= 500),
  criticidade       text    not null default 'media' check (criticidade in ('alta', 'media', 'baixa')),
  grupo_suporte_id  bigint  references public.grupos (id) on delete set null,
  dono_id           uuid    references public.perfis (id) on delete set null,
  janela_manutencao text    check (char_length(janela_manutencao) <= 200),
  ativo             boolean not null default true
);
alter table public.servicos enable row level security;
create unique index if not exists uq_servicos_nome on public.servicos (lower(nome));
create index if not exists idx_servicos_grupo on public.servicos (grupo_suporte_id);
create index if not exists idx_servicos_dono on public.servicos (dono_id);

-- ---------------------------------------------------------------------
-- 6. SLA: calendários, feriados, definições, escalonamento
-- ---------------------------------------------------------------------
create table if not exists public.calendarios (
  id        bigint  generated always as identity primary key,
  nome      text    not null check (char_length(nome) between 1 and 80),
  fuso      text    not null default 'America/Sao_Paulo',
  vinte_quatro_sete boolean not null default false,
  ativo     boolean not null default true
);
alter table public.calendarios enable row level security;

create table if not exists public.horarios_expediente (
  calendario_id bigint   not null references public.calendarios (id) on delete cascade,
  dia_semana    smallint not null check (dia_semana between 0 and 6),
  inicio        time     not null,
  fim           time     not null,
  primary key (calendario_id, dia_semana, inicio),
  constraint ck_horarios_intervalo check (fim > inicio)
);
alter table public.horarios_expediente enable row level security;

create table if not exists public.feriados (
  id            bigint generated always as identity primary key,
  calendario_id bigint not null references public.calendarios (id) on delete cascade,
  data          date   not null,
  nome          text   not null check (char_length(nome) between 1 and 80),
  unique (calendario_id, data)
);
alter table public.feriados enable row level security;

create table if not exists public.definicoes_sla (
  id                 bigint      generated always as identity primary key,
  nome               text        not null check (char_length(nome) between 1 and 120),
  tipo_registro      text        not null check (tipo_registro in ('requisicao', 'item_requisicao', 'tarefa_catalogo',
                                              'incidente', 'tarefa_incidente', 'problema',
                                              'tarefa_problema', 'mudanca', 'tarefa_mudanca')),
  nivel              text        not null check (nivel in ('pedido', 'tarefa')),
  metrica            text        not null check (metrica in ('resposta', 'resolucao')),
  prioridade         text        check (prioridade in ('P1', 'P2', 'P3', 'P4')),
  item_catalogo_id   bigint,
  duracao_minutos    integer     not null check (duracao_minutos between 1 and 525600),
  calendario_id      bigint      not null references public.calendarios (id) on delete restrict,
  estados_pausa      text[]      not null default '{em_espera}',
  -- SD-116: 100% é sempre marco; o padrão de fábrica alerta em 50 e 75.
  alerta_percentuais smallint[]  not null default '{50,75}',
  padrao_itil        boolean     not null default false,
  -- RN-326: em 100%, sem responsável, atribui ao coordenador do grupo; cada
  -- definição pode desligar.
  reatribuir_coordenador boolean not null default true,
  ativo              boolean     not null default true,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);
alter table public.definicoes_sla enable row level security;
create index if not exists idx_definicoes_sla_busca on public.definicoes_sla (tipo_registro, prioridade) where ativo;
create index if not exists idx_definicoes_sla_calendario on public.definicoes_sla (calendario_id);
create index if not exists idx_definicoes_sla_item on public.definicoes_sla (item_catalogo_id);
create or replace trigger trg_definicoes_sla_atualizado_em before update on public.definicoes_sla
  for each row execute function privado.definir_atualizado_em();

create table if not exists public.regras_escalonamento (
  id                bigint   generated always as identity primary key,
  definicao_sla_id  bigint   not null references public.definicoes_sla (id) on delete cascade,
  percentual        smallint not null check (percentual between 1 and 200),
  acao              text     not null check (acao in ('notificar_responsavel', 'notificar_coordenador',
                                                       'notificar_grupo', 'reatribuir_grupo', 'subir_prioridade')),
  grupo_alvo_id     bigint   references public.grupos (id) on delete set null,
  ativo             boolean  not null default true
);
alter table public.regras_escalonamento enable row level security;
create index if not exists idx_regras_escalonamento_def on public.regras_escalonamento (definicao_sla_id);
create index if not exists idx_regras_escalonamento_grupo on public.regras_escalonamento (grupo_alvo_id);

-- FKs do grupo para calendário e SLA padrão (RF-325), agora que existem.
do $$ begin
  alter table public.grupos
    add constraint fk_grupos_calendario foreign key (calendario_id) references public.calendarios (id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.grupos
    add constraint fk_grupos_sla_padrao foreign key (definicao_sla_padrao_id) references public.definicoes_sla (id) on delete set null;
exception when duplicate_object then null; end $$;
create index if not exists idx_grupos_calendario on public.grupos (calendario_id);
create index if not exists idx_grupos_sla_padrao on public.grupos (definicao_sla_padrao_id);

-- ---------------------------------------------------------------------
-- 7. Portais, catálogo, formulários, modelos de tarefas, carrinho
-- ---------------------------------------------------------------------
create table if not exists public.portais (
  id               bigint      generated always as identity primary key,
  slug             text        not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  nome             text        not null check (char_length(nome) between 1 and 120),
  descricao        text        check (char_length(descricao) <= 500),
  publico          boolean     not null default false,
  ativo            boolean     not null default true,
  padrao           boolean     not null default false,
  logo_caminho     text        check (char_length(logo_caminho) <= 500),
  imagem_capa_caminho text     check (char_length(imagem_capa_caminho) <= 500),
  cor_primaria     text        check (cor_primaria ~ '^#[0-9A-Fa-f]{6}$'),
  cor_secundaria   text        check (cor_secundaria ~ '^#[0-9A-Fa-f]{6}$'),
  texto_boas_vindas text       check (char_length(texto_boas_vindas) <= 1000),
  lote_demo_id     uuid        references public.lotes_demo (id) on delete cascade,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now()
);
alter table public.portais enable row level security;
create unique index if not exists uq_portais_padrao on public.portais (padrao) where padrao;
create index if not exists idx_portais_publico on public.portais (publico, ativo);
create index if not exists idx_portais_lote_demo on public.portais (lote_demo_id) where lote_demo_id is not null;
create or replace trigger trg_portais_atualizado_em before update on public.portais
  for each row execute function privado.definir_atualizado_em();

-- Slugs antigos (ADR 0026): renomear o slug grava o anterior aqui, e a rota
-- /portais/<slug antigo> responde 301 para o slug atual. Um slug antigo que
-- volta a ser usado por um portal sai desta tabela.
create table if not exists public.slugs_antigos_portal (
  slug           text        primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  portal_id      bigint      not null references public.portais (id) on delete cascade,
  substituido_em timestamptz not null default now()
);
alter table public.slugs_antigos_portal enable row level security;
create index if not exists idx_slugs_antigos_portal on public.slugs_antigos_portal (portal_id);

create or replace function privado.guardar_slug_antigo() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.slugs_antigos_portal where slug = new.slug;
  if tg_op = 'UPDATE' and new.slug <> old.slug then
    insert into public.slugs_antigos_portal (slug, portal_id) values (old.slug, new.id)
    on conflict (slug) do update set portal_id = excluded.portal_id, substituido_em = now();
  end if;
  return null;
end;
$$;
revoke execute on function privado.guardar_slug_antigo() from public, anon, authenticated;
create or replace trigger trg_portais_slug_antigo after insert or update of slug on public.portais
  for each row execute function privado.guardar_slug_antigo();

do $$ begin
  alter table public.perfis
    add constraint fk_perfis_portal_inicial foreign key (portal_inicial_id) references public.portais (id) on delete set null;
exception when duplicate_object then null; end $$;
create index if not exists idx_perfis_portal_inicial on public.perfis (portal_inicial_id);

-- Público de um portal autenticado: se não houver linha, todo usuário logado vê.
create table if not exists public.publico_portal (
  portal_id bigint not null references public.portais (id) on delete cascade,
  grupo_id  bigint not null references public.grupos (id) on delete cascade,
  primary key (portal_id, grupo_id)
);
alter table public.publico_portal enable row level security;
create index if not exists idx_publico_portal_grupo on public.publico_portal (grupo_id);

-- RN-530 (REV-005, terceira rodada): portal com público restrito nunca é
-- público para anônimo. As políticas de anon não leem publico_portal, por
-- isso a contradição é recusada nos dois lados, em qualquer ordem.
create or replace function privado.recusar_portal_publico_restrito() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'portais' then
    if new.publico and exists (select 1 from public.publico_portal pp where pp.portal_id = new.id) then
      raise exception 'portal com público restrito não pode ser público' using errcode = '23514';
    end if;
  elsif exists (select 1 from public.portais p where p.id = new.portal_id and p.publico) then
    raise exception 'portal público não pode ter público restrito' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.recusar_portal_publico_restrito() from public, anon, authenticated;
create or replace trigger trg_portais_publico_restrito before insert or update of publico on public.portais
  for each row execute function privado.recusar_portal_publico_restrito();
create or replace trigger trg_publico_portal_publico before insert or update on public.publico_portal
  for each row execute function privado.recusar_portal_publico_restrito();

create table if not exists public.categorias_catalogo (
  id         bigint   generated always as identity primary key,
  portal_id  bigint   not null references public.portais (id) on delete cascade,
  nome       text     not null check (char_length(nome) between 1 and 80),
  descricao  text     check (char_length(descricao) <= 300),
  icone      text     check (char_length(icone) <= 60),
  ordem      smallint not null default 0,
  ativo      boolean  not null default true
);
alter table public.categorias_catalogo enable row level security;
create index if not exists idx_categorias_catalogo_portal on public.categorias_catalogo (portal_id, ordem);

create table if not exists public.modelos_tarefas (
  id         bigint      generated always as identity primary key,
  nome       text        not null check (char_length(nome) between 1 and 120),
  descricao  text        check (char_length(descricao) <= 500),
  ativo      boolean     not null default true,
  criado_em  timestamptz not null default now()
);
alter table public.modelos_tarefas enable row level security;

-- Etapas com a mesma "ordem" correm em paralelo; ordens maiores esperam as
-- menores (estado "pendente" da tarefa, glossário).
create table if not exists public.etapas_modelo_tarefas (
  id            bigint   generated always as identity primary key,
  modelo_id     bigint   not null references public.modelos_tarefas (id) on delete cascade,
  ordem         smallint not null check (ordem between 1 and 50),
  titulo        text     not null check (char_length(titulo) between 1 and 160),
  descricao     text     check (char_length(descricao) <= 2000),
  grupo_id      bigint   not null references public.grupos (id) on delete restrict,
  condicao      jsonb,
  prazo_minutos integer  check (prazo_minutos > 0)
);
alter table public.etapas_modelo_tarefas enable row level security;
create index if not exists idx_etapas_modelo on public.etapas_modelo_tarefas (modelo_id, ordem);
create index if not exists idx_etapas_grupo on public.etapas_modelo_tarefas (grupo_id);

create table if not exists public.itens_catalogo (
  id                    bigint      generated always as identity primary key,
  nome                  text        not null check (char_length(nome) between 1 and 160),
  descricao_curta       text        check (char_length(descricao_curta) <= 300),
  descricao             text        check (char_length(descricao) <= 10000),
  categoria_id          bigint      references public.categorias_catalogo (id) on delete set null,
  publicado             boolean     not null default false,
  publico_anonimo       boolean     not null default false,
  sensivel              boolean     not null default false,
  grupo_restrito_id     bigint      references public.grupos (id) on delete restrict,
  grupo_padrao_id       bigint      references public.grupos (id) on delete set null,
  modelo_tarefas_id     bigint      references public.modelos_tarefas (id) on delete set null,
  -- Aprovações do item: níveis em niveis_aprovacao (RN-401 a RN-405).
  aprovador_substituto_id uuid      references public.perfis (id) on delete set null,
  -- Disponível pela API (requisicoes:escrever, 07-integracoes). Item
  -- sensível nunca é disponível pela API no MVP.
  disponivel_api        boolean     not null default false,
  versao_formulario_atual_id bigint,
  imagem_caminho        text        check (char_length(imagem_caminho) <= 500),
  lote_demo_id          uuid        references public.lotes_demo (id) on delete cascade,
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  constraint ck_itens_catalogo_sensivel check (not sensivel or grupo_restrito_id is not null),
  constraint ck_itens_catalogo_anonimo check (not publico_anonimo or (publicado and not sensivel)),
  constraint ck_itens_catalogo_api check (not (disponivel_api and sensivel))
);
alter table public.itens_catalogo enable row level security;
create index if not exists idx_itens_catalogo_categoria on public.itens_catalogo (categoria_id);
create index if not exists idx_itens_catalogo_publicado on public.itens_catalogo (publicado, publico_anonimo);
create index if not exists idx_itens_catalogo_grupo_restrito on public.itens_catalogo (grupo_restrito_id);
create index if not exists idx_itens_catalogo_grupo_padrao on public.itens_catalogo (grupo_padrao_id);
create index if not exists idx_itens_catalogo_modelo on public.itens_catalogo (modelo_tarefas_id);
create index if not exists idx_itens_catalogo_substituto on public.itens_catalogo (aprovador_substituto_id);
create index if not exists idx_itens_catalogo_lote_demo on public.itens_catalogo (lote_demo_id) where lote_demo_id is not null;
create or replace trigger trg_itens_catalogo_atualizado_em before update on public.itens_catalogo
  for each row execute function privado.definir_atualizado_em();

do $$ begin
  alter table public.definicoes_sla
    add constraint fk_definicoes_sla_item foreign key (item_catalogo_id) references public.itens_catalogo (id) on delete cascade;
exception when duplicate_object then null; end $$;

-- Um item pode aparecer em vários portais.
create table if not exists public.itens_catalogo_portais (
  item_catalogo_id bigint not null references public.itens_catalogo (id) on delete cascade,
  portal_id        bigint not null references public.portais (id) on delete cascade,
  primary key (item_catalogo_id, portal_id)
);
alter table public.itens_catalogo_portais enable row level security;
create index if not exists idx_itens_catalogo_portais_portal on public.itens_catalogo_portais (portal_id);

-- Quem vê e quem pode solicitar. Sem linha: todo usuário logado vê e solicita.
create table if not exists public.acessos_item_catalogo (
  item_catalogo_id bigint  not null references public.itens_catalogo (id) on delete cascade,
  grupo_id         bigint  not null references public.grupos (id) on delete cascade,
  pode_ver         boolean not null default true,
  pode_solicitar   boolean not null default true,
  primary key (item_catalogo_id, grupo_id)
);
alter table public.acessos_item_catalogo enable row level security;
create index if not exists idx_acessos_item_catalogo_grupo on public.acessos_item_catalogo (grupo_id);

-- Grupos com acesso sensível (RF-330): lista explícita por item sensível ou
-- por categoria sensível, além do grupo_restrito_id principal. A lista
-- prevalece sobre "ler todos do tipo" e sobre herança de hierarquia.
create table if not exists public.grupos_acesso_sensivel (
  id                bigint generated always as identity primary key,
  item_catalogo_id  bigint references public.itens_catalogo (id) on delete cascade,
  categoria_id      bigint references public.categorias_registro (id) on delete cascade,
  grupo_id          bigint not null references public.grupos (id) on delete cascade,
  constraint ck_grupos_acesso_sensivel_alvo check ((item_catalogo_id is null) <> (categoria_id is null))
);
alter table public.grupos_acesso_sensivel enable row level security;
create unique index if not exists uq_grupos_sensivel_item on public.grupos_acesso_sensivel (item_catalogo_id, grupo_id) where item_catalogo_id is not null;
create unique index if not exists uq_grupos_sensivel_categoria on public.grupos_acesso_sensivel (categoria_id, grupo_id) where categoria_id is not null;
create index if not exists idx_grupos_sensivel_grupo on public.grupos_acesso_sensivel (grupo_id);

-- Níveis de aprovação (RN-401, RN-404, RN-405): de um item de catálogo ou de
-- um tipo e risco de mudança (RN-265 a RN-268). Níveis correm em série; dentro
-- do nível, as APR correm em paralelo segundo o modo.
create table if not exists public.niveis_aprovacao (
  id                bigint   generated always as identity primary key,
  item_catalogo_id  bigint   references public.itens_catalogo (id) on delete cascade,
  tipo_mudanca      text     check (tipo_mudanca in ('normal', 'emergencial')),
  risco_mudanca     text     check (risco_mudanca in ('alto', 'medio', 'baixo')),
  nivel             smallint not null check (nivel between 1 and 10),
  modo              text     not null check (modo in ('todos', 'qualquer_um', 'maioria')),
  prazo_horas       smallint not null default 48 check (prazo_horas between 1 and 720),
  -- RN-426, RN-591: aprovação que exige justificativa nunca é decidida pelo chat.
  exige_justificativa boolean not null default false,
  ativo             boolean  not null default true,
  constraint ck_niveis_aprovacao_alvo check ((item_catalogo_id is null) <> (tipo_mudanca is null))
);
alter table public.niveis_aprovacao enable row level security;
create unique index if not exists uq_niveis_aprovacao_item on public.niveis_aprovacao (item_catalogo_id, nivel) where item_catalogo_id is not null;
create unique index if not exists uq_niveis_aprovacao_mudanca on public.niveis_aprovacao (tipo_mudanca, coalesce(risco_mudanca, ''), nivel) where tipo_mudanca is not null;

-- Regras do nível (RN-402): quem é designado. Uma regra de grupo gera uma APR
-- por membro ativo.
create table if not exists public.regras_aprovacao (
  id               bigint generated always as identity primary key,
  nivel_id         bigint not null references public.niveis_aprovacao (id) on delete cascade,
  tipo_aprovador   text   not null check (tipo_aprovador in ('gestor_beneficiario', 'gestor_solicitante',
                                                             'dono_servico', 'grupo', 'pessoa_fixa')),
  grupo_id         bigint references public.grupos (id) on delete restrict,
  pessoa_id        uuid   references public.perfis (id) on delete restrict,
  servico_id       bigint references public.servicos (id) on delete restrict,
  constraint ck_regras_aprovacao_alvo check (
    (tipo_aprovador = 'grupo') = (grupo_id is not null)
    and (tipo_aprovador = 'pessoa_fixa') = (pessoa_id is not null)
    and (tipo_aprovador = 'dono_servico' or servico_id is null))
);
alter table public.regras_aprovacao enable row level security;
create index if not exists idx_regras_aprovacao_nivel on public.regras_aprovacao (nivel_id);
create index if not exists idx_regras_aprovacao_grupo on public.regras_aprovacao (grupo_id);
create index if not exists idx_regras_aprovacao_pessoa on public.regras_aprovacao (pessoa_id);
create index if not exists idx_regras_aprovacao_servico on public.regras_aprovacao (servico_id);

-- Rascunho editável das variáveis. Ao publicar, vira uma versão imutável.
create table if not exists public.variaveis_item (
  id                bigint   generated always as identity primary key,
  item_catalogo_id  bigint   not null references public.itens_catalogo (id) on delete cascade,
  nome_tecnico      text     not null check (nome_tecnico ~ '^[a-z][a-z0-9_]{0,59}$'),
  rotulo            text     not null check (char_length(rotulo) between 1 and 160),
  ajuda             text     check (char_length(ajuda) <= 500),
  tipo              text     not null check (tipo in ('texto', 'texto_longo', 'numero', 'data', 'data_hora',
                                                       'escolha_unica', 'escolha_multipla', 'sim_nao',
                                                       'usuario', 'grupo', 'email', 'anexo')),
  obrigatoria       boolean  not null default false,
  sensivel          boolean  not null default false,
  ordem             smallint not null default 0,
  opcoes            jsonb,
  validacao         jsonb,
  condicao_visibilidade jsonb,
  unique (item_catalogo_id, nome_tecnico)
);
alter table public.variaveis_item enable row level security;
create index if not exists idx_variaveis_item on public.variaveis_item (item_catalogo_id, ordem);

create table if not exists public.versoes_formulario (
  id                bigint      generated always as identity primary key,
  item_catalogo_id  bigint      not null references public.itens_catalogo (id) on delete cascade,
  versao            integer     not null check (versao > 0),
  definicao         jsonb       not null check (jsonb_typeof(definicao) = 'array'),
  publicado_por     uuid        references public.perfis (id) on delete set null,
  publicado_em      timestamptz not null default now(),
  unique (item_catalogo_id, versao)
);
alter table public.versoes_formulario enable row level security;
create index if not exists idx_versoes_formulario_publicado_por on public.versoes_formulario (publicado_por);

do $$ begin
  alter table public.itens_catalogo
    add constraint fk_itens_catalogo_versao_atual foreign key (versao_formulario_atual_id)
    references public.versoes_formulario (id) on delete set null;
exception when duplicate_object then null; end $$;
create index if not exists idx_itens_catalogo_versao_atual on public.itens_catalogo (versao_formulario_atual_id);

create table if not exists public.carrinhos (
  id          bigint      generated always as identity primary key,
  usuario_id  uuid        not null references public.perfis (id) on delete cascade,
  portal_id   bigint      not null references public.portais (id) on delete cascade,
  criado_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (usuario_id, portal_id)
);
alter table public.carrinhos enable row level security;
create index if not exists idx_carrinhos_portal on public.carrinhos (portal_id);
create or replace trigger trg_carrinhos_atualizado_em before update on public.carrinhos
  for each row execute function privado.definir_atualizado_em();

create table if not exists public.itens_carrinho (
  id                   bigint      generated always as identity primary key,
  carrinho_id          bigint      not null references public.carrinhos (id) on delete cascade,
  item_catalogo_id     bigint      not null references public.itens_catalogo (id) on delete cascade,
  versao_formulario_id bigint      not null references public.versoes_formulario (id) on delete cascade,
  beneficiario_id      uuid        not null references public.perfis (id) on delete cascade,
  quantidade           smallint    not null default 1 check (quantidade between 1 and 50),
  respostas            jsonb       not null default '{}'::jsonb check (jsonb_typeof(respostas) = 'object'),
  criado_em            timestamptz not null default now()
);
alter table public.itens_carrinho enable row level security;
create index if not exists idx_itens_carrinho_carrinho on public.itens_carrinho (carrinho_id);
create index if not exists idx_itens_carrinho_item on public.itens_carrinho (item_catalogo_id);
create index if not exists idx_itens_carrinho_versao on public.itens_carrinho (versao_formulario_id);
create index if not exists idx_itens_carrinho_beneficiario on public.itens_carrinho (beneficiario_id);

-- ---------------------------------------------------------------------
-- 8. Integrações (origens antes de tarefas, por causa da FK)
-- ---------------------------------------------------------------------
-- Conta de integração (P-013, RN-551, RN-556): cada chave de API, origem de
-- webhook e caixa de e-mail de entrada é uma linha. Desenho de
-- 07-integracoes/entrada-api-webhooks-email.md, seções 1.1, 2.2, 3.1 e 6.1.
-- Chave de API e token de cabeçalho: só prefixo (8 caracteres, localiza e
-- exibe) e hash_chave = SHA-256 do valor inteiro (RN-553, CTRL-006).
-- Segredo HMAC ou Basic: recuperável, guardado cifrado (RN-565, CTRL-018).
create table if not exists public.origens_integracao (
  id                 bigint      generated always as identity primary key,
  nome               text        not null check (char_length(nome) between 1 and 120),
  -- 'chat': app do Slack instalado (SD-022); a assinatura de cada interação é
  -- conferida com o Signing Secret guardado em instalacoes_slack.
  tipo               text        not null check (tipo in ('api_rest', 'webhook_generico', 'alertmanager',
                                                          'grafana', 'email', 'chat')),
  modo_autenticacao  text        not null check (modo_autenticacao in ('chave_api', 'token_cabecalho',
                                                                      'hmac_sha256', 'basic', 'provedor_email',
                                                                      'assinatura_slack')),
  identificador_publico text     unique check (identificador_publico ~ '^whk_[A-Za-z0-9]{10,32}$'),
  prefixo            text        check (prefixo ~ '^[A-Z0-9]{8}$'),
  hash_chave         bytea       check (octet_length(hash_chave) = 32),
  -- Prova de origem (REV-008): SHA-256 do segredo em claro (HMAC, basic,
  -- provedor de e-mail, signing secret do Slack). A rota, depois de conferir a
  -- assinatura, grava o segredo em feedsm.origem_prova na transação, e
  -- privado.origem_atual() só aceita a origem se o hash bater. Para chave_api
  -- e token_cabecalho a prova é a própria chave, conferida com hash_chave.
  hash_prova         bytea       check (octet_length(hash_prova) = 32),
  segredo_cifrado    bytea,
  -- ADR 0023: nonce de 12 bytes e versão da chave do segredo recuperável.
  segredo_nonce      bytea       check (octet_length(segredo_nonce) = 12),
  versao_chave       smallint    check (versao_chave > 0),
  escopos            text[]      not null default '{incidentes:escrever}'
                                 check (cardinality(escopos) > 0 and escopos <@ array[
                                   'incidentes:ler', 'incidentes:escrever', 'notas_publicas:escrever',
                                   'notas_privadas:ler', 'notas_privadas:escrever', 'requisicoes:escrever',
                                   'requisicoes:ler', 'registros:status', 'chat:acoes']::text[]),
  -- Escopo sensível exige a marcação "equivalente a agente" (RN-558).
  equivalente_agente boolean     not null default false,
  -- Grupos alcançados: lista em grupos_origem_integracao ou todos, marcado
  -- explicitamente (RN-556).
  todos_os_grupos    boolean     not null default false,
  responsavel_id     uuid        not null references public.perfis (id) on delete restrict,
  -- Solicitante padrão (P-024, RN-551): usuário real, obrigatório para ativar
  -- origem de webhook.
  solicitante_padrao_id uuid     references public.perfis (id) on delete restrict,
  grupo_padrao_id    bigint      references public.grupos (id) on delete set null,
  -- Caixa de e-mail (seção 6 de 07).
  endereco_email     text        unique check (char_length(endereco_email) <= 254),
  portal_id          bigint      references public.portais (id) on delete set null,
  tipo_registro_criado text      not null default 'incidente' check (tipo_registro_criado in ('incidente', 'item_requisicao')),
  politica_remetente text        not null default 'quarentena' check (politica_remetente in ('quarentena', 'aceitar_dominios')),
  dominios_aceitos   text[]      not null default '{}',
  ips_permitidos     cidr[],
  exige_idempotencia boolean     not null default true,
  -- Deduplicação, reincidência, correlação e auto-resolução (RN-571 a RN-576).
  auto_resolver      boolean     not null default false,
  janela_reincidencia_horas smallint not null default 4 check (janela_reincidencia_horas between 0 and 72),
  janela_correlacao_minutos smallint not null default 30 check (janela_correlacao_minutos between 0 and 240),
  estado             text        not null default 'suspensa' check (estado in ('ativa', 'suspensa', 'revogada')),
  validade_ate       timestamptz,
  ultimo_uso_em      timestamptz,
  criado_por         uuid        references public.perfis (id) on delete set null,
  criado_em          timestamptz not null default now(),
  revogado_em        timestamptz,
  revogado_por       uuid        references public.perfis (id) on delete set null,
  constraint ck_origens_escopo_sensivel check (not (escopos && array['notas_privadas:ler', 'notas_privadas:escrever']::text[]) or equivalente_agente),
  constraint ck_origens_credencial check (
    (modo_autenticacao not in ('chave_api', 'token_cabecalho') or (prefixo is not null and hash_chave is not null))
    and (modo_autenticacao not in ('hmac_sha256', 'basic') or segredo_cifrado is not null)),
  constraint ck_origens_prova check (
    estado <> 'ativa' or modo_autenticacao in ('chave_api', 'token_cabecalho') or hash_prova is not null),
  constraint ck_origens_segredo_cifra check (
    (segredo_cifrado is null) = (segredo_nonce is null) and (segredo_cifrado is null) = (versao_chave is null)),
  constraint ck_origens_chat check ((tipo = 'chat') = (modo_autenticacao = 'assinatura_slack')
                                    and (tipo = 'chat') = ('chat:acoes' = any (escopos))),
  constraint ck_origens_webhook check (tipo not in ('webhook_generico', 'alertmanager', 'grafana') or identificador_publico is not null),
  constraint ck_origens_solicitante check (
    estado <> 'ativa' or tipo not in ('webhook_generico', 'alertmanager', 'grafana', 'email') or solicitante_padrao_id is not null),
  constraint ck_origens_revogada check ((estado = 'revogada') = (revogado_em is not null)),
  constraint ck_origens_validade check (validade_ate is null or validade_ate <= criado_em + interval '730 days')
);
alter table public.origens_integracao enable row level security;
create unique index if not exists uq_origens_hash_chave on public.origens_integracao (hash_chave) where hash_chave is not null;
create unique index if not exists uq_origens_prefixo on public.origens_integracao (prefixo) where prefixo is not null;
create index if not exists idx_origens_grupo on public.origens_integracao (grupo_padrao_id);
create index if not exists idx_origens_solicitante on public.origens_integracao (solicitante_padrao_id);
create index if not exists idx_origens_responsavel on public.origens_integracao (responsavel_id);
create index if not exists idx_origens_portal on public.origens_integracao (portal_id);
create index if not exists idx_origens_criado_por on public.origens_integracao (criado_por);
create index if not exists idx_origens_revogado_por on public.origens_integracao (revogado_por);

-- Grupos alcançados pela origem (RN-556). Vazio com todos_os_grupos = false:
-- a origem não alcança registro nenhum além dos que ela mesma criou.
create table if not exists public.grupos_origem_integracao (
  origem_id  bigint not null references public.origens_integracao (id) on delete cascade,
  grupo_id   bigint not null references public.grupos (id) on delete cascade,
  primary key (origem_id, grupo_id)
);
alter table public.grupos_origem_integracao enable row level security;
create index if not exists idx_grupos_origem_grupo on public.grupos_origem_integracao (grupo_id);

-- ---------------------------------------------------------------------
-- 9. Registros: tabela base "tarefas" e extensões 1:1 (P-003)
-- ---------------------------------------------------------------------
-- Sequências por tipo (P-005). Lacunas são aceitas (rollback consome valor).
create sequence if not exists privado.seq_req;
create sequence if not exists privado.seq_ritm;
create sequence if not exists privado.seq_sctask;
create sequence if not exists privado.seq_inc;
create sequence if not exists privado.seq_itask;
create sequence if not exists privado.seq_prb;
create sequence if not exists privado.seq_ptask;
create sequence if not exists privado.seq_chg;
create sequence if not exists privado.seq_ctask;
create sequence if not exists privado.seq_apr;
create sequence if not exists privado.seq_kb;

-- Número legível: prefixo + no mínimo sete dígitos. lpad trunca texto mais
-- longo que o tamanho pedido, por isso o greatest(): REQ10000000 continua
-- único depois de REQ9999999.
create or replace function privado.gerar_numero(p_tipo text) returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_prefixo text;
  v_n       bigint;
begin
  case p_tipo
    when 'requisicao'       then v_prefixo := 'REQ';    v_n := nextval('privado.seq_req');
    when 'item_requisicao'  then v_prefixo := 'RITM';   v_n := nextval('privado.seq_ritm');
    when 'tarefa_catalogo'  then v_prefixo := 'SCTASK'; v_n := nextval('privado.seq_sctask');
    when 'incidente'        then v_prefixo := 'INC';    v_n := nextval('privado.seq_inc');
    when 'tarefa_incidente' then v_prefixo := 'ITASK';  v_n := nextval('privado.seq_itask');
    when 'problema'         then v_prefixo := 'PRB';    v_n := nextval('privado.seq_prb');
    when 'tarefa_problema'  then v_prefixo := 'PTASK';  v_n := nextval('privado.seq_ptask');
    when 'mudanca'          then v_prefixo := 'CHG';    v_n := nextval('privado.seq_chg');
    when 'tarefa_mudanca'   then v_prefixo := 'CTASK';  v_n := nextval('privado.seq_ctask');
    when 'aprovacao'        then v_prefixo := 'APR';    v_n := nextval('privado.seq_apr');
    when 'artigo'           then v_prefixo := 'KB';     v_n := nextval('privado.seq_kb');
    else raise exception 'tipo sem numeração: %', p_tipo using errcode = '22023';
  end case;
  return v_prefixo || lpad(v_n::text, greatest(7, length(v_n::text)), '0');
end;
$$;
revoke execute on function privado.gerar_numero(text) from public, anon, authenticated;

-- Gatilho genérico para aprovacoes e artigos (o tipo vem no argumento).
create or replace function privado.definir_numero() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.numero := privado.gerar_numero(tg_argv[0]);
  return new;
end;
$$;
revoke execute on function privado.definir_numero() from public, anon, authenticated;

create table if not exists public.tarefas (
  id                  bigint      generated always as identity primary key,
  numero              text        not null unique,
  tipo                text        not null check (tipo in ('requisicao', 'item_requisicao', 'tarefa_catalogo',
                                                  'incidente', 'tarefa_incidente', 'problema',
                                                  'tarefa_problema', 'mudanca', 'tarefa_mudanca')),
  pai_id              bigint      references public.tarefas (id) on delete restrict,
  estado              text        not null,
  motivo_espera       text        references public.motivos_espera (codigo) on delete restrict,
  titulo              text        not null check (char_length(titulo) between 1 and 200),
  descricao           text        check (char_length(descricao) <= 20000),
  impacto             text        check (impacto in ('alto', 'medio', 'baixo')),
  urgencia            text        check (urgencia in ('alta', 'media', 'baixa')),
  prioridade          text        check (prioridade in ('P1', 'P2', 'P3', 'P4')),
  solicitante_id      uuid        references public.perfis (id) on delete restrict,
  aberto_por_id       uuid        references public.perfis (id) on delete restrict,
  grupo_atribuido_id  bigint      references public.grupos (id) on delete restrict,
  responsavel_id      uuid        references public.perfis (id) on delete restrict,
  categoria_id        bigint      references public.categorias_registro (id) on delete set null,
  servico_id          bigint      references public.servicos (id) on delete set null,
  sistemas_afetados   text        check (char_length(sistemas_afetados) <= 500),
  canal_abertura      text        not null default 'portal'
                                  check (canal_abertura in ('portal', 'agente', 'email', 'api', 'webhook',
                                                            'monitoramento', 'chat', 'telefone', 'sistema')),
  origem_integracao_id bigint     references public.origens_integracao (id) on delete set null,
  portal_id           bigint      references public.portais (id) on delete set null,
  sensivel            boolean     not null default false,
  grupo_restrito_id   bigint      references public.grupos (id) on delete restrict,
  -- Contadores e marcas pedidos pelas regras: troca de grupo (RN-008),
  -- reabertura (RN-012, RN-165), prioridade fora da matriz (RN-302).
  reatribuicoes       smallint    not null default 0 check (reatribuicoes >= 0),
  reaberturas         smallint    not null default 0 check (reaberturas >= 0),
  prioridade_ajustada boolean     not null default false,
  motivo_ajuste_prioridade text   check (char_length(motivo_ajuste_prioridade) between 10 and 500),
  motivo_cancelamento_id bigint   references public.motivos_cancelamento (id) on delete restrict,
  observacao_cancelamento text    check (char_length(observacao_cancelamento) <= 1000),
  lote_demo_id        uuid        references public.lotes_demo (id) on delete cascade,
  versao              integer     not null default 1,
  resolvido_em        timestamptz,
  fechado_em          timestamptz,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  -- Busca sem acento (ADR 0024): número e título peso A, descrição peso B.
  busca               tsvector    generated always as (
                        setweight(to_tsvector('public.feedsm_portugues'::regconfig,
                                              coalesce(numero, '') || ' ' || coalesce(titulo, '')), 'A')
                        || setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(descricao, '')), 'B')
                      ) stored,
  -- Alvo das FKs compostas das extensões: impede extensão de outro tipo.
  constraint uq_tarefas_id_tipo unique (id, tipo),
  constraint fk_tarefas_estado foreign key (tipo, estado) references public.estados_por_tipo (tipo, estado),
  constraint ck_tarefas_sensivel check (not sensivel or grupo_restrito_id is not null),
  constraint ck_tarefas_espera check ((estado = 'em_espera') = (motivo_espera is not null)),
  constraint ck_tarefas_ajuste_prioridade check (not prioridade_ajustada or motivo_ajuste_prioridade is not null),
  constraint ck_tarefas_pai check (
    (tipo in ('requisicao', 'incidente', 'problema', 'mudanca')) = (pai_id is null)
  )
);
alter table public.tarefas enable row level security;
create index if not exists idx_tarefas_pai on public.tarefas (pai_id);
create index if not exists idx_tarefas_fila on public.tarefas (grupo_atribuido_id, estado, prioridade, criado_em);
create index if not exists idx_tarefas_responsavel on public.tarefas (responsavel_id, estado);
create index if not exists idx_tarefas_solicitante on public.tarefas (solicitante_id, criado_em desc);
create index if not exists idx_tarefas_aberto_por on public.tarefas (aberto_por_id);
create index if not exists idx_tarefas_tipo_estado on public.tarefas (tipo, estado, criado_em desc);
create index if not exists idx_tarefas_motivo on public.tarefas (motivo_espera);
create index if not exists idx_tarefas_categoria on public.tarefas (categoria_id);
create index if not exists idx_tarefas_servico on public.tarefas (servico_id);
create index if not exists idx_tarefas_origem on public.tarefas (origem_integracao_id);
create index if not exists idx_tarefas_portal on public.tarefas (portal_id);
create index if not exists idx_tarefas_grupo_restrito on public.tarefas (grupo_restrito_id) where sensivel;
create index if not exists idx_tarefas_lote_demo on public.tarefas (lote_demo_id) where lote_demo_id is not null;
create index if not exists idx_tarefas_busca on public.tarefas using gin (busca);
create index if not exists idx_tarefas_fechado on public.tarefas (fechado_em) where fechado_em is not null;
create index if not exists idx_tarefas_motivo_cancelamento on public.tarefas (motivo_cancelamento_id);
create or replace trigger trg_tarefas_atualizado_em before update on public.tarefas
  for each row execute function privado.definir_atualizado_em();

-- Antes de inserir: número legível e coerência de hierarquia.
create or replace function privado.antes_inserir_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo_pai text;
  v_pai      record;
begin
  new.numero := privado.gerar_numero(new.tipo);
  -- INC sem prioridade: a matriz decide (RN-300), com impacto baixo e
  -- urgência média quando faltam (RN-031). Quem abre pelo portal não escolhe
  -- prioridade nem impacto (REV-010, política tarefas_insert).
  if new.tipo = 'incidente' and new.prioridade is null then
    new.prioridade := privado.prioridade_matriz(coalesce(new.impacto, 'baixo'), coalesce(new.urgencia, 'media'));
  end if;
  if new.pai_id is not null then
    select t.tipo, t.sensivel, t.grupo_restrito_id into v_pai from public.tarefas t where t.id = new.pai_id;
    v_tipo_pai := v_pai.tipo;
    -- Tarefa filha herda a marcação do pai (RN-030, REV-003): sensível se e
    -- só se o pai for, com o mesmo grupo restrito. O valor enviado é ignorado.
    if new.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') then
      new.sensivel := coalesce(v_pai.sensivel, false);
      new.grupo_restrito_id := case when v_pai.sensivel then v_pai.grupo_restrito_id end;
    end if;
    if not (
         (new.tipo = 'item_requisicao'  and v_tipo_pai = 'requisicao')
      or (new.tipo = 'tarefa_catalogo'  and v_tipo_pai = 'item_requisicao')
      or (new.tipo = 'tarefa_incidente' and v_tipo_pai = 'incidente')
      or (new.tipo = 'tarefa_problema'  and v_tipo_pai = 'problema')
      or (new.tipo = 'tarefa_mudanca'   and v_tipo_pai = 'mudanca')
    ) then
      raise exception 'pai inválido para %: %', new.tipo, coalesce(v_tipo_pai, 'inexistente')
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.antes_inserir_tarefa() from public, anon, authenticated;
create or replace trigger trg_tarefas_antes_inserir before insert on public.tarefas
  for each row execute function privado.antes_inserir_tarefa();

-- O número, o tipo e o pai não mudam depois de criados. Tarefa filha não
-- diverge do pai na marcação sensível (REV-003): só a propagação do pai muda.
create or replace function privado.proteger_identidade_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pai record;
begin
  if new.numero <> old.numero or new.tipo <> old.tipo or new.pai_id is distinct from old.pai_id then
    raise exception 'número, tipo e pai do registro são imutáveis' using errcode = '23514';
  end if;
  if new.pai_id is not null
     and new.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
     and (new.sensivel is distinct from old.sensivel or new.grupo_restrito_id is distinct from old.grupo_restrito_id) then
    select t.sensivel, t.grupo_restrito_id into v_pai from public.tarefas t where t.id = new.pai_id;
    if new.sensivel is distinct from v_pai.sensivel
       or (v_pai.sensivel and new.grupo_restrito_id is distinct from v_pai.grupo_restrito_id) then
      raise exception 'a marcação sensível da tarefa filha segue a do registro pai' using errcode = '23514';
    end if;
  end if;
  new.versao := old.versao + 1;
  return new;
end;
$$;
revoke execute on function privado.proteger_identidade_tarefa() from public, anon, authenticated;
create or replace trigger trg_tarefas_identidade before update on public.tarefas
  for each row execute function privado.proteger_identidade_tarefa();

-- Extensões 1:1. A FK composta (id, tipo) com tipo constante impede que um
-- incidente aponte para uma linha base de outro tipo.
create table if not exists public.requisicoes (
  id            bigint      primary key,
  tipo          text        not null default 'requisicao' check (tipo = 'requisicao'),
  submetida_em  timestamptz not null default now(),
  entregar_ate  date,
  foreign key (id, tipo) references public.tarefas (id, tipo) on delete cascade
);
alter table public.requisicoes enable row level security;

create table if not exists public.itens_requisicao (
  id                    bigint   primary key,
  tipo                  text     not null default 'item_requisicao' check (tipo = 'item_requisicao'),
  item_catalogo_id      bigint   not null references public.itens_catalogo (id) on delete restrict,
  versao_formulario_id  bigint   not null references public.versoes_formulario (id) on delete restrict,
  beneficiario_id       uuid     not null references public.perfis (id) on delete restrict,
  quantidade            smallint not null default 1 check (quantidade between 1 and 50),
  respostas             jsonb    not null default '{}'::jsonb check (jsonb_typeof(respostas) = 'object'),
  foreign key (id, tipo) references public.tarefas (id, tipo) on delete cascade
);
alter table public.itens_requisicao enable row level security;
create index if not exists idx_itens_requisicao_item on public.itens_requisicao (item_catalogo_id);
create index if not exists idx_itens_requisicao_versao on public.itens_requisicao (versao_formulario_id);
create index if not exists idx_itens_requisicao_beneficiario on public.itens_requisicao (beneficiario_id);
create index if not exists idx_itens_requisicao_respostas on public.itens_requisicao using gin (respostas jsonb_path_ops);

-- Respostas de variáveis marcadas como sensíveis: cifradas no servidor
-- (AES-256-GCM, chave em variável de ambiente lida por lib/env.ts) e
-- guardadas fora do jsonb comum. retencao-e-lgpd.md, RN-625.
create table if not exists public.respostas_sensiveis (
  item_requisicao_id bigint   not null references public.itens_requisicao (id) on delete cascade,
  nome_tecnico       text     not null check (nome_tecnico ~ '^[a-z][a-z0-9_]{0,59}$'),
  valor_cifrado      bytea    not null,
  nonce              bytea    not null,
  versao_chave       smallint not null default 1,
  primary key (item_requisicao_id, nome_tecnico)
);
alter table public.respostas_sensiveis enable row level security;

create table if not exists public.tarefas_catalogo (
  id               bigint   primary key,
  tipo             text     not null default 'tarefa_catalogo' check (tipo = 'tarefa_catalogo'),
  etapa_modelo_id  bigint   references public.etapas_modelo_tarefas (id) on delete set null,
  ordem            smallint not null default 1 check (ordem between 1 and 50),
  foreign key (id, tipo) references public.tarefas (id, tipo) on delete cascade
);
alter table public.tarefas_catalogo enable row level security;
create index if not exists idx_tarefas_catalogo_etapa on public.tarefas_catalogo (etapa_modelo_id);

create table if not exists public.incidentes (
  id                     bigint      primary key,
  tipo                   text        not null default 'incidente' check (tipo = 'incidente'),
  incidente_grave        boolean     not null default false,
  -- Domínio editável (RN-163, RF-339): ver codigos_resolucao.
  codigo_resolucao       text        references public.codigos_resolucao (codigo) on delete restrict,
  notas_resolucao        text        check (char_length(notas_resolucao) <= 5000),
  resolvido_por_id       uuid        references public.perfis (id) on delete restrict,
  confirmacao_prazo_em   timestamptz,
  chave_correlacao       text        check (char_length(chave_correlacao) <= 200),
  ocorrencias            integer     not null default 1 check (ocorrencias >= 1),
  ultima_ocorrencia_em   timestamptz,
  foreign key (id, tipo) references public.tarefas (id, tipo) on delete cascade
);
alter table public.incidentes enable row level security;
create index if not exists idx_incidentes_resolvido_por on public.incidentes (resolvido_por_id);
create index if not exists idx_incidentes_codigo on public.incidentes (codigo_resolucao);
create index if not exists idx_incidentes_correlacao on public.incidentes (chave_correlacao) where chave_correlacao is not null;
create index if not exists idx_incidentes_confirmacao on public.incidentes (confirmacao_prazo_em) where confirmacao_prazo_em is not null;

create table if not exists public.problemas (
  id                bigint primary key,
  tipo              text   not null default 'problema' check (tipo = 'problema'),
  -- RN-200 e RN-201: aberto a partir de incidentes ou por análise de tendência.
  origem_problema   text   not null default 'reativo' check (origem_problema in ('reativo', 'proativo')),
  causa_raiz        text   check (char_length(causa_raiz) <= 10000),
  solucao_contorno  text   check (char_length(solucao_contorno) <= 10000),
  artigo_erro_conhecido_id bigint,
  foreign key (id, tipo) references public.tarefas (id, tipo) on delete cascade
);
alter table public.problemas enable row level security;
create index if not exists idx_problemas_artigo on public.problemas (artigo_erro_conhecido_id);

create table if not exists public.mudancas (
  id                   bigint      primary key,
  tipo                 text        not null default 'mudanca' check (tipo = 'mudanca'),
  tipo_mudanca         text        not null check (tipo_mudanca in ('padrao', 'normal', 'emergencial')),
  risco                text        not null default 'medio' check (risco in ('alto', 'medio', 'baixo')),
  justificativa        text        check (char_length(justificativa) <= 5000),
  plano_implementacao  text        check (char_length(plano_implementacao) <= 20000),
  plano_reversao       text        check (char_length(plano_reversao) <= 20000),
  plano_teste          text        check (char_length(plano_teste) <= 20000),
  janela_inicio        timestamptz,
  janela_fim           timestamptz,
  grupo_cab_id         bigint      references public.grupos (id) on delete set null,
  resultado            text        check (resultado in ('sucesso', 'sucesso_com_ressalvas', 'falha', 'revertida')),
  foreign key (id, tipo) references public.tarefas (id, tipo) on delete cascade,
  constraint ck_mudancas_janela check (janela_fim is null or janela_inicio is null or janela_fim > janela_inicio)
);
alter table public.mudancas enable row level security;
create index if not exists idx_mudancas_janela on public.mudancas (janela_inicio, janela_fim);
create index if not exists idx_mudancas_cab on public.mudancas (grupo_cab_id);

create table if not exists public.tarefas_mudanca (
  id                 bigint      primary key,
  tipo               text        not null default 'tarefa_mudanca' check (tipo = 'tarefa_mudanca'),
  fase               text        not null check (fase in ('planejamento', 'implementacao', 'teste', 'revisao')),
  planejado_inicio   timestamptz,
  planejado_fim      timestamptz,
  foreign key (id, tipo) references public.tarefas (id, tipo) on delete cascade
);
alter table public.tarefas_mudanca enable row level security;

-- ITASK e PTASK não têm extensão: a base cobre tudo (modelo-de-dados.md).
-- Garante que todo registro com extensão obrigatória a tenha no fim da
-- transação (base e extensão nascem juntas, pela função de criação).
create or replace function privado.conferir_extensao_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean;
begin
  if not exists (select 1 from public.tarefas t where t.id = new.id) then
    return null; -- apagada na mesma transação
  end if;
  v_ok := case new.tipo
    when 'requisicao'      then exists (select 1 from public.requisicoes x where x.id = new.id)
    when 'item_requisicao' then exists (select 1 from public.itens_requisicao x where x.id = new.id)
    when 'tarefa_catalogo' then exists (select 1 from public.tarefas_catalogo x where x.id = new.id)
    when 'incidente'       then exists (select 1 from public.incidentes x where x.id = new.id)
    when 'problema'        then exists (select 1 from public.problemas x where x.id = new.id)
    when 'mudanca'         then exists (select 1 from public.mudancas x where x.id = new.id)
    when 'tarefa_mudanca'  then exists (select 1 from public.tarefas_mudanca x where x.id = new.id)
    else true
  end;
  if not v_ok then
    raise exception 'registro % sem a extensão do tipo %', new.numero, new.tipo using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_extensao_tarefa() from public, anon, authenticated;
drop trigger if exists trg_tarefas_extensao on public.tarefas;
create constraint trigger trg_tarefas_extensao
  after insert on public.tarefas
  deferrable initially deferred
  for each row execute function privado.conferir_extensao_tarefa();

-- Participantes: base da RLS de quem não é agente e do feed.
create table if not exists public.participantes_tarefa (
  tarefa_id   bigint      not null references public.tarefas (id) on delete cascade,
  usuario_id  uuid        not null references public.perfis (id) on delete cascade,
  papel       text        not null check (papel in ('solicitante', 'beneficiario', 'observador', 'aprovador', 'responsavel')),
  incluido_em timestamptz not null default now(),
  primary key (tarefa_id, usuario_id, papel)
);
alter table public.participantes_tarefa enable row level security;
create index if not exists idx_participantes_usuario on public.participantes_tarefa (usuario_id, tarefa_id);

create or replace function privado.sincronizar_participantes_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Tarefa filha não tem solicitante participante (RN-035, REV-019): o
  -- solicitante do pedido nunca vê SCTASK, ITASK, PTASK nem CTASK.
  if new.solicitante_id is not null
     and new.tipo not in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') then
    insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
    values (new.id, new.solicitante_id, 'solicitante') on conflict do nothing;
  end if;
  if new.responsavel_id is not null then
    insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
    values (new.id, new.responsavel_id, 'responsavel') on conflict do nothing;
  end if;
  if tg_op = 'UPDATE' and old.responsavel_id is distinct from new.responsavel_id and old.responsavel_id is not null then
    delete from public.participantes_tarefa
     where tarefa_id = new.id and usuario_id = old.responsavel_id and papel = 'responsavel';
  end if;
  return null;
end;
$$;
revoke execute on function privado.sincronizar_participantes_tarefa() from public, anon, authenticated;
create or replace trigger trg_tarefas_participantes
  after insert or update of solicitante_id, responsavel_id on public.tarefas
  for each row execute function privado.sincronizar_participantes_tarefa();

-- Grupos com acesso sensível do registro (RF-330), copiados de
-- grupos_acesso_sensivel do item ou da categoria na criação, pela função de
-- criação. Lidos só pelas funções de RLS (sem grant).
create table if not exists public.grupos_sensiveis_tarefa (
  tarefa_id  bigint not null references public.tarefas (id) on delete cascade,
  grupo_id   bigint not null references public.grupos (id) on delete cascade,
  primary key (tarefa_id, grupo_id)
);
alter table public.grupos_sensiveis_tarefa enable row level security;
create index if not exists idx_grupos_sensiveis_tarefa_grupo on public.grupos_sensiveis_tarefa (grupo_id, tarefa_id);

-- Herança da marcação sensível nas tarefas filhas (RN-030, REV-003): a filha
-- nasce com a lista de grupos sensíveis do pai, e mudar a marcação do pai
-- (reclassificação por categoria, RN-155) leva junto as filhas.
create or replace function privado.sincronizar_sensivel_filhas() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.sensivel and new.pai_id is not null
       and new.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') then
      insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
      select new.id, g.grupo_id from public.grupos_sensiveis_tarefa g where g.tarefa_id = new.pai_id
      on conflict do nothing;
    end if;
    return null;
  end if;
  if new.sensivel is distinct from old.sensivel or new.grupo_restrito_id is distinct from old.grupo_restrito_id then
    update public.tarefas f
       set sensivel = new.sensivel, grupo_restrito_id = case when new.sensivel then new.grupo_restrito_id end
     where f.pai_id = new.id
       and f.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca');
    if new.sensivel then
      insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
      select f.id, g.grupo_id from public.tarefas f join public.grupos_sensiveis_tarefa g on g.tarefa_id = new.id
       where f.pai_id = new.id
         and f.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
      on conflict do nothing;
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function privado.sincronizar_sensivel_filhas() from public, anon, authenticated;
create or replace trigger trg_tarefas_sensivel_filhas
  after insert or update of sensivel, grupo_restrito_id on public.tarefas
  for each row execute function privado.sincronizar_sensivel_filhas();

create or replace function privado.sincronizar_beneficiario() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
  values (new.id, new.beneficiario_id, 'beneficiario') on conflict do nothing;
  return null;
end;
$$;
revoke execute on function privado.sincronizar_beneficiario() from public, anon, authenticated;
create or replace trigger trg_itens_requisicao_beneficiario
  after insert or update of beneficiario_id on public.itens_requisicao
  for each row execute function privado.sincronizar_beneficiario();

-- Vínculos entre registros (glossário). pai_filho aqui é o vínculo entre
-- registros do mesmo tipo (incidente grave e incidentes filhos); a
-- hierarquia REQ > RITM > SCTASK usa tarefas.pai_id.
create table if not exists public.vinculos_tarefas (
  id          bigint      generated always as identity primary key,
  origem_id   bigint      not null references public.tarefas (id) on delete cascade,
  destino_id  bigint      not null references public.tarefas (id) on delete cascade,
  tipo        text        not null check (tipo in ('causado_por', 'resolve', 'duplicado_de', 'relacionado', 'pai_filho')),
  criado_por  uuid        references public.perfis (id) on delete set null,
  criado_em   timestamptz not null default now(),
  constraint ck_vinculos_diferentes check (origem_id <> destino_id),
  unique (origem_id, destino_id, tipo)
);
alter table public.vinculos_tarefas enable row level security;
create index if not exists idx_vinculos_destino on public.vinculos_tarefas (destino_id, tipo);
create index if not exists idx_vinculos_criado_por on public.vinculos_tarefas (criado_por);

-- Estado derivado da REQ (glossário: aberta, concluida, cancelada).
-- Proposta, a confirmar pela faixa RN-100 a RN-149:
--   algum RITM não terminal            -> aberta
--   todos terminais, algum concluido ou nao_concluido -> concluida
--   todos terminais e todos rejeitado ou cancelado    -> cancelada
create or replace function privado.calcular_estado_requisicao(p_requisicao_id bigint) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when count(*) = 0 then 'aberta'
    when bool_or(e.terminal = false) then 'aberta'
    when bool_or(t.estado in ('concluido', 'nao_concluido')) then 'concluida'
    else 'cancelada'
  end
  from public.tarefas t
  join public.estados_por_tipo e on e.tipo = t.tipo and e.estado = t.estado
  where t.pai_id = p_requisicao_id and t.tipo = 'item_requisicao';
$$;
-- Só o gatilho (security definer) chama; não é exposta a authenticated, para
-- não servir de oráculo do estado de REQ alheia (REV-029).
revoke execute on function privado.calcular_estado_requisicao(bigint) from public, anon, authenticated;

create or replace function privado.recalcular_estado_requisicao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_novo text;
begin
  if new.tipo <> 'item_requisicao' then
    return null;
  end if;
  v_novo := privado.calcular_estado_requisicao(new.pai_id);
  update public.tarefas r
     set estado = v_novo,
         fechado_em = case when v_novo in ('concluida', 'cancelada') then coalesce(r.fechado_em, now()) else null end
   where r.id = new.pai_id and r.estado is distinct from v_novo;
  return null;
end;
$$;
revoke execute on function privado.recalcular_estado_requisicao() from public, anon, authenticated;
create or replace trigger trg_tarefas_estado_requisicao
  after insert or update of estado on public.tarefas
  for each row execute function privado.recalcular_estado_requisicao();

-- Validação mínima das respostas no banco. A validação completa (condições,
-- formatos, opções) é do servidor, com esquema Zod gerado da versão do
-- formulário. Aqui: variáveis obrigatórias sem condição presentes e não
-- vazias, e nenhuma chave fora da definição.
create or replace function privado.validar_respostas_item() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_definicao jsonb;
  v_var       jsonb;
  v_chave     text;
begin
  select v.definicao into v_definicao from public.versoes_formulario v where v.id = new.versao_formulario_id;
  if v_definicao is null then
    raise exception 'versão de formulário inexistente' using errcode = '23503';
  end if;
  for v_var in select * from jsonb_array_elements(v_definicao) loop
    if coalesce((v_var ->> 'obrigatoria')::boolean, false)
       and v_var -> 'condicao_visibilidade' is null
       and coalesce((v_var ->> 'sensivel')::boolean, false) = false
       and coalesce(nullif(new.respostas ->> (v_var ->> 'nome_tecnico'), ''), null) is null then
      raise exception 'variável obrigatória sem resposta: %', v_var ->> 'nome_tecnico' using errcode = '23514';
    end if;
  end loop;
  for v_chave in select jsonb_object_keys(new.respostas) loop
    if not exists (select 1 from jsonb_array_elements(v_definicao) d where d ->> 'nome_tecnico' = v_chave) then
      raise exception 'variável fora do formulário: %', v_chave using errcode = '23514';
    end if;
    if exists (select 1 from jsonb_array_elements(v_definicao) d
               where d ->> 'nome_tecnico' = v_chave and coalesce((d ->> 'sensivel')::boolean, false)) then
      raise exception 'variável sensível não pode ir no jsonb comum: %', v_chave using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function privado.validar_respostas_item() from public, anon, authenticated;
create or replace trigger trg_itens_requisicao_respostas
  before insert or update of respostas, versao_formulario_id on public.itens_requisicao
  for each row execute function privado.validar_respostas_item();

-- ---------------------------------------------------------------------
-- 10. Aprovações
-- ---------------------------------------------------------------------
create table if not exists public.aprovacoes (
  id               bigint      generated always as identity primary key,
  numero           text        not null unique,
  tarefa_id        bigint      not null references public.tarefas (id) on delete cascade,
  aprovador_id     uuid        not null references public.perfis (id) on delete restrict,
  delegado_de_id   uuid        references public.perfis (id) on delete restrict,
  grupo_aprovacao_id bigint    references public.grupos (id) on delete set null,
  estado           text        not null default 'pendente' check (estado in ('pendente', 'aprovada', 'rejeitada', 'cancelada')),
  -- RN-400: regra que a gerou, nível (série), conjunto e modo do conjunto.
  regra_aprovacao_id bigint    references public.regras_aprovacao (id) on delete set null,
  tipo_aprovador   text        not null default 'pessoa_fixa'
                               check (tipo_aprovador in ('gestor_beneficiario', 'gestor_solicitante',
                                                         'dono_servico', 'grupo', 'pessoa_fixa')),
  conjunto         smallint    not null default 1 check (conjunto between 1 and 100),
  nivel            smallint    not null default 1 check (nivel between 1 and 10),
  modo             text        not null default 'todos' check (modo in ('todos', 'qualquer_um', 'maioria')),
  observacao       text        check (char_length(observacao) <= 300),
  -- Copiado do nível na criação (RN-591): exige comentário e não vai pelo chat.
  exige_justificativa boolean  not null default false,
  comentario       text        check (char_length(comentario) <= 2000),
  canal_decisao    text        check (canal_decisao in ('app', 'email', 'slack', 'teams')),
  decidido_em      timestamptz,
  prazo_em         timestamptz,
  lote_demo_id     uuid        references public.lotes_demo (id) on delete cascade,
  criado_em        timestamptz not null default now(),
  constraint ck_aprovacoes_decisao check ((estado = 'pendente') = (decidido_em is null))
);
alter table public.aprovacoes enable row level security;
create or replace trigger trg_aprovacoes_numero before insert on public.aprovacoes
  for each row execute function privado.definir_numero('aprovacao');
create index if not exists idx_aprovacoes_aprovador on public.aprovacoes (aprovador_id, estado);
create index if not exists idx_aprovacoes_tarefa on public.aprovacoes (tarefa_id, conjunto, nivel);
create index if not exists idx_aprovacoes_regra on public.aprovacoes (regra_aprovacao_id);
create index if not exists idx_aprovacoes_delegado_de on public.aprovacoes (delegado_de_id);
create index if not exists idx_aprovacoes_grupo on public.aprovacoes (grupo_aprovacao_id);
create index if not exists idx_aprovacoes_lote_demo on public.aprovacoes (lote_demo_id) where lote_demo_id is not null;

create or replace function privado.sincronizar_aprovador() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.participantes_tarefa (tarefa_id, usuario_id, papel)
  values (new.tarefa_id, new.aprovador_id, 'aprovador') on conflict do nothing;
  return null;
end;
$$;
revoke execute on function privado.sincronizar_aprovador() from public, anon, authenticated;
create or replace trigger trg_aprovacoes_participante after insert on public.aprovacoes
  for each row execute function privado.sincronizar_aprovador();

-- ---------------------------------------------------------------------
-- 11. Notas públicas e privadas: tabelas separadas (P-004)
-- ---------------------------------------------------------------------
-- Edição e exclusão lógica pelo autor só na janela do parâmetro
-- nota_janela_edicao_minutos (RN-364, RN-371), pela função de servidor
-- editar_nota/excluir_nota; a versão anterior fica na auditoria. Depois da
-- janela, correção é nota nova. O administrador pode ocultar (com motivo,
-- auditado); o corpo continua guardado.
-- autor_id não usa default auth.uid(): o papel feedsm_integracao não tem
-- acesso ao schema auth; a política de cada papel confere o valor.
create table if not exists public.notas_publicas (
  id              bigint      generated always as identity primary key,
  tarefa_id       bigint      not null references public.tarefas (id) on delete cascade,
  autor_id        uuid        references public.perfis (id) on delete restrict,
  origem_integracao_id bigint references public.origens_integracao (id) on delete set null,
  origem          text        not null default 'app' check (origem in ('app', 'email', 'api', 'slack', 'teams', 'sistema')),
  corpo           text        not null check (char_length(corpo) between 1 and 20000),
  editada_em      timestamptz,
  excluida_em     timestamptz,
  oculta_em       timestamptz,
  oculta_por      uuid        references public.perfis (id) on delete set null,
  motivo_ocultar  text        check (char_length(motivo_ocultar) <= 300),
  lote_demo_id    uuid        references public.lotes_demo (id) on delete cascade,
  criado_em       timestamptz not null default now(),
  busca           tsvector    generated always as (
                    setweight(to_tsvector('public.feedsm_portugues'::regconfig, corpo), 'C')) stored
);
alter table public.notas_publicas enable row level security;
create index if not exists idx_notas_publicas_tarefa on public.notas_publicas (tarefa_id, criado_em);
create index if not exists idx_notas_publicas_autor on public.notas_publicas (autor_id);
create index if not exists idx_notas_publicas_oculta_por on public.notas_publicas (oculta_por);
create index if not exists idx_notas_publicas_origem on public.notas_publicas (origem_integracao_id);
create index if not exists idx_notas_publicas_busca on public.notas_publicas using gin (busca);
create index if not exists idx_notas_publicas_lote_demo on public.notas_publicas (lote_demo_id) where lote_demo_id is not null;

create table if not exists public.notas_privadas (
  id              bigint      generated always as identity primary key,
  tarefa_id       bigint      not null references public.tarefas (id) on delete cascade,
  autor_id        uuid        references public.perfis (id) on delete restrict,
  origem_integracao_id bigint references public.origens_integracao (id) on delete set null,
  origem          text        not null default 'app' check (origem in ('app', 'api', 'slack', 'teams', 'sistema')),
  corpo           text        not null check (char_length(corpo) between 1 and 20000),
  editada_em      timestamptz,
  excluida_em     timestamptz,
  oculta_em       timestamptz,
  oculta_por      uuid        references public.perfis (id) on delete set null,
  motivo_ocultar  text        check (char_length(motivo_ocultar) <= 300),
  lote_demo_id    uuid        references public.lotes_demo (id) on delete cascade,
  criado_em       timestamptz not null default now(),
  busca           tsvector    generated always as (
                    setweight(to_tsvector('public.feedsm_portugues'::regconfig, corpo), 'C')) stored
);
alter table public.notas_privadas enable row level security;
create index if not exists idx_notas_privadas_tarefa on public.notas_privadas (tarefa_id, criado_em);
create index if not exists idx_notas_privadas_autor on public.notas_privadas (autor_id);
create index if not exists idx_notas_privadas_oculta_por on public.notas_privadas (oculta_por);
create index if not exists idx_notas_privadas_origem on public.notas_privadas (origem_integracao_id);
create index if not exists idx_notas_privadas_busca on public.notas_privadas using gin (busca);
create index if not exists idx_notas_privadas_lote_demo on public.notas_privadas (lote_demo_id) where lote_demo_id is not null;

-- Autor da nota e de quem envia o anexo vem da sessão, nunca do cliente
-- (o grant de insert não inclui a coluna). Para o papel de integração,
-- auth.uid() é nulo e a coluna origem_integracao_id identifica a origem.
create or replace function privado.definir_autor() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'anexos' then
    new.enviado_por := coalesce(new.enviado_por, auth.uid());
  else
    new.autor_id := coalesce(new.autor_id, auth.uid());
  end if;
  return new;
end;
$$;
revoke execute on function privado.definir_autor() from public, anon, authenticated;
create or replace trigger trg_notas_publicas_autor before insert on public.notas_publicas
  for each row execute function privado.definir_autor();
create or replace trigger trg_notas_privadas_autor before insert on public.notas_privadas
  for each row execute function privado.definir_autor();

-- Versões anteriores de nota privada (RN-364, RN-371). A auditoria não
-- guarda o corpo de nota privada (quem lê a auditoria não lê, por isso,
-- notas privadas); a versão anterior fica aqui, com a mesma regra de leitura
-- da nota (pode_ler_interno), "sem ampliar quem lê". Somente inclusão; sai
-- em cascata só com a nota (lote de demonstração).
create table if not exists public.versoes_notas_privadas (
  id              bigint      generated always as identity primary key,
  nota_id         bigint      not null references public.notas_privadas (id) on delete cascade,
  tarefa_id       bigint      not null references public.tarefas (id) on delete cascade,
  operacao        text        not null check (operacao in ('edicao', 'exclusao')),
  corpo_anterior  text        not null,
  alterado_por    uuid,
  registrado_em   timestamptz not null default now()
);
alter table public.versoes_notas_privadas enable row level security;
create index if not exists idx_versoes_notas_privadas_nota on public.versoes_notas_privadas (nota_id, registrado_em);
create index if not exists idx_versoes_notas_privadas_tarefa on public.versoes_notas_privadas (tarefa_id);

create or replace function privado.guardar_versao_nota_privada() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.corpo is distinct from old.corpo then
    insert into public.versoes_notas_privadas (nota_id, tarefa_id, operacao, corpo_anterior, alterado_por)
    values (old.id, old.tarefa_id, 'edicao', old.corpo, auth.uid());
  elsif old.excluida_em is null and new.excluida_em is not null then
    insert into public.versoes_notas_privadas (nota_id, tarefa_id, operacao, corpo_anterior, alterado_por)
    values (old.id, old.tarefa_id, 'exclusao', old.corpo, auth.uid());
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_versao_nota_privada() from public, anon, authenticated;
create or replace trigger trg_notas_privadas_versao after update on public.notas_privadas
  for each row execute function privado.guardar_versao_nota_privada();

-- ---------------------------------------------------------------------
-- 12. Anexos: metadados aqui, arquivo no bucket privado "anexos"
-- ---------------------------------------------------------------------
-- Caminho: tarefas/<tarefa_id>/<uuid>.<ext>. A visibilidade segue a nota a
-- que o anexo pertence; anexo sem nota é público para quem vê o registro,
-- exceto se enviado como interno pelo agente.
create table if not exists public.anexos (
  id                  bigint      generated always as identity primary key,
  tarefa_id           bigint      not null references public.tarefas (id) on delete cascade,
  nota_publica_id     bigint      references public.notas_publicas (id) on delete cascade,
  nota_privada_id     bigint      references public.notas_privadas (id) on delete cascade,
  visibilidade        text        not null check (visibilidade in ('publica', 'interna')),
  caminho             text        not null unique check (char_length(caminho) <= 500
                        and caminho ~ '^tarefas/[1-9][0-9]{0,17}/[A-Za-z0-9][A-Za-z0-9._-]{0,200}$'),
  nome_original       text        not null check (char_length(nome_original) between 1 and 255),
  mime                text        not null check (char_length(mime) <= 100),
  tamanho             integer     not null check (tamanho > 0 and tamanho <= 26214400),
  sha256              bytea       check (octet_length(sha256) = 32),
  verificacao         text        not null default 'pendente' check (verificacao in ('pendente', 'limpo', 'infectado', 'erro')),
  verificado_em       timestamptz,
  -- ADR 0022: 'erro' ganha nova tentativa pelo tique (1, 5, 30 min, 2 h);
  -- depois de 4 falhas fica 'erro' com alerta técnico.
  verificacao_tentativas smallint  not null default 0 check (verificacao_tentativas between 0 and 10),
  verificacao_proxima_em timestamptz not null default now(),
  enviado_por         uuid        references public.perfis (id) on delete restrict,
  origem_integracao_id bigint     references public.origens_integracao (id) on delete set null,
  lote_demo_id        uuid        references public.lotes_demo (id) on delete cascade,
  criado_em           timestamptz not null default now(),
  -- REV-030: só tarefas/<id do próprio registro>/<nome>, sem "..", sem
  -- barra dupla e sem barra inicial (o nome começa por letra ou dígito e
  -- não tem barra). O mesmo padrão vale nas políticas do Storage.
  constraint ck_anexos_caminho_tarefa check (split_part(caminho, '/', 2) = tarefa_id::text),
  constraint ck_anexos_uma_nota check (nota_publica_id is null or nota_privada_id is null),
  constraint ck_anexos_visibilidade check (
    (nota_privada_id is null or visibilidade = 'interna') and (nota_publica_id is null or visibilidade = 'publica')
  )
);
alter table public.anexos enable row level security;
create index if not exists idx_anexos_tarefa on public.anexos (tarefa_id, visibilidade);
create index if not exists idx_anexos_nota_publica on public.anexos (nota_publica_id);
create index if not exists idx_anexos_nota_privada on public.anexos (nota_privada_id);
create index if not exists idx_anexos_enviado_por on public.anexos (enviado_por);
create index if not exists idx_anexos_origem on public.anexos (origem_integracao_id);
create index if not exists idx_anexos_verificacao on public.anexos (verificacao_proxima_em)
  where verificacao in ('pendente', 'erro');
create index if not exists idx_anexos_lote_demo on public.anexos (lote_demo_id) where lote_demo_id is not null;
create or replace trigger trg_anexos_autor before insert on public.anexos
  for each row execute function privado.definir_autor();

-- ---------------------------------------------------------------------
-- 13. Relógios de SLA por registro
-- ---------------------------------------------------------------------
create table if not exists public.relogios_sla (
  id                   bigint      generated always as identity primary key,
  tarefa_id            bigint      not null references public.tarefas (id) on delete cascade,
  definicao_sla_id     bigint      not null references public.definicoes_sla (id) on delete restrict,
  -- Situações de RN-317.
  estado               text        not null default 'em_curso'
                                   check (estado in ('em_curso', 'pausado', 'cumprido', 'violado', 'cancelado')),
  iniciado_em          timestamptz not null default now(),
  prazo_em             timestamptz not null,
  pausado_desde        timestamptz,
  minutos_pausados     integer     not null default 0 check (minutos_pausados >= 0),
  concluido_em         timestamptz,
  violado_em           timestamptz,
  ultimo_alerta_percentual smallint not null default 0,
  -- SD-112: meta copiada da definição no nascimento (RN-308), tempo útil
  -- consumido até ultimo_reinicio_em e próximo marco pronto para o tique
  -- comparar horários (SD-110). minutos_pausados fica só informativo.
  meta_minutos         integer     not null check (meta_minutos between 1 and 525600),
  consumido_minutos    integer     not null default 0 check (consumido_minutos >= 0),
  ultimo_reinicio_em   timestamptz,
  proximo_marco_percentual smallint check (proximo_marco_percentual between 1 and 200),
  proximo_marco_em     timestamptz,
  violado_por_reclassificacao boolean not null default false,
  precisa_recalculo    boolean     not null default false,
  unique (tarefa_id, definicao_sla_id)
);
alter table public.relogios_sla enable row level security;
create index if not exists idx_relogios_sla_def on public.relogios_sla (definicao_sla_id);
-- O tique só compara proximo_marco_em com now() (SD-115); substitui o antigo
-- índice por prazo_em.
create index if not exists idx_relogios_sla_marco on public.relogios_sla (proximo_marco_em)
  where proximo_marco_em is not null;
create index if not exists idx_relogios_sla_recalculo on public.relogios_sla (id) where precisa_recalculo;

create table if not exists public.eventos_relogio_sla (
  id          bigint      generated always as identity primary key,
  relogio_id  bigint      not null references public.relogios_sla (id) on delete cascade,
  evento      text        not null check (evento in ('iniciar', 'pausar', 'retomar', 'cumprir', 'violar',
                                                     'cancelar', 'recalcular', 'alertar', 'reabrir',
                                                     'reclassificar')),
  motivo      text        check (char_length(motivo) <= 200),
  ocorrido_em timestamptz not null default now()
);
alter table public.eventos_relogio_sla enable row level security;
create index if not exists idx_eventos_relogio on public.eventos_relogio_sla (relogio_id, ocorrido_em);

-- Registro de violações (RN-325, RN-327): fotografia do momento da violação.
-- Não se edita nem se apaga, nem pelo administrador; só a justificativa do
-- coordenador é preenchida uma vez. Única exceção ao apagar: linha de lote de
-- demonstração na remoção do lote (P-029 trata a auditoria, não esta tabela).
create table if not exists public.violacoes_sla (
  id                 bigint      generated always as identity primary key,
  relogio_id         bigint      not null references public.relogios_sla (id) on delete cascade,
  tarefa_id          bigint      not null references public.tarefas (id) on delete cascade,
  definicao_sla_id   bigint      not null references public.definicoes_sla (id) on delete restrict,
  metrica            text        not null check (metrica in ('resposta', 'resolucao')),
  meta_minutos       integer     not null check (meta_minutos > 0),
  prazo_em           timestamptz not null,
  violado_em         timestamptz not null default now(),
  prioridade         text        check (prioridade in ('P1', 'P2', 'P3', 'P4')),
  responsavel_id     uuid        references public.perfis (id) on delete restrict,
  grupo_id           bigint      references public.grupos (id) on delete restrict,
  justificativa      text        check (char_length(justificativa) between 10 and 1000),
  justificado_por    uuid        references public.perfis (id) on delete restrict,
  justificado_em     timestamptz,
  lote_demo_id       uuid        references public.lotes_demo (id) on delete cascade,
  unique (relogio_id),
  constraint ck_violacoes_justificativa check ((justificativa is null) = (justificado_em is null))
);
alter table public.violacoes_sla enable row level security;
create index if not exists idx_violacoes_tarefa on public.violacoes_sla (tarefa_id);
create index if not exists idx_violacoes_definicao on public.violacoes_sla (definicao_sla_id);
create index if not exists idx_violacoes_grupo_data on public.violacoes_sla (grupo_id, violado_em desc);
create index if not exists idx_violacoes_responsavel on public.violacoes_sla (responsavel_id);
create index if not exists idx_violacoes_justificado_por on public.violacoes_sla (justificado_por);
create index if not exists idx_violacoes_lote_demo on public.violacoes_sla (lote_demo_id) where lote_demo_id is not null;

create or replace function privado.proteger_violacao_sla() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.lote_demo_id is not null then
      return old;
    end if;
    raise exception 'violação de SLA não pode ser apagada' using errcode = '42501';
  end if;
  if old.justificativa is not null
     or (to_jsonb(new) - array['justificativa', 'justificado_por', 'justificado_em'])
        is distinct from (to_jsonb(old) - array['justificativa', 'justificado_por', 'justificado_em']) then
    raise exception 'violação de SLA não pode ser alterada; só a justificativa, uma vez' using errcode = '42501';
  end if;
  return new;
end;
$$;
create or replace trigger trg_violacoes_sla_protegida before update or delete on public.violacoes_sla
  for each row execute function privado.proteger_violacao_sla();

-- ---------------------------------------------------------------------
-- 13.1 Funções do relógio de SLA (ADR 0020, filas-jobs-e-sla.md SD-110 a SD-118)
-- ---------------------------------------------------------------------
-- A matemática de calendário roda nos eventos (início, pausa, retomada,
-- parada, reclassificação, feriado novo) e grava horários prontos; o tique e
-- o pg_cron só comparam proximo_marco_em com now() (SD-110). Todas em
-- privado, security definer, sem execução para anon e authenticated.

-- Meta copiada da definição quando quem insere não informa (RN-308).
create or replace function privado.preparar_relogio_sla() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.meta_minutos is null then
    select d.duracao_minutos into new.meta_minutos from public.definicoes_sla d where d.id = new.definicao_sla_id;
  end if;
  return new;
end;
$$;
revoke execute on function privado.preparar_relogio_sla() from public, anon, authenticated;
create or replace trigger trg_relogios_sla_preparar before insert on public.relogios_sla
  for each row execute function privado.preparar_relogio_sla();

-- SD-113: a partir de p_inicio, avança p_minutos contados só dentro de
-- horarios_expediente, no fuso do calendário, pulando feriados (dia inteiro,
-- RN-319). Calendário 24x7 soma minutos corridos (RN-304). Início fora do
-- expediente começa no próximo minuto de expediente (RN-311).
create or replace function privado.somar_minutos_uteis(
  p_calendario_id bigint, p_inicio timestamptz, p_minutos integer)
returns timestamptz
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  v_fuso     text;
  v_247      boolean;
  v_restante integer := greatest(p_minutos, 0);
  v_local    timestamp;
  v_dia      date;
  v_ini      timestamp;
  v_fim      timestamp;
  v_disp     integer;
  v_dias     integer := 0;
  r          record;
begin
  select c.fuso, c.vinte_quatro_sete into v_fuso, v_247
    from public.calendarios c where c.id = p_calendario_id;
  if not found then
    raise exception 'calendario inexistente' using errcode = 'P0002';
  end if;
  if v_247 then
    return p_inicio + make_interval(mins => v_restante);
  end if;
  -- Calendário sem nenhum intervalo: erro na hora, sem percorrer 10 anos.
  if not exists (select 1 from public.horarios_expediente h where h.calendario_id = p_calendario_id) then
    raise exception 'calendario sem expediente' using errcode = 'P0001';
  end if;
  v_local := p_inicio at time zone v_fuso;
  v_dia   := v_local::date;
  loop
    v_dias := v_dias + 1;
    if v_dias > 3700 then
      raise exception 'calendario sem expediente' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.feriados f
                    where f.calendario_id = p_calendario_id and f.data = v_dia) then
      for r in
        select h.inicio, h.fim from public.horarios_expediente h
         where h.calendario_id = p_calendario_id
           and h.dia_semana = extract(dow from v_dia)::smallint
         order by h.inicio
      loop
        v_ini := greatest(v_dia + r.inicio, v_local);
        v_fim := v_dia + r.fim;
        if v_fim > v_ini then
          v_disp := floor(extract(epoch from (v_fim - v_ini)) / 60)::integer;
          if v_restante <= v_disp then
            return (v_ini + make_interval(mins => v_restante)) at time zone v_fuso;
          end if;
          v_restante := v_restante - v_disp;
        end if;
      end loop;
    end if;
    v_dia := v_dia + 1;
  end loop;
end;
$$;
revoke execute on function privado.somar_minutos_uteis(bigint, timestamptz, integer) from public, anon, authenticated;

-- Minutos úteis no intervalo [p_de, p_ate); 0 quando p_ate <= p_de.
create or replace function privado.minutos_uteis_entre(
  p_calendario_id bigint, p_de timestamptz, p_ate timestamptz)
returns integer
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  v_fuso  text;
  v_247   boolean;
  v_de    timestamp;
  v_ate   timestamp;
  v_dia   date;
  v_ini   timestamp;
  v_fim   timestamp;
  v_total integer := 0;
  r       record;
begin
  if p_de is null or p_ate is null or p_ate <= p_de then
    return 0;
  end if;
  select c.fuso, c.vinte_quatro_sete into v_fuso, v_247
    from public.calendarios c where c.id = p_calendario_id;
  if not found then
    raise exception 'calendario inexistente' using errcode = 'P0002';
  end if;
  if v_247 then
    return floor(extract(epoch from (p_ate - p_de)) / 60)::integer;
  end if;
  v_de  := p_de at time zone v_fuso;
  v_ate := p_ate at time zone v_fuso;
  v_dia := v_de::date;
  while v_dia <= v_ate::date loop
    if not exists (select 1 from public.feriados f
                    where f.calendario_id = p_calendario_id and f.data = v_dia) then
      for r in
        select h.inicio, h.fim from public.horarios_expediente h
         where h.calendario_id = p_calendario_id
           and h.dia_semana = extract(dow from v_dia)::smallint
      loop
        v_ini := greatest(v_dia + r.inicio, v_de);
        v_fim := least(v_dia + r.fim, v_ate);
        if v_fim > v_ini then
          v_total := v_total + floor(extract(epoch from (v_fim - v_ini)) / 60)::integer;
        end if;
      end loop;
    end if;
    v_dia := v_dia + 1;
  end loop;
  return v_total;
end;
$$;
revoke execute on function privado.minutos_uteis_entre(bigint, timestamptz, timestamptz) from public, anon, authenticated;

-- Marcos da definição: alerta_percentuais, 100 e os percentuais das regras de
-- escalonamento ativas (podem passar de 100, até 200).
create or replace function privado.marcos_sla(p_definicao_id bigint) returns smallint[]
language sql stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(m order by m), '{100}')::smallint[] from (
    select unnest(d.alerta_percentuais) as m from public.definicoes_sla d where d.id = p_definicao_id
    union select 100::smallint
    union select r.percentual from public.regras_escalonamento r
           where r.definicao_sla_id = p_definicao_id and r.ativo
  ) x;
$$;
revoke execute on function privado.marcos_sla(bigint) from public, anon, authenticated;

-- definir_proximo_marco de SD-114.
create or replace function privado.definir_proximo_marco(p_relogio_id bigint, p_agora timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v    record;
  v_p  smallint;
  v_alvo integer;
begin
  select r.*, d.calendario_id into v
    from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
   where r.id = p_relogio_id;
  select min(m) into v_p from unnest(privado.marcos_sla(v.definicao_sla_id)) m
   where m > v.ultimo_alerta_percentual;
  if v_p is null or v.ultimo_reinicio_em is null or v.concluido_em is not null then
    update public.relogios_sla set proximo_marco_em = null, proximo_marco_percentual = v_p
     where id = p_relogio_id;
    return;
  end if;
  v_alvo := ceil(v.meta_minutos * v_p / 100.0)::integer - v.consumido_minutos;
  update public.relogios_sla
     set proximo_marco_percentual = v_p,
         proximo_marco_em = case when v_alvo <= 0 then p_agora
                                 else privado.somar_minutos_uteis(v.calendario_id, v.ultimo_reinicio_em, v_alvo) end
   where id = p_relogio_id;
end;
$$;
revoke execute on function privado.definir_proximo_marco(bigint, timestamptz) from public, anon, authenticated;

-- Fotografia da violação (RN-325, RN-327), evento do relógio e atividade
-- interna. Idempotente pela unicidade de violacoes_sla.relogio_id.
create or replace function privado.registrar_violacao_sla(
  p_relogio_id bigint, p_violado_em timestamptz, p_reatribuir boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_coordenador uuid;
begin
  select r.id, r.tarefa_id, r.definicao_sla_id, r.meta_minutos, r.prazo_em, d.metrica, c.fuso,
         d.reatribuir_coordenador, t.prioridade, t.responsavel_id, t.grupo_atribuido_id, t.lote_demo_id
    into v
    from public.relogios_sla r
    join public.definicoes_sla d on d.id = r.definicao_sla_id
    join public.calendarios c on c.id = d.calendario_id
    join public.tarefas t on t.id = r.tarefa_id
   where r.id = p_relogio_id;
  insert into public.violacoes_sla (relogio_id, tarefa_id, definicao_sla_id, metrica, meta_minutos, prazo_em,
                                    violado_em, prioridade, responsavel_id, grupo_id, lote_demo_id)
  values (v.id, v.tarefa_id, v.definicao_sla_id, v.metrica, v.meta_minutos, v.prazo_em,
          p_violado_em, v.prioridade, v.responsavel_id, v.grupo_atribuido_id, v.lote_demo_id)
  on conflict (relogio_id) do nothing;
  if not found then
    return;
  end if;
  insert into public.eventos_relogio_sla (relogio_id, evento, ocorrido_em) values (v.id, 'violar', p_violado_em);
  insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
  values (v.tarefa_id, 'sla_violado', 'interna',
          'Violou o SLA de ' || v.metrica || ' às ' || to_char(p_violado_em at time zone v.fuso, 'HH24:MI'),
          jsonb_build_object('relogio_id', v.id, 'metrica', v.metrica, 'violado_em', p_violado_em),
          v.lote_demo_id);
  -- RN-326: só em 100% pelo tique ou pg_cron, só resolução, só sem
  -- responsável, e se a definição não desligou. Sem coordenador ativo no
  -- grupo, nada é reatribuído: o despachante avisa os administradores pelo
  -- evento sla_violado (dados.sem_coordenador).
  if p_reatribuir and v.metrica = 'resolucao' and v.reatribuir_coordenador and v.responsavel_id is null then
    select m.usuario_id into v_coordenador
      from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
     where m.grupo_id = v.grupo_atribuido_id and m.eh_coordenador and p.ativo and p.anonimizado_em is null
     order by m.adicionado_em, m.usuario_id
     limit 1;
    if v_coordenador is null then
      update public.eventos_atividade e
         set dados = e.dados || '{"sem_coordenador": true}'::jsonb
       where e.tarefa_id = v.tarefa_id and e.tipo_evento = 'sla_violado' and (e.dados ->> 'relogio_id')::bigint = v.id;
    else
      update public.tarefas set responsavel_id = v_coordenador where id = v.tarefa_id;
      insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
      values (v.tarefa_id, 'atribuido', 'interna', 'Atribuído ao coordenador do grupo por violação de SLA',
              jsonb_build_object('responsavel_id', v_coordenador, 'motivo', 'sla_violado'), v.lote_demo_id);
    end if;
  end if;
end;
$$;
revoke execute on function privado.registrar_violacao_sla(bigint, timestamptz, boolean) from public, anon, authenticated;

-- SD-114: eventos do relógio. p_definicao_nova só para 'reclassificar'.
-- Eventos sem efeito (pausar o que já está pausado, parar o que já parou)
-- não gravam nada.
create or replace function privado.aplicar_evento_relogio(
  p_relogio_id bigint, p_evento text, p_momento timestamptz, p_definicao_nova bigint default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v          record;
  v_cal      bigint;
  v_consumo  integer;
  v_restante integer;
  v_meta_nova integer;
  v_cal_novo bigint;
begin
  select r.*, d.calendario_id as cal into v
    from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
   where r.id = p_relogio_id
   for update of r;
  if not found then
    raise exception 'relógio inexistente' using errcode = 'P0002';
  end if;
  v_cal := v.cal;
  v_consumo := v.consumido_minutos
               + case when v.ultimo_reinicio_em is null then 0
                      else privado.minutos_uteis_entre(v_cal, v.ultimo_reinicio_em, p_momento) end;

  if p_evento = 'iniciar' then                       -- RN-311, RN-329
    update public.relogios_sla
       set consumido_minutos = 0, ultimo_reinicio_em = p_momento, iniciado_em = p_momento,
           prazo_em = privado.somar_minutos_uteis(v_cal, p_momento, v.meta_minutos),
           estado = 'em_curso', pausado_desde = null, concluido_em = null, ultimo_alerta_percentual = 0
     where id = p_relogio_id;
    perform privado.definir_proximo_marco(p_relogio_id, p_momento);

  elsif p_evento = 'pausar' then                     -- RN-314
    if v.ultimo_reinicio_em is null or v.concluido_em is not null then
      return;
    end if;
    update public.relogios_sla
       set consumido_minutos = v_consumo, ultimo_reinicio_em = null, pausado_desde = p_momento,
           estado = case when estado = 'em_curso' then 'pausado' else estado end,
           proximo_marco_em = null
     where id = p_relogio_id;

  elsif p_evento = 'retomar' then                    -- RN-315
    if v.pausado_desde is null or v.concluido_em is not null then
      return;
    end if;
    v_restante := v.meta_minutos - v.consumido_minutos;
    update public.relogios_sla
       set minutos_pausados = minutos_pausados
                              + greatest(floor(extract(epoch from (p_momento - v.pausado_desde)) / 60)::integer, 0),
           pausado_desde = null, ultimo_reinicio_em = p_momento,
           estado = case when estado = 'pausado' then 'em_curso' else estado end,
           prazo_em = case when v_restante > 0 then privado.somar_minutos_uteis(v_cal, p_momento, v_restante)
                           else prazo_em end
     where id = p_relogio_id;
    perform privado.definir_proximo_marco(p_relogio_id, p_momento);

  elsif p_evento = 'reabrir' then                    -- RN-316
    if v.concluido_em is null or v.estado = 'cancelado' then
      return;
    end if;
    v_restante := v.meta_minutos - v.consumido_minutos;
    update public.relogios_sla
       set concluido_em = null, ultimo_reinicio_em = p_momento,
           estado = case when violado_em is null then 'em_curso' else 'violado' end,
           prazo_em = case when v_restante > 0 then privado.somar_minutos_uteis(v_cal, p_momento, v_restante)
                           else prazo_em end
     where id = p_relogio_id;
    perform privado.definir_proximo_marco(p_relogio_id, p_momento);

  elsif p_evento in ('cumprir', 'cancelar') then     -- RN-312, RN-313
    if v.concluido_em is not null then
      return;
    end if;
    -- Passou da meta sem o tique ter marcado: a violação vale no prazo.
    if p_evento = 'cumprir' and v.violado_em is null and v_consumo > v.meta_minutos then
      update public.relogios_sla set violado_em = prazo_em, estado = 'violado' where id = p_relogio_id;
      perform privado.registrar_violacao_sla(p_relogio_id, v.prazo_em);
      select r.*, d.calendario_id as cal into v
        from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
       where r.id = p_relogio_id;
    end if;
    update public.relogios_sla
       set consumido_minutos = v_consumo, ultimo_reinicio_em = null, proximo_marco_em = null,
           minutos_pausados = minutos_pausados
                              + case when pausado_desde is null then 0
                                     else greatest(floor(extract(epoch from (p_momento - pausado_desde)) / 60)::integer, 0) end,
           pausado_desde = null, concluido_em = p_momento,
           estado = case when p_evento = 'cancelar' then 'cancelado'
                         when violado_em is null then 'cumprido' else 'violado' end
     where id = p_relogio_id;

  elsif p_evento = 'reclassificar' then              -- RN-321, RN-322
    if p_definicao_nova is null or p_definicao_nova = v.definicao_sla_id or v.concluido_em is not null then
      return;
    end if;
    select d.duracao_minutos, d.calendario_id into v_meta_nova, v_cal_novo
      from public.definicoes_sla d where d.id = p_definicao_nova;
    if not found then
      raise exception 'definição inexistente' using errcode = 'P0002';
    end if;
    update public.relogios_sla
       set definicao_sla_id = p_definicao_nova, meta_minutos = v_meta_nova,
           consumido_minutos = v_consumo,
           ultimo_reinicio_em = case when ultimo_reinicio_em is null then null else p_momento end
     where id = p_relogio_id;
    if v_consumo >= v_meta_nova and v.violado_em is null then
      update public.relogios_sla
         set violado_em = p_momento, estado = 'violado', violado_por_reclassificacao = true
       where id = p_relogio_id;
      perform privado.registrar_violacao_sla(p_relogio_id, p_momento);
    elsif v.ultimo_reinicio_em is not null then
      update public.relogios_sla
         set prazo_em = privado.somar_minutos_uteis(v_cal_novo, p_momento, v_meta_nova - v_consumo)
       where id = p_relogio_id;
    end if;
    perform privado.definir_proximo_marco(p_relogio_id, p_momento);

  elsif p_evento = 'recalcular' then                 -- RN-319, mesma meta
    if v.ultimo_reinicio_em is not null and v.meta_minutos > v.consumido_minutos then
      update public.relogios_sla
         set prazo_em = privado.somar_minutos_uteis(v_cal, v.ultimo_reinicio_em, v.meta_minutos - v.consumido_minutos)
       where id = p_relogio_id;
      perform privado.definir_proximo_marco(p_relogio_id, p_momento);
    end if;
    update public.relogios_sla set precisa_recalculo = false where id = p_relogio_id;

  else
    raise exception 'evento de relógio inválido: %', p_evento using errcode = '22023';
  end if;

  insert into public.eventos_relogio_sla (relogio_id, evento, ocorrido_em)
  values (p_relogio_id, p_evento, p_momento);
end;
$$;
revoke execute on function privado.aplicar_evento_relogio(bigint, text, timestamptz, bigint) from public, anon, authenticated;

-- Definição aplicável (RN-306, RN-307, simplificada): mesma métrica e tipo,
-- ativa; a específica do item (do RITM ou do RITM pai da SCTASK) vem antes
-- da genérica, e a da prioridade exata antes da sem prioridade.
create or replace function privado.definicao_sla_aplicavel(p_tarefa_id bigint, p_metrica text)
returns bigint
language sql stable
security definer
set search_path = ''
as $$
  select d.id
    from public.tarefas t
    join public.definicoes_sla d on d.tipo_registro = t.tipo and d.metrica = p_metrica and d.ativo
   where t.id = p_tarefa_id
     and (d.prioridade is null or d.prioridade = t.prioridade)
     and (d.item_catalogo_id is null
          or d.item_catalogo_id = coalesce(
               (select ir.item_catalogo_id from public.itens_requisicao ir where ir.id = t.id),
               (select ir.item_catalogo_id from public.itens_requisicao ir where ir.id = t.pai_id)))
   order by (d.item_catalogo_id is not null) desc, (d.prioridade is not null) desc, d.id
   limit 1;
$$;
revoke execute on function privado.definicao_sla_aplicavel(bigint, text) from public, anon, authenticated;

-- Cria e inicia os relógios de resposta e resolução que ainda não existem.
create or replace function privado.iniciar_relogios(p_tarefa_id bigint, p_momento timestamptz)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_metrica text;
  v_def     bigint;
  v_id      bigint;
  v_n       integer := 0;
begin
  foreach v_metrica in array array['resposta', 'resolucao'] loop
    v_def := privado.definicao_sla_aplicavel(p_tarefa_id, v_metrica);
    if v_def is null or exists (select 1 from public.relogios_sla r
                                  join public.definicoes_sla d on d.id = r.definicao_sla_id
                                 where r.tarefa_id = p_tarefa_id and d.metrica = v_metrica) then
      continue;
    end if;
    insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em, iniciado_em)
    values (p_tarefa_id, v_def, p_momento, p_momento)
    returning id into v_id;
    perform privado.aplicar_evento_relogio(v_id, 'iniciar', p_momento);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function privado.iniciar_relogios(bigint, timestamptz) from public, anon, authenticated;

-- Início do relógio por tipo (RN-311, RN-329, RN-309): INC e PRB na criação;
-- RITM ao entrar em 'aberto'; tarefa ao entrar em 'aberta'. REQ e CHG não têm.
create or replace function privado.estado_inicia_sla(p_tipo text, p_estado text) returns boolean
language sql immutable
set search_path = ''
as $$
  select case
    when p_tipo in ('incidente', 'problema') then true
    when p_tipo = 'item_requisicao' then p_estado = 'aberto'
    when p_tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') then p_estado = 'aberta'
    else false end;
$$;
revoke execute on function privado.estado_inicia_sla(text, text) from public, anon, authenticated;

-- Estado que para o relógio de resolução (RN-313): terminal do tipo, ou
-- 'resolvido' de INC e PRB.
create or replace function privado.estado_para_sla(p_tipo text, p_estado text) returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select (p_tipo in ('incidente', 'problema') and p_estado = 'resolvido')
      or coalesce((select e.terminal from public.estados_por_tipo e where e.tipo = p_tipo and e.estado = p_estado), false);
$$;
revoke execute on function privado.estado_para_sla(text, text) from public, anon, authenticated;

create or replace function privado.sla_ao_inserir_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if privado.estado_inicia_sla(new.tipo, new.estado) and not privado.estado_para_sla(new.tipo, new.estado) then
    perform privado.iniciar_relogios(new.id, new.criado_em);
  end if;
  return null;
end;
$$;
revoke execute on function privado.sla_ao_inserir_tarefa() from public, anon, authenticated;
create or replace trigger trg_tarefas_sla_inserir after insert on public.tarefas
  for each row execute function privado.sla_ao_inserir_tarefa();

-- Gatilho de SD-114: toda mudança de estado, motivo de espera ou prioridade,
-- venha da tela, da API, do e-mail, da integração ou de rotina, passa aqui na
-- mesma transação.
create or replace function privado.sla_ao_alterar_tarefa() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agora       timestamptz := now();
  v_parou_novo  boolean := privado.estado_para_sla(new.tipo, new.estado);
  v_parou_velho boolean := privado.estado_para_sla(old.tipo, old.estado);
  v_pausa_novo  boolean;
  v_pausa_velho boolean;
  v_def_nova    bigint;
  r             record;
begin
  if new.estado is not distinct from old.estado and new.motivo_espera is not distinct from old.motivo_espera
     and new.prioridade is not distinct from old.prioridade then
    return null;
  end if;
  if privado.estado_inicia_sla(new.tipo, new.estado) and not v_parou_novo
     and (new.estado is distinct from old.estado) then
    perform privado.iniciar_relogios(new.id, v_agora);
  end if;
  for r in
    select rl.id, rl.definicao_sla_id, rl.concluido_em, rl.estado, d.metrica, d.estados_pausa
      from public.relogios_sla rl join public.definicoes_sla d on d.id = rl.definicao_sla_id
     where rl.tarefa_id = new.id
  loop
    if r.metrica = 'resposta' then                    -- RN-312: não pausa
      if r.concluido_em is null and (new.estado = 'em_atendimento' or v_parou_novo) then
        perform privado.aplicar_evento_relogio(r.id,
          case when v_parou_novo and new.estado like 'cancel%' then 'cancelar' else 'cumprir' end, v_agora);
      end if;
    elsif r.concluido_em is null then
      if v_parou_novo then
        perform privado.aplicar_evento_relogio(r.id,
          case when new.estado like 'cancel%' then 'cancelar' else 'cumprir' end, v_agora);
      else
        v_pausa_novo := new.estado = any (r.estados_pausa)
          and coalesce((select m.pausa_sla from public.motivos_espera m where m.codigo = new.motivo_espera), true);
        v_pausa_velho := old.estado = any (r.estados_pausa)
          and coalesce((select m.pausa_sla from public.motivos_espera m where m.codigo = old.motivo_espera), true);
        if v_pausa_novo and not v_pausa_velho then
          perform privado.aplicar_evento_relogio(r.id, 'pausar', v_agora);
        elsif v_pausa_velho and not v_pausa_novo then
          perform privado.aplicar_evento_relogio(r.id, 'retomar', v_agora);
        end if;
      end if;
    elsif v_parou_velho and not v_parou_novo then     -- RN-316
      perform privado.aplicar_evento_relogio(r.id, 'reabrir', v_agora);
    end if;
    -- RN-321: prioridade nova reavalia a definição dos relógios em curso.
    if new.prioridade is distinct from old.prioridade then
      v_def_nova := privado.definicao_sla_aplicavel(new.id, r.metrica);
      if v_def_nova is not null and v_def_nova <> r.definicao_sla_id
         and (select rl.concluido_em from public.relogios_sla rl where rl.id = r.id) is null then
        perform privado.aplicar_evento_relogio(r.id, 'reclassificar', v_agora, v_def_nova);
      end if;
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function privado.sla_ao_alterar_tarefa() from public, anon, authenticated;
create or replace trigger trg_tarefas_sla_alterar after update of estado, motivo_espera, prioridade on public.tarefas
  for each row execute function privado.sla_ao_alterar_tarefa();

-- RN-319: feriado ou expediente alterado marca os relógios em curso do
-- calendário; o tique recalcula em lotes.
create or replace function privado.marcar_recalculo_sla() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.relogios_sla r
     set precisa_recalculo = true
   where r.concluido_em is null and not r.precisa_recalculo
     and r.definicao_sla_id in (select d.id from public.definicoes_sla d
                                 where d.calendario_id = coalesce(new.calendario_id, old.calendario_id));
  return null;
end;
$$;
revoke execute on function privado.marcar_recalculo_sla() from public, anon, authenticated;
create or replace trigger trg_feriados_recalculo after insert or update or delete on public.feriados
  for each row execute function privado.marcar_recalculo_sla();
create or replace trigger trg_horarios_recalculo after insert or update or delete on public.horarios_expediente
  for each row execute function privado.marcar_recalculo_sla();

-- SD-115: avaliação periódica, pelo pg_cron a cada minuto e no início do
-- tique. Cada relógio é reservado com skip locked e cada marco dispara uma
-- vez (só se maior que ultimo_alerta_percentual). Devolve contagens; as
-- ações de regras_escalonamento e a reatribuição ao coordenador (RN-323,
-- RN-324, RN-326) saem do despachante, que lê os eventos sla_alerta e
-- sla_violado.
create or replace function privado.avaliar_slas(p_lote integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r          record;
  v_recalc   integer := 0;
  v_alertas  integer := 0;
  v_violacoes integer := 0;
  v_cadencia integer;
  v_tique_atrasado boolean;
begin
  for r in
    select id from public.relogios_sla
     where precisa_recalculo and concluido_em is null
     order by id limit p_lote
     for update skip locked
  loop
    perform privado.aplicar_evento_relogio(r.id, 'recalcular', now());
    v_recalc := v_recalc + 1;
  end loop;
  update public.relogios_sla set precisa_recalculo = false where precisa_recalculo and concluido_em is not null;

  for r in
    select rl.id, rl.tarefa_id, rl.proximo_marco_percentual as p, rl.proximo_marco_em as em, rl.violado_em,
           t.lote_demo_id, d.metrica
      from public.relogios_sla rl
      join public.tarefas t on t.id = rl.tarefa_id
      join public.definicoes_sla d on d.id = rl.definicao_sla_id
     where rl.proximo_marco_em <= now() and rl.concluido_em is null
     order by rl.proximo_marco_em
     limit p_lote
     for update of rl skip locked
  loop
    if r.p >= 100 and r.violado_em is null then       -- RN-317, RN-325
      update public.relogios_sla set violado_em = r.em, estado = 'violado' where id = r.id;
      perform privado.registrar_violacao_sla(r.id, r.em, true);
      v_violacoes := v_violacoes + 1;
    else
      insert into public.eventos_relogio_sla (relogio_id, evento, motivo, ocorrido_em)
      values (r.id, 'alertar', r.p || '%', r.em);
      insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, lote_demo_id)
      values (r.tarefa_id, 'sla_alerta', 'interna', 'SLA de ' || r.metrica || ' em ' || r.p || '%',
              jsonb_build_object('relogio_id', r.id, 'percentual', r.p, 'metrica', r.metrica), r.lote_demo_id);
      v_alertas := v_alertas + 1;
    end if;
    update public.relogios_sla set ultimo_alerta_percentual = r.p where id = r.id;
    perform privado.definir_proximo_marco(r.id, now());
  end loop;
  -- SD-108: vigia do tique. Atrasado = sem execução ok de 'tique' há mais de
  -- 3 vezes a última cadência gravada (padrão 60 s). O resultado vai para
  -- execucoes_job.detalhes da execução 'sla', lido pelo painel técnico.
  select coalesce((j.detalhes ->> 'cadencia_segundos')::integer, 60) into v_cadencia
    from public.execucoes_job j where j.nome = 'tique' order by j.inicio_em desc limit 1;
  v_tique_atrasado := not exists (
    select 1 from public.execucoes_job j
     where j.nome = 'tique' and j.resultado in ('ok', 'parcial')
       and j.fim_em > now() - make_interval(secs => 3 * coalesce(v_cadencia, 60)));
  return jsonb_build_object('recalculados', v_recalc, 'alertas', v_alertas, 'violacoes', v_violacoes,
                            'tique_atrasado', v_tique_atrasado);
end;
$$;
revoke execute on function privado.avaliar_slas(integer) from public, anon, authenticated;

-- Alvo do pg_cron (SD-132): cron.schedule('feedsm_sla', '* * * * *',
-- 'select privado.executar_job_sql(''sla'')'), criado por migração. Grava uma
-- linha em execucoes_job no fim, com o resultado e as contagens.
create or replace function privado.executar_job_sql(p_nome text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inicio timestamptz := clock_timestamp();
  v_res    jsonb;
begin
  if p_nome <> 'sla' then
    raise exception 'job SQL desconhecido: %', p_nome using errcode = '22023';
  end if;
  begin
    v_res := privado.avaliar_slas(500);
    insert into public.execucoes_job (nome, gatilho, inicio_em, fim_em, resultado, itens_processados, detalhes)
    values ('sla', 'pg_cron', v_inicio, clock_timestamp(), 'ok',
            (v_res ->> 'recalculados')::integer + (v_res ->> 'alertas')::integer + (v_res ->> 'violacoes')::integer,
            v_res);
  exception when others then
    insert into public.execucoes_job (nome, gatilho, inicio_em, fim_em, resultado, erro)
    values ('sla', 'pg_cron', v_inicio, clock_timestamp(), 'erro', left(sqlerrm, 2000));
  end;
end;
$$;
revoke execute on function privado.executar_job_sql(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 14. Kanban e visões salvas
-- ---------------------------------------------------------------------
create table if not exists public.visoes_salvas (
  id                 bigint      generated always as identity primary key,
  dono_id            uuid        not null references public.perfis (id) on delete cascade,
  nome               text        not null check (char_length(nome) between 1 and 80),
  formato            text        not null check (formato in ('lista', 'kanban', 'calendario')),
  filtros            jsonb       not null default '{}'::jsonb check (jsonb_typeof(filtros) = 'object'),
  agrupar_por        text        check (agrupar_por in ('estado', 'grupo', 'responsavel', 'prioridade', 'pai')),
  raias_por          text        check (raias_por in ('responsavel', 'prioridade', 'tipo', 'grupo')),
  colunas            jsonb,
  ordenacao          text        not null default 'prioridade' check (ordenacao in ('prioridade', 'prazo_sla', 'criado_em', 'atualizado_em')),
  compartilhada_grupo_id bigint  references public.grupos (id) on delete set null,
  padrao             boolean     not null default false,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);
alter table public.visoes_salvas enable row level security;
create index if not exists idx_visoes_dono on public.visoes_salvas (dono_id);
create index if not exists idx_visoes_grupo on public.visoes_salvas (compartilhada_grupo_id);
create or replace trigger trg_visoes_atualizado_em before update on public.visoes_salvas
  for each row execute function privado.definir_atualizado_em();

create table if not exists public.limites_wip (
  grupo_id  bigint   not null references public.grupos (id) on delete cascade,
  tipo      text     not null,
  estado    text     not null,
  limite    smallint not null check (limite between 1 and 999),
  primary key (grupo_id, tipo, estado),
  foreign key (tipo, estado) references public.estados_por_tipo (tipo, estado) on delete cascade
);
alter table public.limites_wip enable row level security;
create index if not exists idx_limites_wip_estado on public.limites_wip (tipo, estado);

-- Configuração do quadro por grupo (RN-717, P-049): raia padrão e colunas
-- exibidas; o WIP do grupo fica em limites_wip. Uma linha por grupo; sem
-- linha, vale o padrão global de /administracao/kanban. Membros leem;
-- grava quem coordena o grupo (membros_grupo.eh_coordenador, conferido na
-- RLS por privado.coordena_grupo) ou o administrador (politicas-rls.md 5.12).
create table if not exists public.configuracoes_kanban_grupo (
  grupo_id          bigint      primary key references public.grupos (id) on delete cascade,
  raia_padrao       text        check (raia_padrao in ('responsavel', 'prioridade', 'tipo', 'grupo')),
  -- Colunas normalizadas da RN-701 mais as ocultáveis da RN-703.
  colunas_exibidas  text[]      not null default array['novo_ou_aberto', 'em_atendimento', 'em_espera', 'resolvido_ou_concluido']
                                check (cardinality(colunas_exibidas) between 1 and 6
                                       and colunas_exibidas <@ array['novo_ou_aberto', 'em_atendimento', 'em_espera',
                                         'resolvido_ou_concluido', 'pendente', 'cancelados']::text[]),
  atualizado_em     timestamptz not null default now()
);
alter table public.configuracoes_kanban_grupo enable row level security;
create or replace trigger trg_config_kanban_atualizado_em before update on public.configuracoes_kanban_grupo
  for each row execute function privado.definir_atualizado_em();

-- ---------------------------------------------------------------------
-- 15. Feed: eventos de atividade com visibilidade (D-011)
-- ---------------------------------------------------------------------
-- "resumo" nunca leva o corpo de nota privada: evento interno diz só
-- "Nota privada adicionada por <nome>". O corpo fica em notas_privadas.
create table if not exists public.eventos_atividade (
  id            bigint      generated always as identity primary key,
  tarefa_id     bigint      not null references public.tarefas (id) on delete cascade,
  ator_id       uuid        references public.perfis (id) on delete set null,
  tipo_evento   text        not null check (tipo_evento in ('criado', 'estado_alterado', 'atribuido', 'nota_publica',
                                                            'nota_privada', 'anexo', 'aprovacao_solicitada',
                                                            'aprovacao_decidida', 'sla_alerta', 'sla_violado',
                                                            'vinculo', 'prioridade_alterada')),
  visibilidade  text        not null check (visibilidade in ('publica', 'interna')),
  resumo        text        not null check (char_length(resumo) between 1 and 300),
  dados         jsonb       not null default '{}'::jsonb,
  lote_demo_id  uuid        references public.lotes_demo (id) on delete cascade,
  criado_em     timestamptz not null default now(),
  -- Outbox (ADR 0020, SD-100, SD-119): id_evento é copiado para fila_envios e
  -- entregas_webhook; despachado_em nulo = ainda não despachado.
  id_evento     uuid        not null default gen_random_uuid(),
  despachado_em timestamptz,
  id_correlacao uuid        default privado.id_correlacao_atual(),
  constraint ck_eventos_nota_privada check (tipo_evento <> 'nota_privada' or visibilidade = 'interna'),
  -- Vínculo pode apontar para PRB ou CHG (RN-026, RN-035): sempre interno (REV-021).
  constraint ck_eventos_vinculo check (tipo_evento <> 'vinculo' or visibilidade = 'interna')
);
alter table public.eventos_atividade enable row level security;
create unique index if not exists uq_eventos_atividade_id_evento on public.eventos_atividade (id_evento);
create index if not exists idx_eventos_nao_despachados on public.eventos_atividade (id) where despachado_em is null;
create index if not exists idx_eventos_tarefa on public.eventos_atividade (tarefa_id, criado_em desc);
create index if not exists idx_eventos_ator on public.eventos_atividade (ator_id);
create index if not exists idx_eventos_criado on public.eventos_atividade (criado_em desc);
create index if not exists idx_eventos_lote_demo on public.eventos_atividade (lote_demo_id) where lote_demo_id is not null;

-- Evento público de anexo só de anexo público do mesmo registro (REV-021):
-- dados.anexo_id obrigatório; anexo interno ou ausente recusa o evento.
create or replace function privado.conferir_evento_anexo() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tipo_evento = 'anexo' and new.visibilidade = 'publica'
     and not exists (select 1 from public.anexos a
                      where a.id = case when (new.dados ->> 'anexo_id') ~ '^[0-9]{1,18}$'
                                        then (new.dados ->> 'anexo_id')::bigint end
                        and a.tarefa_id = new.tarefa_id and a.visibilidade = 'publica') then
    raise exception 'evento público de anexo exige anexo público do registro' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_evento_anexo() from public, anon, authenticated;
create or replace trigger trg_eventos_anexo before insert or update of tipo_evento, visibilidade, dados
  on public.eventos_atividade for each row execute function privado.conferir_evento_anexo();

-- ---------------------------------------------------------------------
-- 16. Notificações: regras, modelos, caixa no app e fila de envio
-- ---------------------------------------------------------------------
create table if not exists public.modelos_mensagem (
  id          bigint      generated always as identity primary key,
  codigo      text        not null unique check (codigo ~ '^[a-z][a-z0-9_]{0,59}$'),
  canal       text        not null check (canal in ('email', 'slack', 'teams', 'app')),
  assunto     text        check (char_length(assunto) <= 200),
  corpo       text        not null check (char_length(corpo) between 1 and 20000),
  ativo       boolean     not null default true,
  atualizado_em timestamptz not null default now()
);
alter table public.modelos_mensagem enable row level security;

create table if not exists public.regras_notificacao (
  id              bigint      generated always as identity primary key,
  nome            text        not null check (char_length(nome) between 1 and 120),
  tipo_registro   text        check (tipo_registro in ('requisicao', 'item_requisicao', 'tarefa_catalogo',
                                              'incidente', 'tarefa_incidente', 'problema',
                                              'tarefa_problema', 'mudanca', 'tarefa_mudanca', 'aprovacao')),
  evento          text        not null check (evento in ('criado', 'estado_alterado', 'atribuido', 'nota_publica',
                                                         'nota_privada', 'aprovacao_solicitada', 'aprovacao_decidida',
                                                         'sla_alerta', 'sla_violado')),
  destinatarios   text[]      not null check (destinatarios <@ array['solicitante', 'beneficiario', 'responsavel',
                                              'grupo_atribuido', 'coordenador', 'aprovador', 'observador']::text[]),
  canais          text[]      not null check (canais <@ array['email', 'slack', 'teams', 'app']::text[]),
  modelo_id       bigint      references public.modelos_mensagem (id) on delete set null,
  ativo           boolean     not null default true,
  -- RN-580 (REV-020): aviso de nota privada só para quem atende, nunca por
  -- e-mail; o texto do aviso nunca leva o corpo (serializador único, CTRL-003).
  constraint ck_regras_nota_privada check (
    evento <> 'nota_privada'
    or (destinatarios <@ array['responsavel', 'grupo_atribuido', 'coordenador']::text[]
        and not ('email' = any (canais)))),
  -- Tarefa filha não notifica solicitante nem beneficiário (RN-035, REV-019).
  constraint ck_regras_tarefa_filha check (
    coalesce(tipo_registro, '') not in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
    or not (destinatarios && array['solicitante', 'beneficiario']::text[]))
);
alter table public.regras_notificacao enable row level security;
create index if not exists idx_regras_notificacao_modelo on public.regras_notificacao (modelo_id);

-- Caixa de notificações dentro do app.
create table if not exists public.notificacoes_app (
  id            bigint      generated always as identity primary key,
  destinatario_id uuid      not null references public.perfis (id) on delete cascade,
  tarefa_id     bigint      references public.tarefas (id) on delete cascade,
  titulo        text        not null check (char_length(titulo) between 1 and 200),
  texto         text        check (char_length(texto) <= 1000),
  lida_em       timestamptz,
  criado_em     timestamptz not null default now()
);
alter table public.notificacoes_app enable row level security;
create index if not exists idx_notificacoes_app_dest on public.notificacoes_app (destinatario_id, lida_em, criado_em desc);
create index if not exists idx_notificacoes_app_tarefa on public.notificacoes_app (tarefa_id);

-- Lembretes e avisos já enviados (SD-129): idempotência dos avisos que não
-- nascem de mudança de registro (SD-119). O job faz insert ... on conflict do
-- nothing returning chave e só enfileira se a linha voltou. Chaves como
-- 'apr:APR0003310:vespera', 'cota:storage:70:2026-12'. Retenção de 180 dias.
create table if not exists public.lembretes_enviados (
  chave      text        primary key check (char_length(chave) between 3 and 200),
  enviado_em timestamptz not null default now()
);
alter table public.lembretes_enviados enable row level security;
create index if not exists idx_lembretes_enviados_data on public.lembretes_enviados (enviado_em);

-- Fila de saída (outbox transacional, RN-581 a RN-583) para e-mail, Slack e
-- Teams: uma linha por evento, canal e destino, gravada na mesma transação da
-- mudança. O conteúdo é montado só pelo serializador único de saída
-- (CTRL-003) a partir da projeção pública e de notas_publicas; não existe
-- coluna para nota privada, e o gatilho privado.recusar_nota_privada_na_saida
-- bloqueia a linha cujo corpo contenha o texto de uma nota privada do
-- registro (REV-031): estado bloqueada_nota_privada, motivo_bloqueio com o id
-- da nota (nunca o texto), conteúdo substituído, sem nova tentativa.
create table if not exists public.fila_envios (
  id               bigint      generated always as identity primary key,
  id_evento        uuid        not null default gen_random_uuid(),
  -- Eventos de registro copiam o tipo do evento de origem. Avisos sem
  -- mudança de registro (SD-119) usam: aprovacao.lembrete,
  -- incidente.aviso_fechamento, carrinho.aviso_expiracao, instalacao.cota e
  -- webhook.desativado.
  tipo_evento      text        not null default 'registro.atualizado' check (tipo_evento ~ '^[a-z_]+\.[a-z_]+$'),
  canal            text        not null check (canal in ('email', 'slack', 'teams')),
  destino          text        not null check (char_length(destino) between 3 and 500),
  destinatario_id  uuid        references public.perfis (id) on delete set null,
  tarefa_id        bigint      references public.tarefas (id) on delete set null,
  nota_publica_id  bigint      references public.notas_publicas (id) on delete set null,
  modelo_id        bigint      references public.modelos_mensagem (id) on delete set null,
  assunto          text        check (char_length(assunto) <= 300),
  corpo            text        not null check (char_length(corpo) <= 50000),
  estado           text        not null default 'pendente'
                               check (estado in ('pendente', 'enviando', 'enviado', 'falhou', 'dead_letter', 'suprimida', 'descartado',
                                                'bloqueada_nota_privada')),
  motivo_supressao text        check (char_length(motivo_supressao) <= 200),
  motivo_bloqueio  text        check (char_length(motivo_bloqueio) <= 300),
  tentativas       smallint    not null default 0,
  proxima_tentativa_em timestamptz not null default now(),
  ultimo_erro      text        check (char_length(ultimo_erro) <= 1000),
  id_externo       text        check (char_length(id_externo) <= 300),
  lote_demo_id     uuid        references public.lotes_demo (id) on delete cascade,
  -- Eventos absorvidos pelo agrupamento de RN-599 (chaves, nunca conteúdo).
  detalhes         jsonb       not null default '{}'::jsonb check (jsonb_typeof(detalhes) = 'object'),
  id_correlacao    uuid        default privado.id_correlacao_atual(),
  criado_em        timestamptz not null default now(),
  enviado_em       timestamptz,
  unique (id_evento, canal, destino)
);
alter table public.fila_envios enable row level security;
-- Inclui 'enviando': reserva vencida volta a ser elegível (SD-109).
create index if not exists idx_fila_envios_pendentes on public.fila_envios (proxima_tentativa_em)
  where estado in ('pendente', 'falhou', 'enviando');
create index if not exists idx_fila_envios_dest on public.fila_envios (destinatario_id);
create index if not exists idx_fila_envios_tarefa on public.fila_envios (tarefa_id);
create index if not exists idx_fila_envios_nota on public.fila_envios (nota_publica_id);
create index if not exists idx_fila_envios_modelo on public.fila_envios (modelo_id);
create index if not exists idx_fila_envios_criado on public.fila_envios (criado_em);
create index if not exists idx_fila_envios_lote_demo on public.fila_envios (lote_demo_id) where lote_demo_id is not null;

-- ---------------------------------------------------------------------
-- 17. Integrações: mapeamentos, eventos recebidos, webhooks de saída
-- ---------------------------------------------------------------------
create table if not exists public.mapeamentos_integracao (
  id             bigint      generated always as identity primary key,
  origem_id      bigint      not null references public.origens_integracao (id) on delete cascade,
  predefinicao   text        check (predefinicao in ('alertmanager', 'grafana', 'generico')),
  regras         jsonb       not null check (jsonb_typeof(regras) = 'object'),
  versao         integer     not null default 1,
  ativo          boolean     not null default true,
  atualizado_em  timestamptz not null default now()
);
alter table public.mapeamentos_integracao enable row level security;
create index if not exists idx_mapeamentos_origem on public.mapeamentos_integracao (origem_id);

-- Entregas brutas recebidas por webhook e por e-mail (RN-568, RN-570): a
-- "fila interna" do processamento assíncrono. A rota grava, responde 202 e o
-- processador lê. Corpo truncado em 64 KB, sem cabeçalhos de autenticação,
-- guardado 7 dias (P-027, CTRL-042).
create table if not exists public.entregas_recebidas (
  id               bigint      generated always as identity primary key,
  id_entrega       uuid        not null unique default gen_random_uuid(),
  origem_id        bigint      not null references public.origens_integracao (id) on delete cascade,
  corpo            jsonb       not null,
  tamanho_bytes    integer     not null check (tamanho_bytes between 0 and 36700160),
  ip               inet,
  estado           text        not null default 'pendente'
                               check (estado in ('pendente', 'processando', 'processada', 'erro', 'descartada')),
  tentativas       smallint    not null default 0,
  erro             text        check (char_length(erro) <= 1000),
  recebida_em      timestamptz not null default now(),
  -- Reserva com espera entre tentativas (SD-109, SD-122); 'erro' é final,
  -- depois de 5 tentativas.
  proxima_tentativa_em timestamptz not null default now(),
  processada_em    timestamptz
);
alter table public.entregas_recebidas enable row level security;
create index if not exists idx_entregas_recebidas_origem on public.entregas_recebidas (origem_id, recebida_em desc);
create index if not exists idx_entregas_recebidas_pendentes on public.entregas_recebidas (proxima_tentativa_em)
  where estado in ('pendente', 'processando');

-- Eventos de entrada com deduplicação (RN-571 a RN-576): um alerta por
-- (origem, chave_deduplicacao) enquanto disparado. Nomes antigos nos
-- documentos: alertas_integracao, eventos_integracao.
create table if not exists public.eventos_recebidos (
  id                 bigint      generated always as identity primary key,
  origem_id          bigint      not null references public.origens_integracao (id) on delete cascade,
  chave_deduplicacao text        not null check (char_length(chave_deduplicacao) between 1 and 300),
  chave_correlacao   text        check (char_length(chave_correlacao) <= 300),
  tarefa_id          bigint      references public.tarefas (id) on delete set null,
  estado             text        not null default 'disparado' check (estado in ('disparado', 'resolvido')),
  ocorrencias        integer     not null default 1 check (ocorrencias >= 1),
  primeiro_em        timestamptz not null default now(),
  visto_em           timestamptz not null default now(),
  resolvido_em       timestamptz,
  ultimo_payload     jsonb,
  ultima_entrega_id  bigint      references public.entregas_recebidas (id) on delete set null,
  id_correlacao      uuid        default privado.id_correlacao_atual(),
  constraint ck_eventos_recebidos_resolvido check ((estado = 'resolvido') = (resolvido_em is not null))
);
alter table public.eventos_recebidos enable row level security;
create unique index if not exists uq_eventos_recebidos_disparado on public.eventos_recebidos (origem_id, chave_deduplicacao)
  where estado = 'disparado';
create index if not exists idx_eventos_recebidos_correlacao on public.eventos_recebidos (origem_id, chave_correlacao, primeiro_em desc)
  where chave_correlacao is not null;
create index if not exists idx_eventos_recebidos_tarefa on public.eventos_recebidos (tarefa_id);
create index if not exists idx_eventos_recebidos_entrega on public.eventos_recebidos (ultima_entrega_id);
create index if not exists idx_eventos_recebidos_visto on public.eventos_recebidos (visto_em);

-- Idempotência da API (RN-559, RN-560, CTRL-043): guardada 24 horas.
create table if not exists public.chaves_idempotencia (
  origem_id       bigint      not null references public.origens_integracao (id) on delete cascade,
  chave           text        not null check (chave ~ '^[A-Za-z0-9_-]{1,128}$'),
  hash_corpo      bytea       not null check (octet_length(hash_corpo) = 32),
  estado          text        not null default 'em_andamento' check (estado in ('em_andamento', 'concluida')),
  status_http     smallint,
  corpo_resposta  jsonb,
  criado_em       timestamptz not null default now(),
  expira_em       timestamptz not null default now() + interval '24 hours',
  primary key (origem_id, chave)
);
alter table public.chaves_idempotencia enable row level security;
create index if not exists idx_chaves_idempotencia_expira on public.chaves_idempotencia (expira_em);

-- Threading de e-mail para ticket: Message-ID de cada mensagem trocada.
create table if not exists public.mensagens_email (
  id              bigint      generated always as identity primary key,
  message_id      text        not null unique check (char_length(message_id) <= 998),
  em_resposta_a   text        check (char_length(em_resposta_a) <= 998),
  direcao         text        not null check (direcao in ('entrada', 'saida')),
  tarefa_id       bigint      references public.tarefas (id) on delete set null,
  nota_publica_id bigint      references public.notas_publicas (id) on delete set null,
  origem_id       bigint      references public.origens_integracao (id) on delete set null,
  remetente       text        check (char_length(remetente) <= 254),
  -- Entrada: resultado de SPF, DKIM e DMARC (RN-578) e destino da mensagem
  -- (RN-579, P-023). Quarentena guardada 30 dias.
  situacao        text        not null default 'processada'
                              check (situacao in ('processada', 'quarentena', 'descartada', 'enviada')),
  motivo          text        check (char_length(motivo) <= 200),
  autenticacao    jsonb,
  criado_em       timestamptz not null default now()
);
alter table public.mensagens_email enable row level security;
create index if not exists idx_mensagens_email_origem on public.mensagens_email (origem_id, situacao);
create index if not exists idx_mensagens_email_tarefa on public.mensagens_email (tarefa_id);
create index if not exists idx_mensagens_email_nota on public.mensagens_email (nota_publica_id);
create index if not exists idx_mensagens_email_resposta on public.mensagens_email (em_resposta_a);

-- Vínculo entre pessoa e conta no Slack ou Teams (ações pelo chat).
-- RN-588: o vínculo do Slack é (workspace, usuário Slack). As RPCs de chat
-- resolvem o usuário FeedSM por esse par, nunca por id vindo do chamador.
create table if not exists public.identidades_externas (
  id            bigint      generated always as identity primary key,
  usuario_id    uuid        not null references public.perfis (id) on delete cascade,
  provedor      text        not null check (provedor in ('slack', 'teams')),
  id_workspace  text        check (id_workspace ~ '^T[A-Z0-9]{6,20}$'),
  id_externo    text        not null check (char_length(id_externo) between 1 and 200),
  vinculado_em  timestamptz not null default now(),
  constraint ck_identidades_workspace check (provedor <> 'slack' or id_workspace is not null)
);
alter table public.identidades_externas enable row level security;
create unique index if not exists uq_identidades_externas
  on public.identidades_externas (provedor, coalesce(id_workspace, ''), id_externo);
create unique index if not exists uq_identidades_externas_usuario
  on public.identidades_externas (provedor, coalesce(id_workspace, ''), usuario_id);
create index if not exists idx_identidades_usuario on public.identidades_externas (usuario_id);

-- App do Slack instalado (ADR 0023, CTRL-018, SD-022, SD-030): bot token e
-- Signing Secret cifrados na aplicação com AES-256-GCM e a chave
-- FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES; AAD '<tabela>:<coluna>:<id>'. Uma linha
-- por workspace, ligada à origem do tipo 'chat' que as rotas do Slack usam no
-- papel feedsm_integracao. Sem grant para ninguém além do servidor.
create table if not exists public.instalacoes_slack (
  id                     bigint      generated always as identity primary key,
  origem_id              bigint      not null unique references public.origens_integracao (id) on delete cascade,
  id_workspace           text        not null unique check (id_workspace ~ '^T[A-Z0-9]{6,20}$'),
  nome_workspace         text        check (char_length(nome_workspace) <= 120),
  id_app                 text        check (id_app ~ '^A[A-Z0-9]{6,20}$'),
  bot_token_cifrado      bytea       not null,
  bot_token_nonce        bytea       not null check (octet_length(bot_token_nonce) = 12),
  signing_secret_cifrado bytea       not null,
  signing_secret_nonce   bytea       not null check (octet_length(signing_secret_nonce) = 12),
  versao_chave           smallint    not null default 1 check (versao_chave > 0),
  ativa                  boolean     not null default true,
  instalado_por          uuid        references public.perfis (id) on delete set null,
  instalado_em           timestamptz not null default now(),
  atualizado_em          timestamptz not null default now()
);
alter table public.instalacoes_slack enable row level security;
create index if not exists idx_instalacoes_slack_instalado_por on public.instalacoes_slack (instalado_por);
create or replace trigger trg_instalacoes_slack_atualizado_em before update on public.instalacoes_slack
  for each row execute function privado.definir_atualizado_em();

create table if not exists public.webhooks_saida (
  id              bigint      generated always as identity primary key,
  nome            text        not null check (char_length(nome) between 1 and 120),
  url             text        not null check (url like 'https://%' and char_length(url) <= 2000),
  segredo_cifrado bytea       not null,
  -- ADR 0023: nonce de 12 bytes e versão da chave do segredo HMAC.
  segredo_nonce   bytea       not null check (octet_length(segredo_nonce) = 12),
  versao_chave    smallint    not null default 1 check (versao_chave > 0),
  -- Regra das 72 horas sem sucesso (RN-597, SD-120).
  ultimo_sucesso_em timestamptz,
  -- Allowlist de eventos do MVP (saida-chat-email-whatsapp-sms.md, seção 5.1).
  -- Não existe evento de nota privada (RN-580, CTRL-017).
  eventos         text[]      not null check (cardinality(eventos) > 0 and eventos <@ array[
                                'incidente.criado', 'incidente.atualizado', 'incidente.resolvido', 'incidente.fechado',
                                'nota_publica.criada', 'requisicao.criada', 'item_requisicao.atualizado',
                                'aprovacao.decidida', 'mudanca.agendada', 'mudanca.fechada']::text[]),
  tipos_registro  text[]      not null default '{}',
  estado          text        not null default 'ativa' check (estado in ('ativa', 'desativada_por_falhas', 'desativada')),
  falhas_consecutivas smallint not null default 0 check (falhas_consecutivas >= 0),
  criado_por      uuid        references public.perfis (id) on delete set null,
  criado_em       timestamptz not null default now()
);
alter table public.webhooks_saida enable row level security;
create index if not exists idx_webhooks_criado_por on public.webhooks_saida (criado_por);

create table if not exists public.entregas_webhook (
  id              bigint      generated always as identity primary key,
  id_evento       uuid        not null default gen_random_uuid(),
  webhook_id      bigint      not null references public.webhooks_saida (id) on delete cascade,
  evento          text        not null check (evento in (
                                'incidente.criado', 'incidente.atualizado', 'incidente.resolvido', 'incidente.fechado',
                                'nota_publica.criada', 'requisicao.criada', 'item_requisicao.atualizado',
                                'aprovacao.decidida', 'mudanca.agendada', 'mudanca.fechada')),
  tarefa_id       bigint      references public.tarefas (id) on delete set null,
  carga           jsonb       not null,
  estado          text        not null default 'pendente'
                              check (estado in ('pendente', 'enviando', 'entregue', 'falhou', 'dead_letter', 'suprimida', 'descartado',
                                               'bloqueada_nota_privada')),
  motivo_bloqueio text        check (char_length(motivo_bloqueio) <= 300),
  tentativas      smallint    not null default 0,
  status_http     smallint,
  ultimo_erro     text        check (char_length(ultimo_erro) <= 1000),
  proxima_tentativa_em timestamptz not null default now(),
  id_correlacao   uuid        default privado.id_correlacao_atual(),
  criado_em       timestamptz not null default now(),
  entregue_em     timestamptz,
  unique (id_evento, webhook_id)
);
alter table public.entregas_webhook enable row level security;
create index if not exists idx_entregas_webhook on public.entregas_webhook (webhook_id, criado_em desc);
create index if not exists idx_entregas_pendentes on public.entregas_webhook (proxima_tentativa_em)
  where estado in ('pendente', 'falhou', 'enviando');
create index if not exists idx_entregas_tarefa on public.entregas_webhook (tarefa_id);

-- Defesa em profundidade do serializador único (CTRL-003, CTRL-004, R-001):
-- bloqueia (REV-031: estado bloqueada_nota_privada, sem erro e sem nova
-- tentativa) a linha de saída cujo conteúdo contenha o texto de uma nota privada
-- do registro, do registro pai, das tarefas filhas ou de versões anteriores
-- dessas notas (versoes_notas_privadas). A comparação é sobre texto
-- normalizado (sem marcação HTML, entidades comuns decodificadas, caixa e
-- espaços unificados) e ignora notas com menos de 12 caracteres depois de
-- normalizadas, para não recusar por coincidência de palavra curta. Não é
-- prova de isolamento (REV-017): só pega cópia do texto. A prova é o teste
-- por canal (CTRL-004, politicas-rls.md 11.2). Linha sem tarefa_id (aviso sem
-- registro, como lembretes) não tem com o que comparar. A entidade numérica
-- aceita zeros à esquerda e a falta do ponto e vírgula final, como o HTML.
create or replace function privado.normalizar_texto_saida(p_texto text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := coalesce(p_texto, '');
  v_m text[];
  v_cp bigint;
  v_partes text[];
  v_saida text;
  v_i integer;
  v_dig text;
begin
  -- Marcação HTML vira espaço.
  v := regexp_replace(v, '<[^>]*>', ' ', 'g');
  -- REV-028 (terceira rodada): entidades HTML. Letras acentuadas nomeadas
  -- (&atilde;, &Ccedil; ...) viram a letra base, já que o acento sai depois;
  -- as demais nomeadas comuns, pelo caractere ASCII equivalente. Sem caixa
  -- (&ATILDE; também), porque comparar a mais só custa um falso positivo.
  v := regexp_replace(v, '&([A-Za-z])(acute|grave|circ|tilde|uml|cedil|ring|slash);', '\1', 'gi');
  v := regexp_replace(v, '&(nbsp|ensp|emsp|thinsp);', ' ', 'gi');
  v := regexp_replace(v, '&(ndash|mdash|minus|hyphen);', '-', 'gi');
  v := regexp_replace(v, '&(lsquo|rsquo|sbquo|apos);', '''', 'gi');
  v := regexp_replace(v, '&(ldquo|rdquo|bdquo|quot);', '"', 'gi');
  v := regexp_replace(v, '&(laquo|raquo);', '"', 'gi');
  v := regexp_replace(v, '&hellip;', '...', 'gi');
  v := regexp_replace(v, '&(ordm|deg);', 'o', 'gi');
  v := regexp_replace(v, '&ordf;', 'a', 'gi');
  v := regexp_replace(v, '&lt;', '<', 'gi');
  v := regexp_replace(v, '&gt;', '>', 'gi');
  -- Numéricas decimais e hexadecimais, como no HTML5: zeros à esquerda e
  -- ponto e vírgula final opcional (REV-028, quarta rodada). Sem os zeros,
  -- mais de 7 dígitos decimais ou 6 hexadecimais, código fora de 1 a
  -- U+10FFFF ou meio par substituto viram espaço, nunca erro. Uma passada só:
  -- os pedaços entre as referências e as referências, intercalados.
  v_partes := regexp_split_to_array(v, '&#([xX][0-9A-Fa-f]+|[0-9]+);?');
  if array_length(v_partes, 1) > 1 then
    v_saida := v_partes[1];
    v_i := 1;
    for v_m in select regexp_matches(v, '&#([xX][0-9A-Fa-f]+|[0-9]+);?', 'g') loop
      v_dig := v_m[1];
      if v_dig ~ '^[xX]' then
        v_dig := ltrim(substr(v_dig, 2), '0');
        v_cp := case when v_dig = '' then 0
                     when char_length(v_dig) > 6 then -1
                     else ('x' || lpad(v_dig, 8, '0'))::bit(32)::bigint end;
      else
        v_dig := ltrim(v_dig, '0');
        v_cp := case when v_dig = '' then 0
                     when char_length(v_dig) > 7 then -1
                     else v_dig::bigint end;
      end if;
      v_i := v_i + 1;
      v_saida := v_saida
        || case when v_cp between 1 and 1114111 and v_cp not between 55296 and 57343
                then chr(v_cp::int) else ' ' end
        || v_partes[v_i];
    end loop;
    v := v_saida;
  end if;
  v := replace(v, '&amp;', '&');
  -- Caracteres de formato invisíveis somem; espaços Unicode viram espaço
  -- (U+00A0, U+1680, U+2000 a U+200A, U+2028, U+2029, U+202F, U+205F,
  -- U+3000), porque \s não os pega em todo collation.
  v := regexp_replace(v, '[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]', '', 'g');
  v := regexp_replace(v, '[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]', ' ', 'g');
  v := translate(lower(v), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
  return btrim(regexp_replace(v, '\s+', ' ', 'g'));
end;
$$;
revoke execute on function privado.normalizar_texto_saida(text) from public, anon, authenticated;

create or replace function privado.recusar_nota_privada_na_saida() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_texto  text;
  v_motivo text;
begin
  if new.tarefa_id is null then
    return new;
  end if;
  -- REV-031: linha bloqueada não volta para a fila. Só pode ser descartada
  -- (painel técnico); qualquer outra mudança de estado é ignorada.
  if tg_op = 'UPDATE' and old.estado = 'bloqueada_nota_privada' then
    if new.estado <> 'descartado' then
      new.estado := old.estado;
    end if;
    new.motivo_bloqueio := old.motivo_bloqueio;
    if tg_table_name = 'fila_envios' then
      new.corpo := old.corpo; new.assunto := old.assunto;
    else
      new.carga := old.carga;
    end if;
    return new;
  end if;
  -- Troca só de estado (despachante marcando enviando, enviado, falhou) não
  -- compara de novo: a linha já passou pelo gatilho quando o conteúdo foi
  -- gravado, e uma nota privada escrita depois não pode reescrever o que já
  -- saiu.
  if tg_op = 'UPDATE' then
    if tg_table_name = 'fila_envios' then
      if new.corpo is not distinct from old.corpo and new.assunto is not distinct from old.assunto then
        return new;
      end if;
    elsif new.carga is not distinct from old.carga then
      return new;
    end if;
  end if;
  -- Um ramo por tabela: em plpgsql, uma expressão só que citasse
  -- new.assunto e new.carga falharia na tabela que não tem a coluna.
  if tg_table_name = 'fila_envios' then
    v_texto := coalesce(new.assunto, '') || ' ' || new.corpo;
  else
    -- REV-028: além do JSON serializado, os valores de texto da carga sem
    -- aspas nem escapes (\" e \n viram o texto original).
    v_texto := new.carga::text || ' ' || coalesce((
      select string_agg(x #>> '{}', ' ')
        from jsonb_path_query(new.carga, 'strict $.**') as x
       where jsonb_typeof(x) = 'string'), '');
  end if;
  v_texto := privado.normalizar_texto_saida(v_texto);
  -- REV-028: a árvore inteira do registro (raiz, filhas e netas, o que
  -- inclui as irmãs de uma SCTASK) e os registros vinculados a ela.
  -- Nota de registro sem parentesco nem vínculo não é comparada: a prova
  -- de isolamento é o teste por canal (CTRL-004, politicas-rls.md 11.2).
  with recursive subida as (
    select t.id, t.pai_id from public.tarefas t where t.id = new.tarefa_id
    union all
    select p.id, p.pai_id from public.tarefas p join subida s on p.id = s.pai_id
  ), arvore as (
    select s.id from subida s where s.pai_id is null
    union
    select f.id from public.tarefas f join arvore a on f.pai_id = a.id
  ), alvo as (
    select a.id from arvore a
    union select new.tarefa_id
    union select v.destino_id from public.vinculos_tarefas v join arvore a on a.id = v.origem_id
    union select v.origem_id from public.vinculos_tarefas v join arvore a on a.id = v.destino_id
  ), textos as (
    select 'nota privada ' || n.id as ref, privado.normalizar_texto_saida(n.corpo) as x
      from public.notas_privadas n join alvo on alvo.id = n.tarefa_id
    union all
    select 'versão anterior da nota privada ' || v.nota_id, privado.normalizar_texto_saida(v.corpo_anterior)
      from public.versoes_notas_privadas v join alvo on alvo.id = v.tarefa_id
  )
  select ref into v_motivo from textos where char_length(x) >= 12 and strpos(v_texto, x) > 0
   order by ref limit 1;
  if v_motivo is not null then
    -- REV-031: a recusa nunca desfaz a ação de quem gerou o evento. A linha
    -- fica na fila, bloqueada, sem nova tentativa (o índice de pendentes não
    -- inclui o estado), com o motivo pelo id da nota, nunca pelo texto. O
    -- conteúdo é substituído para que o texto da nota não fique copiado numa
    -- tabela lida pelo painel técnico. O alerta ao coordenador sai pelo
    -- gatilho de depois (privado.alertar_bloqueio_saida).
    new.estado := 'bloqueada_nota_privada';
    new.motivo_bloqueio := left('conteúdo continha texto da ' || v_motivo || ' (registro ' || new.tarefa_id || ')', 300);
    if tg_table_name = 'fila_envios' then
      new.assunto := null;
      new.corpo := '[conteúdo retido: bloqueado por conter texto de nota privada]';
    else
      new.carga := jsonb_build_object('retido', true, 'motivo', 'bloqueada_nota_privada');
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function privado.recusar_nota_privada_na_saida() from public, anon, authenticated;
create or replace trigger trg_fila_envios_sem_nota_privada before insert or update of corpo, assunto, estado on public.fila_envios
  for each row execute function privado.recusar_nota_privada_na_saida();
create or replace trigger trg_entregas_webhook_sem_nota_privada before insert or update of carga, estado on public.entregas_webhook
  for each row execute function privado.recusar_nota_privada_na_saida();

-- REV-031: alerta no app aos coordenadores ativos do grupo atribuído do
-- registro quando uma linha de saída fica bloqueada. Sem coordenador ativo,
-- avisa os administradores (mesmo desvio da RN-326). Só avisa perfis do mesmo
-- lote do registro (registro real: perfis reais; REV-014, REV-029). O texto
-- cita só o número do registro e o canal, nunca o conteúdo.
create or replace function privado.alertar_bloqueio_saida() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grupo  bigint;
  v_numero text;
  v_canal  text;
  v_lote   uuid;
begin
  if new.estado <> 'bloqueada_nota_privada'
     or (tg_op = 'UPDATE' and old.estado = 'bloqueada_nota_privada') then
    return null;
  end if;
  select t.grupo_atribuido_id, t.numero, t.lote_demo_id into v_grupo, v_numero, v_lote
    from public.tarefas t where t.id = new.tarefa_id;
  v_canal := case when tg_table_name = 'fila_envios' then 'mensagem de ' || (to_jsonb(new) ->> 'canal') else 'webhook' end;
  insert into public.notificacoes_app (destinatario_id, tarefa_id, titulo, texto)
  select d.usuario_id, new.tarefa_id,
         left('Saída bloqueada em ' || coalesce(v_numero, 'registro'), 200),
         left('Uma ' || v_canal || ' de ' || coalesce(v_numero, 'registro')
              || ' foi bloqueada por conter texto de nota privada e não será enviada. Veja o painel técnico ('
              || tg_table_name || ' ' || new.id || ').', 1000)
    from (
      select m.usuario_id
        from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
       where m.grupo_id = v_grupo and m.eh_coordenador and p.ativo and p.anonimizado_em is null
         and p.lote_demo_id is not distinct from v_lote
      union
      select pu.usuario_id
        from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
       where pu.papel = 'administrador' and p.ativo and p.anonimizado_em is null
         and p.lote_demo_id is not distinct from v_lote
         and not exists (
           select 1 from public.membros_grupo m join public.perfis p2 on p2.id = m.usuario_id
            where m.grupo_id = v_grupo and m.eh_coordenador and p2.ativo and p2.anonimizado_em is null
              and p2.lote_demo_id is not distinct from v_lote)
    ) d;
  return null;
end;
$$;
revoke execute on function privado.alertar_bloqueio_saida() from public, anon, authenticated;
create or replace trigger trg_fila_envios_alerta_bloqueio after insert or update of estado on public.fila_envios
  for each row execute function privado.alertar_bloqueio_saida();
create or replace trigger trg_entregas_webhook_alerta_bloqueio after insert or update of estado on public.entregas_webhook
  for each row execute function privado.alertar_bloqueio_saida();

-- Execuções de jobs periódicos (SLA, despachante, processador de entradas,
-- expurgo, dump): base dos runbooks RB-04 e RB-05. Mecanismo em L-008.
create table if not exists public.execucoes_job (
  id                 bigint      generated always as identity primary key,
  nome               text        not null check (nome ~ '^[a-z][a-z0-9_]{1,59}$'),
  inicio_em          timestamptz not null default now(),
  fim_em             timestamptz,
  resultado          text        not null default 'em_execucao'
                                 check (resultado in ('em_execucao', 'ok', 'parcial', 'erro')),
  itens_processados  integer     not null default 0 check (itens_processados >= 0),
  erro               text        check (char_length(erro) <= 2000),
  -- SD-107: quem disparou, chave da ocorrência (executionId do Schedules ou
  -- janela 'AAAA-MM-DD'), o que falta para amanhã e contagens por etapa
  -- (nunca conteúdo). Execução abandonada: resultado 'erro', erro 'abandonada'.
  gatilho            text        check (gatilho in ('pg_cron', 'schedule', 'pos_commit', 'manual')),
  chave_execucao     text        check (char_length(chave_execucao) <= 200),
  restantes          integer     check (restantes >= 0),
  detalhes           jsonb       not null default '{}'::jsonb check (jsonb_typeof(detalhes) = 'object'),
  constraint ck_execucoes_job_fim check ((resultado = 'em_execucao') = (fim_em is null))
);
alter table public.execucoes_job enable row level security;
create index if not exists idx_execucoes_job_nome on public.execucoes_job (nome, inicio_em desc);
-- Reentrega da mesma ocorrência não roda de novo.
create unique index if not exists uq_execucoes_job_chave on public.execucoes_job (nome, chave_execucao)
  where chave_execucao is not null;
-- Exclusão mútua dos jobs que não podem se sobrepor.
create unique index if not exists uq_execucoes_job_em_execucao on public.execucoes_job (nome)
  where resultado = 'em_execucao' and nome in ('retencao_lgpd', 'reset_demo', 'verificacao_cotas', 'expiracao_carrinho');

-- ---------------------------------------------------------------------
-- 18. Base de conhecimento
-- ---------------------------------------------------------------------
create table if not exists public.categorias_conhecimento (
  id      bigint  generated always as identity primary key,
  nome    text    not null check (char_length(nome) between 1 and 80),
  pai_id  bigint  references public.categorias_conhecimento (id) on delete restrict,
  ativo   boolean not null default true
);
alter table public.categorias_conhecimento enable row level security;
create index if not exists idx_categorias_conhecimento_pai on public.categorias_conhecimento (pai_id);

create table if not exists public.artigos (
  id              bigint      generated always as identity primary key,
  numero          text        not null unique,
  titulo          text        not null check (char_length(titulo) between 1 and 200),
  corpo           text        not null check (char_length(corpo) between 1 and 100000),
  categoria_id    bigint      references public.categorias_conhecimento (id) on delete set null,
  estado          text        not null default 'rascunho' check (estado in ('rascunho', 'publicado', 'arquivado')),
  visibilidade    text        not null default 'interno' check (visibilidade in ('interno', 'portal', 'publico')),
  erro_conhecido  boolean     not null default false,
  problema_id     bigint      references public.tarefas (id) on delete set null,
  autor_id        uuid        references public.perfis (id) on delete set null,
  publicado_em    timestamptz,
  lote_demo_id    uuid        references public.lotes_demo (id) on delete cascade,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  busca           tsvector    generated always as (
                    setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(titulo, '')), 'A')
                    || setweight(to_tsvector('public.feedsm_portugues'::regconfig, coalesce(corpo, '')), 'B')
                  ) stored,
  constraint ck_artigos_erro_conhecido check (not erro_conhecido or problema_id is not null)
);
alter table public.artigos enable row level security;
create or replace trigger trg_artigos_numero before insert on public.artigos
  for each row execute function privado.definir_numero('artigo');
create index if not exists idx_artigos_categoria on public.artigos (categoria_id);
create index if not exists idx_artigos_problema on public.artigos (problema_id);
create index if not exists idx_artigos_autor on public.artigos (autor_id);
create index if not exists idx_artigos_estado on public.artigos (estado, visibilidade);
create index if not exists idx_artigos_busca on public.artigos using gin (busca);
create index if not exists idx_artigos_lote_demo on public.artigos (lote_demo_id) where lote_demo_id is not null;
create or replace trigger trg_artigos_atualizado_em before update on public.artigos
  for each row execute function privado.definir_atualizado_em();

do $$ begin
  alter table public.problemas
    add constraint fk_problemas_artigo foreign key (artigo_erro_conhecido_id) references public.artigos (id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.artigos_portais (
  artigo_id  bigint not null references public.artigos (id) on delete cascade,
  portal_id  bigint not null references public.portais (id) on delete cascade,
  primary key (artigo_id, portal_id)
);
alter table public.artigos_portais enable row level security;
create index if not exists idx_artigos_portais_portal on public.artigos_portais (portal_id);

-- ---------------------------------------------------------------------
-- 19. LGPD: pedidos do titular e registro de acesso a dado pessoal (N3)
-- ---------------------------------------------------------------------
create table if not exists public.solicitacoes_titular (
  id             bigint      generated always as identity primary key,
  titular_id     uuid        references public.perfis (id) on delete set null,
  tipo           text        not null check (tipo in ('acesso', 'correcao', 'portabilidade', 'anonimizacao', 'eliminacao', 'informacao')),
  estado         text        not null default 'recebida' check (estado in ('recebida', 'em_analise', 'atendida', 'negada')),
  justificativa  text        check (char_length(justificativa) <= 2000),
  prazo_em       timestamptz not null,
  atendida_por   uuid        references public.perfis (id) on delete set null,
  atendida_em    timestamptz,
  criado_em      timestamptz not null default now()
);
alter table public.solicitacoes_titular enable row level security;
create index if not exists idx_solicitacoes_titular on public.solicitacoes_titular (titular_id);
create index if not exists idx_solicitacoes_atendida_por on public.solicitacoes_titular (atendida_por);

-- Append-only, como a auditoria. Sem FK para perfis (não pode virar UPDATE).
create table if not exists public.acessos_dado_pessoal (
  id           bigint      generated always as identity primary key,
  -- Quem leu: pessoa (leitor_id) ou chave de integração (origem_integracao_id),
  -- conforme 09-seguranca/controles-e-lgpd.md, seção 6. Sem FK: a linha
  -- sobrevive à anonimização do leitor e à remoção da origem.
  leitor_id    uuid,
  origem_integracao_id bigint,
  titular_id   uuid,
  tarefa_id    bigint,
  recurso      text        not null check (recurso in ('perfil_completo', 'resposta_sensivel', 'exportacao',
                                                       'registro_sensivel', 'auditoria', 'relatorio_pessoas',
                                                       'consulta_api', 'anexo', 'direito_titular')),
  referencia   text        check (char_length(referencia) <= 200),
  finalidade   text        not null check (char_length(finalidade) between 1 and 200),
  ip           inet,
  id_correlacao uuid,
  acessado_em  timestamptz not null default now(),
  constraint ck_acessos_dado_leitor check (leitor_id is not null or origem_integracao_id is not null)
);
alter table public.acessos_dado_pessoal enable row level security;
create index if not exists idx_acessos_dado_titular on public.acessos_dado_pessoal (titular_id, acessado_em desc);
create index if not exists idx_acessos_dado_leitor on public.acessos_dado_pessoal (leitor_id, acessado_em desc);
create index if not exists idx_acessos_dado_tarefa on public.acessos_dado_pessoal (tarefa_id) where tarefa_id is not null;

-- ---------------------------------------------------------------------
-- 20. Auditoria imutável, particionada por ano
-- ---------------------------------------------------------------------
-- Sem FK nenhuma: uma FK com set null ou cascade viraria UPDATE ou DELETE,
-- que o gatilho de imutabilidade bloqueia. Expurgo por retenção é DROP da
-- partição do ano vencido (DDL, feito por migração ou rotina do dono),
-- nunca DELETE.
create table if not exists public.auditoria (
  id           bigint      generated always as identity,
  criado_em    timestamptz not null default now(),
  ator_id      uuid,
  ator_tipo    text        not null check (ator_tipo in ('usuario', 'integracao', 'sistema')),
  origem_integracao_id bigint,
  tabela       text        not null,
  registro_id  text        not null,
  tarefa_id    bigint,
  operacao     text        not null check (operacao in ('INSERT', 'UPDATE', 'DELETE', 'ACAO')),
  acao         text        check (char_length(acao) <= 60),
  antes        jsonb,
  depois       jsonb,
  sensivel     boolean     not null default false,
  -- P-029: linha de lote de demonstração continua na trilha; a interface
  -- filtra por esta coluna. Sem FK (a remoção do lote não pode virar UPDATE
  -- ou DELETE aqui).
  lote_demo_id uuid,
  ip           inet,
  -- Canal da ação (SD-022: ações pelo chat gravam 'slack') e correlação com
  -- o log (SD-081). Vêm de feedsm.canal e feedsm.id_correlacao na transação.
  canal        text        check (canal in ('app', 'api', 'webhook', 'email', 'slack', 'teams', 'sistema')),
  id_correlacao uuid,
  primary key (id, criado_em)
) partition by range (criado_em);
alter table public.auditoria enable row level security;

create table if not exists public.auditoria_2026 partition of public.auditoria
  for values from ('2026-01-01') to ('2027-01-01');
create table if not exists public.auditoria_2027 partition of public.auditoria
  for values from ('2027-01-01') to ('2028-01-01');
create table if not exists public.auditoria_2028 partition of public.auditoria
  for values from ('2028-01-01') to ('2029-01-01');
create table if not exists public.auditoria_padrao partition of public.auditoria default;
alter table public.auditoria_2026 enable row level security;
alter table public.auditoria_2027 enable row level security;
alter table public.auditoria_2028 enable row level security;
alter table public.auditoria_padrao enable row level security;

create index if not exists idx_auditoria_tarefa on public.auditoria (tarefa_id, criado_em);
create index if not exists idx_auditoria_registro on public.auditoria (tabela, registro_id, criado_em);
create index if not exists idx_auditoria_ator on public.auditoria (ator_id, criado_em);
create index if not exists idx_auditoria_lote_demo on public.auditoria (lote_demo_id) where lote_demo_id is not null;

create or replace function privado.bloquear_alteracao_append_only() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'tabela % é somente inclusão: % não permitido', tg_table_name, tg_op
    using errcode = '42501';
end;
$$;
-- Versões de nota privada: sem alteração (a exclusão vem só em cascata da nota).
create or replace trigger trg_versoes_notas_privadas_imutavel before update on public.versoes_notas_privadas
  for each row execute function privado.bloquear_alteracao_append_only();

create or replace trigger trg_auditoria_imutavel
  before update or delete on public.auditoria
  for each row execute function privado.bloquear_alteracao_append_only();
-- TRUNCATE não dispara gatilho de linha: um gatilho de comando por partição
-- (o TRUNCATE da tabela-mãe chega a cada partição).
do $$
declare v_part text;
begin
  for v_part in select c.relname from pg_inherits i join pg_class c on c.oid = i.inhrelid
                 where i.inhparent = 'public.auditoria'::regclass loop
    execute format('create or replace trigger trg_auditoria_sem_truncate before truncate on public.%I '
                   'for each statement execute function privado.bloquear_alteracao_append_only()', v_part);
  end loop;
end $$;
create or replace trigger trg_acessos_dado_pessoal_imutavel
  before update or delete on public.acessos_dado_pessoal
  for each row execute function privado.bloquear_alteracao_append_only();
create or replace trigger trg_acessos_dado_pessoal_sem_truncate
  before truncate on public.acessos_dado_pessoal
  for each statement execute function privado.bloquear_alteracao_append_only();

-- Gatilho genérico. Argumentos: colunas a omitir do antes/depois (ex.:
-- 'corpo' das notas, para a trilha não virar cópia do conteúdo; segredos
-- cifrados e hashes).
-- Ator: auth.uid() para usuário. Integração: a transação traz
-- feedsm.origem_id (P-021, a mesma configuração que a RLS lê), e a linha
-- fica com ator_tipo 'integracao'. Rotina do sistema sem usuário: 'sistema'.
-- Demonstração (P-029): linhas de lote também são auditadas, com
-- lote_demo_id vindo da própria linha, do registro pai ou da configuração
-- feedsm.lote_demo_id que a carga e a remoção do lote gravam na transação.
create or replace function privado.registrar_auditoria() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes   jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_depois  jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_linha   jsonb := coalesce(v_depois, v_antes);
  v_omitir  text[] := coalesce(tg_argv::text[], '{}') || array['busca', 'atualizado_em'];
  v_origem  bigint := nullif(current_setting('feedsm.origem_id', true), '')::bigint;
  v_tipo    text;
  v_tarefa  bigint;
  v_lote    uuid;
  v_sensivel boolean;
  v_registro text;
  v_canal   text;
begin
  v_tipo := case when v_origem is not null then 'integracao'
                 when auth.uid() is null then 'sistema' else 'usuario' end;
  v_antes  := v_antes - v_omitir;
  v_depois := v_depois - v_omitir;
  if tg_op = 'UPDATE' and v_antes = v_depois then
    return null;
  end if;
  v_tarefa := case when tg_table_name = 'tarefas' then (v_linha ->> 'id')::bigint
                   when tg_table_name = 'vinculos_tarefas' then (v_linha ->> 'origem_id')::bigint
                   else (v_linha ->> 'tarefa_id')::bigint end;
  if tg_table_name in ('requisicoes', 'itens_requisicao', 'tarefas_catalogo', 'incidentes',
                       'problemas', 'mudancas', 'tarefas_mudanca') then
    v_tarefa := (v_linha ->> 'id')::bigint;
  end if;
  select t.sensivel, t.lote_demo_id into v_sensivel, v_lote from public.tarefas t where t.id = v_tarefa;
  -- Anexo interno: nome e caminho só para quem lê o interno; a linha fica
  -- restrita como as de registro sensível (o administrador não lê, REV-022).
  if tg_table_name = 'anexos' and v_linha ->> 'visibilidade' = 'interna' then
    v_sensivel := true;
  end if;
  v_lote := coalesce((v_linha ->> 'lote_demo_id')::uuid, v_lote,
                     nullif(current_setting('feedsm.lote_demo_id', true), '')::uuid);
  -- Chave do registro auditado: id, ou a chave natural das tabelas sem id.
  v_registro := coalesce(v_linha ->> 'id',
                         case tg_table_name
                           when 'membros_grupo' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'usuario_id')
                           when 'acessos_grupo_tipo' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'tipo')
                           when 'limites_wip' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'tipo') || ':' || (v_linha ->> 'estado')
                           when 'configuracoes_kanban_grupo' then v_linha ->> 'grupo_id'
                           when 'matriz_prioridade' then (v_linha ->> 'impacto') || ':' || (v_linha ->> 'urgencia')
                           when 'papeis_usuario' then (v_linha ->> 'usuario_id') || ':' || (v_linha ->> 'papel')
                           when 'grupos_origem_integracao' then (v_linha ->> 'origem_id') || ':' || (v_linha ->> 'grupo_id')
                           when 'parametros' then v_linha ->> 'chave'
                         end, '?');
  v_canal := nullif(btrim(current_setting('feedsm.canal', true)), '');
  if v_canal is not null and v_canal not in ('app', 'api', 'webhook', 'email', 'slack', 'teams', 'sistema') then
    v_canal := null;
  end if;
  insert into public.auditoria (ator_id, ator_tipo, origem_integracao_id, tabela, registro_id, tarefa_id,
                                operacao, antes, depois, sensivel, lote_demo_id, canal, id_correlacao)
  values (auth.uid(), v_tipo, v_origem, tg_table_name, v_registro, v_tarefa,
          tg_op, v_antes, v_depois, coalesce(v_sensivel, false), v_lote, v_canal,
          privado.id_correlacao_atual());
  return null;
end;
$$;
revoke execute on function privado.registrar_auditoria() from public, anon, authenticated;

create or replace trigger trg_auditoria_tarefas after insert or update or delete on public.tarefas
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_itens_requisicao after insert or update or delete on public.itens_requisicao
  for each row execute function privado.registrar_auditoria('respostas');
create or replace trigger trg_auditoria_incidentes after insert or update or delete on public.incidentes
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_problemas after insert or update or delete on public.problemas
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_mudancas after insert or update or delete on public.mudancas
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_aprovacoes after insert or update or delete on public.aprovacoes
  for each row execute function privado.registrar_auditoria();
-- Nota pública: o corpo entra na auditoria (RN-364 e RN-371 pedem a versão
-- anterior); é texto que o solicitante já lê. Nota privada: corpo fora, a
-- versão anterior fica em versoes_notas_privadas.
create or replace trigger trg_auditoria_notas_publicas after insert or update or delete on public.notas_publicas
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_notas_privadas after insert or update or delete on public.notas_privadas
  for each row execute function privado.registrar_auditoria('corpo');
create or replace trigger trg_auditoria_anexos after insert or update or delete on public.anexos
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_vinculos after insert or update or delete on public.vinculos_tarefas
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_papeis after insert or update or delete on public.papeis_usuario
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_membros after insert or update or delete on public.membros_grupo
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_perfis after insert or update or delete on public.perfis
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_instalacao after insert or update on public.instalacao
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_origens after insert or update or delete on public.origens_integracao
  for each row execute function privado.registrar_auditoria('hash_chave', 'hash_prova', 'segredo_cifrado', 'segredo_nonce', 'ultimo_uso_em');
create or replace trigger trg_auditoria_webhooks after insert or update or delete on public.webhooks_saida
  for each row execute function privado.registrar_auditoria('segredo_cifrado', 'segredo_nonce', 'ultimo_sucesso_em');
-- Instalação do Slack: a trilha guarda quem instalou, trocou ou desativou,
-- nunca o texto cifrado (ADR 0023: rotação registrada sem valor).
create or replace trigger trg_auditoria_instalacoes_slack after insert or update or delete on public.instalacoes_slack
  for each row execute function privado.registrar_auditoria('bot_token_cifrado', 'bot_token_nonce',
                                                            'signing_secret_cifrado', 'signing_secret_nonce');
create or replace trigger trg_auditoria_itens_catalogo after insert or update or delete on public.itens_catalogo
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_definicoes_sla after insert or update or delete on public.definicoes_sla
  for each row execute function privado.registrar_auditoria();
-- Configuração de acesso, portais, calendários, notificações e prioridade
-- (RF-343: mudança de configuração entra na trilha).
create or replace trigger trg_auditoria_grupos after insert or update or delete on public.grupos
  for each row execute function privado.registrar_auditoria('canal_teams_url_cifrada', 'canal_teams_url_nonce');
create or replace trigger trg_auditoria_acessos_grupo_tipo after insert or update or delete on public.acessos_grupo_tipo
  for each row execute function privado.registrar_auditoria();
-- RN-717: quem mudou o quadro do grupo fica na auditoria (ator e antes e depois).
create or replace trigger trg_auditoria_limites_wip after insert or update or delete on public.limites_wip
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_config_kanban after insert or update or delete on public.configuracoes_kanban_grupo
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_grupos_acesso_sensivel after insert or update or delete on public.grupos_acesso_sensivel
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_portais after insert or update or delete on public.portais
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_calendarios after insert or update or delete on public.calendarios
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_feriados after insert or update or delete on public.feriados
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_regras_notificacao after insert or update or delete on public.regras_notificacao
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_matriz_prioridade after insert or update or delete on public.matriz_prioridade
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_parametros after insert or update or delete on public.parametros
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_codigos_resolucao after insert or update or delete on public.codigos_resolucao
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_motivos_cancelamento after insert or update or delete on public.motivos_cancelamento
  for each row execute function privado.registrar_auditoria();
-- Relógio de SLA: cada pausa, retomada e recálculo fica na trilha com antes e
-- depois, para explicar ao auditor por que o prazo mudou.
create or replace trigger trg_auditoria_relogios_sla after insert or update or delete on public.relogios_sla
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_niveis_aprovacao after insert or update or delete on public.niveis_aprovacao
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_regras_aprovacao after insert or update or delete on public.regras_aprovacao
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_grupos_origem after insert or update or delete on public.grupos_origem_integracao
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_violacoes_sla after insert or update or delete on public.violacoes_sla
  for each row execute function privado.registrar_auditoria();

-- ---------------------------------------------------------------------
-- 21. Limite de taxa (linha de base de segurança, P15)
-- ---------------------------------------------------------------------
-- RLS ligada e sem política: só o servidor, pela conexão SQL direta.
create table if not exists public.eventos_limite (
  id        bigint      generated always as identity primary key,
  chave     text        not null check (char_length(chave) <= 200),
  criado_em timestamptz not null default now()
);
alter table public.eventos_limite enable row level security;
create index if not exists idx_eventos_limite_chave_data on public.eventos_limite (chave, criado_em);

-- ---------------------------------------------------------------------
-- 22. Funções auxiliares de RLS (detalhes em politicas-rls.md, seção 3)
-- ---------------------------------------------------------------------
-- Todas STABLE, security definer (leem tabelas que o usuário não lê
-- direto), search_path vazio, e chamadas nas políticas dentro de
-- (select ...) para o Postgres avaliar uma vez por consulta.

create or replace function privado.usuario_ativo() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfis p
    where p.id = (select auth.uid()) and p.ativo and p.anonimizado_em is null
  );
$$;

-- Perfil do lote de demonstração numa instalação mista (REV-014, RN-657,
-- RN-665): só alcança dado do lote.
create or replace function privado.perfil_demo_isolado() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.perfis p
                  where p.id = (select auth.uid()) and p.lote_demo_id is not null)
     and not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false);
$$;

-- Lote do perfil isolado (REV-029): preenche lote_demo_id do que o perfil do
-- lote grava em instalação mista; nulo para todos os demais.
create or replace function privado.meu_lote_demo() returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.lote_demo_id from public.perfis p
   where p.id = (select auth.uid()) and privado.perfil_demo_isolado();
$$;

create or replace function privado.papeis_atuais() returns text[]
language sql stable security definer set search_path = ''
as $$
  select case when not privado.usuario_ativo() then '{}'::text[]
    else array['solicitante']::text[] || coalesce(
      (select array_agg(pu.papel order by pu.papel) from public.papeis_usuario pu
        where pu.usuario_id = (select auth.uid()) and pu.papel <> 'solicitante'
          -- REV-029, RN-666: em instalação mista, o perfil do lote não exerce
          -- administrador nem auditor; os papéis de atendimento seguem valendo.
          and not (pu.papel in ('administrador', 'auditor') and privado.perfil_demo_isolado())), '{}')
  end;
$$;

create or replace function privado.tem_papel(p_papel text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_papel = any (privado.papeis_atuais());
$$;

-- Atendente: agente, coordenador ou gestor de mudanças.
create or replace function privado.eh_atendente() returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.papeis_atuais() && array['agente', 'coordenador', 'gestor_de_mudancas']::text[];
$$;

-- Quem coordena o grupo (membros_grupo.eh_coordenador), ativo. Usada pela
-- RLS da configuração do kanban por grupo (RN-717).
create or replace function privado.coordena_grupo(p_grupo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.membros_grupo m
    where m.usuario_id = (select auth.uid()) and m.grupo_id = p_grupo_id and m.eh_coordenador
  );
$$;

create or replace function privado.eh_membro_do_grupo(p_grupo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.membros_grupo m
    where m.usuario_id = (select auth.uid()) and m.grupo_id = p_grupo_id
  );
$$;

-- Grupos cujos registros a pessoa vê: os seus e os filhos marcados como
-- visíveis ao pai (P-017, um nível).
create or replace function privado.meus_grupos() returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select case when not privado.usuario_ativo() then '{}'::bigint[] else coalesce(array_agg(distinct g), '{}') end
  from (
    select m.grupo_id as g from public.membros_grupo m
     where m.usuario_id = (select auth.uid())
    union
    select f.id from public.grupos f
      join public.membros_grupo m on m.grupo_id = f.pai_id
     where m.usuario_id = (select auth.uid()) and f.visivel_para_grupo_pai
  ) x;
$$;

-- Só os grupos de que a pessoa é membro direto, sem herança (RF-330: a lista
-- de acesso sensível prevalece sobre a hierarquia).
create or replace function privado.meus_grupos_diretos() returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select case when not privado.usuario_ativo() then '{}'::bigint[]
    else coalesce((select array_agg(m.grupo_id) from public.membros_grupo m
                    where m.usuario_id = (select auth.uid())), '{}') end;
$$;

-- Nível efetivo do grupo no tipo (RF-327), em número para comparar:
-- 0 nenhum, 1 ler_atribuidos, 2 atender_atribuidos (padrão sem linha),
-- 3 ler_todos (lê todos e atende os atribuídos).
create or replace function privado.nivel_grupo_tipo(p_grupo_id bigint, p_tipo text) returns smallint
language sql stable security definer set search_path = ''
as $$
  select case coalesce((select a.nivel from public.acessos_grupo_tipo a
                         where a.grupo_id = p_grupo_id and a.tipo = p_tipo), 'atender_atribuidos')
           when 'nenhum' then 0 when 'ler_atribuidos' then 1
           when 'atender_atribuidos' then 2 when 'ler_todos' then 3 end::smallint;
$$;

-- Pares "grupo:tipo" que a pessoa alcança nos registros atribuídos ao
-- grupo, com o nível mínimo pedido ('ler' ou 'atender'). Uma lista pequena
-- (grupos x 10 tipos), calculada uma vez por consulta quando chamada dentro
-- de (select ...).
create or replace function privado.acessos_atribuidos(p_minimo text default 'ler') returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(g::text || ':' || t.tipo), '{}')
  from unnest(privado.meus_grupos()) as g
  cross join (values ('requisicao'), ('item_requisicao'), ('tarefa_catalogo'), ('incidente'),
                     ('tarefa_incidente'), ('problema'), ('tarefa_problema'), ('mudanca'),
                     ('tarefa_mudanca'), ('artigo')) as t (tipo)
  where privado.nivel_grupo_tipo(g, t.tipo) >= case p_minimo when 'atender' then 2 else 1 end;
$$;

-- Tipos que algum grupo da pessoa lê por inteiro (nível ler_todos).
create or replace function privado.tipos_ler_todos() returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct a.tipo), '{}')
  from public.acessos_grupo_tipo a
  where a.grupo_id = any (privado.meus_grupos()) and a.nivel = 'ler_todos';
$$;

create or replace function privado.tipo_tarefa(p_tarefa_id bigint) returns text
language sql stable security definer set search_path = ''
as $$
  select t.tipo from public.tarefas t where t.id = p_tarefa_id;
$$;

-- ---------------------------------------------------------------------
-- 22.2 Funções da revisão independente (REV-001 a REV-014)
-- ---------------------------------------------------------------------
-- Sensibilidade atual do registro, lida sem RLS (REV-001, REV-018). Nenhuma
-- política nega com "not exists" sobre tabela com RLS: quem não enxerga a
-- linha faria o "not exists" virar verdadeiro.
create or replace function privado.tarefa_sensivel(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select t.sensivel from public.tarefas t where t.id = p_tarefa_id), false);
$$;


-- Público do portal (RN-530, REV-005): sem linha em publico_portal, todo
-- logado ativo; com linhas, só os grupos listados; administrador sempre.
create or replace function privado.alcanca_portal(p_portal_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.portais p
     where p.id = p_portal_id and p.ativo
       and ( privado.tem_papel('administrador')
          or not exists (select 1 from public.publico_portal pp where pp.portal_id = p.id)
          or exists (select 1 from public.publico_portal pp
                      where pp.portal_id = p.id and pp.grupo_id = any (privado.meus_grupos())) ));
$$;

-- Item de catálogo visível (RN-530, REV-004, REV-005): publicado, num portal
-- que a pessoa alcança e, se tiver restrição em acessos_item_catalogo, com
-- pode_ver para um grupo dela. Lê as tabelas sem RLS.
create or replace function privado.pode_ver_item(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and (
    privado.tem_papel('administrador')
    or exists (
      select 1 from public.itens_catalogo i
       where i.id = p_item_id and i.publicado
         and exists (select 1 from public.itens_catalogo_portais ip
                      where ip.item_catalogo_id = i.id and privado.alcanca_portal(ip.portal_id))
         and ( not exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = i.id)
            or exists (select 1 from public.acessos_item_catalogo a
                        where a.item_catalogo_id = i.id and a.pode_ver
                          and a.grupo_id = any (privado.meus_grupos())) )));
$$;

-- Pessoa é solicitante ou beneficiária do registro (RN-415, RN-416, RN-420).
create or replace function privado.envolvido_no_registro(p_tarefa_id bigint, p_usuario_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_usuario_id is not null and exists (
    select 1 from public.tarefas t
     where t.id = p_tarefa_id
       and ( t.solicitante_id = p_usuario_id
          or exists (select 1 from public.itens_requisicao ir
                      where ir.id = t.id and ir.beneficiario_id = p_usuario_id)
          or exists (select 1 from public.participantes_tarefa pt
                      where pt.tarefa_id = t.id and pt.usuario_id = p_usuario_id
                        and pt.papel in ('solicitante', 'beneficiario')) ));
$$;

-- Sequência de substituição da RN-415: gestor imediato do aprovador
-- original, aprovador substituto do item, coordenador do grupo padrão do
-- item; sempre pessoa ativa e fora da lista de excluídos. Nulo se ninguém.
create or replace function privado.substituto_aprovacao(p_original uuid, p_item_id bigint, p_excluidos uuid[])
returns uuid
language sql stable security definer set search_path = ''
as $$
  select x.id from (
    select 1 as ordem, p.gestor_id as id from public.perfis p where p.id = p_original
    union all
    select 2, i.aprovador_substituto_id from public.itens_catalogo i where i.id = p_item_id
    union all
    select 3, m.usuario_id from public.itens_catalogo i
      join public.membros_grupo m on m.grupo_id = i.grupo_padrao_id and m.eh_coordenador
     where i.id = p_item_id
  ) x
  join public.perfis pe on pe.id = x.id and pe.ativo and pe.anonimizado_em is null
  where x.id is not null and not (x.id = any (coalesce(p_excluidos, '{}')))
  order by x.ordem, x.id
  limit 1;
$$;

-- Vitrine anônima (REV-023): item publicado, público e não sensível; artigo
-- publicado e público. Usadas nas tabelas de ligação do portal público.
create or replace function privado.item_vitrine_anonima(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.itens_catalogo i
                  where i.id = p_item_id and i.publicado and i.publico_anonimo and not i.sensivel);
$$;
create or replace function privado.artigo_vitrine_anonima(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.artigos a
                  where a.id = p_artigo_id and a.estado = 'publicado' and a.visibilidade = 'publico');
$$;

-- Prioridade pela matriz (RN-300).
create or replace function privado.prioridade_matriz(p_impacto text, p_urgencia text) returns text
language sql stable security definer set search_path = ''
as $$
  select m.prioridade from public.matriz_prioridade m where m.impacto = p_impacto and m.urgencia = p_urgencia;
$$;

-- Segunda rodada da revisão (REV-005, REV-014). Leem sem RLS, por isso
-- servem às políticas sem recursão.
-- Artigo ligado a algum portal que a pessoa alcança (RN-051, público do portal).
create or replace function privado.artigo_alcanca_portal(p_artigo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.artigos_portais ap
                  where ap.artigo_id = p_artigo_id and privado.alcanca_portal(ap.portal_id));
$$;

-- Linha do lote de demonstração, pela chave do registro, da pessoa ou do
-- grupo (RN-665): usadas pelas políticas restritivas *_demo_isolado.
create or replace function privado.tarefa_do_lote(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.tarefas t where t.id = p_tarefa_id and t.lote_demo_id is not null);
$$;

create or replace function privado.perfil_do_lote(p_usuario_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.perfis p where p.id = p_usuario_id and p.lote_demo_id is not null);
$$;

create or replace function privado.grupo_do_lote(p_grupo_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.grupos g where g.id = p_grupo_id and g.lote_demo_id is not null);
$$;

-- Trava extra de registro sensível (RN-030, RF-330). Passa quem é auditor,
-- participante (solicitante, beneficiário, aprovador, observador),
-- responsável, membro DIRETO do grupo restrito, de um grupo da lista
-- sensível do registro ou do grupo atribuído; e, no limite da RN-115 e das
-- regras de ITASK e PTASK, quem atende uma tarefa filha do registro ou o pai
-- da tarefa. "Ler todos do tipo",
-- herança de hierarquia e papel de administrador não passam.
create or replace function privado.passa_trava_sensivel(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (
    select (select auth.uid()) as uid, privado.meus_grupos_diretos() as diretos, privado.papeis_atuais() as papeis
  )
  select coalesce((
    select (t.lote_demo_id is not null or not privado.perfil_demo_isolado())
       and ( not t.sensivel
        or 'auditor' = any (eu.papeis)
        or t.responsavel_id = eu.uid
        or t.grupo_restrito_id = any (eu.diretos)
        or t.grupo_atribuido_id = any (eu.diretos)
        or exists (select 1 from public.participantes_tarefa p where p.tarefa_id = t.id and p.usuario_id = eu.uid)
        or exists (select 1 from public.grupos_sensiveis_tarefa gs
                    where gs.tarefa_id = t.id and gs.grupo_id = any (eu.diretos))
        or exists (select 1 from public.tarefas s
                    where s.pai_id = t.id
                      and s.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                      and (s.grupo_atribuido_id = any (eu.diretos) or s.responsavel_id = eu.uid))
        or (t.pai_id is not null and t.tipo <> 'item_requisicao'
            and exists (select 1 from public.tarefas pai
                         where pai.id = t.pai_id
                           and (pai.grupo_atribuido_id = any (eu.diretos) or pai.responsavel_id = eu.uid))) )
    from public.tarefas t, eu where t.id = p_tarefa_id
  ), false);
$$;

-- Pode ver o registro? Fonte única para tabelas filhas (notas públicas,
-- anexos públicos, eventos públicos, vínculos, aprovações).
-- A política de public.tarefas repete parte desta lógica com initPlans por
-- desempenho; o teste de paridade (politicas-rls.md, seção 11) compara as duas.
create or replace function privado.pode_ver_tarefa(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with t as (
    select x.* from public.tarefas x where x.id = p_tarefa_id
  ), eu as (
    select (select auth.uid()) as uid, privado.papeis_atuais() as papeis,
           privado.acessos_atribuidos('ler') as alcance
  )
  select coalesce((
    select
      privado.passa_trava_sensivel(t.id)
      and cardinality(eu.papeis) > 0
      and (
        -- administrador e auditor leem tudo (o administrador para na trava acima)
        eu.papeis && array['administrador', 'auditor']::text[]
        -- aprovador designado vê o que aprova (RN-403)
        or exists (select 1 from public.participantes_tarefa p
                    where p.tarefa_id = t.id and p.usuario_id = eu.uid and p.papel = 'aprovador')
        -- solicitante, beneficiário e observador veem registros principais.
        -- A REQ inteira só para quem a pediu; o beneficiário de um RITM e o
        -- agente da SCTASK veem o cabeçalho pela função cabecalho_requisicao
        -- (RN-034, RN-115, P-031).
        or (t.tipo in ('requisicao', 'item_requisicao', 'incidente') and t.solicitante_id = eu.uid)
        or (t.tipo in ('requisicao', 'item_requisicao', 'incidente', 'problema', 'mudanca')
            and exists (select 1 from public.participantes_tarefa p
                         where p.tarefa_id = t.id and p.usuario_id = eu.uid
                           and p.papel in ('solicitante', 'beneficiario', 'observador')))
        -- atendentes: grupo atribuído com nível de leitura, responsável,
        -- tipo lido por inteiro, gestor de mudanças em CHG e CTASK
        or (eu.papeis && array['agente', 'coordenador', 'gestor_de_mudancas']::text[]
            and ( (t.grupo_atribuido_id::text || ':' || t.tipo) = any (eu.alcance)
               or t.responsavel_id = eu.uid
               or t.tipo = any (privado.tipos_ler_todos())
               or (t.tipo in ('mudanca', 'tarefa_mudanca') and 'gestor_de_mudancas' = any (eu.papeis))
               -- SCTASK: o agente vê o RITM pai inteiro, não os irmãos (RN-115)
               or (t.tipo = 'item_requisicao'
                   and exists (select 1 from public.tarefas s
                                where s.pai_id = t.id and s.tipo = 'tarefa_catalogo'
                                  and ((s.grupo_atribuido_id::text || ':' || s.tipo) = any (eu.alcance)
                                       or s.responsavel_id = eu.uid)))
               -- ITASK, PTASK e CTASK: o agente da tarefa lê o INC, o PRB ou a
               -- CHG pai (incidentes.md, ITASK; problemas.md, PTASK)
               or (t.tipo in ('incidente', 'problema', 'mudanca')
                   and exists (select 1 from public.tarefas f
                                where f.pai_id = t.id
                                  and f.tipo in ('tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                                  and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (eu.alcance)
                                       or f.responsavel_id = eu.uid)))
               -- REQ inteira para quem atende um RITM dela (não para quem só
               -- tem a SCTASK neta)
               or (t.tipo = 'requisicao'
                   and exists (select 1 from public.tarefas r
                                where r.pai_id = t.id
                                  and ((r.grupo_atribuido_id::text || ':' || r.tipo) = any (eu.alcance)
                                       or r.responsavel_id = eu.uid)))
               -- tarefa filha: quem lê o pai pelo grupo vê as tarefas dele (RN-366)
               or (t.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                   and exists (select 1 from public.tarefas pai
                                where pai.id = t.pai_id
                                  and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (eu.alcance)
                                       or pai.responsavel_id = eu.uid)))
            ))
      )
    from t, eu
  ), false);
$$;

-- Pode atender (alterar o registro e escrever nota privada nele)? Exige papel
-- de atendente, a trava sensível e nível atender_atribuidos (ou ler_todos) no
-- grupo atribuído, ou ser responsável, ou gestor de mudanças em CHG e CTASK,
-- ou atender o pai. Participação não basta. Atender a SCTASK não dá direito
-- de alterar o RITM pai (RN-115): ver atende_sctask_do_ritm.
create or replace function privado.pode_atender_tarefa(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (select (select auth.uid()) as uid, privado.acessos_atribuidos('atender') as alcance)
  select coalesce((
    select privado.eh_atendente()
      and privado.passa_trava_sensivel(t.id)
      and ( (t.grupo_atribuido_id::text || ':' || t.tipo) = any (eu.alcance)
         or t.responsavel_id = eu.uid
         or (t.tipo in ('mudanca', 'tarefa_mudanca') and privado.tem_papel('gestor_de_mudancas'))
         or exists (select 1 from public.tarefas pai
                     where pai.id = t.pai_id
                       and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (eu.alcance)
                            or pai.responsavel_id = eu.uid)) )
    from public.tarefas t, eu where t.id = p_tarefa_id
  ), false);
$$;

-- Caso especial da SCTASK (RN-115, RN-367): a pessoa atende uma SCTASK
-- filha deste RITM. Libera ler as notas privadas do RITM pai e escrever
-- notas nele; não libera alterar o RITM.
create or replace function privado.atende_sctask_do_ritm(p_ritm_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (select (select auth.uid()) as uid, privado.acessos_atribuidos('atender') as alcance)
  select privado.eh_atendente() and exists (
    select 1 from public.tarefas s, eu
     where s.pai_id = p_ritm_id and s.tipo = 'tarefa_catalogo'
       and ((s.grupo_atribuido_id::text || ':' || s.tipo) = any (eu.alcance) or s.responsavel_id = eu.uid)
       and privado.passa_trava_sensivel(s.id)
  );
$$;

-- ITASK e PTASK: o agente da tarefa filha lê o INC ou o PRB pai inteiro,
-- inclusive notas privadas (incidentes.md, ITASK; problemas.md, PTASK). Não
-- altera o pai nem escreve nota privada nele. CTASK lê a CHG pela regra de
-- visibilidade, sem as notas privadas dela.
create or replace function privado.atende_tarefa_filha(p_pai_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  with eu as (select (select auth.uid()) as uid, privado.acessos_atribuidos('atender') as alcance)
  select privado.eh_atendente() and exists (
    select 1 from public.tarefas f, eu
     where f.pai_id = p_pai_id and f.tipo in ('tarefa_incidente', 'tarefa_problema')
       and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (eu.alcance) or f.responsavel_id = eu.uid)
       and privado.passa_trava_sensivel(f.id)
  );
$$;

-- Leitura de nota privada, anexo interno e evento interno: quem atende,
-- quem atende uma SCTASK do RITM (RN-367), uma ITASK ou PTASK do registro,
-- ou auditor (sensível incluso).
create or replace function privado.pode_ler_interno(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.pode_atender_tarefa(p_tarefa_id)
      or privado.atende_sctask_do_ritm(p_tarefa_id)
      or privado.atende_tarefa_filha(p_tarefa_id)
      or (privado.tem_papel('auditor') and exists (select 1 from public.tarefas t where t.id = p_tarefa_id));
$$;

-- Escrita de nota privada e de anexo interno.
create or replace function privado.pode_escrever_interno(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.pode_atender_tarefa(p_tarefa_id) or privado.atende_sctask_do_ritm(p_tarefa_id);
$$;

-- Delegação vigente: a pessoa logada responde pelas aprovações de p_titular.
create or replace function privado.eh_delegado_de(p_titular uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo() and exists (
    select 1 from public.delegacoes d
    where d.delegado_id = (select auth.uid()) and d.delegante_id = p_titular
      and now() between d.inicio_em and d.fim_em
  );
$$;

-- MFA por papel (P-006): se algum papel da pessoa está em
-- instalacao.mfa_obrigatorio_papeis, a sessão precisa estar em aal2.
create or replace function privado.mfa_satisfeito() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from public.instalacao i
        where i.mfa_obrigatorio_papeis && privado.papeis_atuais()
      );
$$;

-- ---------------------------------------------------------------------
-- 22.1 Funções do papel de integração (P-021, politicas-rls.md, seção 8)
-- ---------------------------------------------------------------------
-- A rota de integração autentica a credencial no servidor e, na mesma
-- transação, grava set_config('feedsm.origem_id', <id>, true). Estas funções
-- leem esse valor e falham fechado: valor vazio, não numérico, origem que não
-- existe, não está 'ativa' ou venceu dão nulo, e toda política nega.
create or replace function privado.origem_atual() returns bigint
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_txt   text := nullif(btrim(current_setting('feedsm.origem_id', true)), '');
  v_prova text := nullif(current_setting('feedsm.origem_prova', true), '');
  v_id    bigint;
begin
  if v_txt is null or v_txt !~ '^[0-9]{1,18}$' or v_prova is null then
    return null;
  end if;
  -- REV-008: a origem só vale com a prova da credencial na mesma transação.
  select o.id into v_id from public.origens_integracao o
   where o.id = v_txt::bigint and o.estado = 'ativa'
     and (o.validade_ate is null or o.validade_ate > now())
     and sha256(convert_to(v_prova, 'UTF8'))
         = case when o.modo_autenticacao in ('chave_api', 'token_cabecalho') then o.hash_chave else o.hash_prova end;
  return v_id;
end;
$$;

create or replace function privado.origem_tem_escopo(p_escopo text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p_escopo = any (o.escopos) from public.origens_integracao o
                    where o.id = privado.origem_atual()), false);
$$;

-- Grupos alcançados pela origem atual (RN-556).
create or replace function privado.grupos_da_origem() returns bigint[]
language sql stable security definer set search_path = ''
as $$
  select case
    when privado.origem_atual() is null then '{}'::bigint[]
    when (select o.todos_os_grupos from public.origens_integracao o where o.id = privado.origem_atual())
      then coalesce((select array_agg(g.id) from public.grupos g), '{}')
    else coalesce((select array_agg(go.grupo_id) from public.grupos_origem_integracao go
                    where go.origem_id = privado.origem_atual()), '{}')
  end;
$$;

-- A origem alcança o registro: só os tipos que a API expõe (matriz da seção
-- 2 de politicas-rls.md, REV-006). INC criado por ela ou atribuído a grupo
-- alcançado; REQ e RITM só os que ela criou. SCTASK, ITASK, PRB, CHG e as
-- demais tarefas filhas nunca. Registro sensível nunca (CTRL-046).
create or replace function privado.integracao_alcanca(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.origem_atual() is not null
       and not t.sensivel
       and ( (t.tipo = 'incidente'
              and (t.origem_integracao_id = privado.origem_atual()
                   or t.grupo_atribuido_id = any (privado.grupos_da_origem())))
          or (t.tipo in ('requisicao', 'item_requisicao')
              and t.origem_integracao_id = privado.origem_atual()) )
    from public.tarefas t where t.id = p_tarefa_id
  ), false);
$$;

-- Tipo da origem atual (REV-007: nota "de e-mail" só pela origem de e-mail).
create or replace function privado.origem_tipo() returns text
language sql stable security definer set search_path = ''
as $$
  select o.tipo from public.origens_integracao o where o.id = privado.origem_atual();
$$;

-- A origem atual criou o registro (notas automáticas do processador de
-- alertas, RN-572 a RN-575, no INC que a própria origem abriu).
create or replace function privado.integracao_criou(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.origem_atual() is not null and exists (
    select 1 from public.tarefas t
     where t.id = p_tarefa_id and t.origem_integracao_id = privado.origem_atual() and not t.sensivel);
$$;

-- Item de catálogo que a API pode pedir (requisicoes:escrever).
create or replace function privado.item_disponivel_api(p_item_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.itens_catalogo i
                  where i.id = p_item_id and i.publicado and i.disponivel_api and not i.sensivel);
$$;

revoke execute on all functions in schema privado from public, anon;
grant execute on function privado.tarefa_sensivel(bigint), privado.perfil_demo_isolado(),
  privado.alcanca_portal(bigint), privado.pode_ver_item(bigint), privado.envolvido_no_registro(bigint, uuid),
  privado.prioridade_matriz(text, text), privado.artigo_alcanca_portal(bigint),
  privado.tarefa_do_lote(bigint), privado.perfil_do_lote(uuid), privado.grupo_do_lote(bigint)
  to authenticated;
grant execute on function privado.item_vitrine_anonima(bigint), privado.artigo_vitrine_anonima(bigint)
  to anon, authenticated;
grant execute on function privado.usuario_ativo(), privado.papeis_atuais(), privado.tem_papel(text),
  privado.eh_atendente(), privado.eh_membro_do_grupo(bigint), privado.coordena_grupo(bigint), privado.meus_grupos(),
  privado.meus_grupos_diretos(), privado.nivel_grupo_tipo(bigint, text), privado.acessos_atribuidos(text),
  privado.tipos_ler_todos(), privado.tipo_tarefa(bigint), privado.passa_trava_sensivel(bigint),
  privado.pode_ver_tarefa(bigint), privado.pode_atender_tarefa(bigint), privado.atende_sctask_do_ritm(bigint),
  privado.atende_tarefa_filha(bigint),
  privado.pode_ler_interno(bigint), privado.pode_escrever_interno(bigint),
  privado.eh_delegado_de(uuid), privado.mfa_satisfeito()
  to authenticated;

-- REV-029: o que o perfil do lote grava em instalação mista nasce no lote.
-- Antes da checagem de RLS (with check), por isso a política restritiva
-- *_demo_isolado de politicas-rls.md 5.15 aceita a linha. Para os demais,
-- meu_lote_demo() é nulo e nada muda.
create or replace function privado.carimbar_lote_demo() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.lote_demo_id is null then
    new.lote_demo_id := privado.meu_lote_demo();
  end if;
  return new;
end;
$$;
revoke execute on function privado.carimbar_lote_demo() from public, anon, authenticated;
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['tarefas', 'notas_publicas', 'notas_privadas', 'anexos', 'aprovacoes',
    'eventos_atividade', 'fila_envios', 'artigos', 'grupos', 'itens_catalogo', 'portais']
  loop
    execute format('create or replace trigger trg_%s_lote_demo before insert on public.%I '
                   'for each row execute function privado.carimbar_lote_demo()', v_tabela, v_tabela);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 23. Hook de token do Supabase Auth (Custom Access Token Hook)
-- ---------------------------------------------------------------------
-- Copia os papéis da tabela para app_metadata.papeis no JWT, para a
-- interface e o proxy. A RLS NÃO confia neste claim (lê as tabelas).
-- Ligado no painel do Supabase, Authentication > Hooks (passo manual,
-- autenticacao-e-papeis.md, RN-507).
-- Fonte: supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook
create or replace function public.gancho_token_acesso(event jsonb) returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims jsonb := event -> 'claims';
  v_papeis jsonb;
  v_ativo  boolean;
begin
  select coalesce(jsonb_agg(pu.papel order by pu.papel), '[]'::jsonb), bool_and(p.ativo)
    into v_papeis, v_ativo
  from public.perfis p
  left join public.papeis_usuario pu on pu.usuario_id = p.id
        -- RN-666 (REV-029): o mesmo filtro de privado.papeis_atuais, para a
        -- interface não oferecer ao perfil do lote o que o banco recusa.
        and not (pu.papel in ('administrador', 'auditor') and p.lote_demo_id is not null
                 and not coalesce((select i.demo_dedicada from public.instalacao i limit 1), false))
  where p.id = (event ->> 'user_id')::uuid
  group by p.id;

  if jsonb_typeof(v_claims -> 'app_metadata') is null then
    v_claims := jsonb_set(v_claims, '{app_metadata}', '{}'::jsonb);
  end if;
  v_claims := jsonb_set(v_claims, '{app_metadata,papeis}', coalesce(v_papeis, '[]'::jsonb));
  v_claims := jsonb_set(v_claims, '{app_metadata,ativo}', to_jsonb(coalesce(v_ativo, false)));
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;
revoke execute on function public.gancho_token_acesso(jsonb) from public, anon, authenticated;
grant execute on function public.gancho_token_acesso(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
grant select on public.perfis, public.papeis_usuario to supabase_auth_admin;
grant select (demo_dedicada) on public.instalacao to supabase_auth_admin;
-- O papel do Auth não ignora a RLS: precisa de política própria de leitura,
-- como no exemplo da documentação (custom-claims-and-role-based-access-control-rbac).
drop policy if exists perfis_select_auth_admin on public.perfis;
create policy perfis_select_auth_admin on public.perfis
  for select to supabase_auth_admin using (true);
drop policy if exists papeis_select_auth_admin on public.papeis_usuario;
create policy papeis_select_auth_admin on public.papeis_usuario
  for select to supabase_auth_admin using (true);
drop policy if exists instalacao_select_auth_admin on public.instalacao;
create policy instalacao_select_auth_admin on public.instalacao
  for select to supabase_auth_admin using (true);

-- ---------------------------------------------------------------------
-- 24. Privilégios: tudo fechado; politicas-rls.md abre o necessário
-- ---------------------------------------------------------------------
-- Papel Postgres das rotas de integração (P-021): sem BYPASSRLS, sem
-- herdar outros papéis. Aqui nasce NOLOGIN; no provisionamento o operador
-- dá LOGIN e senha (FEEDSM_INTEGRACAO_POSTGRES_URL). Papel sobrevive ao
-- drop database, por isso a criação é protegida.
do $$ begin
  create role feedsm_integracao nologin noinherit nobypassrls;
exception when duplicate_object then null; end $$;
alter role feedsm_integracao nobypassrls;
grant usage on schema public, privado to feedsm_integracao;
grant execute on function privado.origem_atual(), privado.origem_tem_escopo(text),
  privado.grupos_da_origem(), privado.integracao_alcanca(bigint), privado.integracao_criou(bigint),
  privado.item_disponivel_api(bigint), privado.tipo_tarefa(bigint), privado.origem_tipo()
  to feedsm_integracao;
grant execute on function privado.id_correlacao_atual() to feedsm_integracao;

revoke all on all tables in schema public from anon, authenticated, feedsm_integracao;
revoke all on all sequences in schema public from anon, authenticated, feedsm_integracao;
alter default privileges for role postgres in schema public
  revoke select, insert, update, delete on tables from anon, authenticated;
-- No Supabase, tabela nova em public recebe por padrão grants para anon e
-- authenticated (a verificar no projeto: supabase.com/docs/guides/database/postgres/roles).
-- Por isso toda tabela fica acima deste bloco, e cada migração nova repete o
-- revoke da própria tabela (regra P13 da skill).
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
-- REV-012: privilégio padrão por schema só soma ao global; o EXECUTE de
-- PUBLIC em função nova só sai com o revoke global abaixo. Toda função criada
-- depois daqui precisa de grant explícito para quem a chama.
alter default privileges for role postgres revoke execute on functions from public;

-- Tabelas somente inclusão: nem service_role altera ou apaga.
revoke update, delete, truncate on public.auditoria, public.acessos_dado_pessoal from service_role;
revoke update, delete, truncate on public.auditoria_2026, public.auditoria_2027,
  public.auditoria_2028, public.auditoria_padrao from service_role;
grant select, insert on public.auditoria, public.acessos_dado_pessoal to service_role;

-- ---------------------------------------------------------------------
-- 25. Dados de referência (idempotentes)
-- ---------------------------------------------------------------------
insert into public.estados_por_tipo (tipo, estado, rotulo, terminal, ordem) values
  ('requisicao', 'aberta', 'Aberta', false, 1),
  ('requisicao', 'concluida', 'Concluída', true, 2),
  ('requisicao', 'cancelada', 'Cancelada', true, 3),
  ('item_requisicao', 'aguardando_aprovacao', 'Aguardando aprovação', false, 1),
  ('item_requisicao', 'aberto', 'Aberto', false, 2),
  ('item_requisicao', 'em_atendimento', 'Em atendimento', false, 3),
  ('item_requisicao', 'em_espera', 'Em espera', false, 4),
  ('item_requisicao', 'concluido', 'Concluído', true, 5),
  ('item_requisicao', 'nao_concluido', 'Não concluído', true, 6),
  ('item_requisicao', 'rejeitado', 'Rejeitado', true, 7),
  ('item_requisicao', 'cancelado', 'Cancelado', true, 8),
  ('incidente', 'novo', 'Novo', false, 1),
  ('incidente', 'em_atendimento', 'Em atendimento', false, 2),
  ('incidente', 'em_espera', 'Em espera', false, 3),
  ('incidente', 'resolvido', 'Resolvido', false, 4),
  ('incidente', 'fechado', 'Fechado', true, 5),
  ('incidente', 'cancelado', 'Cancelado', true, 6),
  ('problema', 'novo', 'Novo', false, 1),
  ('problema', 'em_analise', 'Em análise', false, 2),
  ('problema', 'causa_identificada', 'Causa identificada', false, 3),
  ('problema', 'erro_conhecido', 'Erro conhecido', false, 4),
  ('problema', 'resolvido', 'Resolvido', false, 5),
  ('problema', 'fechado', 'Fechado', true, 6),
  ('problema', 'cancelado', 'Cancelado', true, 7),
  ('mudanca', 'rascunho', 'Rascunho', false, 1),
  ('mudanca', 'avaliacao', 'Avaliação', false, 2),
  ('mudanca', 'aguardando_aprovacao', 'Aguardando aprovação', false, 3),
  ('mudanca', 'agendada', 'Agendada', false, 4),
  ('mudanca', 'em_implementacao', 'Em implementação', false, 5),
  ('mudanca', 'em_revisao', 'Em revisão', false, 6),
  ('mudanca', 'fechada', 'Fechada', true, 7),
  ('mudanca', 'cancelada', 'Cancelada', true, 8)
on conflict (tipo, estado) do nothing;

-- Os quatro tipos de tarefa compartilham a mesma lista.
insert into public.estados_por_tipo (tipo, estado, rotulo, terminal, ordem)
select t.tipo, e.estado, e.rotulo, e.terminal, e.ordem
from (values ('tarefa_catalogo'), ('tarefa_incidente'), ('tarefa_problema'), ('tarefa_mudanca')) as t (tipo)
cross join (values
  ('pendente', 'Pendente', false, 1),
  ('aberta', 'Aberta', false, 2),
  ('em_atendimento', 'Em atendimento', false, 3),
  ('em_espera', 'Em espera', false, 4),
  ('concluida', 'Concluída', true, 5),
  ('nao_concluida', 'Não concluída', true, 6),
  ('cancelada', 'Cancelada', true, 7)
) as e (estado, rotulo, terminal, ordem)
on conflict (tipo, estado) do nothing;

insert into public.motivos_espera (codigo, rotulo, pausa_sla) values
  ('aguardando_usuario', 'Aguardando usuário', true),
  ('aguardando_fornecedor', 'Aguardando fornecedor', false),  -- RN-314: fornecedor não pausa
  ('aguardando_mudanca', 'Aguardando mudança', true),
  ('aguardando_aprovacao', 'Aguardando aprovação', true),
  ('outro', 'Outro', false)
on conflict (codigo) do nothing;

insert into public.matriz_prioridade (impacto, urgencia, prioridade) values
  ('alto', 'alta', 'P1'), ('alto', 'media', 'P2'), ('alto', 'baixa', 'P3'),
  ('medio', 'alta', 'P2'), ('medio', 'media', 'P3'), ('medio', 'baixa', 'P4'),
  ('baixo', 'alta', 'P3'), ('baixo', 'media', 'P4'), ('baixo', 'baixa', 'P4')
on conflict (impacto, urgencia) do nothing;

insert into public.codigos_resolucao (codigo, tipo, rotulo, de_sistema, ordem) values
  ('resolvido_definitivo', 'incidente', 'Resolvido com solução definitiva', false, 1),
  ('solucao_contorno', 'incidente', 'Resolvido com solução de contorno', false, 2),
  ('resolvido_pelo_usuario', 'incidente', 'Resolvido pelo próprio usuário', false, 3),
  ('sem_retorno_do_usuario', 'incidente', 'Encerrado por falta de retorno', true, 4),
  ('nao_reproduzido', 'incidente', 'Não foi possível reproduzir', false, 5),
  ('resolvido_pela_origem', 'incidente', 'Resolvido automaticamente pelo monitoramento', true, 6),
  ('duplicado', 'incidente', 'Duplicado', true, 7)
on conflict (codigo) do nothing;

insert into public.motivos_cancelamento (tipo, rotulo, uso, exige_texto, ordem)
select t.tipo, m.rotulo, m.uso, m.exige_texto, m.ordem
from (values ('requisicao'), ('item_requisicao'), ('incidente')) as t (tipo)
cross join (values ('Não preciso mais', 'solicitante', false, 1),
                   ('Pedi errado', 'solicitante', false, 2),
                   ('Aberto em duplicidade', 'agente', false, 3),
                   ('Outro', 'ambos', true, 9)) as m (rotulo, uso, exige_texto, ordem)
on conflict do nothing;

insert into public.parametros (chave, valor, descricao) values
  ('incidente_dias_confirmacao', '3', 'Dias úteis em "resolvido" antes de fechar sozinho'),
  ('carrinho_validade_dias', '30', 'RF-344: carrinho sem atividade é esvaziado depois deste prazo'),
  ('nota_janela_edicao_minutos', '15', 'RF-344, RN-364, RN-371: janela de edição e exclusão lógica da nota pelo autor'),
  ('anexo_tamanho_maximo_mb', '25', 'P-015'),
  ('anexo_tipos_permitidos', '["application/pdf","image/png","image/jpeg","text/plain","text/csv","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]', 'P-015'),
  ('itens_por_pagina', '25', 'Paginação padrão das listas')
on conflict (chave) do nothing;
-- Linha única da instalação. O nome real é preenchido pelo primeiro
-- administrador em /administracao/marca; o checklist de go-live confere.
insert into public.instalacao (id, nome_empresa) values (true, 'Empresa não configurada')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 26. RPCs da aplicação (visao-de-arquitetura.md SD-022 e 5.1;
--     observabilidade-e-operacao.md SD-087)
-- ---------------------------------------------------------------------
-- Ficam depois da seção 24 para os grants valerem. Nomes provisórios das
-- RPCs vêm do system design.

-- Verificação de saúde para /api/saude (SD-087): só três booleanos, sem
-- versão, nome de tabela ou contagem. Executável por anon; a rota aplica o
-- limite de taxa por IP. "Fila atrasada" = item de fila_envios ou
-- entregas_webhook com a tentativa vencida há mais de 15 minutos; "SLA em
-- dia" = execução ok de 'sla' ou 'tique' terminada nos últimos 5 minutos.
-- REV-027: para anon e para quem não é administrador nem auditor, só
-- banco_ok; fila_ok e sla_ok voltam nulos, para não dizer a um anônimo
-- quando o despachante ou o SLA estão parados. O detalhe fica no painel
-- técnico (SD-084), lido com sessão de administrador.
create or replace function public.saude()
returns table (banco_ok boolean, fila_ok boolean, sla_ok boolean)
language sql stable
security definer
set search_path = ''
as $$
  with quem as (select (select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]
                        and privado.mfa_satisfeito() as detalhe)
  select true,
    case when quem.detalhe then
      not exists (select 1 from public.fila_envios f
                   where f.estado in ('pendente', 'falhou', 'enviando')
                     and f.proxima_tentativa_em < now() - interval '15 minutes')
      and not exists (select 1 from public.entregas_webhook e
                       where e.estado in ('pendente', 'falhou', 'enviando')
                         and e.proxima_tentativa_em < now() - interval '15 minutes')
    end,
    case when quem.detalhe then
      exists (select 1 from public.execucoes_job j
               where j.nome in ('sla', 'tique') and j.resultado in ('ok', 'parcial')
                 and j.fim_em > now() - interval '5 minutes')
    end
  from quem;
$$;
revoke execute on function public.saude() from public;
grant execute on function public.saude() to anon, authenticated;

-- Submissão do carrinho (visao-de-arquitetura.md 5.1, RN de catálogo e
-- carrinho, RN-400 a RN-405): numa transação só, a REQ, um RITM por linha do
-- carrinho (cada linha tem um beneficiário), as aprovações do primeiro nível,
-- as tarefas iniciais do modelo quando não há aprovação, os relógios de SLA
-- (pelos gatilhos da seção 13.1) e os eventos de atividade (outbox). Um RITM
-- sem REQ nunca existe.
-- security definer, e não invoker como propõe o system design: com invoker,
-- o solicitante precisaria de insert direto em aprovacoes, em SCTASK e em
-- grupos_sensiveis_tarefa, que politicas-rls.md não abre. A função confere
-- por conta própria quem chama (auth.uid(), ativo, dono do carrinho) e o
-- direito de pedir cada item (publicado, no portal do carrinho, e
-- acessos_item_catalogo.pode_solicitar pelos grupos da pessoa).
-- Respostas sensíveis não passam por aqui: o servidor cifra e grava em
-- respostas_sensiveis depois (RN-625). Condição de etapa do modelo
-- (etapas_modelo_tarefas.condicao) e os níveis seguintes de aprovação ficam
-- com a função de avanço do workflow (a especificar).
create or replace function public.submeter_carrinho(p_carrinho_id bigint, p_titulo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_carrinho  record;
  v_linha     record;
  v_etapa     record;
  v_regra     record;
  v_qtd       integer;
  v_req_id    bigint;
  v_req_num   text;
  v_ritm_id   bigint;
  v_ritm_num  text;
  v_task_id   bigint;
  v_nivel     record;
  v_aprovadores uuid[];
  v_aprovador uuid;
  v_original  uuid;
  v_excluidos uuid[];
  v_obs       text;
  v_min_ordem smallint;
  v_sensivel  boolean;
  v_itens     jsonb := '[]'::jsonb;
begin
  -- security definer não passa pela política restritiva de MFA: confere aqui.
  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  select c.* into v_carrinho from public.carrinhos c
   where c.id = p_carrinho_id and c.usuario_id = v_uid
   for update;
  if not found then
    raise exception 'carrinho não encontrado' using errcode = 'P0002';
  end if;
  select count(*) into v_qtd from public.itens_carrinho ic where ic.carrinho_id = p_carrinho_id;
  if v_qtd = 0 then
    raise exception 'carrinho vazio' using errcode = '22023';
  end if;
  -- Público do portal (RN-530, REV-005): fora dele, o portal não existe.
  if not privado.alcanca_portal(v_carrinho.portal_id) then
    raise exception 'carrinho não encontrado' using errcode = 'P0002';
  end if;
  -- REV-029: a função lê sem RLS; o perfil do lote em instalação mista só
  -- pede em portal do lote, item do lote e para beneficiário do lote.
  if privado.perfil_demo_isolado() and (
       not exists (select 1 from public.portais p where p.id = v_carrinho.portal_id and p.lote_demo_id is not null)
       or exists (select 1 from public.itens_carrinho ic
                    join public.itens_catalogo i on i.id = ic.item_catalogo_id
                    left join public.perfis b on b.id = ic.beneficiario_id
                   where ic.carrinho_id = p_carrinho_id
                     and (i.lote_demo_id is null or (ic.beneficiario_id is not null and b.lote_demo_id is null)))) then
    raise exception 'pedido fora do lote de demonstração' using errcode = '42501';
  end if;

  -- Direito de pedir cada linha, antes de criar qualquer coisa.
  for v_linha in
    select ic.*, i.publicado, i.nome, vf.item_catalogo_id as item_da_versao
      from public.itens_carrinho ic
      join public.itens_catalogo i on i.id = ic.item_catalogo_id
      join public.versoes_formulario vf on vf.id = ic.versao_formulario_id
     where ic.carrinho_id = p_carrinho_id
  loop
    if not v_linha.publicado
       or v_linha.item_da_versao <> v_linha.item_catalogo_id
       or not exists (select 1 from public.itens_catalogo_portais ip
                       where ip.item_catalogo_id = v_linha.item_catalogo_id and ip.portal_id = v_carrinho.portal_id)
       or ( exists (select 1 from public.acessos_item_catalogo a where a.item_catalogo_id = v_linha.item_catalogo_id)
            and not exists (select 1 from public.acessos_item_catalogo a
                             where a.item_catalogo_id = v_linha.item_catalogo_id and a.pode_solicitar
                               and a.grupo_id = any (privado.meus_grupos())) )
    then
      raise exception 'item não disponível para solicitação' using errcode = '42501';
    end if;
    if not exists (select 1 from public.perfis p
                    where p.id = v_linha.beneficiario_id and p.ativo and p.anonimizado_em is null) then
      raise exception 'beneficiário inválido' using errcode = '22023';
    end if;
  end loop;

  -- REV-026: a REQ não é sensível (os RITM é que são); com item sensível no
  -- carrinho, o título livre do solicitante é ignorado e vale o padrão.
  select coalesce(bool_or(i.sensivel), false) into v_sensivel
    from public.itens_carrinho ic join public.itens_catalogo i on i.id = ic.item_catalogo_id
   where ic.carrinho_id = p_carrinho_id;
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, canal_abertura, portal_id)
  values ('requisicao', 'aberta',
          left(coalesce(case when not v_sensivel then nullif(btrim(p_titulo), '') end, 'Pedido com ' || v_qtd || ' ' ||
               case when v_qtd = 1 then 'item' else 'itens' end), 200),
          v_uid, v_uid, 'portal', v_carrinho.portal_id)
  returning id, numero into v_req_id, v_req_num;
  insert into public.requisicoes (id) values (v_req_id);
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
  values (v_req_id, v_uid, 'criado', 'publica', 'Pedido ' || v_req_num || ' enviado');

  for v_linha in
    select ic.*, i.nome, i.grupo_padrao_id, i.sensivel, i.grupo_restrito_id, i.modelo_tarefas_id,
           i.aprovador_substituto_id
      from public.itens_carrinho ic
      join public.itens_catalogo i on i.id = ic.item_catalogo_id
     where ic.carrinho_id = p_carrinho_id
     order by ic.id
  loop
    -- Nasce em aguardando_aprovacao e só passa a 'aberto' depois da extensão,
    -- para o gatilho de SLA achar a definição específica do item.
    insert into public.tarefas (tipo, pai_id, estado, titulo, prioridade, solicitante_id, aberto_por_id,
                                grupo_atribuido_id, canal_abertura, portal_id, sensivel, grupo_restrito_id)
    values ('item_requisicao', v_req_id, 'aguardando_aprovacao', left(v_linha.nome, 200), 'P3', v_uid, v_uid,
            v_linha.grupo_padrao_id, 'portal', v_carrinho.portal_id, v_linha.sensivel, v_linha.grupo_restrito_id)
    returning id, numero into v_ritm_id, v_ritm_num;
    insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id,
                                         quantidade, respostas)
    values (v_ritm_id, v_linha.item_catalogo_id, v_linha.versao_formulario_id, v_linha.beneficiario_id,
            v_linha.quantidade, v_linha.respostas);
    insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
    select v_ritm_id, g.grupo_id from public.grupos_acesso_sensivel g
     where g.item_catalogo_id = v_linha.item_catalogo_id
    on conflict do nothing;
    insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
    values (v_ritm_id, v_uid, 'criado', 'publica', 'Item ' || v_ritm_num || ' criado no pedido ' || v_req_num);

    select n.* into v_nivel from public.niveis_aprovacao n
     where n.item_catalogo_id = v_linha.item_catalogo_id and n.ativo
     order by n.nivel limit 1;
    if found then
      -- Primeiro nível (RN-401): uma APR por aprovador resolvido. Solicitante
      -- e beneficiário nunca aprovam (RN-415, RN-416, REV-002): saem do grupo
      -- e, em regra de pessoa, a APR vai pela sequência de substituição.
      v_aprovadores := '{}';
      v_excluidos := array[v_uid, v_linha.beneficiario_id];
      for v_regra in select r.* from public.regras_aprovacao r where r.nivel_id = v_nivel.id order by r.id loop
        for v_original in
          select distinct x from (
            select v_regra.pessoa_id as x where v_regra.tipo_aprovador = 'pessoa_fixa'
            union all
            select m.usuario_id from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
             where v_regra.tipo_aprovador = 'grupo' and m.grupo_id = v_regra.grupo_id and p.ativo
            union all
            select p.gestor_id from public.perfis p
             where v_regra.tipo_aprovador = 'gestor_beneficiario' and p.id = v_linha.beneficiario_id
            union all
            select p.gestor_id from public.perfis p
             where v_regra.tipo_aprovador = 'gestor_solicitante' and p.id = v_uid
            union all
            select s.dono_id from public.servicos s
             where v_regra.tipo_aprovador = 'dono_servico' and s.id = v_regra.servico_id
          ) y where x is not null
        loop
          v_aprovador := v_original;
          v_obs := null;
          if v_original = any (v_excluidos) then
            if v_regra.tipo_aprovador = 'grupo' then
              continue;  -- RN-416: só sai da lista; grupo vazio cai na substituição abaixo
            end if;
            v_aprovador := privado.substituto_aprovacao(v_original, v_linha.item_catalogo_id,
                                                        v_excluidos || v_aprovadores);
            v_obs := case when v_original = v_uid then 'Aprovador original é o solicitante'
                          else 'Aprovador original é o beneficiário' end;
            if v_aprovador is null then
              raise exception 'item sem aprovador fora do pedido: %', v_linha.nome using errcode = '22023';
            end if;
          end if;
          if v_aprovador = any (v_aprovadores) then
            continue;
          end if;
          v_aprovadores := v_aprovadores || v_aprovador;
          insert into public.aprovacoes (tarefa_id, aprovador_id, grupo_aprovacao_id, regra_aprovacao_id,
                                         tipo_aprovador, nivel, modo, prazo_em, observacao, exige_justificativa)
          values (v_ritm_id, v_aprovador, case when v_regra.tipo_aprovador = 'grupo' then v_regra.grupo_id end,
                  v_regra.id, v_regra.tipo_aprovador, v_nivel.nivel, v_nivel.modo,
                  now() + make_interval(hours => v_nivel.prazo_horas), v_obs, v_nivel.exige_justificativa);
        end loop;
      end loop;
      if cardinality(v_aprovadores) = 0 then
        v_aprovador := privado.substituto_aprovacao(null, v_linha.item_catalogo_id, v_excluidos);
        if v_aprovador is null then
          raise exception 'item sem aprovador resolvido: %', v_linha.nome using errcode = '22023';
        end if;
        insert into public.aprovacoes (tarefa_id, aprovador_id, tipo_aprovador, nivel, modo, prazo_em, observacao,
                                       exige_justificativa)
        values (v_ritm_id, v_aprovador, 'pessoa_fixa', v_nivel.nivel, v_nivel.modo,
                now() + make_interval(hours => v_nivel.prazo_horas), 'Aprovador substituto do item',
                v_nivel.exige_justificativa);
      end if;
      insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo)
      values (v_ritm_id, v_uid, 'aprovacao_solicitada', 'publica', 'Aprovação solicitada para ' || v_ritm_num);
    else
      update public.tarefas set estado = 'aberto' where id = v_ritm_id;
      -- Tarefas iniciais do modelo: a menor ordem nasce aberta, as demais
      -- pendentes (RN-329: pendente não conta SLA).
      select min(e.ordem) into v_min_ordem from public.etapas_modelo_tarefas e
       where e.modelo_id = v_linha.modelo_tarefas_id;
      for v_etapa in
        select e.* from public.etapas_modelo_tarefas e
         where e.modelo_id = v_linha.modelo_tarefas_id order by e.ordem, e.id
      loop
        insert into public.tarefas (tipo, pai_id, estado, titulo, descricao, prioridade, solicitante_id,
                                    aberto_por_id, grupo_atribuido_id, canal_abertura, portal_id,
                                    sensivel, grupo_restrito_id)
        values ('tarefa_catalogo', v_ritm_id, case when v_etapa.ordem = v_min_ordem then 'aberta' else 'pendente' end,
                v_etapa.titulo, v_etapa.descricao, 'P3', v_uid, v_uid, v_etapa.grupo_id, 'portal',
                v_carrinho.portal_id, v_linha.sensivel, v_linha.grupo_restrito_id)
        returning id into v_task_id;
        insert into public.tarefas_catalogo (id, etapa_modelo_id, ordem) values (v_task_id, v_etapa.id, v_etapa.ordem);
        insert into public.grupos_sensiveis_tarefa (tarefa_id, grupo_id)
        select v_task_id, g.grupo_id from public.grupos_sensiveis_tarefa g where g.tarefa_id = v_ritm_id
        on conflict do nothing;
      end loop;
    end if;
    v_itens := v_itens || to_jsonb(v_ritm_num);
  end loop;

  delete from public.itens_carrinho where carrinho_id = p_carrinho_id;
  return jsonb_build_object('requisicao', v_req_num, 'itens', v_itens);
end;
$$;
revoke execute on function public.submeter_carrinho(bigint, text) from public, anon;
grant execute on function public.submeter_carrinho(bigint, text) to authenticated;

-- Ações pelo Slack em nome do usuário vinculado (SD-022, RN-590 a RN-593).
-- ESBOÇO A PROVAR na prova de conceito da Fase 2, com ADR própria. A rota
-- confere a assinatura do Slack, resolve (workspace, usuário Slack) para o
-- usuário FeedSM e chama estas funções pelo papel feedsm_integracao com a
-- origem do tipo 'chat'. Para reaplicar as MESMAS regras de RLS sem duplicar
-- funções auxiliares, a função troca, só dentro da transação, os claims lidos
-- por auth.uid() pelos do usuário vinculado e devolve os anteriores no fim.
-- A provar: que auth.uid() do Supabase lê request.jwt.claim.sub e
-- request.jwt.claims (as duas são gravadas); que nenhum outro caminho confia
-- nesses claims dentro da transação. MFA (política restritiva da seção 5.1 de
-- politicas-rls.md) não se aplica ao chat; por isso aprovação com
-- justificativa obrigatória e de mudança emergencial não é aceita aqui
-- (RN-591), e rejeitar só pelo app.
-- REV-009: o usuário vem do par (workspace, usuário Slack) da interação
-- assinada, conferido contra a instalação ligada à origem de chat; nunca de
-- um id passado pelo chamador. Assinaturas antigas removidas.
drop function if exists public.assumir_pelo_chat(bigint, uuid);
drop function if exists public.decidir_aprovacao_pelo_chat(bigint, uuid, text);
drop function if exists privado.chat_preparar(uuid);

create or replace function privado.chat_preparar(p_workspace text, p_slack_user_id text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior text := coalesce(current_setting('request.jwt.claims', true), '');
  v_usuario  uuid;
begin
  if privado.origem_atual() is null
     or not exists (select 1 from public.origens_integracao o
                     where o.id = privado.origem_atual() and o.tipo = 'chat' and 'chat:acoes' = any (o.escopos))
     or not exists (select 1 from public.instalacoes_slack s
                     where s.origem_id = privado.origem_atual() and s.id_workspace = p_workspace and s.ativa) then
    raise exception 'origem não autorizada' using errcode = '42501';
  end if;
  select ie.usuario_id into v_usuario from public.identidades_externas ie
   where ie.provedor = 'slack' and ie.id_workspace = p_workspace and ie.id_externo = p_slack_user_id;
  if v_usuario is null then
    raise exception 'usuário sem vínculo com o Slack' using errcode = '42501';
  end if;
  perform set_config('request.jwt.claims',
                     json_build_object('sub', v_usuario, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_usuario::text, true);
  perform set_config('feedsm.canal', 'slack', true);
  if not privado.usuario_ativo() then
    raise exception 'usuário inativo' using errcode = '42501';
  end if;
  return v_anterior;
end;
$$;
revoke execute on function privado.chat_preparar(text, text) from public, anon, authenticated;

create or replace function privado.chat_encerrar(p_anterior text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('request.jwt.claims', coalesce(p_anterior, ''), true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('feedsm.canal', '', true);
end;
$$;
revoke execute on function privado.chat_encerrar(text) from public, anon, authenticated;

create or replace function public.assumir_pelo_chat(p_tarefa_id bigint, p_workspace text, p_slack_user_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior text;
  v_uid      uuid;
  v_t        record;
begin
  v_anterior := privado.chat_preparar(p_workspace, p_slack_user_id);
  v_uid := auth.uid();
  if not privado.eh_atendente() or not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'sem permissão para assumir' using errcode = '42501';
  end if;
  select t.id, t.numero, t.tipo, t.estado, t.responsavel_id into v_t
    from public.tarefas t where t.id = p_tarefa_id for update;
  if privado.estado_para_sla(v_t.tipo, v_t.estado) then
    raise exception 'registro encerrado' using errcode = 'P0001';
  end if;
  -- RN-592: repetição e corrida respondem sem alterar.
  if v_t.responsavel_id = v_uid then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_responsavel', 'numero', v_t.numero);
  elsif v_t.responsavel_id is not null then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_assumido', 'numero', v_t.numero, 'responsavel_id', v_t.responsavel_id);
  end if;
  update public.tarefas
     set responsavel_id = v_uid,
         estado = case when estado in ('novo', 'aberto', 'aberta') then 'em_atendimento' else estado end
   where id = p_tarefa_id;
  perform privado.chat_encerrar(v_anterior);
  return jsonb_build_object('resultado', 'assumido', 'numero', v_t.numero);
end;
$$;
revoke execute on function public.assumir_pelo_chat(bigint, text, text) from public, anon, authenticated;
grant execute on function public.assumir_pelo_chat(bigint, text, text) to feedsm_integracao;

create or replace function public.decidir_aprovacao_pelo_chat(p_aprovacao_id bigint, p_workspace text,
                                                              p_slack_user_id text, p_decisao text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anterior  text;
  v_uid       uuid;
  v_a         record;
begin
  v_anterior := privado.chat_preparar(p_workspace, p_slack_user_id);
  v_uid := auth.uid();
  if p_decisao <> 'aprovada' then
    raise exception 'pelo chat só se aprova; rejeição exige comentário no app' using errcode = '22023';
  end if;
  select a.*, t.tipo as tipo_tarefa into v_a
    from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
   where a.id = p_aprovacao_id
     and ( a.aprovador_id = v_uid
        or exists (select 1 from public.delegacoes d
                    where d.delegado_id = v_uid and d.delegante_id = a.aprovador_id
                      and now() between d.inicio_em and d.fim_em) )
   for update of a;
  if not found then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  if v_a.estado <> 'pendente' then
    perform privado.chat_encerrar(v_anterior);
    return jsonb_build_object('resultado', 'ja_decidida', 'numero', v_a.numero, 'estado', v_a.estado,
                              'decidido_em', v_a.decidido_em);
  end if;
  if exists (select 1 from public.aprovacoes b
              where b.tarefa_id = v_a.tarefa_id and b.conjunto = v_a.conjunto
                and b.nivel < v_a.nivel and b.estado = 'pendente') then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-415, RN-420 (REV-002): nem o decisor nem o titular podem ser
  -- solicitante ou beneficiário do registro.
  if privado.envolvido_no_registro(v_a.tarefa_id, v_uid)
     or privado.envolvido_no_registro(v_a.tarefa_id, v_a.aprovador_id)
     -- REV-029: perfil do lote em instalação mista só decide APR do lote.
     or (privado.perfil_demo_isolado() and not privado.tarefa_do_lote(v_a.tarefa_id)) then
    raise exception 'aprovação não encontrada' using errcode = 'P0002';
  end if;
  -- RN-426, RN-591: exige justificativa ou mudança emergencial, só pelo app.
  if v_a.exige_justificativa then
    raise exception 'aprovação que exige justificativa só pelo app' using errcode = '42501';
  end if;
  if v_a.tipo_tarefa = 'mudanca'
     and exists (select 1 from public.mudancas m where m.id = v_a.tarefa_id and m.tipo_mudanca = 'emergencial') then
    raise exception 'aprovação de mudança emergencial só pelo app' using errcode = '42501';
  end if;
  update public.aprovacoes
     set estado = 'aprovada', decidido_em = now(), canal_decisao = 'slack',
         delegado_de_id = case when v_a.aprovador_id <> v_uid then v_a.aprovador_id end,
         aprovador_id = v_uid
   where id = p_aprovacao_id;
  perform privado.chat_encerrar(v_anterior);
  return jsonb_build_object('resultado', 'aprovada', 'numero', v_a.numero);
end;
$$;
revoke execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.decidir_aprovacao_pelo_chat(bigint, text, text, text) to feedsm_integracao;

-- Fim do rascunho.
