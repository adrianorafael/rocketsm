-- ---------------------------------------------------------------------
-- Spec 0034, entrega A (RF-AD08, condição C2): identificação da instalação
-- (nome da empresa e encarregado de dados). O nome e o e-mail do
-- encarregado são públicos (grant de instalacao a anon), e dois itens do
-- checklist de go-live leem estas colunas.
--
-- Recusas: 42501 (guarda), 40001 (outra pessoa gravou antes), 22023
-- (formato) e 23514 (apagar o encarregado depois do go-live). O formato tem
-- duas portas, esta e lib/dominio/configuracao/identificacao.ts, provadas
-- por tests/fixtures/identificacao-casos.json.
--
-- R10: aditiva. Só funções novas. Idempotente.
-- ---------------------------------------------------------------------

-- Caractere de controle (C0, C1) ou de direção e de largura zero.
create or replace function privado.texto_de_identificacao_invalido(p_texto text) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(p_texto, '') ~ '[\u0001-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]';
$$;
revoke execute on function privado.texto_de_identificacao_invalido(text) from public, anon, authenticated;

-- Normaliza e confere; devolve os três valores (encarregado vazio é nulo).
create or replace function privado.conferir_identificacao(p_nome_empresa text, p_dpo_nome text, p_dpo_email text)
returns text[]
language plpgsql immutable set search_path = ''
as $$
declare
  v_nome  text := btrim(coalesce(p_nome_empresa, ''), ' ');
  v_dpo   text := nullif(btrim(coalesce(p_dpo_nome, ''), ' '), '');
  v_email text := nullif(btrim(coalesce(p_dpo_email, ''), ' '), '');
begin
  if privado.texto_de_identificacao_invalido(concat(p_nome_empresa, p_dpo_nome, p_dpo_email)) then
    raise exception 'caractere não permitido' using errcode = '22023';
  end if;
  if char_length(v_nome) not between 1 and 120 or v_nome = 'Empresa não configurada' then
    raise exception 'nome da empresa inválido' using errcode = '22023';
  end if;
  if (v_dpo is null) <> (v_email is null) then
    raise exception 'encarregado incompleto' using errcode = '22023';
  end if;
  if char_length(v_dpo) > 120 or char_length(v_email) > 254 or v_email !~ '^[^@ ]+@[^@ ]+\.[^@ ]+$' then
    raise exception 'encarregado inválido' using errcode = '22023';
  end if;
  return array[v_nome, v_dpo, v_email];
end;
$$;
revoke execute on function privado.conferir_identificacao(text, text, text) from public, anon, authenticated;

create or replace function public.ler_identificacao_da_instalacao() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform privado.exigir_consulta_de_pessoas();
  return (select jsonb_build_object('nome_empresa', i.nome_empresa, 'dpo_nome', i.dpo_nome,
                                    'dpo_email', i.dpo_email, 'atualizado_em', i.atualizado_em)
            from public.instalacao i where i.id);
end;
$$;
revoke execute on function public.ler_identificacao_da_instalacao() from public, anon;
grant execute on function public.ler_identificacao_da_instalacao() to authenticated;

create or replace function public.salvar_identificacao_da_instalacao(
  p_nome_empresa text, p_dpo_nome text, p_dpo_email text, p_atualizado_em timestamptz,
  p_id_correlacao uuid default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v       text[];
  i       public.instalacao;
  v_agora timestamptz;
begin
  perform privado.exigir_administrador_aal2();
  perform privado.marcar_correlacao(p_id_correlacao);
  v := privado.conferir_identificacao(p_nome_empresa, p_dpo_nome, p_dpo_email);
  select * into i from public.instalacao x where x.id for update;
  if i.atualizado_em is distinct from p_atualizado_em then
    raise exception 'a identificação mudou' using errcode = '40001';
  end if;
  if i.go_live_concluido_em is not null and v[2] is null then
    raise exception 'o encarregado não se apaga depois do go-live' using errcode = '23514';
  end if;
  update public.instalacao set nome_empresa = v[1], dpo_nome = v[2], dpo_email = v[3]
   where id
  returning atualizado_em into v_agora;
  return jsonb_build_object('nome_empresa', v[1], 'dpo_nome', v[2], 'dpo_email', v[3], 'atualizado_em', v_agora);
end;
$$;
revoke execute on function public.salvar_identificacao_da_instalacao(text, text, text, timestamptz, uuid) from public, anon;
grant execute on function public.salvar_identificacao_da_instalacao(text, text, text, timestamptz, uuid) to authenticated;
