-- =====================================================================
-- Spec 0017, correção R0017-03 e R0017-06 (docs/09-seguranca/
-- revisao-spec-0017.md): a trava por endereço do limite de 20 e-mails por
-- hora deixa de esperar.
--
-- Antes, o gatilho pegava pg_advisory_xact_lock por endereço e esperava
-- até o fim da outra transação: duas transações que gravam os mesmos dois
-- endereços em ordem inversa (o despacho do tique, o pós-commit, os avisos
-- da administração) terminavam em "deadlock detected". Ordenar as linhas
-- não resolve: a ordem só vale dentro de um comando, e a mesma transação
-- grava evento por evento.
--
-- Agora a trava é tentada com pg_try_advisory_xact_lock, de 20 em 20 ms,
-- por até 1 s, e nunca espera de fato: sem espera não há ciclo, então não
-- há deadlock por esta trava. Quem não consegue a trava devolve false, e o
-- chamador retém a linha com o motivo limite_trava_ocupada, que a etapa
-- resumos_email do tique decide de novo (20261217101000): falha fechada,
-- nunca um e-mail a mais. Uma transação espera no máximo uma vez: depois
-- da primeira espera sem trava (marca local feedsm_limite.esperou), toda
-- trava ocupada devolve false na hora, para um lote de linhas ou de
-- endereços em disputa não somar um segundo por linha.
--
-- R0017-06: a conta só enxerga a linha de outra transação porque roda em
-- READ COMMITTED, com instantâneo novo depois da trava (função volátil).
-- Em REPEATABLE READ ou SERIALIZABLE o instantâneo é anterior à trava e
-- duas transações passariam juntas; por isso, fora de READ COMMITTED, a
-- função devolve false e a linha é retida como trava ocupada, decidida de
-- novo pelo tique (que roda em READ COMMITTED).
--
-- Migração própria: as Provas 23 e 24 (qa/banco/provar-regressao.sh)
-- trocam este arquivo pela trava que espera (falha exatamente a LIM14b, o
-- deadlock) e pela ausência de trava (falha exatamente a LIM14a, a
-- corrida). Usada por privado.motivo_de_retencao_de_email
-- (20261217100700).
-- =====================================================================
create or replace function privado.travar_endereco_de_email(p_destino text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_chave bigint := hashtextextended('fila_envios.email:' || lower(p_destino), 0);
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    return false;
  end if;
  if pg_try_advisory_xact_lock(v_chave) then
    return true;
  end if;
  if current_setting('feedsm_limite.esperou', true) = '1' then
    return false;
  end if;
  for i in 1 .. 50 loop
    perform pg_sleep(0.02);
    if pg_try_advisory_xact_lock(v_chave) then
      return true;
    end if;
  end loop;
  perform set_config('feedsm_limite.esperou', '1', true);
  return false;
end;
$$;
revoke execute on function privado.travar_endereco_de_email(text) from public, anon, authenticated;
