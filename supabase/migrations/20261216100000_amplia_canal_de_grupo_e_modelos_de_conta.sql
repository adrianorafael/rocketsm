-- =====================================================================
-- Spec 0016: canal do Teams pelo despacho, recifragem da chave de dados e
-- avisos de conta pelos modelos, parte 1 (coluna, famílias de variáveis,
-- renderização e modelos de fábrica).
--
-- Só aditiva (R10): coluna nova com padrão, funções recriadas com a mesma
-- assinatura e modelos novos. Nenhuma coluna removida.
--
-- Duas portas, provadas pelas mesmas fixtures (tests/fixtures/canais-casos.json):
-- privado.modelo_invalido = motivoDoModeloInvalido e
-- privado.renderizar_modelo = renderizar (lib/dominio/notificacoes/modelos.ts).
-- Mudar uma exige mudar a outra.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Eventos do canal do grupo (RF-Y04, RN-467, divergência 1)
-- ---------------------------------------------------------------------
-- Padrão vazio: nada sai para o canal até o administrador escolher. Fora do
-- grant de leitura da sessão (grupos tem grant por coluna); só as RPCs da
-- administração e o despacho a leem.
alter table public.grupos add column if not exists canal_eventos text[] not null default '{}';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ck_grupos_canal_eventos') then
    alter table public.grupos add constraint ck_grupos_canal_eventos check (
      canal_eventos <@ array['registro_criado', 'atribuido_sem_responsavel', 'sla_alerta', 'sla_violado',
                             'incidente_grave']::text[]);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Famílias de variáveis (RF-Y09, divergência 10)
-- ---------------------------------------------------------------------
-- conta_*: o link (obrigatório) e o nome da pessoa; aviso_*: o título e o
-- texto do aviso; o resto, os eventos (lista da spec 0014).
create or replace function privado.variaveis_da_familia(p_codigo text) returns text[]
language sql immutable set search_path = ''
as $$
  select case
    when p_codigo like 'conta\_%' then array['link', 'pessoa.nome']
    when p_codigo like 'aviso\_%' then array['aviso.titulo', 'aviso.texto']
    else array['registro.numero', 'registro.tipo', 'registro.titulo', 'registro.estado', 'registro.prioridade',
               'evento.frase', 'link']
  end;
$$;
revoke execute on function privado.variaveis_da_familia(text) from public, anon, authenticated;

-- Cópia de 20261214100000 com UMA mudança: a lista permitida é a da família
-- do código. Mesma ordem de motivoDoModeloInvalido.
create or replace function privado.modelo_invalido(p_codigo text, p_canal text, p_assunto text, p_corpo text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  re constant text := '\{\{\s*([^{}]*?)\s*\}\}';
  brancos constant text := E' \t\n\r\f\v' || chr(160) || chr(65279) || chr(8232) || chr(8233);
  permitidas constant text[] := privado.variaveis_da_familia(p_codigo);
  a text := coalesce(p_assunto, '');
  c text := coalesce(p_corpo, '');
  nomes text[];
  resto text;
begin
  if btrim(c, brancos) = '' then
    return 'corpo_vazio';
  end if;
  if char_length(c) > 20000 then
    return 'corpo_longo';
  end if;
  if char_length(a) > 200 then
    return 'assunto_longo';
  end if;
  if p_canal = 'email' and btrim(a, brancos) = '' then
    return 'assunto_obrigatorio';
  end if;
  foreach resto in array array[regexp_replace(a, re, '', 'g'), regexp_replace(c, re, '', 'g')] loop
    if position('{{' in resto) > 0 or position('}}' in resto) > 0 then
      return 'chave_malformada';
    end if;
  end loop;
  select coalesce(array_agg(btrim(x.m[1], brancos)), '{}') into nomes
    from (select regexp_matches(a, re, 'g') as m union all select regexp_matches(c, re, 'g')) x;
  if exists (select 1 from unnest(nomes) n where n ~* '(priv|intern)') then
    return 'variavel_proibida';
  end if;
  if exists (select 1 from unnest(nomes) n where not n = any (permitidas)) then
    return 'variavel_desconhecida';
  end if;
  if p_codigo like 'conta\_%' and not ('link' = any (nomes)) then
    return 'link_obrigatorio';
  end if;
  return null;
end;
$$;
revoke execute on function privado.modelo_invalido(text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Renderização de passada única (RF-Y10, divergência 11)
-- ---------------------------------------------------------------------
-- Troca cada {{ nome }} (nome de qualquer família) pelo valor de p_valores;
-- nome fora das famílias ou sem valor vira texto vazio. O que foi inserido
-- nunca é lido de novo: o laço avança depois da troca. A chave {{...}} é a
-- mesma do TypeScript: {{, caracteres sem chave, }}.
create or replace function privado.renderizar_modelo(p_texto text, p_valores jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  brancos constant text := E' \t\n\r\f\v' || chr(160) || chr(65279) || chr(8232) || chr(8233);
  todas constant text[] := privado.variaveis_da_familia('conta_') || privado.variaveis_da_familia('aviso_')
                           || privado.variaveis_da_familia('');
  resto text := coalesce(p_texto, '');
  saida text := '';
  m text[];
  nome text;
  pos integer;
begin
  loop
    m := regexp_match(resto, '\{\{([^{}]*)\}\}');
    exit when m is null;
    pos := position('{{' || m[1] || '}}' in resto);
    nome := btrim(m[1], brancos);
    saida := saida || left(resto, pos - 1)
             || case when nome = any (todas) then coalesce(p_valores ->> nome, '') else '' end;
    resto := substr(resto, pos + char_length(m[1]) + 4);
  end loop;
  return saida || resto;
end;
$$;
revoke execute on function privado.renderizar_modelo(text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Modelos de fábrica (RF-Y11, RF-Y13, PEND-061)
-- ---------------------------------------------------------------------
insert into public.modelos_mensagem (codigo, canal, assunto, corpo, assunto_fabrica, corpo_fabrica)
values
  ('aviso_conta_email', 'email', '{{aviso.titulo}}',
   E'{{aviso.texto}}\n\nMensagem automática do FeedSM.',
   '{{aviso.titulo}}', E'{{aviso.texto}}\n\nMensagem automática do FeedSM.'),
  ('conta_convite_email', 'email', 'Seu acesso ao FeedSM',
   E'Olá, {{pessoa.nome}}.\n\nA administração do FeedSM criou um acesso para você.\n\n'
   'Para definir a sua senha e entrar, abra o link: {{link}}\n\n'
   'O link vale por tempo limitado e uma vez só. Se você não esperava esta mensagem, ignore-a.',
   'Seu acesso ao FeedSM',
   E'Olá, {{pessoa.nome}}.\n\nA administração do FeedSM criou um acesso para você.\n\n'
   'Para definir a sua senha e entrar, abra o link: {{link}}\n\n'
   'O link vale por tempo limitado e uma vez só. Se você não esperava esta mensagem, ignore-a.'),
  ('conta_definir_senha_email', 'email', 'Defina a sua senha no FeedSM',
   E'Olá, {{pessoa.nome}}.\n\nPara definir a sua senha no FeedSM, abra o link: {{link}}\n\n'
   'O link vale por tempo limitado e uma vez só. Se você não pediu, ignore esta mensagem.',
   'Defina a sua senha no FeedSM',
   E'Olá, {{pessoa.nome}}.\n\nPara definir a sua senha no FeedSM, abra o link: {{link}}\n\n'
   'O link vale por tempo limitado e uma vez só. Se você não pediu, ignore esta mensagem.')
on conflict (codigo) do nothing;

-- O despacho lê só os modelos de evento: os de conta e os de aviso ficam de fora.
create or replace function privado.modelos_ativos() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('codigo', m.codigo, 'canal', m.canal, 'assunto', m.assunto,
                                               'corpo', m.corpo) order by m.codigo), '[]'::jsonb)
    from public.modelos_mensagem m where m.ativo and m.codigo not like 'conta\_%' and m.codigo not like 'aviso\_%';
$$;
revoke execute on function privado.modelos_ativos() from public, anon, authenticated;

-- A leitura do painel mostra as variáveis da família de cada modelo.
create or replace function privado.modelo_em_json(m public.modelos_mensagem) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', m.id, 'codigo', m.codigo, 'canal', m.canal, 'assunto', m.assunto, 'corpo', m.corpo, 'ativo', m.ativo,
    'de_fabrica', m.corpo_fabrica is not null and m.assunto is not distinct from m.assunto_fabrica
                  and m.corpo = m.corpo_fabrica,
    'restauravel', m.corpo_fabrica is not null, 'atualizado_em', m.atualizado_em,
    'variaveis', to_jsonb(privado.variaveis_da_familia(m.codigo)));
$$;
revoke execute on function privado.modelo_em_json(public.modelos_mensagem) from public, anon, authenticated;
