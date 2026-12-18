-- ---------------------------------------------------------------------
-- 20261225100300_trava_administradores_nas_acoes_de_conta.sql
-- PEND-358 (spec 0021, emenda da PEND-358, RF-D12c; revisão da 0.21.2,
-- R0212-01).
--
-- Cópias inteiras das últimas cópias vigentes das outras RPCs que podem
-- tirar um administrador ativo, com a trava dos administradores
-- (privado.travar_se_administrador, 20261225100000) como primeira
-- instrução, quando a pessoa tem o papel: antes da guarda de quem age e de
-- qualquer trava de linha.
--   - desativar_usuario (20261220100300): a guarda saiu do `declare` para
--     o corpo, depois da trava; quem foi desativado ou perdeu o papel
--     enquanto esperava recebe 42501;
--   - o invólucro public.anonimizar_titular (20261220100300), antes da
--     guarda do administrador em aal2 e da trava da linha do titular.
--     privado.anonimizar_titular (20261212100300, que a Prova 14 remove)
--     não é recriada: a trava fica em quem a chama, e a retenção só a chama
--     para perfil desativado, que o gatilho não conta;
--   - cancelar_convite (20261211100100): o convidado com a troca de senha
--     pendente já tem perfil ativo e os papéis do convite e conta como
--     administrador ativo; a conta do convite é lida sem trava, antes da
--     trava da linha do convite.
-- A Prova 50 tira daqui a reautenticação; a 94, as linhas da trava.
-- R10: mesmas assinaturas, parâmetros, respostas e grants. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261220100300 (PEND-358: a trava dos administradores no começo).
create or replace function public.desativar_usuario(p_usuario uuid, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid;
  v public.perfis;
  v_repasse jsonb := jsonb_build_object('aprovacoes_repassadas', 0, 'aprovacoes_sem_substituto', 0);
begin
  -- PEND-358: a trava antes da guarda e de qualquer trava de linha.
  perform privado.travar_se_administrador(p_usuario);
  v_uid := privado.entrar_na_administracao(p_id_correlacao);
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

-- Cópia de 20261220100300, só o invólucro (PEND-358: a trava dos administradores no começo).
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
  -- PEND-358: a trava antes da guarda e de qualquer trava de linha.
  perform privado.travar_se_administrador(p_titular);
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

-- Cópia de 20261211100100 (PEND-358: a trava dos administradores no começo).
create or replace function public.cancelar_convite(p_convite bigint, p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.convites_usuario;
begin
  -- PEND-358: a conta do convite, lida sem trava; a trava antes da guarda e
  -- de qualquer trava de linha.
  perform privado.travar_se_administrador((select c.usuario_id from public.convites_usuario c where c.id = p_convite));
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
