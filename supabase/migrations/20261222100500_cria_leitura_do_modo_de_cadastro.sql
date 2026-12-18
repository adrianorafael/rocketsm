-- ---------------------------------------------------------------------
-- 20261222100500_cria_leitura_do_modo_de_cadastro.sql
-- Versão 0.20.3, PEND-308 (spec 0021, desvio 10 e divergência 13).
--
-- public.ler_modo_de_cadastro(): devolve {"convites_ativos": <boolean>}, o
-- valor de public.instalacao.convites_ativos, para a TELA-204 escolher os
-- textos do convite ou do cadastro (RF-D17). Só para o administrador ativo
-- com o MFA satisfeito, a mesma guarda das leituras de acesso da spec 0021
-- (20261220100000) e de public.convidar_usuario, que grava no modo lido
-- aqui: em aal2 sempre que a instalação exige o segundo fator do papel;
-- sem a exigência (o padrão), também em aal1, como a própria tela.
--
-- Por que RPC e não grant de coluna: o select de public.instalacao para
-- anon e authenticated é coluna a coluna (20261205120900) e vale para toda
-- sessão, inclusive sem login; o grant da coluna abriria o modo de cadastro
-- a quem não administra, e a tela só precisa dele na administração. A RPC
-- não muda tabela, coluna nem grant de public.instalacao (o x014p, que
-- confere as colunas legíveis dela, não muda).
--
-- As guardas são duas linhas de forma fixa: a Prova 67 tira a do papel e a
-- 68 a do MFA (TAD20). R10: uma função nova, que o código 0.20.2 não chama.
-- Idempotente.
-- ---------------------------------------------------------------------

create or replace function public.ler_modo_de_cadastro() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo()
     or not privado.mfa_satisfeito()
     or not privado.tem_papel('administrador') then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  return jsonb_build_object('convites_ativos',
    coalesce((select i.convites_ativos from public.instalacao i limit 1), false));
end;
$$;
revoke execute on function public.ler_modo_de_cadastro() from public, anon, service_role;
grant execute on function public.ler_modo_de_cadastro() to authenticated;
