-- ---------------------------------------------------------------------
-- 20261225100400_descarta_aviso_a_anonimizado.sql
-- PEND-358 (spec 0021, emenda da PEND-358, RF-D12d; revisão da 0.21.2,
-- R0212-07).
--
-- O aviso no app de uma transação que leu os destinatários antes de uma
-- anonimização confirmada depois (a troca de papéis que avisa os
-- administradores, o teto e o desbloqueio do segundo fator) gravava a linha
-- para o perfil já anonimizado: a chave estrangeira só espera a trava da
-- linha e não relê o perfil.
--
-- O gatilho `before insert` pega `for key share` na linha do destinatário
-- (a mesma trava que a chave estrangeira pegaria logo depois). Em READ
-- COMMITTED, o `select` com trava que espera devolve a versão confirmada
-- mais nova da linha: quem esperou a anonimização vê `anonimizado_em` e
-- descarta a linha (o `insert` segue sem erro, sem a linha). Vale também
-- para o dono e para os jobs. A anonimização apaga os avisos do titular e
-- não insere aviso para ele.
--
-- `fila_envios` não muda (o endereço do aviso por e-mail sai do mesmo
-- instantâneo; fica declarado na emenda). A Prova 97 remove esta migração
-- (TAD23p).
-- R10: nenhuma coluna nem assinatura muda; o código da 0.21.2 não vê
-- diferença. Idempotente.
-- ---------------------------------------------------------------------

create or replace function privado.descartar_aviso_a_anonimizado() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_anonimizado timestamptz;
begin
  select p.anonimizado_em into v_anonimizado
    from public.perfis p
   where p.id = new.destinatario_id
     for key share;
  if v_anonimizado is not null then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function privado.descartar_aviso_a_anonimizado() from public, anon, authenticated;

drop trigger if exists trg_notificacoes_app_descartar_anonimizado on public.notificacoes_app;
create trigger trg_notificacoes_app_descartar_anonimizado before insert on public.notificacoes_app for each row execute function privado.descartar_aviso_a_anonimizado();
