-- ---------------------------------------------------------------------
-- 20261224100000_trava_perfil_sem_a_chave.sql
-- PEND-353 (spec 0021, emenda da PEND-353; revisão da 0.21.0, R0210c-09).
--
-- privado.perfil_para_gravar: cópia inteira da única versão
-- (20261211100100), com a trava da linha em `for no key update` no lugar
-- do modo exclusivo. O modo exclusivo conflita com o `for key share` que a
-- chave estrangeira pega na linha do perfil referido (notificacoes_app,
-- janelas_de_aviso, fila_envios, papeis_usuario.concedido_por): duas trocas
-- de papéis de administradores, por administradores diferentes, e o teto
-- do segundo fator com uma troca de papéis faziam deadlock (40P01). O modo
-- novo conflita com ele mesmo (as gravações da mesma pessoa continuam em
-- série, TAD21d) e não com `for key share` (TAD22).
--
-- Nenhuma chamadora muda a chave de perfis (só `id` pode ser referida por
-- chave estrangeira; uq_perfis_email é parcial e sobre expressão) nem apaga
-- a linha. A Prova 90 devolve esta cópia ao modo antigo e espera as TAD22a
-- a TAD22d. Num arquivo só dela. R10: mesma assinatura, mesmo retorno, sem
-- grant novo. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261211100100 (PEND-353: a trava sem a chave).
create or replace function privado.perfil_para_gravar(p_usuario uuid) returns public.perfis
language plpgsql set search_path = ''
as $$
declare
  v public.perfis;
begin
  select * into v from public.perfis p where p.id = p_usuario for no key update;
  if not found or v.anonimizado_em is not null then
    raise exception 'usuário não encontrado' using errcode = 'P0002';
  end if;
  return v;
end;
$$;
revoke execute on function privado.perfil_para_gravar(uuid) from public, anon, authenticated;
