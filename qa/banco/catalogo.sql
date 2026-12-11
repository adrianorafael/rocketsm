-- =====================================================================
-- Spec 0007: portal, catálogo, formulário, carrinho, submissão,
-- aprovações, etapas, cancelamentos e reabertura (CAT01 em diante).
-- Migrações 20261207100000, 20261207100100 e 20261207100200. Roda depois
-- de integracoes.sql, só no modo de migrações e só se as migrações existem.
-- Recebe tests/fixtures/formulario-casos.json (formulario_casos) e
-- tests/fixtures/sla-casos.json (sla_casos), os mesmos arquivos do Vitest.
-- Fixtures próprias, com o prefixo e1000000 nos UUIDs.
--
-- Prova 7 (provar-regressao.sh) espera que, sem 20261207100100, falhem só
-- as verificações CAT06; a Prova 8 espera que, com a exclusão do
-- solicitante sabotada, falhem só as CAT08.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set ana    'e1000000-0000-0000-0000-000000000001'
\set bruno  'e1000000-0000-0000-0000-000000000002'
\set camila 'e1000000-0000-0000-0000-000000000003'
\set diego  'e1000000-0000-0000-0000-000000000004'
\set helena 'e1000000-0000-0000-0000-000000000005'
\set igor   'e1000000-0000-0000-0000-000000000006'
\set gil    'e1000000-0000-0000-0000-000000000007'
\set hugo   'e1000000-0000-0000-0000-000000000008'
\set ines   'e1000000-0000-0000-0000-000000000009'
\set jorge  'e1000000-0000-0000-0000-000000000010'
\set ag_a   'e1000000-0000-0000-0000-000000000011'
\set ag_b   'e1000000-0000-0000-0000-000000000012'
\set luiz   'e1000000-0000-0000-0000-000000000013'
\set inativo 'e1000000-0000-0000-0000-000000000014'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('cat.formulario', :'formulario_casos', false);
select set_config('cat.sla', :'sla_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- Paridade com as portas TypeScript (CT-C13, CT-C26)
-- ---------------------------------------------------------------------
select teste.ok('CAT01.' || n || ' formulario: ' || (c ->> 'nome'),
  privado.validar_respostas(c -> 'definicao', c -> 'respostas',
                            (current_setting('cat.formulario')::jsonb ->> 'hoje')::date, false) = c -> 'esperado',
  privado.validar_respostas(c -> 'definicao', c -> 'respostas',
                            (current_setting('cat.formulario')::jsonb ->> 'hoje')::date, false)::text)
  from jsonb_array_elements(current_setting('cat.formulario')::jsonb -> 'casos') with ordinality as x (c, n);

-- Calendários das fixtures do SLA (sla.sql já os criou com o nome
-- "Fixture <chave>"; criados aqui se faltarem).
insert into public.calendarios (nome, fuso, vinte_quatro_sete)
select 'Fixture ' || k, c ->> 'fuso', (c ->> 'vinte_quatro_sete')::boolean
  from jsonb_each(current_setting('cat.sla')::jsonb -> 'calendarios') as x (k, c)
 where not exists (select 1 from public.calendarios where nome = 'Fixture ' || k);
insert into public.horarios_expediente (calendario_id, dia_semana, inicio, fim)
select cal.id, (h ->> 0)::smallint, (h ->> 1)::time, (h ->> 2)::time
  from jsonb_each(current_setting('cat.sla')::jsonb -> 'calendarios') as x (k, c)
  join public.calendarios cal on cal.nome = 'Fixture ' || x.k, jsonb_array_elements(c -> 'horarios') h
on conflict do nothing;
insert into public.feriados (calendario_id, data, nome)
select cal.id, d::date, 'Feriado da fixture'
  from jsonb_each(current_setting('cat.sla')::jsonb -> 'calendarios') as x (k, c)
  join public.calendarios cal on cal.nome = 'Fixture ' || x.k, jsonb_array_elements_text(c -> 'feriados') d
on conflict do nothing;
select teste.ok('CAT02.' || n || ' dias uteis: ' || (c ->> 'nome'),
  privado.dias_uteis_entre((select cal.id from public.calendarios cal where cal.nome = 'Fixture ' || (c ->> 'calendario')),
                           (c ->> 'de')::timestamptz, (c ->> 'ate')::timestamptz) = (c ->> 'esperado')::integer,
  privado.dias_uteis_entre((select cal.id from public.calendarios cal where cal.nome = 'Fixture ' || (c ->> 'calendario')),
                           (c ->> 'de')::timestamptz, (c ->> 'ate')::timestamptz)::text)
  from jsonb_array_elements(current_setting('cat.sla')::jsonb -> 'dias_uteis') with ordinality as x (c, n);

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupos, portais, itens, formulários, fluxos
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'cat' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'ana', :'bruno', :'camila', :'diego', :'helena', :'igor', :'gil', :'hugo', :'ines', :'jorge',
                    :'ag_a', :'ag_b', :'luiz', :'inativo']) u;
insert into public.perfis (id, nome, email) values
 (:'gil', 'Gil CAT', 'cat07@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'hugo', 'Hugo CAT', 'cat08@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ines', 'Ines CAT', 'cat09@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'jorge', 'Jorge CAT', 'cat10@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ag_a', 'Agente A CAT', 'cat11@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ag_b', 'Agente B CAT', 'cat12@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'luiz', 'Luiz CAT', 'cat13@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email, gestor_id) values
 (:'ana', 'Ana CAT', 'cat01@exemplo.invalid', :'gil'), -- scan-secrets:allow (fixture fictícia)
 (:'bruno', 'Bruno CAT', 'cat02@exemplo.invalid', :'gil'), -- scan-secrets:allow (fixture fictícia)
 (:'camila', 'Camila CAT', 'cat03@exemplo.invalid', :'hugo'), -- scan-secrets:allow (fixture fictícia)
 (:'diego', 'Diego CAT', 'cat04@exemplo.invalid', :'ines'), -- scan-secrets:allow (fixture fictícia)
 (:'helena', 'Helena CAT', 'cat05@exemplo.invalid', :'jorge'), -- scan-secrets:allow (fixture fictícia)
 (:'inativo', 'Inativo CAT', 'cat14@exemplo.invalid', :'gil'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email, gestor_id) values
 (:'igor', 'Igor CAT', 'cat06@exemplo.invalid', :'helena'); -- scan-secrets:allow (fixture fictícia)
update public.perfis set ativo = false where id = :'inativo';
insert into public.papeis_usuario (usuario_id, papel) values (:'ag_a', 'agente'), (:'ag_b', 'agente');
insert into public.grupos (nome, calendario_id)
values ('Atendimento CAT', (select id from public.calendarios where nome = 'Fixture padrao')),
       ('Rede CAT', null), ('Aprovadores CAT', null);
select set_config('cat.ga', (select id::text from public.grupos where nome = 'Atendimento CAT'), false);
select set_config('cat.gb', (select id::text from public.grupos where nome = 'Rede CAT'), false);
select set_config('cat.gap', (select id::text from public.grupos where nome = 'Aprovadores CAT'), false);
insert into public.membros_grupo (grupo_id, usuario_id) values
 (current_setting('cat.ga')::bigint, :'ag_a'), (current_setting('cat.gb')::bigint, :'ag_b'),
 (current_setting('cat.gap')::bigint, :'gil'), (current_setting('cat.gap')::bigint, :'hugo'),
 (current_setting('cat.gap')::bigint, :'ines');

insert into public.portais (slug, nome, publico) values ('catalogo-cat', 'Catálogo CAT', true);
update public.portais set slug = 'catalogo-cat-novo' where slug = 'catalogo-cat';
insert into public.portais (slug, nome) values ('interno-cat', 'Interno CAT');
insert into public.publico_portal (portal_id, grupo_id)
select id, current_setting('cat.ga')::bigint from public.portais where slug = 'interno-cat';
select set_config('cat.portal', (select id::text from public.portais where slug = 'catalogo-cat-novo'), false);

insert into public.modelos_tarefas (nome) values ('Modelo notebook CAT'), ('Modelo licenca CAT');
insert into public.etapas_modelo_tarefas (modelo_id, ordem, titulo, grupo_id, obrigatoria, condicao)
select m.id, e.ordem, e.titulo, e.grupo, e.obrigatoria, e.condicao::jsonb
  from public.modelos_tarefas m
  cross join (values
    (1::smallint, 'Separar notebook para {{beneficiario}} ({{setor}})', current_setting('cat.ga')::bigint, true, null),
    (1::smallint, 'Liberar rede', current_setting('cat.gb')::bigint, true, null),
    (1::smallint, 'Etiqueta opcional', current_setting('cat.ga')::bigint, false, null),
    (2::smallint, 'Entregar a {{solicitante}}', null, true, null),
    (3::smallint, 'Só para financeiro', current_setting('cat.ga')::bigint, true,
     '[{"variavel":"setor","operador":"igual","valor":"financeiro"}]')
  ) e (ordem, titulo, grupo, obrigatoria, condicao)
 where m.nome = 'Modelo notebook CAT';
insert into public.etapas_modelo_tarefas (modelo_id, ordem, titulo, grupo_id)
select m.id, 1, 'Emitir licença', current_setting('cat.ga')::bigint from public.modelos_tarefas m where m.nome = 'Modelo licenca CAT';

insert into public.itens_catalogo (nome, publicado, grupo_padrao_id, modelo_tarefas_id, por_pessoa, publico_anonimo, aceita_outra_pessoa, quantidade_maxima)
select x.nome, true, current_setting('cat.ga')::bigint, (select id from public.modelos_tarefas where nome = x.modelo),
       x.por_pessoa, x.anonimo, x.outra, x.qmax
  from (values ('Acesso ERP CAT', 'Modelo licenca CAT', true, false, true, 1),
               ('Notebook CAT', 'Modelo notebook CAT', false, true, true, 50),
               ('Licenca qualquer CAT', 'Modelo licenca CAT', false, false, true, 1),
               ('Servidor dois niveis CAT', 'Modelo licenca CAT', false, false, true, 1),
               ('Restrito CAT', null, false, false, true, 1),
               ('Maioria CAT', null, false, false, true, 1),
               ('Pessoal CAT', null, false, false, false, 1),
               ('Fila CAT', null, true, false, true, 1)) x (nome, modelo, por_pessoa, anonimo, outra, qmax);
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select id, current_setting('cat.portal')::bigint from public.itens_catalogo where nome like '% CAT';
insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
select id, 1, case when nome = 'Notebook CAT' then
  '[{"nome_tecnico":"setor","rotulo":"Setor","tipo":"escolha_unica","obrigatoria":true,"opcoes":[{"valor":"financeiro","rotulo":"Financeiro"},{"valor":"rh","rotulo":"RH"}]},
    {"nome_tecnico":"gestor","rotulo":"Gestor","tipo":"usuario"},
    {"nome_tecnico":"motivo","rotulo":"Motivo","tipo":"texto","obrigatoria_quando":[{"variavel":"setor","operador":"igual","valor":"rh"}]}]'::jsonb
  else '[]'::jsonb end
  from public.itens_catalogo where nome like '% CAT';
insert into public.acessos_item_catalogo (item_catalogo_id, grupo_id, pode_ver, pode_solicitar)
select id, current_setting('cat.ga')::bigint, true, true from public.itens_catalogo where nome = 'Restrito CAT';
insert into public.niveis_aprovacao (item_catalogo_id, nivel, modo)
select i.id, n.nivel, n.modo from public.itens_catalogo i
  join (values ('Acesso ERP CAT', 1, 'todos'), ('Licenca qualquer CAT', 1, 'qualquer_um'),
               ('Servidor dois niveis CAT', 1, 'todos'), ('Servidor dois niveis CAT', 2, 'todos'),
               ('Maioria CAT', 1, 'maioria'), ('Fila CAT', 1, 'todos')) n (item, nivel, modo) on n.item = i.nome;
insert into public.regras_aprovacao (nivel_id, tipo_aprovador, pessoa_id, grupo_id)
select n.id, r.tipo, r.pessoa::uuid, r.grupo
  from public.niveis_aprovacao n join public.itens_catalogo i on i.id = n.item_catalogo_id
  join (values ('Acesso ERP CAT', 1, 'gestor_beneficiario', null, null::bigint),
               ('Licenca qualquer CAT', 1, 'grupo', null, current_setting('cat.gap')::bigint),
               ('Servidor dois niveis CAT', 1, 'pessoa_fixa', :'gil', null),
               ('Servidor dois niveis CAT', 1, 'pessoa_fixa', :'hugo', null),
               ('Servidor dois niveis CAT', 2, 'pessoa_fixa', :'ines', null),
               ('Maioria CAT', 1, 'pessoa_fixa', :'gil', null),
               ('Fila CAT', 1, 'gestor_beneficiario', null, null)) r (item, nivel, tipo, pessoa, grupo)
    on r.item = i.nome and r.nivel = n.nivel;
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id, item_catalogo_id)
select 'RITM notebook CAT', 'item_requisicao', 'pedido', 'resolucao', 1200,
       (select id from public.calendarios where nome = 'Fixture padrao'), id
  from public.itens_catalogo where nome = 'Notebook CAT';
insert into public.carrinhos (usuario_id, portal_id)
select u, current_setting('cat.portal')::bigint from unnest(array[:'ana', :'helena']::uuid[]) u;
select set_config('cat.car_ana', (select id::text from public.carrinhos where usuario_id = :'ana'), false);
select set_config('cat.car_hel', (select id::text from public.carrinhos where usuario_id = :'helena'), false);
create temp table cat_item as select nome, id, (select v.id from public.versoes_formulario v where v.item_catalogo_id = i.id) as versao
  from public.itens_catalogo i where nome like '% CAT';
grant select on cat_item to anon, authenticated;

-- ---------------------------------------------------------------------
-- Portal e item (RF-C01 a RF-C03)
-- ---------------------------------------------------------------------
set role anon;
select teste.ok('CAT03a anonimo le o portal publico pelo slug',
  public.portal_por_slug('catalogo-cat-novo') ->> 'nome' = 'Catálogo CAT');
select teste.ok('CAT03b slug antigo devolve o atual para o 301',
  public.portal_por_slug('catalogo-cat') ->> 'redirecionar' = 'catalogo-cat-novo');
select teste.ok('CAT03c portal interno e inexistente dao o mesmo nulo ao anonimo',
  public.portal_por_slug('interno-cat') is null and public.portal_por_slug('nao-existe-cat') is null);
select teste.ok('CAT04a anonimo le o formulario do item da vitrine, sem pedir',
  (select (public.formulario_do_item(id) ->> 'pode_solicitar')::boolean = false
          and jsonb_array_length(public.formulario_do_item(id) -> 'definicao') = 3
     from cat_item where nome = 'Notebook CAT'));
select teste.ok('CAT04b anonimo nao le item fora da vitrine',
  (select public.formulario_do_item(id) is null from cat_item where nome = 'Licenca qualquer CAT'));
select teste.erro('CAT04c anonimo nao executa submeter_carrinho nem disponibilidade',
  $q$select public.disponibilidade_carrinho(1)$q$);
reset role;
select teste.como(:'ana'); set role authenticated;
select teste.ok('CAT03d logada fora do publico nao alcanca o portal interno',
  public.portal_por_slug('interno-cat') is null);
select teste.ok('CAT04d logada le o formulario com pode_solicitar e o prazo do item',
  (select (f ->> 'pode_solicitar')::boolean and (f -> 'prazo' ->> 'minutos')::integer = 1200
          and (f ->> 'por_pessoa')::boolean = false and (f ->> 'quantidade_maxima')::integer = 50
     from (select public.formulario_do_item(id) as f from cat_item where nome = 'Notebook CAT') x));
select teste.ok('CAT04e item que a pessoa nao ve e nulo',
  (select public.formulario_do_item(id) is null from cat_item where nome = 'Restrito CAT'));
reset role;
select teste.como(:'ag_a'); set role authenticated;
select teste.ok('CAT03e membro do publico alcanca o portal interno', public.portal_por_slug('interno-cat') ->> 'slug' = 'interno-cat');
reset role;
select teste.ok('CAT05 banco confere pessoa e grupo ativos no formulario',
  privado.validar_respostas((select definicao from public.versoes_formulario v join cat_item c on c.versao = v.id where c.nome = 'Notebook CAT'),
    jsonb_build_object('setor', 'financeiro', 'gestor', :'inativo'), current_date, true) = '{"campo": "gestor", "codigo": "inexistente"}'::jsonb
  and privado.validar_respostas((select definicao from public.versoes_formulario v join cat_item c on c.versao = v.id where c.nome = 'Notebook CAT'),
    jsonb_build_object('setor', 'financeiro', 'gestor', :'gil'), current_date, true) ? 'respostas');

-- ---------------------------------------------------------------------
-- Limite do carrinho pela Data API (RF-C07; Prova 7)
-- ---------------------------------------------------------------------
select teste.como(:'ana'); set role authenticated;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id, quantidade, respostas)
select current_setting('cat.car_ana')::bigint, id, versao, :'ana', q, '{"setor":"financeiro"}'
  from cat_item, (values (20), (20), (8)) x (q) where nome = 'Notebook CAT';
select teste.erro('CAT06a 48 itens mais uma linha por pessoa com 5 beneficiarios: o banco recusa',
  format($q$insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id, beneficiarios)
     select %s, id, versao, %L, array[%L, %L, %L, %L, %L]::uuid[] from cat_item where nome = 'Fila CAT'$q$,
     current_setting('cat.car_ana'), :'ana', :'ana', :'bruno', :'camila', :'diego', :'helena'), '23514');
select teste.ok('CAT06b o carrinho continua com 3 linhas',
  (select count(*) from public.itens_carrinho where carrinho_id = current_setting('cat.car_ana')::bigint) = 3);
select teste.erro('CAT06c aumentar a quantidade de uma linha para passar de 50 tambem e recusado',
  format($q$update public.itens_carrinho set quantidade = 23 where carrinho_id = %s and quantidade = 20$q$,
         current_setting('cat.car_ana')), '23514');
reset role;
-- A submissão recusa pelo próprio limite, mesmo se o gatilho faltar.
do $$ begin
  if exists (select 1 from pg_trigger where tgname = 'trg_itens_carrinho_limite') then
    alter table public.itens_carrinho disable trigger trg_itens_carrinho_limite;
  end if;
  update public.itens_carrinho set quantidade = 30 where carrinho_id = current_setting('cat.car_ana')::bigint and quantidade = 8;
  if exists (select 1 from pg_trigger where tgname = 'trg_itens_carrinho_limite') then
    alter table public.itens_carrinho enable trigger trg_itens_carrinho_limite;
  end if;
end $$;
select teste.como(:'ana'); set role authenticated;
select teste.erro('CAT07a submissao tambem recusa acima de 50 itens',
  format($q$select public.submeter_carrinho(%s)$q$, current_setting('cat.car_ana')), '23514');
reset role;
delete from public.itens_carrinho where carrinho_id = current_setting('cat.car_ana')::bigint;

-- ---------------------------------------------------------------------
-- Por pessoa, aprovação do gestor de cada um, comentário, chave (RF-C09)
-- ---------------------------------------------------------------------
select teste.como(:'ana'); set role authenticated;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id, beneficiarios)
select current_setting('cat.car_ana')::bigint, id, versao, :'ana', array[:'bruno', :'camila', :'diego']::uuid[]
  from cat_item where nome = 'Acesso ERP CAT';
select set_config('cat.sub1', public.submeter_carrinho(current_setting('cat.car_ana')::bigint, 'ERP do time',
  'e1000000-0000-0000-0000-0000000000a1', 'Preciso até sexta')::text, false);
reset role;
select set_config('cat.req1', (select id::text from public.tarefas where numero = current_setting('cat.sub1')::jsonb ->> 'requisicao'), false);
select teste.ok('CAT07b linha por pessoa com 3 beneficiarios gera 3 RITM, um por beneficiario',
  jsonb_array_length(current_setting('cat.sub1')::jsonb -> 'itens') = 3
  and (select count(distinct ir.beneficiario_id) from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
        where t.pai_id = current_setting('cat.req1')::bigint) = 3);
select teste.ok('CAT07c cada RITM com a APR do gestor do proprio beneficiario',
  (select bool_and(a.aprovador_id = p.gestor_id) and count(*) = 3
     from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
     join public.perfis p on p.id = ir.beneficiario_id join public.aprovacoes a on a.tarefa_id = t.id
    where t.pai_id = current_setting('cat.req1')::bigint));
select teste.ok('CAT07d detalhes com prazo e proximo passo por RITM',
  (select bool_and(d ->> 'proximo' like 'Aguardando aprovação de %') and count(*) = 3
     from jsonb_array_elements(current_setting('cat.sub1')::jsonb -> 'detalhes') d)
  and (select d ->> 'beneficiario' from jsonb_array_elements(current_setting('cat.sub1')::jsonb -> 'detalhes') d limit 1) = 'Bruno CAT');
select teste.ok('CAT07e comentario geral na REQ e como primeira nota publica de cada RITM',
  (select comentario = 'Preciso até sexta' and chave_envio = 'e1000000-0000-0000-0000-0000000000a1'
     from public.requisicoes where id = current_setting('cat.req1')::bigint)
  and (select count(*) from public.notas_publicas n join public.tarefas t on t.id = n.tarefa_id
        where t.pai_id = current_setting('cat.req1')::bigint and n.corpo = 'Preciso até sexta' and n.autor_id = :'ana') = 3);
select teste.ok('CAT07f fluxo vigente guardado no RITM', (select bool_and(ir.fluxo -> 'niveis' -> 0 ->> 'modo' = 'todos')
  from public.tarefas t join public.itens_requisicao ir on ir.id = t.id where t.pai_id = current_setting('cat.req1')::bigint));
select teste.como(:'ana'); set role authenticated;
select teste.ok('CAT07g a mesma chave devolve a mesma REQ, sem criar outra',
  public.submeter_carrinho(current_setting('cat.car_ana')::bigint, null, 'e1000000-0000-0000-0000-0000000000a1') ->> 'requisicao'
    = current_setting('cat.sub1')::jsonb ->> 'requisicao'
  and (select count(*) from public.requisicoes where chave_envio = 'e1000000-0000-0000-0000-0000000000a1') = 1);
reset role;
select teste.como(:'helena'); set role authenticated;
select teste.erro('CAT07h chave de outra pessoa e nao encontrado',
  format($q$select public.submeter_carrinho(%s, null, 'e1000000-0000-0000-0000-0000000000a1')$q$, current_setting('cat.car_hel')), 'P0002');
reset role;

-- ---------------------------------------------------------------------
-- Autoaprovação (RF-C11, REV-002; Prova 8)
-- ---------------------------------------------------------------------
select teste.como(:'helena'); set role authenticated;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id, beneficiarios)
select current_setting('cat.car_hel')::bigint, id, versao, :'helena', array[:'igor', :'helena']::uuid[]
  from cat_item where nome = 'Acesso ERP CAT';
select set_config('cat.sub_hel', public.submeter_carrinho(current_setting('cat.car_hel')::bigint)::text, false);
reset role;
select set_config('cat.req_hel', (select id::text from public.tarefas where numero = current_setting('cat.sub_hel')::jsonb ->> 'requisicao'), false);
select teste.ok('CAT08a nenhuma APR do pedido e da solicitante',
  (select count(*) from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
    where t.pai_id = current_setting('cat.req_hel')::bigint and a.aprovador_id = :'helena') = 0);
select teste.ok('CAT08b as duas APR vao ao gestor dela, com o motivo da substituicao no RITM do Igor',
  (select count(*) from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
    where t.pai_id = current_setting('cat.req_hel')::bigint and a.aprovador_id = :'jorge') = 2
  and (select a.observacao from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
        join public.itens_requisicao ir on ir.id = t.id
        where t.pai_id = current_setting('cat.req_hel')::bigint and ir.beneficiario_id = :'igor') = 'Aprovador original é o solicitante');

-- ---------------------------------------------------------------------
-- Linha indisponível, formulário inválido, maioria (RF-C08, RF-C09)
-- ---------------------------------------------------------------------
select teste.como(:'ana'); set role authenticated;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id, respostas)
select current_setting('cat.car_ana')::bigint, id, versao, b, r::jsonb
  from cat_item, (values (:'ana'::uuid, '{"setor":"rh","motivo":"Troca"}'), (:'bruno'::uuid, '{"setor":"financeiro"}')) x (b, r)
 where nome = 'Notebook CAT';
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select current_setting('cat.car_ana')::bigint, id, versao, b
  from cat_item, (values ('Restrito CAT', :'ana'::uuid), ('Pessoal CAT', :'bruno'::uuid), ('Licenca qualquer CAT', :'inativo'::uuid)) x (item, b)
 where nome = x.item;
select teste.ok('CAT09a disponibilidade aponta o motivo de cada linha indisponivel',
  (select jsonb_agg(d ->> 'motivo' order by d ->> 'linha') filter (where d ->> 'motivo' is not null)
     from jsonb_array_elements(public.disponibilidade_carrinho(current_setting('cat.car_ana')::bigint)) d)
  @> '["sem_permissao", "outra_pessoa", "beneficiario_inativo"]'::jsonb);
reset role;
update public.itens_carrinho set respostas = '{"setor":"rh"}' where carrinho_id = current_setting('cat.car_ana')::bigint and beneficiario_id = :'ana'
   and item_catalogo_id = (select id from cat_item where nome = 'Notebook CAT');
select set_config('cat.total_req', (select count(*)::text from public.tarefas where tipo = 'requisicao'), false);
select teste.como(:'ana'); set role authenticated;
select teste.erro('CAT09b formulario invalido numa linha aborta tudo, com 22023',
  format($q$select public.submeter_carrinho(%s)$q$, current_setting('cat.car_ana')), '22023');
reset role;
select teste.ok('CAT09c a recusa nao cria REQ nem tira linha do carrinho',
  (select count(*)::text from public.tarefas where tipo = 'requisicao') = current_setting('cat.total_req')
  and (select count(*) from public.itens_carrinho where carrinho_id = current_setting('cat.car_ana')::bigint) = 5);
update public.itens_carrinho set respostas = '{"setor":"rh","motivo":"  Troca  ","extra":"x"}'
 where carrinho_id = current_setting('cat.car_ana')::bigint and beneficiario_id = :'ana'
   and item_catalogo_id = (select id from cat_item where nome = 'Notebook CAT');
select teste.como(:'ana'); set role authenticated;
select set_config('cat.sub2', public.submeter_carrinho(current_setting('cat.car_ana')::bigint)::text, false);
reset role;
select set_config('cat.req2', (select id::text from public.tarefas where numero = current_setting('cat.sub2')::jsonb ->> 'requisicao'), false);
select teste.ok('CAT09d linhas indisponiveis sao puladas e ficam no carrinho',
  jsonb_array_length(current_setting('cat.sub2')::jsonb -> 'itens') = 2
  and jsonb_array_length(current_setting('cat.sub2')::jsonb -> 'ignoradas') = 3
  and (select count(*) from public.itens_carrinho where carrinho_id = current_setting('cat.car_ana')::bigint) = 3);
select teste.ok('CAT09e respostas saneadas no RITM e versao vigente',
  (select ir.respostas = '{"setor": "rh", "motivo": "Troca"}'::jsonb
     from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
    where t.pai_id = current_setting('cat.req2')::bigint and ir.beneficiario_id = :'ana'));
delete from public.itens_carrinho where carrinho_id = current_setting('cat.car_ana')::bigint;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select current_setting('cat.car_ana')::bigint, id, versao, :'ana' from cat_item where nome = 'Maioria CAT';
select teste.como(:'ana'); set role authenticated;
select teste.erro('CAT09f item com nivel por maioria falha fechado',
  format($q$select public.submeter_carrinho(%s)$q$, current_setting('cat.car_ana')), '22023');
reset role;
delete from public.itens_carrinho where carrinho_id = current_setting('cat.car_ana')::bigint;

-- ---------------------------------------------------------------------
-- Tarefas do modelo, avanço e desfecho (RF-C14, RF-C15, RF-C16)
-- ---------------------------------------------------------------------
select set_config('cat.ritm_n', (select t.id::text from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
  where t.pai_id = current_setting('cat.req2')::bigint and ir.beneficiario_id = :'ana'), false);
select set_config('cat.ritm_b', (select t.id::text from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
  where t.pai_id = current_setting('cat.req2')::bigint and ir.beneficiario_id = :'bruno'), false);
select teste.ok('CAT10a RITM sem aprovacao nasce aberto com as SCTASK: etapa 1 aberta, 2 pendente, condicao falsa pulada',
  (select count(*) filter (where s.estado = 'aberta') = 3 and count(*) filter (where s.estado = 'pendente') = 1 and count(*) = 4
     from public.tarefas s where s.pai_id = current_setting('cat.ritm_n')::bigint));
select teste.ok('CAT10b titulo com {{beneficiario}} e {{setor}} e grupo padrao na etapa sem grupo',
  (select count(*) from public.tarefas s where s.pai_id = current_setting('cat.ritm_n')::bigint
     and s.titulo = 'Separar notebook para Ana CAT (rh)') = 1
  and (select s.grupo_atribuido_id from public.tarefas s where s.pai_id = current_setting('cat.ritm_n')::bigint
        and s.titulo = 'Entregar a Ana CAT') = current_setting('cat.ga')::bigint);
select teste.ok('CAT10c etapa condicional entra quando a resposta casa',
  (select count(*) from public.tarefas s where s.pai_id = current_setting('cat.ritm_b')::bigint) = 5);
-- Avanço: as transições são do dono (os gatilhos valem para todo papel).
update public.tarefas set estado = 'em_atendimento'
 where pai_id = current_setting('cat.ritm_n')::bigint and titulo like 'Separar%';
select teste.ok('CAT10d primeira SCTASK em atendimento leva o RITM junto',
  (select estado = 'em_atendimento' from public.tarefas where id = current_setting('cat.ritm_n')::bigint));
update public.tarefas set estado = 'concluida'
 where pai_id = current_setting('cat.ritm_n')::bigint and titulo like 'Separar%';
select teste.ok('CAT10e etapa 2 espera a outra obrigatoria da etapa 1',
  (select estado = 'pendente' from public.tarefas where pai_id = current_setting('cat.ritm_n')::bigint and titulo like 'Entregar%'));
update public.tarefas set estado = 'concluida'
 where pai_id = current_setting('cat.ritm_n')::bigint and titulo = 'Liberar rede';
select teste.ok('CAT10f com as obrigatorias da etapa 1 concluidas a etapa 2 abre, mesmo com a opcional aberta',
  (select estado = 'aberta' from public.tarefas where pai_id = current_setting('cat.ritm_n')::bigint and titulo like 'Entregar%'));
update public.tarefas set estado = 'cancelada'
 where pai_id = current_setting('cat.ritm_n')::bigint and titulo = 'Etiqueta opcional';
update public.tarefas set estado = 'concluida'
 where pai_id = current_setting('cat.ritm_n')::bigint and titulo like 'Entregar%';
select teste.ok('CAT10g com todas terminais o RITM conclui com a nota publica',
  (select estado = 'concluido' from public.tarefas where id = current_setting('cat.ritm_n')::bigint)
  and (select count(*) from public.notas_publicas where tarefa_id = current_setting('cat.ritm_n')::bigint
        and corpo = 'Seu pedido foi atendido.' and origem = 'sistema') = 1);
update public.tarefas set estado = 'nao_concluida'
 where pai_id = current_setting('cat.ritm_b')::bigint and titulo = 'Liberar rede';
select teste.ok('CAT11a obrigatoria nao concluida cancela as pendentes seguintes com o numero dela',
  (select count(*) from public.tarefas s where s.pai_id = current_setting('cat.ritm_b')::bigint and s.estado = 'cancelada'
     and s.observacao_cancelamento like 'Etapa anterior não concluída: %') = 2);
update public.tarefas set estado = 'concluida'
 where pai_id = current_setting('cat.ritm_b')::bigint and estado = 'aberta';
select teste.ok('CAT11b com todas terminais e uma obrigatoria nao concluida, o RITM vai a nao_concluido',
  (select estado = 'nao_concluido' from public.tarefas where id = current_setting('cat.ritm_b')::bigint));
select teste.ok('CAT11c REQ deriva concluida com um concluido e um nao_concluido',
  (select estado = 'concluida' from public.tarefas where id = current_setting('cat.req2')::bigint));

-- ---------------------------------------------------------------------
-- Decisões (RF-C12)
-- ---------------------------------------------------------------------
select teste.como(:'ana'); set role authenticated;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select current_setting('cat.car_ana')::bigint, id, versao, :'ana' from cat_item
 where nome in ('Licenca qualquer CAT', 'Servidor dois niveis CAT');
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id, respostas)
select current_setting('cat.car_ana')::bigint, id, versao, :'ana', '{"setor":"financeiro"}' from cat_item where nome = 'Notebook CAT';
select set_config('cat.sub3', public.submeter_carrinho(current_setting('cat.car_ana')::bigint)::text, false);
reset role;
select set_config('cat.req3', (select id::text from public.tarefas where numero = current_setting('cat.sub3')::jsonb ->> 'requisicao'), false);
select set_config('cat.ritm_q', (select t.id::text from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
  join cat_item c on c.id = ir.item_catalogo_id where t.pai_id = current_setting('cat.req3')::bigint and c.nome = 'Licenca qualquer CAT'), false);
select set_config('cat.ritm_s', (select t.id::text from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
  join cat_item c on c.id = ir.item_catalogo_id where t.pai_id = current_setting('cat.req3')::bigint and c.nome = 'Servidor dois niveis CAT'), false);
select teste.ok('CAT12a regra de grupo gera uma APR por membro', (select count(*) from public.aprovacoes
  where tarefa_id = current_setting('cat.ritm_q')::bigint and estado = 'pendente') = 3);
select teste.como(:'gil'); set role authenticated;
select teste.ok('CAT12b minhas aprovacoes lista as tres pendentes do Gil',
  jsonb_array_length(public.minhas_aprovacoes()) = 3);
select teste.ok('CAT12c qualquer um: o primeiro aprova',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('cat.ritm_q')::bigint and aprovador_id = :'gil'))) = 1);
reset role;
select teste.ok('CAT12d as outras duas vao a cancelada e o RITM a aberto com a SCTASK da etapa',
  (select count(*) from public.aprovacoes where tarefa_id = current_setting('cat.ritm_q')::bigint and estado = 'cancelada'
     and observacao = 'Decisão do nível já tomada') = 2
  and (select estado = 'aberto' from public.tarefas where id = current_setting('cat.ritm_q')::bigint)
  and (select count(*) from public.tarefas where pai_id = current_setting('cat.ritm_q')::bigint and estado = 'aberta') = 1);
select teste.como(:'gil'); set role authenticated;
select teste.ok('CAT12e todos: a primeira aprovacao do nivel 1 nao decide',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('cat.ritm_s')::bigint and aprovador_id = :'gil'))) = 1
  and (select estado = 'aguardando_aprovacao' from public.tarefas where id = current_setting('cat.ritm_s')::bigint));
reset role;
select teste.como(:'hugo'); set role authenticated;
select teste.ok('CAT12f com todas aprovadas nasce o nivel 2 do fluxo guardado',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('cat.ritm_s')::bigint and aprovador_id = :'hugo'))) = 1);
reset role;
select teste.ok('CAT12f2 o nivel 2 nasce para a aprovadora dele',
  (select count(*) from public.aprovacoes where tarefa_id = current_setting('cat.ritm_s')::bigint and nivel = 2
        and aprovador_id = :'ines' and estado = 'pendente') = 1
  and (select estado = 'aguardando_aprovacao' from public.tarefas where id = current_setting('cat.ritm_s')::bigint));
select teste.como(:'ines'); set role authenticated;
select teste.erro('CAT12g rejeicao com motivo curto e recusada (RN-408)',
  format($q$select public.decidir_aprovacao(%s, 'rejeitada', 'curto')$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('cat.ritm_s')::bigint and nivel = 2)), '22023');
select teste.ok('CAT12h rejeicao com motivo',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'rejeitada', 'Sem orçamento neste trimestre')$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('cat.ritm_s')::bigint and nivel = 2))) = 1);
reset role;
select teste.ok('CAT12i rejeitado: RITM rejeitado com a nota de quem rejeitou e por que',
  (select estado = 'rejeitado' from public.tarefas where id = current_setting('cat.ritm_s')::bigint)
  and (select count(*) from public.notas_publicas where tarefa_id = current_setting('cat.ritm_s')::bigint
        and corpo = 'Seu pedido foi rejeitado por Ines CAT: Sem orçamento neste trimestre') = 1);
select teste.ok('CAT12j APR avulsa em RITM fora de aguardando_aprovacao nao muda o RITM',
  teste.exec(format($q$insert into public.aprovacoes (tarefa_id, aprovador_id) values (%s, %L)$q$,
    current_setting('cat.ritm_q'), :'jorge')) = 1
  and teste.exec(format($q$update public.aprovacoes set estado = 'rejeitada', decidido_em = now() where tarefa_id = %s and aprovador_id = %L$q$,
    current_setting('cat.ritm_q'), :'jorge')) = 1
  and (select estado = 'aberto' from public.tarefas where id = current_setting('cat.ritm_q')::bigint));

-- ---------------------------------------------------------------------
-- Delegação (RF-C13)
-- ---------------------------------------------------------------------
select set_config('cat.apr_bruno', (select a.id::text from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
  join public.itens_requisicao ir on ir.id = t.id
  where t.pai_id = current_setting('cat.req1')::bigint and ir.beneficiario_id = :'bruno'), false);
select teste.como(:'gil'); set role authenticated;
select teste.erro('CAT13a delegacao para si mesmo e recusada',
  format($q$select public.criar_delegacao(%L, now(), now() + interval '1 day')$q$, :'gil'), '22023');
select teste.erro('CAT13b delegacao acima de 90 dias e recusada',
  format($q$select public.criar_delegacao(%L, now(), now() + interval '91 days')$q$, :'luiz'), '22023');
select teste.erro('CAT13c delegacao para pessoa inativa e recusada',
  format($q$select public.criar_delegacao(%L, now(), now() + interval '1 day')$q$, :'inativo'), '22023');
select teste.ok('CAT13d delegacao so de mudancas',
  public.criar_delegacao(:'luiz', now() - interval '1 minute', now() + interval '7 days', 'mudancas') > 0);
reset role;
select teste.como(:'luiz'); set role authenticated;
select teste.erro('CAT13e delegado de mudancas nao decide APR de requisicao',
  format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$, current_setting('cat.apr_bruno')), 'P0002');
select teste.ok('CAT13f nem a ve em minhas aprovacoes', jsonb_array_length(public.minhas_aprovacoes()) = 0);
reset role;
select teste.como(:'gil'); set role authenticated;
select teste.ok('CAT13g delegacao de requisicoes sem as pendentes de antes',
  public.criar_delegacao(:'luiz', now(), now() + interval '7 days', 'requisicoes', null, false) > 0);
reset role;
select teste.como(:'luiz'); set role authenticated;
select teste.erro('CAT13h sem inclui_pendentes a APR anterior ao inicio nao e do delegado',
  format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$, current_setting('cat.apr_bruno')), 'P0002');
reset role;
select teste.como(:'gil'); set role authenticated;
select teste.ok('CAT13i delegacao por lista de itens com as pendentes',
  public.criar_delegacao(:'luiz', now() - interval '1 minute', now() + interval '7 days', 'itens',
    array[(select id from cat_item where nome = 'Acesso ERP CAT')]) > 0);
reset role;
select teste.como(:'luiz'); set role authenticated;
select teste.ok('CAT13j delegado ve e decide a APR do item da lista; o RITM avanca',
  jsonb_array_length(public.minhas_aprovacoes()) = 1
  and teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$, current_setting('cat.apr_bruno'))) = 1);
reset role;
select teste.ok('CAT13k decisao registrada em nome do delegado, com o titular',
  (select aprovador_id = :'luiz' and delegado_de_id = :'gil' from public.aprovacoes where id = current_setting('cat.apr_bruno')::bigint)
  and (select t.estado = 'aberto' from public.aprovacoes a join public.tarefas t on t.id = a.tarefa_id
        where a.id = current_setting('cat.apr_bruno')::bigint));

-- ---------------------------------------------------------------------
-- Cancelamentos (RF-C17)
-- ---------------------------------------------------------------------
select set_config('cat.mot_item', (select id::text from public.motivos_cancelamento where tipo = 'item_requisicao' and rotulo = 'Não preciso mais'), false);
select set_config('cat.mot_req', (select id::text from public.motivos_cancelamento where tipo = 'requisicao' and rotulo = 'Não preciso mais'), false);
select set_config('cat.ritm_c', (select t.id::text from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
  where t.pai_id = current_setting('cat.req1')::bigint and ir.beneficiario_id = :'camila'), false);
select teste.como(:'ana'); set role authenticated;
select teste.ok('CAT14a solicitante cancela o RITM aguardando aprovacao',
  teste.exec(format($q$select public.cancelar_meu_item(%s, (select versao from public.tarefas where id = %s), %s)$q$,
    current_setting('cat.ritm_c'), current_setting('cat.ritm_c'), current_setting('cat.mot_item'))) = 1);
reset role;
select teste.ok('CAT14b a APR pendente do RITM cancelado vai a cancelada',
  (select estado = 'cancelada' and observacao = 'Item cancelado' from public.aprovacoes where tarefa_id = current_setting('cat.ritm_c')::bigint));
update public.tarefas set estado = 'em_atendimento'
 where pai_id = (select a.tarefa_id from public.aprovacoes a where a.id = current_setting('cat.apr_bruno')::bigint);
select teste.como(:'ana'); set role authenticated;
select teste.erro('CAT14c com SCTASK em atendimento o solicitante nao cancela sozinho',
  format($q$select public.cancelar_meu_item(t.id, t.versao, %s) from public.tarefas t
            join public.aprovacoes a on a.tarefa_id = t.id where a.id = %s$q$,
    current_setting('cat.mot_item'), current_setting('cat.apr_bruno')), '23514');
reset role;
select teste.como(:'helena'); set role authenticated;
select teste.erro('CAT14d outra pessoa nao cancela o item de Ana',
  format($q$select public.cancelar_meu_item(%s, (select versao from public.tarefas where id = %s), %s)$q$,
    current_setting('cat.ritm_c'), current_setting('cat.ritm_c'), current_setting('cat.mot_item')), 'P0002');
reset role;
select teste.como(:'ana'); set role authenticated;
select set_config('cat.canc', public.cancelar_minha_requisicao(current_setting('cat.req1')::bigint,
  current_setting('cat.mot_req')::bigint, 'Mudou o projeto')::text, false);
reset role;
select teste.ok('CAT14e cancelar a REQ cancela o que pode e deixa pedido de cancelamento no resto',
  jsonb_array_length(current_setting('cat.canc')::jsonb -> 'cancelados') = 1
  and jsonb_array_length(current_setting('cat.canc')::jsonb -> 'pedidos') = 1
  and (select count(*) from public.notas_publicas n join public.tarefas t on t.id = n.tarefa_id
        where t.pai_id = current_setting('cat.req1')::bigint and n.corpo like 'Pedido de cancelamento: Não preciso mais%') = 1);
update public.tarefas set estado = 'cancelado' where id = (select a.tarefa_id from public.aprovacoes a where a.id = current_setting('cat.apr_bruno')::bigint);
select teste.ok('CAT14f RITM cancelado pelo agente cancela as SCTASK abertas; REQ deriva cancelada',
  (select count(*) from public.tarefas s join public.aprovacoes a on a.tarefa_id = s.pai_id
    where a.id = current_setting('cat.apr_bruno')::bigint and s.estado <> 'cancelada') = 0
  and (select estado = 'cancelada' from public.tarefas where id = current_setting('cat.req1')::bigint));

-- ---------------------------------------------------------------------
-- Informar que não foi atendido e reabertura (RF-C18, RF-C19)
-- ---------------------------------------------------------------------
select teste.como(:'ana'); set role authenticated;
select teste.ok('CAT15a contexto traz os dias uteis desde o termino',
  (public.contexto_de_acao(current_setting('cat.ritm_n')::bigint) ->> 'dias_uteis_desde_termino')::integer = 0);
select teste.erro('CAT15b motivo curto e recusado',
  format($q$select public.informar_nao_atendido(%s, (select versao from public.tarefas where id = %s), 'nao')$q$,
    current_setting('cat.ritm_n'), current_setting('cat.ritm_n')), '22023');
select teste.ok('CAT15c dentro do prazo o RITM volta a em_atendimento sem responsavel e a REQ reabre',
  teste.exec(format($q$select public.informar_nao_atendido(%s, (select versao from public.tarefas where id = %s), 'O notebook veio sem carregador')$q$,
    current_setting('cat.ritm_n'), current_setting('cat.ritm_n'))) = 1);
reset role;
select teste.ok('CAT15d estado, responsavel, nota e REQ aberta',
  (select estado = 'em_atendimento' and responsavel_id is null and reaberturas = 1 from public.tarefas where id = current_setting('cat.ritm_n')::bigint)
  and (select count(*) from public.notas_publicas where tarefa_id = current_setting('cat.ritm_n')::bigint
        and corpo = 'Não fui atendido: O notebook veio sem carregador') = 1
  and (select estado = 'aberta' from public.tarefas where id = current_setting('cat.req2')::bigint));
update public.tarefas set estado = 'concluido' where id = current_setting('cat.ritm_n')::bigint;
alter table public.tarefas disable trigger trg_tarefas_transicao_carimbos;
update public.tarefas set fechado_em = now() - interval '30 days' where id in (current_setting('cat.ritm_n')::bigint, current_setting('cat.ritm_b')::bigint);
alter table public.tarefas enable trigger trg_tarefas_transicao_carimbos;
select teste.como(:'ana'); set role authenticated;
select teste.erro('CAT15e fora do prazo pelo calendario o banco recusa com 23514',
  format($q$select public.informar_nao_atendido(%s, (select versao from public.tarefas where id = %s), 'O notebook veio sem carregador')$q$,
    current_setting('cat.ritm_n'), current_setting('cat.ritm_n')), '23514');
reset role;
select teste.erro('CAT15f a aresta de reabertura recusa fora do prazo para qualquer papel',
  format($q$update public.tarefas set estado = 'em_atendimento' where id = %s$q$, current_setting('cat.ritm_b')), '23514');
select teste.ok('CAT15g calendario do RITM: o da definicao do relogio de resolucao',
  privado.calendario_do_registro(current_setting('cat.ritm_n')::bigint) = (select id from public.calendarios where nome = 'Fixture padrao'));

-- ---------------------------------------------------------------------
-- Visibilidade da SCTASK (RF-C20, P-031)
-- ---------------------------------------------------------------------
select teste.como(:'ag_b'); set role authenticated;
select teste.ok('CAT16a agente da SCTASK de rede ve a propria SCTASK',
  (select count(*) from public.tarefas where pai_id = current_setting('cat.ritm_q')::bigint) = 0
  and (select count(*) from public.tarefas where pai_id = current_setting('cat.ritm_b')::bigint and titulo = 'Liberar rede') = 1);
select teste.ok('CAT16b nao acha o outro RITM da mesma REQ (o da licenca, do grupo de atendimento)',
  (select count(*) from public.tarefas t join public.tarefas r on r.id = t.pai_id
    where r.pai_id = current_setting('cat.req3')::bigint and t.titulo = 'Liberar rede') = 1
  and (select count(*) from public.tarefas where id = current_setting('cat.ritm_q')::bigint) = 0);
select teste.ok('CAT16c resumo das irmas traz numero, grupo e estado, sem nota',
  (select count(*) from public.resumo_tarefas_irmas((select id from public.tarefas
     where pai_id = current_setting('cat.ritm_b')::bigint and titulo = 'Liberar rede'))) = 4);
reset role;

-- ---------------------------------------------------------------------
-- Pedido de outra pessoa pelo número (revisão da spec 0018, achado 8):
-- a TELA-018 lê a REQ pelo número sob a RLS da sessão. Solicitante comum
-- (sem papel de atendimento e sem hierarquia entre Ana e Helena) não lê a
-- REQ de outra pessoa, nem os RITM nem os beneficiários dela. Os gêmeos
-- provam que cada uma lê a própria (a verificação não passa no vazio).
-- ---------------------------------------------------------------------
select set_config('cat.num_req1', (select numero from public.tarefas where id = current_setting('cat.req1')::bigint), false);
select set_config('cat.num_req_hel', (select numero from public.tarefas where id = current_setting('cat.req_hel')::bigint), false);
-- Os ids dos RITM saem do dono (PEND-207): lidos pela sessão da Helena, a
-- lista viria vazia e a verificação dos beneficiários passaria no vazio.
select set_config('cat.ritms_req1', (select array_agg(t.id)::text from public.tarefas t where t.pai_id = current_setting('cat.req1')::bigint), false);
select teste.ok('CAT17b0 a REQ da Ana tem RITM com beneficiario (a CAT17b nao passa no vazio)',
  (select count(*) from public.itens_requisicao ir where ir.id = any (current_setting('cat.ritms_req1')::bigint[]) and ir.beneficiario_id is not null) > 0);
select teste.como(:'helena'); set role authenticated;
select teste.ok('CAT17a solicitante nao le a REQ de outra pessoa pelo numero',
  (select count(*) from public.tarefas where numero = current_setting('cat.num_req1') and tipo = 'requisicao') = 0);
select teste.ok('CAT17b nem os RITM dela, nem os beneficiarios',
  (select count(*) from public.tarefas where pai_id = current_setting('cat.req1')::bigint) = 0
  and (select count(*) from public.itens_requisicao ir
        where ir.id = any (current_setting('cat.ritms_req1')::bigint[])) = 0);
select teste.ok('CAT17c gemeo: a solicitante le a propria REQ pelo numero, com os RITM',
  (select count(*) from public.tarefas where numero = current_setting('cat.num_req_hel') and tipo = 'requisicao') = 1
  and (select count(*) from public.tarefas where pai_id = current_setting('cat.req_hel')::bigint and tipo = 'item_requisicao') > 0);
reset role;
select teste.como(:'ana'); set role authenticated;
select teste.ok('CAT17d e o contrario: Ana nao le a REQ da Helena pelo numero',
  (select count(*) from public.tarefas where numero = current_setting('cat.num_req_hel')) = 0
  and (select count(*) from public.tarefas where numero = current_setting('cat.num_req1')) = 1);
reset role;
-- PEND-207: o beneficiário de um item lê o próprio RITM, e não os RITM dos
-- outros beneficiários do mesmo pedido.
select teste.como(:'bruno'); set role authenticated;
select teste.ok('CAT17e beneficiario de um item le o proprio RITM, nao os dos outros',
  (select count(*) from public.tarefas t where t.pai_id = current_setting('cat.req1')::bigint) = 1
  and (select count(*) from public.itens_requisicao ir
        where ir.id = any (current_setting('cat.ritms_req1')::bigint[]) and ir.beneficiario_id = :'bruno') = 1
  and (select count(*) from public.itens_requisicao ir
        where ir.id = any (current_setting('cat.ritms_req1')::bigint[]) and ir.beneficiario_id <> :'bruno') = 0);
reset role;
select set_config('request.jwt.claims', '', false);

select 'RESULTADO', count(*), count(*) filter (where ok), count(*) filter (where not ok) from teste.r where nome like 'CAT%';
select 'FALHOU', nome, obs from teste.r where nome like 'CAT%' and not ok order by n;
