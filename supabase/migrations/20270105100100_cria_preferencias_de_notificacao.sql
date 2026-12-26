-- Spec 0030, fase A (RF-CP09 a RF-CP15; seção 6.2 e 6.3): as preferências da
-- pessoa. Uma linha em preferencias_notificacao quer dizer "desligado"; só o
-- canal e-mail pode ser desligado, e "aprovação pedida" nunca (RF-CP13).
create table if not exists privado.preferencias_notificacao (
  usuario_id uuid        not null references public.perfis (id) on delete cascade,
  evento     text        not null check (evento in ('criado', 'estado_alterado', 'atribuido', 'nota_publica',
                                                    'aprovacao_decidida', 'sla_alerta', 'sla_violado')),
  canal      text        not null check (canal = 'email'),
  criado_em  timestamptz not null default now(),
  primary key (usuario_id, evento, canal)
);
alter table privado.preferencias_notificacao enable row level security;
revoke all on privado.preferencias_notificacao from public, anon, authenticated, service_role;

create or replace function public.minhas_preferencias_de_notificacao()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  return jsonb_build_object('email_desligado', coalesce((
    select jsonb_agg(n.evento order by n.evento) from privado.preferencias_notificacao n
     where n.usuario_id = auth.uid() and n.canal = 'email'), '[]'::jsonb));
end;
$$;
revoke execute on function public.minhas_preferencias_de_notificacao() from public, anon, service_role;
grant execute on function public.minhas_preferencias_de_notificacao() to authenticated;

-- Grava tudo de uma vez. Cada campo é conferido só quando muda (E6): um fuso
-- ou portal antigo não impede salvar o tema. A linha do perfil é travada
-- primeiro (G0030-14a): duas gravações da mesma pessoa ficam em fila, e a
-- segunda não apaga a metade da primeira.
create or replace function public.salvar_minhas_preferencias(
  p_pagina text, p_portal bigint, p_tema text, p_densidade text, p_fuso text, p_email_desligado text[])
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_fuso text := nullif(p_fuso, '');
  v_portal bigint := case when p_pagina = 'portal' then p_portal end;
  v_eventos text[] := coalesce(p_email_desligado, '{}');
  v_cabe boolean;
  v public.perfis;
  v_campo text;
begin
  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('minhas_preferencias:' || v_uid::text, 60, 30, false) l;
  if not v_cabe then
    raise exception 'limite de gravações' using errcode = '54000';
  end if;
  select * into v from public.perfis p where p.id = v_uid for no key update;

  if p_pagina is distinct from v.pagina_inicial and coalesce(p_pagina, '') not in ('feed', 'portal') then
    v_campo := 'pagina';
  elsif (p_pagina is distinct from v.pagina_inicial or v_portal is distinct from v.portal_inicial_id)
        and p_pagina = 'portal'
        and not exists (select 1 from public.portais o
                         where o.id = v_portal and o.ativo and privado.alcanca_portal(o.id)
                           and (not privado.perfil_demo_isolado() or o.lote_demo_id is not null)) then
    v_campo := 'portal';
  elsif p_tema is distinct from v.tema and coalesce(p_tema, '') not in ('claro', 'escuro', 'sistema') then
    v_campo := 'tema';
  elsif p_densidade is distinct from v.densidade and coalesce(p_densidade, '') not in ('confortavel', 'compacta') then
    v_campo := 'densidade';
  elsif v_fuso is distinct from v.fuso and v_fuso is not null and not exists (
          select 1 from pg_catalog.pg_timezone_names z where z.name = v_fuso
             and (z.name ~ '^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)/' or z.name = 'UTC')) then
    v_campo := 'fuso';
  elsif exists (select 1 from unnest(v_eventos) x where x is null or x not in
                 ('criado', 'estado_alterado', 'atribuido', 'nota_publica', 'aprovacao_decidida', 'sla_alerta', 'sla_violado')) then
    v_campo := 'email_desligado';
  end if;
  if v_campo is not null then
    raise exception 'valor inválido' using errcode = '22023', detail = v_campo;
  end if;

  if (p_pagina, v_portal, p_tema, p_densidade, v_fuso) is distinct from
     (v.pagina_inicial, v.portal_inicial_id, v.tema, v.densidade, v.fuso) then
    update public.perfis set pagina_inicial = p_pagina, portal_inicial_id = v_portal,
           tema = p_tema, densidade = p_densidade, fuso = v_fuso where id = v_uid;
  end if;
  delete from privado.preferencias_notificacao n
   where n.usuario_id = v_uid and n.canal = 'email' and not (n.evento = any (v_eventos));
  insert into privado.preferencias_notificacao (usuario_id, evento, canal)
  select v_uid, x, 'email' from (select distinct unnest(v_eventos) as x) d
  on conflict do nothing;
  return jsonb_build_object('salvo', true);
end;
$$;
revoke execute on function public.salvar_minhas_preferencias(text, bigint, text, text, text, text[]) from public, anon, service_role;
grant execute on function public.salvar_minhas_preferencias(text, bigint, text, text, text, text[]) to authenticated;

-- Anonimização: as preferências saem junto. Gatilho próprio; a
-- anonimizar_titular não é recriada.
create or replace function privado.apagar_preferencias_do_anonimizado() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from privado.preferencias_notificacao n where n.usuario_id = new.id;
  return null;
end;
$$;
revoke execute on function privado.apagar_preferencias_do_anonimizado() from public, anon, authenticated, service_role;
create or replace trigger trg_perfis_apagar_preferencias after update of anonimizado_em on public.perfis
  for each row when (new.anonimizado_em is not null and old.anonimizado_em is null)
  execute function privado.apagar_preferencias_do_anonimizado();
