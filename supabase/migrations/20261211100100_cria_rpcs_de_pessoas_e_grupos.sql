-- ---------------------------------------------------------------------
-- 20261211100100_cria_rpcs_de_pessoas_e_grupos.sql
-- Spec 0011: RPCs de pessoas, estrutura, grupos, papéis, sessões e
-- consulta (RF-U01 a RF-U18) e as funções da etapa `contas` do tique
-- (RF-U12).
--
-- Gravação: security definer; confere auth.uid(), conta ativa, MFA
-- satisfeito e o papel administrador (que já exclui o perfil do lote em
-- instalação mista, REV-029); nos membros, também o coordenador do grupo.
-- A sessão não tem insert nem update nas tabelas de pessoas e grupos (ADR
-- 0036 proposta). As guardas de dados de 20261211100000 valem por baixo.
-- Leitura: security definer só para administrador e auditor, porque
-- devolvem contagens e colunas que a RLS de cada um não monta.
-- Etapa `contas`: funções de privado sem execute para ninguém além do
-- dono; a conexão dos jobs (POSTGRES_URL) as chama (ADR 0025, item 3).
--
-- SQLSTATE (lib/dados/administracao.ts traduz): P0002 não encontrado;
-- 40001 trava; 22023 entrada inválida; 23503 referência inexistente;
-- 23505 nome ou e-mail repetido; 23514 regra do banco; 55000 finalidade em
-- uso; 42501 permissão.
--
-- R10: só funções novas. Idempotente.
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 1. Apoio
-- ---------------------------------------------------------------------
-- Entrada da gravação: administrador ativo com MFA satisfeito.
create or replace function privado.entrar_na_administracao(p_id_correlacao uuid) returns uuid
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  return auth.uid();
end;
$$;

-- Entrada da consulta: administrador ou auditor ativo com MFA satisfeito.
create or replace function privado.exigir_consulta_de_pessoas() returns void
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()
     or not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
end;
$$;

-- Linha ACAO da administração de pessoas (sem nome, e-mail nem conteúdo).
create or replace function privado.registrar_acao_de_pessoas(p_acao text, p_tabela text, p_registro text, p_depois jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, canal, id_correlacao)
  values (auth.uid(), case when auth.uid() is null then 'sistema' else 'usuario' end, p_tabela, p_registro, 'ACAO',
          p_acao, p_depois, case when auth.uid() is null then 'sistema' else 'app' end, privado.id_correlacao_atual());
$$;

-- Aviso no aplicativo (o e-mail espera os modelos de mensagem, RF-340).
create or replace function privado.avisar_pessoas(p_destinatarios uuid[], p_titulo text, p_texto text) returns void
language sql security definer set search_path = ''
as $$
  insert into public.notificacoes_app (destinatario_id, titulo, texto)
  select distinct d, left(p_titulo, 200), left(p_texto, 1000)
    from unnest(coalesce(p_destinatarios, '{}')) d
    join public.perfis p on p.id = d and p.ativo and p.anonimizado_em is null;
$$;

-- Perfil travado para gravar; anonimizado ou inexistente é 404.
create or replace function privado.perfil_para_gravar(p_usuario uuid) returns public.perfis
language plpgsql set search_path = ''
as $$
declare
  v public.perfis;
begin
  select * into v from public.perfis p where p.id = p_usuario for update;
  if not found or v.anonimizado_em is not null then
    raise exception 'usuário não encontrado' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

-- Corte das sessões (RF-U04): o banco recusa a sessão antiga
-- (20261211100200) e as linhas do Auth somem, para a renovação falhar. O
-- privilégio do dono das migrações em auth.sessions no projeto hospedado
-- fica a verificar; sem ele, vale só o corte.
create or replace function privado.cortar_sessoes(p_usuario uuid) returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  v timestamptz := clock_timestamp();
begin
  update public.perfis set sessoes_encerradas_em = v where id = p_usuario;
  if to_regclass('auth.sessions') is not null then
    begin
      execute 'delete from auth.sessions where user_id = $1' using p_usuario;
    exception when insufficient_privilege then
      null;
    end;
  end if;
  return v;
end;
$$;

-- Registros abertos em que a pessoa é responsável e aprovações pendentes dela.
create or replace function privado.pendencias_da_pessoa(p_usuario uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'registros_abertos', (select count(*) from public.tarefas t
                           where t.responsavel_id = p_usuario and not privado.estado_terminal(t.tipo, t.estado)),
    'aprovacoes_pendentes', (select count(*) from public.aprovacoes a
                              where a.aprovador_id = p_usuario and a.estado = 'pendente'));
$$;

-- Lista de papéis gravável: sem `solicitante` (implícito), sem repetição.
create or replace function privado.papeis_validos(p_papeis text[]) returns text[]
language plpgsql immutable set search_path = ''
as $$
declare
  v text[];
begin
  select coalesce(array_agg(distinct p order by p), '{}') into v from unnest(coalesce(p_papeis, '{}')) p;
  if not v <@ array['agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor']::text[] then
    raise exception 'papel desconhecido' using errcode = '22023';
  end if;
  if not privado.papeis_combinam(v) then
    raise exception 'auditor não combina com papel de escrita' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- Texto opcional aparado: vazio vira nulo; acima do limite é 22023.
create or replace function privado.texto_opcional(p_texto text, p_maximo integer) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := nullif(btrim(p_texto), '');
begin
  if char_length(v) > p_maximo then
    raise exception 'texto longo' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- Campos do perfil comuns ao cadastro e à edição.
create or replace function privado.conferir_campos_de_pessoa(
  p_nome text, p_fuso text, p_departamento_id bigint, p_localizacao_id bigint, p_gestor_id uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if char_length(coalesce(btrim(p_nome), '')) not between 1 and 120 then
    raise exception 'nome inválido' using errcode = '22023';
  end if;
  if nullif(btrim(p_fuso), '') is not null and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = btrim(p_fuso)) then
    raise exception 'fuso inválido' using errcode = '22023';
  end if;
  if p_departamento_id is not null and not exists (select 1 from public.departamentos d where d.id = p_departamento_id and d.ativo) then
    raise exception 'departamento inválido' using errcode = '22023';
  end if;
  if p_localizacao_id is not null and not exists (select 1 from public.localizacoes l where l.id = p_localizacao_id and l.ativo) then
    raise exception 'localização inválida' using errcode = '22023';
  end if;
  if p_gestor_id is not null and not exists (select 1 from public.perfis g where g.id = p_gestor_id and g.ativo and g.anonimizado_em is null) then
    raise exception 'gestor inválido' using errcode = '22023';
  end if;
end;
$$;

-- Grupos de um pedido de conta: [{grupo_id, coordenador}], ativos, sem repetição.
create or replace function privado.grupos_do_convite(p_grupos jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v jsonb;
begin
  if p_grupos is null then
    return '[]'::jsonb;
  end if;
  if jsonb_typeof(p_grupos) <> 'array' or jsonb_array_length(p_grupos) > 50
     or exists (select 1 from jsonb_array_elements(p_grupos) e
                 where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'grupo_id') <> 'number') then
    raise exception 'grupos inválidos' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('grupo_id', g, 'coordenador', c) order by g), '[]') into v
    from (select (e ->> 'grupo_id')::bigint as g, bool_or(coalesce((e ->> 'coordenador')::boolean, false)) as c
            from jsonb_array_elements(p_grupos) e group by 1) x;
  if exists (select 1 from jsonb_array_elements(v) e
              where not exists (select 1 from public.grupos g where g.id = (e ->> 'grupo_id')::bigint and g.ativo)) then
    raise exception 'grupo inválido' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Usuários (RF-U01 a RF-U05)
-- ---------------------------------------------------------------------
create or replace function public.salvar_usuario(
  p_usuario uuid, p_atualizado_em timestamptz, p_nome text, p_telefone text, p_cargo text,
  p_departamento_id bigint, p_localizacao_id bigint, p_gestor_id uuid, p_fuso text, p_vip boolean,
  p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.perfis;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v := privado.perfil_para_gravar(p_usuario);
  if v.atualizado_em is distinct from p_atualizado_em then
    raise exception 'perfil alterado' using errcode = '40001';
  end if;
  perform privado.conferir_campos_de_pessoa(p_nome, p_fuso, p_departamento_id, p_localizacao_id, p_gestor_id);
  if p_gestor_id is not null and (p_gestor_id = p_usuario
       or privado.gestor_cria_ciclo(p_usuario, privado.cadeia_de_gestores(p_gestor_id))) then
    raise exception 'ciclo de gestores' using errcode = '23514';
  end if;
  update public.perfis p
     set nome = btrim(p_nome),
         telefone = privado.texto_opcional(p_telefone, 30),
         cargo = privado.texto_opcional(p_cargo, 120),
         departamento_id = p_departamento_id,
         departamento = (select d.nome from public.departamentos d where d.id = p_departamento_id),
         localizacao_id = p_localizacao_id,
         localidade = (select l.nome from public.localizacoes l where l.id = p_localizacao_id),
         gestor_id = p_gestor_id,
         fuso = nullif(btrim(p_fuso), ''),
         vip = coalesce(p_vip, false)
   where p.id = p_usuario
  returning * into v;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em);
end;
$$;

create or replace function public.convidar_usuario(
  p_nome text, p_email text, p_telefone text, p_cargo text, p_departamento_id bigint, p_localizacao_id bigint,
  p_gestor_id uuid, p_fuso text, p_vip boolean, p_papeis text[], p_grupos jsonb, p_confirmacao boolean,
  p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v_email text := lower(btrim(p_email));
  v_papeis text[];
  v_id bigint;
  v_modo text;
begin
  if v_email is null or char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'e-mail inválido' using errcode = '22023';
  end if;
  perform privado.conferir_campos_de_pessoa(p_nome, p_fuso, p_departamento_id, p_localizacao_id, p_gestor_id);
  v_papeis := privado.papeis_validos(p_papeis);
  if v_papeis && array['administrador', 'auditor']::text[] and not coalesce(p_confirmacao, false) then
    raise exception 'confirmação ausente' using errcode = '22023';
  end if;
  if exists (select 1 from public.perfis p where lower(p.email) = v_email and p.anonimizado_em is null)
     or exists (select 1 from public.convites_usuario c
                 where lower(c.email) = v_email and c.estado in ('pendente', 'enviado', 'falhou')) then
    raise exception 'e-mail já cadastrado' using errcode = '23505';
  end if;
  v_modo := case when coalesce((select i.convites_ativos from public.instalacao i limit 1), false) then 'convite' else 'cadastro' end;
  insert into public.convites_usuario (email, nome, telefone, cargo, departamento_id, localizacao_id, gestor_id, fuso,
                                       vip, papeis, grupos, modo, criado_por)
  values (v_email, btrim(p_nome), privado.texto_opcional(p_telefone, 30), privado.texto_opcional(p_cargo, 120),
          p_departamento_id, p_localizacao_id, p_gestor_id, nullif(btrim(p_fuso), ''), coalesce(p_vip, false),
          v_papeis, privado.grupos_do_convite(p_grupos), v_modo, v_uid)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'modo', v_modo, 'estado', 'pendente');
end;
$$;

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
  update public.convites_usuario set estado = 'pendente', tentativas = 0, reservado_ate = null, ultimo_erro = null
   where id = p_convite;
  return jsonb_build_object('id', p_convite, 'estado', 'pendente');
end;
$$;

create or replace function public.cancelar_convite(p_convite bigint, p_id_correlacao uuid default null) returns jsonb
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
  if v.estado = 'cancelado' then
    return jsonb_build_object('id', p_convite, 'estado', 'cancelado');
  end if;
  if v.usuario_id is not null then
    -- A conta já existe: só cancela enquanto a pessoa não definiu a senha.
    if not exists (select 1 from public.perfis p where p.id = v.usuario_id and p.troca_de_senha_pendente) then
      raise exception 'convite já aceito' using errcode = '23514';
    end if;
    update public.perfis set ativo = false, desativado_em = now() where id = v.usuario_id and ativo;
    perform privado.cortar_sessoes(v.usuario_id);
    insert into public.pendencias_contas (tipo, usuario_id) values ('banir', v.usuario_id);
  end if;
  update public.convites_usuario set estado = 'cancelado', reservado_ate = null where id = p_convite;
  return jsonb_build_object('id', p_convite, 'estado', 'cancelado');
end;
$$;

create or replace function public.desativar_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v public.perfis;
begin
  if p_usuario = v_uid then
    raise exception 'a própria conta' using errcode = '42501';
  end if;
  v := privado.perfil_para_gravar(p_usuario);
  if v.ativo then
    -- O gatilho trg_perfis_ultimo_administrador recusa o último administrador (23514).
    update public.perfis set ativo = false, desativado_em = now() where id = p_usuario;
    perform privado.cortar_sessoes(p_usuario);
    insert into public.pendencias_contas (tipo, usuario_id) values ('banir', p_usuario);
  end if;
  return jsonb_build_object('id', p_usuario, 'ativo', false) || privado.pendencias_da_pessoa(p_usuario);
end;
$$;

create or replace function public.reativar_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.perfis;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  v := privado.perfil_para_gravar(p_usuario);
  if not v.ativo then
    update public.perfis set ativo = true, desativado_em = null where id = p_usuario;
    insert into public.pendencias_contas (tipo, usuario_id) values ('desbanir', p_usuario);
  end if;
  return jsonb_build_object('id', p_usuario, 'ativo', true);
end;
$$;

create or replace function public.encerrar_sessoes_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v_corte timestamptz;
begin
  if p_usuario = v_uid then
    raise exception 'a própria conta' using errcode = '42501';
  end if;
  perform privado.perfil_para_gravar(p_usuario);
  v_corte := privado.cortar_sessoes(p_usuario);
  perform privado.registrar_acao_de_pessoas('sessoes_encerradas_pelo_administrador', 'perfis', p_usuario::text,
                                            jsonb_build_object('encerradas_em', v_corte));
  return jsonb_build_object('id', p_usuario, 'encerradas_em', v_corte);
end;
$$;

create or replace function public.definir_papeis_usuario(
  p_usuario uuid, p_papeis text[], p_confirmacao boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v_novos text[] := privado.papeis_validos(p_papeis);
  v_atuais text[];
  v_admin_mudou boolean;
  v_nome text;
  v_cortou boolean := false;
begin
  perform privado.perfil_para_gravar(p_usuario);
  select coalesce(array_agg(pu.papel order by pu.papel), '{}') into v_atuais
    from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante';
  if exists (select 1 from unnest(v_novos) n where n in ('administrador', 'auditor') and not n = any (v_atuais))
     and not coalesce(p_confirmacao, false) then
    raise exception 'confirmação ausente' using errcode = '22023';
  end if;
  delete from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante' and not pu.papel = any (v_novos);
  insert into public.papeis_usuario (usuario_id, papel, concedido_por)
  select p_usuario, n, v_uid from unnest(v_novos) n
  on conflict (usuario_id, papel) do nothing;
  v_admin_mudou := ('administrador' = any (v_atuais)) <> ('administrador' = any (v_novos));
  if v_admin_mudou and p_usuario <> v_uid then
    perform privado.cortar_sessoes(p_usuario);
    v_cortou := true;
  end if;
  if v_admin_mudou or (('auditor' = any (v_atuais)) <> ('auditor' = any (v_novos))) then
    select p.nome into v_nome from public.perfis p where p.id = p_usuario;
    perform privado.avisar_pessoas(
      array(select pu.usuario_id from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
             where pu.papel = 'administrador' and p.ativo and pu.usuario_id <> v_uid),
      'Papéis de administração alterados',
      format('Os papéis de %s agora são: %s.', v_nome,
             coalesce(nullif(array_to_string(v_novos, ', '), ''), 'solicitante')));
  end if;
  return jsonb_build_object('id', p_usuario, 'papeis', to_jsonb(v_novos), 'sessoes_encerradas', v_cortou);
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Estrutura organizacional (RF-U06)
-- ---------------------------------------------------------------------
create or replace function public.salvar_departamento(
  p_id bigint, p_atualizado_em timestamptz, p_nome text, p_gestor_id uuid, p_ativo boolean,
  p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.departamentos;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if char_length(coalesce(btrim(p_nome), '')) not between 1 and 120 then
    raise exception 'nome inválido' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.departamentos (nome, gestor_id, ativo) values (btrim(p_nome), p_gestor_id, coalesce(p_ativo, true))
    returning * into v;
  else
    select * into v from public.departamentos d where d.id = p_id for update;
    if not found then
      raise exception 'departamento não encontrado' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'departamento alterado' using errcode = '40001';
    end if;
    update public.departamentos set nome = btrim(p_nome), gestor_id = p_gestor_id, ativo = coalesce(p_ativo, true)
     where id = p_id returning * into v;
    -- O texto de quem já está ligado acompanha o nome (R10).
    update public.perfis set departamento = v.nome where departamento_id = v.id and departamento is distinct from v.nome;
  end if;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em);
end;
$$;

create or replace function public.salvar_localizacao(
  p_id bigint, p_atualizado_em timestamptz, p_nome text, p_ativo boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.localizacoes;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if char_length(coalesce(btrim(p_nome), '')) not between 1 and 120 then
    raise exception 'nome inválido' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.localizacoes (nome, ativo) values (btrim(p_nome), coalesce(p_ativo, true)) returning * into v;
  else
    select * into v from public.localizacoes l where l.id = p_id for update;
    if not found then
      raise exception 'localização não encontrada' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'localização alterada' using errcode = '40001';
    end if;
    update public.localizacoes set nome = btrim(p_nome), ativo = coalesce(p_ativo, true) where id = p_id returning * into v;
    update public.perfis set localidade = v.nome where localizacao_id = v.id and localidade is distinct from v.nome;
  end if;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em);
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Grupos, membros, acesso por tipo e acesso sensível (RF-U08 a RF-U11)
-- ---------------------------------------------------------------------
create or replace function privado.registros_abertos_do_grupo(p_grupo bigint) returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.tarefas t
   where t.grupo_atribuido_id = p_grupo and not privado.estado_terminal(t.tipo, t.estado);
$$;

create or replace function public.salvar_grupo(
  p_id bigint, p_atualizado_em timestamptz, p_nome text, p_descricao text, p_finalidade text, p_email text,
  p_pai_id bigint, p_visivel_para_grupo_pai boolean, p_restrito boolean, p_calendario_id bigint,
  p_definicao_sla_padrao_id bigint, p_canal_chat text, p_canal_slack_id text, p_ativo boolean, p_confirmacao boolean,
  p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.grupos;
  v_abertos integer := 0;
  v_canal text := coalesce(p_canal_chat, 'nenhum');
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if char_length(coalesce(btrim(p_nome), '')) not between 1 and 120
     or coalesce(p_finalidade, '') not in ('atendimento', 'aprovacao', 'cab')
     or v_canal not in ('nenhum', 'slack', 'teams')
     or (v_canal = 'slack' and coalesce(p_canal_slack_id, '') !~ '^[A-Z0-9]{8,20}$') then
    raise exception 'grupo inválido' using errcode = '22023';
  end if;
  if p_id is not null then
    select * into v from public.grupos g where g.id = p_id for update;
    if not found then
      raise exception 'grupo não encontrado' using errcode = 'P0002';
    end if;
    if v.atualizado_em is distinct from p_atualizado_em then
      raise exception 'grupo alterado' using errcode = '40001';
    end if;
  end if;
  -- Teams: a URL cifrada vem da tela de integrações (spec 0012); aqui só se mantém.
  if v_canal = 'teams' and (p_id is null or v.canal_chat <> 'teams') then
    raise exception 'canal do Teams pelas integrações' using errcode = '22023';
  end if;
  -- Ligar "restrito" pede a confirmação (painel 3.2).
  if coalesce(p_restrito, false) and (p_id is null or not v.restrito) and not coalesce(p_confirmacao, false) then
    raise exception 'confirmação ausente' using errcode = '22023';
  end if;
  if p_id is not null then
    -- Desativar com registros abertos pede a confirmação (RN-520).
    if v.ativo and not coalesce(p_ativo, true) then
      v_abertos := privado.registros_abertos_do_grupo(p_id);
      if v_abertos > 0 and not coalesce(p_confirmacao, false) then
        raise exception 'confirmação ausente' using errcode = '22023';
      end if;
    end if;
    if p_finalidade <> v.finalidade
       and (exists (select 1 from public.tarefas t where t.grupo_atribuido_id = p_id)
            or exists (select 1 from public.aprovacoes a where a.grupo_aprovacao_id = p_id)) then
      raise exception 'finalidade em uso' using errcode = '55000';
    end if;
  end if;
  if p_id is null then
    insert into public.grupos (nome, descricao, finalidade, email, pai_id, visivel_para_grupo_pai, restrito, calendario_id,
                               definicao_sla_padrao_id, canal_chat, canal_slack_id, ativo)
    values (btrim(p_nome), privado.texto_opcional(p_descricao, 500), p_finalidade, privado.texto_opcional(p_email, 254),
            p_pai_id, coalesce(p_visivel_para_grupo_pai, false), coalesce(p_restrito, false), p_calendario_id,
            p_definicao_sla_padrao_id, v_canal, case when v_canal = 'slack' then p_canal_slack_id end, coalesce(p_ativo, true))
    returning * into v;
  else
    update public.grupos
       set nome = btrim(p_nome), descricao = privado.texto_opcional(p_descricao, 500), finalidade = p_finalidade,
           email = privado.texto_opcional(p_email, 254), pai_id = p_pai_id,
           visivel_para_grupo_pai = coalesce(p_visivel_para_grupo_pai, false), restrito = coalesce(p_restrito, false),
           calendario_id = p_calendario_id, definicao_sla_padrao_id = p_definicao_sla_padrao_id, canal_chat = v_canal,
           canal_slack_id = case when v_canal = 'slack' then p_canal_slack_id else v.canal_slack_id end,
           ativo = coalesce(p_ativo, true)
     where id = p_id
    returning * into v;
  end if;
  return jsonb_build_object('id', v.id, 'atualizado_em', v.atualizado_em, 'registros_abertos', v_abertos);
end;
$$;

-- Quem gere os membros: o administrador, ou o coordenador do grupo para
-- membros sem a marca (RN-522; divergência 8 da spec 0011).
create or replace function privado.entrar_nos_membros(p_grupo bigint, p_usuario uuid, p_coordenador boolean,
                                                      p_id_correlacao uuid) returns boolean
language plpgsql set search_path = ''
as $$
declare
  v_admin boolean;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  v_admin := privado.tem_papel('administrador');
  if not v_admin and not (privado.tem_papel('coordenador') and privado.coordena_grupo(p_grupo)
                          and not coalesce(p_coordenador, false)
                          and not exists (select 1 from public.membros_grupo m
                                           where m.grupo_id = p_grupo and m.usuario_id = p_usuario and m.eh_coordenador)) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  perform privado.marcar_correlacao(p_id_correlacao);
  return v_admin;
end;
$$;

create or replace function public.incluir_membro_grupo(
  p_grupo bigint, p_usuario uuid, p_coordenador boolean, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_grupo public.grupos;
  v_novo boolean;
  v_nome text;
begin
  perform privado.entrar_nos_membros(p_grupo, p_usuario, p_coordenador, p_id_correlacao);
  select * into v_grupo from public.grupos g where g.id = p_grupo;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  if not v_grupo.ativo
     or not exists (select 1 from public.perfis p where p.id = p_usuario and p.ativo and p.anonimizado_em is null) then
    raise exception 'grupo inativo ou pessoa inativa' using errcode = '22023';
  end if;
  v_novo := not exists (select 1 from public.membros_grupo m where m.grupo_id = p_grupo and m.usuario_id = p_usuario);
  insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
  values (p_grupo, p_usuario, coalesce(p_coordenador, false))
  on conflict (grupo_id, usuario_id) do update set eh_coordenador = excluded.eh_coordenador
   where public.membros_grupo.eh_coordenador is distinct from excluded.eh_coordenador;
  -- RN-531: inclusão em grupo restrito avisa os coordenadores dele.
  if v_novo and v_grupo.restrito then
    select p.nome into v_nome from public.perfis p where p.id = p_usuario;
    perform privado.avisar_pessoas(
      array(select m.usuario_id from public.membros_grupo m
             where m.grupo_id = p_grupo and m.eh_coordenador and m.usuario_id not in (p_usuario, auth.uid())),
      'Nova pessoa em grupo restrito', format('%s foi incluída no grupo restrito %s.', v_nome, v_grupo.nome));
  end if;
  return jsonb_build_object('grupo_id', p_grupo, 'usuario_id', p_usuario, 'coordenador', coalesce(p_coordenador, false));
end;
$$;

create or replace function public.retirar_membro_grupo(p_grupo bigint, p_usuario uuid, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform privado.entrar_nos_membros(p_grupo, p_usuario, false, p_id_correlacao);
  delete from public.membros_grupo m where m.grupo_id = p_grupo and m.usuario_id = p_usuario;
  if not found then
    raise exception 'membro não encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object('grupo_id', p_grupo, 'usuario_id', p_usuario);
end;
$$;

-- RF-327: tipo -> nível. Tipo ausente fica como está; `atender_atribuidos`
-- (o padrão) apaga a linha.
create or replace function public.definir_acessos_grupo(p_grupo bigint, p_acessos jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if not exists (select 1 from public.grupos g where g.id = p_grupo) then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  if p_acessos is null or jsonb_typeof(p_acessos) <> 'object'
     or exists (select 1 from jsonb_each(p_acessos) e
                 where e.key not in ('requisicao', 'item_requisicao', 'tarefa_catalogo', 'incidente', 'tarefa_incidente',
                                     'problema', 'tarefa_problema', 'mudanca', 'tarefa_mudanca', 'artigo')
                    or jsonb_typeof(e.value) <> 'string'
                    or e.value #>> '{}' not in ('nenhum', 'ler_atribuidos', 'atender_atribuidos', 'ler_todos')) then
    raise exception 'acessos inválidos' using errcode = '22023';
  end if;
  delete from public.acessos_grupo_tipo a
   using jsonb_each_text(p_acessos) e
   where a.grupo_id = p_grupo and a.tipo = e.key and e.value = 'atender_atribuidos';
  insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel)
  select p_grupo, e.key, e.value from jsonb_each_text(p_acessos) e where e.value <> 'atender_atribuidos'
  on conflict (grupo_id, tipo) do update set nivel = excluded.nivel
   where public.acessos_grupo_tipo.nivel is distinct from excluded.nivel;
  return jsonb_build_object('grupo_id', p_grupo, 'niveis', privado.niveis_do_grupo(p_grupo));
end;
$$;

-- Os dez tipos com o nível efetivo (o padrão quando não há linha).
create or replace function privado.niveis_do_grupo(p_grupo bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_object_agg(t.tipo, coalesce(a.nivel, 'atender_atribuidos'))
    from (values ('requisicao'), ('item_requisicao'), ('tarefa_catalogo'), ('incidente'), ('tarefa_incidente'),
                 ('problema'), ('tarefa_problema'), ('mudanca'), ('tarefa_mudanca'), ('artigo')) t (tipo)
    left join public.acessos_grupo_tipo a on a.grupo_id = p_grupo and a.tipo = t.tipo;
$$;

-- RF-330: grupos com acesso sensível do item sensível. A lista vale para
-- os registros que nascerem (RN-525: é copiada para grupos_sensiveis_tarefa).
create or replace function public.definir_grupos_sensiveis_item(p_item bigint, p_grupos bigint[], p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_novos bigint[];
  v_antes bigint[];
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if not exists (select 1 from public.itens_catalogo i where i.id = p_item) then
    raise exception 'item não encontrado' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.itens_catalogo i where i.id = p_item and i.sensivel) then
    raise exception 'item não sensível' using errcode = '23514';
  end if;
  select coalesce(array_agg(distinct g order by g), '{}') into v_novos from unnest(coalesce(p_grupos, '{}')) g;
  if cardinality(v_novos) > 50 or exists (select 1 from unnest(v_novos) g
       where not exists (select 1 from public.grupos x where x.id = g and x.ativo and x.finalidade = 'atendimento')) then
    raise exception 'grupos inválidos' using errcode = '22023';
  end if;
  select coalesce(array_agg(s.grupo_id order by s.grupo_id), '{}') into v_antes
    from public.grupos_acesso_sensivel s where s.item_catalogo_id = p_item;
  delete from public.grupos_acesso_sensivel s where s.item_catalogo_id = p_item and not s.grupo_id = any (v_novos);
  insert into public.grupos_acesso_sensivel (item_catalogo_id, grupo_id)
  select p_item, g from unnest(v_novos) g
   where not exists (select 1 from public.grupos_acesso_sensivel s where s.item_catalogo_id = p_item and s.grupo_id = g);
  if v_antes is distinct from v_novos then
    -- RF-330: a mudança da lista fica em destaque na trilha.
    perform privado.registrar_acao_de_pessoas('acesso_sensivel_alterado', 'itens_catalogo', p_item::text,
                                              jsonb_build_object('antes', to_jsonb(v_antes), 'depois', to_jsonb(v_novos)));
  end if;
  return jsonb_build_object('item_id', p_item, 'grupos', to_jsonb(v_novos));
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Consulta (RF-U13 a RF-U18): administrador e auditor
-- ---------------------------------------------------------------------
-- Estado do perfil na lista: anonimizado, desativado, convidado (conta
-- criada, senha ainda não definida) ou ativo.
create or replace function privado.estado_do_perfil(p public.perfis) returns text
language sql stable set search_path = ''
as $$
  select case when p.anonimizado_em is not null then 'anonimizado'
              when not p.ativo then 'desativado'
              when p.troca_de_senha_pendente and p.origem in ('convite', 'manual', 'csv') then 'convidado'
              else 'ativo' end;
$$;

create or replace function public.listar_usuarios(
  p_termo text default null, p_papel text default null, p_grupo bigint default null, p_estado text default null,
  p_origem text default null, p_limite integer default 20, p_deslocamento integer default 0) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_termo text := nullif(lower(btrim(p_termo)), '');
  v jsonb;
begin
  perform privado.exigir_consulta_de_pessoas();
  if p_limite not between 1 and 100 or p_deslocamento < 0 or char_length(v_termo) > 120 then
    raise exception 'filtros inválidos' using errcode = '22023';
  end if;
  with linhas as (
    select p.id::text as id, null::bigint as convite_id, p.nome, p.email, privado.estado_do_perfil(p) as estado, p.origem,
           p.departamento, coalesce((select array_agg(pu.papel order by pu.papel) from public.papeis_usuario pu
                                      where pu.usuario_id = p.id and pu.papel <> 'solicitante'), '{}') as papeis,
           coalesce((select array_agg(m.grupo_id order by m.grupo_id) from public.membros_grupo m
                      where m.usuario_id = p.id), '{}') as grupos,
           p.criado_em
      from public.perfis p
    union all
    select null, c.id, c.nome, c.email, 'convidado', case c.modo when 'convite' then 'convite' else 'manual' end,
           (select d.nome from public.departamentos d where d.id = c.departamento_id), c.papeis,
           coalesce(array(select (e ->> 'grupo_id')::bigint from jsonb_array_elements(c.grupos) e), '{}'), c.criado_em
      from public.convites_usuario c
     where c.usuario_id is null and c.estado in ('pendente', 'falhou')
  ), filtradas as (
    select * from linhas l
     where (v_termo is null or lower(l.nome) like '%' || v_termo || '%' or lower(l.email) like '%' || v_termo || '%')
       and (p_papel is null or (p_papel = 'solicitante') or p_papel = any (l.papeis))
       and (p_grupo is null or p_grupo = any (l.grupos))
       and (p_estado is null or l.estado = p_estado)
       and (p_origem is null or l.origem = p_origem)
  )
  select jsonb_build_object(
    'total', (select count(*) from filtradas),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'convite_id', f.convite_id, 'nome', f.nome,
                                         'email', f.email, 'estado', f.estado, 'origem', f.origem,
                                         'departamento', f.departamento, 'papeis', to_jsonb(f.papeis),
                                         'grupos', to_jsonb(f.grupos)) order by lower(f.nome), f.id, f.convite_id)
                         from (select * from filtradas order by lower(nome), id, convite_id
                               limit p_limite offset p_deslocamento) f), '[]'::jsonb))
    into v;
  return v;
end;
$$;

create or replace function public.ler_usuario(p_usuario uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  p public.perfis;
  v_convite public.convites_usuario;
begin
  perform privado.exigir_consulta_de_pessoas();
  select * into p from public.perfis x where x.id = p_usuario;
  if not found then
    raise exception 'usuário não encontrado' using errcode = 'P0002';
  end if;
  select * into v_convite from public.convites_usuario c
   where c.usuario_id = p_usuario and c.estado <> 'cancelado' order by c.id desc limit 1;
  return jsonb_build_object(
    'id', p.id, 'nome', p.nome, 'email', p.email, 'telefone', p.telefone, 'cargo', p.cargo,
    'departamento_id', p.departamento_id, 'departamento', p.departamento,
    'localizacao_id', p.localizacao_id, 'localidade', p.localidade,
    'gestor', (select jsonb_build_object('id', g.id, 'nome', g.nome) from public.perfis g where g.id = p.gestor_id),
    'fuso', p.fuso, 'vip', p.vip, 'ativo', p.ativo, 'estado', privado.estado_do_perfil(p), 'origem', p.origem,
    'desativado_em', p.desativado_em, 'sessoes_encerradas_em', p.sessoes_encerradas_em,
    'atualizado_em', p.atualizado_em,
    'papeis', coalesce((select jsonb_agg(pu.papel order by pu.papel) from public.papeis_usuario pu
                         where pu.usuario_id = p.id and pu.papel <> 'solicitante'), '[]'::jsonb),
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'coordenador', m.eh_coordenador)
                                         order by g.nome)
                          from public.membros_grupo m join public.grupos g on g.id = m.grupo_id
                         where m.usuario_id = p.id), '[]'::jsonb),
    'convite', case when v_convite.id is null then null
                    else jsonb_build_object('id', v_convite.id, 'estado', v_convite.estado, 'modo', v_convite.modo,
                                            'criado_em', v_convite.criado_em, 'enviado_em', v_convite.enviado_em) end,
    'ultimo_administrador', exists (select 1 from public.papeis_usuario pu
                                     where pu.usuario_id = p.id and pu.papel = 'administrador')
                            and p.ativo and privado.administradores_ativos() = 1)
    || privado.pendencias_da_pessoa(p.id);
end;
$$;

create or replace function public.listar_grupos() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.exigir_consulta_de_pessoas();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', g.id, 'nome', g.nome, 'finalidade', g.finalidade, 'pai_id', g.pai_id,
             'visivel_para_grupo_pai', g.visivel_para_grupo_pai, 'restrito', g.restrito, 'ativo', g.ativo,
             'membros', (select count(*) from public.membros_grupo m where m.grupo_id = g.id),
             'coordenadores', (select count(*) from public.membros_grupo m where m.grupo_id = g.id and m.eh_coordenador))
           order by coalesce((select lower(x.nome) from public.grupos x where x.id = g.pai_id), lower(g.nome)),
                    g.pai_id nulls first, lower(g.nome))
      from public.grupos g), '[]'::jsonb);
end;
$$;

create or replace function public.ler_grupo(p_grupo bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.grupos;
begin
  perform privado.exigir_consulta_de_pessoas();
  select * into g from public.grupos x where x.id = p_grupo;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', g.id, 'nome', g.nome, 'descricao', g.descricao, 'finalidade', g.finalidade, 'email', g.email,
    'pai_id', g.pai_id, 'visivel_para_grupo_pai', g.visivel_para_grupo_pai, 'restrito', g.restrito, 'ativo', g.ativo,
    'calendario_id', g.calendario_id, 'definicao_sla_padrao_id', g.definicao_sla_padrao_id,
    'canal_chat', g.canal_chat, 'canal_slack_id', g.canal_slack_id, 'atualizado_em', g.atualizado_em,
    'tem_filhos', exists (select 1 from public.grupos f where f.pai_id = g.id),
    'registros_abertos', privado.registros_abertos_do_grupo(g.id),
    'membros', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'ativo', p.ativo,
                                                             'coordenador', m.eh_coordenador) order by lower(p.nome))
                           from public.membros_grupo m join public.perfis p on p.id = m.usuario_id
                          where m.grupo_id = g.id), '[]'::jsonb),
    'niveis', privado.niveis_do_grupo(g.id),
    'itens_sensiveis', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nome', i.nome) order by lower(i.nome))
                                   from public.grupos_acesso_sensivel s join public.itens_catalogo i on i.id = s.item_catalogo_id
                                  where s.grupo_id = g.id), '[]'::jsonb));
end;
$$;

create or replace function public.listar_estrutura() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.exigir_consulta_de_pessoas();
  return jsonb_build_object(
    'departamentos', coalesce((select jsonb_agg(jsonb_build_object(
                                  'id', d.id, 'nome', d.nome, 'ativo', d.ativo, 'atualizado_em', d.atualizado_em,
                                  'gestor', (select jsonb_build_object('id', g.id, 'nome', g.nome)
                                               from public.perfis g where g.id = d.gestor_id),
                                  'pessoas', (select count(*) from public.perfis p where p.departamento_id = d.id and p.ativo))
                                order by lower(d.nome)) from public.departamentos d), '[]'::jsonb),
    'localizacoes', coalesce((select jsonb_agg(jsonb_build_object(
                                 'id', l.id, 'nome', l.nome, 'ativo', l.ativo, 'atualizado_em', l.atualizado_em,
                                 'pessoas', (select count(*) from public.perfis p where p.localizacao_id = l.id and p.ativo))
                               order by lower(l.nome)) from public.localizacoes l), '[]'::jsonb));
end;
$$;

create or replace function public.matriz_de_acessos() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.exigir_consulta_de_pessoas();
  return coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'ativo', g.ativo,
                                                       'niveis', privado.niveis_do_grupo(g.id)) order by lower(g.nome))
                     from public.grupos g where g.finalidade = 'atendimento'), '[]'::jsonb);
end;
$$;

create or replace function public.contagem_por_papel() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.exigir_consulta_de_pessoas();
  return jsonb_build_object('solicitante', (select count(*) from public.perfis p where p.ativo and p.anonimizado_em is null))
    || coalesce((select jsonb_object_agg(x.papel, x.n) from (
         select pu.papel, count(*) as n from public.papeis_usuario pu join public.perfis p on p.id = pu.usuario_id
          where p.ativo and p.anonimizado_em is null and pu.papel <> 'solicitante' group by pu.papel) x), '{}'::jsonb);
end;
$$;

-- Motivos pelos quais a pessoa (a sessão atual, já trocada) alcança o registro.
create or replace function privado.motivos_de_acesso(p_tarefa bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with t as (select * from public.tarefas x where x.id = p_tarefa),
  eu as (select (select auth.uid()) as uid, privado.papeis_atuais() as papeis, privado.meus_grupos_diretos() as diretos,
                privado.meus_grupos() as todos, privado.acessos_atribuidos('ler') as alcance)
  select coalesce(jsonb_agg(m order by o), '[]'::jsonb) from (
    select 1 as o, jsonb_build_object('regra', 'papel', 'papel', pp) as m
      from eu, unnest(eu.papeis) pp where pp in ('administrador', 'auditor')
    union all
    select 2, jsonb_build_object('regra', 'solicitante') from t, eu where t.solicitante_id = eu.uid
    union all
    select 3, jsonb_build_object('regra', 'participante', 'papel', p.papel)
      from t, eu join public.participantes_tarefa p on p.usuario_id = eu.uid
     where p.tarefa_id = t.id and p.papel <> 'solicitante'
    union all
    select 4, jsonb_build_object('regra', 'responsavel') from t, eu where t.responsavel_id = eu.uid
    union all
    select 5, jsonb_build_object('regra', 'grupo', 'grupo', g.nome,
                                 'nivel', (select a.nivel from public.acessos_grupo_tipo a where a.grupo_id = g.id and a.tipo = t.tipo))
      from t, eu join public.grupos g on true where g.id = t.grupo_atribuido_id and g.id = any (eu.diretos)
    union all
    select 6, jsonb_build_object('regra', 'heranca', 'grupo', g.nome, 'pai', pai.nome)
      from t, eu join public.grupos g on true join public.grupos pai on true
     where g.id = t.grupo_atribuido_id and pai.id = g.pai_id and not g.id = any (eu.diretos) and g.id = any (eu.todos)
    union all
    select 7, jsonb_build_object('regra', 'ler_todos', 'grupo', g.nome)
      from t, eu join public.acessos_grupo_tipo a on true join public.grupos g on g.id = a.grupo_id
     where a.grupo_id = any (eu.todos) and a.tipo = t.tipo and a.nivel = 'ler_todos'
    union all
    select 8, jsonb_build_object('regra', 'gestor_de_mudancas')
      from t, eu where t.tipo in ('mudanca', 'tarefa_mudanca') and 'gestor_de_mudancas' = any (eu.papeis)
    union all
    select 9, jsonb_build_object('regra', 'tarefa_filha', 'registro', f.numero, 'grupo', g.nome, 'tipo_pai', t.tipo)
      from t, eu join public.tarefas f on true left join public.grupos g on g.id = f.grupo_atribuido_id
     where f.pai_id = t.id and f.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
       and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (eu.alcance) or f.responsavel_id = eu.uid)
    union all
    select 10, jsonb_build_object('regra', 'item_da_requisicao', 'registro', r.numero, 'grupo', g.nome)
      from t, eu join public.tarefas r on true left join public.grupos g on g.id = r.grupo_atribuido_id
     where t.tipo = 'requisicao' and r.pai_id = t.id
       and ((r.grupo_atribuido_id::text || ':' || r.tipo) = any (eu.alcance) or r.responsavel_id = eu.uid)
    union all
    select 11, jsonb_build_object('regra', 'pai', 'registro', pai.numero, 'grupo', g.nome)
      from t, eu join public.tarefas pai on true left join public.grupos g on g.id = pai.grupo_atribuido_id
     where pai.id = t.pai_id and t.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
       and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (eu.alcance) or pai.responsavel_id = eu.uid)
    union all
    select 12, jsonb_build_object('regra', 'aprovador')
      from t, eu where exists (select 1 from public.aprovacoes a where a.tarefa_id = t.id and a.aprovador_id = eu.uid)
    union all
    select 13, jsonb_build_object('regra', 'trava_sensivel') from t where t.sensivel and not privado.passa_trava_sensivel(t.id)
  ) x;
$$;

-- RF-329: "Por que esta pessoa vê este registro?". As funções da RLS rodam
-- com a identidade da pessoa: os claims da transação são trocados aqui e
-- restaurados antes de devolver (o corte de sessões não entra na conta).
create or replace function public.explicar_acesso(p_pessoa uuid, p_numero text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_claims text := current_setting('request.jwt.claims', true);
  t public.tarefas;
  v_mostra_titulo boolean;
  v_ve boolean;
  v_atende boolean;
  v_motivos jsonb;
begin
  perform privado.exigir_consulta_de_pessoas();
  select * into t from public.tarefas x where x.numero = upper(btrim(p_numero));
  if not found or not exists (select 1 from public.perfis p where p.id = p_pessoa) then
    raise exception 'pessoa ou registro não encontrado' using errcode = 'P0002';
  end if;
  -- RN-525: o administrador vê só número, tipo e estado do sensível que não alcança.
  v_mostra_titulo := privado.passa_trava_sensivel(t.id);
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_pessoa, 'role', 'authenticated', 'aal', 'aal2',
                       'amr', jsonb_build_array(jsonb_build_object('method', 'password',
                                                                   'timestamp', extract(epoch from now()))))::text, true);
  v_ve := privado.pode_ver_tarefa(t.id);
  v_atende := privado.pode_atender_tarefa(t.id);
  v_motivos := privado.motivos_de_acesso(t.id);
  perform set_config('request.jwt.claims', coalesce(v_claims, ''), true);
  return jsonb_build_object('numero', t.numero, 'tipo', t.tipo, 'estado', t.estado, 'sensivel', t.sensivel,
                            'titulo', case when v_mostra_titulo then t.titulo end,
                            've', v_ve, 'atende', v_atende, 'motivos', v_motivos);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Etapa `contas` do tique (RF-U12): só a conexão dos jobs
-- ---------------------------------------------------------------------
create or replace function privado.reservar_convites(p_lote integer, p_reserva_seg integer)
returns table (id bigint, email text, nome text, modo text, usuario_id uuid, tentativas smallint)
language sql security definer set search_path = ''
as $$
  update public.convites_usuario c
     set reservado_ate = now() + make_interval(secs => p_reserva_seg)
    from (select x.id from public.convites_usuario x
           where x.estado = 'pendente' and (x.reservado_ate is null or x.reservado_ate < now())
           order by x.criado_em, x.id limit p_lote for update skip locked) r
   where c.id = r.id
  returning c.id, c.email, c.nome, c.modo, c.usuario_id, c.tentativas;
$$;

-- A conta existe no Auth: cria o perfil (na primeira vez), os papéis e os
-- grupos numa transação, e marca o convite como enviado.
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
            c.fuso, c.vip, case c.modo when 'convite' then 'convite' else 'manual' end, true);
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

-- Falha: devolve à fila; na quinta, `falhou` (o administrador reenvia).
create or replace function privado.falhar_convite(p_convite bigint, p_erro text) returns void
language sql security definer set search_path = ''
as $$
  update public.convites_usuario
     set tentativas = tentativas + 1, reservado_ate = null, ultimo_erro = left(p_erro, 40),
         estado = case when tentativas + 1 >= 5 then 'falhou' else estado end
   where id = p_convite and estado = 'pendente';
$$;

create or replace function privado.reservar_pendencias_contas(p_lote integer, p_reserva_seg integer)
returns table (id bigint, tipo text, usuario_id uuid, tentativas smallint)
language sql security definer set search_path = ''
as $$
  update public.pendencias_contas c
     set reservado_ate = now() + make_interval(secs => p_reserva_seg)
    from (select x.id from public.pendencias_contas x
           where x.estado = 'pendente' and (x.reservado_ate is null or x.reservado_ate < now())
           order by x.id limit p_lote for update skip locked) r
   where c.id = r.id
  returning c.id, c.tipo, c.usuario_id, c.tentativas;
$$;

create or replace function privado.concluir_pendencia_conta(p_id bigint, p_ok boolean, p_erro text default null)
returns boolean
language sql security definer set search_path = ''
as $$
  update public.pendencias_contas
     set estado = case when p_ok then 'concluida' when tentativas + 1 >= 5 then 'falhou' else 'pendente' end,
         tentativas = tentativas + case when p_ok then 0 else 1 end,
         concluido_em = case when p_ok then now() end, reservado_ate = null,
         ultimo_erro = case when p_ok then null else left(p_erro, 40) end
   where id = p_id and estado = 'pendente'
  returning true;
$$;

-- ---------------------------------------------------------------------
-- 7. Privilégios
-- ---------------------------------------------------------------------
revoke execute on function
  privado.entrar_na_administracao(uuid), privado.exigir_consulta_de_pessoas(),
  privado.registrar_acao_de_pessoas(text, text, text, jsonb), privado.avisar_pessoas(uuid[], text, text),
  privado.perfil_para_gravar(uuid), privado.cortar_sessoes(uuid), privado.pendencias_da_pessoa(uuid),
  privado.papeis_validos(text[]), privado.texto_opcional(text, integer),
  privado.conferir_campos_de_pessoa(text, text, bigint, bigint, uuid), privado.grupos_do_convite(jsonb),
  privado.registros_abertos_do_grupo(bigint), privado.entrar_nos_membros(bigint, uuid, boolean, uuid),
  privado.niveis_do_grupo(bigint), privado.estado_do_perfil(public.perfis), privado.motivos_de_acesso(bigint),
  privado.reservar_convites(integer, integer), privado.concluir_convite(bigint, uuid), privado.falhar_convite(bigint, text),
  privado.reservar_pendencias_contas(integer, integer), privado.concluir_pendencia_conta(bigint, boolean, text)
  from public, anon, authenticated;

do $$
declare
  v_funcao text;
begin
  foreach v_funcao in array array[
    'public.salvar_usuario(uuid, timestamptz, text, text, text, bigint, bigint, uuid, text, boolean, uuid)',
    'public.convidar_usuario(text, text, text, text, bigint, bigint, uuid, text, boolean, text[], jsonb, boolean, uuid)',
    'public.reenviar_convite(bigint, uuid)', 'public.cancelar_convite(bigint, uuid)',
    'public.desativar_usuario(uuid, uuid)', 'public.reativar_usuario(uuid, uuid)',
    'public.encerrar_sessoes_usuario(uuid, uuid)', 'public.definir_papeis_usuario(uuid, text[], boolean, uuid)',
    'public.salvar_departamento(bigint, timestamptz, text, uuid, boolean, uuid)',
    'public.salvar_localizacao(bigint, timestamptz, text, boolean, uuid)',
    'public.salvar_grupo(bigint, timestamptz, text, text, text, text, bigint, boolean, boolean, bigint, bigint, text, text, boolean, boolean, uuid)',
    'public.incluir_membro_grupo(bigint, uuid, boolean, uuid)', 'public.retirar_membro_grupo(bigint, uuid, uuid)',
    'public.definir_acessos_grupo(bigint, jsonb, uuid)', 'public.definir_grupos_sensiveis_item(bigint, bigint[], uuid)',
    'public.listar_usuarios(text, text, bigint, text, text, integer, integer)', 'public.ler_usuario(uuid)',
    'public.listar_grupos()', 'public.ler_grupo(bigint)', 'public.listar_estrutura()', 'public.matriz_de_acessos()',
    'public.contagem_por_papel()', 'public.explicar_acesso(uuid, text)']
  loop
    execute format('revoke execute on function %s from public, anon', v_funcao);
    execute format('grant execute on function %s to authenticated', v_funcao);
  end loop;
end;
$$;
