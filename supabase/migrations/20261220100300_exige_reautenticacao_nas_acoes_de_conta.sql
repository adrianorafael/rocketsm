-- ---------------------------------------------------------------------
-- 20261220100300_exige_reautenticacao_nas_acoes_de_conta.sql
-- Versão 0.20.0, spec 0021, migração 4 de 5 (RF-D20 e RF-D23).
--
-- Cópias inteiras das últimas cópias vigentes das RPCs que concedem ou
-- tomam conta privilegiada (administrador ou auditor, P-315), menos
-- definir_papeis_usuario (migração 3) e o desbloqueio (migração 5). Cada
-- uma chama privado.exigir_reautenticacao (migração 2) depois da guarda do
-- administrador que já existe, numa linha só, e, nas condicionais, dentro
-- do `if` da condição:
--   - redefinir_mfa_usuario (20261212100000): sempre;
--   - trocar_email_usuario (20261212100000): a pessoa tem administrador ou
--     auditor;
--   - importar_usuarios (20261212100000): alguma linha de p_linhas tem
--     administrador ou auditor nos papéis (conferido antes do laço;
--     privado.importar_linha não é recriada e nunca muda papéis de perfil
--     existente);
--   - liberar_convites (20261212100000): algum convite liberado tem
--     administrador ou auditor;
--   - reenviar_convite (20261212100000): o convite tem administrador ou
--     auditor (R0021-19);
--   - convidar_usuario (20261211100100): os papéis pedidos têm
--     administrador ou auditor;
--   - reativar_usuario (20261211100100): a pessoa tem administrador ou
--     auditor. PEND-300 (R0021-52): ao reativar, corta as sessões da pessoa
--     (privado.cortar_sessoes), como desativar já faz: a sessão aberta entre
--     o corte da desativação e a entrega do banimento sobrevive ao
--     banimento, e não pode sobreviver à reativação;
--   - desativar_usuario (20261216100200): a pessoa tem administrador ou
--     auditor;
--   - public.anonimizar_titular (20261208100200), só o invólucro: a pessoa
--     tem administrador ou auditor, depois de todas as recusas de entrada
--     (R0021-32). privado.anonimizar_titular (20261212100300, que a Prova 14
--     remove) não é recriada.
-- As funções de `privado` que o tique e o operador chamam pela conexão do
-- dono não passam por esta conferência.
--
-- A Prova 50 tira a chamada deste arquivo e das migrações 3 e 5. Nenhuma
-- prova remove ou sabota as migrações de onde saem estas cópias.
-- R10: mesmas assinaturas, parâmetros e respostas; o único efeito novo é a
-- recusa 28R01 ou 28R02 no caso privilegiado (e o corte de sessões ao
-- reativar, que não muda a resposta). Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261212100000: sempre.
create or replace function public.redefinir_mfa_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.exigir_administrador_aal2();
  v_corte timestamptz;
begin
  perform privado.exigir_reautenticacao();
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

-- Cópia de 20261212100000: a pessoa privilegiada.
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
  if exists (select 1 from public.papeis_usuario u
              where u.usuario_id = p_usuario and u.papel in ('administrador', 'auditor')) then
    perform privado.exigir_reautenticacao();
  end if;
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

-- Cópia de 20261212100000: alguma linha privilegiada.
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
  if exists (select 1 from jsonb_array_elements(p_linhas) e
              where jsonb_typeof(e) = 'object' and jsonb_typeof(e -> 'papeis') = 'array'
                and exists (select 1 from jsonb_array_elements(e -> 'papeis') x
                             where jsonb_typeof(x) = 'string' and x #>> '{}' in ('administrador', 'auditor'))) then
    perform privado.exigir_reautenticacao();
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

-- Cópia de 20261212100000: algum convite liberado privilegiado.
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
  if exists (select 1 from public.convites_usuario c
              where c.id = any (p_convites) and c.estado = 'pendente' and not c.envio_liberado
                and c.papeis && array['administrador', 'auditor']::text[]) then
    perform privado.exigir_reautenticacao();
  end if;
  update public.convites_usuario set envio_liberado = true
   where id = any (p_convites) and estado = 'pendente' and not envio_liberado;
  get diagnostics n = row_count;
  perform privado.registrar_acao_de_pessoas('convites_liberados', 'convites_usuario', 'lote',
                                            jsonb_build_object('liberados', n));
  return jsonb_build_object('liberados', n);
end;
$$;

-- Cópia de 20261212100000: o convite privilegiado (R0021-19).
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
  if v.papeis && array['administrador', 'auditor']::text[] then
    perform privado.exigir_reautenticacao();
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

-- Cópia de 20261211100100: os papéis pedidos privilegiados.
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
  if v_papeis && array['administrador', 'auditor']::text[] then
    perform privado.exigir_reautenticacao();
  end if;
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

-- Cópia de 20261211100100: a pessoa privilegiada; corta as sessões ao reativar (PEND-300).
create or replace function public.reativar_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.perfis;
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  if exists (select 1 from public.papeis_usuario u
              where u.usuario_id = p_usuario and u.papel in ('administrador', 'auditor')) then
    perform privado.exigir_reautenticacao();
  end if;
  v := privado.perfil_para_gravar(p_usuario);
  if not v.ativo then
    update public.perfis set ativo = true, desativado_em = null where id = p_usuario;
    -- PEND-300: a sessão aberta antes do banimento não sobrevive à reativação.
    perform privado.cortar_sessoes(p_usuario);
    insert into public.pendencias_contas (tipo, usuario_id) values ('desbanir', p_usuario);
  end if;
  return jsonb_build_object('id', p_usuario, 'ativo', true);
end;
$$;

-- Cópia de 20261216100200: a pessoa privilegiada.
create or replace function public.desativar_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := privado.entrar_na_administracao(p_id_correlacao);
  v public.perfis;
  v_repasse jsonb := jsonb_build_object('aprovacoes_repassadas', 0, 'aprovacoes_sem_substituto', 0);
begin
  if exists (select 1 from public.papeis_usuario u
              where u.usuario_id = p_usuario and u.papel in ('administrador', 'auditor')) then
    perform privado.exigir_reautenticacao();
  end if;
  if p_usuario = v_uid then
    raise exception 'a própria conta' using errcode = '42501';
  end if;
  v := privado.perfil_para_gravar(p_usuario);
  if v.ativo then
    -- O gatilho trg_perfis_ultimo_administrador recusa o último administrador (23514).
    update public.perfis set ativo = false, desativado_em = now() where id = p_usuario;
    perform privado.cortar_sessoes(p_usuario);
    insert into public.pendencias_contas (tipo, usuario_id) values ('banir', p_usuario);
    perform privado.avisar_desativacao(p_usuario);
  end if;
  -- Também na repetição: APR criada para a pessoa depois da desativação.
  v_repasse := privado.repassar_aprovacoes(p_usuario);
  return jsonb_build_object('id', p_usuario, 'ativo', false) || privado.pendencias_da_pessoa(p_usuario) || v_repasse;
end;
$$;

-- Cópia de 20261208100200, só o invólucro de public: o titular privilegiado.
create or replace function public.anonimizar_titular(
  p_titular uuid, p_confirmacao text, p_pedido_id bigint default null, p_motivo text default null,
  p_id_correlacao uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid;
  v_email  text;
  v_anon   timestamptz;
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_res    jsonb;
begin
  v_uid := privado.exigir_administrador_aal2();
  perform privado.marcar_correlacao(p_id_correlacao);
  if p_titular is null or p_titular = v_uid then
    raise exception 'titular inválido' using errcode = '22023';
  end if;
  if char_length(v_motivo) not between 10 and 300 then
    raise exception 'motivo de 10 a 300 caracteres' using errcode = '22023';
  end if;
  select p.email, p.anonimizado_em into v_email, v_anon from public.perfis p where p.id = p_titular for update;
  if not found then
    raise exception 'titular não encontrado' using errcode = 'P0002';
  end if;
  if v_anon is not null then
    raise exception 'titular já anonimizado' using errcode = '23514';
  end if;
  if lower(btrim(coalesce(p_confirmacao, ''))) <> lower(v_email) then
    raise exception 'confirmação não confere' using errcode = '22023';
  end if;
  if p_pedido_id is not null then
    perform 1 from public.solicitacoes_titular s
     where s.id = p_pedido_id and s.titular_id = p_titular and s.tipo in ('eliminacao', 'anonimizacao')
       and s.estado in ('recebida', 'em_analise')
     for update;
    if not found then
      raise exception 'pedido não encontrado' using errcode = 'P0002';
    end if;
  end if;
  -- Spec 0021 (R0021-19, R0021-32): titular privilegiado, a reautenticação recente.
  if exists (select 1 from public.papeis_usuario u where u.usuario_id = p_titular and u.papel in ('administrador', 'auditor')) then
    perform privado.exigir_reautenticacao();
  end if;
  v_res := privado.anonimizar_titular(p_titular, now(), 'administrador', p_pedido_id, v_motivo);
  if v_res ->> 'estado' = 'bloqueado' then
    raise exception 'titular com registro aberto' using errcode = '23514', detail = (v_res -> 'registros')::text;
  end if;
  if p_pedido_id is not null then
    update public.solicitacoes_titular
       set estado = 'atendida', atendida_por = v_uid, atendida_em = now(),
           resposta = 'Pedido atendido por anonimização: os dados que identificam a pessoa foram trocados por um '
                      || 'pseudônimo. Os registros de atendimento ficam guardados pelo prazo da política de retenção '
                      || '(art. 16, I e II, da LGPD), sem identificar a pessoa.'
     where id = p_pedido_id;
  end if;
  return v_res;
end;
$$;
