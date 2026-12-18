-- ---------------------------------------------------------------------
-- 20261225100200_trava_administradores_na_troca_conferida.sql
-- PEND-358 (spec 0021, emenda da PEND-358, RF-D12c; revisão da 0.21.2,
-- R0212-01).
--
-- public.definir_papeis_usuario_conferidos: cópia inteira da única
-- (20261223200200), com a trava dos administradores
-- (privado.travar_se_administrador, 20261225100000) como primeira
-- instrução, quando a lista nova não tem administrador: antes da guarda da
-- administração e da trava da linha do perfil. Sem ela, a função travaria a
-- linha e só depois, na delegação a definir_papeis_usuario, esperaria a
-- trava consultiva: a ordem invertida que a emenda proíbe. A delegação toma
-- de novo a mesma trava, reentrante, sem esperar.
--
-- Num arquivo só dela: as Provas 87 a 89 tiram as linhas de forma fixa
-- também desta cópia; a 94 tira a linha da trava. Nenhuma guarda é copiada
-- além das que já estavam. R10: mesma assinatura e resposta, mesmos
-- grants. Idempotente.
-- ---------------------------------------------------------------------

-- Cópia de 20261223200200 (PEND-358: a trava dos administradores no começo).
create or replace function public.definir_papeis_usuario_conferidos(
  p_usuario uuid, p_papeis_esperados text[], p_papeis text[], p_confirmacao boolean, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_atuais text[];
  v_esperados text[];
begin
  -- PEND-358: a trava vem antes da guarda e de qualquer trava de linha.
  if not coalesce('administrador' = any (p_papeis), false) then
    perform privado.travar_se_administrador(p_usuario);
  end if;
  perform privado.entrar_na_administracao(p_id_correlacao);
  if p_papeis_esperados is null then
    raise exception 'papéis esperados ausentes' using errcode = '22023';
  end if;
  perform privado.perfil_para_gravar(p_usuario);
  select coalesce(array_agg(pu.papel order by pu.papel), '{}') into v_atuais
    from public.papeis_usuario pu where pu.usuario_id = p_usuario and pu.papel <> 'solicitante';
  select coalesce(array_agg(distinct e order by e), '{}') into v_esperados
    from unnest(p_papeis_esperados) e where e is not null and e <> 'solicitante';
  if v_atuais is distinct from v_esperados then
    raise exception 'papéis alterados' using errcode = '40001';
  end if;
  return public.definir_papeis_usuario(p_usuario, p_papeis, p_confirmacao, p_id_correlacao);
end;
$$;
