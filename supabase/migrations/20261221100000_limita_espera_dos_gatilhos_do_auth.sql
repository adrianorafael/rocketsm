-- ---------------------------------------------------------------------
-- 20261221100000_limita_espera_dos_gatilhos_do_auth.sql
-- Versão 0.20.1, correção do R020A-01 (docs/09-seguranca/revisao-0.20.0-banco.md).
--
-- Os dois gatilhos da spec 0021 (em auth.mfa_factors e em auth.users) não
-- esperam a trava da pessoa, mas ainda podiam esperar trava de relação: o
-- insert em public.auditoria e o upsert em privado.fatores_conhecidos,
-- privado.senhas_trocadas e privado.trocas_de_senha_pendentes tomam
-- RowExclusiveLock na tabela e esperam qualquer DDL que segure trava forte
-- nela (a migração que cria uma partição da auditoria, um alter table).
-- Essa espera, dentro da transação do Auth, chegaria ao statement_timeout
-- do papel do Auth e cancelaria a operação com 57014, que o bloco
-- `exception when others` não pega (R0021-38).
--
-- Correção: as duas funções de gatilho ganham `set lock_timeout = '200ms'`
-- como atributo. Vale só durante a execução da função (o valor de quem
-- chama volta na saída) e transforma a espera longa em 55P03, que o bloco
-- de exceção pega: no gatilho dos fatores, nada é gravado e a impressão
-- fica divergente (falha fechada; a passada seguinte do tique grava e
-- avisa); no da senha, a marca vai para as pendentes, e, se nem isso der,
-- a operação do Auth segue sem marca.
--
-- Cópias inteiras de 20261220100100, com a mesma linha da tentativa da
-- trava da pessoa nos dois corpos (a Prova 59 a troca nas duas cópias). Só
-- as funções são recriadas: os gatilhos continuam os de 20261220100100 (as
-- Provas 56 e 58 os tiram de lá). A Prova 61 remove este arquivo e espera
-- exatamente TAD18a a TAD18c.
--
-- R10: mesmas funções, mesmo efeito no caminho normal; o único efeito novo
-- é que uma espera de relação acima de 200 ms deixa de gravar a marca em
-- vez de cancelar a operação do Auth. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261220100100, com o lock_timeout.
create or replace function privado.registrar_mudanca_de_fatores() returns trigger
language plpgsql security definer set search_path = '' set lock_timeout = '200ms'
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

-- Cópia de 20261220100100, com o lock_timeout.
create or replace function privado.registrar_troca_de_senha() returns trigger
language plpgsql security definer set search_path = '' set lock_timeout = '200ms'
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

revoke execute on function privado.registrar_mudanca_de_fatores() from public, anon, authenticated, service_role;
revoke execute on function privado.registrar_troca_de_senha() from public, anon, authenticated, service_role;
