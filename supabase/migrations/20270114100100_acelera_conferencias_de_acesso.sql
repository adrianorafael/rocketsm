-- ---------------------------------------------------------------------
-- 20270114100100_acelera_conferencias_de_acesso.sql
-- PEND-421 (G0023-17): a fila e o resumo do console custavam 1,9 s e
-- 0,7 s com 200 registros num grupo, porque cada linha refazia o que não
-- depende da linha: `pode_ler_interno` chamava `acessos_atribuidos` cinco
-- vezes, `usuario_ativo` vinte e `nivel_grupo_tipo` cinquenta. Mesma regra,
-- menos trabalho, sem mudar assinatura, linguagem de quem chama nem grant:
--
--   1. `acessos_atribuidos` lê os níveis por junção com
--      `acessos_grupo_tipo` (chave `(grupo_id, tipo)`, sem linha vale
--      `atender_atribuidos`, como em `nivel_grupo_tipo`), em vez de uma
--      chamada por grupo e tipo.
--   2. `passa_trava_sensivel` passa a plpgsql e só lê papéis e grupos
--      diretos quando o registro é sensível; a conferência do lote de
--      demonstração continua antes de tudo, na mesma ordem lógica.
--   3. As três conferências de quem atende ganham uma versão interna que
--      recebe a pessoa e o alcance (`*_com`); as públicas viram invólucros
--      com o mesmo resultado, e `pode_ler_interno` calcula o papel e o
--      alcance uma vez por chamada. As internas não são executáveis por
--      ninguém além do dono.
--
-- A equivalência com as versões anteriores é conferida no ensaio (ATD14,
-- com as cópias antigas em pg_temp, para todas as pessoas e registros do
-- banco) e pelas verificações de RLS de sempre.
-- ---------------------------------------------------------------------

create or replace function privado.acessos_atribuidos(p_minimo text default 'ler') returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(g::text || ':' || t.tipo), '{}')
  from unnest(privado.meus_grupos()) as g
  cross join (values ('requisicao'), ('item_requisicao'), ('tarefa_catalogo'), ('incidente'),
                     ('tarefa_incidente'), ('problema'), ('tarefa_problema'), ('mudanca'),
                     ('tarefa_mudanca'), ('artigo')) as t (tipo)
  left join public.acessos_grupo_tipo a on a.grupo_id = g and a.tipo = t.tipo
  where case coalesce(a.nivel, 'atender_atribuidos')
          when 'nenhum' then 0 when 'ler_atribuidos' then 1
          when 'atender_atribuidos' then 2 when 'ler_todos' then 3 end
        >= case p_minimo when 'atender' then 2 else 1 end;
$$;

create or replace function privado.passa_trava_sensivel(p_tarefa_id bigint) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v        record;
  v_uid    uuid;
  v_diretos bigint[];
begin
  select t.id, t.lote_demo_id, t.sensivel, t.responsavel_id, t.grupo_restrito_id, t.grupo_atribuido_id, t.pai_id, t.tipo
    into v from public.tarefas t where t.id = p_tarefa_id;
  if not found then
    return false;
  end if;
  if v.lote_demo_id is null and privado.perfil_demo_isolado() then
    return false;
  end if;
  if not v.sensivel then
    return true;
  end if;
  if 'auditor' = any (privado.papeis_atuais()) then
    return true;
  end if;
  v_uid := (select auth.uid());
  v_diretos := privado.meus_grupos_diretos();
  return coalesce(
       v.responsavel_id = v_uid
    or v.grupo_restrito_id = any (v_diretos)
    or v.grupo_atribuido_id = any (v_diretos)
    or exists (select 1 from public.participantes_tarefa p where p.tarefa_id = v.id and p.usuario_id = v_uid)
    or exists (select 1 from public.grupos_sensiveis_tarefa gs
                where gs.tarefa_id = v.id and gs.grupo_id = any (v_diretos))
    or exists (select 1 from public.tarefas s
                where s.pai_id = v.id
                  and s.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca')
                  and (s.grupo_atribuido_id = any (v_diretos) or s.responsavel_id = v_uid))
    or (v.pai_id is not null and v.tipo <> 'item_requisicao'
        and exists (select 1 from public.tarefas pai
                     where pai.id = v.pai_id
                       and (pai.grupo_atribuido_id = any (v_diretos) or pai.responsavel_id = v_uid))),
    false);
end;
$$;

-- Versões internas: a pessoa e o alcance de atendimento vêm de quem chama.
create or replace function privado.pode_atender_tarefa_com(p_tarefa_id bigint, p_uid uuid, p_alcance text[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select privado.passa_trava_sensivel(t.id)
      and ( (t.grupo_atribuido_id::text || ':' || t.tipo) = any (p_alcance)
         or t.responsavel_id = p_uid
         or (t.tipo in ('mudanca', 'tarefa_mudanca') and privado.tem_papel('gestor_de_mudancas'))
         or exists (select 1 from public.tarefas pai
                     where pai.id = t.pai_id
                       and ((pai.grupo_atribuido_id::text || ':' || pai.tipo) = any (p_alcance)
                            or pai.responsavel_id = p_uid)) )
    from public.tarefas t where t.id = p_tarefa_id
  ), false);
$$;

create or replace function privado.atende_sctask_do_ritm_com(p_ritm_id bigint, p_uid uuid, p_alcance text[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.tarefas s
     where s.pai_id = p_ritm_id and s.tipo = 'tarefa_catalogo'
       and ((s.grupo_atribuido_id::text || ':' || s.tipo) = any (p_alcance) or s.responsavel_id = p_uid)
       and privado.passa_trava_sensivel(s.id)
  );
$$;

create or replace function privado.atende_tarefa_filha_com(p_pai_id bigint, p_uid uuid, p_alcance text[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.tarefas f
     where f.pai_id = p_pai_id and f.tipo in ('tarefa_incidente', 'tarefa_problema')
       and ((f.grupo_atribuido_id::text || ':' || f.tipo) = any (p_alcance) or f.responsavel_id = p_uid)
       and privado.passa_trava_sensivel(f.id)
  );
$$;

revoke execute on function privado.pode_atender_tarefa_com(bigint, uuid, text[]) from public, anon, authenticated, service_role;
revoke execute on function privado.atende_sctask_do_ritm_com(bigint, uuid, text[]) from public, anon, authenticated, service_role;
revoke execute on function privado.atende_tarefa_filha_com(bigint, uuid, text[]) from public, anon, authenticated, service_role;

-- As públicas: o mesmo resultado de antes (o papel de atendente vale para as três).
create or replace function privado.pode_atender_tarefa(p_tarefa_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.eh_atendente()
     and privado.pode_atender_tarefa_com(p_tarefa_id, (select auth.uid()), privado.acessos_atribuidos('atender'));
$$;

create or replace function privado.atende_sctask_do_ritm(p_ritm_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.eh_atendente()
     and privado.atende_sctask_do_ritm_com(p_ritm_id, (select auth.uid()), privado.acessos_atribuidos('atender'));
$$;

create or replace function privado.atende_tarefa_filha(p_pai_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select privado.eh_atendente()
     and privado.atende_tarefa_filha_com(p_pai_id, (select auth.uid()), privado.acessos_atribuidos('atender'));
$$;

-- Quem lê o interno: atende o registro, a SCTASK do RITM ou a tarefa filha,
-- ou é auditor (e o registro existe). Papel e alcance, uma vez.
create or replace function privado.pode_ler_interno(p_tarefa_id bigint) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid     uuid;
  v_alcance text[];
begin
  if privado.eh_atendente() then
    v_uid := (select auth.uid());
    v_alcance := privado.acessos_atribuidos('atender');
    if privado.pode_atender_tarefa_com(p_tarefa_id, v_uid, v_alcance)
       or privado.atende_sctask_do_ritm_com(p_tarefa_id, v_uid, v_alcance)
       or privado.atende_tarefa_filha_com(p_tarefa_id, v_uid, v_alcance) then
      return true;
    end if;
  end if;
  return privado.tem_papel('auditor') and exists (select 1 from public.tarefas t where t.id = p_tarefa_id);
end;
$$;
