-- ---------------------------------------------------------------------
-- 20261218100200_ajusta_leitura_do_convite_e_aceite.sql
-- Revisão da spec 0019 (docs/11-design/revisao-telas-0019.md):
--
--   Achado 9: public.ler_meu_convite() só diz `primeiro_administrador`
--     para a conta de origem `seed` (o provisionamento), não para qualquer
--     administrador convidado antes do bootstrap.
--   Achado 8: public.registrar_aceite_da_politica() ignora o `p_ip` de quem
--     chama e grava o IP nulo: pela Data API, o convidado mandaria qualquer
--     valor, e esta é a linha que prova o consentimento. O parâmetro fica
--     (R10: o código 0.18.0 o passa); a versão do documento aceito fica
--     para a decisão do PO (PEND-213 proposta).
--
-- Cópia inteira das duas funções de 20261218100000, com as linhas novas
-- marcadas "Achado 8" e "Achado 9"; mesmas assinaturas e mesmo formato de
-- resposta (o esquema Zod estrito de lib/dados/autenticacao.ts não muda).
-- As guardas (sessão ativa, troca pendente, origem de convite) continuam;
-- a Prova 31 (qa/banco/provar-regressao.sh) as sabota NESTA cópia, que é
-- a vigente, e exige que falhem exatamente CNV02a, CNV02b, CNV05a, CNV05b
-- e CNV05e (PEND-214 proposta).
--
-- R10: aditiva. Idempotente: reaplicar não falha.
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
         -- Achado 9: o primeiro administrador é a conta do provisionamento.
         p.origem = 'seed'
           and privado.tem_papel('administrador')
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
  -- Achado 8: o IP declarado por quem chama não vai à trilha (p_ip ignorado).
  insert into public.auditoria (ator_id, ator_tipo, tabela, registro_id, operacao, acao, depois, lote_demo_id, ip, canal, id_correlacao)
  values (v_uid, 'usuario', 'public.perfis', v_uid::text, 'ACAO', 'politica_aceita',
          jsonb_build_object('documento', 'politica_de_privacidade'), v_lote, null, 'app', p_id_correlacao);
  return true;
end;
$$;
revoke execute on function public.registrar_aceite_da_politica(inet, uuid) from public, anon;
grant execute on function public.registrar_aceite_da_politica(inet, uuid) to authenticated;
