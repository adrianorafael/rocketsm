-- ---------------------------------------------------------------------
-- 20261205120400_cria_auditoria_e_limite_de_taxa.sql
-- Auditoria imutável particionada, gatilhos de auditoria e contador de limite de taxa.
--
-- Origem: docs/05-dados/esquema-sql-inicial.sql, seções 20 e 21, copiado sem reordenar
-- nenhuma instrução (spec 0002). A partir desta migração, supabase/migrations/
-- é a fonte canônica do banco; o arquivo de docs fica como referência histórica.
-- Criação inicial: não há versão anterior do código a preservar (R10).
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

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
