-- =====================================================================
-- Spec 0017: limite de e-mails por hora, alcance das regras de
-- notificação, filtro por grupo no webhook, teste, reenvio e canal com
-- problema. Parte 1: estrutura, aditiva e idempotente (R10).
--
-- Nenhuma coluna removida, nenhuma assinatura existente muda. Os estados
-- novos da fila (retida, resumida) não são reservados por
-- privado.reservar_envios (que só olha pendente, falhou e enviando) e a
-- leitura do registro de entregas da 0.15.0 lê o estado como texto livre.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Fila: estados do limite por hora (RF-Z01, RF-Z03)
-- ---------------------------------------------------------------------
alter table public.fila_envios drop constraint if exists fila_envios_estado_check;
alter table public.fila_envios drop constraint if exists ck_fila_envios_estado;
alter table public.fila_envios add constraint ck_fila_envios_estado
  check (estado in ('pendente', 'enviando', 'enviado', 'falhou', 'dead_letter', 'suprimida', 'descartado',
                    'bloqueada_nota_privada', 'retida', 'resumida'));
-- A conta do gatilho do limite: mesmo endereço, mesma hora.
create index if not exists idx_fila_envios_email_hora on public.fila_envios (lower(destino), criado_em)
  where canal = 'email';
create index if not exists idx_fila_envios_retidas on public.fila_envios (criado_em) where estado = 'retida';

-- ---------------------------------------------------------------------
-- 2. Regras: condições e destinatários extras (RF-Z04 a RF-Z06)
-- ---------------------------------------------------------------------
alter table public.regras_notificacao add column if not exists condicoes jsonb not null default '{}'::jsonb;
alter table public.regras_notificacao add column if not exists pessoas uuid[] not null default '{}';
alter table public.regras_notificacao add column if not exists grupos_destino bigint[] not null default '{}';
alter table public.regras_notificacao add column if not exists dono_servico boolean not null default false;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ck_regras_extras_tamanho') then
    alter table public.regras_notificacao add constraint ck_regras_extras_tamanho
      check (cardinality(pessoas) <= 50 and cardinality(grupos_destino) <= 20);
  end if;
  -- RN-580: a regra de nota privada continua só para quem atende.
  if not exists (select 1 from pg_constraint where conname = 'ck_regras_nota_privada_extras') then
    alter table public.regras_notificacao add constraint ck_regras_nota_privada_extras
      check (evento <> 'nota_privada' or (cardinality(pessoas) = 0 and cardinality(grupos_destino) = 0 and not dono_servico));
  end if;
end;
$$;

-- Conferência das condições (RF-Z04). Porta do banco; a do TypeScript é
-- motivoDasCondicoes em lib/dominio/notificacoes/alcance.ts, provadas
-- pelas mesmas fixtures (tests/fixtures/regras-casos.json). O motivo
-- segue a ordem fixa abaixo, não a ordem das chaves, para as duas portas
-- concordarem quando há mais de um defeito.
create or replace function privado.condicoes_de_regra_invalidas(p_condicoes jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  permitidas constant text[] := array['prioridades', 'grupos', 'servicos', 'itens_catalogo'];
  k text;
  v jsonb;
  x jsonb;
  n numeric;
begin
  if p_condicoes is null or jsonb_typeof(p_condicoes) <> 'object' then
    return 'formato';
  end if;
  if exists (select 1 from jsonb_object_keys(p_condicoes) c where c <> all (permitidas)) then
    return 'chave_desconhecida';
  end if;
  if exists (select 1 from jsonb_each(p_condicoes) e where jsonb_typeof(e.value) <> 'array') then
    return 'formato';
  end if;
  if exists (select 1 from jsonb_each(p_condicoes) e where jsonb_array_length(e.value) = 0) then
    return 'lista_vazia';
  end if;
  if exists (select 1 from jsonb_each(p_condicoes) e where jsonb_array_length(e.value) > 50) then
    return 'lista_longa';
  end if;
  for k, v in select e.key, e.value from jsonb_each(p_condicoes) e loop
    for x in select * from jsonb_array_elements(v) loop
      if k = 'prioridades' then
        if jsonb_typeof(x) <> 'string' or (x #>> '{}') not in ('P1', 'P2', 'P3', 'P4') then
          return 'valor_invalido';
        end if;
      elsif jsonb_typeof(x) <> 'number' then
        return 'valor_invalido';
      else
        n := (x #>> '{}')::numeric;
        if n < 1 or n <> trunc(n) or n > 9007199254740991 then
          return 'valor_invalido';
        end if;
      end if;
    end loop;
  end loop;
  return null;
end;
$$;
revoke execute on function privado.condicoes_de_regra_invalidas(jsonb) from public, anon, authenticated;

-- Casamento (RF-Z05): E entre as chaves, OU dentro da lista. Registro sem
-- o campo não casa com a chave. Condição vazia casa com tudo.
create or replace function privado.regra_casa(p_condicoes jsonb, p_tarefa bigint) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  t record;
  v_item bigint;
begin
  if p_condicoes is null or p_condicoes = '{}'::jsonb then
    return true;
  end if;
  select x.prioridade, x.grupo_atribuido_id, x.servico_id into t from public.tarefas x where x.id = p_tarefa;
  if not found then
    return false;
  end if;
  if p_condicoes ? 'prioridades'
     and (t.prioridade is null or not (p_condicoes -> 'prioridades') ? t.prioridade) then
    return false;
  end if;
  if p_condicoes ? 'grupos' and (t.grupo_atribuido_id is null
     or not exists (select 1 from jsonb_array_elements_text(p_condicoes -> 'grupos') g
                     where g = t.grupo_atribuido_id::text)) then
    return false;
  end if;
  if p_condicoes ? 'servicos' and (t.servico_id is null
     or not exists (select 1 from jsonb_array_elements_text(p_condicoes -> 'servicos') s
                     where s = t.servico_id::text)) then
    return false;
  end if;
  if p_condicoes ? 'itens_catalogo' then
    select ir.item_catalogo_id into v_item from public.itens_requisicao ir where ir.id = p_tarefa;
    if v_item is null or not exists (select 1 from jsonb_array_elements_text(p_condicoes -> 'itens_catalogo') i
                                      where i = v_item::text) then
      return false;
    end if;
  end if;
  return true;
end;
$$;
revoke execute on function privado.regra_casa(jsonb, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Webhook de saída: filtro por grupo e evento de teste (RF-Z08, RF-Z10)
-- ---------------------------------------------------------------------
alter table public.webhooks_saida add column if not exists grupos bigint[] not null default '{}';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ck_webhooks_grupos_tamanho') then
    alter table public.webhooks_saida add constraint ck_webhooks_grupos_tamanho check (cardinality(grupos) <= 50);
  end if;
end;
$$;
-- feedsm.teste só nas entregas, nunca na lista assinável de webhooks_saida.
alter table public.entregas_webhook drop constraint if exists entregas_webhook_evento_check;
alter table public.entregas_webhook drop constraint if exists ck_entregas_webhook_evento;
alter table public.entregas_webhook add constraint ck_entregas_webhook_evento check (evento in (
  'incidente.criado', 'incidente.atualizado', 'incidente.resolvido', 'incidente.fechado',
  'nota_publica.criada', 'requisicao.criada', 'item_requisicao.atualizado',
  'aprovacao.decidida', 'mudanca.agendada', 'mudanca.fechada', 'feedsm.teste'));

-- ---------------------------------------------------------------------
-- 4. Canal com problema (RF-Z12, RN-470)
-- ---------------------------------------------------------------------
-- Fora de public: a sessão nunca lê; a administração lê por RPC. Sem
-- endereço, só a pessoa, o canal e um código curto do provedor.
create table if not exists privado.canais_com_problema (
  usuario_id uuid        not null references public.perfis (id) on delete cascade,
  canal      text        not null check (canal in ('email', 'slack', 'teams')),
  codigo     text        not null check (char_length(codigo) between 1 and 60),
  desde      timestamptz not null default now(),
  primary key (usuario_id, canal)
);
alter table privado.canais_com_problema enable row level security;
revoke all on table privado.canais_com_problema from public, anon, authenticated;

-- A anonimização mantém a linha do perfil (spec 0008): a marca sai junto.
create or replace function privado.limpar_canais_com_problema_do_anonimizado() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from privado.canais_com_problema where usuario_id = new.id;
  return null;
end;
$$;
revoke execute on function privado.limpar_canais_com_problema_do_anonimizado() from public, anon, authenticated;
create or replace trigger trg_perfis_limpar_canais_com_problema after update of anonimizado_em on public.perfis
  for each row when (new.anonimizado_em is not null and old.anonimizado_em is null)
  execute function privado.limpar_canais_com_problema_do_anonimizado();
