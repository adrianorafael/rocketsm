-- ---------------------------------------------------------------------
-- 20261220100100_cria_reautenticacao_e_relogio_dos_fatores.sql
-- Versão 0.20.0, spec 0021, migração 2 de 5 (RF-D23 e RF-D25).
--
-- A reautenticação recente exigida no banco pelas RPCs da tabela do RF-D20
-- (as migrações 3 a 5 chamam privado.exigir_reautenticacao depois da guarda
-- do administrador). Três partes, conferidas juntas (P-330):
--   1. o fator estabelecido: a lista crua dos fatores de quem pede tem um só
--      item, TOTP verificado, e o conjunto não muda há 24 horas ou mais pelo
--      relógio de privado.fatores_conhecidos (R0021-18, R0021-31, R0021-36);
--   2. a sessão viva: a linha de auth.sessions do claim session_id é da
--      pessoa, não venceu, está em aal2 com o factor_id de um TOTP
--      verificado dela, e a linha totp de auth.mfa_amr_claims dessa sessão
--      tem até 600 s (60 s à frente; R0021-30, R0021-42);
--   3. o amr assinado do JWT com o método totp de até 600 s (R0021-41).
-- Sem o fator estabelecido, 28R02 (reconfirmar o código não resolve); sem
-- as outras duas, 28R01. Os dois códigos são da classe 28 com subclasse
-- própria; o status HTTP que o PostgREST dá está a verificar (PEND-275).
--
-- O relógio do conjunto de fatores e a marca da troca de senha (RF-D25):
-- quatro tabelas de `privado` (RLS ligada, sem política e sem grant para a
-- sessão), dois gatilhos nas tabelas do Auth que só marcam e nunca esperam
-- trava (R0021-38: `exception when others` não pega query_canceled, e uma
-- espera até o statement_timeout do papel do Auth cancelaria a operação),
-- o aviso de texto fixo (sem modelo editável, isento do limite por hora,
-- com janela própria por destinatário, pessoa e aviso que adia e nunca
-- descarta; R0021-37, R0021-46) e as duas funções da etapa `fatores` do
-- tique, que tomam a trava da pessoa antes de qualquer trava de linha
-- (R0021-48). A trava da pessoa é a de duas partes com a classe 21021, que
-- nenhuma outra trava do FeedSM usa.
--
-- Ordem: o gatilho dos fatores antes da carga inicial (R0021-43) e o da
-- senha por último (R0021-50). O lock_timeout de 5 s faz a migração falhar
-- e se repetir em vez de enfileirar o Auth atrás do create trigger; vale só
-- se a migração roda numa transação (o ensaio usa --single-transaction; o
-- db push do Supabase CLI está a verificar, CT-D13). A criação dos gatilhos
-- em auth.mfa_factors e em auth.users pelo dono das migrações num projeto,
-- e a leitura das tabelas do Auth por ele, estão a verificar (CT-D13).
--
-- R10: só funções e tabelas novas; nenhuma função existente é recriada. Os
-- gatilhos rodam nas operações do Auth também com o código 0.19.x e não as
-- recusam. Nenhuma prova remove este arquivo: as Provas 53 a 60 trocam ou
-- tiram com sed só linhas de forma fixa (AGENTS.md). Idempotente.
-- ---------------------------------------------------------------------

set local lock_timeout = '5s';

-- ---------------------------------------------------------------------
-- Tabelas (RF-D25)
-- ---------------------------------------------------------------------
create table if not exists privado.fatores_conhecidos (
  usuario_id uuid        primary key,
  impressao  text        not null,
  mudou_em   timestamptz not null,
  avisado_em timestamptz
);
create table if not exists privado.senhas_trocadas (
  usuario_id uuid        primary key,
  trocada_em timestamptz not null,
  avisado_em timestamptz
);
-- Só de acréscimo, sem chave única por pessoa e sem chave estrangeira: o
-- insert do gatilho nunca espera (R0021-49).
create table if not exists privado.trocas_de_senha_pendentes (
  id         bigint      generated always as identity primary key,
  usuario_id uuid        not null,
  trocada_em timestamptz not null
);
create table if not exists privado.janelas_de_aviso (
  destinatario_id uuid        not null,
  afetado_id      uuid        not null,
  aviso           text        not null,
  ultimo_email_em timestamptz not null,
  primary key (destinatario_id, afetado_id, aviso)
);
alter table privado.fatores_conhecidos enable row level security;
alter table privado.senhas_trocadas enable row level security;
alter table privado.trocas_de_senha_pendentes enable row level security;
alter table privado.janelas_de_aviso enable row level security;
revoke all on table privado.fatores_conhecidos from public, anon, authenticated, service_role;
revoke all on table privado.senhas_trocadas from public, anon, authenticated, service_role;
revoke all on table privado.trocas_de_senha_pendentes from public, anon, authenticated, service_role;
revoke all on table privado.janelas_de_aviso from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Funções puras: as mesmas fixtures provam estas e a porta TypeScript
-- (tests/fixtures/reautenticacao-casos.json, CT-D14).
-- ---------------------------------------------------------------------

-- Verdadeiro só se o amr é um array com algum objeto de método totp e
-- horário numérico entre p_agora - 600 s e p_agora + 60 s.
create or replace function privado.reautenticacao_recente_em(p_amr jsonb, p_agora timestamptz) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  e jsonb;
  v_agora numeric := extract(epoch from p_agora);
  v_horario numeric;
begin
  if p_amr is null or jsonb_typeof(p_amr) <> 'array' or p_agora is null then
    return false;
  end if;
  for e in select x from jsonb_array_elements(p_amr) x loop
    if jsonb_typeof(e) = 'object' and jsonb_typeof(e -> 'method') = 'string' and e ->> 'method' = 'totp'
       and jsonb_typeof(e -> 'timestamp') = 'number' then
      v_horario := (e ->> 'timestamp')::numeric;
      if v_horario >= v_agora - 600 and v_horario <= v_agora + 60 then
        return true;
      end if;
    end if;
  end loop;
  return false;
end;
$$;

-- O motivo do fator sobre a lista crua (todos os fatores, de qualquer tipo
-- e situação) e o relógio do conjunto: sem_fator, mais_de_um, recente ou
-- estabelecido. Formato inesperado dá sem_fator (falha fechada).
create or replace function privado.motivo_do_fator_em(p_fatores jsonb, p_relogio timestamptz, p_agora timestamptz)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  e jsonb;
  v_itens integer := 0;
  v_totp_verificados integer := 0;
begin
  if p_fatores is null or jsonb_typeof(p_fatores) <> 'array' then
    return 'sem_fator';
  end if;
  for e in select x from jsonb_array_elements(p_fatores) x loop
    if jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'factor_type') is distinct from 'string'
       or jsonb_typeof(e -> 'status') is distinct from 'string' then
      return 'sem_fator';
    end if;
    v_itens := v_itens + 1;
    if e ->> 'factor_type' = 'totp' and e ->> 'status' = 'verified' then
      v_totp_verificados := v_totp_verificados + 1;
    end if;
  end loop;
  if v_totp_verificados = 0 then
    return 'sem_fator';
  end if;
  if v_itens > 1 then
    return 'mais_de_um';
  end if;
  if p_relogio is null or p_agora is null or p_relogio > p_agora - interval '24 hours' then
    return 'recente';
  end if;
  return 'estabelecido';
end;
$$;

-- ---------------------------------------------------------------------
-- Leituras do estado vivo do Auth (comparadas como texto: no Auth, enums;
-- a mesma leitura de 20261218100700, PEND-230).
-- ---------------------------------------------------------------------
create or replace function privado.fatores_crus(p_usuario uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'factor_type', f.factor_type::text, 'status', f.status::text)
                            order by f.id), '[]'::jsonb)
    from auth.mfa_factors f
   where f.user_id = p_usuario;
$$;

-- O sha256 da lista ordenada por id de id:status de todos os fatores; a
-- lista vazia tem a impressão do texto vazio. Diz se o conjunto mudou; não
-- é segredo.
create or replace function privado.impressao_dos_fatores(p_usuario uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(string_agg(f.id::text || ':' || f.status::text, ',' order by f.id), ''), 'UTF8')),
                'hex')
    from auth.mfa_factors f
   where f.user_id = p_usuario;
$$;

-- O mudou_em gravado só quando a impressão gravada é a de agora; sem linha
-- ou com a impressão divergente, nulo (o motivo vira recente: falha fechada).
create or replace function privado.relogio_dos_fatores(p_usuario uuid) returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select k.mudou_em
    from privado.fatores_conhecidos k
   where k.usuario_id = p_usuario
     and k.impressao = privado.impressao_dos_fatores(p_usuario);
$$;

create or replace function privado.motivo_do_fator() returns text
language sql stable security definer set search_path = ''
as $$
  select privado.motivo_do_fator_em(
           privado.fatores_crus(auth.uid()),
           privado.relogio_dos_fatores(auth.uid()),
           now())
$$;

-- A sessão do claim session_id provou o código do fator TOTP verificado da
-- pessoa há pouco (R0021-30). Sem o claim, sem a linha ou com a linha de
-- outra pessoa, falso; leitura que falha aborta a RPC.
create or replace function privado.sessao_reautenticada() returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_claim text := (select auth.jwt()) ->> 'session_id';
begin
  if v_claim is null
     or v_claim !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return exists (
    select 1
      from auth.sessions s
      join auth.mfa_factors f on f.id = s.factor_id and f.user_id = s.user_id
     where s.id = v_claim::uuid
       and s.user_id = (select auth.uid())
       and (s.not_after is null or s.not_after > now())
       and s.aal::text = 'aal2'
       and f.factor_type::text = 'totp'
       and f.status::text = 'verified'
       and exists (select 1
                     from auth.mfa_amr_claims c
                    where c.session_id = s.id
                      and c.authentication_method::text = 'totp'
                      and c.updated_at >= now() - interval '600 seconds'
                      and c.updated_at <= now() + interval '60 seconds'));
end;
$$;

-- As três partes, cada uma numa linha própria (Provas 53, 54 e 57).
create or replace function privado.reautenticacao_recente() returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.reautenticacao_recente_em(auth.jwt() -> 'amr', now())
     and privado.motivo_do_fator() = 'estabelecido'
     and privado.sessao_reautenticada()
$$;

-- O fator antes do código: sem ele, reconfirmar não resolve.
create or replace function privado.exigir_reautenticacao() returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if privado.motivo_do_fator() <> 'estabelecido' then
    raise exception 'fator não estabelecido' using errcode = '28R02';
  end if;
  if not privado.reautenticacao_recente() then
    raise exception 'reautenticação exigida' using errcode = '28R01';
  end if;
end;
$$;

-- O relógio da própria sessão, para a mensagem com a data de liberação
-- (RF-D20). Não grava nada e não lê outra pessoa.
create or replace function public.meu_relogio_de_fatores() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  return jsonb_build_object('mudou_em', privado.relogio_dos_fatores((select auth.uid())));
end;
$$;
revoke execute on function public.meu_relogio_de_fatores() from public, anon, service_role;
grant execute on function public.meu_relogio_de_fatores() to authenticated;

-- ---------------------------------------------------------------------
-- O aviso de texto fixo (R0021-37, R0021-45, R0021-46; P-335 e P-337)
-- ---------------------------------------------------------------------

-- O maior último e-mail do aviso da pessoa, entre todos os destinatários.
-- Só privado.avisar_seguranca_em_texto_fixo grava a janela: o reenvio de um
-- e-mail antigo (que regrava fila_envios.criado_em) não a move.
create or replace function privado.ultimo_email_de_aviso(p_afetado uuid, p_aviso text) returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select max(j.ultimo_email_em)
    from privado.janelas_de_aviso j
   where j.afetado_id = p_afetado and j.aviso = p_aviso;
$$;

-- Assunto e corpo constantes, escolhidos por p_aviso; nenhum modelo de
-- modelos_mensagem participa. Destinatários: a pessoa e, quando ela tem
-- administrador ou auditor, cada outro administrador ativo. A conta é
-- identificada pelo e-mail do perfil, nunca pelo nome. Devolve 'enviado',
-- 'na_janela' (nada enviado: a marca fica pendente) ou 'sem_destinatario'.
create or replace function privado.avisar_seguranca_em_texto_fixo(p_afetado uuid, p_aviso text, p_desde timestamptz)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_ultimo timestamptz;
  v_marca timestamptz;
  v_email text;
  v_privilegiada boolean;
  v_fuso text;
  v_quando text;
  v_evento uuid;
  v_titulo text;
  v_texto text;
  v_destinatarios integer := 0;
  v_id bigint;
  r record;
begin
  if p_aviso is null or p_aviso not in ('fatores_mudaram', 'senha_trocada') then
    raise exception 'aviso desconhecido' using errcode = '22023';
  end if;
  v_ultimo := privado.ultimo_email_de_aviso(p_afetado, p_aviso);
  if v_ultimo is not null and v_ultimo > now() - interval '10 minutes' then
    return 'na_janela';
  end if;
  if p_aviso = 'fatores_mudaram' then
    select k.mudou_em into v_marca from privado.fatores_conhecidos k where k.usuario_id = p_afetado;
  else
    select s.trocada_em into v_marca from privado.senhas_trocadas s where s.usuario_id = p_afetado;
  end if;
  select p.email into v_email from public.perfis p where p.id = p_afetado;
  v_privilegiada := exists (select 1 from public.papeis_usuario pu
                             where pu.usuario_id = p_afetado and pu.papel in ('administrador', 'auditor'));
  select coalesce(nullif(btrim(i.fuso), ''), 'America/Sao_Paulo') into v_fuso from public.instalacao i limit 1;
  v_quando := to_char(coalesce(p_desde, v_marca, now()) at time zone coalesce(v_fuso, 'America/Sao_Paulo'),
                      'DD/MM/YYYY "às" HH24:MI');
  v_evento := md5(p_aviso || ':' || p_afetado::text || ':' || coalesce(v_marca, p_desde, now())::text)::uuid;
  for r in
    select p.id, p.email, (p.id = p_afetado) as e_a_pessoa
      from public.perfis p
     where p.ativo and p.anonimizado_em is null and p.lote_demo_id is null
       and char_length(coalesce(p.email, '')) >= 3
       and (p.id = p_afetado
            or (v_privilegiada and v_email is not null and p.id <> p_afetado
                and exists (select 1 from public.papeis_usuario pu
                             where pu.usuario_id = p.id and pu.papel = 'administrador')))
     order by p.id
  loop
    v_destinatarios := v_destinatarios + 1;
    if p_aviso = 'fatores_mudaram' and r.e_a_pessoa then
      v_titulo := 'Verificação em duas etapas alterada';
      v_texto := 'Os fatores da verificação em duas etapas da sua conta mudaram desde ' || v_quando
                 || ': um aplicativo foi cadastrado, confirmado ou removido. Se não foi você, avise agora a '
                 || 'administração, porque alguém pode estar usando a sua sessão.';
    elsif p_aviso = 'fatores_mudaram' then
      v_titulo := 'Verificação em duas etapas da conta ' || v_email || ' alterada';
      v_texto := 'Os fatores da verificação em duas etapas da conta ' || v_email
                 || ', que tem acesso de administração ou de auditoria, mudaram desde ' || v_quando
                 || '. Se a pessoa não confirmar que foi ela, siga o RB-15: desative a conta e redefina o segundo '
                 || 'fator dela, reative a conta quando os dois forem concluídos e peça a ela que troque a senha '
                 || 'pelo link do e-mail logo em seguida.';
    elsif r.e_a_pessoa then
      v_titulo := 'Senha da sua conta alterada';
      v_texto := 'A senha da sua conta do FeedSM foi definida ou alterada desde ' || v_quando
                 || '. Se não foi você, avise agora a administração. Depois, use o ''Esqueci minha senha'' da '
                 || 'tela de entrada; se a tela pedir o código e você não tiver o aplicativo, espere a administração.';
    else
      v_titulo := 'Senha da conta ' || v_email || ' alterada';
      v_texto := 'A senha da conta ' || v_email || ', que tem acesso de administração ou de auditoria, foi '
                 || 'definida ou alterada desde ' || v_quando
                 || '. Se a pessoa não confirmar que foi ela, siga o RB-15.';
    end if;
    -- O e-mail é o sinal; conta.seguranca é isento do limite por hora.
    insert into public.fila_envios (id_evento, tipo_evento, canal, destino, destinatario_id, assunto, corpo, detalhes)
    values (v_evento, 'conta.seguranca', 'email', r.email, r.id, left(v_titulo, 300),
            left(v_texto || E'\n\nMensagem automática do FeedSM.', 50000),
            jsonb_build_object('pessoa_afetada', p_afetado::text, 'aviso', p_aviso,
                               'desde', coalesce(p_desde, v_marca)))
    on conflict (id_evento, canal, destino) do nothing
    returning id into v_id;
    if v_id is not null then
      insert into public.notificacoes_app (destinatario_id, titulo, texto)
      values (r.id, left(v_titulo, 200), left(v_texto, 1000));
      insert into privado.janelas_de_aviso as j (destinatario_id, afetado_id, aviso, ultimo_email_em)
      values (r.id, p_afetado, p_aviso, now())
      on conflict (destinatario_id, afetado_id, aviso) do update set ultimo_email_em = excluded.ultimo_email_em;
    end if;
    v_id := null;
  end loop;
  return case when v_destinatarios = 0 then 'sem_destinatario' else 'enviado' end;
end;
$$;

-- ---------------------------------------------------------------------
-- A etapa `fatores` do tique (pela conexão dos jobs). Para cada pessoa, a
-- trava dela (sem espera) antes de qualquer trava de linha; com a trava
-- ocupada, a pessoa fica para a passada seguinte. Só leituras e gravações
-- no banco, sem chamada externa. Idempotentes: o id_evento de cada e-mail é
-- determinístico, e a marca avisada vai a avisado_em na mesma transação.
-- ---------------------------------------------------------------------
create or replace function privado.conferir_fatores_conhecidos(p_lote integer) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r record;
  v privado.fatores_conhecidos;
  v_impressao text;
  v_resultado text;
  v_regravadas integer := 0;
  v_avisadas integer := 0;
  v_adiadas integer := 0;
begin
  if p_lote is null or p_lote not between 1 and 5000 then
    raise exception 'lote inválido' using errcode = '22023';
  end if;
  -- 1. A impressão de agora diferente da gravada, ou sem linha (também a
  --    pessoa que ficou sem nenhum fator).
  for r in
    select x.usuario_id
      from (select f.user_id as usuario_id from auth.mfa_factors f
            union
            select k.usuario_id from privado.fatores_conhecidos k) x
     where not exists (select 1 from privado.fatores_conhecidos k
                        where k.usuario_id = x.usuario_id
                          and k.impressao = privado.impressao_dos_fatores(x.usuario_id))
     order by x.usuario_id
     limit p_lote
  loop
    if not pg_try_advisory_xact_lock(21021, hashtext(r.usuario_id::text)) then
      continue;
    end if;
    perform 1 from privado.fatores_conhecidos k where k.usuario_id = r.usuario_id for update skip locked;
    if not found and exists (select 1 from privado.fatores_conhecidos k where k.usuario_id = r.usuario_id) then
      continue;
    end if;
    v_impressao := privado.impressao_dos_fatores(r.usuario_id);
    insert into privado.fatores_conhecidos as k (usuario_id, impressao, mudou_em)
    values (r.usuario_id, v_impressao, now())
    on conflict (usuario_id) do update set impressao = excluded.impressao, mudou_em = excluded.mudou_em
     where k.impressao is distinct from excluded.impressao;
    if found then
      v_regravadas := v_regravadas + 1;
      insert into public.auditoria (ator_tipo, tabela, registro_id, operacao, acao, depois, canal)
      values ('sistema', 'auth.mfa_factors', r.usuario_id::text, 'ACAO', 'segundo_fator_conjunto_mudou',
              jsonb_build_object('origem', 'tique'), 'sistema');
    end if;
  end loop;
  -- 2. O aviso de cada marca ainda não avisada.
  for r in
    select k.usuario_id
      from privado.fatores_conhecidos k
     where k.avisado_em is null or k.avisado_em < k.mudou_em
     order by k.mudou_em, k.usuario_id
     limit p_lote
  loop
    if not pg_try_advisory_xact_lock(21021, hashtext(r.usuario_id::text)) then
      continue;
    end if;
    select * into v from privado.fatores_conhecidos k where k.usuario_id = r.usuario_id for update skip locked;
    if not found or not (v.avisado_em is null or v.avisado_em < v.mudou_em) then
      continue;
    end if;
    v_resultado := privado.avisar_seguranca_em_texto_fixo(v.usuario_id, 'fatores_mudaram', coalesce(v.avisado_em, v.mudou_em));
    if v_resultado = 'na_janela' then
      v_adiadas := v_adiadas + 1;
    else
      update privado.fatores_conhecidos k set avisado_em = v.mudou_em where k.usuario_id = v.usuario_id;
      v_avisadas := v_avisadas + 1;
    end if;
  end loop;
  return jsonb_build_object('regravadas', v_regravadas, 'avisadas', v_avisadas, 'adiadas', v_adiadas);
end;
$$;

create or replace function privado.avisar_trocas_de_senha(p_lote integer) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r record;
  v privado.senhas_trocadas;
  v_maior timestamptz;
  v_resultado text;
  v_consolidadas integer := 0;
  v_avisadas integer := 0;
  v_adiadas integer := 0;
begin
  if p_lote is null or p_lote not between 1 and 5000 then
    raise exception 'lote inválido' using errcode = '22023';
  end if;
  -- 1. As marcas que o gatilho deixou sem a trava (R0021-49).
  for r in
    select t.usuario_id from privado.trocas_de_senha_pendentes t
     group by t.usuario_id order by min(t.id) limit p_lote
  loop
    if not pg_try_advisory_xact_lock(21021, hashtext(r.usuario_id::text)) then
      continue;
    end if;
    perform 1 from privado.senhas_trocadas s where s.usuario_id = r.usuario_id for update skip locked;
    if not found and exists (select 1 from privado.senhas_trocadas s where s.usuario_id = r.usuario_id) then
      continue;
    end if;
    with apagadas as (
      delete from privado.trocas_de_senha_pendentes t where t.usuario_id = r.usuario_id returning t.trocada_em
    )
    select max(a.trocada_em) into v_maior from apagadas a;
    if v_maior is not null then
      insert into privado.senhas_trocadas as s (usuario_id, trocada_em) values (r.usuario_id, v_maior)
      on conflict (usuario_id) do update set trocada_em = greatest(s.trocada_em, excluded.trocada_em);
      v_consolidadas := v_consolidadas + 1;
    end if;
  end loop;
  -- 2. O aviso de cada marca ainda não avisada, com a trilha.
  for r in
    select s.usuario_id
      from privado.senhas_trocadas s
     where s.avisado_em is null or s.avisado_em < s.trocada_em
     order by s.trocada_em, s.usuario_id
     limit p_lote
  loop
    if not pg_try_advisory_xact_lock(21021, hashtext(r.usuario_id::text)) then
      continue;
    end if;
    select * into v from privado.senhas_trocadas s where s.usuario_id = r.usuario_id for update skip locked;
    if not found or not (v.avisado_em is null or v.avisado_em < v.trocada_em) then
      continue;
    end if;
    v_resultado := privado.avisar_seguranca_em_texto_fixo(v.usuario_id, 'senha_trocada', coalesce(v.avisado_em, v.trocada_em));
    if v_resultado = 'na_janela' then
      v_adiadas := v_adiadas + 1;
    else
      update privado.senhas_trocadas s set avisado_em = v.trocada_em where s.usuario_id = v.usuario_id;
      insert into public.auditoria (ator_tipo, tabela, registro_id, operacao, acao, depois, canal)
      values ('sistema', 'auth.users', v.usuario_id::text, 'ACAO', 'senha_trocada',
              jsonb_build_object('trocada_em', v.trocada_em), 'sistema');
      v_avisadas := v_avisadas + 1;
    end if;
  end loop;
  return jsonb_build_object('consolidadas', v_consolidadas, 'avisadas', v_avisadas, 'adiadas', v_adiadas);
end;
$$;

-- ---------------------------------------------------------------------
-- Os gatilhos: só marcam, nunca esperam trava e nunca recusam a operação
-- do Auth (R0021-38, R0021-48, R0021-49). A tentativa da trava da pessoa é
-- a mesma linha nos dois (Prova 59).
-- ---------------------------------------------------------------------
create or replace function privado.registrar_mudanca_de_fatores() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_usuario uuid;
  v_trava boolean := false;
  v_impressao text;
begin
  if tg_op = 'DELETE' then
    v_usuario := old.user_id;
  else
    v_usuario := new.user_id;
  end if;
  if tg_op = 'UPDATE' and old.status::text is not distinct from new.status::text then
    return null;
  end if;
  begin
    v_trava := pg_try_advisory_xact_lock(21021, hashtext(v_usuario::text));
    if v_trava then
      v_impressao := privado.impressao_dos_fatores(v_usuario);
      insert into privado.fatores_conhecidos as k (usuario_id, impressao, mudou_em)
      values (v_usuario, v_impressao, now())
      on conflict (usuario_id) do update set impressao = excluded.impressao, mudou_em = excluded.mudou_em
       where k.impressao is distinct from excluded.impressao;
    end if;
  exception when others then
    null;
  end;
  begin
    insert into public.auditoria (ator_tipo, tabela, registro_id, operacao, acao, depois, canal)
    values ('sistema', 'auth.mfa_factors', v_usuario::text, 'ACAO', 'segundo_fator_conjunto_mudou',
            jsonb_build_object('origem', 'gatilho', 'operacao', lower(tg_op)), 'sistema');
  exception when others then
    null;
  end;
  return null;
end;
$$;

create or replace function privado.registrar_troca_de_senha() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_usuario uuid := new.id;
  v_trava boolean := false;
begin
  begin
    v_trava := pg_try_advisory_xact_lock(21021, hashtext(v_usuario::text));
    if v_trava then
      insert into privado.senhas_trocadas as s (usuario_id, trocada_em) values (v_usuario, now())
      on conflict (usuario_id) do update set trocada_em = excluded.trocada_em;
    else
      insert into privado.trocas_de_senha_pendentes (usuario_id, trocada_em) values (v_usuario, now());
    end if;
  exception when others then
    begin
      insert into privado.trocas_de_senha_pendentes (usuario_id, trocada_em) values (v_usuario, now());
    exception when others then
      null;
    end;
  end;
  return null;
end;
$$;

revoke execute on function privado.reautenticacao_recente_em(jsonb, timestamptz) from public, anon, authenticated, service_role;
revoke execute on function privado.motivo_do_fator_em(jsonb, timestamptz, timestamptz) from public, anon, authenticated, service_role;
revoke execute on function privado.fatores_crus(uuid) from public, anon, authenticated, service_role;
revoke execute on function privado.impressao_dos_fatores(uuid) from public, anon, authenticated, service_role;
revoke execute on function privado.relogio_dos_fatores(uuid) from public, anon, authenticated, service_role;
revoke execute on function privado.motivo_do_fator() from public, anon, authenticated, service_role;
revoke execute on function privado.sessao_reautenticada() from public, anon, authenticated, service_role;
revoke execute on function privado.reautenticacao_recente() from public, anon, authenticated, service_role;
revoke execute on function privado.exigir_reautenticacao() from public, anon, authenticated, service_role;
revoke execute on function privado.ultimo_email_de_aviso(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function privado.avisar_seguranca_em_texto_fixo(uuid, text, timestamptz) from public, anon, authenticated, service_role;
revoke execute on function privado.conferir_fatores_conhecidos(integer) from public, anon, authenticated, service_role;
revoke execute on function privado.avisar_trocas_de_senha(integer) from public, anon, authenticated, service_role;
revoke execute on function privado.registrar_mudanca_de_fatores() from public, anon, authenticated, service_role;
revoke execute on function privado.registrar_troca_de_senha() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- O gatilho dos fatores antes da carga inicial (R0021-43).
-- ---------------------------------------------------------------------
drop trigger if exists trg_mfa_factors_registrar_mudanca on auth.mfa_factors;
create trigger trg_mfa_factors_registrar_mudanca after insert or delete or update of status on auth.mfa_factors for each row execute function privado.registrar_mudanca_de_fatores();

-- A carga inicial: para toda pessoa com fator, a impressão de agora, com
-- mudou_em no maior created_at ou updated_at dos fatores dela e avisado_em
-- igual (sem aviso do estado antigo; P-331). Não sobrescreve a linha que o
-- gatilho já gravou. A troca de senha anterior à migração não é avisada.
do $carga$
declare
  r record;
begin
  for r in
    select f.user_id, max(greatest(f.created_at, f.updated_at)) as mudou
      from auth.mfa_factors f
     group by f.user_id
  loop
    perform pg_advisory_xact_lock(21021, hashtext(r.user_id::text));
    insert into privado.fatores_conhecidos (usuario_id, impressao, mudou_em, avisado_em)
    values (r.user_id, privado.impressao_dos_fatores(r.user_id), r.mudou, r.mudou)
    on conflict (usuario_id) do nothing;
  end loop;
end
$carga$;

-- O gatilho da senha por último (R0021-50).
drop trigger if exists trg_auth_users_registrar_troca_de_senha on auth.users;
create trigger trg_auth_users_registrar_troca_de_senha after update of encrypted_password on auth.users for each row when (old.encrypted_password is distinct from new.encrypted_password) execute function privado.registrar_troca_de_senha();
