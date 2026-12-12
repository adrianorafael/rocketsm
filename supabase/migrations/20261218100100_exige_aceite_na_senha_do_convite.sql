-- ---------------------------------------------------------------------
-- 20261218100100_exige_aceite_na_senha_do_convite.sql
-- Revisão da spec 0019, achado 1 (docs/11-design/revisao-telas-0019.md):
-- a conta de convite definia a primeira senha por /trocar-senha (ou pela
-- Data API) sem o aceite da política e sem o link recente.
--
-- Agora public.concluir_definicao_de_senha(), para a conta ativa com a troca
-- de senha pendente:
--   1. origem `convite` ou `seed` (a senha nasce pelo link do convite,
--      RN-547): só conclui com o motivo `convite`, com a linha
--      `politica_aceita` da própria conta na trilha (RF-G07, P-262 proposta)
--      e com o método `invite` ou `recovery` no claim `amr` assinado, usado
--      há no máximo 16 minutos (os 15 minutos da P-247 mais a folga de 60 s
--      do relógio, igual à do app: lib/dominio/autenticacao.ts). Sem
--      qualquer um dos três: 42501 e nada muda (a senha já gravada no Auth
--      fica, mas a marca pendente continua e a pessoa só volta pelo aceite);
--   2. outra origem: o motivo `convite` é recusado (42501), para o
--      bootstrap do primeiro administrador (RN-547) só sair do convite.
-- O resto é cópia inteira de 20261205140000 (senha trocada de fato,
-- bootstrap, auditoria), com as linhas novas marcadas "Achado 1".
--
-- O `amr` vem de auth.jwt(), o claim que a Data API conferiu. A sessão
-- passa por refreshSession() entre o aceite e esta chamada: que o Auth
-- real mantenha o método e o horário do link no token renovado está a
-- verificar num projeto (PEND-212 e PEND-215 propostas; o falso do e2e mantém).
--
-- R10: mesma assinatura e mesmo retorno; o código 0.18.0 já chama com o
-- motivo `convite` pelo aceite (que grava a política antes) e com
-- `primeiro_acesso` pela TELA-008, que passa a falhar para a conta de
-- convite: é a correção. Idempotente: reaplicar não falha.
-- Migração própria para a Prova 32 (qa/banco/provar-regressao.sh): sem
-- ela, falham exatamente as CNV07 que dependem da barreira.
-- ---------------------------------------------------------------------

create or replace function public.concluir_definicao_de_senha(
  p_motivo text,
  p_ip inet default null,
  p_id_correlacao uuid default null
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pendente boolean;
  v_origem text;
  v_atual text;
  v_anterior text;
  v_bootstrap boolean := false;
  v_claims jsonb := auth.jwt();
begin
  if v_uid is null or not privado.usuario_ativo() then
    raise exception 'sessao sem perfil ativo' using errcode = '42501';
  end if;
  if p_motivo is null or p_motivo not in ('convite', 'primeiro_acesso', 'recuperacao') then
    raise exception 'motivo de senha desconhecido' using errcode = '22023';
  end if;

  select p.troca_de_senha_pendente, p.origem into v_pendente, v_origem from public.perfis p where p.id = v_uid for update;

  -- Achado 1: a primeira senha da conta de convite só sai do aceite.
  if v_pendente and v_origem in ('convite', 'seed') then
    if p_motivo <> 'convite' then
      raise exception 'senha do convite fora do aceite' using errcode = '42501';
    end if;
    if not exists (select 1 from public.auditoria a
                    where a.ator_id = v_uid and a.tabela = 'public.perfis' and a.registro_id = v_uid::text
                      and a.operacao = 'ACAO' and a.acao = 'politica_aceita') then
      raise exception 'senha do convite sem o aceite da politica' using errcode = '42501';
    end if;
    if not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(v_claims -> 'amr') = 'array'
                                              then v_claims -> 'amr' else '[]'::jsonb end) e
       where jsonb_typeof(e) = 'object'
         and e ->> 'method' in ('invite', 'recovery')
         and (e ->> 'timestamp') ~ '^[0-9]{1,12}$'
         and to_timestamp((e ->> 'timestamp')::bigint) > now() - interval '960 seconds'
         and to_timestamp((e ->> 'timestamp')::bigint) <= now() + interval '60 seconds'
    ) then
      raise exception 'senha do convite sem o link recente' using errcode = '42501';
    end if;
  elsif v_pendente and p_motivo = 'convite' then
    -- Achado 1: o motivo do convite (e o bootstrap) não serve a outra origem.
    raise exception 'motivo de convite fora do convite' using errcode = '42501';
  end if;

  v_atual := privado.resumo_da_senha(v_uid);
  select s.resumo into v_anterior from privado.senhas_conhecidas s where s.usuario_id = v_uid for update;

  -- A senha precisa ter mudado desde a última vez que o banco a viu. Com a
  -- marca ligada e sem resumo guardado não há como provar: recusa.
  if (v_pendente and v_anterior is null) or v_anterior = v_atual then
    raise exception 'senha nao foi trocada' using errcode = '42501';
  end if;

  insert into privado.senhas_conhecidas (usuario_id, resumo) values (v_uid, v_atual)
  on conflict (usuario_id) do update set resumo = excluded.resumo, atualizado_em = now();

  if v_pendente then
    update public.perfis set troca_de_senha_pendente = false where id = v_uid;
    -- RN-547: só o convite pendente do administrador conclui o bootstrap.
    if p_motivo = 'convite' and privado.tem_papel('administrador') then
      update public.instalacao set bootstrap_concluido_em = now()
       where bootstrap_concluido_em is null;
      v_bootstrap := found;
    end if;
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
