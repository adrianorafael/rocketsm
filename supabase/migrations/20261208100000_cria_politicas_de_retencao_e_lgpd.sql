-- ---------------------------------------------------------------------
-- 20261208100000_cria_politicas_de_retencao_e_lgpd.sql
-- Spec 0008: tabelas da LGPD no servidor (RF-L01, RF-L03, RF-L07) e as
-- colunas que a anonimização e os pedidos do titular precisam.
--
--   1. finalidades_tratamento: base legal por finalidade (RN-602 a RN-607),
--      legível por qualquer pessoa (vai para /politica-de-privacidade).
--   2. politicas_retencao: prazo por tipo de dado, com limites fixos por
--      migração (RN-615 a RN-622, SD-128, SD-129, P-027). Valores iniciais
--      lidos de instalacao.retencao_* quando a linha existe; essas colunas
--      continuam e, se alteradas, propagam para a política (R10).
--   3. pendencias_lgpd_externas: o que precisa do Auth Admin ou do Storage
--      e não cabe na transação do banco (conta a anonimizar, objeto a
--      remover). RLS ligada e sem política: só o servidor.
--   4. tarefas.anonimizado_em e solicitacoes_titular.campos e resposta.
--
-- R10: aditiva. Tabelas e colunas novas, nenhuma removida. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Base legal por finalidade (RF-L03)
-- ---------------------------------------------------------------------
create table if not exists public.finalidades_tratamento (
  codigo              text        primary key check (codigo ~ '^[a-z][a-z_]{1,59}$'),
  finalidade          text        not null check (char_length(finalidade) between 1 and 300),
  -- Proposta de fábrica (retencao-e-lgpd.md, seção 3) e a escolha do
  -- controlador, registrada pelo administrador (RN-607).
  base_legal_proposta text        not null check (char_length(base_legal_proposta) between 1 and 300),
  base_legal          text        check (char_length(base_legal) between 1 and 300),
  confirmada_por      uuid        references public.perfis (id) on delete set null,
  confirmada_em       timestamptz,
  atualizado_em       timestamptz not null default now(),
  constraint ck_finalidades_confirmacao check ((base_legal is null) = (confirmada_em is null))
);
alter table public.finalidades_tratamento enable row level security;
create index if not exists idx_finalidades_confirmada_por on public.finalidades_tratamento (confirmada_por);
create or replace trigger trg_finalidades_atualizado_em before update on public.finalidades_tratamento
  for each row execute function privado.definir_atualizado_em();

insert into public.finalidades_tratamento (codigo, finalidade, base_legal_proposta) values
  ('prestar_servico', 'Prestar o serviço de TI pedido pelo colaborador: registrar, atender e notificar (RN-602)',
   'Execução de contrato e legítimo interesse do controlador (art. 7, V e IX)'),
  ('auditoria_seguranca', 'Auditoria, registro de acesso, segurança da informação e defesa em processo (RN-603)',
   'Legítimo interesse e exercício regular de direitos (art. 7, IX e VI)'),
  ('dados_sensiveis', 'Dados sensíveis em pedidos de RH ou segurança, como atestado e denúncia (RN-604)',
   'Obrigação legal ou regulatória, ou exercício regular de direitos (art. 11, II, a e d), por item de catálogo'),
  ('integracoes_monitoramento', 'Integrações de monitoramento: alertas que citam usuários e hosts (RN-605)',
   'Legítimo interesse (art. 7, IX), com minimização no mapeamento'),
  ('demonstracao', 'Modo demonstração, só com dado fictício (RN-606, P-008)',
   'Não há dado pessoal real')
on conflict (codigo) do nothing;

-- Auditoria depois da carga de fábrica: a trilha começa nas mudanças.
create or replace trigger trg_auditoria_finalidades after insert or update or delete on public.finalidades_tratamento
  for each row execute function privado.registrar_auditoria();

grant select on public.finalidades_tratamento to anon, authenticated;
drop policy if exists finalidades_tratamento_select on public.finalidades_tratamento;
create policy finalidades_tratamento_select on public.finalidades_tratamento
  for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------
-- 2. Política de retenção por tipo de dado (RF-L01)
-- ---------------------------------------------------------------------
-- Mínimo e máximo fixos por migração (sem grant de escrita a ninguém); o
-- prazo muda só por public.alterar_politica_retencao (administrador, aal2).
create table if not exists public.politicas_retencao (
  categoria     text        primary key check (categoria ~ '^[a-z][a-z_]{1,59}$'),
  descricao     text        not null check (char_length(descricao) between 1 and 300),
  tabelas       text[]      not null check (cardinality(tabelas) between 1 and 10),
  acao          text        not null check (acao in ('excluir', 'anonimizar', 'sinalizar')),
  unidade       text        not null check (unidade in ('dias', 'anos')),
  prazo         integer     not null,
  minimo        integer     not null,
  maximo        integer     not null,
  finalidade    text        not null references public.finalidades_tratamento (codigo) on delete restrict,
  ativo         boolean     not null default true,
  atualizado_em timestamptz not null default now(),
  constraint ck_politicas_limites check (minimo >= 1 and minimo <= maximo),
  constraint ck_politicas_prazo check (prazo between minimo and maximo)
);
alter table public.politicas_retencao enable row level security;
create index if not exists idx_politicas_retencao_finalidade on public.politicas_retencao (finalidade);
create or replace trigger trg_politicas_retencao_atualizado_em before update on public.politicas_retencao
  for each row execute function privado.definir_atualizado_em();

insert into public.politicas_retencao (categoria, descricao, tabelas, acao, unidade, prazo, minimo, maximo, finalidade)
select x.categoria, x.descricao, x.tabelas, x.acao, x.unidade,
       coalesce(case x.categoria
                  when 'registros_fechados' then (select i.retencao_registros_anos::integer from public.instalacao i limit 1)
                  when 'auditoria' then (select i.retencao_auditoria_anos::integer from public.instalacao i limit 1)
                  when 'integracoes' then (select i.retencao_logs_dias::integer from public.instalacao i limit 1)
                  when 'notificacoes' then (select i.retencao_notificacoes_dias::integer from public.instalacao i limit 1)
                end, x.prazo),
       x.minimo, x.maximo, x.finalidade
  from (values
    ('registros_fechados', 'Registros fechados e o que pende deles: anonimizados 5 anos após o fechamento (RN-615)',
     array['tarefas'], 'anonimizar', 'anos', 5, 1, 20, 'prestar_servico'),
    ('perfis_inativos', 'Perfis desativados sem registro aberto: anonimizados 5 anos após a desativação (RN-616)',
     array['perfis'], 'anonimizar', 'anos', 5, 1, 20, 'prestar_servico'),
    ('auditoria', 'Trilha de auditoria: partição anual vencida sinalizada, removida por migração (RN-618)',
     array['auditoria'], 'sinalizar', 'anos', 5, 1, 20, 'auditoria_seguranca'),
    ('acessos_dado_pessoal', 'Registro de acesso a dado pessoal: somente inclusão, vencidos sinalizados (RN-618)',
     array['acessos_dado_pessoal'], 'sinalizar', 'anos', 5, 1, 20, 'auditoria_seguranca'),
    ('eventos_atividade', 'Eventos do feed já despachados (RN-619)',
     array['eventos_atividade'], 'excluir', 'anos', 2, 2, 2, 'prestar_servico'),
    ('notificacoes', 'Avisos no app e envios terminados (RN-620)',
     array['notificacoes_app', 'fila_envios'], 'excluir', 'dias', 180, 7, 730, 'prestar_servico'),
    ('integracoes', 'Eventos recebidos e entregas de webhook de saída terminadas (RN-621)',
     array['eventos_recebidos', 'entregas_webhook'], 'excluir', 'dias', 90, 7, 730, 'integracoes_monitoramento'),
    ('entregas_recebidas', 'Corpo das entregas de webhook de entrada já processadas (P-027)',
     array['entregas_recebidas'], 'excluir', 'dias', 7, 7, 730, 'integracoes_monitoramento'),
    ('eventos_limite', 'Contadores de limite de taxa (RN-622)',
     array['eventos_limite'], 'excluir', 'dias', 1, 1, 1, 'auditoria_seguranca'),
    ('lembretes_enviados', 'Chaves de lembretes já enviados (SD-129)',
     array['lembretes_enviados'], 'excluir', 'dias', 180, 180, 180, 'prestar_servico'),
    ('execucoes_job', 'Execuções de jobs concluídas (SD-128)',
     array['execucoes_job'], 'excluir', 'dias', 30, 30, 30, 'auditoria_seguranca'),
    ('solicitacoes_titular', 'Pedidos do titular atendidos ou negados, contados do atendimento',
     array['solicitacoes_titular'], 'excluir', 'anos', 5, 1, 20, 'auditoria_seguranca')
  ) as x (categoria, descricao, tabelas, acao, unidade, prazo, minimo, maximo, finalidade)
on conflict (categoria) do nothing;

-- Auditoria depois da carga de fábrica: a trilha começa nas mudanças.
create or replace trigger trg_auditoria_politicas_retencao after insert or update or delete on public.politicas_retencao
  for each row execute function privado.registrar_auditoria();

grant select on public.politicas_retencao to authenticated;
drop policy if exists politicas_retencao_select on public.politicas_retencao;
create policy politicas_retencao_select on public.politicas_retencao
  for select to authenticated
  using ((select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);

-- R10: a coluna antiga da instalação, se alterada por código anterior,
-- continua valendo pela política. O caminho novo é a RPC da política.
create or replace function privado.propagar_retencao_da_instalacao() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.politicas_retencao p
     set prazo = case p.categoria
                   when 'registros_fechados' then new.retencao_registros_anos
                   when 'auditoria' then new.retencao_auditoria_anos
                   when 'integracoes' then new.retencao_logs_dias
                   when 'notificacoes' then new.retencao_notificacoes_dias
                 end
   where (p.categoria = 'registros_fechados' and new.retencao_registros_anos is distinct from old.retencao_registros_anos)
      or (p.categoria = 'auditoria' and new.retencao_auditoria_anos is distinct from old.retencao_auditoria_anos)
      or (p.categoria = 'integracoes' and new.retencao_logs_dias is distinct from old.retencao_logs_dias)
      or (p.categoria = 'notificacoes' and new.retencao_notificacoes_dias is distinct from old.retencao_notificacoes_dias);
  return null;
end;
$$;
revoke execute on function privado.propagar_retencao_da_instalacao() from public, anon, authenticated;
create or replace trigger trg_instalacao_retencao
  after update of retencao_registros_anos, retencao_auditoria_anos, retencao_logs_dias, retencao_notificacoes_dias
  on public.instalacao
  for each row execute function privado.propagar_retencao_da_instalacao();

-- ---------------------------------------------------------------------
-- 3. Pendências externas (RF-L07)
-- ---------------------------------------------------------------------
-- O Auth Admin e o Storage não participam da transação do banco. A
-- anonimização grava aqui o que falta lá fora, e a etapa de retenção do
-- tique entrega a uma porta (lib/casos-de-uso/jobs/retencao.ts). O caminho
-- do objeto fica guardado até a remoção: nada vira órfão.
create table if not exists public.pendencias_lgpd_externas (
  id             bigint      generated always as identity primary key,
  tipo           text        not null check (tipo in ('auth_anonimizar', 'storage_remover')),
  -- Bucket do objeto; nulo quando o bucket ainda não existe (foto do perfil).
  bucket         text        check (char_length(bucket) <= 100),
  alvo           text        not null check (char_length(alvo) between 1 and 500),
  tentativas     smallint    not null default 0 check (tentativas between 0 and 100),
  ultimo_erro    text        check (char_length(ultimo_erro) <= 200),
  reservada_ate  timestamptz,
  criado_em      timestamptz not null default now(),
  concluida_em   timestamptz
);
alter table public.pendencias_lgpd_externas enable row level security;
create unique index if not exists uq_pendencias_lgpd_abertas on public.pendencias_lgpd_externas (tipo, coalesce(bucket, ''), alvo)
  where concluida_em is null;
create index if not exists idx_pendencias_lgpd_fila on public.pendencias_lgpd_externas (criado_em)
  where concluida_em is null;

-- ---------------------------------------------------------------------
-- 4. Colunas novas
-- ---------------------------------------------------------------------
-- Registro anonimizado pela retenção (RN-615): marca de idempotência e o
-- sinal que faz a trilha guardar só as chaves (RF-L11). Sem grant de
-- escrita para authenticated: só as funções de privado gravam.
alter table public.tarefas add column if not exists anonimizado_em timestamptz;
create index if not exists idx_tarefas_anonimizado on public.tarefas (anonimizado_em) where anonimizado_em is not null;

-- Pedido do titular: os campos pedidos na correção e a resposta do
-- administrador (a justificativa continua sendo a do titular).
alter table public.solicitacoes_titular add column if not exists campos jsonb
  check (campos is null or jsonb_typeof(campos) = 'object');
alter table public.solicitacoes_titular add column if not exists resposta text
  check (char_length(resposta) <= 2000);
create index if not exists idx_solicitacoes_fila on public.solicitacoes_titular (estado, prazo_em);
-- O pedido entra só pela RPC pedir_direito_titular, que fixa o prazo no
-- banco (RF-L14). O insert direto da migração 20261205120900 deixava o
-- titular escolher prazo_em; nenhum código o usa (R10).
revoke insert on public.solicitacoes_titular from authenticated;

-- ---------------------------------------------------------------------
-- 5. Restritivas de todas as tabelas de public (politicas-rls.md)
-- ---------------------------------------------------------------------
-- MFA por papel (P-006), como o laço da migração 20261205120900; e o
-- isolamento do perfil do lote de demonstração em instalação mista
-- (REV-014): ele não lê a política nem a base legal pela sessão (a política
-- de privacidade continua legível como anon).
do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['finalidades_tratamento', 'politicas_retencao', 'pendencias_lgpd_externas'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_mfa', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using ((select privado.mfa_satisfeito()))',
      v_tabela || '_mfa', v_tabela);
    execute format('drop policy if exists %I on public.%I', v_tabela || '_demo_isolado', v_tabela);
    execute format('create policy %I on public.%I as restrictive for all to authenticated '
                   'using (not (select privado.perfil_demo_isolado())) with check (not (select privado.perfil_demo_isolado()))',
                   v_tabela || '_demo_isolado', v_tabela);
  end loop;
end;
$$;
