-- ---------------------------------------------------------------------
-- 20261211100000_cria_estrutura_e_pedidos_de_conta.sql
-- Spec 0011: estrutura organizacional, pedidos de conta para o Auth e as
-- guardas de pessoas, papéis e grupos que leem dados e valem para o dono.
--
--   1. Regras com porta TypeScript (lib/dominio/administracao/), provadas
--      pelas fixtures de tests/fixtures/administracao-casos.json:
--      privado.papeis_combinam, privado.gestor_cria_ciclo e
--      privado.hierarquia_de_grupo_valida.
--   2. Tabelas novas, cada uma com RLS, as restritivas _mfa e _demo_isolado
--      e as políticas no mesmo arquivo: departamentos, localizacoes,
--      convites_usuario e pendencias_contas. A sessão só lê; a escrita é
--      das RPCs de 20261211100100 e da etapa `contas` do tique.
--   3. Colunas novas em perfis: departamento_id, localizacao_id e
--      sessoes_encerradas_em (o corte de RF-349, lido por
--      privado.usuario_ativo em 20261211100200).
--   4. Gatilhos de guarda (RF-U20): gestor sem ciclo, nunca sem
--      administrador ativo, hierarquia de um nível, finalidade do grupo em
--      uso, gestor de departamento ativo e grupo inativo sem registro novo.
--      A combinação de papéis (auditor sem papel de escrita) fica nas RPCs e
--      na restrição do convite, não em gatilho: o dono grava o pior caso
--      de propósito no ensaio (REV-029, perfil do lote com todos os papéis).
--   5. instalacao.convites_ativos passa a nascer desligado (RF-322, D-004);
--      a linha que já existir não muda.
--
-- SQLSTATE: 23514 regra do banco; 22023 entrada inválida.
-- R10: só objetos e colunas novos (anuláveis) e o padrão de uma coluna.
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Regras com porta TypeScript
-- ---------------------------------------------------------------------
-- RN-516: o auditor é só leitura e não combina com papel de escrita.
create or replace function privado.papeis_combinam(p_papeis text[]) returns boolean
language sql immutable set search_path = ''
as $$
  select not ('auditor' = any (coalesce(p_papeis, '{}'))
              and coalesce(p_papeis, '{}') && array['agente', 'coordenador', 'gestor_de_mudancas', 'administrador']::text[]);
$$;

-- RF-324: a pessoa não pode aparecer na cadeia de gestores do novo gestor
-- (o próprio gestor é o primeiro elo).
create or replace function privado.gestor_cria_ciclo(p_pessoa uuid, p_cadeia uuid[]) returns boolean
language sql immutable set search_path = ''
as $$
  select p_pessoa is not null and p_pessoa = any (coalesce(p_cadeia, '{}'));
$$;

-- RN-523, P-017: um nível. Com pai: o pai não tem pai, está ativo e o
-- grupo não é pai de ninguém.
create or replace function privado.hierarquia_de_grupo_valida(
  p_tem_pai boolean, p_pai_tem_pai boolean, p_pai_ativo boolean, p_tem_filhos boolean) returns boolean
language sql immutable set search_path = ''
as $$
  select not coalesce(p_tem_pai, false)
      or (not coalesce(p_pai_tem_pai, false) and coalesce(p_pai_ativo, false) and not coalesce(p_tem_filhos, false));
$$;

revoke execute on function privado.papeis_combinam(text[]), privado.gestor_cria_ciclo(uuid, uuid[]),
  privado.hierarquia_de_grupo_valida(boolean, boolean, boolean, boolean) from public, anon;
grant execute on function privado.papeis_combinam(text[]), privado.gestor_cria_ciclo(uuid, uuid[]),
  privado.hierarquia_de_grupo_valida(boolean, boolean, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Estrutura organizacional (RF-324)
-- ---------------------------------------------------------------------
create table if not exists public.departamentos (
  id            bigint      generated always as identity primary key,
  nome          text        not null check (char_length(nome) between 1 and 120),
  -- TELA-241: gestor do departamento, informativo (a aprovação usa o do usuário, RN-402).
  gestor_id     uuid        references public.perfis (id) on delete set null,
  ativo         boolean     not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.departamentos enable row level security;
create unique index if not exists uq_departamentos_nome on public.departamentos (lower(nome));
create index if not exists idx_departamentos_gestor on public.departamentos (gestor_id);
create or replace trigger trg_departamentos_atualizado_em before update on public.departamentos
  for each row execute function privado.definir_atualizado_em();

create table if not exists public.localizacoes (
  id            bigint      generated always as identity primary key,
  nome          text        not null check (char_length(nome) between 1 and 120),
  ativo         boolean     not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.localizacoes enable row level security;
create unique index if not exists uq_localizacoes_nome on public.localizacoes (lower(nome));
create or replace trigger trg_localizacoes_atualizado_em before update on public.localizacoes
  for each row execute function privado.definir_atualizado_em();

-- As colunas de texto (departamento, localidade) continuam: quem já as lê
-- não quebra (R10); a RPC grava nelas o nome do cadastro.
alter table public.perfis add column if not exists departamento_id bigint references public.departamentos (id) on delete set null;
alter table public.perfis add column if not exists localizacao_id bigint references public.localizacoes (id) on delete set null;
-- RF-349: sessões autenticadas antes deste instante não valem (20261211100200).
alter table public.perfis add column if not exists sessoes_encerradas_em timestamptz;
create index if not exists idx_perfis_departamento on public.perfis (departamento_id) where departamento_id is not null;
create index if not exists idx_perfis_localizacao on public.perfis (localizacao_id) where localizacao_id is not null;

-- ---------------------------------------------------------------------
-- 3. Pedidos de conta para o Auth (RF-321, RF-322, RF-349)
-- ---------------------------------------------------------------------
-- Pedido de conta: o Auth Admin cria a conta pela etapa `contas` do tique
-- (ADR 0025, item 3); só então o perfil nasce (perfis.id referencia
-- auth.users). `grupos` é [{"grupo_id": n, "coordenador": bool}].
create table if not exists public.convites_usuario (
  id              bigint      generated always as identity primary key,
  email           text        not null check (char_length(email) between 3 and 254),
  nome            text        not null check (char_length(nome) between 1 and 120),
  telefone        text        check (char_length(telefone) <= 30),
  cargo           text        check (char_length(cargo) <= 120),
  departamento_id bigint      references public.departamentos (id) on delete set null,
  localizacao_id  bigint      references public.localizacoes (id) on delete set null,
  gestor_id       uuid        references public.perfis (id) on delete set null,
  fuso            text        check (char_length(fuso) <= 60),
  vip             boolean     not null default false,
  papeis          text[]      not null default '{}',
  grupos          jsonb       not null default '[]'::jsonb check (jsonb_typeof(grupos) = 'array'),
  -- convite: e-mail de convite; cadastro: conta criada e link de definição de senha (RF-322).
  modo            text        not null check (modo in ('convite', 'cadastro')),
  estado          text        not null default 'pendente' check (estado in ('pendente', 'enviado', 'cancelado', 'falhou')),
  tentativas      smallint    not null default 0 check (tentativas >= 0),
  reservado_ate   timestamptz,
  ultimo_erro     text        check (char_length(ultimo_erro) <= 40),
  usuario_id      uuid        references public.perfis (id) on delete set null,
  criado_por      uuid        references public.perfis (id) on delete set null,
  criado_em       timestamptz not null default now(),
  enviado_em      timestamptz,
  atualizado_em   timestamptz not null default now(),
  constraint ck_convites_usuario_papeis check (papeis <@ array['agente', 'coordenador', 'gestor_de_mudancas',
                                                               'administrador', 'auditor']::text[]),
  constraint ck_convites_usuario_combinam check (privado.papeis_combinam(papeis))
);
alter table public.convites_usuario enable row level security;
create unique index if not exists uq_convites_usuario_email_aberto on public.convites_usuario (lower(email))
  where estado in ('pendente', 'enviado', 'falhou');
create index if not exists idx_convites_usuario_fila on public.convites_usuario (criado_em) where estado = 'pendente';
create index if not exists idx_convites_usuario_usuario on public.convites_usuario (usuario_id);
create or replace trigger trg_convites_usuario_atualizado_em before update on public.convites_usuario
  for each row execute function privado.definir_atualizado_em();

-- Banir e desbanir no Auth (RN-511): a ordem do id é a ordem de entrega.
create table if not exists public.pendencias_contas (
  id            bigint      generated always as identity primary key,
  tipo          text        not null check (tipo in ('banir', 'desbanir')),
  usuario_id    uuid        not null references public.perfis (id) on delete cascade,
  estado        text        not null default 'pendente' check (estado in ('pendente', 'concluida', 'falhou')),
  tentativas    smallint    not null default 0 check (tentativas >= 0),
  reservado_ate timestamptz,
  ultimo_erro   text        check (char_length(ultimo_erro) <= 40),
  criado_em     timestamptz not null default now(),
  concluido_em  timestamptz
);
alter table public.pendencias_contas enable row level security;
create index if not exists idx_pendencias_contas_fila on public.pendencias_contas (id) where estado = 'pendente';
create index if not exists idx_pendencias_contas_usuario on public.pendencias_contas (usuario_id);

-- RF-322, D-004: convites desligados de fábrica. Só o padrão da coluna.
alter table public.instalacao alter column convites_ativos set default false;

-- ---------------------------------------------------------------------
-- 4. Guardas (RF-U20)
-- ---------------------------------------------------------------------
-- Cadeia de gestores a partir de uma pessoa (ela inclusive), até 200 elos.
create or replace function privado.cadeia_de_gestores(p_inicio uuid) returns uuid[]
language sql stable security definer set search_path = ''
as $$
  with recursive c (id, n) as (
    select p_inicio, 1 where p_inicio is not null
    union all
    select p.gestor_id, c.n + 1 from c join public.perfis p on p.id = c.id
     where p.gestor_id is not null and c.n < 200
  )
  select coalesce(array_agg(id order by n), '{}') from c;
$$;
revoke execute on function privado.cadeia_de_gestores(uuid) from public, anon, authenticated;

-- Gestor: ativo, não a própria pessoa e sem ciclo (RF-324). Só quando muda.
create or replace function privado.conferir_gestor_do_perfil() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.gestor_id is null or (tg_op = 'UPDATE' and new.gestor_id is not distinct from old.gestor_id) then
    return new;
  end if;
  if not exists (select 1 from public.perfis g where g.id = new.gestor_id and g.ativo and g.anonimizado_em is null) then
    raise exception 'gestor inativo' using errcode = '23514';
  end if;
  if privado.gestor_cria_ciclo(new.id, privado.cadeia_de_gestores(new.gestor_id)) then
    raise exception 'ciclo de gestores' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_gestor_do_perfil() from public, anon, authenticated;
drop trigger if exists trg_perfis_conferir_gestor on public.perfis;
create trigger trg_perfis_conferir_gestor before insert or update of gestor_id on public.perfis
  for each row execute function privado.conferir_gestor_do_perfil();

-- Administradores ativos que restam (RN-517). Perfil do lote em instalação
-- mista não exerce o papel (REV-029) e não conta.
create or replace function privado.administradores_ativos() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
    from public.papeis_usuario pu
    join public.perfis p on p.id = pu.usuario_id
   where pu.papel = 'administrador' and p.ativo and p.anonimizado_em is null
     and (p.lote_demo_id is null or coalesce((select i.demo_dedicada from public.instalacao i limit 1), false));
$$;
revoke execute on function privado.administradores_ativos() from public, anon, authenticated;

-- Nunca sem administrador ativo: só quando a mudança tira um administrador
-- que estava valendo e não sobra nenhum (revogar, desativar, anonimizar).
create or replace function privado.conferir_ultimo_administrador() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_tirou boolean;
begin
  if tg_table_name = 'papeis_usuario' then
    v_tirou := old.papel = 'administrador'
      and (tg_op = 'DELETE' or new.papel <> 'administrador' or new.usuario_id <> old.usuario_id)
      -- Remoção do perfil (lote de demonstração) leva os papéis em cascata: não é revogação.
      and exists (select 1 from public.perfis p where p.id = old.usuario_id);
  else
    v_tirou := old.ativo and old.anonimizado_em is null
      and (not new.ativo or new.anonimizado_em is not null)
      and exists (select 1 from public.papeis_usuario pu where pu.usuario_id = old.id and pu.papel = 'administrador');
  end if;
  if v_tirou and privado.administradores_ativos() = 0 then
    raise exception 'último administrador ativo' using errcode = '23514';
  end if;
  return null;
end;
$$;
revoke execute on function privado.conferir_ultimo_administrador() from public, anon, authenticated;
drop trigger if exists trg_papeis_usuario_ultimo_administrador on public.papeis_usuario;
create trigger trg_papeis_usuario_ultimo_administrador after update or delete on public.papeis_usuario
  for each row execute function privado.conferir_ultimo_administrador();
drop trigger if exists trg_perfis_ultimo_administrador on public.perfis;
create trigger trg_perfis_ultimo_administrador after update of ativo, anonimizado_em on public.perfis
  for each row execute function privado.conferir_ultimo_administrador();

-- Grupo: um nível (RN-523), "visível ao pai" só com pai, finalidade
-- imutável depois do primeiro registro ou aprovação (painel 3.2).
create or replace function privado.conferir_grupo() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_pai public.grupos;
begin
  -- Sem pai não há a quem ser visível (também quando o FK zera o pai).
  if new.pai_id is null then
    new.visivel_para_grupo_pai := false;
  elsif tg_op = 'INSERT' or new.pai_id is distinct from old.pai_id then
    select * into v_pai from public.grupos g where g.id = new.pai_id;
    if not privado.hierarquia_de_grupo_valida(true, v_pai.pai_id is not null, coalesce(v_pai.ativo, false),
         tg_op = 'UPDATE' and exists (select 1 from public.grupos f where f.pai_id = new.id)) then
      raise exception 'hierarquia de grupos inválida' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.finalidade <> old.finalidade
     and (exists (select 1 from public.tarefas t where t.grupo_atribuido_id = new.id)
          or exists (select 1 from public.aprovacoes a where a.grupo_aprovacao_id = new.id)) then
    raise exception 'finalidade do grupo em uso' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_grupo() from public, anon, authenticated;
drop trigger if exists trg_grupos_conferir on public.grupos;
create trigger trg_grupos_conferir before insert or update on public.grupos
  for each row execute function privado.conferir_grupo();

-- Gestor do departamento ativo, quando muda.
create or replace function privado.conferir_departamento() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.gestor_id is not null and (tg_op = 'INSERT' or new.gestor_id is distinct from old.gestor_id)
     and not exists (select 1 from public.perfis g where g.id = new.gestor_id and g.ativo and g.anonimizado_em is null) then
    raise exception 'gestor inativo' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_departamento() from public, anon, authenticated;
drop trigger if exists trg_departamentos_conferir on public.departamentos;
create trigger trg_departamentos_conferir before insert or update on public.departamentos
  for each row execute function privado.conferir_departamento();

-- RF-325: grupo desativado não recebe registro novo. Só quando o grupo
-- atribuído muda; o que já estava no grupo continua (e visível).
create or replace function privado.conferir_grupo_ativo_da_tarefa() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.grupo_atribuido_id is not null
     and (tg_op = 'INSERT' or new.grupo_atribuido_id is distinct from old.grupo_atribuido_id)
     and not exists (select 1 from public.grupos g where g.id = new.grupo_atribuido_id and g.ativo) then
    raise exception 'grupo inativo' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_grupo_ativo_da_tarefa() from public, anon, authenticated;
drop trigger if exists trg_tarefas_grupo_ativo on public.tarefas;
create trigger trg_tarefas_grupo_ativo before insert or update of grupo_atribuido_id on public.tarefas
  for each row execute function privado.conferir_grupo_ativo_da_tarefa();

-- Trilha das tabelas novas (RN-531, RN-533). Convite: sem o e-mail e o
-- telefone (o perfil criado já entra na trilha de perfis).
create or replace trigger trg_auditoria_departamentos after insert or update or delete on public.departamentos
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_localizacoes after insert or update or delete on public.localizacoes
  for each row execute function privado.registrar_auditoria();
create or replace trigger trg_auditoria_convites_usuario after insert or update or delete on public.convites_usuario
  for each row execute function privado.registrar_auditoria('email', 'telefone', 'reservado_ate', 'tentativas');

-- ---------------------------------------------------------------------
-- 5. Privilégios e políticas das tabelas novas. Nenhuma escrita direta.
-- ---------------------------------------------------------------------
revoke all on public.departamentos, public.localizacoes, public.convites_usuario, public.pendencias_contas
  from public, anon, authenticated;
grant select on public.departamentos, public.localizacoes, public.convites_usuario, public.pendencias_contas
  to authenticated;

do $$
declare
  v_tabela text;
begin
  foreach v_tabela in array array['departamentos', 'localizacoes', 'convites_usuario', 'pendencias_contas'] loop
    execute format('drop policy if exists %I on public.%I', v_tabela || '_mfa', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using ((select privado.mfa_satisfeito()))',
      v_tabela || '_mfa', v_tabela);
    -- O perfil do lote em instalação mista não lê a estrutura nem os pedidos de conta.
    execute format('drop policy if exists %I on public.%I', v_tabela || '_demo_isolado', v_tabela);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated '
      || 'using (not (select privado.perfil_demo_isolado())) with check (not (select privado.perfil_demo_isolado()))',
      v_tabela || '_demo_isolado', v_tabela);
  end loop;
end;
$$;

-- Estrutura: qualquer pessoa logada e ativa lê (formulários de pedido para
-- terceiros, RF-051). Pedidos de conta: administrador e auditor.
drop policy if exists departamentos_select on public.departamentos;
create policy departamentos_select on public.departamentos
  for select to authenticated using ((select privado.usuario_ativo()));
drop policy if exists localizacoes_select on public.localizacoes;
create policy localizacoes_select on public.localizacoes
  for select to authenticated using ((select privado.usuario_ativo()));
drop policy if exists convites_usuario_select on public.convites_usuario;
create policy convites_usuario_select on public.convites_usuario
  for select to authenticated
  using ((select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);
drop policy if exists pendencias_contas_select on public.pendencias_contas;
create policy pendencias_contas_select on public.pendencias_contas
  for select to authenticated
  using ((select privado.papeis_atuais()) && array['administrador', 'auditor']::text[]);
