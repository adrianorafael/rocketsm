-- ---------------------------------------------------------------------
-- 20261212100000_amplia_pedidos_de_conta.sql
-- Spec 0012: a fila de contas ganha a troca de e-mail e a remoção dos
-- fatores (RN-504), o pedido de conta ganha a origem e a retenção do envio
-- (importação por CSV, RF-323), e a etapa `contas` passa a ler os quatro
-- tipos por uma função nova.
--
--   1. pendencias_contas: novo_email e os tipos trocar_email e
--      remover_fatores (a restrição anônima do tipo vira
--      ck_pendencias_contas_tipo).
--   2. convites_usuario: origem (painel ou csv) e envio_liberado.
--   3. Etapa `contas` (só a conexão dos jobs): reservar_convites pula o
--      retido; reservar_pendencias_contas devolve só banir e desbanir (R10:
--      o código da 0.10.0 não recebe tipo que não sabe tratar);
--      reservar_pedidos_de_conta devolve os quatro; concluir_convite grava a
--      origem csv; conta_auth_por_email acha a conta criada numa tentativa
--      anterior.
--   4. O perfil segue o e-mail do Auth (gatilho em auth.users): a troca só
--      vale quando a pessoa confirma no novo endereço.
--   5. RPCs: trocar_email_usuario, redefinir_mfa_usuario, liberar_convites
--      e importar_usuarios; reenviar_convite (mesma assinatura) libera o
--      envio.
--
-- SQLSTATE: 22023 entrada inválida; 23505 e-mail repetido; 42501
-- permissão; P0002 não encontrado.
-- R10: colunas novas com padrão, restrições alargadas, funções novas ou com
-- a mesma assinatura. Idempotente (qa/banco/rodar.sh aplica duas vezes).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Pedidos para o Auth
-- ---------------------------------------------------------------------
alter table public.pendencias_contas add column if not exists novo_email text
  check (char_length(novo_email) between 3 and 254);
alter table public.pendencias_contas drop constraint if exists pendencias_contas_tipo_check;
alter table public.pendencias_contas drop constraint if exists ck_pendencias_contas_tipo;
alter table public.pendencias_contas add constraint ck_pendencias_contas_tipo
  check (tipo in ('banir', 'desbanir', 'trocar_email', 'remover_fatores'));
alter table public.pendencias_contas drop constraint if exists ck_pendencias_contas_novo_email;
alter table public.pendencias_contas add constraint ck_pendencias_contas_novo_email
  check ((tipo = 'trocar_email') = (novo_email is not null));

-- ---------------------------------------------------------------------
-- 2. Origem e retenção do envio do pedido de conta (RF-323)
-- ---------------------------------------------------------------------
alter table public.convites_usuario add column if not exists origem text not null default 'painel';
alter table public.convites_usuario drop constraint if exists ck_convites_usuario_origem;
alter table public.convites_usuario add constraint ck_convites_usuario_origem check (origem in ('painel', 'csv'));
-- Falso: importado sem a confirmação do envio; a etapa `contas` não reserva.
alter table public.convites_usuario add column if not exists envio_liberado boolean not null default true;

-- ---------------------------------------------------------------------
-- 3. Etapa `contas`
-- ---------------------------------------------------------------------
create or replace function privado.reservar_convites(p_lote integer, p_reserva_seg integer)
returns table (id bigint, email text, nome text, modo text, usuario_id uuid, tentativas smallint)
language sql security definer set search_path = ''
as $$
  update public.convites_usuario c
     set reservado_ate = now() + make_interval(secs => p_reserva_seg)
    from (select x.id from public.convites_usuario x
           where x.estado = 'pendente' and x.envio_liberado
             and (x.reservado_ate is null or x.reservado_ate < now())
           order by x.criado_em, x.id limit p_lote for update skip locked) r
   where c.id = r.id
  returning c.id, c.email, c.nome, c.modo, c.usuario_id, c.tentativas;
$$;

-- Assinatura da spec 0011: só os tipos que o código daquela versão trata.
create or replace function privado.reservar_pendencias_contas(p_lote integer, p_reserva_seg integer)
returns table (id bigint, tipo text, usuario_id uuid, tentativas smallint)
language sql security definer set search_path = ''
as $$
  update public.pendencias_contas c
     set reservado_ate = now() + make_interval(secs => p_reserva_seg)
    from (select x.id from public.pendencias_contas x
           where x.estado = 'pendente' and x.tipo in ('banir', 'desbanir')
             and (x.reservado_ate is null or x.reservado_ate < now())
           order by x.id limit p_lote for update skip locked) r
   where c.id = r.id
  returning c.id, c.tipo, c.usuario_id, c.tentativas;
$$;

-- Os quatro tipos, com o e-mail atual (a troca gera o link a partir dele).
create or replace function privado.reservar_pedidos_de_conta(p_lote integer, p_reserva_seg integer)
returns table (id bigint, tipo text, usuario_id uuid, email_atual text, novo_email text, tentativas smallint)
language sql security definer set search_path = ''
as $$
  with r as (
    update public.pendencias_contas c
       set reservado_ate = now() + make_interval(secs => p_reserva_seg)
      from (select x.id from public.pendencias_contas x
             where x.estado = 'pendente' and (x.reservado_ate is null or x.reservado_ate < now())
             order by x.id limit p_lote for update skip locked) s
     where c.id = s.id
    returning c.id, c.tipo, c.usuario_id, c.novo_email, c.tentativas
  )
  select r.id, r.tipo, r.usuario_id, p.email, r.novo_email, r.tentativas
    from r left join public.perfis p on p.id = r.usuario_id
   order by r.id;
$$;

-- Conta criada numa tentativa anterior (o Auth respondeu email_exists).
create or replace function privado.conta_auth_por_email(p_email text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(btrim(p_email)) order by u.created_at limit 1;
$$;

-- A conta existe no Auth: cria o perfil (na primeira vez), os papéis e os
-- grupos numa transação, e marca o convite como enviado. Spec 0012: o
-- perfil da importação nasce com origem csv.
create or replace function privado.concluir_convite(p_convite bigint, p_usuario uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.convites_usuario;
begin
  select * into c from public.convites_usuario x where x.id = p_convite for update;
  if not found or c.estado <> 'pendente' or p_usuario is null or (c.usuario_id is not null and c.usuario_id <> p_usuario) then
    raise exception 'convite fora do estado' using errcode = '55000';
  end if;
  if c.usuario_id is null then
    insert into public.perfis (id, nome, email, telefone, cargo, departamento_id, departamento, localizacao_id, localidade,
                               gestor_id, fuso, vip, origem, troca_de_senha_pendente)
    values (p_usuario, c.nome, c.email, c.telefone, c.cargo, c.departamento_id,
            (select d.nome from public.departamentos d where d.id = c.departamento_id), c.localizacao_id,
            (select l.nome from public.localizacoes l where l.id = c.localizacao_id),
            (select g.id from public.perfis g where g.id = c.gestor_id and g.ativo and g.anonimizado_em is null),
            c.fuso, c.vip,
            case when c.origem = 'csv' then 'csv' when c.modo = 'convite' then 'convite' else 'manual' end, true);
    insert into public.papeis_usuario (usuario_id, papel, concedido_por)
    select p_usuario, x, c.criado_por from unnest(c.papeis) x on conflict do nothing;
    insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
    select (e ->> 'grupo_id')::bigint, p_usuario, coalesce((e ->> 'coordenador')::boolean, false)
      from jsonb_array_elements(c.grupos) e
      join public.grupos g on g.id = (e ->> 'grupo_id')::bigint and g.ativo
    on conflict do nothing;
  end if;
  update public.convites_usuario
     set estado = 'enviado', usuario_id = p_usuario, enviado_em = now(), reservado_ate = null, ultimo_erro = null
   where id = p_convite;
end;
$$;

revoke execute on function privado.reservar_convites(integer, integer), privado.reservar_pendencias_contas(integer, integer),
  privado.reservar_pedidos_de_conta(integer, integer), privado.conta_auth_por_email(text),
  privado.concluir_convite(bigint, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. O perfil segue o e-mail do Auth (RF-V08)
-- ---------------------------------------------------------------------
-- A troca só vale quando a pessoa confirma no novo endereço: o Auth muda
-- auth.users.email e o perfil acompanha. Perfil anonimizado não muda; o
-- endereço que já é de outro perfil não é copiado (o índice único
-- recusaria e a confirmação no Auth falharia).
create or replace function privado.sincronizar_email_do_perfil() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is null or new.email ilike 'anonimizado+%@feedsm.invalid' then -- scan-secrets:allow (padrão do endereço anonimizado, domínio reservado .invalid)
    return null;
  end if;
  update public.perfis p set email = lower(new.email)
   where p.id = new.id and p.anonimizado_em is null and lower(p.email) <> lower(new.email)
     and not exists (select 1 from public.perfis o
                      where o.id <> new.id and o.anonimizado_em is null and lower(o.email) = lower(new.email));
  return null;
end;
$$;
revoke execute on function privado.sincronizar_email_do_perfil() from public, anon, authenticated;
drop trigger if exists trg_auth_users_sincronizar_email on auth.users;
create trigger trg_auth_users_sincronizar_email after update of email on auth.users
  for each row when (new.email is distinct from old.email) execute function privado.sincronizar_email_do_perfil();

-- ---------------------------------------------------------------------
-- 5. RPCs
-- ---------------------------------------------------------------------
-- E-mail livre: nenhum perfil não anonimizado, convite aberto ou troca
-- pendente de outra pessoa com ele.
create or replace function privado.email_livre(p_email text, p_pessoa uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from public.perfis p
                      where lower(p.email) = p_email and p.anonimizado_em is null and p.id is distinct from p_pessoa)
     and not exists (select 1 from public.convites_usuario c
                      where lower(c.email) = p_email and c.estado in ('pendente', 'enviado', 'falhou')
                        and c.usuario_id is distinct from p_pessoa)
     and not exists (select 1 from public.pendencias_contas x
                      where x.tipo = 'trocar_email' and x.estado = 'pendente' and lower(x.novo_email) = p_email
                        and x.usuario_id is distinct from p_pessoa);
$$;

create or replace function privado.email_valido(p_email text) returns boolean
language sql immutable set search_path = ''
as $$
  select p_email is not null and char_length(p_email) <= 254 and p_email ~ '^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$';
$$;

-- Troca de e-mail (painel 3.1): grava o pedido; o Auth manda o link ao novo
-- endereço pela etapa `contas` e o perfil muda na confirmação (seção 4).
create or replace function public.trocar_email_usuario(p_usuario uuid, p_novo_email text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.perfis;
  v_email text := lower(btrim(p_novo_email));
  v_id bigint;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v := privado.perfil_para_gravar(p_usuario);
  if not privado.email_valido(v_email) or v_email = lower(v.email) then
    raise exception 'e-mail inválido' using errcode = '22023';
  end if;
  if not privado.email_livre(v_email, p_usuario) then
    raise exception 'e-mail já cadastrado' using errcode = '23505';
  end if;
  -- Uma troca por vez: a pendente anterior sai.
  delete from public.pendencias_contas
   where usuario_id = p_usuario and tipo = 'trocar_email' and estado = 'pendente';
  insert into public.pendencias_contas (tipo, usuario_id, novo_email) values ('trocar_email', p_usuario, v_email)
  returning id into v_id;
  perform privado.registrar_acao_de_pessoas('email_troca_pedida', 'perfis', p_usuario::text,
                                            jsonb_build_object('pedido_id', v_id));
  return jsonb_build_object('id', v_id, 'estado', 'pendente');
end;
$$;

-- Redefinir o MFA (RN-504): administrador em aal2, nunca a própria conta.
-- Corta as sessões e pede a remoção dos fatores ao Auth.
create or replace function public.redefinir_mfa_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.exigir_administrador_aal2();
  v_corte timestamptz;
begin
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_usuario = v_uid then
    raise exception 'a própria conta' using errcode = '42501';
  end if;
  perform privado.perfil_para_gravar(p_usuario);
  v_corte := privado.cortar_sessoes(p_usuario);
  insert into public.pendencias_contas (tipo, usuario_id)
  select 'remover_fatores', p_usuario
   where not exists (select 1 from public.pendencias_contas x
                      where x.usuario_id = p_usuario and x.tipo = 'remover_fatores' and x.estado = 'pendente');
  perform privado.registrar_acao_de_pessoas('mfa_redefinido_pelo_administrador', 'perfis', p_usuario::text,
                                            jsonb_build_object('encerradas_em', v_corte));
  return jsonb_build_object('id', p_usuario, 'encerradas_em', v_corte);
end;
$$;

-- Reenviar (spec 0011) também libera o envio retido pela importação.
create or replace function public.reenviar_convite(p_convite bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.convites_usuario;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into v from public.convites_usuario c where c.id = p_convite for update;
  if not found then
    raise exception 'convite não encontrado' using errcode = 'P0002';
  end if;
  if v.estado = 'cancelado'
     or (v.usuario_id is not null and not exists (select 1 from public.perfis p
                                                   where p.id = v.usuario_id and p.ativo and p.troca_de_senha_pendente)) then
    raise exception 'convite encerrado' using errcode = '23514';
  end if;
  update public.convites_usuario
     set estado = 'pendente', tentativas = 0, reservado_ate = null, ultimo_erro = null, envio_liberado = true
   where id = p_convite;
  return jsonb_build_object('id', p_convite, 'estado', 'pendente');
end;
$$;

-- Libera os pedidos retidos pela importação (RF-323: envio só com confirmação).
create or replace function public.liberar_convites(p_convites bigint[], p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  n integer;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if p_convites is null or cardinality(p_convites) > 2000 then
    raise exception 'lista inválida' using errcode = '22023';
  end if;
  update public.convites_usuario set envio_liberado = true
   where id = any (p_convites) and estado = 'pendente' and not envio_liberado;
  get diagnostics n = row_count;
  perform privado.registrar_acao_de_pessoas('convites_liberados', 'convites_usuario', 'lote',
                                            jsonb_build_object('liberados', n));
  return jsonb_build_object('liberados', n);
end;
$$;

-- Uma linha da importação, já lida pelo domínio. Devolve o resultado
-- (criada, atualizada, ignorada) ou o código do erro; nunca lança por dado.
create or replace function privado.importar_linha(
  p_l jsonb, p_modo text, p_enviar boolean, p_confirmacao boolean, p_modo_conta text, p_autor uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_email   text := lower(btrim(p_l ->> 'email'));
  v_nome    text := btrim(p_l ->> 'nome');
  v_cargo   text := nullif(btrim(p_l ->> 'cargo'), '');
  v_dep     bigint;
  v_loc     bigint;
  v_gestor  uuid;
  v_grupos  jsonb := '[]'::jsonb;
  v_papeis  text[];
  v_nomeg   text;
  v_g       bigint;
  v_existe  uuid;
  v_id      bigint;
begin
  if not privado.email_valido(v_email) then
    return jsonb_build_object('resultado', 'erro', 'codigo', 'email');
  end if;
  if char_length(coalesce(v_nome, '')) not between 1 and 120 or char_length(v_cargo) > 120 then
    return jsonb_build_object('resultado', 'erro', 'codigo', 'campos');
  end if;
  if nullif(btrim(p_l ->> 'departamento'), '') is not null then
    select d.id into v_dep from public.departamentos d where lower(d.nome) = lower(btrim(p_l ->> 'departamento')) and d.ativo;
    if v_dep is null then return jsonb_build_object('resultado', 'erro', 'codigo', 'departamento'); end if;
  end if;
  if nullif(btrim(p_l ->> 'localidade'), '') is not null then
    select l.id into v_loc from public.localizacoes l where lower(l.nome) = lower(btrim(p_l ->> 'localidade')) and l.ativo;
    if v_loc is null then return jsonb_build_object('resultado', 'erro', 'codigo', 'localizacao'); end if;
  end if;
  if nullif(btrim(p_l ->> 'email_gestor'), '') is not null then
    select g.id into v_gestor from public.perfis g
     where lower(g.email) = lower(btrim(p_l ->> 'email_gestor')) and g.ativo and g.anonimizado_em is null;
    if v_gestor is null then return jsonb_build_object('resultado', 'erro', 'codigo', 'gestor'); end if;
  end if;
  for v_nomeg in select jsonb_array_elements_text(coalesce(p_l -> 'grupos', '[]'::jsonb)) loop
    v_g := null;
    select g.id into v_g from public.grupos g where lower(g.nome) = lower(btrim(v_nomeg)) and g.ativo;
    if v_g is null then return jsonb_build_object('resultado', 'erro', 'codigo', 'grupo'); end if;
    v_grupos := v_grupos || jsonb_build_array(jsonb_build_object('grupo_id', v_g, 'coordenador', false));
  end loop;

  -- Quem já existe: papéis e grupos só pela tela do usuário (divergência 9).
  select p.id into v_existe from public.perfis p where lower(p.email) = v_email and p.anonimizado_em is null;
  if v_existe is not null then
    if p_modo = 'criar' then
      return jsonb_build_object('resultado', 'ignorada');
    end if;
    if v_gestor = v_existe or privado.gestor_cria_ciclo(v_existe, privado.cadeia_de_gestores(v_gestor)) then
      return jsonb_build_object('resultado', 'erro', 'codigo', 'ciclo');
    end if;
    update public.perfis p
       set nome = v_nome, cargo = v_cargo,
           departamento_id = v_dep, departamento = (select d.nome from public.departamentos d where d.id = v_dep),
           localizacao_id = v_loc, localidade = (select l.nome from public.localizacoes l where l.id = v_loc),
           gestor_id = v_gestor
     where p.id = v_existe;
    return jsonb_build_object('resultado', 'atualizada');
  end if;
  if not privado.email_livre(v_email, null) then
    return jsonb_build_object('resultado', 'erro', 'codigo', 'email_repetido');
  end if;
  select coalesce(array_agg(x), '{}') into v_papeis from jsonb_array_elements_text(coalesce(p_l -> 'papeis', '[]'::jsonb)) x;
  begin
    v_papeis := privado.papeis_validos(v_papeis);
  exception when sqlstate '22023' then
    return jsonb_build_object('resultado', 'erro', 'codigo', 'papeis');
  end;
  -- RN-517: papel amplo só com a confirmação explícita (divergência 10).
  if v_papeis && array['administrador', 'auditor']::text[] and not p_confirmacao then
    return jsonb_build_object('resultado', 'erro', 'codigo', 'papel_amplo');
  end if;
  insert into public.convites_usuario (email, nome, cargo, departamento_id, localizacao_id, gestor_id, papeis, grupos,
                                       modo, criado_por, origem, envio_liberado)
  values (v_email, v_nome, v_cargo, v_dep, v_loc, v_gestor, v_papeis, privado.grupos_do_convite(v_grupos),
          p_modo_conta, p_autor, 'csv', p_enviar)
  returning id into v_id;
  return jsonb_build_object('resultado', 'criada', 'convite', v_id);
end;
$$;

-- Importação (RF-323, RN-513): até 2.000 linhas numa transação; cada uma
-- numa subtransação, para a guarda do banco (ciclo, e-mail repetido na
-- corrida) virar erro da linha e não da importação.
create or replace function public.importar_usuarios(
  p_linhas jsonb, p_modo text, p_enviar boolean, p_confirmacao boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid  uuid := privado.entrar_na_administracao(p_id_correlacao);
  v_modo_conta text := case when coalesce((select i.convites_ativos from public.instalacao i limit 1), false)
                            then 'convite' else 'cadastro' end;
  v_l    jsonb;
  v_r    jsonb;
  v_c    jsonb := jsonb_build_object('criadas', 0, 'atualizadas', 0, 'ignoradas', 0, 'erros', 0);
  v_erros jsonb := '[]'::jsonb;
  v_convites bigint[] := '{}';
begin
  if p_modo is null or p_modo not in ('criar', 'criar_e_atualizar') or p_linhas is null
     or jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) not between 1 and 2000 then
    raise exception 'importação inválida' using errcode = '22023';
  end if;
  for v_l in select e from jsonb_array_elements(p_linhas) e loop
    if jsonb_typeof(v_l) <> 'object' or jsonb_typeof(v_l -> 'linha') <> 'number' then
      raise exception 'linha inválida' using errcode = '22023';
    end if;
    begin
      v_r := privado.importar_linha(v_l, p_modo, coalesce(p_enviar, false), coalesce(p_confirmacao, false), v_modo_conta, v_uid);
    exception
      when sqlstate '23514' then v_r := jsonb_build_object('resultado', 'erro', 'codigo', 'ciclo');
      when sqlstate '23505' then v_r := jsonb_build_object('resultado', 'erro', 'codigo', 'email_repetido');
      when sqlstate '22023' then v_r := jsonb_build_object('resultado', 'erro', 'codigo', 'campos');
    end;
    case v_r ->> 'resultado'
      when 'criada' then
        v_c := jsonb_set(v_c, '{criadas}', to_jsonb((v_c ->> 'criadas')::integer + 1));
        v_convites := v_convites || (v_r ->> 'convite')::bigint;
      when 'atualizada' then v_c := jsonb_set(v_c, '{atualizadas}', to_jsonb((v_c ->> 'atualizadas')::integer + 1));
      when 'ignorada' then v_c := jsonb_set(v_c, '{ignoradas}', to_jsonb((v_c ->> 'ignoradas')::integer + 1));
      else
        v_c := jsonb_set(v_c, '{erros}', to_jsonb((v_c ->> 'erros')::integer + 1));
        v_erros := v_erros || jsonb_build_array(jsonb_build_object('linha', (v_l ->> 'linha')::integer, 'codigo', v_r ->> 'codigo'));
    end case;
  end loop;
  perform privado.registrar_acao_de_pessoas('usuarios_importados', 'convites_usuario', 'lote',
                                            v_c || jsonb_build_object('modo', p_modo, 'envio_liberado', coalesce(p_enviar, false)));
  return v_c || jsonb_build_object('erros_por_linha', v_erros, 'convites', to_jsonb(v_convites),
                                   'envio_liberado', coalesce(p_enviar, false));
end;
$$;

revoke execute on function privado.email_livre(text, uuid), privado.email_valido(text),
  privado.importar_linha(jsonb, text, boolean, boolean, text, uuid)
  from public, anon, authenticated;

do $$
declare
  v_funcao text;
begin
  foreach v_funcao in array array[
    'public.trocar_email_usuario(uuid, text, uuid)', 'public.redefinir_mfa_usuario(uuid, uuid)',
    'public.reenviar_convite(bigint, uuid)', 'public.liberar_convites(bigint[], uuid)',
    'public.importar_usuarios(jsonb, text, boolean, boolean, uuid)']
  loop
    execute format('revoke execute on function %s from public, anon', v_funcao);
    execute format('grant execute on function %s to authenticated', v_funcao);
  end loop;
end;
$$;
