-- ---------------------------------------------------------------------
-- 20261218100000_cria_leitura_do_convite_e_aceite_da_politica.sql
-- Spec 0019 (RF-G04 a RF-G07): telas de convite (TELA-005) e do primeiro
-- administrador (TELA-006).
--
--   1. public.ler_meu_convite(): o que a tela mostra (nome, e-mail, nome da
--      instalação, quem convidou, se é o primeiro administrador). security
--      definer porque, em aal1, as restritivas `_mfa` esconderiam o perfil
--      de quem convidou; lê só pela sessão (`auth.uid()`), sem parâmetro, e
--      só devolve linha para a conta ativa de convite (ou do
--      provisionamento) com a troca de senha pendente.
--   2. public.registrar_aceite_da_politica(): grava na trilha o aceite da
--      política de privacidade (P-262 proposta). Só com a troca pendente e
--      conta de convite ou do provisionamento: é chamado antes da senha, e
--      depois dela a pessoa não tem mais como repetir em laço. Uma linha
--      por conta: a segunda chamada devolve true sem gravar de novo. O IP e
--      a correlação são declarados pelo servidor, como nas outras RPCs de
--      acesso; o ator vem sempre da sessão.
--
-- R10: aditiva. Duas funções novas; nada muda no que o código anterior
-- chama. Idempotente: reaplicar não falha.
-- Prova: qa/banco/convite.sql (CNV01 a CNV06).
-- ---------------------------------------------------------------------

create or replace function public.ler_meu_convite()
returns table (nome text, email text, instalacao text, convidado_por text, primeiro_administrador boolean)
language sql stable security definer set search_path = ''
as $$
  select p.nome,
         p.email,
         (select i.nome_exibido from public.instalacao i limit 1),
         (select q.nome
            from public.convites_usuario c
            join public.perfis q on q.id = c.criado_por
           where c.usuario_id = p.id
           order by c.criado_em desc, c.id desc
           limit 1),
         privado.tem_papel('administrador')
           and coalesce((select i.bootstrap_concluido_em is null from public.instalacao i limit 1), false)
    from public.perfis p
   where p.id = (select auth.uid())
     and privado.usuario_ativo()
     and p.ativo
     and p.troca_de_senha_pendente
     and p.origem in ('convite', 'seed');
$$;
revoke execute on function public.ler_meu_convite() from public, anon;
grant execute on function public.ler_meu_convite() to authenticated;

create or replace function public.registrar_aceite_da_politica(
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_lote uuid;
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'sessao sem perfil ativo' using errcode = '42501';
  end if;
  select p.lote_demo_id into v_lote
    from public.perfis p
   where p.id = v_uid and p.ativo and p.troca_de_senha_pendente and p.origem in ('convite', 'seed')
     for update;
  if not found then
    raise exception 'aceite fora do convite' using errcode = '42501';
  end if;
  if exists (select 1 from public.auditoria a
              where a.ator_id = v_uid and a.tabela = 'public.perfis' and a.registro_id = v_uid::text
                and a.operacao = 'ACAO' and a.acao = 'politica_aceita') then
    return true;
  end if;
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'public.perfis', v_uid::text, 'ACAO', 'politica_aceita',
          jsonb_build_object('documento', 'politica_de_privacidade'), v_lote, p_ip, 'app', p_id_correlacao);
  return true;
end;
$$;
revoke execute on function public.registrar_aceite_da_politica(inet, uuid) from public, anon;
grant execute on function public.registrar_aceite_da_politica(inet, uuid) to authenticated;
