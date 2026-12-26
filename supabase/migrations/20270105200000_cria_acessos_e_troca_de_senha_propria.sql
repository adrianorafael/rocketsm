-- ---------------------------------------------------------------------
-- 20270105200000_cria_acessos_e_troca_de_senha_propria.sql
-- Spec 0030, fase B (Emenda do G1, E7 e E9): registro próprio dos acessos
-- (TELA-026), a leitura e a exportação dele, a limpeza de 30 dias e a
-- trilha da troca de senha feita pela própria pessoa.
--
-- Só cria objetos novos (R10); idempotente. `privado.anonimizar_titular` e
-- `privado.executar_retencao` não são recriadas: a anonimização limpa por
-- gatilho e a retenção chama a limpeza pela conexão direta.
--
-- A rede chega já truncada (/24 ou /48) e o banco só aceita assim. Nada de
-- IP nem user agent inteiro é guardado.
--
-- Provas (qa/banco/provar-regressao.sh): 360 a 368.
-- ---------------------------------------------------------------------

create table if not exists privado.acessos_da_conta (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  sessao_id uuid not null,
  navegador text not null
    check (navegador in ('Chrome', 'Edge', 'Firefox', 'Safari', 'Opera', 'Samsung Internet', 'Outro')),
  sistema text not null
    check (sistema in ('Windows', 'macOS', 'Linux', 'Android', 'iOS', 'ChromeOS', 'Outro')),
  rede cidr
    constraint ck_acessos_da_conta_rede check (rede is null or (family(rede) = 4 and masklen(rede) = 24) or (family(rede) = 6 and masklen(rede) = 48 and not rede <<= '2002::/16' and rede <> '::/48' and rede <> '64:ff9b::/48')), -- mascara
  criado_em timestamptz not null default now(),
  constraint uq_acessos_da_conta_sessao unique (usuario_id, sessao_id)
);
create index if not exists idx_acessos_da_conta_criado_em on privado.acessos_da_conta (criado_em);
alter table privado.acessos_da_conta enable row level security;
revoke all on table privado.acessos_da_conta from public, anon, authenticated, service_role;

-- Anonimização: nada dos acessos sobrevive à pessoa (CDP10).
create or replace function privado.apagar_acessos_do_anonimizado() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from privado.acessos_da_conta where usuario_id = new.id;
  return null;
end;
$$;
revoke execute on function privado.apagar_acessos_do_anonimizado() from public, anon, authenticated, service_role;

drop trigger if exists trg_perfis_apagar_acessos on public.perfis;
create trigger trg_perfis_apagar_acessos after update of anonimizado_em on public.perfis
  for each row when (new.anonimizado_em is not null) execute function privado.apagar_acessos_do_anonimizado();

-- ---------------------------------------------------------------------
-- Gravação e limpeza: só a conexão direta (FUNCOES_DA_CONEXAO_DIRETA).
-- ---------------------------------------------------------------------
create or replace function privado.registrar_acesso(
  p_usuario uuid,
  p_sessao uuid,
  p_navegador text,
  p_sistema text,
  p_rede cidr
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  insert into privado.acessos_da_conta (usuario_id, sessao_id, navegador, sistema, rede)
  values (p_usuario, p_sessao, p_navegador, p_sistema, p_rede)
  on conflict (usuario_id, sessao_id) do nothing;
end;
$$;
revoke execute on function privado.registrar_acesso(uuid, uuid, text, text, cidr) from public, anon, authenticated, service_role;

create or replace function privado.limpar_acessos_vencidos() returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_apagados integer;
begin
  delete from privado.acessos_da_conta a
   where a.id in (select v.id from privado.acessos_da_conta v
                   where v.criado_em <= now() - interval '30 days' order by v.criado_em limit 10000);
  get diagnostics v_apagados = row_count;
  return v_apagados;
end;
$$;
revoke execute on function privado.limpar_acessos_vencidos() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Leituras e troca de senha da própria pessoa. Nenhuma recebe id de pessoa
-- nem IP.
-- ---------------------------------------------------------------------
create or replace function public.listar_meus_acessos() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_corte timestamptz;
  v_atual text := (select auth.jwt()) ->> 'session_id';
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'sessao sem permissao' using errcode = '42501';
  end if;
  select p.sessoes_encerradas_em into v_corte from public.perfis p where p.id = v_uid;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'quando', x.quando, 'navegador', x.navegador, 'sistema', x.sistema,
             'rede', x.rede, 'situacao', x.situacao) order by x.quando desc)
      from (
        select coalesce(s.created_at, r.criado_em) as quando, r.navegador, r.sistema, r.rede::text as rede,
               case when s.id is null then 'encerrada'
                    when s.id::text = v_atual then 'atual'
                    else 'aberta' end as situacao
          from (select v.id, v.created_at from auth.sessions v
                 where v.user_id = v_uid
                   and (v.not_after is null or v.not_after > now())
                   and (v_corte is null or v.created_at > v_corte) -- viva depois do corte
               ) s
          full join (select a.sessao_id, a.navegador, a.sistema, a.rede, a.criado_em
                       from privado.acessos_da_conta a
                      where a.usuario_id = v_uid -- meus acessos
                        and a.criado_em > now() - interval '30 days' -- trinta dias
                    ) r on r.sessao_id = s.id
         order by 1 desc
         limit 50
      ) x
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.listar_meus_acessos() from public, anon, service_role;
grant execute on function public.listar_meus_acessos() to authenticated;

create or replace function public.exportar_meus_acessos() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'sessao sem permissao' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'quando', x.criado_em, 'navegador', x.navegador, 'sistema', x.sistema, 'rede', x.rede::text)
             order by x.criado_em desc)
      from (select a.criado_em, a.navegador, a.sistema, a.rede from privado.acessos_da_conta a
             where a.usuario_id = v_uid -- meus acessos
               and a.criado_em > now() - interval '30 days' -- trinta dias
             order by a.criado_em desc limit 1000) x
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.exportar_meus_acessos() from public, anon, service_role;
grant execute on function public.exportar_meus_acessos() to authenticated;

-- E9: trilha da troca de senha da própria pessoa. `true` quando gravou a
-- trilha; `false` quando não havia resumo guardado (grava o resumo e só).
create or replace function public.registrar_troca_de_senha_propria(
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pendente boolean;
  v_lote uuid;
  v_cabe boolean;
  v_atual text;
  v_anterior text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'sessao sem permissao' using errcode = '42501';
  end if;
  select p.troca_de_senha_pendente into v_pendente from public.perfis p where p.id = v_uid for no key update;
  if v_pendente then -- troca pendente
    raise exception 'troca de senha pendente' using errcode = '42501';
  end if;
  select l.cabe into v_cabe
    from privado.reservar_tentativa_de_limite('troca_de_senha:' || v_uid::text, 3600, 10, false) l;
  if not v_cabe then
    raise exception 'limite de trocas de senha' using errcode = '54000';
  end if;

  v_atual := privado.resumo_da_senha(v_uid);
  select s.resumo into v_anterior from privado.senhas_conhecidas s where s.usuario_id = v_uid for update;
  if v_anterior is null then
    insert into privado.senhas_conhecidas (usuario_id, resumo) values (v_uid, v_atual)
    on conflict (usuario_id) do nothing;
    return false;
  end if;
  if v_anterior = v_atual then -- senha igual
    raise exception 'senha nao foi trocada' using errcode = '42501';
  end if;
  update privado.senhas_conhecidas set resumo = v_atual, atualizado_em = now() where usuario_id = v_uid;

  select p.lote_demo_id into v_lote from public.perfis p where p.id = v_uid;
  insert into public.auditoria
    (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', 'senha_definida',
          jsonb_build_object('motivo', 'troca'), v_lote, null, 'app', p_id_correlacao);
  return true;
end;
$$;
revoke execute on function public.registrar_troca_de_senha_propria(uuid) from public, anon, service_role;
grant execute on function public.registrar_troca_de_senha_propria(uuid) to authenticated;
