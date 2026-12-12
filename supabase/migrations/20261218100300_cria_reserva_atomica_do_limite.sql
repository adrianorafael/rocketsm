-- ---------------------------------------------------------------------
-- 20261218100300_cria_reserva_atomica_do_limite.sql
-- Revisão da spec 0019, achado 2 (docs/11-design/revisao-telas-0019.md):
-- o `permitir` de lib/dados/limite.ts inseria e contava num comando só, mas,
-- em READ COMMITTED, o comando não via as tentativas que outras conexões
-- gravavam ao mesmo tempo (40 conexões, 40 aceitas para um máximo de 10).
--
-- privado.reservar_tentativa_de_limite(chave, janela, máximo, conta_excedente)
-- conta e reserva numa chamada só, em série por chave:
--   1. recusa fora de READ COMMITTED (a contagem depende do instantâneo novo
--      depois da trava; em REPEATABLE READ ela veria o instantâneo do
--      começo da transação, como o achado da Prova 28);
--   2. pega a trava consultiva da chave (pg_advisory_xact_lock), com
--      lock_timeout de 2 s na própria transação: a espera é só a do insert
--      e da contagem de quem está na frente; passou disso, erro 55P03, e
--      quem chama falha fechado. Uma chave por transação: não há ciclo de
--      espera (a armadilha da Prova 23 não se aplica);
--   3. conta as tentativas da janela, já com as que as outras conexões
--      confirmaram (função volátil: cada comando tem instantâneo novo);
--   4. grava a tentativa quando cabe, ou sempre com `p_conta_excedente`
--      (o `permitir` conta também a que estourou; a reserva do login por IP
--      não, para a tentativa barrada não estender o bloqueio);
--   5. devolve o id da linha gravada (a reserva, que quem chama apaga
--      quando o login dá certo), o total com esta e se coube.
-- A trava é solta no fim da transação de quem chama: no `permitir`, o
-- próprio comando (sem transação aberta pelo driver).
--
-- Só a conexão direta do servidor (POSTGRES_URL) chama; nenhum grant para
-- anon e authenticated, como a tabela (CTRL-009). Sem dependência de outra
-- função do FeedSM: o Postgres do e2e (tests/e2e/portal.e2e.mjs) aplica
-- este arquivo sobre a tabela sozinha.
--
-- R10: aditiva. Uma função nova; o código 0.18.0 continua com o comando
-- antigo, que segue valendo (sem a garantia entre conexões).
-- Idempotente: reaplicar não falha. Prova: qa/banco/entrada.sql (ENT01 e
-- ENT02) e a Prova 33 de qa/banco/provar-regressao.sh (sem a trava,
-- falham exatamente ENT02a e ENT02b).
-- ---------------------------------------------------------------------

create or replace function privado.reservar_tentativa_de_limite(
  p_chave text,
  p_janela_segundos integer,
  p_maximo integer,
  p_conta_excedente boolean default true
) returns table (reserva bigint, total integer, cabe boolean)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_total integer;
  v_id bigint;
begin
  if p_chave is null or p_janela_segundos is null or p_janela_segundos <= 0 or p_maximo is null or p_maximo <= 0 then
    raise exception 'regra de limite invalida' using errcode = '22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'limite exige read committed' using errcode = '25000';
  end if;
  perform set_config('lock_timeout', '2s', true);
  perform pg_advisory_xact_lock(hashtextextended('eventos_limite:' || p_chave, 0));
  select count(*)::integer into v_total
    from public.eventos_limite e
   where e.chave = p_chave
     and e.criado_em > now() - make_interval(secs => p_janela_segundos);
  v_total := v_total + 1;
  if v_total <= p_maximo or coalesce(p_conta_excedente, true) then
    insert into public.eventos_limite (chave) values (p_chave) returning id into v_id;
  end if;
  return query select v_id, v_total, v_total <= p_maximo;
end;
$$;
revoke execute on function privado.reservar_tentativa_de_limite(text, integer, integer, boolean) from public, anon, authenticated;
