-- ---------------------------------------------------------------------
-- 20261205120300_cria_kanban_feed_notificacoes_e_integracoes.sql
-- Kanban e visões, feed, notificações e fila de envio, integrações (mapeamentos, eventos recebidos, webhooks de saída), base de conhecimento e LGPD.
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seções 14 a 19, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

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
