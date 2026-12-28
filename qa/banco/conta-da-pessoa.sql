-- =====================================================================
-- Conta da pessoa (CDP), spec 0030, fase A: perfil, preferências,
-- exportação e despacho. Migrações 20270105100000 a 100200. Recebe
-- tests/fixtures/conta-casos.json em :'conta_casos' (a mesma do Vitest).
-- Roda antes do configuracao.sql. Fixtures com o prefixo c2c00000 nos UUIDs
-- e "CDP" nos nomes. Troca e devolve mfa_obrigatorio_papeis e demo_dedicada.
--
-- Provas (qa/banco/provar-regressao.sh): 350 a 358.
--
-- 1 pessoa (solicitante), 2 gestor da 1, 3 agente com MFA exigido,
-- 4 conta inativa, 5 conta com sessão cortada, 6 outra pessoa.
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('cdp.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);

create function teste.cdp_uid(p_n int) returns uuid language sql immutable as $$
  select ('c2c00000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
$$;
create function teste.cdp_claims(p_n int, p_aal text default 'aal2') returns text language sql as $$
  select json_build_object('sub', teste.cdp_uid(p_n), 'role', 'authenticated', 'aal', p_aal)::text;
$$;
-- Sessão iniciada há uma hora, para o corte de sessões.
create function teste.cdp_antiga(p_n int) returns text language sql as $$
  select json_build_object('sub', teste.cdp_uid(p_n), 'role', 'authenticated', 'aal', 'aal2',
    'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now() - interval '1 hour'))))::text; -- scan-secrets:allow (nome do método do amr)
$$;
-- A chamada é recusada com 42501? Invoker: roda no papel de quem chama.
create function teste.cdp_recusa(p_claims text, p_sql text) returns boolean language plpgsql as $$
begin
  perform set_config('request.jwt.claims', p_claims, false);
  execute p_sql;
  return false;
exception when others then
  return sqlstate = '42501';
end $$;
-- O campo recusado (detail do 22023); nulo quando aceito; o sqlstate nos outros erros.
create function teste.cdp_campo(p_sql text) returns text language plpgsql as $$
declare v_detalhe text;
begin
  begin
    execute p_sql;
    raise exception 'aceito' using errcode = 'P0001';
  exception
    when sqlstate 'P0001' then return null;
    when sqlstate '22023' then
      get stacked diagnostics v_detalhe = pg_exception_detail;
      return v_detalhe;
    when others then return sqlstate;
  end;
end $$;
grant execute on function teste.cdp_uid(int), teste.cdp_claims(int, text), teste.cdp_antiga(int),
  teste.cdp_recusa(text, text), teste.cdp_campo(text) to public;

insert into auth.users (id, email) select teste.cdp_uid(n), 'cdp' || n || chr(64) || 'exemplo.invalid' from generate_series(1, 6) n;
insert into public.perfis (id, nome, email, cargo, departamento, localidade)
select teste.cdp_uid(n), (array['Pessoa CDP', 'Gestora CDP', 'Agente CDP', 'Inativa CDP', 'Cortada CDP', 'Outra CDP'])[n],
       'cdp' || n || chr(64) || 'exemplo.invalid', 'Analista', 'Financeiro', 'Curitiba'
  from generate_series(1, 6) n;
update public.perfis set gestor_id = teste.cdp_uid(2) where id = teste.cdp_uid(1);
update public.perfis set ativo = false where id = teste.cdp_uid(4);
update public.perfis set sessoes_encerradas_em = now() - interval '1 minute' where id = teste.cdp_uid(5);
insert into public.papeis_usuario (usuario_id, papel) values (teste.cdp_uid(3), 'agente'), (teste.cdp_uid(1), 'solicitante'), (teste.cdp_uid(1), 'agente');
insert into public.grupos (nome) values ('CDP Suporte'), ('CDP Fechado');
select set_config('cdp.g', (select id::text from public.grupos where nome = 'CDP Suporte'), false);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values (current_setting('cdp.g')::bigint, teste.cdp_uid(1), true);
insert into public.portais (slug, nome) values ('cdp-aberto', 'CDP Aberto'), ('cdp-fechado', 'CDP Fechado');
insert into public.publico_portal (portal_id, grupo_id)
select p.id, g.id from public.portais p, public.grupos g where p.slug = 'cdp-fechado' and g.nome = 'CDP Fechado';
select set_config('cdp.portal', (select id::text from public.portais where slug = 'cdp-aberto'), false);
select set_config('cdp.fechado', (select id::text from public.portais where slug = 'cdp-fechado'), false);
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';

-- ---------------------------------------------------------------------
-- CDP01: guarda de cada função (sem sessão e sem o segundo fator)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.ok('CDP01a ler_meu_perfil recusa sem sessão e sem MFA',
  teste.cdp_recusa('', $q$select public.ler_meu_perfil()$q$)
  and teste.cdp_recusa(teste.cdp_claims(3, 'aal1'), $q$select public.ler_meu_perfil()$q$));
select teste.ok('CDP01b listar_fusos recusa sem sessão e sem MFA',
  teste.cdp_recusa('', $q$select public.listar_fusos()$q$)
  and teste.cdp_recusa(teste.cdp_claims(3, 'aal1'), $q$select public.listar_fusos()$q$));
select teste.ok('CDP01c minhas_exportacoes recusa sem sessão e sem MFA',
  teste.cdp_recusa('', $q$select public.minhas_exportacoes()$q$)
  and teste.cdp_recusa(teste.cdp_claims(3, 'aal1'), $q$select public.minhas_exportacoes()$q$));
select teste.ok('CDP01d salvar_meu_perfil recusa sem sessão e sem MFA',
  teste.cdp_recusa('', $q$select public.salvar_meu_perfil('Zz', null)$q$)
  and teste.cdp_recusa(teste.cdp_claims(3, 'aal1'), $q$select public.salvar_meu_perfil('Zz', null)$q$));
select teste.ok('CDP01e salvar_minhas_preferencias recusa sem sessão e sem MFA',
  teste.cdp_recusa('', $q$select public.salvar_minhas_preferencias('feed', null, 'sistema', 'confortavel', null, '{}')$q$)
  and teste.cdp_recusa(teste.cdp_claims(3, 'aal1'), $q$select public.salvar_minhas_preferencias('feed', null, 'sistema', 'confortavel', null, '{}')$q$));
select teste.ok('CDP01f minhas_preferencias_de_notificacao recusa sem sessão e sem MFA',
  teste.cdp_recusa('', $q$select public.minhas_preferencias_de_notificacao()$q$)
  and teste.cdp_recusa(teste.cdp_claims(3, 'aal1'), $q$select public.minhas_preferencias_de_notificacao()$q$));
select teste.ok('CDP01g ler_minha_aparencia recusa sem sessão',
  teste.cdp_recusa('', $q$select public.ler_minha_aparencia()$q$));
select set_config('request.jwt.claims', teste.cdp_claims(3, 'aal1'), false);
select teste.ok('CDP01h ler_minha_aparencia responde antes do segundo fator, só com tema e densidade',
  public.ler_minha_aparencia() = '{"tema": "sistema", "densidade": "confortavel"}'::jsonb);
select set_config('request.jwt.claims', teste.cdp_claims(3, 'aal2'), false);
select teste.ok('CDP01i o mesmo agente em aal2 lê o perfil (controle)', public.ler_meu_perfil() ->> 'nome' = 'Agente CDP');

-- ---------------------------------------------------------------------
-- CDP05: sessão cortada e conta inativa não passam por nenhuma função
-- ---------------------------------------------------------------------
create function pg_temp.cdp_todas(p_claims text) returns boolean language sql as $$
  select bool_and(teste.cdp_recusa(p_claims, f)) from unnest(array[
    'select public.ler_meu_perfil()', 'select public.ler_minha_aparencia()', 'select public.listar_fusos()',
    'select public.minhas_exportacoes()', 'select public.minhas_preferencias_de_notificacao()',
    'select public.salvar_meu_perfil(''Zz'', null)',
    'select public.salvar_minhas_preferencias(''feed'', null, ''sistema'', ''confortavel'', null, ''{}'')']) f;
$$;
select teste.ok('CDP05a sessão anterior ao corte é recusada por todas', pg_temp.cdp_todas(teste.cdp_antiga(5)));
select teste.ok('CDP05b conta inativa é recusada por todas', pg_temp.cdp_todas(teste.cdp_claims(4)));

-- ---------------------------------------------------------------------
-- CDP02: forma da leitura, regra das duas portas e UPDATE direto
-- ---------------------------------------------------------------------
select set_config('request.jwt.claims', teste.cdp_claims(1), false);
select teste.ok('CDP02a ler_meu_perfil tem a forma fixa e só o nome do gestor',
  (select array_agg(k order by k) from jsonb_object_keys(public.ler_meu_perfil()) k)
    = array['cargo', 'departamento', 'email', 'gestor', 'grupos', 'localidade', 'nome', 'nome_exibicao', 'papeis',
            'portais', 'preferencias', 'telefone']
  and public.ler_meu_perfil() ->> 'gestor' = 'Gestora CDP'
  and public.ler_meu_perfil() -> 'grupos' = '[{"nome": "CDP Suporte", "coordenador": true}]'::jsonb
  and public.ler_meu_perfil() -> 'papeis' = '["agente", "solicitante"]'::jsonb);
select teste.ok('CDP02b só os portais que a pessoa alcança',
  public.ler_meu_perfil() -> 'portais' @> '[{"slug": "cdp-aberto"}]'
  and not public.ler_meu_perfil() -> 'portais' @> '[{"slug": "cdp-fechado"}]');
reset role;
-- Paridade das duas portas pelas fixtures (RF-CP07).
select teste.ok('CDP02c regra do perfil: ' || (c ->> 'nome'),
  privado.perfil_invalido(c ->> 'nome_exibicao', c ->> 'telefone') is not distinct from c ->> 'campo',
  coalesce(privado.perfil_invalido(c ->> 'nome_exibicao', c ->> 'telefone'), '(aceito)'))
  from jsonb_array_elements((:'conta_casos')::jsonb -> 'perfil') c;
select teste.ok('CDP02d as fixtures têm recusa e aceite',
  (select count(*) filter (where c ->> 'campo' is null) > 3 and count(*) filter (where c ->> 'campo' is not null) > 3
     from jsonb_array_elements((:'conta_casos')::jsonb -> 'perfil') c));
set role authenticated;
select set_config('request.jwt.claims', teste.cdp_claims(1), false);
select teste.ok('CDP02e a RPC recusa o nome com arroba, o telefone com letras, e aceita os válidos',
  teste.cdp_campo($q$select public.salvar_meu_perfil('Ana ' || chr(64), null)$q$) = 'nome_exibicao'
  and teste.cdp_campo($q$select public.salvar_meu_perfil(null, 'ramal 1234')$q$) = 'telefone'
  and teste.cdp_campo($q$select public.salvar_meu_perfil('Aninha', '(41) 3333-4444')$q$) is null); -- scan-secrets:allow (fictício)
select teste.exec($q$select public.salvar_meu_perfil('Aninha', '(41) 3333-4444')$q$) /* scan-secrets:allow (fictício) */ \g /dev/null
select teste.ok('CDP02f gravou e voltou na leitura',
  public.ler_meu_perfil() ->> 'nome_exibicao' = 'Aninha' and public.ler_meu_perfil() ->> 'telefone' = '(41) 3333-4444'); -- scan-secrets:allow (fictício)

-- ---------------------------------------------------------------------
-- CDP03: o UPDATE direto
-- ---------------------------------------------------------------------
select teste.erro('CDP03a o nome de exibição não se grava direto pela Data API',
  $q$update public.perfis set nome_exibicao = 'Direto' where id = auth.uid()$q$);
select teste.erro('CDP03c o telefone e o fuso também não',
  $q$update public.perfis set telefone = '1', fuso = 'UTC' where id = auth.uid()$q$);
select set_config('request.jwt.claims', teste.cdp_antiga(5), false);
select teste.exec($q$update public.perfis set tema = 'escuro' where id = auth.uid()$q$);
select set_config('request.jwt.claims', teste.cdp_claims(4), false);
select teste.exec($q$update public.perfis set tema = 'escuro' where id = auth.uid()$q$);
reset role;
select teste.ok('CDP03b sessão cortada e conta inativa não gravam o tema',
  (select count(*) from public.perfis where id in (teste.cdp_uid(4), teste.cdp_uid(5)) and tema = 'sistema') = 2);
set role authenticated;
select set_config('request.jwt.claims', teste.cdp_claims(1), false);
select teste.ok('CDP03d a conta ativa ainda grava tema e densidade direto (R10)',
  teste.exec($q$update public.perfis set tema = 'escuro', densidade = 'compacta' where id = auth.uid()$q$) = 1);

-- ---------------------------------------------------------------------
-- CDP04: só o que mudou é conferido; ninguém grava outra pessoa
-- ---------------------------------------------------------------------
reset role;
update public.perfis set telefone = 'ramal 1234', fuso = 'posix/Fuso/Antigo' where id = teste.cdp_uid(1);
update public.perfis set nome_exibicao = 'Outra', telefone = '41999990000' where id = teste.cdp_uid(6);
set role authenticated;
select set_config('request.jwt.claims', teste.cdp_claims(1), false);
select teste.ok('CDP04a o telefone antigo não impede salvar o nome',
  teste.cdp_campo($q$select public.salvar_meu_perfil('Nina', 'ramal 1234')$q$) is null);
select teste.ok('CDP04b o fuso antigo não impede salvar o tema',
  teste.cdp_campo($q$select public.salvar_minhas_preferencias('feed', null, 'claro', 'compacta', 'posix/Fuso/Antigo', '{}')$q$) is null);
select teste.exec($q$select public.salvar_meu_perfil('Nina', 'ramal 1234')$q$) \g /dev/null
reset role;
select teste.ok('CDP04c a gravação é só da própria linha',
  (select nome_exibicao || '|' || telefone from public.perfis where id = teste.cdp_uid(6)) = 'Outra|41999990000'
  and (select nome_exibicao from public.perfis where id = teste.cdp_uid(1)) = 'Nina');

-- ---------------------------------------------------------------------
-- CDP06: valores recusados, cada um com o nome do campo
-- ---------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claims', teste.cdp_claims(1), false);
create function pg_temp.cdp_pref(p_pagina text, p_portal text, p_tema text, p_densidade text, p_fuso text, p_email text) returns text
language sql as $$
  select teste.cdp_campo(format('select public.salvar_minhas_preferencias(%L, %s, %L, %L, %L, %L)',
    p_pagina, coalesce(p_portal, 'null'), p_tema, p_densidade, p_fuso, p_email));
$$;
select teste.ok('CDP06a fuso que não está na lista é recusado',
  pg_temp.cdp_pref('feed', null, 'claro', 'compacta', 'Marte/Olympus', '{}') = 'fuso'
  and pg_temp.cdp_pref('feed', null, 'claro', 'compacta', 'posix/America/Sao_Paulo', '{}') = 'fuso');
select teste.ok('CDP06b portal fora do alcance é recusado',
  pg_temp.cdp_pref('portal', current_setting('cdp.fechado'), 'claro', 'compacta', null, '{}') = 'portal'
  and pg_temp.cdp_pref('portal', null, 'claro', 'compacta', null, '{}') = 'portal');
select teste.ok('CDP06c página, tema, densidade e evento desconhecidos são recusados',
  pg_temp.cdp_pref('paineis2', null, 'claro', 'compacta', null, '{}') = 'pagina'
  and pg_temp.cdp_pref('feed', null, 'roxo', 'compacta', null, '{}') = 'tema'
  and pg_temp.cdp_pref('feed', null, 'claro', 'apertada', null, '{}') = 'densidade'
  and pg_temp.cdp_pref('feed', null, 'claro', 'compacta', null, '{nota_privada}') = 'email_desligado');
select teste.ok('CDP06d o portal alcançado, o fuso da lista e o vazio são aceitos',
  pg_temp.cdp_pref('portal', current_setting('cdp.portal'), 'sistema', 'confortavel', 'America/Sao_Paulo', '{}') is null);
select teste.exec($q$select public.salvar_minhas_preferencias('portal', current_setting('cdp.portal')::bigint, 'escuro', 'compacta', 'America/Sao_Paulo', '{criado,estado_alterado,criado}')$q$) \g /dev/null
select teste.ok('CDP06e as preferências voltam como foram gravadas',
  public.ler_meu_perfil() -> 'preferencias' = jsonb_build_object('pagina_inicial', 'portal',
    'portal_inicial_id', current_setting('cdp.portal')::bigint, 'tema', 'escuro', 'densidade', 'compacta', 'fuso', 'America/Sao_Paulo')
  and public.minhas_preferencias_de_notificacao() = '{"email_desligado": ["criado", "estado_alterado"]}'::jsonb);
select teste.ok('CDP06f a lista de fusos só traz regiões geográficas e UTC',
  public.listar_fusos() -> 'fusos' @> '["America/Sao_Paulo", "UTC"]'
  and not exists (select 1 from jsonb_array_elements_text(public.listar_fusos() -> 'fusos') z
                   where z <> 'UTC' and z !~ '^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)/'));

-- CDP08: aprovação pedida nunca se desliga, nem para o dono.
select teste.ok('CDP08a a RPC recusa aprovacao_solicitada',
  pg_temp.cdp_pref('feed', null, 'claro', 'compacta', 'America/Sao_Paulo', '{aprovacao_solicitada}') = 'email_desligado');
reset role;
select teste.erro('CDP08b o dono não grava aprovacao_solicitada',
  $q$insert into privado.preferencias_notificacao (usuario_id, evento, canal) values (teste.cdp_uid(6), 'aprovacao_solicitada', 'email')$q$, '23514');
select teste.erro('CDP08c canal diferente de e-mail não existe',
  $q$insert into privado.preferencias_notificacao (usuario_id, evento, canal) values (teste.cdp_uid(6), 'criado', 'app')$q$, '23514');
select teste.ok('CDP08d a tabela não é lida pela sessão',
  not has_table_privilege('authenticated', 'privado.preferencias_notificacao', 'select'));

-- ---------------------------------------------------------------------
-- CDP07 e CDP09: o despacho (a pessoa 1 desligou "criado" e "estado_alterado")
-- ---------------------------------------------------------------------
insert into public.regras_notificacao (nome, evento, destinatarios, canais)
select 'CDP ' || e, e, '{solicitante,responsavel}', '{app,email}' from unnest(array['criado', 'estado_alterado', 'nota_publica']) e;
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, responsavel_id, grupo_atribuido_id)
values ('incidente', 'novo', 'CDP do solicitante', teste.cdp_uid(1), teste.cdp_uid(3), current_setting('cdp.g')::bigint),
       ('incidente', 'novo', 'CDP do responsavel', teste.cdp_uid(6), teste.cdp_uid(1), current_setting('cdp.g')::bigint);
insert into public.incidentes (id) select id from public.tarefas where titulo like 'CDP do%';
commit;
select set_config('cdp.t_sol', (select id::text from public.tarefas where titulo = 'CDP do solicitante'), false);
select set_config('cdp.t_resp', (select id::text from public.tarefas where titulo = 'CDP do responsavel'), false);
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados)
select current_setting('cdp.t_' || v.t)::bigint, v.tipo, 'publica', 'CDP ' || v.nome, v.dados::jsonb
  from (values ('sol', 'criado', 'sol criado', '{}'), ('sol', 'estado_alterado', 'sol resolvido', '{"para": "resolvido"}'),
               ('sol', 'estado_alterado', 'sol atendimento', '{"para": "em_atendimento"}'),
               ('resp', 'criado', 'resp criado', '{}'), ('resp', 'estado_alterado', 'resp resolvido', '{"para": "resolvido"}'),
               ('resp', 'nota_publica', 'resp nota', '{}')) v (t, tipo, nome, dados);
-- Os canais que a reserva devolve para a pessoa 1, por resumo do evento.
create temp table cdp_reserva as
select r -> 'evento' ->> 'resumo' as resumo, d -> 'canais' as canais
  from unnest(array['cdp.t_sol', 'cdp.t_resp']) k,
       privado.reservar_eventos(100, current_setting(k)::bigint) r,
       jsonb_array_elements(r -> 'destinatarios') d
 where d ->> 'perfil_id' = teste.cdp_uid(1)::text and r -> 'evento' ->> 'resumo' like 'CDP %';
create function pg_temp.canais(p_resumo text) returns jsonb language sql as $$
  select canais from cdp_reserva where resumo = 'CDP ' || p_resumo;
$$;
select teste.ok('CDP07a sem preferência, o e-mail vai (controle)', pg_temp.canais('resp nota') = '["app", "email"]'::jsonb,
  coalesce(pg_temp.canais('resp nota')::text, '(sem aviso)'));
select teste.ok('CDP07b a preferência tira o e-mail e mantém o app',
  pg_temp.canais('resp criado') = '["app"]'::jsonb and pg_temp.canais('resp resolvido') = '["app"]'::jsonb,
  coalesce(pg_temp.canais('resp criado')::text, '?') || ' ' || coalesce(pg_temp.canais('resp resolvido')::text, '?'));
select teste.ok('CDP07c o solicitante que não é o caso de exceção perde o e-mail',
  pg_temp.canais('sol atendimento') = '["app"]'::jsonb, coalesce(pg_temp.canais('sol atendimento')::text, '?'));
select teste.ok('CDP09a o solicitante recebe o e-mail de abertura do próprio pedido',
  pg_temp.canais('sol criado') = '["app", "email"]'::jsonb, coalesce(pg_temp.canais('sol criado')::text, '?'));
select teste.ok('CDP09b o solicitante recebe o e-mail de conclusão do próprio pedido',
  pg_temp.canais('sol resolvido') = '["app", "email"]'::jsonb, coalesce(pg_temp.canais('sol resolvido')::text, '?'));
select teste.ok('CDP09c as três exceções da regra',
  privado.aviso_do_proprio_pedido('item_requisicao', 'estado_alterado', '{"para": "concluido"}')
  and privado.aviso_do_proprio_pedido('item_requisicao', 'estado_alterado', '{"para": "nao_concluido"}')
  and privado.aviso_do_proprio_pedido('requisicao', 'estado_alterado', '{"para": "concluida"}')
  and not privado.aviso_do_proprio_pedido('incidente', 'estado_alterado', '{"para": "fechado"}')
  and not privado.aviso_do_proprio_pedido('problema', 'estado_alterado', '{"para": "resolvido"}')
  and not privado.aviso_do_proprio_pedido('incidente', 'estado_alterado', '{}')
  and not privado.aviso_do_proprio_pedido('incidente', 'nota_publica', '{}'));
-- CDP12 (PEND-597, RN-454): quem abriu o próprio registro pelo portal ou
-- e-mail recebe a confirmação de criação; pelo atendimento, não; e a exceção
-- não vale para outro evento.
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, canal_abertura)
values ('incidente', 'novo', 'CDP12 portal', teste.cdp_uid(6), current_setting('cdp.g')::bigint, 'portal'),
       ('incidente', 'novo', 'CDP12 email', teste.cdp_uid(6), current_setting('cdp.g')::bigint, 'email'),
       ('incidente', 'novo', 'CDP12 agente', teste.cdp_uid(6), current_setting('cdp.g')::bigint, 'agente');
insert into public.incidentes (id) select id from public.tarefas where titulo like 'CDP12 %';
commit;
insert into public.eventos_atividade (tarefa_id, ator_id, tipo_evento, visibilidade, resumo, dados)
select t.id, teste.cdp_uid(6), v.tipo, 'publica', 'CDP12 ' || v.nome, v.dados::jsonb
  from (values ('CDP12 portal', 'criado', 'portal criado', '{}'), ('CDP12 email', 'criado', 'email criado', '{}'),
               ('CDP12 agente', 'criado', 'agente criado', '{}'),
               ('CDP12 portal', 'estado_alterado', 'portal resolvido', '{"para": "resolvido"}')) v (titulo, tipo, nome, dados)
  join public.tarefas t on t.titulo = v.titulo;
create temp table cdp12 as
select r -> 'evento' ->> 'resumo' as resumo, d -> 'canais' as canais
  from public.tarefas t, privado.reservar_eventos(100, t.id) r, jsonb_array_elements(r -> 'destinatarios') d
 where t.titulo like 'CDP12 %' and d ->> 'perfil_id' = teste.cdp_uid(6)::text;
select teste.ok('CDP12a quem abriu pelo portal ou e-mail recebe a confirmação de criação',
  (select canais from cdp12 where resumo = 'CDP12 portal criado') = '["app", "email"]'::jsonb
  and (select canais from cdp12 where resumo = 'CDP12 email criado') = '["app", "email"]'::jsonb,
  (select string_agg(resumo || '=' || canais::text, '; ') from cdp12));
select teste.ok('CDP12b pelo atendimento, e em outro evento, o autor continua sem aviso',
  not exists (select 1 from cdp12 where resumo in ('CDP12 agente criado', 'CDP12 portal resolvido'))
  and (select count(*) from public.eventos_atividade e join public.tarefas t on t.id = e.tarefa_id
        where t.titulo like 'CDP12 %' and e.resumo like 'CDP12 %') = 4,
  (select string_agg(resumo || '=' || canais::text, '; ') from cdp12));
update public.regras_notificacao set ativo = false where nome like 'CDP %';

-- ---------------------------------------------------------------------
-- CDP10: a anonimização apaga as preferências
-- ---------------------------------------------------------------------
select teste.ok('CDP10a havia preferência antes (controle)',
  (select count(*) from privado.preferencias_notificacao where usuario_id = teste.cdp_uid(1)) = 2);
update public.perfis set anonimizado_em = now(), ativo = false where id = teste.cdp_uid(1);
select teste.ok('CDP10b a anonimização apaga as preferências',
  not exists (select 1 from privado.preferencias_notificacao where usuario_id = teste.cdp_uid(1)));

-- ---------------------------------------------------------------------
-- CDP11: o contador da exportação
-- ---------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claims', teste.cdp_claims(6), false);
select teste.ok('CDP11a sem exportação, zero e sem liberação',
  public.minhas_exportacoes() = '{"usadas": 0, "limite": 3, "libera_em": null}'::jsonb);
select teste.exec($q$select public.exportar_meus_dados()$q$) \g /dev/null
select teste.exec($q$select public.exportar_meus_dados()$q$) \g /dev/null
select teste.exec($q$select public.exportar_meus_dados()$q$) \g /dev/null
select teste.ok('CDP11b com três, o contador está cheio e diz quando libera',
  public.minhas_exportacoes() ->> 'usadas' = '3'
  and (public.minhas_exportacoes() ->> 'libera_em')::timestamptz > now() + interval '23 hours'
  and teste.cdp_campo($q$select public.exportar_meus_dados()$q$) = '54000');

reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('cdp.mfa')::text[];
