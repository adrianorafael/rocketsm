-- ---------------------------------------------------------------------
-- 20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql
-- Fecha o risco residual 1 da spec 0003 (RN-508, RN-547, RN-519).
--
-- Antes desta migração, quem chamasse public.concluir_definicao_de_senha()
-- direto pela Data API zerava a própria marca de troca pendente (e, no
-- convite do primeiro administrador, concluía o bootstrap) sem ter trocado a
-- senha provisória. E public.registrar_evento_de_acesso('login') gravava um
-- login a qualquer momento.
--
-- Agora:
--   1. Ao marcar a pendência, um gatilho guarda o resumo (sha256) do hash
--      atual de auth.users.encrypted_password em privado.senhas_conhecidas,
--      tabela fora da Data API, sem grant para ninguém além do dono.
--   2. concluir_definicao_de_senha() só zera a marca, conclui o bootstrap e
--      audita se o resumo atual for DIFERENTE do guardado; senão, erro 42501
--      e nada muda. Com a marca ligada e sem resumo guardado, recusa (falha
--      fechada). Cada conclusão guarda o resumo novo, então chamar de novo
--      sem trocar a senha também é recusado.
--   3. registrar_evento_de_acesso(): lista fechada (login,
--      acesso_negado_administracao, sessoes_encerradas_outros), ator sempre
--      auth.uid(); 'login' só grava com o método 'password' no claim amr de
--      até 5 minutos e uma vez por sessão (session_id); acesso negado só para
--      quem de fato não é administrador.
--
-- R10: aditiva. Uma tabela nova em `privado`, um gatilho e duas funções
-- substituídas com a MESMA assinatura e o mesmo retorno. Nada apagado nem
-- renomeado; o código anterior continua chamando as mesmas RPCs (o que muda
-- é que chamadas sem troca de senha passam a falhar, que é a correção).
-- Idempotente: reaplicar não falha.
-- Prova: qa/banco/autenticacao.sql (AUT31 a AUT42) e qa/banco/provar-regressao.sh,
-- que roda as mesmas verificações sem esta migração e exige que os ataques
-- passem lá (ou seja, que o teste pega o furo).
-- ---------------------------------------------------------------------

-- Resumo do hash da senha conhecido pelo banco. Nunca o hash em si.
create table if not exists privado.senhas_conhecidas (
  usuario_id   uuid primary key references auth.users (id) on delete cascade,
  resumo       text not null check (resumo ~ '^[0-9a-f]{64}$'),
  atualizado_em timestamptz not null default now()
);
alter table privado.senhas_conhecidas enable row level security;
revoke all on table privado.senhas_conhecidas from public, anon, authenticated, service_role;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'feedsm_integracao') then
    execute 'revoke all on table privado.senhas_conhecidas from feedsm_integracao';
  end if;
end;
$$;

-- sha256 do hash bcrypt atual (vazio quando ainda não há senha, como no convite).
create or replace function privado.resumo_da_senha(p_usuario uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(
           (select u.encrypted_password::text from auth.users u where u.id = p_usuario), ''), 'UTF8')), 'hex');
$$;
revoke execute on function privado.resumo_da_senha(uuid) from public, anon, authenticated, service_role;

-- Gatilho: ao ligar a marca (insert ou update), guarda o resumo de agora.
create or replace function privado.guardar_senha_na_pendencia()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.troca_de_senha_pendente and (tg_op = 'INSERT' or not old.troca_de_senha_pendente) then
    insert into privado.senhas_conhecidas (usuario_id, resumo)
    values (new.id, privado.resumo_da_senha(new.id))
    on conflict (usuario_id) do update set resumo = excluded.resumo, atualizado_em = now();
  end if;
  return new;
end;
$$;
revoke execute on function privado.guardar_senha_na_pendencia() from public, anon, authenticated, service_role;

drop trigger if exists perfis_guardar_senha_na_pendencia on public.perfis;
create trigger perfis_guardar_senha_na_pendencia
  after insert or update of troca_de_senha_pendente on public.perfis
  for each row execute function privado.guardar_senha_na_pendencia();

-- Pendências que já existiam antes desta migração (nenhuma em produção).
insert into privado.senhas_conhecidas (usuario_id, resumo)
select p.id, privado.resumo_da_senha(p.id)
  from public.perfis p
  join auth.users u on u.id = p.id
 where p.troca_de_senha_pendente
on conflict (usuario_id) do nothing;

-- ---------------------------------------------------------------------
-- concluir_definicao_de_senha(): exige senha trocada de fato
-- ---------------------------------------------------------------------
create or replace function public.concluir_definicao_de_senha(
  p_motivo text,
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pendente boolean;
  v_atual text;
  v_anterior text;
  v_bootstrap boolean := false;
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'sessao sem perfil ativo' using errcode = '42501';
  end if;
  if p_motivo is null or p_motivo not in ('convite', 'primeiro_acesso', 'recuperacao') then
    raise exception 'motivo de senha desconhecido' using errcode = '22023';
  end if;

  select p.troca_de_senha_pendente into v_pendente from public.perfis p where p.id = v_uid for update;
  v_atual := privado.resumo_da_senha(v_uid);
  select s.resumo into v_anterior from privado.senhas_conhecidas s where s.usuario_id = v_uid for update;

  -- A senha precisa ter mudado desde a última vez que o banco a viu. Com a
  -- marca ligada e sem resumo guardado não há como provar: recusa.
  if (v_pendente and v_anterior is null) or v_anterior = v_atual then
    raise exception 'senha nao foi trocada' using errcode = '42501';
  end if;

  insert into privado.senhas_conhecidas (usuario_id, resumo) values (v_uid, v_atual)
  on conflict (usuario_id) do update set resumo = excluded.resumo, atualizado_em = now();

  if v_pendente then
    update public.perfis set troca_de_senha_pendente = false where id = v_uid;
    -- RN-547: só o convite pendente do administrador conclui o bootstrap.
    if p_motivo = 'convite' and privado.tem_papel('administrador') then
      update public.instalacao set bootstrap_concluido_em = now()
       where bootstrap_concluido_em is null;
      v_bootstrap := found;
    end if;
  end if;

  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', 'senha_definida',
          jsonb_build_object('motivo', p_motivo, 'bootstrap_concluido', v_bootstrap),
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), p_ip, 'app', p_id_correlacao);
  return v_bootstrap;
end;
$$;
revoke execute on function public.concluir_definicao_de_senha(text, inet, uuid) from public, anon;
grant execute on function public.concluir_definicao_de_senha(text, inet, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- registrar_evento_de_acesso(): lista fechada e evento verossímil
-- ---------------------------------------------------------------------
create or replace function public.registrar_evento_de_acesso(
  p_acao text,
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_claims jsonb := auth.jwt();
  v_sessao text := v_claims ->> 'session_id';
  v_depois jsonb;
begin
  if p_acao is null or p_acao not in ('login', 'acesso_negado_administracao', 'sessoes_encerradas_outros') then
    raise exception 'acao de acesso desconhecida' using errcode = '22023';
  end if;
  if v_uid is null or not privado.usuario_ativo() then
    return false;
  end if;

  if p_acao = 'login' then
    -- RN-519: só administrador e auditor.
    if not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then
      return false;
    end if;
    -- Só logo depois de um login com senha nesta sessão: método 'password'
    -- no amr com timestamp de até 300 s. Aceita os dois formatos do claim.
    if not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(v_claims -> 'amr') = 'array'
                                              then v_claims -> 'amr' else '[]'::jsonb end) e
       where jsonb_typeof(e) = 'object'
         and e ->> 'method' = 'password'
         and (e ->> 'timestamp') ~ '^[0-9]+$'
         and to_timestamp((e ->> 'timestamp')::bigint) > now() - interval '300 seconds'
    ) then
      return false;
    end if;
    -- Uma linha por sessão.
    if v_sessao is not null and exists (
      select 1 from public.auditoria a
       where a.ator_id = v_uid and a.operacao = 'ACAO' and a.acao = 'login' and a.depois ->> 'sessao' = v_sessao
    ) then
      return false;
    end if;
    v_depois := jsonb_build_object('sessao', v_sessao);
  elsif p_acao = 'acesso_negado_administracao' and privado.tem_papel('administrador') then
    -- Quem é administrador não teve acesso negado.
    return false;
  end if;

  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', p_acao, v_depois,
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), p_ip, 'app', p_id_correlacao);
  return true;
end;
$$;
revoke execute on function public.registrar_evento_de_acesso(text, inet, uuid) from public, anon;
grant execute on function public.registrar_evento_de_acesso(text, inet, uuid) to authenticated;
