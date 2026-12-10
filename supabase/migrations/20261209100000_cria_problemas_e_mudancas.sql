-- ---------------------------------------------------------------------
-- 20261209100000_cria_problemas_e_mudancas.sql
-- Spec 0009: problemas, mudanças e calendário de mudanças (RF-P01 a
-- RF-P26), sem telas.
--
--   1. Colunas novas em problemas e mudancas, serviços afetados da CHG,
--      modelos de mudança padrão e janelas de congelamento, cada tabela
--      com RLS, as restritivas _mfa e _demo_isolado e a política no mesmo
--      arquivo.
--   2. Regras do banco: pontuação do risco (RN-258, RN-259), serviços da
--      CHG, conflito (RN-262), congelamento (RN-263), plano de aprovação
--      pelo risco (RN-265, RN-268, RN-272) e resultado do nível com
--      maioria (RN-266, P-060 proposta).
--   3. RPCs. security invoker para o que o atendente grava sob a RLS e os
--      grants por coluna; security definer, com auth.uid(), conta ativa,
--      MFA e papel conferidos, para as colunas sem grant de update (risco,
--      resultado, tipo, revisão, exceção) e para as leituras de contexto
--      (ADR 0034 proposta).
--
-- As guardas de avanço ficam em 20261209100100 e os efeitos em
-- 20261209100200. SQLSTATE devolvido (lib/dados/problemas.ts e
-- lib/dados/mudancas.ts traduzem): P0002 não encontrado; 40001 versão;
-- 22023 entrada inválida; 23514 regra do banco; 42501 permissão.
--
-- R10: aditiva. Colunas novas anuláveis ou com padrão, tabelas novas,
-- funções novas. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Esquema
-- ---------------------------------------------------------------------
alter table public.problemas
  add column if not exists metodo_analise text
    check (metodo_analise in ('cinco_porques', 'ishikawa', 'linha_do_tempo', 'outro')),
  add column if not exists solucao_definitiva text check (char_length(solucao_definitiva) <= 10000),
  add column if not exists justificativa_sem_mudanca text check (char_length(justificativa_sem_mudanca) <= 1000),
  add column if not exists justificativa_fechamento text check (char_length(justificativa_fechamento) <= 1000);

-- Modelos de mudança padrão (RN-252, RN-254). Ativar é a pré-aprovação.
create table if not exists public.modelos_mudanca (
  id                     bigint      generated always as identity primary key,
  nome                   text        not null check (char_length(nome) between 3 and 160),
  descricao              text        check (char_length(descricao) <= 20000),
  servico_id             bigint      references public.servicos (id) on delete restrict,
  grupo_id               bigint      references public.grupos (id) on delete restrict,
  plano_implementacao    text        not null check (char_length(plano_implementacao) between 1 and 20000),
  plano_teste            text        not null check (char_length(plano_teste) between 1 and 20000),
  plano_reversao         text        not null check (char_length(plano_reversao) between 1 and 20000),
  tempo_reversao_minutos integer     not null check (tempo_reversao_minutos between 1 and 10080),
  janela_maxima_minutos  integer     not null check (janela_maxima_minutos between 5 and 4320),
  situacao               text        not null default 'inativo' check (situacao in ('ativo', 'suspenso', 'inativo')),
  ativado_por_id         uuid        references public.perfis (id) on delete set null,
  ativado_em             timestamptz,
  justificativa_situacao text        check (char_length(justificativa_situacao) <= 500),
  criado_em              timestamptz not null default now(),
  atualizado_em          timestamptz not null default now()
);
alter table public.modelos_mudanca enable row level security;
create unique index if not exists uq_modelos_mudanca_nome on public.modelos_mudanca (lower(nome));
create index if not exists idx_modelos_mudanca_servico on public.modelos_mudanca (servico_id);
create index if not exists idx_modelos_mudanca_grupo on public.modelos_mudanca (grupo_id);
create index if not exists idx_modelos_mudanca_ativado_por on public.modelos_mudanca (ativado_por_id);

create table if not exists public.tarefas_modelo_mudanca (
  id         bigint   generated always as identity primary key,
  modelo_id  bigint   not null references public.modelos_mudanca (id) on delete cascade,
  ordem      smallint not null default 1 check (ordem between 1 and 50),
  titulo     text     not null check (char_length(titulo) between 5 and 160),
  fase       text     not null check (fase in ('planejamento', 'implementacao', 'teste', 'revisao')),
  grupo_id   bigint   not null references public.grupos (id) on delete restrict
);
alter table public.tarefas_modelo_mudanca enable row level security;
create index if not exists idx_tarefas_modelo_mudanca_modelo on public.tarefas_modelo_mudanca (modelo_id, ordem);
create index if not exists idx_tarefas_modelo_mudanca_grupo on public.tarefas_modelo_mudanca (grupo_id);

alter table public.mudancas
  add column if not exists modelo_id bigint references public.modelos_mudanca (id) on delete restrict,
  add column if not exists respostas_risco jsonb check (respostas_risco is null or jsonb_typeof(respostas_risco) = 'object'),
  add column if not exists pontuacao_risco smallint check (pontuacao_risco between 0 and 18),
  add column if not exists risco_elevado text check (risco_elevado in ('alto', 'medio', 'baixo')),
  add column if not exists justificativa_risco text check (char_length(justificativa_risco) <= 500),
  add column if not exists tempo_reversao_minutos integer check (tempo_reversao_minutos between 1 and 10080),
  add column if not exists justificativa_sem_teste text check (char_length(justificativa_sem_teste) <= 1000),
  add column if not exists justificativa_emergencia text check (char_length(justificativa_emergencia) <= 1000),
  add column if not exists justificativa_conflito text check (char_length(justificativa_conflito) <= 1000),
  add column if not exists justificativa_fora_do_prazo text check (char_length(justificativa_fora_do_prazo) <= 1000),
  add column if not exists justificativa_inicio text check (char_length(justificativa_inicio) <= 1000),
  add column if not exists aviso_congelamento text check (char_length(aviso_congelamento) <= 300),
  add column if not exists excecao_congelamento text check (char_length(excecao_congelamento) <= 1000),
  add column if not exists excecao_congelamento_por_id uuid references public.perfis (id) on delete set null,
  add column if not exists janela_aprovada_inicio timestamptz,
  add column if not exists janela_aprovada_fim timestamptz,
  add column if not exists conjunto_reprogramacao smallint,
  add column if not exists motivo_reversao text check (char_length(motivo_reversao) <= 1000),
  add column if not exists licoes text check (char_length(licoes) <= 5000),
  add column if not exists inicio_real timestamptz,
  add column if not exists fim_real timestamptz,
  add column if not exists revisao_pos_implementacao text check (char_length(revisao_pos_implementacao) <= 5000),
  add column if not exists revisado_por_id uuid references public.perfis (id) on delete set null,
  add column if not exists revisado_em timestamptz;
create index if not exists idx_mudancas_modelo on public.mudancas (modelo_id);
create index if not exists idx_mudancas_excecao_por on public.mudancas (excecao_congelamento_por_id);
create index if not exists idx_mudancas_revisado_por on public.mudancas (revisado_por_id);

-- Serviços afetados (RN-251, RN-262). O principal fica em tarefas.servico_id.
create table if not exists public.servicos_mudanca (
  mudanca_id bigint not null references public.mudancas (id) on delete cascade,
  servico_id bigint not null references public.servicos (id) on delete restrict,
  primary key (mudanca_id, servico_id)
);
alter table public.servicos_mudanca enable row level security;
create index if not exists idx_servicos_mudanca_servico on public.servicos_mudanca (servico_id);

-- Janelas de congelamento (RN-263).
create table if not exists public.congelamentos_mudanca (
  id             bigint      generated always as identity primary key,
  nome           text        not null check (char_length(nome) between 3 and 160),
  inicio         timestamptz not null,
  fim            timestamptz not null,
  todos_servicos boolean     not null default true,
  motivo         text        not null check (char_length(motivo) between 3 and 500),
  criado_por_id  uuid        references public.perfis (id) on delete set null,
  criado_em      timestamptz not null default now(),
  constraint ck_congelamentos_janela check (fim > inicio)
);
alter table public.congelamentos_mudanca enable row level security;
create index if not exists idx_congelamentos_janela on public.congelamentos_mudanca (inicio, fim);
create index if not exists idx_congelamentos_criado_por on public.congelamentos_mudanca (criado_por_id);

create table if not exists public.servicos_congelamento (
  congelamento_id bigint not null references public.congelamentos_mudanca (id) on delete cascade,
  servico_id      bigint not null references public.servicos (id) on delete restrict,
  primary key (congelamento_id, servico_id)
);
alter table public.servicos_congelamento enable row level security;
create index if not exists idx_servicos_congelamento_servico on public.servicos_congelamento (servico_id);

-- Leitura: quem atende (as tabelas de configuração da mudança não têm dado
-- pessoal além de ids). Escrita só pelas RPCs definer do gestor.
revoke all on public.modelos_mudanca, public.tarefas_modelo_mudanca, public.congelamentos_mudanca,
  public.servicos_congelamento from anon, authenticated;
grant select on public.modelos_mudanca, public.tarefas_modelo_mudanca, public.congelamentos_mudanca,
  public.servicos_congelamento to authenticated;
drop policy if exists modelos_mudanca_select on public.modelos_mudanca;
create policy modelos_mudanca_select on public.modelos_mudanca
  for select to authenticated using ((select privado.eh_atendente()));
drop policy if exists tarefas_modelo_mudanca_select on public.tarefas_modelo_mudanca;
create policy tarefas_modelo_mudanca_select on public.tarefas_modelo_mudanca
  for select to authenticated using ((select privado.eh_atendente()));
drop policy if exists congelamentos_mudanca_select on public.congelamentos_mudanca;
create policy congelamentos_mudanca_select on public.congelamentos_mudanca
  for select to authenticated using ((select privado.eh_atendente()));
drop policy if exists servicos_congelamento_select on public.servicos_congelamento;
create policy servicos_congelamento_select on public.servicos_congelamento
  for select to authenticated using ((select privado.eh_atendente()));

-- Serviços afetados: quem vê a CHG lê; quem a atende grava (salvar_mudanca).
revoke all on public.servicos_mudanca from anon, authenticated;
grant select, insert, delete on public.servicos_mudanca to authenticated;
drop policy if exists servicos_mudanca_select on public.servicos_mudanca;
create policy servicos_mudanca_select on public.servicos_mudanca
  for select to authenticated using (privado.pode_ver_tarefa(mudanca_id));
drop policy if exists servicos_mudanca_insert on public.servicos_mudanca;
create policy servicos_mudanca_insert on public.servicos_mudanca
  for insert to authenticated with check (privado.pode_atender_tarefa(mudanca_id));
drop policy if exists servicos_mudanca_delete on public.servicos_mudanca;
create policy servicos_mudanca_delete on public.servicos_mudanca
  for delete to authenticated using (privado.pode_atender_tarefa(mudanca_id));

-- PRB e CHG: nascem pela RPC, como a pessoa (o mesmo molde de incidentes_insert);
-- quem atende o registro grava as colunas com grant.
drop policy if exists problemas_insert on public.problemas;
create policy problemas_insert on public.problemas
  for insert to authenticated
  with check (exists (select 1 from public.tarefas t
                       where t.id = problemas.id and t.aberto_por_id = (select auth.uid())
                         and t.criado_em > now() - interval '1 minute'));
drop policy if exists problemas_update on public.problemas;
create policy problemas_update on public.problemas
  for update to authenticated
  using (privado.pode_atender_tarefa(id))
  with check (privado.pode_atender_tarefa(id));
grant update (causa_raiz, solucao_contorno, artigo_erro_conhecido_id, metodo_analise, solucao_definitiva,
              justificativa_sem_mudanca, justificativa_fechamento)
  on public.problemas to authenticated;

-- CHG padrão só de modelo ativo (RN-252); o gatilho de 20261209100100
-- confere de novo e zera as colunas protegidas na inserção.
drop policy if exists mudancas_insert on public.mudancas;
create policy mudancas_insert on public.mudancas
  for insert to authenticated
  with check (exists (select 1 from public.tarefas t
                       where t.id = mudancas.id and t.aberto_por_id = (select auth.uid())
                         and t.criado_em > now() - interval '1 minute')
              and (tipo_mudanca <> 'padrao'
                   or exists (select 1 from public.modelos_mudanca m
                               where m.id = mudancas.modelo_id and m.situacao = 'ativo')));
drop policy if exists mudancas_update on public.mudancas;
create policy mudancas_update on public.mudancas
  for update to authenticated
  using (privado.pode_atender_tarefa(id))
  with check (privado.pode_atender_tarefa(id));
-- Sem grant de update: tipo_mudanca, risco, risco_elevado, pontuacao_risco,
-- resultado, licoes, motivo_reversao, revisão, exceção, janela aprovada,
-- conjunto da reprogramação e o modelo. Só as funções definer as mudam.
grant update (justificativa, plano_implementacao, plano_reversao, plano_teste, janela_inicio, janela_fim,
              respostas_risco, tempo_reversao_minutos, justificativa_sem_teste, justificativa_emergencia,
              justificativa_conflito, justificativa_fora_do_prazo, justificativa_inicio)
  on public.mudancas to authenticated;

do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['modelos_mudanca', 'tarefas_modelo_mudanca', 'servicos_mudanca',
                                  'congelamentos_mudanca', 'servicos_congelamento'] loop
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

-- ---------------------------------------------------------------------
-- 2. Regras do banco
-- ---------------------------------------------------------------------
-- Pontuação do questionário (RN-258). Nulo: resposta faltando ou fora da
-- lista. A mesma tabela de lib/dominio/mudancas/risco.ts, provada pelas
-- fixtures de tests/fixtures/mudancas-casos.json (MUD01).
create or replace function privado.pontuar_risco(p_respostas jsonb, p_criticidade text) returns smallint
language sql
immutable
set search_path = ''
as $$
  select (u + c + i + h + r)::smallint
    from (select
      case p_respostas ->> 'usuarios' when 'menos_de_50' then 0 when 'de_50_a_500' then 2 when 'mais_de_500' then 4 end as u,
      case p_criticidade when 'baixa' then 0 when 'media' then 2 when 'alta' then 4 end as c,
      case p_respostas -> 'indisponibilidade' when 'false'::jsonb then 0 when 'true'::jsonb then 3 end as i,
      case p_respostas ->> 'historico' when 'sucesso' then 0 when 'com_problemas' then 2 when 'nunca' then 3 end as h,
      case p_respostas ->> 'reversao' when 'testada' then 0 when 'nao_testada' then 2 when 'impossivel' then 4 end as r
    ) x;
$$;
revoke execute on function privado.pontuar_risco(jsonb, text) from public, anon, authenticated;

-- Faixas (RN-259): 0 a 5 baixo, 6 a 11 medio, 12 a 18 alto.
create or replace function privado.faixa_risco(p_pontos smallint) returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_pontos is null then null when p_pontos <= 5 then 'baixo' when p_pontos <= 11 then 'medio' else 'alto' end;
$$;
revoke execute on function privado.faixa_risco(smallint) from public, anon, authenticated;

create or replace function privado.ordem_risco(p_risco text) returns smallint
language sql
immutable
set search_path = ''
as $$
  select case p_risco when 'baixo' then 1 when 'medio' then 2 when 'alto' then 3 else 0 end::smallint;
$$;
revoke execute on function privado.ordem_risco(text) from public, anon, authenticated;

-- Serviço principal e afetados da CHG.
create or replace function privado.servicos_da_mudanca(p_mudanca_id bigint) returns bigint[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct s), '{}')
    from (select t.servico_id as s from public.tarefas t where t.id = p_mudanca_id and t.servico_id is not null
          union all
          select sm.servico_id from public.servicos_mudanca sm where sm.mudanca_id = p_mudanca_id) x;
$$;
revoke execute on function privado.servicos_da_mudanca(bigint) from public, anon, authenticated;

-- Janelas se sobrepõem: início de uma antes do fim da outra e vice-versa.
create or replace function privado.janelas_sobrepoem(p_ini_a timestamptz, p_fim_a timestamptz,
                                                     p_ini_b timestamptz, p_fim_b timestamptz) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_ini_a is not null and p_fim_a is not null and p_ini_b is not null and p_fim_b is not null
         and p_ini_a < p_fim_b and p_ini_b < p_fim_a;
$$;
revoke execute on function privado.janelas_sobrepoem(timestamptz, timestamptz, timestamptz, timestamptz)
  from public, anon, authenticated;

-- CHG em conflito (RN-262): outra CHG em avaliação até implementação, com
-- serviço em comum e janela sobreposta.
create or replace function privado.conflitos_mudanca(p_mudanca_id bigint) returns bigint[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(o.id order by o.id), '{}')
    from public.mudancas m
    join public.mudancas om on om.id <> m.id
    join public.tarefas o on o.id = om.id
   where m.id = p_mudanca_id
     and o.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao')
     and privado.janelas_sobrepoem(m.janela_inicio, m.janela_fim, om.janela_inicio, om.janela_fim)
     and privado.servicos_da_mudanca(m.id) && privado.servicos_da_mudanca(om.id)
     and (auth.uid() is null or privado.pode_ler_interno(p_mudanca_id));
$$;
revoke execute on function privado.conflitos_mudanca(bigint) from public, anon;
grant execute on function privado.conflitos_mudanca(bigint) to authenticated;

-- Congelamento que alcança a CHG (RN-263): janela sobreposta e todos os
-- serviços ou um dos serviços da CHG. Nulo: nenhum.
create or replace function privado.congelamento_da_mudanca(p_mudanca_id bigint) returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
    from public.mudancas m, public.congelamentos_mudanca c
   where m.id = p_mudanca_id
     and privado.janelas_sobrepoem(m.janela_inicio, m.janela_fim, c.inicio, c.fim)
     and (c.todos_servicos
          or exists (select 1 from public.servicos_congelamento sc
                      where sc.congelamento_id = c.id and sc.servico_id = any (privado.servicos_da_mudanca(m.id))))
   order by c.inicio, c.id
   limit 1;
$$;
revoke execute on function privado.congelamento_da_mudanca(bigint) from public, anon, authenticated;

-- Plano de aprovação (RN-265, RN-268, RN-272, P-061 proposta): tabela fixa.
-- Cada nível: alvo (dono_servico, gestores, cab) e modo.
create or replace function privado.plano_aprovacao_mudanca(p_variante text, p_risco text, p_reprogramacao boolean)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_variante = 'padrao' then '[]'::jsonb
    when p_reprogramacao or p_variante = 'emergencial' or p_risco = 'baixo'
      then '[{"nivel": 1, "alvo": "gestores", "modo": "qualquer_um"}]'::jsonb
    when p_risco = 'medio'
      then '[{"nivel": 1, "alvo": "dono_servico", "modo": "todos"}, {"nivel": 2, "alvo": "gestores", "modo": "qualquer_um"}]'::jsonb
    else '[{"nivel": 1, "alvo": "dono_servico", "modo": "todos"}, {"nivel": 2, "alvo": "cab", "modo": "maioria"}]'::jsonb
  end;
$$;
revoke execute on function privado.plano_aprovacao_mudanca(text, text, boolean) from public, anon, authenticated;

-- Resultado do nível da CHG: todos, qualquer_um e maioria (RN-266, P-060
-- proposta). Maioria aprova com mais da metade aprovada e rejeita quando a
-- maioria fica impossível. Nulo: indeciso. O RITM continua com
-- privado.resultado_do_nivel (spec 0007).
create or replace function privado.resultado_nivel_mudanca(p_modo text, p_aprovadas integer, p_rejeitadas integer,
                                                           p_total integer) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_total <= 0 then null
    when p_modo = 'qualquer_um' then
      case when p_aprovadas > 0 then 'aprovado' when p_rejeitadas = p_total then 'rejeitado' end
    when p_modo = 'maioria' then
      case when p_aprovadas * 2 > p_total then 'aprovado' when p_rejeitadas * 2 >= p_total then 'rejeitado' end
    else
      case when p_rejeitadas > 0 then 'rejeitado' when p_aprovadas = p_total then 'aprovado' end
  end;
$$;
revoke execute on function privado.resultado_nivel_mudanca(text, integer, integer, integer) from public, anon, authenticated;

create or replace function privado.resultado_do_nivel_mudanca(p_tarefa_id bigint, p_conjunto smallint, p_nivel smallint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select privado.resultado_nivel_mudanca(
           min(a.modo),
           (count(*) filter (where a.estado = 'aprovada'))::integer,
           (count(*) filter (where a.estado = 'rejeitada'))::integer,
           (count(*) filter (where a.estado <> 'cancelada' or a.observacao = 'Decisão do nível já tomada'))::integer)
    from public.aprovacoes a
   where a.tarefa_id = p_tarefa_id and a.conjunto = p_conjunto and a.nivel = p_nivel;
$$;
revoke execute on function privado.resultado_do_nivel_mudanca(bigint, smallint, smallint) from public, anon, authenticated;

-- O conjunto corrente da CHG está aprovado (RN-270): existe, nenhuma APR
-- pendente e todo nível dele aprovado. É a condição de aguardando_aprovacao
-- para agendada, conferida no gatilho de 20261209100100.
create or replace function privado.aprovacao_mudanca_concluida(p_mudanca_id bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with c as (select max(a.conjunto) as conjunto from public.aprovacoes a where a.tarefa_id = p_mudanca_id)
  select c.conjunto is not null
     and not exists (select 1 from public.aprovacoes a
                      where a.tarefa_id = p_mudanca_id and a.conjunto = c.conjunto and a.estado = 'pendente')
     and not exists (select 1 from (select distinct a.nivel from public.aprovacoes a
                                     where a.tarefa_id = p_mudanca_id and a.conjunto = c.conjunto) n
                      where privado.resultado_do_nivel_mudanca(p_mudanca_id, c.conjunto, n.nivel) is distinct from 'aprovado')
     and (select count(distinct a.nivel) from public.aprovacoes a
           where a.tarefa_id = p_mudanca_id and a.conjunto = c.conjunto)
         = (select jsonb_array_length(privado.plano_aprovacao_mudanca(
                     m.tipo_mudanca, m.risco, m.conjunto_reprogramacao is not distinct from c.conjunto))
              from public.mudancas m where m.id = p_mudanca_id)
    from c;
$$;
revoke execute on function privado.aprovacao_mudanca_concluida(bigint) from public, anon, authenticated;

-- Aprovadores do alvo, sem o solicitante e o responsável (RN-265). Dono do
-- serviço excluído ou ausente cai nos gestores de mudança (RN-415).
create or replace function privado.aprovadores_mudanca(p_mudanca_id bigint, p_alvo text) returns uuid[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_t        record;
  v_excluir  uuid[];
  v_lista    uuid[];
begin
  select t.solicitante_id, t.responsavel_id, t.servico_id, m.grupo_cab_id into v_t
    from public.tarefas t join public.mudancas m on m.id = t.id where t.id = p_mudanca_id;
  v_excluir := array_remove(array[v_t.solicitante_id, v_t.responsavel_id], null);
  if p_alvo = 'dono_servico' then
    select array_agg(s.dono_id) into v_lista
      from public.servicos s join public.perfis p on p.id = s.dono_id
     where s.id = v_t.servico_id and p.ativo and not (s.dono_id = any (v_excluir));
    if coalesce(cardinality(v_lista), 0) > 0 then
      return v_lista;
    end if;
    p_alvo := 'gestores';
  end if;
  if p_alvo = 'cab' then
    select array_agg(distinct m.usuario_id order by m.usuario_id) into v_lista
      from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
     where m.grupo_id = coalesce(v_t.grupo_cab_id, (select i.grupo_cab_padrao_id from public.instalacao i limit 1))
       and p.ativo and not (m.usuario_id = any (v_excluir));
    return coalesce(v_lista, '{}');
  end if;
  select array_agg(distinct pu.usuario_id order by pu.usuario_id) into v_lista
    from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
   where pu.papel = 'gestor_de_mudancas' and p.ativo and not (pu.usuario_id = any (v_excluir));
  return coalesce(v_lista, '{}');
end;
$$;
revoke execute on function privado.aprovadores_mudanca(bigint, text) from public, anon, authenticated;

-- Cria as APR de um nível do conjunto (RN-265, RN-267, RN-268). Recusa o
-- nível sem ninguém (22023). Prazo em horas corridas (spec 0009,
-- divergência 12): emergencial 4 h; demais, o menor entre 72 h e 24 h
-- antes do início, nunca menos de 1 h.
create or replace function privado.criar_aprovacoes_mudanca(p_mudanca_id bigint, p_conjunto smallint, p_nivel smallint)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m      record;
  v_nivel  jsonb;
  v_alvo   text;
  v_lista  uuid[];
  v_prazo  timestamptz;
  v_grupo  bigint;
begin
  select t.numero, m.tipo_mudanca, m.risco, m.janela_inicio, m.conjunto_reprogramacao, m.grupo_cab_id into v_m
    from public.tarefas t join public.mudancas m on m.id = t.id where t.id = p_mudanca_id;
  select n into v_nivel
    from jsonb_array_elements(privado.plano_aprovacao_mudanca(v_m.tipo_mudanca, v_m.risco,
                                                             v_m.conjunto_reprogramacao is not distinct from p_conjunto)) n
   where (n ->> 'nivel')::smallint = p_nivel;
  if v_nivel is null then
    return 0;
  end if;
  v_alvo := v_nivel ->> 'alvo';
  v_lista := privado.aprovadores_mudanca(p_mudanca_id, v_alvo);
  if coalesce(cardinality(v_lista), 0) = 0 then
    raise exception 'mudança sem aprovador fora da própria mudança' using errcode = '22023';
  end if;
  v_prazo := case when v_m.tipo_mudanca = 'emergencial' then now() + interval '4 hours'
                  else greatest(now() + interval '1 hour',
                                least(now() + interval '72 hours',
                                      coalesce(v_m.janela_inicio - interval '24 hours', now() + interval '72 hours'))) end;
  v_grupo := case when v_alvo = 'cab'
                  then coalesce(v_m.grupo_cab_id, (select i.grupo_cab_padrao_id from public.instalacao i limit 1)) end;
  insert into public.aprovacoes (tarefa_id, aprovador_id, grupo_aprovacao_id, tipo_aprovador, conjunto, nivel, modo,
                                 prazo_em, observacao)
  select p_mudanca_id, x, v_grupo,
         case v_alvo when 'dono_servico' then 'dono_servico' when 'cab' then 'grupo' else 'pessoa_fixa' end,
         p_conjunto, p_nivel, v_nivel ->> 'modo', v_prazo,
         case v_alvo when 'cab' then 'Comitê de mudanças' when 'gestores' then 'Gestores de mudança' end
    from unnest(v_lista) x;
  insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados)
  values (p_mudanca_id, privado.ator_atual(), 'aprovacao_solicitada', 'interna',
          'Aprovação solicitada para ' || v_m.numero || case when p_nivel > 1 then ' (nível ' || p_nivel || ')' else '' end,
          jsonb_build_object('conjunto', p_conjunto, 'nivel', p_nivel, 'alvo', v_alvo));
  return cardinality(v_lista);
end;
$$;
revoke execute on function privado.criar_aprovacoes_mudanca(bigint, smallint, smallint) from public, anon, authenticated;

-- Campos para sair do rascunho (RN-251, RN-257, RN-258, RN-268). Devolve a
-- lista do que falta, vazia quando está completo. A mesma lista de
-- lib/dominio/mudancas/regras.ts (camposFaltando).
create or replace function privado.campos_faltando_mudanca(p_mudanca_id bigint) returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when nullif(btrim(t.descricao), '') is null then 'descricao' end,
    case when nullif(btrim(m.justificativa), '') is null then 'justificativa' end,
    case when t.servico_id is null then 'servico' end,
    case when t.responsavel_id is null then 'responsavel' end,
    case when t.grupo_atribuido_id is null then 'grupo' end,
    case when m.janela_inicio is null or m.janela_fim is null then 'janela' end,
    case when nullif(btrim(m.plano_implementacao), '') is null then 'plano_implementacao' end,
    case when nullif(btrim(m.plano_teste), '') is null
              and not (m.tipo_mudanca = 'emergencial' and nullif(btrim(m.justificativa_sem_teste), '') is not null)
         then 'plano_teste' end,
    case when nullif(btrim(m.plano_reversao), '') is null then 'plano_reversao' end,
    case when m.tempo_reversao_minutos is null then 'tempo_reversao' end,
    case when m.tipo_mudanca <> 'padrao' and m.pontuacao_risco is null then 'questionario' end,
    case when m.tipo_mudanca = 'emergencial'
              and nullif(btrim(m.justificativa_emergencia), '') is null
              and not exists (select 1 from public.vinculos_tarefas v join public.tarefas i on i.id = v.origem_id
                               where v.destino_id = m.id and v.tipo in ('causado_por', 'relacionado')
                                 and i.tipo = 'incidente')
              and not exists (select 1 from public.vinculos_tarefas v join public.tarefas i on i.id = v.destino_id
                               where v.origem_id = m.id and v.tipo = 'relacionado' and i.tipo = 'incidente')
         then 'incidente_ou_justificativa' end
  ], null)
    from public.tarefas t join public.mudancas m on m.id = t.id
   where t.id = p_mudanca_id;
$$;
revoke execute on function privado.campos_faltando_mudanca(bigint) from public, anon, authenticated;

-- CTASK abertas (não terminais) da CHG, por fase; nulo nas fases = todas.
create or replace function privado.ctask_abertas(p_mudanca_id bigint, p_fases text[]) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.tarefas f join public.tarefas_mudanca tm on tm.id = f.id
   where f.pai_id = p_mudanca_id
     and not privado.estado_terminal(f.tipo, f.estado)
     and (p_fases is null or tm.fase = any (p_fases));
$$;
revoke execute on function privado.ctask_abertas(bigint, text[]) from public, anon, authenticated;

-- Evidência da resolução do PRB (RN-213): CHG com vínculo resolve, fechada
-- com sucesso ou sucesso com ressalvas.
create or replace function privado.mudanca_resolveu_problema(p_problema_id bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.vinculos_tarefas v
                   join public.tarefas c on c.id = v.origem_id
                   join public.mudancas m on m.id = c.id
                  where v.destino_id = p_problema_id and v.tipo = 'resolve'
                    and c.estado = 'fechada' and m.resultado in ('sucesso', 'sucesso_com_ressalvas'));
$$;
revoke execute on function privado.mudanca_resolveu_problema(bigint) from public, anon, authenticated;

-- Artigo de erro conhecido do PRB: estado, ou nulo se não é erro conhecido
-- deste PRB (RN-207).
create or replace function privado.artigo_erro_conhecido(p_problema_id bigint, p_artigo_id bigint) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.estado from public.artigos a
   where a.id = p_artigo_id and a.erro_conhecido and a.problema_id = p_problema_id
     and (auth.uid() is null or privado.pode_ler_interno(p_problema_id));
$$;
revoke execute on function privado.artigo_erro_conhecido(bigint, bigint) from public, anon;
grant execute on function privado.artigo_erro_conhecido(bigint, bigint) to authenticated;

-- PTASK abertas do PRB (RN-212).
create or replace function privado.filhas_abertas(p_pai_id bigint) returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.tarefas f
   where f.pai_id = p_pai_id and not privado.estado_terminal(f.tipo, f.estado);
$$;
revoke execute on function privado.filhas_abertas(bigint) from public, anon, authenticated;

-- Incidentes vinculados ao PRB por causado_por (P-052).
create or replace function privado.incidentes_do_problema(p_problema_id bigint) returns bigint[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(v.origem_id order by v.origem_id), '{}')
    from public.vinculos_tarefas v join public.tarefas i on i.id = v.origem_id
   where v.destino_id = p_problema_id and v.tipo = 'causado_por' and i.tipo = 'incidente'
     and (auth.uid() is null or privado.pode_ler_interno(p_problema_id));
$$;
revoke execute on function privado.incidentes_do_problema(bigint) from public, anon;
grant execute on function privado.incidentes_do_problema(bigint) to authenticated;

-- Confere quem chama uma RPC definer: sessão, conta ativa e MFA.
create or replace function privado.exigir_sessao_ativa() returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;
revoke execute on function privado.exigir_sessao_ativa() from public, anon, authenticated;

-- Lê e trava o registro para a RPC definer: tipo, alcance e versão.
create or replace function privado.travar_registro(p_tarefa_id bigint, p_tipo text, p_versao integer) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select t.tipo, t.estado, t.versao into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> p_tipo or not privado.pode_atender_tarefa(p_tarefa_id) then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  return v.estado;
end;
$$;
revoke execute on function privado.travar_registro(bigint, text, integer) from public, anon, authenticated;

-- Responsável da CHG ou gestor de mudanças (RN-279, RN-283): quem implementa,
-- reverte e registra o resultado.
create or replace function privado.responsavel_ou_gestor(p_tarefa_id bigint) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select privado.tem_papel('gestor_de_mudancas')
      or exists (select 1 from public.tarefas t where t.id = p_tarefa_id and t.responsavel_id = auth.uid());
$$;
revoke execute on function privado.responsavel_ou_gestor(bigint) from public, anon, authenticated;

-- Soma 1 na versão do registro depois de gravar só a extensão (RN-018): o
-- gatilho trg_tarefas_identidade incrementa em todo update da base. Invoker:
-- sob a RLS de tarefas_update e o grant da coluna titulo.
create or replace function privado.tocar_registro(p_tarefa_id bigint) returns void
language sql
security invoker
set search_path = ''
as $$
  update public.tarefas set titulo = titulo where id = p_tarefa_id;
$$;
revoke execute on function privado.tocar_registro(bigint) from public, anon;
grant execute on function privado.tocar_registro(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 3. RPCs do problema
-- ---------------------------------------------------------------------
-- Registrar (RF-P01) e a partir de incidentes (RF-P02, RF-090).
create or replace function public.registrar_problema(
  p_titulo text, p_descricao text, p_impacto text, p_urgencia text, p_grupo_id bigint,
  p_servico_id bigint default null, p_categoria_id bigint default null, p_sistemas_afetados text default null,
  p_responsavel_id uuid default null, p_incidentes bigint[] default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id   bigint;
  v_inc  record;
  v_i    bigint;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_incidentes is not null and cardinality(p_incidentes) not between 1 and 50 then
    raise exception 'de 1 a 50 incidentes' using errcode = '22023';
  end if;
  if p_responsavel_id is not null and not privado.pessoa_no_grupo(p_grupo_id, p_responsavel_id) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  select null::text as titulo, null::text as descricao, null::bigint as servico_id, null::bigint as categoria_id
    into v_inc;
  if p_incidentes is not null then
    -- Pela RLS: incidente que a pessoa não vê é "não encontrado".
    foreach v_i in array p_incidentes loop
      if not exists (select 1 from public.tarefas t where t.id = v_i and t.tipo = 'incidente') then
        raise exception 'incidente não encontrado' using errcode = 'P0002';
      end if;
    end loop;
    select t.titulo, t.descricao, t.servico_id, t.categoria_id into v_inc
      from public.tarefas t where t.id = p_incidentes[1];
  end if;
  insert into public.tarefas (tipo, estado, titulo, descricao, impacto, urgencia, solicitante_id, aberto_por_id,
                              grupo_atribuido_id, responsavel_id, categoria_id, servico_id, sistemas_afetados,
                              canal_abertura)
  values ('problema', 'novo', coalesce(nullif(btrim(p_titulo), ''), v_inc.titulo),
          coalesce(nullif(btrim(p_descricao), ''), v_inc.descricao), p_impacto, p_urgencia, auth.uid(), auth.uid(),
          p_grupo_id, p_responsavel_id, coalesce(p_categoria_id, v_inc.categoria_id),
          coalesce(p_servico_id, v_inc.servico_id), p_sistemas_afetados, 'agente');
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  insert into public.problemas (id, origem_problema)
  values (v_id, case when p_incidentes is null then 'proativo' else 'reativo' end);
  if p_incidentes is not null then
    insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
    select distinct x, v_id, 'causado_por' from unnest(p_incidentes) x;
  end if;
  return (select jsonb_build_object('id', t.id, 'numero', t.numero, 'estado', t.estado, 'versao', t.versao)
            from public.tarefas t where t.id = v_id);
end;
$$;
revoke execute on function public.registrar_problema(text, text, text, text, bigint, bigint, bigint, text, uuid, bigint[], uuid)
  from public, anon;
grant execute on function public.registrar_problema(text, text, text, text, bigint, bigint, bigint, text, uuid, bigint[], uuid)
  to authenticated;

-- Análise (RF-P03). Parâmetro nulo mantém; texto vazio limpa.
create or replace function public.registrar_analise_problema(
  p_tarefa_id bigint, p_versao integer, p_causa_raiz text default null, p_metodo text default null,
  p_contorno text default null, p_solucao_definitiva text default null, p_justificativa_sem_mudanca text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  update public.problemas
     set causa_raiz = case when p_causa_raiz is null then causa_raiz else nullif(btrim(p_causa_raiz), '') end,
         metodo_analise = case when p_metodo is null then metodo_analise else nullif(p_metodo, '') end,
         solucao_contorno = case when p_contorno is null then solucao_contorno else nullif(btrim(p_contorno), '') end,
         solucao_definitiva = case when p_solucao_definitiva is null then solucao_definitiva
                                   else nullif(btrim(p_solucao_definitiva), '') end,
         justificativa_sem_mudanca = case when p_justificativa_sem_mudanca is null then justificativa_sem_mudanca
                                          else nullif(btrim(p_justificativa_sem_mudanca), '') end
   where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v.estado, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.registrar_analise_problema(bigint, integer, text, text, text, text, text, uuid) from public, anon;
grant execute on function public.registrar_analise_problema(bigint, integer, text, text, text, text, text, uuid) to authenticated;

-- Erro conhecido como vínculo (RF-P05, RN-207).
create or replace function public.vincular_erro_conhecido(
  p_tarefa_id bigint, p_versao integer, p_artigo_id bigint, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if privado.artigo_erro_conhecido(p_tarefa_id, p_artigo_id) is null then
    raise exception 'artigo não é o erro conhecido deste problema' using errcode = '22023';
  end if;
  update public.problemas set artigo_erro_conhecido_id = p_artigo_id where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v.estado, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.vincular_erro_conhecido(bigint, integer, bigint, uuid) from public, anon;
grant execute on function public.vincular_erro_conhecido(bigint, integer, bigint, uuid) to authenticated;

-- Sugestão de resolução no INC de outro grupo (RN-215): nota privada pelo
-- sistema, porque quem resolve o PRB não escreve no interno daquele INC.
create or replace function privado.sugerir_resolucao_incidente(p_incidente_id bigint, p_problema_id bigint) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.pode_atender_tarefa(p_problema_id)
     or not (p_incidente_id = any (privado.incidentes_do_problema(p_problema_id))) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  insert into public.notas_privadas (tarefa_id, autor_id, origem, corpo)
  values (p_incidente_id, null, 'sistema',
          'O problema ' || (select t.numero from public.tarefas t where t.id = p_problema_id)
          || ' foi resolvido. Avalie resolver este incidente.');
end;
$$;
revoke execute on function privado.sugerir_resolucao_incidente(bigint, bigint) from public, anon;
grant execute on function privado.sugerir_resolucao_incidente(bigint, bigint) to authenticated;

-- Situação do INC vinculado diante da resolução do PRB (RN-215): nulo
-- quando a pessoa pode resolvê-lo agora; senão o motivo.
create or replace function privado.motivo_incidente_pendente(p_incidente_id bigint) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when t.estado not in ('novo', 'em_atendimento', 'em_espera') then 'estado'
    when not privado.pode_atender_tarefa(t.id) then 'sem_permissao'
    when t.categoria_id is null then 'sem_categoria'
    when privado.filhas_abertas(t.id) > 0 then 'tarefas_abertas'
  end
    from public.tarefas t where t.id = p_incidente_id;
$$;
revoke execute on function privado.motivo_incidente_pendente(bigint) from public, anon;
grant execute on function privado.motivo_incidente_pendente(bigint) to authenticated;

-- Resolver o PRB e os INC escolhidos (RF-P07, RN-213, RN-215).
create or replace function public.resolver_problema(
  p_tarefa_id bigint, p_versao integer, p_solucao text, p_justificativa_sem_mudanca text default null,
  p_incidentes bigint[] default null, p_texto text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v           record;
  v_vinculados bigint[];
  v_i         bigint;
  v_motivo    text;
  v_versao    integer;
  v_resolvidos jsonb := '[]'::jsonb;
  v_pendentes  jsonb := '[]'::jsonb;
  v_texto     text := coalesce(nullif(btrim(p_texto), ''),
    'O problema que causava este incidente foi corrigido. Se ainda tiver dificuldade, clique em Não foi resolvido.');
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if char_length(v_texto) not between 20 and 5000 then
    raise exception 'texto da resolução dos incidentes inválido' using errcode = '22023';
  end if;
  update public.problemas
     set solucao_definitiva = coalesce(nullif(btrim(p_solucao), ''), solucao_definitiva),
         justificativa_sem_mudanca = coalesce(nullif(btrim(p_justificativa_sem_mudanca), ''), justificativa_sem_mudanca)
   where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  update public.tarefas set estado = 'resolvido', motivo_espera = null where id = p_tarefa_id;
  v_vinculados := privado.incidentes_do_problema(p_tarefa_id);
  foreach v_i in array coalesce(p_incidentes, v_vinculados) loop
    if not (v_i = any (v_vinculados)) then
      v_pendentes := v_pendentes || jsonb_build_object('id', v_i, 'motivo', 'nao_vinculado');
      continue;
    end if;
    v_motivo := privado.motivo_incidente_pendente(v_i);
    if v_motivo is null then
      begin
        select t.versao into v_versao from public.tarefas t where t.id = v_i;
        perform public.resolver_incidente(v_i, v_versao, 'resolvido_definitivo', v_texto, p_id_correlacao);
        v_resolvidos := v_resolvidos || to_jsonb(v_i);
      exception when others then
        v_pendentes := v_pendentes || jsonb_build_object('id', v_i, 'motivo', 'falhou');
      end;
    else
      if v_motivo = 'sem_permissao' then
        perform privado.sugerir_resolucao_incidente(v_i, p_tarefa_id);
      end if;
      if v_motivo <> 'estado' then
        v_pendentes := v_pendentes || jsonb_build_object('id', v_i, 'motivo', v_motivo);
      end if;
    end if;
  end loop;
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'resolvido', 'versao', p_versao + 1,
                            'resolvidos', v_resolvidos, 'pendentes', v_pendentes);
end;
$$;
revoke execute on function public.resolver_problema(bigint, integer, text, text, bigint[], text, uuid) from public, anon;
grant execute on function public.resolver_problema(bigint, integer, text, text, bigint[], text, uuid) to authenticated;

-- Fechar o PRB (RF-P08, RN-217).
create or replace function public.fechar_problema(
  p_tarefa_id bigint, p_versao integer, p_justificativa text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'problema' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if nullif(btrim(p_justificativa), '') is not null then
    update public.problemas set justificativa_fechamento = btrim(p_justificativa) where id = p_tarefa_id;
  end if;
  update public.tarefas set estado = 'fechado' where id = p_tarefa_id;
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'fechado', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.fechar_problema(bigint, integer, text, uuid) from public, anon;
grant execute on function public.fechar_problema(bigint, integer, text, uuid) to authenticated;

-- Sinais das guardas do PRB (RF-P26): só para quem lê o interno.
create or replace function public.contexto_de_problema(p_tarefa_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  p record;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or p_tarefa_id is null or not privado.pode_ler_interno(p_tarefa_id) then
    return null;
  end if;
  select x.* into t from public.tarefas x where x.id = p_tarefa_id and x.tipo = 'problema';
  if not found then
    return null;
  end if;
  select x.* into p from public.problemas x where x.id = p_tarefa_id;
  return jsonb_build_object(
    'id', t.id,
    'servico_preenchido', t.servico_id is not null,
    'causa_raiz_tamanho', char_length(coalesce(btrim(p.causa_raiz), '')),
    'contorno_preenchido', nullif(btrim(p.solucao_contorno), '') is not null,
    'solucao_definitiva_tamanho', char_length(coalesce(btrim(p.solucao_definitiva), '')),
    'justificativa_sem_mudanca', nullif(btrim(p.justificativa_sem_mudanca), '') is not null,
    'artigo_id', p.artigo_erro_conhecido_id,
    'artigo_estado', privado.artigo_erro_conhecido(t.id, p.artigo_erro_conhecido_id),
    'mudanca_resolveu', privado.mudanca_resolveu_problema(t.id),
    'ptask_abertas', privado.filhas_abertas(t.id),
    'dias_uteis_desde_resolucao', case when t.resolvido_em is not null then
        privado.dias_uteis_entre(privado.calendario_do_registro(t.id), t.resolvido_em, now()) end,
    'incidentes', coalesce((
        select jsonb_agg(jsonb_build_object('id', i.id, 'numero', i.numero, 'estado', i.estado,
                                            'motivo_pendente', privado.motivo_incidente_pendente(i.id)) order by i.id)
          from public.tarefas i where i.id = any (privado.incidentes_do_problema(t.id))), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.contexto_de_problema(bigint) from public, anon;
grant execute on function public.contexto_de_problema(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 4. RPCs da mudança
-- ---------------------------------------------------------------------
-- Registrar (RF-P09). Padrão: do modelo ativo, com planos, risco baixo e as
-- CTASK do modelo (RN-252).
create or replace function public.registrar_mudanca(
  p_variante text, p_titulo text, p_descricao text, p_grupo_id bigint, p_responsavel_id uuid default null,
  p_servico_id bigint default null, p_modelo_id bigint default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id     bigint;
  v_modelo record;
  v_ct     record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_variante not in ('padrao', 'normal', 'emergencial') then
    raise exception 'tipo de mudança inválido' using errcode = '22023';
  end if;
  if p_responsavel_id is not null and not privado.pessoa_no_grupo(p_grupo_id, p_responsavel_id) then
    raise exception 'responsável fora do grupo' using errcode = '22023';
  end if;
  select null::bigint as id, null::text as nome, null::text as descricao, null::bigint as servico_id,
         null::text as plano_implementacao, null::text as plano_teste, null::text as plano_reversao,
         null::integer as tempo_reversao_minutos
    into v_modelo;
  if p_variante = 'padrao' then
    select m.id, m.nome, m.descricao, m.servico_id, m.plano_implementacao, m.plano_teste, m.plano_reversao,
           m.tempo_reversao_minutos into v_modelo from public.modelos_mudanca m where m.id = p_modelo_id and m.situacao = 'ativo';
    if not found then
      raise exception 'modelo inativo' using errcode = '22023';
    end if;
  elsif p_modelo_id is not null then
    raise exception 'modelo só na mudança padrão' using errcode = '22023';
  end if;
  insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id, aberto_por_id, grupo_atribuido_id,
                              responsavel_id, servico_id, canal_abertura)
  values ('mudanca', 'rascunho', p_titulo, coalesce(nullif(btrim(p_descricao), ''), v_modelo.descricao), auth.uid(),
          auth.uid(), p_grupo_id, p_responsavel_id, coalesce(p_servico_id, v_modelo.servico_id), 'agente');
  v_id := currval(pg_get_serial_sequence('public.tarefas', 'id'));
  insert into public.mudancas (id, tipo_mudanca, modelo_id, plano_implementacao, plano_teste, plano_reversao,
                               tempo_reversao_minutos, justificativa)
  values (v_id, p_variante, v_modelo.id, v_modelo.plano_implementacao, v_modelo.plano_teste, v_modelo.plano_reversao,
          v_modelo.tempo_reversao_minutos,
          case when p_variante = 'padrao' then 'Mudança padrão do modelo ' || v_modelo.nome end);
  if p_variante = 'padrao' then
    for v_ct in select x.titulo, x.fase, x.grupo_id from public.tarefas_modelo_mudanca x
                 where x.modelo_id = v_modelo.id order by x.ordem, x.id loop
      perform public.criar_tarefa_filha(v_id, v_ct.titulo, null, v_ct.grupo_id, null, v_ct.fase, p_id_correlacao);
    end loop;
  end if;
  return (select jsonb_build_object('id', t.id, 'numero', t.numero, 'estado', t.estado, 'versao', t.versao)
            from public.tarefas t where t.id = v_id);
end;
$$;
revoke execute on function public.registrar_mudanca(text, text, text, bigint, uuid, bigint, bigint, uuid) from public, anon;
grant execute on function public.registrar_mudanca(text, text, text, bigint, uuid, bigint, bigint, uuid) to authenticated;

-- Editar (RF-P10). Só as chaves presentes em p_campos mudam; o gatilho de
-- 20261209100100 decide o que muda em qual estado.
create or replace function public.salvar_mudanca(
  p_tarefa_id bigint, p_versao integer, p_campos jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v       record;
  v_ini   timestamptz;
  v_fim   timestamptz;
  v_serv  bigint[];
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'mudanca' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'campos inválidos' using errcode = '22023';
  end if;
  begin
    v_ini := (p_campos ->> 'janela_inicio')::timestamptz;
    v_fim := (p_campos ->> 'janela_fim')::timestamptz;
    v_serv := case when p_campos ? 'servicos_afetados'
                   then (select coalesce(array_agg(x::bigint), '{}') from jsonb_array_elements_text(p_campos -> 'servicos_afetados') x)
              end;
  exception when others then
    raise exception 'campos inválidos' using errcode = '22023';
  end;
  update public.mudancas m
     set justificativa = case when p_campos ? 'justificativa' then nullif(btrim(p_campos ->> 'justificativa'), '') else m.justificativa end,
         plano_implementacao = case when p_campos ? 'plano_implementacao' then nullif(btrim(p_campos ->> 'plano_implementacao'), '') else m.plano_implementacao end,
         plano_teste = case when p_campos ? 'plano_teste' then nullif(btrim(p_campos ->> 'plano_teste'), '') else m.plano_teste end,
         plano_reversao = case when p_campos ? 'plano_reversao' then nullif(btrim(p_campos ->> 'plano_reversao'), '') else m.plano_reversao end,
         tempo_reversao_minutos = case when p_campos ? 'tempo_reversao_minutos' then (p_campos ->> 'tempo_reversao_minutos')::integer else m.tempo_reversao_minutos end,
         justificativa_sem_teste = case when p_campos ? 'justificativa_sem_teste' then nullif(btrim(p_campos ->> 'justificativa_sem_teste'), '') else m.justificativa_sem_teste end,
         justificativa_emergencia = case when p_campos ? 'justificativa_emergencia' then nullif(btrim(p_campos ->> 'justificativa_emergencia'), '') else m.justificativa_emergencia end,
         janela_inicio = case when p_campos ? 'janela_inicio' then v_ini else m.janela_inicio end,
         janela_fim = case when p_campos ? 'janela_fim' then v_fim else m.janela_fim end,
         respostas_risco = case when p_campos ? 'respostas_risco' then p_campos -> 'respostas_risco' else m.respostas_risco end
   where m.id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if v_serv is not null then
    if cardinality(v_serv) > 20 then
      raise exception 'até 20 serviços afetados' using errcode = '22023';
    end if;
    delete from public.servicos_mudanca sm where sm.mudanca_id = p_tarefa_id and not (sm.servico_id = any (v_serv));
    insert into public.servicos_mudanca (mudanca_id, servico_id)
    select p_tarefa_id, x from unnest(v_serv) x on conflict do nothing;
  end if;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v.estado, 'versao', p_versao + 1,
                            'conflitos', to_jsonb(privado.conflitos_mudanca(p_tarefa_id)));
end;
$$;
revoke execute on function public.salvar_mudanca(bigint, integer, jsonb, uuid) from public, anon;
grant execute on function public.salvar_mudanca(bigint, integer, jsonb, uuid) to authenticated;

-- Avançar a CHG (RF-P14 a RF-P21): grava as justificativas que vieram e
-- muda o estado; o gatilho confere as guardas e os efeitos vêm de
-- 20261209100200. A nota (devolução, motivo) vai como nota privada.
create or replace function public.avancar_mudanca(
  p_tarefa_id bigint, p_versao integer, p_para text, p_nota text default null,
  p_justificativa_conflito text default null, p_justificativa_fora_do_prazo text default null,
  p_justificativa_inicio text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo into v from public.tarefas t where t.id = p_tarefa_id for update;
  if not found or v.tipo <> 'mudanca' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if coalesce(p_justificativa_conflito, p_justificativa_fora_do_prazo, p_justificativa_inicio) is not null then
    update public.mudancas m
       set justificativa_conflito = coalesce(nullif(btrim(p_justificativa_conflito), ''), m.justificativa_conflito),
           justificativa_fora_do_prazo = coalesce(nullif(btrim(p_justificativa_fora_do_prazo), ''), m.justificativa_fora_do_prazo),
           justificativa_inicio = coalesce(nullif(btrim(p_justificativa_inicio), ''), m.justificativa_inicio)
     where m.id = p_tarefa_id;
  end if;
  update public.tarefas set estado = p_para where id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if nullif(btrim(p_nota), '') is not null then
    insert into public.notas_privadas (tarefa_id, corpo) values (p_tarefa_id, btrim(p_nota));
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', p_para, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.avancar_mudanca(bigint, integer, text, text, text, text, text, uuid) from public, anon;
grant execute on function public.avancar_mudanca(bigint, integer, text, text, text, text, text, uuid) to authenticated;

-- Reprogramar (RF-P17, RN-272).
create or replace function public.reprogramar_mudanca(
  p_tarefa_id bigint, p_versao integer, p_inicio timestamptz, p_fim timestamptz,
  p_justificativa_conflito text default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v record;
  v_estado text;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  select t.versao, t.tipo, t.estado, m.tipo_mudanca into v
    from public.tarefas t join public.mudancas m on m.id = t.id where t.id = p_tarefa_id for update of t;
  if not found or v.tipo <> 'mudanca' then
    raise exception 'registro não encontrado' using errcode = 'P0002';
  end if;
  if v.versao <> p_versao then
    raise exception 'versão desatualizada' using errcode = '40001';
  end if;
  if v.estado <> 'agendada' then
    raise exception 'só a mudança agendada se reprograma' using errcode = '23514';
  end if;
  update public.mudancas m
     set janela_inicio = p_inicio, janela_fim = p_fim,
         justificativa_conflito = coalesce(nullif(btrim(p_justificativa_conflito), ''), m.justificativa_conflito)
   where m.id = p_tarefa_id;
  if not found then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if v.tipo_mudanca = 'padrao' then
    perform privado.tocar_registro(p_tarefa_id);
    v_estado := 'agendada';
  else
    update public.tarefas set estado = 'aguardando_aprovacao' where id = p_tarefa_id;
    v_estado := 'aguardando_aprovacao';
  end if;
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.reprogramar_mudanca(bigint, integer, timestamptz, timestamptz, text, uuid) from public, anon;
grant execute on function public.reprogramar_mudanca(bigint, integer, timestamptz, timestamptz, text, uuid) to authenticated;

-- Elevar o risco (RF-P11, RN-259): gestor, em avaliação, só para cima.
create or replace function public.elevar_risco_mudanca(
  p_tarefa_id bigint, p_versao integer, p_risco text, p_justificativa text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
  v_risco  text;
begin
  perform privado.exigir_sessao_ativa();
  perform privado.marcar_correlacao(p_id_correlacao);
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  v_estado := privado.travar_registro(p_tarefa_id, 'mudanca', p_versao);
  select m.risco into v_risco from public.mudancas m where m.id = p_tarefa_id;
  if v_estado <> 'avaliacao' then
    raise exception 'o risco só se eleva na avaliação' using errcode = '23514';
  end if;
  if privado.ordem_risco(p_risco) <= privado.ordem_risco(v_risco)
     or char_length(coalesce(btrim(p_justificativa), '')) not between 10 and 500 then
    raise exception 'risco só sobe, com justificativa' using errcode = '22023';
  end if;
  update public.mudancas set risco_elevado = p_risco, justificativa_risco = btrim(p_justificativa) where id = p_tarefa_id;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1, 'risco', p_risco);
end;
$$;
revoke execute on function public.elevar_risco_mudanca(bigint, integer, text, text, uuid) from public, anon;
grant execute on function public.elevar_risco_mudanca(bigint, integer, text, text, uuid) to authenticated;

-- Converter a padrão em normal (RF-P18, RN-253): só no rascunho.
create or replace function public.converter_em_normal(p_tarefa_id bigint, p_versao integer, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
begin
  perform privado.exigir_sessao_ativa();
  perform privado.marcar_correlacao(p_id_correlacao);
  v_estado := privado.travar_registro(p_tarefa_id, 'mudanca', p_versao);
  if v_estado <> 'rascunho' or privado.variante_mudanca(p_tarefa_id) <> 'padrao' then
    raise exception 'só a padrão em rascunho vira normal' using errcode = '23514';
  end if;
  update public.mudancas set tipo_mudanca = 'normal' where id = p_tarefa_id;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1, 'variante', 'normal');
end;
$$;
revoke execute on function public.converter_em_normal(bigint, integer, uuid) from public, anon;
grant execute on function public.converter_em_normal(bigint, integer, uuid) to authenticated;

-- Exceção ao congelamento (RF-P13, RN-264): gestor, só a normal, antes de agendar.
create or replace function public.conceder_excecao_congelamento(
  p_tarefa_id bigint, p_versao integer, p_justificativa text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid;
  v_estado text;
begin
  v_uid := privado.exigir_sessao_ativa();
  perform privado.marcar_correlacao(p_id_correlacao);
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  v_estado := privado.travar_registro(p_tarefa_id, 'mudanca', p_versao);
  if privado.variante_mudanca(p_tarefa_id) <> 'normal' or v_estado not in ('rascunho', 'avaliacao', 'aguardando_aprovacao') then
    raise exception 'exceção só para a normal antes de agendar' using errcode = '23514';
  end if;
  if char_length(coalesce(btrim(p_justificativa), '')) not between 10 and 1000 then
    raise exception 'justificativa de 10 a 1000 caracteres' using errcode = '22023';
  end if;
  update public.mudancas set excecao_congelamento = btrim(p_justificativa), excecao_congelamento_por_id = v_uid
   where id = p_tarefa_id;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.conceder_excecao_congelamento(bigint, integer, text, uuid) from public, anon;
grant execute on function public.conceder_excecao_congelamento(bigint, integer, text, uuid) to authenticated;

-- Reverter (RF-P20, RN-283): cancela as CTASK de implementação e teste
-- abertas, grava resultado revertida e o motivo, vai a em_revisao.
create or replace function public.reverter_mudanca(
  p_tarefa_id bigint, p_versao integer, p_motivo text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
begin
  perform privado.exigir_sessao_ativa();
  perform privado.marcar_correlacao(p_id_correlacao);
  v_estado := privado.travar_registro(p_tarefa_id, 'mudanca', p_versao);
  if not privado.responsavel_ou_gestor(p_tarefa_id) then
    raise exception 'só o responsável ou o gestor de mudanças' using errcode = '42501';
  end if;
  if v_estado <> 'em_implementacao' then
    raise exception 'só a mudança em implementação se reverte' using errcode = '23514';
  end if;
  if char_length(coalesce(btrim(p_motivo), '')) not between 10 and 1000 then
    raise exception 'motivo de 10 a 1000 caracteres' using errcode = '22023';
  end if;
  update public.tarefas f
     set estado = 'cancelada', motivo_espera = null, observacao_cancelamento = 'Mudança revertida'
   where f.pai_id = p_tarefa_id and not privado.estado_terminal(f.tipo, f.estado)
     and exists (select 1 from public.tarefas_mudanca tm where tm.id = f.id and tm.fase in ('implementacao', 'teste'));
  update public.mudancas set resultado = 'revertida', motivo_reversao = btrim(p_motivo) where id = p_tarefa_id;
  update public.tarefas set estado = 'em_revisao' where id = p_tarefa_id;
  insert into public.notas_privadas (tarefa_id, corpo) values (p_tarefa_id, 'Mudança revertida: ' || btrim(p_motivo));
  return jsonb_build_object('id', p_tarefa_id, 'estado', 'em_revisao', 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.reverter_mudanca(bigint, integer, text, uuid) from public, anon;
grant execute on function public.reverter_mudanca(bigint, integer, text, uuid) to authenticated;

-- Resultado (RF-P21, RN-278).
create or replace function public.registrar_resultado_mudanca(
  p_tarefa_id bigint, p_versao integer, p_resultado text, p_licoes text default null,
  p_inicio_real timestamptz default null, p_fim_real timestamptz default null, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
begin
  perform privado.exigir_sessao_ativa();
  perform privado.marcar_correlacao(p_id_correlacao);
  v_estado := privado.travar_registro(p_tarefa_id, 'mudanca', p_versao);
  if not privado.responsavel_ou_gestor(p_tarefa_id) then
    raise exception 'só o responsável ou o gestor de mudanças' using errcode = '42501';
  end if;
  if v_estado <> 'em_revisao' then
    raise exception 'resultado só em revisão' using errcode = '23514';
  end if;
  if p_resultado not in ('sucesso', 'sucesso_com_ressalvas', 'falha', 'revertida')
     or (p_resultado <> 'sucesso' and char_length(coalesce(btrim(p_licoes), '')) not between 30 and 5000)
     or char_length(coalesce(btrim(p_licoes), '')) > 5000
     or (p_inicio_real is not null and p_fim_real is not null and p_fim_real < p_inicio_real) then
    raise exception 'resultado inválido' using errcode = '22023';
  end if;
  update public.mudancas
     set resultado = p_resultado, licoes = nullif(btrim(p_licoes), ''),
         inicio_real = coalesce(p_inicio_real, inicio_real), fim_real = coalesce(p_fim_real, fim_real)
   where id = p_tarefa_id;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1, 'resultado', p_resultado);
end;
$$;
revoke execute on function public.registrar_resultado_mudanca(bigint, integer, text, text, timestamptz, timestamptz, uuid)
  from public, anon;
grant execute on function public.registrar_resultado_mudanca(bigint, integer, text, text, timestamptz, timestamptz, uuid)
  to authenticated;

-- Revisão pós-implementação da emergencial (RF-P21, RN-269): só o gestor.
create or replace function public.registrar_revisao_pos_implementacao(
  p_tarefa_id bigint, p_versao integer, p_texto text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid;
  v_estado text;
begin
  v_uid := privado.exigir_sessao_ativa();
  perform privado.marcar_correlacao(p_id_correlacao);
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  v_estado := privado.travar_registro(p_tarefa_id, 'mudanca', p_versao);
  if v_estado <> 'em_revisao' or privado.variante_mudanca(p_tarefa_id) <> 'emergencial' then
    raise exception 'revisão só da emergencial em revisão' using errcode = '23514';
  end if;
  if char_length(coalesce(btrim(p_texto), '')) not between 30 and 5000 then
    raise exception 'revisão de 30 a 5000 caracteres' using errcode = '22023';
  end if;
  update public.mudancas set revisao_pos_implementacao = btrim(p_texto), revisado_por_id = v_uid, revisado_em = now()
   where id = p_tarefa_id;
  perform privado.tocar_registro(p_tarefa_id);
  return jsonb_build_object('id', p_tarefa_id, 'estado', v_estado, 'versao', p_versao + 1);
end;
$$;
revoke execute on function public.registrar_revisao_pos_implementacao(bigint, integer, text, uuid) from public, anon;
grant execute on function public.registrar_revisao_pos_implementacao(bigint, integer, text, uuid) to authenticated;

-- Congelamento (RF-P13): gestor de mudanças ou administrador.
create or replace function public.criar_congelamento(
  p_nome text, p_inicio timestamptz, p_fim timestamptz, p_servicos bigint[], p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_id  bigint;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not (privado.tem_papel('gestor_de_mudancas') or privado.tem_papel('administrador')) then
    raise exception 'só o gestor de mudanças ou o administrador' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null or p_fim <= p_inicio or cardinality(coalesce(p_servicos, '{}')) > 50 then
    raise exception 'congelamento inválido' using errcode = '22023';
  end if;
  insert into public.congelamentos_mudanca (nome, inicio, fim, todos_servicos, motivo, criado_por_id)
  values (btrim(p_nome), p_inicio, p_fim, coalesce(cardinality(p_servicos), 0) = 0, btrim(p_motivo), v_uid)
  returning id into v_id;
  insert into public.servicos_congelamento (congelamento_id, servico_id)
  select distinct v_id, x from unnest(coalesce(p_servicos, '{}')) x;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke execute on function public.criar_congelamento(text, timestamptz, timestamptz, bigint[], text) from public, anon;
grant execute on function public.criar_congelamento(text, timestamptz, timestamptz, bigint[], text) to authenticated;

-- Modelo de mudança padrão (RF-P23): criar ou alterar, com as CTASK.
create or replace function public.salvar_modelo_mudanca(p_id bigint, p_dados jsonb, p_tarefas jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint := p_id;
begin
  perform privado.exigir_sessao_ativa();
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  if p_dados is null or jsonb_typeof(p_dados) <> 'object'
     or (p_tarefas is not null and jsonb_typeof(p_tarefas) <> 'array') then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  begin
    if v_id is null then
      insert into public.modelos_mudanca (nome, descricao, servico_id, grupo_id, plano_implementacao, plano_teste,
                                          plano_reversao, tempo_reversao_minutos, janela_maxima_minutos)
      values (btrim(p_dados ->> 'nome'), p_dados ->> 'descricao', (p_dados ->> 'servico_id')::bigint,
              (p_dados ->> 'grupo_id')::bigint, p_dados ->> 'plano_implementacao', p_dados ->> 'plano_teste',
              p_dados ->> 'plano_reversao', (p_dados ->> 'tempo_reversao_minutos')::integer,
              (p_dados ->> 'janela_maxima_minutos')::integer)
      returning id into v_id;
    else
      update public.modelos_mudanca m
         set nome = coalesce(btrim(p_dados ->> 'nome'), m.nome),
             descricao = coalesce(p_dados ->> 'descricao', m.descricao),
             servico_id = coalesce((p_dados ->> 'servico_id')::bigint, m.servico_id),
             grupo_id = coalesce((p_dados ->> 'grupo_id')::bigint, m.grupo_id),
             plano_implementacao = coalesce(p_dados ->> 'plano_implementacao', m.plano_implementacao),
             plano_teste = coalesce(p_dados ->> 'plano_teste', m.plano_teste),
             plano_reversao = coalesce(p_dados ->> 'plano_reversao', m.plano_reversao),
             tempo_reversao_minutos = coalesce((p_dados ->> 'tempo_reversao_minutos')::integer, m.tempo_reversao_minutos),
             janela_maxima_minutos = coalesce((p_dados ->> 'janela_maxima_minutos')::integer, m.janela_maxima_minutos),
             atualizado_em = now()
       where m.id = v_id;
      if not found then
        raise exception 'modelo não encontrado' using errcode = 'P0002';
      end if;
    end if;
    if p_tarefas is not null then
      if jsonb_array_length(p_tarefas) > 50 then
        raise exception 'até 50 tarefas' using errcode = '22023';
      end if;
      delete from public.tarefas_modelo_mudanca where modelo_id = v_id;
      insert into public.tarefas_modelo_mudanca (modelo_id, ordem, titulo, fase, grupo_id)
      select v_id, ordinality::smallint, btrim(x ->> 'titulo'), x ->> 'fase', (x ->> 'grupo_id')::bigint
        from jsonb_array_elements(p_tarefas) with ordinality as e (x, ordinality);
    end if;
  exception
    when sqlstate 'P0002' then raise;
    when check_violation or not_null_violation or foreign_key_violation or unique_violation
         or invalid_text_representation or numeric_value_out_of_range then
      raise exception 'dados do modelo inválidos' using errcode = '22023';
  end;
  return jsonb_build_object('id', v_id);
end;
$$;
revoke execute on function public.salvar_modelo_mudanca(bigint, jsonb, jsonb) from public, anon;
grant execute on function public.salvar_modelo_mudanca(bigint, jsonb, jsonb) to authenticated;

-- Situação do modelo (RF-P23, RN-252, RN-254): ativar é a pré-aprovação;
-- reativar o suspenso exige justificativa.
create or replace function public.definir_situacao_modelo(p_id bigint, p_situacao text, p_justificativa text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid;
  v_atual text;
begin
  v_uid := privado.exigir_sessao_ativa();
  if not privado.tem_papel('gestor_de_mudancas') then
    raise exception 'só o gestor de mudanças' using errcode = '42501';
  end if;
  select m.situacao into v_atual from public.modelos_mudanca m where m.id = p_id for update;
  if not found then
    raise exception 'modelo não encontrado' using errcode = 'P0002';
  end if;
  if p_situacao not in ('ativo', 'suspenso', 'inativo')
     or (v_atual = 'suspenso' and p_situacao = 'ativo'
         and char_length(coalesce(btrim(p_justificativa), '')) not between 10 and 500) then
    raise exception 'situação inválida' using errcode = '22023';
  end if;
  update public.modelos_mudanca
     set situacao = p_situacao, justificativa_situacao = nullif(btrim(p_justificativa), ''), atualizado_em = now(),
         ativado_por_id = case when p_situacao = 'ativo' then v_uid else ativado_por_id end,
         ativado_em = case when p_situacao = 'ativo' then now() else ativado_em end
   where id = p_id;
  return jsonb_build_object('id', p_id, 'situacao', p_situacao);
end;
$$;
revoke execute on function public.definir_situacao_modelo(bigint, text, text) from public, anon;
grant execute on function public.definir_situacao_modelo(bigint, text, text) to authenticated;

-- Conflitos da CHG (RF-P12), para quem lê o interno dela.
create or replace function public.conflitos_da_mudanca(p_tarefa_id bigint) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
                   or not privado.pode_ler_interno(p_tarefa_id) then null
    else coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'estado', t.estado,
                                          'janela_inicio', m.janela_inicio, 'janela_fim', m.janela_fim) order by m.janela_inicio, t.id)
        from public.tarefas t join public.mudancas m on m.id = t.id
       where t.id = any (privado.conflitos_mudanca(p_tarefa_id))), '[]'::jsonb) end;
$$;
revoke execute on function public.conflitos_da_mudanca(bigint) from public, anon;
grant execute on function public.conflitos_da_mudanca(bigint) to authenticated;

-- Calendário (RF-P25, RN-261): só para quem atende; CHG que a pessoa vê.
create or replace function public.calendario_mudancas(p_de timestamptz, p_ate timestamptz) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then
    return null;
  end if;
  if p_de is null or p_ate is null or p_ate <= p_de or p_ate - p_de > interval '92 days' then
    raise exception 'intervalo de até 92 dias' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'mudancas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'numero', t.numero, 'titulo', t.titulo, 'estado', t.estado, 'variante', m.tipo_mudanca,
               'risco', m.risco, 'janela_inicio', m.janela_inicio, 'janela_fim', m.janela_fim,
               'servicos', to_jsonb(privado.servicos_da_mudanca(t.id)),
               'conflito', cardinality(privado.conflitos_mudanca(t.id)) > 0,
               'congelamento', privado.congelamento_da_mudanca(t.id) is not null,
               'excecao_congelamento', m.excecao_congelamento is not null) order by m.janela_inicio, t.id)
        from public.tarefas t join public.mudancas m on m.id = t.id
       where t.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao', 'em_revisao')
         and privado.janelas_sobrepoem(m.janela_inicio, m.janela_fim, p_de, p_ate)
         and privado.pode_ver_tarefa(t.id)), '[]'::jsonb),
    'congelamentos', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'inicio', c.inicio, 'fim', c.fim,
                                          'todos_servicos', c.todos_servicos) order by c.inicio, c.id)
        from public.congelamentos_mudanca c
       where privado.janelas_sobrepoem(c.inicio, c.fim, p_de, p_ate)), '[]'::jsonb));
end;
$$;
revoke execute on function public.calendario_mudancas(timestamptz, timestamptz) from public, anon;
grant execute on function public.calendario_mudancas(timestamptz, timestamptz) to authenticated;

-- Sinais das guardas da CHG (RF-P26): só para quem lê o interno.
create or replace function public.contexto_de_mudanca(p_tarefa_id bigint) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
  m record;
  c record;
  v_conjunto smallint;
  v_modelo record;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or p_tarefa_id is null or not privado.pode_ler_interno(p_tarefa_id) then
    return null;
  end if;
  select x.* into t from public.tarefas x where x.id = p_tarefa_id and x.tipo = 'mudanca';
  if not found then
    return null;
  end if;
  select x.* into m from public.mudancas x where x.id = p_tarefa_id;
  select x.nome, x.inicio, x.fim into c from public.congelamentos_mudanca x where x.id = privado.congelamento_da_mudanca(t.id);
  select max(a.conjunto) into v_conjunto from public.aprovacoes a where a.tarefa_id = t.id;
  select x.situacao, x.janela_maxima_minutos into v_modelo from public.modelos_mudanca x where x.id = m.modelo_id;
  return jsonb_build_object(
    'id', t.id,
    'variante', m.tipo_mudanca,
    'risco', m.risco,
    'pontuacao_risco', m.pontuacao_risco,
    'risco_elevado', m.risco_elevado,
    'campos_faltando', to_jsonb(privado.campos_faltando_mudanca(t.id)),
    'janela_inicio', m.janela_inicio,
    'janela_fim', m.janela_fim,
    'janela_aprovada', m.janela_aprovada_inicio is not distinct from m.janela_inicio
                       and m.janela_aprovada_fim is not distinct from m.janela_fim and m.janela_aprovada_inicio is not null,
    'modelo_situacao', v_modelo.situacao,
    'modelo_janela_maxima_minutos', v_modelo.janela_maxima_minutos,
    'conflitos', to_jsonb(privado.conflitos_mudanca(t.id)),
    'justificativa_conflito', nullif(btrim(m.justificativa_conflito), '') is not null,
    'congelamento', case when c.nome is null then null
                         else jsonb_build_object('nome', c.nome, 'inicio', c.inicio, 'fim', c.fim) end,
    'excecao_congelamento', m.excecao_congelamento is not null,
    'dias_uteis_ate_janela', case when m.janela_inicio is not null then
        privado.dias_uteis_entre(privado.calendario_do_registro(t.id), now(), m.janela_inicio) end,
    'justificativa_fora_do_prazo', nullif(btrim(m.justificativa_fora_do_prazo), '') is not null,
    'ctask_planejamento_abertas', privado.ctask_abertas(t.id, array['planejamento']),
    'ctask_implementacao_abertas', privado.ctask_abertas(t.id, array['implementacao', 'teste']),
    'ctask_abertas', privado.ctask_abertas(t.id, null),
    'aprovacoes_pendentes', (select count(*) from public.aprovacoes a
                              where a.tarefa_id = t.id and a.conjunto = v_conjunto and a.estado = 'pendente'),
    'aprovacao_concluida', privado.aprovacao_mudanca_concluida(t.id),
    'resultado', m.resultado,
    'licoes_tamanho', char_length(coalesce(btrim(m.licoes), '')),
    'revisao_preenchida', m.revisao_pos_implementacao is not null,
    'incidentes_causados', (select count(*) from public.vinculos_tarefas v join public.tarefas i on i.id = v.origem_id
                             where v.destino_id = t.id and v.tipo = 'causado_por' and i.tipo = 'incidente')
  );
end;
$$;
revoke execute on function public.contexto_de_mudanca(bigint) from public, anon;
grant execute on function public.contexto_de_mudanca(bigint) to authenticated;
