-- ---------------------------------------------------------------------
-- 20261205130000_cria_rpcs_de_autenticacao.sql
-- Autorização lida do banco pelo servidor (ADR 0007, RN-506), marca de troca
-- de senha pendente (RN-508, P-043) e trilha de auditoria dos eventos de
-- acesso (RN-519, RN-532, RN-547). Spec 0003.
--
-- Por que existe: o schema `privado` não é exposto pela Data API (config.jsonc,
-- api.schemas), então o servidor não alcança privado.papeis_atuais() nem
-- privado.tem_papel() pelo supabase-js. As funções abaixo são as únicas
-- portas, executáveis só por `authenticated` (anon não lê nada, lição da
-- REV-027), e devolvem apenas dados da própria pessoa (auth.uid()).
--
-- R10: aditiva. Uma coluna nova com padrão (false) que a versão anterior do
-- código ignora, e funções novas que ela não chama. Nenhum objeto apagado ou
-- renomeado. Rollback do código continua seguro.
-- Idempotente: reaplicar não falha (qa/banco/rodar.sh aplica duas vezes).
-- Tabela nova: nenhuma (o contador de limite de taxa já existe em
-- 20261205120400, public.eventos_limite, com RLS e sem política).
-- ---------------------------------------------------------------------

-- RN-508: conta criada com senha provisória (ou por convite) precisa definir
-- a senha antes de abrir qualquer rota. Mora no banco, e não em
-- app_metadata, para que o servidor a zere sem a secret key (ADR 0025,
-- CT-032) e para que a regra "lido do banco" valha também aqui (spec 0003,
-- desvio proposto em relação a RN-508). Quem liga a marca: o seed e o
-- cadastro pelo administrador (specs seguintes). A pessoa não altera a
-- coluna: o grant de update em perfis é por coluna e não a inclui.
alter table public.perfis add column if not exists troca_de_senha_pendente boolean not null default false;

-- ---------------------------------------------------------------------
-- public.minha_autorizacao(): papéis, lote e exigências da sessão atual
-- ---------------------------------------------------------------------
-- Uma linha para pessoa com perfil; nenhuma para anon ou sem perfil.
-- `papeis` vem de privado.papeis_atuais(): vazio para conta inativa, sempre
-- com 'solicitante' para conta ativa, e sem 'administrador' nem 'auditor'
-- para perfil do lote em instalação mista (RN-666, P-039, REV-029).
-- `mfa_exigido`: algum papel atual está em instalacao.mfa_obrigatorio_papeis
-- (RN-504). O nível da sessão (aal) quem confere é o servidor, com o claim
-- validado por getClaims(); o banco confere de novo pela política restritiva.
create or replace function public.minha_autorizacao()
returns table (
  ativo                   boolean,
  papeis                  text[],
  lote_demo_id            uuid,
  demo_isolado            boolean,
  mfa_exigido             boolean,
  troca_de_senha_pendente boolean,
  origem                  text
)
language sql stable security definer set search_path = ''
as $$
  select privado.usuario_ativo(),
         privado.papeis_atuais(),
         p.lote_demo_id,
         privado.perfil_demo_isolado(),
         exists (select 1 from public.instalacao i
                  where i.mfa_obrigatorio_papeis && privado.papeis_atuais()),
         p.troca_de_senha_pendente,
         p.origem
    from public.perfis p
   where p.id = (select auth.uid());
$$;
revoke execute on function public.minha_autorizacao() from public, anon;
grant execute on function public.minha_autorizacao() to authenticated;

-- ---------------------------------------------------------------------
-- public.registrar_evento_de_acesso(): linha 'ACAO' na auditoria (RN-519)
-- ---------------------------------------------------------------------
-- O ator é sempre auth.uid(), nunca um parâmetro. Ações em lista fechada:
--   login                        só grava para administrador ou auditor (RN-519);
--   acesso_negado_administracao  tentativa de abrir /administracao sem o papel (RN-532);
--   sessoes_encerradas_outros    "Sair dos outros dispositivos" (RN-510, RF-429).
-- O IP e o id de correlação são declarados pelo servidor; quem chamar a RPC
-- direto só consegue registrar eventos de si mesmo (risco residual na spec 0003, aceite pendente do revisor humano).
-- Devolve true quando gravou.
create or replace function public.registrar_evento_de_acesso(
  p_acao text,
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not privado.usuario_ativo() then
    return false;
  end if;
  if p_acao is null or p_acao not in ('login', 'acesso_negado_administracao', 'sessoes_encerradas_outros') then
    raise exception 'acao de acesso desconhecida' using errcode = '22023';
  end if;
  if p_acao = 'login' and not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then
    return false;
  end if;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', p_acao,
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), p_ip, 'app', p_id_correlacao);
  return true;
end;
$$;
revoke execute on function public.registrar_evento_de_acesso(text, inet, uuid) from public, anon;
grant execute on function public.registrar_evento_de_acesso(text, inet, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- public.concluir_definicao_de_senha(): depois de updateUser({ password })
-- ---------------------------------------------------------------------
-- Zera a marca de troca pendente, grava a auditoria (RN-519, troca de senha)
-- e, no convite do primeiro administrador, conclui o bootstrap (RN-547):
-- só com p_motivo = 'convite', papel administrador atual e
-- bootstrap_concluido_em ainda vazio. Devolve true quando concluiu o bootstrap.
-- Motivos: 'convite' (/aceitar-convite), 'primeiro_acesso' (/trocar-senha,
-- P-043) e 'recuperacao' (/redefinir-senha, RN-509).
create or replace function public.concluir_definicao_de_senha(
  p_motivo text,
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_bootstrap boolean := false;
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'sessao sem perfil ativo' using errcode = '42501';
  end if;
  if p_motivo is null or p_motivo not in ('convite', 'primeiro_acesso', 'recuperacao') then
    raise exception 'motivo de senha desconhecido' using errcode = '22023';
  end if;
  update public.perfis set troca_de_senha_pendente = false
   where id = v_uid and troca_de_senha_pendente;
  if p_motivo = 'convite' and privado.tem_papel('administrador') then
    update public.instalacao set bootstrap_concluido_em = now()
     where bootstrap_concluido_em is null;
    v_bootstrap := found;
  end if;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'auth.users', v_uid::text, 'ACAO', 'senha_definida',
          jsonb_build_object('motivo', p_motivo, 'bootstrap_concluido', v_bootstrap),
          (select p.lote_demo_id from public.perfis p where p.id = v_uid), p_ip, 'app', p_id_correlacao);
  return v_bootstrap;
end;
$$;
revoke execute on function public.concluir_definicao_de_senha(text, inet, uuid) from public, anon;
grant execute on function public.concluir_definicao_de_senha(text, inet, uuid) to authenticated;
