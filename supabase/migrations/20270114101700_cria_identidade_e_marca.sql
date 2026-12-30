-- ---------------------------------------------------------------------
-- Spec 0032, seção 17 (entrega B): a cor primária e o texto de boas-vindas
-- do portal (TELA-216) e a cor primária da instalação (TELA-217). O nome da
-- empresa e o encarregado têm um só escritor, a identificação da spec 0034.
--
-- O contraste do texto branco sobre a cor tem duas portas: esta
-- (privado.contraste_com_branco) e lib/dominio/catalogo/marca.ts, provadas
-- por tests/fixtures/marca-casos.json (ADC14). Abaixo de 4,5, 23514 com
-- detail "contraste".
--
-- Recusas: 42501 (guarda), P0002 (portal), 40001 (versão), 22023 (formato,
-- chave) e 23514 (contraste). R10: aditiva, só funções novas, leituras
-- novas (ler_portais_da_administracao é lida por esquema estrito).
-- Idempotente.
-- ---------------------------------------------------------------------

-- A razão de contraste do branco sobre a cor (WCAG 2.2), de 1 a 21.
create or replace function privado.contraste_com_branco(p_cor text) returns double precision
language plpgsql immutable set search_path = ''
as $$
declare
  v_l double precision := 0;
  v_s double precision;
  v_pesos double precision[] := array[0.2126, 0.7152, 0.0722];
begin
  if p_cor is null or p_cor !~ '^#[0-9A-Fa-f]{6}$' then
    return null;
  end if;
  for i in 1..3 loop
    v_s := ('x' || substr(p_cor, 2 * i, 2))::bit(8)::integer / 255.0::double precision;
    v_s := case when v_s <= 0.04045 then v_s / 12.92 else power((v_s + 0.055) / 1.055, 2.4) end;
    v_l := v_l + v_pesos[i] * v_s;
  end loop;
  return 1.05 / (v_l + 0.05);
end;
$$;
revoke execute on function privado.contraste_com_branco(text) from public, anon, authenticated, service_role;

-- Cor vazia é nula; fora do formato, 22023; abaixo de 4,5, 23514.
create or replace function privado.cor_da_marca(p_cor text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := nullif(btrim(coalesce(p_cor, '')), '');
begin
  if v is null then
    return null;
  end if;
  if v !~ '^#[0-9A-Fa-f]{6}$' then
    perform privado.catalogo_recusa('22023', 'cor');
  end if;
  if privado.contraste_com_branco(v) < 4.5 then -- regra de contraste
    perform privado.catalogo_recusa('23514', 'contraste');
  end if;
  return upper(v);
end;
$$;
revoke execute on function privado.cor_da_marca(text) from public, anon, authenticated, service_role;

create or replace function public.ler_identidade_do_portal(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null); -- ler_identidade_do_portal
  return (select jsonb_build_object('cor_primaria', p.cor_primaria, 'texto_boas_vindas', p.texto_boas_vindas,
                                    'atualizado_em', p.atualizado_em,
                                    'cor_da_instalacao', (select i.cor_primaria from public.instalacao i where i.id))
            from public.portais p where p.id = p_id);
end;
$$;

create or replace function public.salvar_identidade_do_portal(
  p_id bigint, p_atualizado_em timestamptz, p_cor text, p_texto text, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.portais;
  v_cor text;
  v_texto text := nullif(btrim(coalesce(p_texto, '')), '');
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_identidade_do_portal
  select * into v from public.portais x where x.id = p_id for no key update;
  if not found then
    perform privado.catalogo_recusa('P0002', 'portal');
  end if;
  if v.atualizado_em is distinct from p_atualizado_em then
    perform privado.catalogo_recusa('40001', 'versao');
  end if;
  v_cor := privado.cor_da_marca(p_cor);
  if char_length(v_texto) > 1000 or privado.texto_de_identificacao_invalido(replace(v_texto, chr(10), '')) then
    perform privado.catalogo_recusa('22023', 'texto');
  end if;
  update public.portais set cor_primaria = v_cor, texto_boas_vindas = v_texto where id = p_id
    returning atualizado_em into v.atualizado_em;
  return jsonb_build_object('atualizado_em', v.atualizado_em);
end;
$$;

create or replace function public.ler_marca_da_instalacao() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.entrar_na_administracao(null); -- ler_marca_da_instalacao
  return (select jsonb_build_object('cor_primaria', i.cor_primaria, 'atualizado_em', i.atualizado_em)
            from public.instalacao i where i.id);
end;
$$;

create or replace function public.salvar_marca_da_instalacao(
  p_atualizado_em timestamptz, p_dados jsonb, p_id_correlacao uuid default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v public.instalacao;
  v_cor text;
begin
  perform privado.entrar_na_administracao(p_id_correlacao); -- salvar_marca_da_instalacao
  perform privado.catalogo_chaves(p_dados, array['cor_primaria']);
  select * into v from public.instalacao i where i.id for no key update;
  if v.atualizado_em is distinct from p_atualizado_em then
    perform privado.catalogo_recusa('40001', 'versao');
  end if;
  -- A coluna não aceita nulo: vazia volta à cor de fábrica.
  v_cor := coalesce(privado.cor_da_marca(p_dados ->> 'cor_primaria'), '#1F4E79');
  update public.instalacao set cor_primaria = v_cor where id returning atualizado_em into v.atualizado_em;
  return jsonb_build_object('atualizado_em', v.atualizado_em);
end;
$$;

revoke execute on function public.ler_identidade_do_portal(bigint),
  public.salvar_identidade_do_portal(bigint, timestamptz, text, text, uuid),
  public.ler_marca_da_instalacao(),
  public.salvar_marca_da_instalacao(timestamptz, jsonb, uuid)
  from public, anon, service_role;
grant execute on function public.ler_identidade_do_portal(bigint),
  public.salvar_identidade_do_portal(bigint, timestamptz, text, text, uuid),
  public.ler_marca_da_instalacao(),
  public.salvar_marca_da_instalacao(timestamptz, jsonb, uuid)
  to authenticated;
