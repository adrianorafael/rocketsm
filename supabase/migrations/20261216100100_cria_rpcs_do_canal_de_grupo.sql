-- =====================================================================
-- Spec 0016: canal do Teams pelo despacho, parte 2 (RPCs dos eventos do
-- canal do grupo, RF-Y04). Administrador ativo com MFA satisfeito
-- (privado.entrar_na_administracao), só authenticated. Só aditiva (R10).
-- =====================================================================

-- Canal do grupo, os eventos escolhidos e a lista permitida (RN-467). Nunca
-- a URL nem o texto cifrado.
create or replace function public.ler_eventos_canal_grupo(p_grupo bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.grupos;
begin
  perform privado.entrar_na_administracao(null);
  select * into g from public.grupos x where x.id = p_grupo;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  return jsonb_build_object('id', g.id, 'canal_chat', g.canal_chat, 'definido', g.canal_teams_url_cifrada is not null,
                            'eventos', to_jsonb(g.canal_eventos),
                            'permitidos', to_jsonb(array['registro_criado', 'atribuido_sem_responsavel', 'sla_alerta',
                                                         'sla_violado', 'incidente_grave']),
                            'atualizado_em', g.atualizado_em);
end;
$$;

-- Grava os eventos com a trava; só em grupo com o canal do Teams ligado
-- (22023 senão). Lista fora da allowlist cai no check da coluna (23514).
create or replace function public.definir_eventos_canal_grupo(p_grupo bigint, p_eventos text[], p_atualizado_em timestamptz,
                                                              p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  g public.grupos;
  v_eventos text[] := array(select distinct e from unnest(coalesce(p_eventos, '{}')) e order by e);
begin
  perform privado.entrar_na_administracao(p_id_correlacao);
  select * into g from public.grupos x where x.id = p_grupo for update;
  if not found then
    raise exception 'grupo não encontrado' using errcode = 'P0002';
  end if;
  if g.atualizado_em is distinct from p_atualizado_em then
    raise exception 'grupo alterado' using errcode = '40001';
  end if;
  if g.canal_chat <> 'teams' or g.canal_teams_url_cifrada is null then
    raise exception 'grupo sem canal' using errcode = '22023';
  end if;
  update public.grupos set canal_eventos = v_eventos where id = p_grupo returning * into g;
  perform privado.registrar_acao_de_pessoas('canal_eventos_definidos', 'grupos', g.id::text,
                                            jsonb_build_object('eventos', to_jsonb(v_eventos)));
  return jsonb_build_object('id', g.id, 'eventos', to_jsonb(g.canal_eventos), 'atualizado_em', g.atualizado_em);
end;
$$;

do $$
declare
  v_funcao text;
begin
  foreach v_funcao in array array[
    'public.ler_eventos_canal_grupo(bigint)',
    'public.definir_eventos_canal_grupo(bigint, text[], timestamptz, uuid)']
  loop
    execute format('revoke execute on function %s from public, anon', v_funcao);
    execute format('grant execute on function %s to authenticated', v_funcao);
  end loop;
end;
$$;
