-- ---------------------------------------------------------------------
-- 20261205120100_cria_tabelas_de_configuracao.sql
-- Instalação, lote de demonstração, pessoas, papéis e grupos, domínios, SLA, portais, catálogo, carrinho e origens de integração, com RLS ligada em cada tabela e os gatilhos próprios.
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seções 2 a 8, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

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
