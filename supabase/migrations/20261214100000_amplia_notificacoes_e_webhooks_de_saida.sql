-- =====================================================================
-- Spec 0014: notificações e integrações de saída, parte 1 (colunas,
-- modelos de fábrica e as regras com porta TypeScript).
--
-- Só aditiva (R10): colunas novas com padrão, funções novas, gatilho novo
-- em modelos_mensagem e a trilha de webhooks_saida recriada com mais
-- colunas omitidas. Nenhuma coluna removida, nenhuma assinatura mudada.
--
-- Duas portas, provadas pelas mesmas fixtures (tests/fixtures/saida-casos.json):
-- privado.url_de_saida_invalida = motivoDaUrlDeSaida
-- (lib/dominio/integracoes/saida.ts) e privado.modelo_invalido =
-- motivoDoModeloInvalido (lib/dominio/notificacoes/modelos.ts). Mudar uma
-- exige mudar a outra. A guarda do destino em webhooks_saida fica na
-- migração 20261214100300 (Prova 17).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Webhooks de saída (RF-X03 a RF-X05)
-- ---------------------------------------------------------------------
-- identificador: o UUID que a Server Action gera antes de gravar, para o
-- AAD do segredo (divergência 4: o id só existe depois do insert).
alter table public.webhooks_saida add column if not exists identificador uuid not null default gen_random_uuid();
create unique index if not exists uq_webhooks_saida_identificador on public.webhooks_saida (identificador);
-- Os quatro últimos caracteres do segredo vigente ("Segredo terminado em", RF-341).
alter table public.webhooks_saida add column if not exists segredo_final text check (segredo_final ~ '^[!-~]{4}$');
-- Rotação (CTRL-019): o segredo anterior assina junto por 24 horas.
alter table public.webhooks_saida add column if not exists segredo_anterior_cifrado bytea;
alter table public.webhooks_saida add column if not exists segredo_anterior_nonce bytea
  check (octet_length(segredo_anterior_nonce) = 12);
alter table public.webhooks_saida add column if not exists segredo_anterior_versao smallint check (segredo_anterior_versao > 0);
alter table public.webhooks_saida add column if not exists segredo_anterior_ate timestamptz;
alter table public.webhooks_saida add column if not exists atualizado_em timestamptz not null default now();
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ck_webhooks_segredo_anterior') then
    alter table public.webhooks_saida add constraint ck_webhooks_segredo_anterior check (
      (segredo_anterior_cifrado is null) = (segredo_anterior_nonce is null)
      and (segredo_anterior_cifrado is null) = (segredo_anterior_versao is null)
      and (segredo_anterior_cifrado is null) = (segredo_anterior_ate is null));
  end if;
end;
$$;
-- RN-597: as 72 horas sem sucesso contam do último sucesso ou da última
-- ativação (criação ou reativação), o que vier depois.
alter table public.webhooks_saida add column if not exists ativado_em timestamptz not null default now();
-- A trava do painel (atualizado_em) só anda com a configuração: a entrega
-- muda falhas e último sucesso a todo minuto e não pode derrubar a edição.
create or replace function privado.definir_atualizado_em_webhook() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.nome, new.url, new.eventos, new.tipos_registro, new.estado, new.segredo_cifrado, new.segredo_anterior_cifrado)
     is distinct from (old.nome, old.url, old.eventos, old.tipos_registro, old.estado, old.segredo_cifrado,
                       old.segredo_anterior_cifrado) then
    new.atualizado_em := now();
  end if;
  return new;
end;
$$;
revoke execute on function privado.definir_atualizado_em_webhook() from public, anon, authenticated;
create or replace trigger trg_webhooks_saida_atualizado_em before update on public.webhooks_saida
  for each row execute function privado.definir_atualizado_em_webhook();
-- Trilha sem segredo (nem o anterior) e sem o que muda a cada entrega.
create or replace trigger trg_auditoria_webhooks after insert or update or delete on public.webhooks_saida
  for each row execute function privado.registrar_auditoria('segredo_cifrado', 'segredo_nonce', 'ultimo_sucesso_em',
                                                            'segredo_anterior_cifrado', 'segredo_anterior_nonce',
                                                            'falhas_consecutivas');
create index if not exists idx_webhooks_saida_versao on public.webhooks_saida (versao_chave);

-- ---------------------------------------------------------------------
-- 2. Regras de notificação (RF-X14, divergência 11)
-- ---------------------------------------------------------------------
alter table public.regras_notificacao add column if not exists atualizado_em timestamptz not null default now();
alter table public.regras_notificacao add column if not exists desativada_em timestamptz;
alter table public.regras_notificacao add column if not exists desativada_por uuid references public.perfis (id) on delete set null;
create index if not exists idx_regras_notificacao_desativada_por on public.regras_notificacao (desativada_por);
create or replace trigger trg_regras_notificacao_atualizado_em before update on public.regras_notificacao
  for each row execute function privado.definir_atualizado_em();

-- ---------------------------------------------------------------------
-- 3. Modelos de mensagem (RF-X12, RF-X13)
-- ---------------------------------------------------------------------
alter table public.modelos_mensagem add column if not exists assunto_fabrica text check (char_length(assunto_fabrica) <= 200);
alter table public.modelos_mensagem add column if not exists corpo_fabrica text check (char_length(corpo_fabrica) <= 20000);
create or replace trigger trg_modelos_mensagem_atualizado_em before update on public.modelos_mensagem
  for each row execute function privado.definir_atualizado_em();
create or replace trigger trg_auditoria_modelos_mensagem after insert or update or delete on public.modelos_mensagem
  for each row execute function privado.registrar_auditoria();

-- ---------------------------------------------------------------------
-- 4. Endereço fora da faixa pública (porta de lib/dominio/enderecos.ts)
-- ---------------------------------------------------------------------
-- IPv4: 0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.0.0/24,
-- 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4,
-- 240/4. IPv6: não especificado, loopback, IPv4 mapeado, compatível ou
-- traduzido (64:ff9b::/96) com IPv4 reservado, fc00::/7, fe80::/10,
-- fec0::/10, ff00::/8 e 2001:db8::/32.
create or replace function privado.ip_reservado(p inet) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  v4 constant inet[] := array['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
                              '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.168.0.0/16', '198.18.0.0/15',
                              '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4']::inet[];
begin
  if p is null then
    return true;
  end if;
  if family(p) = 4 then
    return host(p)::inet <<= any (v4);
  end if;
  if p = '::'::inet or p = '::1'::inet then
    return true;
  end if;
  -- IPv4 embutido: o deslocamento dentro do /96 é o próprio IPv4.
  if p <<= '::ffff:0:0/96'::inet then
    return ('0.0.0.0'::inet + (p - '::ffff:0:0'::inet)) <<= any (v4);
  end if;
  if p <<= '::/96'::inet then
    return ('0.0.0.0'::inet + (p - '::'::inet)) <<= any (v4);
  end if;
  if p <<= '64:ff9b::/96'::inet then
    return ('0.0.0.0'::inet + (p - '64:ff9b::'::inet)) <<= any (v4);
  end if;
  return p <<= any (array['fc00::/7', 'fe80::/10', 'fec0::/10', 'ff00::/8', '2001:db8::/32']::inet[]);
end;
$$;
revoke execute on function privado.ip_reservado(inet) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Destino de saída (RF-X01): a URL já normalizada pelo URL do WHATWG
-- ---------------------------------------------------------------------
-- Devolve o motivo ou nulo, com os mesmos códigos de motivoDaUrlDeSaida.
create or replace function privado.url_de_saida_invalida(p_url text) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_url, ''), E' \t\n\r\f\v');
  m text[];
  a text;
  h text;
  ip inet;
begin
  if v = '' then
    return 'vazia';
  end if;
  if char_length(v) > 2000 then
    return 'longa';
  end if;
  if v ~ '[[:space:][:cntrl:]]' then
    return 'malformada';
  end if;
  m := regexp_match(v, '^([A-Za-z][A-Za-z0-9+.-]*):');
  if m is null then
    return 'malformada';
  end if;
  if lower(m[1]) <> 'https' then
    return 'protocolo';
  end if;
  a := substring(v from '^[A-Za-z]+://([^/?#]*)');
  if a is null or a = '' then
    return 'malformada';
  end if;
  if position('@' in a) > 0 then
    return 'credencial';
  end if;
  m := regexp_match(a, '^(\[[0-9A-Fa-f:.]+\]|[^:\[\]]+)(:[0-9]*)?$');
  if m is null then
    return 'malformada';
  end if;
  if m[2] is not null and m[2] not in (':', ':443') then
    return 'porta';
  end if;
  h := lower(m[1]);
  if left(h, 1) = '[' then
    begin
      ip := substr(h, 2, char_length(h) - 2)::inet;
    exception when others then
      return 'malformada';
    end;
    return case when privado.ip_reservado(ip) then 'ip_reservado' end;
  end if;
  if h ~ '^[0-9]{1,3}(\.[0-9]{1,3}){3}$' then
    if exists (select 1 from unnest(string_to_array(h, '.')) o where o::integer > 255) then
      return 'malformada';
    end if;
    return case when privado.ip_reservado(h::inet) then 'ip_reservado' end;
  end if;
  if h !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' or h = 'localhost' or h like '%.localhost' or h ~ '\.[0-9]+$' then
    return 'host';
  end if;
  return null;
end;
$$;
revoke execute on function privado.url_de_saida_invalida(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Modelo de mensagem (RF-X12; divergências 1 e 2)
-- ---------------------------------------------------------------------
-- Mesma ordem de motivoDoModeloInvalido: corpo vazio ou longo, assunto
-- longo, assunto do e-mail, chave sem par, variável proibida (nome com
-- priv ou intern), variável fora da lista, {{link}} nos modelos de conta.
-- O tamanho conta caracteres (o TypeScript conta unidades UTF-16: só
-- difere em caractere fora do plano básico, que nenhuma fixture usa).
create or replace function privado.modelo_invalido(p_codigo text, p_canal text, p_assunto text, p_corpo text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  re constant text := '\{\{\s*([^{}]*?)\s*\}\}';
  brancos constant text := E' \t\n\r\f\v' || chr(160) || chr(65279) || chr(8232) || chr(8233);
  permitidas constant text[] := array['registro.numero', 'registro.tipo', 'registro.titulo', 'registro.estado',
                                      'registro.prioridade', 'evento.frase', 'link'];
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

-- Guarda do modelo: vale para a RPC e para o dono do banco.
create or replace function privado.conferir_modelo_mensagem() returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_motivo text := privado.modelo_invalido(new.codigo, new.canal, new.assunto, new.corpo);
begin
  if v_motivo is not null then
    raise exception 'modelo inválido: %', v_motivo using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function privado.conferir_modelo_mensagem() from public, anon, authenticated;
create or replace trigger trg_modelos_mensagem_conferir before insert or update of codigo, canal, assunto, corpo
  on public.modelos_mensagem for each row execute function privado.conferir_modelo_mensagem();

-- ---------------------------------------------------------------------
-- 7. Modelos de fábrica (RN-465): eventos por e-mail e no app, e a troca
-- de endereço (PEND-073). A nota privada não tem modelo: o texto é fixo
-- (RN-580). O texto de fábrica fica em *_fabrica para "Restaurar".
-- ---------------------------------------------------------------------
insert into public.modelos_mensagem (codigo, canal, assunto, corpo, assunto_fabrica, corpo_fabrica)
select e.evento || '_' || c.canal, c.canal, a.assunto, c.corpo, a.assunto, c.corpo
  from (values ('criado'), ('estado_alterado'), ('atribuido'), ('nota_publica'), ('aprovacao_solicitada'),
               ('aprovacao_decidida'), ('sla_alerta'), ('sla_violado')) e (evento)
 cross join (values ('[{{registro.numero}}] {{evento.frase}}')) a (assunto)
 cross join (values
   ('email', E'{{evento.frase}}\n\nRegistro: {{registro.numero}} {{registro.titulo}}\nAbrir: {{link}}\n\n'
             'Mensagem automática do FeedSM. Os detalhes ficam no registro, para quem tem acesso.'),
   ('app', E'{{evento.frase}}\n\nRegistro: {{registro.numero}} {{registro.titulo}}')) c (canal, corpo)
on conflict (codigo) do nothing;

insert into public.modelos_mensagem (codigo, canal, assunto, corpo, assunto_fabrica, corpo_fabrica)
values ('conta_troca_email', 'email', 'Confirme o seu novo e-mail no FeedSM',
        E'A administração do FeedSM pediu a troca do e-mail da sua conta para este endereço.\n\n'
        'Para confirmar, abra o link: {{link}}\n\n'
        'Até a confirmação, o e-mail antigo continua valendo. Se você não esperava esta mensagem, ignore-a.',
        'Confirme o seu novo e-mail no FeedSM',
        E'A administração do FeedSM pediu a troca do e-mail da sua conta para este endereço.\n\n'
        'Para confirmar, abra o link: {{link}}\n\n'
        'Até a confirmação, o e-mail antigo continua valendo. Se você não esperava esta mensagem, ignore-a.')
on conflict (codigo) do nothing;
