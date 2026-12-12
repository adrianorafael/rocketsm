-- ---------------------------------------------------------------------
-- 20261219100300_exige_read_committed_no_provisionamento.sql
-- Versão 0.19.1, revisão R19 da spec 0020 (R0020-06, PEND-246): a trava
-- `for update` na linha da instalação só põe dois seeds em série em READ
-- COMMITTED. Em REPEATABLE READ (ou com default_transaction_isolation do
-- papel ou do banco nesse nível), a segunda transação pega a trava depois
-- do commit da primeira, mas conta os administradores com o instantâneo do
-- começo dela, não vê o perfil novo e cria o segundo administrador.
--
-- Cópia inteira de privado.provisionar_primeiro_administrador (de
-- 20261219100000) com uma guarda nova, a primeira da função, antes da
-- trava: fora de READ COMMITTED, recusa (25000), como
-- privado.reservar_tentativa_de_limite (20261218100300). O resto é igual,
-- e as quatro linhas das guardas que as Provas 39 a 42 tiram com `sed`
-- (a conta do seed, outro administrador, o bootstrap concluído e o perfil
-- existente) mantêm a mesma forma, que o AGENTS.md lista; o cabeçalho não
-- repete o texto delas, porque as provas conferem por `grep` que sumiram: as
-- provas passam a tirar a guarda desta cópia e da de 20261219100000.
--
-- Correção de documentação (R0020-11): o cabeçalho de 20261219100000 diz
-- "nenhuma das quatro"; são cinco funções, todas sem execução para
-- public, anon, authenticated e service_role (PRV05a).
--
-- R10: só recria uma função de `privado` sem grant para a sessão; o seed
-- roda em READ COMMITTED (o padrão do postgres.js e do Postgres). A Prova
-- 45 remove esta migração e exige que falhem exatamente PRV10a e PRV10b.
-- Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.provisionar_primeiro_administrador(p_usuario uuid, p_nome text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_nome text := btrim(coalesce(p_nome, ''));
  v_bootstrap timestamptz;
  v_email text;
  v_perfil public.perfis;
begin
  -- R0020-06: a trava abaixo só põe dois seeds em série em READ COMMITTED.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'provisionamento exige read committed' using errcode = '25000';
  end if;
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

revoke execute on function privado.provisionar_primeiro_administrador(uuid, text)
  from public, anon, authenticated, service_role;
