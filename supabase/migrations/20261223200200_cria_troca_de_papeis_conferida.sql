-- ---------------------------------------------------------------------
-- 20261223200200_cria_troca_de_papeis_conferida.sql
-- PEND-283 (spec 0021, emenda da PEND-283): a trava dos papéis no próprio
-- banco.
--
-- public.definir_papeis_usuario_conferidos(usuario, papeis_esperados,
-- papeis, confirmacao, id_correlacao), nova: o "Salvar alterações" da
-- ficha manda os papéis que carregou junto com os novos. Na ordem:
--   1. a guarda da administração (privado.entrar_na_administracao: sessão,
--      perfil ativo, MFA e papel de administrador; 42501), antes de
--      qualquer leitura dos papéis, para o conflito não virar oráculo dos
--      papéis de alguém para quem não administra;
--   2. a trava da linha do perfil (privado.perfil_para_gravar, a mesma de
--      definir_papeis_usuario; P0002 sem perfil);
--   3. os papéis atuais (menos solicitante), lidos depois da trava, contra
--      os esperados (menos solicitante, sem repetição): diferentes, 40001,
--      o conflito de versão, e nada é gravado; esperados nulos, 22023;
--   4. delega a public.definir_papeis_usuario, que confere de novo a
--      entrada na administração, a reautenticação (RF-D20), a confirmação,
--      grava, corta as sessões e avisa. Nenhuma guarda é copiada: as provas
--      que tiram uma guarda da cópia vigente de definir_papeis_usuario
--      (25, 30, 50, 64) alcançam esta função pela delegação.
-- Fecha a janela que a P-318 aceitava entre a releitura na Server Action e
-- a gravação: duas gravações da mesma ficha carregada passam em série pela
-- trava, e a segunda vê os papéis da primeira e recusa (TAD21, por duas
-- conexões de verdade pelo dblink).
--
-- Linhas de forma fixa: a comparação (a Prova 87 a troca por um if falso),
-- a trava (a Prova 88 a tira) e a guarda da administração (a Prova 89 a
-- tira). Este cabeçalho não as repete.
-- R10: função nova; definir_papeis_usuario continua com a mesma assinatura
-- e a mesma resposta, para o código da versão anterior. Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.definir_papeis_usuario_conferidos(
  p_usuario uuid, p_papeis_esperados text[], p_papeis text[], p_confirmacao boolean, p_id_correlacao uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_atuais text[];
  v_esperados text[];
begin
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
revoke execute on function public.definir_papeis_usuario_conferidos(uuid, text[], text[], boolean, uuid) from public, anon;
grant execute on function public.definir_papeis_usuario_conferidos(uuid, text[], text[], boolean, uuid) to authenticated;
