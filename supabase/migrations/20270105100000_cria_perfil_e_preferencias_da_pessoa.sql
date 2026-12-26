-- Spec 0030, fase A (RF-CP04 a RF-CP11, seção 6; Emenda do G1, E6 e E8): o
-- perfil e as preferências que a própria pessoa lê e grava.
--
-- R10: nada é apagado do esquema. A sessão perde o UPDATE direto das colunas
-- de perfil (o código anterior não as grava: quem grava é a administração, por
-- RPC), e a política do próprio perfil passa a exigir conta ativa e sessão
-- posterior ao corte.

-- ---------------------------------------------------------------------
-- 1. Regra do nome de exibição e do telefone (RF-CP06, RF-CP07)
-- ---------------------------------------------------------------------
-- Porta gêmea de lib/dominio/conta/perfil.ts, provadas pelas fixtures de
-- tests/fixtures/conta-casos.json. Devolve o nome do campo recusado, ou nulo.
-- Vazio ou nulo é sempre aceito (apaga). Classes explícitas, nunca \d, \s
-- nem [[:cntrl:]], para as duas portas contarem igual.
create or replace function privado.perfil_invalido(p_nome_exibicao text, p_telefone text)
returns text
language sql immutable
set search_path = ''
as $$
  select case
    when p_nome_exibicao <> '' and (
           char_length(p_nome_exibicao) < 2 or char_length(p_nome_exibicao) > 60
        or p_nome_exibicao ~ '@'
        or p_nome_exibicao ~ '[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\U000E0000-\U000E007F]'
        or p_nome_exibicao ~ '^[\u0020\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]|[\u0020\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]$'
      ) then 'nome_exibicao'
    when p_telefone <> '' and (
           p_telefone !~ '^[0-9 +()-]{8,30}$'
        or char_length(regexp_replace(p_telefone, '[^0-9]', '', 'g')) < 8
      ) then 'telefone'
  end
$$;
revoke execute on function privado.perfil_invalido(text, text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. Valores antigos (Emenda do G1, E6)
-- ---------------------------------------------------------------------
-- São dados derivados: sem o nome de exibição vale o nome; sem o fuso vale o
-- da instalação. O telefone não é apagado (cadastrado pela administração) e só
-- é conferido quando mudar. A trilha do gatilho de perfis registra.
update public.perfis p set nome_exibicao = null
 where p.nome_exibicao is not null and privado.perfil_invalido(p.nome_exibicao, null) is not null;
update public.perfis p set fuso = null
 where p.fuso is not null and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p.fuso);

-- ---------------------------------------------------------------------
-- 3. A sessão grava só tema e densidade direto (seção 6.1)
-- ---------------------------------------------------------------------
revoke update (telefone, nome_exibicao, foto_caminho, fuso, pagina_inicial, painel_inicial, portal_inicial_id)
  on public.perfis from authenticated;

drop policy if exists perfis_update_proprio on public.perfis;
create policy perfis_update_proprio on public.perfis
  for update to authenticated
  using (id = (select auth.uid()) and (select privado.usuario_ativo()))
  with check (id = (select auth.uid()) and (select privado.usuario_ativo()));

-- ---------------------------------------------------------------------
-- 4. Leituras da própria pessoa (RF-CP04, RF-CP10, RF-CP11, RF-CP17)
-- ---------------------------------------------------------------------
-- Nenhuma recebe o id de outra pessoa. Forma fixa, lida por esquema Zod
-- estrito em lib/dados/minha-conta.ts: chave nova exige o esquema no mesmo
-- commit. O perfil isolado de demonstração só lê o que é do próprio lote.
create or replace function public.ler_meu_perfil()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_demo boolean;
  v jsonb;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  v_demo := privado.perfil_demo_isolado();
  select jsonb_build_object(
           'nome', p.nome, 'email', p.email, 'nome_exibicao', p.nome_exibicao, 'telefone', p.telefone,
           'cargo', p.cargo, 'departamento', p.departamento, 'localidade', p.localidade,
           'gestor', (select g.nome from public.perfis g
                       where g.id = p.gestor_id and g.anonimizado_em is null
                         and (not v_demo or g.lote_demo_id is not null)),
           'papeis', coalesce((select jsonb_agg(u.papel order by u.papel)
                                 from public.papeis_usuario u where u.usuario_id = p.id), '[]'::jsonb),
           'grupos', coalesce((select jsonb_agg(jsonb_build_object('nome', g.nome, 'coordenador', m.eh_coordenador)
                                                order by g.nome, g.id)
                                 from public.membros_grupo m join public.grupos g on g.id = m.grupo_id
                                where m.usuario_id = p.id and g.ativo
                                  and (not v_demo or g.lote_demo_id is not null)), '[]'::jsonb),
           'preferencias', jsonb_build_object(
              'pagina_inicial', p.pagina_inicial, 'portal_inicial_id', p.portal_inicial_id,
              'tema', p.tema, 'densidade', p.densidade, 'fuso', p.fuso),
           'portais', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'slug', o.slug, 'nome', o.nome)
                                                 order by o.padrao desc, o.nome, o.id)
                                  from public.portais o
                                 where o.ativo and privado.alcanca_portal(o.id)
                                   and (not v_demo or o.lote_demo_id is not null)), '[]'::jsonb))
    into v
    from public.perfis p where p.id = v_uid;
  return v;
end;
$$;
revoke execute on function public.ler_meu_perfil() from public, anon, service_role;
grant execute on function public.ler_meu_perfil() to authenticated;

-- Tema e densidade para os cookies, gravados na entrada (RF-CP10). Sem
-- conferir o MFA de propósito: a entrada lê antes do segundo fator, e a
-- resposta é só a aparência da própria pessoa.
create or replace function public.ler_minha_aparencia()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  return (select jsonb_build_object('tema', p.tema, 'densidade', p.densidade)
            from public.perfis p where p.id = auth.uid());
end;
$$;
revoke execute on function public.ler_minha_aparencia() from public, anon, service_role;
grant execute on function public.ler_minha_aparencia() to authenticated;

-- Fusos por região geográfica, mais UTC (E6). A tela ainda filtra os que o
-- Intl do servidor não aceita.
create or replace function public.listar_fusos()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  return jsonb_build_object('fusos', coalesce((
    select jsonb_agg(z.name order by z.name) from pg_catalog.pg_timezone_names z
     where z.name ~ '^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)/' or z.name = 'UTC'),
    '[]'::jsonb));
end;
$$;
revoke execute on function public.listar_fusos() from public, anon, service_role;
grant execute on function public.listar_fusos() to authenticated;

-- Contador da TELA-041: a mesma fonte e a mesma janela de exportar_meus_dados.
create or replace function public.minhas_exportacoes()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_usadas integer;
  v_libera timestamptz;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  select count(*) into v_usadas from public.acessos_dado_pessoal a
   where a.leitor_id = v_uid and a.titular_id = v_uid and a.recurso = 'direito_titular'
     and a.referencia = 'exportacao' and a.acessado_em > now() - interval '24 hours';
  if v_usadas >= 3 then
    select a.acessado_em + interval '24 hours' into v_libera from public.acessos_dado_pessoal a
     where a.leitor_id = v_uid and a.titular_id = v_uid and a.recurso = 'direito_titular'
       and a.referencia = 'exportacao' and a.acessado_em > now() - interval '24 hours'
     order by a.acessado_em desc offset 2 limit 1;
  end if;
  return jsonb_build_object('usadas', v_usadas, 'limite', 3, 'libera_em', v_libera);
end;
$$;
revoke execute on function public.minhas_exportacoes() from public, anon, service_role;
grant execute on function public.minhas_exportacoes() to authenticated;

-- ---------------------------------------------------------------------
-- 5. Gravação do perfil (RF-CP05, RF-CP06)
-- ---------------------------------------------------------------------
-- Um campo é conferido só quando muda (E6): valor antigo fora da regra não
-- impede salvar o outro. A recusa traz o nome do campo no detail.
create or replace function public.salvar_meu_perfil(p_nome_exibicao text, p_telefone text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_nome text := nullif(p_nome_exibicao, '');
  v_fone text := nullif(p_telefone, '');
  v_cabe boolean;
  v public.perfis;
  v_campo text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('meu_perfil:' || v_uid::text, 60, 10, false) l;
  if not v_cabe then
    raise exception 'limite de gravações' using errcode = '54000';
  end if;
  select * into v from public.perfis p where p.id = v_uid for no key update;
  v_campo := privado.perfil_invalido(
    case when v_nome is distinct from v.nome_exibicao then v_nome end,
    case when v_fone is distinct from v.telefone then v_fone end);
  if v_campo is not null then
    raise exception 'valor inválido' using errcode = '22023', detail = v_campo;
  end if;
  if v_nome is distinct from v.nome_exibicao or v_fone is distinct from v.telefone then
    update public.perfis set nome_exibicao = v_nome, telefone = v_fone where id = v_uid;
  end if;
  return jsonb_build_object('salvo', true);
end;
$$;
revoke execute on function public.salvar_meu_perfil(text, text) from public, anon, service_role;
grant execute on function public.salvar_meu_perfil(text, text) to authenticated;
