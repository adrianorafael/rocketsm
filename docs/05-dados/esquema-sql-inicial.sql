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
-- de politicas-rls.md e exercitado por 186 verificações, todas passando
-- (politicas-rls.md, seção 11.3). Não testado contra um projeto Supabase real.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensões e schemas
-- ---------------------------------------------------------------------
-- pgcrypto fornece digest() para o hash dos tokens de integração.
-- No Supabase ela já vem instalada no schema "extensions" (a verificar no
-- projeto: supabase.com/docs/guides/database/extensions).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Schema privado: funções auxiliares de RLS, gatilhos e sequências.
-- Não entra na lista de schemas expostos da Data API.
create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated, anon, service_role;

-- ---------------------------------------------------------------------
-- 1. Funções utilitárias sem dependência de tabela
-- ---------------------------------------------------------------------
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
  ativo                    boolean     not null default true,
  lote_demo_id             uuid        references public.lotes_demo (id) on delete cascade,
  criado_em                timestamptz not null default now(),
  atualizado_em            timestamptz not null default now(),
  constraint ck_grupos_pai_diferente check (pai_id is null or pai_id <> id),
  constraint ck_grupos_canal check (
    (canal_chat <> 'slack' or canal_slack_id is not null)
    and (canal_chat <> 'teams' or canal_teams_url_cifrada is not null))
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
  alerta_percentuais smallint[]  not null default '{50,75,90}',
  padrao_itil        boolean     not null default false,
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
  tipo               text        not null check (tipo in ('api_rest', 'webhook_generico', 'alertmanager',
                                                          'grafana', 'email')),
  modo_autenticacao  text        not null check (modo_autenticacao in ('chave_api', 'token_cabecalho',
                                                                      'hmac_sha256', 'basic', 'provedor_email')),
  identificador_publico text     unique check (identificador_publico ~ '^whk_[A-Za-z0-9]{10,32}$'),
  prefixo            text        check (prefixo ~ '^[A-Z0-9]{8}$'),
  hash_chave         bytea       check (octet_length(hash_chave) = 32),
  segredo_cifrado    bytea,
  escopos            text[]      not null default '{incidentes:escrever}'
                                 check (cardinality(escopos) > 0 and escopos <@ array[
                                   'incidentes:ler', 'incidentes:escrever', 'notas_publicas:escrever',
                                   'notas_privadas:ler', 'notas_privadas:escrever', 'requisicoes:escrever',
                                   'requisicoes:ler', 'registros:status']::text[]),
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
  busca               tsvector    generated always as (
                        to_tsvector('portuguese', coalesce(numero, '') || ' ' || coalesce(titulo, '') || ' ' || coalesce(descricao, ''))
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
begin
  new.numero := privado.gerar_numero(new.tipo);
  if new.pai_id is not null then
    select t.tipo into v_tipo_pai from public.tarefas t where t.id = new.pai_id;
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

-- O número, o tipo e o pai não mudam depois de criados.
create or replace function privado.proteger_identidade_tarefa() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.numero <> old.numero or new.tipo <> old.tipo or new.pai_id is distinct from old.pai_id then
    raise exception 'número, tipo e pai do registro são imutáveis' using errcode = '23514';
  end if;
  new.versao := old.versao + 1;
  return new;
end;
$$;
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
  if new.solicitante_id is not null then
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
revoke execute on function privado.calcular_estado_requisicao(bigint) from public, anon;
grant execute on function privado.calcular_estado_requisicao(bigint) to authenticated;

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
  busca           tsvector    generated always as (to_tsvector('portuguese', corpo)) stored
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
  busca           tsvector    generated always as (to_tsvector('portuguese', corpo)) stored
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
  caminho             text        not null unique check (char_length(caminho) <= 500 and caminho like 'tarefas/%'),
  nome_original       text        not null check (char_length(nome_original) between 1 and 255),
  mime                text        not null check (char_length(mime) <= 100),
  tamanho             integer     not null check (tamanho > 0 and tamanho <= 26214400),
  sha256              bytea       check (octet_length(sha256) = 32),
  verificacao         text        not null default 'pendente' check (verificacao in ('pendente', 'limpo', 'infectado', 'erro')),
  verificado_em       timestamptz,
  enviado_por         uuid        references public.perfis (id) on delete restrict,
  origem_integracao_id bigint     references public.origens_integracao (id) on delete set null,
  lote_demo_id        uuid        references public.lotes_demo (id) on delete cascade,
  criado_em           timestamptz not null default now(),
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
create index if not exists idx_anexos_verificacao on public.anexos (verificacao) where verificacao = 'pendente';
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
  unique (tarefa_id, definicao_sla_id)
);
alter table public.relogios_sla enable row level security;
create index if not exists idx_relogios_sla_def on public.relogios_sla (definicao_sla_id);
create index if not exists idx_relogios_sla_vencimento on public.relogios_sla (prazo_em) where estado = 'em_curso';

create table if not exists public.eventos_relogio_sla (
  id          bigint      generated always as identity primary key,
  relogio_id  bigint      not null references public.relogios_sla (id) on delete cascade,
  evento      text        not null check (evento in ('iniciar', 'pausar', 'retomar', 'cumprir', 'violar',
                                                     'cancelar', 'recalcular', 'alertar')),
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

-- ---------------------------------------------------------------------
-- 15. Feed: eventos de atividade com visibilidade (D-011)
-- ---------------------------------------------------------------------
-- "resumo" nunca leva o corpo de nota privada: evento interno diz só
-- "Nota interna adicionada por <nome>". O corpo fica em notas_privadas.
create table if not exists public.eventos_atividade (
  id            bigint      generated always as identity primary key,
  tarefa_id     bigint      not null references public.tarefas (id) on delete cascade,
  ator_id       uuid        references public.perfis (id) on delete set null,
  tipo_evento   text        not null check (tipo_evento in ('criado', 'estado_alterado', 'atribuido', 'nota_publica',
                                                            'nota_interna', 'anexo', 'aprovacao_solicitada',
                                                            'aprovacao_decidida', 'sla_alerta', 'sla_violado',
                                                            'vinculo', 'prioridade_alterada')),
  visibilidade  text        not null check (visibilidade in ('publica', 'interna')),
  resumo        text        not null check (char_length(resumo) between 1 and 300),
  dados         jsonb       not null default '{}'::jsonb,
  lote_demo_id  uuid        references public.lotes_demo (id) on delete cascade,
  criado_em     timestamptz not null default now(),
  constraint ck_eventos_nota_interna check (tipo_evento <> 'nota_interna' or visibilidade = 'interna')
);
alter table public.eventos_atividade enable row level security;
create index if not exists idx_eventos_tarefa on public.eventos_atividade (tarefa_id, criado_em desc);
create index if not exists idx_eventos_ator on public.eventos_atividade (ator_id);
create index if not exists idx_eventos_criado on public.eventos_atividade (criado_em desc);
create index if not exists idx_eventos_lote_demo on public.eventos_atividade (lote_demo_id) where lote_demo_id is not null;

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
                                                         'aprovacao_solicitada', 'aprovacao_decidida',
                                                         'sla_alerta', 'sla_violado')),
  destinatarios   text[]      not null check (destinatarios <@ array['solicitante', 'beneficiario', 'responsavel',
                                              'grupo_atribuido', 'coordenador', 'aprovador', 'observador']::text[]),
  canais          text[]      not null check (canais <@ array['email', 'slack', 'teams', 'app']::text[]),
  modelo_id       bigint      references public.modelos_mensagem (id) on delete set null,
  ativo           boolean     not null default true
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

-- Fila de saída (outbox transacional, RN-581 a RN-583) para e-mail, Slack e
-- Teams: uma linha por evento, canal e destino, gravada na mesma transação da
-- mudança. O conteúdo é montado só pelo serializador único de saída
-- (CTRL-003) a partir da projeção pública e de notas_publicas; não existe
-- coluna para nota privada, e o gatilho privado.recusar_nota_privada_na_saida
-- recusa corpo que contenha o texto de uma nota privada do registro.
create table if not exists public.fila_envios (
  id               bigint      generated always as identity primary key,
  id_evento        uuid        not null default gen_random_uuid(),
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
                               check (estado in ('pendente', 'enviando', 'enviado', 'falhou', 'dead_letter', 'suprimida', 'descartado')),
  motivo_supressao text        check (char_length(motivo_supressao) <= 200),
  tentativas       smallint    not null default 0,
  proxima_tentativa_em timestamptz not null default now(),
  ultimo_erro      text        check (char_length(ultimo_erro) <= 1000),
  id_externo       text        check (char_length(id_externo) <= 300),
  lote_demo_id     uuid        references public.lotes_demo (id) on delete cascade,
  criado_em        timestamptz not null default now(),
  enviado_em       timestamptz,
  unique (id_evento, canal, destino)
);
alter table public.fila_envios enable row level security;
create index if not exists idx_fila_envios_pendentes on public.fila_envios (proxima_tentativa_em) where estado in ('pendente', 'falhou');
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
  processada_em    timestamptz
);
alter table public.entregas_recebidas enable row level security;
create index if not exists idx_entregas_recebidas_origem on public.entregas_recebidas (origem_id, recebida_em desc);
create index if not exists idx_entregas_recebidas_pendentes on public.entregas_recebidas (recebida_em) where estado in ('pendente', 'erro');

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
create table if not exists public.identidades_externas (
  usuario_id    uuid        not null references public.perfis (id) on delete cascade,
  provedor      text        not null check (provedor in ('slack', 'teams')),
  id_externo    text        not null check (char_length(id_externo) between 1 and 200),
  vinculado_em  timestamptz not null default now(),
  primary key (provedor, id_externo)
);
alter table public.identidades_externas enable row level security;
create index if not exists idx_identidades_usuario on public.identidades_externas (usuario_id);

create table if not exists public.webhooks_saida (
  id              bigint      generated always as identity primary key,
  nome            text        not null check (char_length(nome) between 1 and 120),
  url             text        not null check (url like 'https://%' and char_length(url) <= 2000),
  segredo_cifrado bytea       not null,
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
                              check (estado in ('pendente', 'enviando', 'entregue', 'falhou', 'dead_letter', 'suprimida', 'descartado')),
  tentativas      smallint    not null default 0,
  status_http     smallint,
  ultimo_erro     text        check (char_length(ultimo_erro) <= 1000),
  proxima_tentativa_em timestamptz not null default now(),
  criado_em       timestamptz not null default now(),
  entregue_em     timestamptz,
  unique (id_evento, webhook_id)
);
alter table public.entregas_webhook enable row level security;
create index if not exists idx_entregas_webhook on public.entregas_webhook (webhook_id, criado_em desc);
create index if not exists idx_entregas_pendentes on public.entregas_webhook (proxima_tentativa_em) where estado in ('pendente', 'falhou');
create index if not exists idx_entregas_tarefa on public.entregas_webhook (tarefa_id);

-- Defesa em profundidade do serializador único (CTRL-003, CTRL-004, R-001):
-- recusa linha de saída cujo conteúdo contenha o texto de uma nota privada
-- do mesmo registro. Notas com menos de 20 caracteres ficam fora da
-- comparação, para não recusar por coincidência de palavras curtas. Não
-- substitui o teste por canal: só pega cópia literal.
create or replace function privado.recusar_nota_privada_na_saida() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_texto text;
begin
  if new.tarefa_id is null then
    return new;
  end if;
  -- Um ramo por tabela: em plpgsql, uma expressão só que citasse
  -- new.assunto e new.carga falharia na tabela que não tem a coluna.
  if tg_table_name = 'fila_envios' then
    v_texto := coalesce(new.assunto, '') || ' ' || new.corpo;
  else
    v_texto := new.carga::text;
  end if;
  if exists (select 1 from public.notas_privadas n
              where n.tarefa_id = new.tarefa_id and char_length(n.corpo) >= 20
                and strpos(v_texto, n.corpo) > 0) then
    raise exception 'conteúdo de saída contém nota privada do registro %', new.tarefa_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function privado.recusar_nota_privada_na_saida() from public, anon, authenticated;
create or replace trigger trg_fila_envios_sem_nota_privada before insert or update of corpo, assunto on public.fila_envios
  for each row execute function privado.recusar_nota_privada_na_saida();
create or replace trigger trg_entregas_webhook_sem_nota_privada before insert or update of carga on public.entregas_webhook
  for each row execute function privado.recusar_nota_privada_na_saida();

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
  constraint ck_execucoes_job_fim check ((resultado = 'em_execucao') = (fim_em is null))
);
alter table public.execucoes_job enable row level security;
create index if not exists idx_execucoes_job_nome on public.execucoes_job (nome, inicio_em desc);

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
                    to_tsvector('portuguese', coalesce(titulo, '') || ' ' || coalesce(corpo, ''))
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
begin
  v_tipo := case when v_origem is not null then 'integracao'
                 when auth.uid() is null then 'sistema' else 'usuario' end;
  v_antes  := v_antes - v_omitir;
  v_depois := v_depois - v_omitir;
  if tg_op = 'UPDATE' and v_antes = v_depois then
    return null;
  end if;
  v_tarefa := case when tg_table_name = 'tarefas' then (v_linha ->> 'id')::bigint
                   else (v_linha ->> 'tarefa_id')::bigint end;
  if tg_table_name in ('requisicoes', 'itens_requisicao', 'tarefas_catalogo', 'incidentes',
                       'problemas', 'mudancas', 'tarefas_mudanca') then
    v_tarefa := (v_linha ->> 'id')::bigint;
  end if;
  select t.sensivel, t.lote_demo_id into v_sensivel, v_lote from public.tarefas t where t.id = v_tarefa;
  v_lote := coalesce((v_linha ->> 'lote_demo_id')::uuid, v_lote,
                     nullif(current_setting('feedsm.lote_demo_id', true), '')::uuid);
  -- Chave do registro auditado: id, ou a chave natural das tabelas sem id.
  v_registro := coalesce(v_linha ->> 'id',
                         case tg_table_name
                           when 'membros_grupo' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'usuario_id')
                           when 'acessos_grupo_tipo' then (v_linha ->> 'grupo_id') || ':' || (v_linha ->> 'tipo')
                           when 'matriz_prioridade' then (v_linha ->> 'impacto') || ':' || (v_linha ->> 'urgencia')
                           when 'papeis_usuario' then (v_linha ->> 'usuario_id') || ':' || (v_linha ->> 'papel')
                           when 'grupos_origem_integracao' then (v_linha ->> 'origem_id') || ':' || (v_linha ->> 'grupo_id')
                           when 'parametros' then v_linha ->> 'chave'
                         end, '?');
  insert into public.auditoria (ator_id, ator_tipo, origem_integracao_id, tabela, registro_id, tarefa_id,
                                operacao, antes, depois, sensivel, lote_demo_id)
  values (auth.uid(), v_tipo, v_origem, tg_table_name, v_registro, v_tarefa,
          tg_op, v_antes, v_depois, coalesce(v_sensivel, false), v_lote);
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
  for each row execute function privado.registrar_auditoria('hash_chave', 'segredo_cifrado', 'ultimo_uso_em');
create or replace trigger trg_auditoria_webhooks after insert or update or delete on public.webhooks_saida
  for each row execute function privado.registrar_auditoria('segredo_cifrado');
create or replace trigger trg_auditoria_itens_catalogo after insert or update or delete on public.itens_catalogo
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_definicoes_sla after insert or update or delete on public.definicoes_sla
  for each row execute function privado.registrar_auditoria();
-- Configuração de acesso, portais, calendários, notificações e prioridade
-- (RF-343: mudança de configuração entra na trilha).
create or replace trigger trg_auditoria_grupos after insert or update or delete on public.grupos
  for each row execute function privado.registrar_auditoria('canal_teams_url_cifrada');
create or replace trigger trg_auditoria_acessos_grupo_tipo after insert or update or delete on public.acessos_grupo_tipo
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

create or replace function privado.papeis_atuais() returns text[]
language sql stable security definer set search_path = ''
as $$
  select case when not privado.usuario_ativo() then '{}'::text[]
    else array['solicitante']::text[] || coalesce(
      (select array_agg(pu.papel order by pu.papel) from public.papeis_usuario pu
        where pu.usuario_id = (select auth.uid()) and pu.papel <> 'solicitante'), '{}')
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
    select not t.sensivel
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
                           and (pai.grupo_atribuido_id = any (eu.diretos) or pai.responsavel_id = eu.uid)))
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
-- inclusive notas internas (incidentes.md, ITASK; problemas.md, PTASK). Não
-- altera o pai nem escreve nota interna nele. CTASK lê a CHG pela regra de
-- visibilidade, sem as notas internas dela.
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
  v_txt text := nullif(btrim(current_setting('feedsm.origem_id', true)), '');
  v_id  bigint;
begin
  if v_txt is null or v_txt !~ '^[0-9]{1,18}$' then
    return null;
  end if;
  select o.id into v_id from public.origens_integracao o
   where o.id = v_txt::bigint and o.estado = 'ativa'
     and (o.validade_ate is null or o.validade_ate > now());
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

-- A origem alcança o registro: foi ela que o criou, ou ele está num grupo
-- alcançado. Registro sensível nunca (CTRL-046, item sensível fora da API).
create or replace function privado.integracao_alcanca(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.origem_atual() is not null
       and not t.sensivel
       and ( t.origem_integracao_id = privado.origem_atual()
          or t.grupo_atribuido_id = any (privado.grupos_da_origem())
          or exists (select 1 from public.tarefas pai
                      where pai.id = t.pai_id and not pai.sensivel
                        and (pai.origem_integracao_id = privado.origem_atual()
                             or pai.grupo_atribuido_id = any (privado.grupos_da_origem()))) )
    from public.tarefas t where t.id = p_tarefa_id
  ), false);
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
grant execute on function privado.usuario_ativo(), privado.papeis_atuais(), privado.tem_papel(text),
  privado.eh_atendente(), privado.eh_membro_do_grupo(bigint), privado.meus_grupos(),
  privado.meus_grupos_diretos(), privado.nivel_grupo_tipo(bigint, text), privado.acessos_atribuidos(text),
  privado.tipos_ler_todos(), privado.tipo_tarefa(bigint), privado.passa_trava_sensivel(bigint),
  privado.pode_ver_tarefa(bigint), privado.pode_atender_tarefa(bigint), privado.atende_sctask_do_ritm(bigint),
  privado.atende_tarefa_filha(bigint),
  privado.pode_ler_interno(bigint), privado.pode_escrever_interno(bigint),
  privado.eh_delegado_de(uuid), privado.mfa_satisfeito(), privado.calcular_estado_requisicao(bigint)
  to authenticated;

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
-- O papel do Auth não ignora a RLS: precisa de política própria de leitura,
-- como no exemplo da documentação (custom-claims-and-role-based-access-control-rbac).
drop policy if exists perfis_select_auth_admin on public.perfis;
create policy perfis_select_auth_admin on public.perfis
  for select to supabase_auth_admin using (true);
drop policy if exists papeis_select_auth_admin on public.papeis_usuario;
create policy papeis_select_auth_admin on public.papeis_usuario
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
  privado.item_disponivel_api(bigint), privado.tipo_tarefa(bigint)
  to feedsm_integracao;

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
  ('aguardando_fornecedor', 'Aguardando fornecedor', true),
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
-- Fim do rascunho.
