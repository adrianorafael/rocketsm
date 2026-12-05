-- ---------------------------------------------------------------------
-- 20261205120200_cria_registros_e_relogios_de_sla.sql
-- Tabela base tarefas e extensões, aprovações, notas públicas e privadas, anexos, relógios de SLA e as funções do relógio.
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seções 9 a 13.1, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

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
