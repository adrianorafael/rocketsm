-- ---------------------------------------------------------------------
-- 20261220100000_cria_leituras_de_acesso_da_administracao.sql
-- Versão 0.20.0, spec 0021 (telas de pessoas da administração), migração 1
-- de 5: só funções novas de leitura, que o código 0.19.x não chama (R10).
--
-- 1. privado.segundo_fator_bloqueado(usuario): a regra do limitador que de
--    fato barra a pessoa (R0021-14): 50 ou mais linhas da chave do dia do
--    segundo fator nas últimas 24 horas, a mesma janela e o mesmo máximo
--    que privado.reservar_tentativa_de_limite aplica. Terceira porta do
--    prefixo, do 50 e das 24 horas (tests/unit/segundo-fator-teto.test.ts
--    confere contra LIMITES). Os dois desbloqueios apagam as linhas.
-- 2. public.contar_pessoas_por_estado(): ativo, convidado, desativado e
--    anonimizado, com a regra de estado de listar_usuarios (o convite sem
--    conta, pendente ou que falhou, conta como convidado).
-- 3. public.ultimos_acessos_de_usuarios(usuarios, convites): só dos ids
--    pedidos, até 20 de cada (mais que isso, 22023). O último acesso vem de
--    auth.users; o envio do convite, do convite mais recente da pessoa em
--    estado convidado; o estado, do convite sem conta (R0021-10, R0021-27).
-- 4. public.ler_acesso_de_usuario(usuario): cadastro, último acesso,
--    sessões válidas (sem fim vencido e depois do corte de sessões,
--    R0021-14), o fator TOTP verificado mais antigo e o bloqueio. P0002
--    para perfil inexistente.
--
-- As três leituras de `public` exigem o administrador ativo com MFA
-- satisfeito (a guarda de privado.entrar_na_administracao, sem o auditor
-- que privado.exigir_consulta_de_pessoas aceita, P-302), em duas linhas de
-- forma fixa que as Provas 51 e 52 tiram uma de cada vez; execução só de
-- `authenticated`. As colunas do Auth (sessions.not_after, last_sign_in_at,
-- mfa_factors) e a leitura delas pelo dono das migrações estão a verificar
-- num projeto (PEND-275). Nenhuma tabela, coluna ou check muda.
-- Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.segundo_fator_bloqueado(p_usuario uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) >= 50
    from public.eventos_limite e
   where e.chave = 'segundo_fator_dia:' || p_usuario::text
     and e.criado_em > now() - interval '24 hours';
$$;
revoke execute on function privado.segundo_fator_bloqueado(uuid) from public, anon, authenticated, service_role;

create or replace function public.contar_pessoas_por_estado() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  with estados as (
    select privado.estado_do_perfil(p) as estado from public.perfis p
    union all
    select 'convidado' from public.convites_usuario c
     where c.usuario_id is null and c.estado in ('pendente', 'falhou')
  )
  select jsonb_build_object(
           'ativo', count(*) filter (where e.estado = 'ativo'),
           'convidado', count(*) filter (where e.estado = 'convidado'),
           'desativado', count(*) filter (where e.estado = 'desativado'),
           'anonimizado', count(*) filter (where e.estado = 'anonimizado'))
    into v
    from estados e;
  return v;
end;
$$;

create or replace function public.ultimos_acessos_de_usuarios(p_usuarios uuid[], p_convites bigint[]) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_usuarios uuid[] := coalesce(p_usuarios, '{}');
  v_convites bigint[] := coalesce(p_convites, '{}');
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  if cardinality(v_usuarios) > 20 or cardinality(v_convites) > 20 then
    raise exception 'no máximo 20 de cada' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'pessoas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'ultimo_acesso', u.last_sign_in_at,
               'convite_enviado_em',
                 case when privado.estado_do_perfil(p) = 'convidado' then
                   (select c.enviado_em from public.convites_usuario c
                     where c.usuario_id = p.id
                     order by c.criado_em desc, c.id desc limit 1)
                 end) order by p.id)
        from public.perfis p
        left join auth.users u on u.id = p.id
       where p.id = any (v_usuarios)), '[]'::jsonb),
    'convites', coalesce((
      select jsonb_agg(jsonb_build_object('convite_id', c.id, 'estado', c.estado) order by c.id)
        from public.convites_usuario c
       where c.id = any (v_convites) and c.usuario_id is null and c.estado in ('pendente', 'falhou')), '[]'::jsonb));
end;
$$;

create or replace function public.ler_acesso_de_usuario(p_usuario uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.perfis;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  select * into v from public.perfis p where p.id = p_usuario;
  if not found then
    raise exception 'usuário não encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'cadastrado_em', v.criado_em,
    'ultimo_acesso', (select u.last_sign_in_at from auth.users u where u.id = p_usuario),
    'sessoes_abertas', (select count(*) from auth.sessions s
                         where s.user_id = p_usuario
                           and (s.not_after is null or s.not_after > now())
                           and (v.sessoes_encerradas_em is null or s.created_at > v.sessoes_encerradas_em)),
    'fator_desde', (select min(f.created_at) from auth.mfa_factors f
                     where f.user_id = p_usuario and f.factor_type::text = 'totp' and f.status::text = 'verified'),
    'segundo_fator_bloqueado', privado.segundo_fator_bloqueado(p_usuario));
end;
$$;

revoke execute on function public.contar_pessoas_por_estado() from public, anon, service_role;
revoke execute on function public.ultimos_acessos_de_usuarios(uuid[], bigint[]) from public, anon, service_role;
revoke execute on function public.ler_acesso_de_usuario(uuid) from public, anon, service_role;
grant execute on function public.contar_pessoas_por_estado() to authenticated;
grant execute on function public.ultimos_acessos_de_usuarios(uuid[], bigint[]) to authenticated;
grant execute on function public.ler_acesso_de_usuario(uuid) to authenticated;
