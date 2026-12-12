-- ---------------------------------------------------------------------
-- 20261219100000_cria_provisionamento_do_primeiro_administrador.sql
-- Spec 0020 (RF-H01 a RF-H08; PEND-210 e PEND-096; ADR 0019): as funções
-- que o seed (`scripts/seed.ts`) chama pela conexão direta do operador
-- (POSTGRES_URL_NON_POOLING, o dono das migrações) para criar o primeiro
-- administrador e gravar o espelho de FEEDSM_PERMITE_DEMO.
--
-- As barreiras moram aqui, não no script: quem tem a conexão do dono pode
-- chamar a função sem o seed, e ela recusa do mesmo jeito.
--
--   privado.estado_do_provisionamento(email): o que o seed precisa saber
--     ANTES de falar com o Auth (bootstrap, conta, perfil, outro
--     administrador, espelho da demonstração). Só leitura.
--   privado.conta_criada_pelo_seed(usuario): a conta do Auth nasceu do
--     convite do seed (metadado `feedsm_origem = 'seed'`, gravado pelo
--     `generateLink` com `options.data`) e nunca teve senha. É o que deixa
--     o seed retomar uma conta criada numa tentativa que falhou antes do
--     perfil, sem promover uma conta comum.
--   privado.provisionar_primeiro_administrador(usuario, nome): numa
--     transação, com a linha da instalação travada (dois seeds em série),
--     cria o perfil `origem = 'seed'` com a troca de senha pendente e o
--     papel `administrador`. O e-mail vem de auth.users, nunca de
--     parâmetro. Recusa (42501) com o bootstrap concluído, com outro
--     administrador ativo, com perfil existente que não é o do seed e com
--     conta que o seed não criou. Reexecução com o perfil do seed pendente:
--     'ja_existia', sem mudar nada.
--   privado.sincronizar_permite_demo(valor): grava
--     instalacao.permite_demo (PEND-096); devolve true quando mudou.
--
-- A trilha das linhas novas vem dos gatilhos de auditoria de perfis,
-- papeis_usuario e instalacao, com ator_tipo 'sistema' (sem auth.uid()).
--
-- Nenhuma execução para public, anon, authenticated nem service_role: a
-- sessão e a Data API não alcançam nenhuma das quatro (PRV05).
--
-- Dependência do Auth real, a verificar num projeto (PEND-235 proposta): o
-- `options.data` do `generateLink` de convite vai a
-- auth.users.raw_user_meta_data, e a conta convidada fica com
-- encrypted_password vazio até a pessoa definir a senha.
--
-- R10: só funções novas; nenhuma função existente é recriada (as provas
-- 31 a 38 continuam valendo). O código 0.18.2 não as chama. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.conta_criada_pelo_seed(p_usuario uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select coalesce(u.encrypted_password, '') = ''
       and coalesce(u.raw_user_meta_data ->> 'feedsm_origem', '') = 'seed'
      from auth.users u
     where u.id = p_usuario), false);
$$;

-- Administradores ativos, sem a exceção do lote de demonstração de
-- privado.administradores_ativos(): para o seed, qualquer perfil ativo com
-- o papel conta.
create or replace function privado.outros_administradores(p_usuario uuid) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
    from public.papeis_usuario pu
    join public.perfis p on p.id = pu.usuario_id
   where pu.papel = 'administrador' and p.ativo and p.anonimizado_em is null
     and p.id is distinct from p_usuario;
$$;

create or replace function privado.estado_do_provisionamento(p_email text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_conta uuid;
  v_perfil public.perfis;
  v_instalacao public.instalacao;
begin
  select * into v_instalacao from public.instalacao i where i.id;
  select u.id into v_conta from auth.users u where lower(u.email) = v_email order by u.created_at limit 1;
  if v_conta is not null then
    select * into v_perfil from public.perfis p where p.id = v_conta;
  end if;
  return jsonb_build_object(
    'instalacao', v_instalacao.id is not null,
    'bootstrap_concluido', v_instalacao.bootstrap_concluido_em is not null,
    'permite_demo', v_instalacao.permite_demo,
    'conta_id', v_conta,
    'conta_do_seed', v_conta is not null and privado.conta_criada_pelo_seed(v_conta),
    'outros_administradores', privado.outros_administradores(v_conta),
    'perfil', case when v_perfil.id is null then null else jsonb_build_object(
      'origem', v_perfil.origem,
      'ativo', v_perfil.ativo and v_perfil.anonimizado_em is null,
      'pendente', v_perfil.troca_de_senha_pendente,
      'administrador', exists (select 1 from public.papeis_usuario pu
                                where pu.usuario_id = v_perfil.id and pu.papel = 'administrador')) end);
end;
$$;

create or replace function privado.provisionar_primeiro_administrador(p_usuario uuid, p_nome text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_nome text := btrim(coalesce(p_nome, ''));
  v_bootstrap timestamptz;
  v_email text;
  v_perfil public.perfis;
begin
  -- A linha única da instalação, travada: dois seeds simultâneos em série.
  select i.bootstrap_concluido_em into v_bootstrap from public.instalacao i where i.id for update;
  if not found then
    raise exception 'instalação sem a linha de configuração' using errcode = '55000';
  end if;
  if v_bootstrap is not null then
    raise exception 'instalação já tem administrador; convide novos administradores pelo painel' using errcode = '42501';
  end if;
  if char_length(v_nome) not between 1 and 120 then
    raise exception 'nome do administrador fora do formato' using errcode = '22023';
  end if;
  select lower(u.email) into v_email from auth.users u where u.id = p_usuario;
  if v_email is null then
    raise exception 'conta do Auth não encontrada' using errcode = '42501';
  end if;

  select * into v_perfil from public.perfis p where p.id = p_usuario for update;
  if found then
    -- Reexecução: o perfil do seed, ainda pendente, fica como está.
    if v_perfil.origem = 'seed' and v_perfil.troca_de_senha_pendente and v_perfil.ativo
       and v_perfil.anonimizado_em is null
       and exists (select 1 from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel = 'administrador')
       and privado.outros_administradores(p_usuario) = 0 then
      return 'ja_existia';
    end if;
    -- O seed nunca promove nem mexe numa conta que já existe (RN-549).
    raise exception 'conta existente não é a do provisionamento' using errcode = '42501';
  end if;

  if privado.outros_administradores(p_usuario) > 0 then
    raise exception 'instalação já tem administrador; convide novos administradores pelo painel' using errcode = '42501';
  end if;
  if not privado.conta_criada_pelo_seed(p_usuario) then
    raise exception 'conta do Auth não foi criada pelo seed' using errcode = '42501';
  end if;

  perform set_config('feedsm.canal', 'sistema', true);
  insert into public.perfis (id, nome, email, origem, troca_de_senha_pendente)
  values (p_usuario, v_nome, v_email, 'seed', true);
  insert into public.papeis_usuario (usuario_id, papel) values (p_usuario, 'administrador');
  return 'criado';
end;
$$;

create or replace function privado.sincronizar_permite_demo(p_permite boolean) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_permite is null then
    raise exception 'valor do espelho ausente' using errcode = '22004';
  end if;
  perform set_config('feedsm.canal', 'sistema', true);
  update public.instalacao set permite_demo = p_permite where id and permite_demo is distinct from p_permite;
  return found;
end;
$$;

revoke execute on function privado.conta_criada_pelo_seed(uuid), privado.outros_administradores(uuid),
  privado.estado_do_provisionamento(text), privado.provisionar_primeiro_administrador(uuid, text),
  privado.sincronizar_permite_demo(boolean)
  from public, anon, authenticated, service_role;
