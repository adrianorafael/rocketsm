-- ---------------------------------------------------------------------
-- 20261219100200_marca_conta_do_seed_pelo_servidor.sql
-- Versão 0.19.1, revisão R19 da spec 0020 (R0020-01, PEND-241;
-- docs/09-seguranca/revisao-spec-0020.md): privado.conta_criada_pelo_seed
-- aceitava qualquer conta com `raw_user_meta_data.feedsm_origem = 'seed'`
-- e sem senha. Esse metadado é gravável pela própria pessoa: com o
-- cadastro aberto, `signInWithOtp({ email, options: { data } })` cria a
-- conta sem senha e com o metadado, e quem entra ainda o muda por
-- `updateUser`.
--
-- Cópia inteira da função (de 20261219100000), agora só com fatos que a
-- pessoa não grava:
--   - `raw_app_meta_data.feedsm_origem = 'seed'`: o seed grava pelo
--     `auth.admin.updateUserById(id, { app_metadata })` logo depois do
--     `generateLink`; no auth-js, `app_metadata` é "Only a service role
--     can modify" (AdminUserAttributes), e o `generateLink` não o aceita;
--   - `invited_at` preenchido (o convite do Auth Admin);
--   - `last_sign_in_at` vazio (ninguém entrou com a conta);
--   - senha vazia, como antes.
-- O metadado de usuário continua gravado pelo seed, mas não decide nada.
-- privado.estado_do_provisionamento e
-- privado.provisionar_primeiro_administrador chamam esta função pelo nome
-- e passam a usar a regra nova sem ser recriadas aqui.
--
-- A verificar num projeto (PEND-235, acréscimo): o `generateLink` de
-- convite preenche invited_at; o updateUserById junta `feedsm_origem` às
-- chaves de provider em raw_app_meta_data; o OTP e o cadastro aberto não
-- preenchem invited_at.
--
-- R10: só recria uma função de `privado` sem grant para a sessão. O seed
-- 0.19.0 (sem a marca em app_metadata) passa a ser recusado no banco,
-- falhando fechado; nenhuma instalação foi provisionada com ele. A Prova
-- 44 remove esta migração e exige que falhem exatamente PRV01e e PRV02h a
-- PRV02k (qa/banco/provisionamento.sql). Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.conta_criada_pelo_seed(p_usuario uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select coalesce(u.encrypted_password, '') = ''
       and coalesce(u.raw_app_meta_data ->> 'feedsm_origem', '') = 'seed'
       and u.invited_at is not null
       and u.last_sign_in_at is null
      from auth.users u
     where u.id = p_usuario), false);
$$;

revoke execute on function privado.conta_criada_pelo_seed(uuid) from public, anon, authenticated, service_role;
