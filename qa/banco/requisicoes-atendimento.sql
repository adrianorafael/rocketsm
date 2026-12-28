-- =====================================================================
-- Spec 0028 (requisições do atendimento e central de aprovações), entrega A:
-- as leituras da central e a decisão (migrações 20261231100000 a
-- 20261231100150).
--
--   ARA01: segundo fator, uma verificação por função, com o controle em aal2;
--   ARA02: o que a lista traz e o que a pessoa delegada decide, na central,
--     em minhas_aprovacoes e no chat;
--   ARA03: quem lê uma APR por número, em qualquer estado;
--   ARA04: o que a leitura do aprovador traz (nunca nota privada nem id);
--   ARA05: a mudança para o aprovador sem papel, e a RLS da delegada;
--   ARA06: a página de 25;
--   ARA07: a leitura do RITM no console (entrega B);
--   ARA08 a ARA10: o cancelamento do pedido pelo agente;
--   ARA11: o repasse na desativação e a delegação em registro sensível;
--   ARA15: duas decisões ao mesmo tempo no mesmo nível, sem deadlock;
--   ARA16: o lote de demonstração;
--   ARA17: a conta desativada em cada função (R0231-06);
--   ARA18 e ARA19: o alcance do cursor, da aba "Decididas" e de
--     minhas_aprovacoes;
--   ARA20 e ARA21: cancelar e decidir o mesmo item ao mesmo tempo (R0231-07).
--
-- As provas desta entrega (qa/banco/provar-regressao.sh, 210 a 214 e 223 a
-- 227) tiram uma guarda de cada vez; a lista do que cada uma derruba está
-- na própria prova.
--
-- Roda depois de portal-solicitante.sql e antes de configuracao.sql. Usa
-- teste.estado, teste.ataque e teste.em, do administracao-telas.sql, e abre
-- três conexões pelo dblink. Fixtures próprias com o prefixo c2900000;
-- devolve o MFA por papel e o lote como estavam.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set t1    'c2900000-0000-0000-0000-000000000001'
\set t2    'c2900000-0000-0000-0000-000000000002'
\set t3    'c2900000-0000-0000-0000-000000000003'
\set del   'c2900000-0000-0000-0000-000000000004'
\set sol   'c2900000-0000-0000-0000-000000000005'
\set ben   'c2900000-0000-0000-0000-000000000006'
\set outro 'c2900000-0000-0000-0000-000000000007'
\set cab   'c2900000-0000-0000-0000-000000000008'
\set ag    'c2900000-0000-0000-0000-000000000009'
\set demo  'c2900000-0000-0000-0000-00000000000a'
\set lote  'c2900000-0000-0000-0000-0000000000f1'

reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
select set_config('ara.mfa_antes', (select mfa_obrigatorio_papeis::text from public.instalacao limit 1), false);
insert into public.lotes_demo (id, descricao, estado) values (:'lote', 'Lote ARA', 'carregando');
insert into auth.users (id, email)
select u::uuid, teste.em('ara' || right(u, 2))
  from unnest(array[:'t1', :'t2', :'t3', :'del', :'sol', :'ben', :'outro', :'cab', :'ag', :'demo']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa ARA ' || right(u, 2), teste.em('ara' || right(u, 2))
  from unnest(array[:'t1', :'t2', :'t3', :'del', :'sol', :'ben', :'outro', :'cab', :'ag', :'demo']) u;
update public.perfis set lote_demo_id = :'lote' where id = :'demo';
insert into public.papeis_usuario (usuario_id, papel) values (:'ag', 'agente');
insert into public.grupos (nome, finalidade, ativo) values ('ARA atende', 'atendimento', true);
insert into public.membros_grupo (grupo_id, usuario_id)
select id, :'ag' from public.grupos where nome = 'ARA atende';

-- Versão própria do formulário, com cada tipo que a leitura traduz.
select set_config('ara.item', (select min(i.id)::text from public.itens_catalogo i
                                 where exists (select 1 from public.versoes_formulario v where v.item_catalogo_id = i.id)), false);
insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
select current_setting('ara.item')::bigint,
       (select max(versao) + 1 from public.versoes_formulario where item_catalogo_id = current_setting('ara.item')::bigint),
       '[{"nome_tecnico":"modulo","rotulo":"Modulo ARA","tipo":"texto"},
         {"nome_tecnico":"perfil","rotulo":"Perfil ARA","tipo":"escolha_unica","opcoes":[{"valor":"c","rotulo":"Consulta"}]},
         {"nome_tecnico":"gestor","rotulo":"Gestor ARA","tipo":"usuario"},
         {"nome_tecnico":"urgente","rotulo":"Urgente ARA","tipo":"sim_nao"},
         {"nome_tecnico":"vazio","rotulo":"Vazio ARA","tipo":"texto"}]'::jsonb;
select set_config('ara.versao', (select max(id)::text from public.versoes_formulario
                                   where item_catalogo_id = current_setting('ara.item')::bigint), false);

-- Um pedido por caso: REQ e um RITM em aguardando_aprovacao.
create function pg_temp.ara_pedido(p_nome text, p_sol uuid, p_ben uuid, p_sensivel boolean default false,
                                   p_lote uuid default null) returns bigint
language plpgsql as $$
declare
  v_req bigint;
  v_ritm bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, lote_demo_id)
  values ('requisicao', 'aberta', 'ARA REQ ' || p_nome, p_sol, p_lote) returning id into v_req;
  insert into public.requisicoes (id) values (v_req);
  insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, sensivel, grupo_restrito_id, lote_demo_id)
  values ('item_requisicao', v_req, 'aguardando_aprovacao', 'ARA RITM ' || p_nome, p_sol, p_sensivel,
          case when p_sensivel then (select id from public.grupos where nome = 'ARA atende') end, p_lote)
  returning id into v_ritm;
  insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id, respostas, fluxo)
  values (v_ritm, current_setting('ara.item')::bigint, current_setting('ara.versao')::bigint, p_ben,
          jsonb_build_object('modulo', 'Contas a pagar', 'perfil', 'c',
                             'gestor', 'c2900000-0000-0000-0000-000000000003', 'urgente', true),
          '{"niveis":[{"nivel":1,"modo":"todos"},{"nivel":2,"modo":"todos","prazo_horas":48,
             "regras":[{"tipo_aprovador":"pessoa_fixa","pessoa_id":"c2900000-0000-0000-0000-000000000003"}]}]}'::jsonb);
  return v_ritm;
end;
$$;
create function pg_temp.ara_apr(p_nome text, p_tarefa bigint, p_quem uuid, p_nivel int default 1,
                                p_modo text default 'todos', p_dias int default 3) returns void
language sql as $$
  insert into public.aprovacoes (numero, tarefa_id, aprovador_id, tipo_aprovador, conjunto, nivel, modo, prazo_em)
  values ('', p_tarefa, p_quem, 'pessoa_fixa', 1, p_nivel, p_modo, now() + make_interval(days => p_dias));
  select set_config('ara.n_' || p_nome,
    (select numero from public.aprovacoes where tarefa_id = p_tarefa and aprovador_id = p_quem and nivel = p_nivel
      order by id desc limit 1), false);
  select set_config('ara.a_' || p_nome,
    (select id::text from public.aprovacoes where tarefa_id = p_tarefa and aprovador_id = p_quem and nivel = p_nivel
      order by id desc limit 1), false);
$$;

begin;
select set_config('ara.' || x.k, pg_temp.ara_pedido(x.k, :'sol', :'ben', x.s)::text, false)
  from (values ('main', false), ('sens', true), ('antiga', false), ('canc', false), ('futuro', false),
               ('env', false), ('t2', false), ('t3', false), ('conc', false)) x (k, s);
select set_config('ara.lote', pg_temp.ara_pedido('lote', :'demo', :'demo', false, :'lote')::text, false);
select set_config('ara.envolvido', pg_temp.ara_pedido('envolvido', :'sol', :'t1')::text, false);
commit;

select pg_temp.ara_apr('main', current_setting('ara.main')::bigint, :'t1', 1, 'todos', 1);
select pg_temp.ara_apr('sens', current_setting('ara.sens')::bigint, :'t1', 1, 'todos', 2);
select pg_temp.ara_apr('antiga', current_setting('ara.antiga')::bigint, :'t1');
select pg_temp.ara_apr('canc', current_setting('ara.canc')::bigint, :'t1');
select pg_temp.ara_apr('futuro1', current_setting('ara.futuro')::bigint, :'t3', 1);
select pg_temp.ara_apr('futuro', current_setting('ara.futuro')::bigint, :'t1', 2);
select pg_temp.ara_apr('env', current_setting('ara.envolvido')::bigint, :'t1');
select pg_temp.ara_apr('t2', current_setting('ara.t2')::bigint, :'t2');
select pg_temp.ara_apr('t3', current_setting('ara.t3')::bigint, :'t3');
select pg_temp.ara_apr('conc1', current_setting('ara.conc')::bigint, :'t2', 1, 'qualquer_um');
select pg_temp.ara_apr('conc2', current_setting('ara.conc')::bigint, :'t3', 1, 'qualquer_um');
select pg_temp.ara_apr('lote_dentro', current_setting('ara.lote')::bigint, :'demo');
select pg_temp.ara_apr('lote_fora', current_setting('ara.t2')::bigint, :'demo');

-- Os estados finais entram sem os gatilhos (o efeito não é o que se prova).
set session_replication_role = replica;
update public.aprovacoes set estado = 'aprovada', decidido_em = now() - interval '100 days',
       criado_em = now() - interval '200 days', canal_decisao = 'app'
 where id = current_setting('ara.a_antiga')::bigint;
update public.aprovacoes set estado = 'cancelada', decidido_em = now(), observacao = 'Decisão do nível já tomada'
 where id = current_setting('ara.a_canc')::bigint;
set session_replication_role = origin;

insert into public.notas_publicas (tarefa_id, corpo) values (current_setting('ara.main')::bigint, 'ARA nota publica');
insert into public.notas_publicas (tarefa_id, corpo, oculta_em)
values (current_setting('ara.main')::bigint, 'ARA nota oculta', now());
insert into public.notas_privadas (tarefa_id, corpo) values (current_setting('ara.main')::bigint, 'ARA nota privada');

-- A mudança do membro do CAB, que não tem papel nenhum.
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id)
values ('mudanca', 'rascunho', 'ARA CHG', 'Descricao ARA', :'sol');
insert into public.mudancas (id, tipo_mudanca, risco, justificativa, plano_implementacao, plano_reversao, plano_teste,
                             janela_inicio, janela_fim)
select id, 'normal', 'alto', 'Justificativa ARA', 'Implementar ARA', 'Reverter ARA', 'Testar ARA',
       now() + interval '7 days', now() + interval '7 days 2 hours'
  from public.tarefas where titulo = 'ARA CHG';
commit;
select pg_temp.ara_apr('chg', (select id from public.tarefas where titulo = 'ARA CHG'), :'cab');

-- t1 delega tudo para del; t2 delegou por um período que já acabou; t3
-- delegou só as mudanças (a APR dele é de item); cab delega a del.
insert into public.delegacoes (delegante_id, delegado_id, inicio_em, fim_em, escopo)
values (:'t1', :'del', now() - interval '1 day', now() + interval '1 day', 'aprovacoes'),
       (:'t2', :'del', now() - interval '9 days', now() - interval '1 day', 'aprovacoes'),
       (:'t3', :'del', now() - interval '1 day', now() + interval '1 day', 'mudancas'),
       (:'cab', :'del', now() - interval '1 day', now() + interval '1 day', 'mudancas');

create function teste.ara_lista(p_uid text, p_aba text) returns text[] language plpgsql as $$
declare
  v text[];
begin
  perform teste.como(p_uid);
  select coalesce(array_agg(i ->> 'numero' order by n), '{}') into v
    from jsonb_array_elements(public.listar_minhas_aprovacoes(p_aba) -> 'itens') with ordinality x (i, n);
  return v;
end;
$$;
create function teste.ara_ler(p_uid text, p_nome text) returns jsonb language plpgsql as $$
begin
  perform teste.como(p_uid);
  return public.ler_aprovacao_para_decidir(current_setting('ara.n_' || p_nome));
end;
$$;
create function teste.ara_n(p_nome text) returns text language sql as $$ select current_setting('ara.n_' || p_nome) $$;
grant execute on function teste.ara_lista(text, text), teste.ara_ler(text, text), teste.ara_n(text) to public;

-- ---------------------------------------------------------------------
-- ARA01: segundo fator
-- ---------------------------------------------------------------------
select set_config('ara.req_main', (select pai_id::text from public.tarefas where id = current_setting('ara.main')::bigint), false);
begin;
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
select 'tarefa_catalogo', current_setting('ara.antiga')::bigint, 'aberta', 'ARA SCTASK ' || n, g.id
  from public.grupos g, generate_series(1, 2) n where g.nome = 'ARA atende';
insert into public.tarefas_catalogo (id, ordem) select id, 1 from public.tarefas where titulo like 'ARA SCTASK %';
commit;
select set_config('ara.sctask', (select min(id)::text from public.tarefas where titulo like 'ARA SCTASK %'), false);

update public.instalacao set mfa_obrigatorio_papeis = array['solicitante', 'agente'];
set role authenticated;
select teste.como(:'sol');
select teste.ok('ARA01a cabeçalho do pedido: nada em aal1',
  (select count(*) from public.cabecalho_requisicao(current_setting('ara.req_main')::bigint)) = 0);
select teste.como(:'sol', 'aal2');
select teste.ok('ARA01a2 cabeçalho do pedido: a linha em aal2',
  (select count(*) from public.cabecalho_requisicao(current_setting('ara.req_main')::bigint)) = 1);
select teste.como(:'ag');
select teste.ok('ARA01b tarefas irmãs: nada em aal1',
  (select count(*) from public.resumo_tarefas_irmas(current_setting('ara.sctask')::bigint)) = 0);
select teste.como(:'ag', 'aal2');
select teste.ok('ARA01b2 tarefas irmãs: a irmã em aal2',
  (select count(*) from public.resumo_tarefas_irmas(current_setting('ara.sctask')::bigint)) = 1);
select teste.como(:'t1');
select teste.erro('ARA01c contar: 42501 em aal1', 'select public.contar_minhas_aprovacoes()', '42501');
select teste.erro('ARA01d listar: 42501 em aal1', 'select public.listar_minhas_aprovacoes(''pendentes'')', '42501');
select teste.erro('ARA01e ler: 42501 em aal1',
  format('select public.ler_aprovacao_para_decidir(%L)', teste.ara_n('main')), '42501');
select teste.erro('ARA01f delegação: 42501 em aal1', 'select public.ler_minha_delegacao()', '42501');
select teste.como(:'t1', 'aal2');
select teste.ok('ARA01g as quatro leituras respondem em aal2',
  (public.contar_minhas_aprovacoes() ->> 'pendentes')::int > 0
  and jsonb_array_length(public.listar_minhas_aprovacoes('pendentes') -> 'itens') > 0
  and public.ler_aprovacao_para_decidir(teste.ara_n('main')) is not null
  and jsonb_array_length(public.ler_minha_delegacao() -> 'concedida') = 1);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('ara.mfa_antes')::text[];

-- ---------------------------------------------------------------------
-- ARA02: a lista e a decisão da pessoa delegada
-- ---------------------------------------------------------------------
set role authenticated;
select teste.ok('ARA02a o titular vê as próprias pendentes, prazo mais próximo primeiro',
  teste.ara_lista(:'t1', 'pendentes') = array[teste.ara_n('main'), teste.ara_n('sens')],
  array_to_string(teste.ara_lista(:'t1', 'pendentes'), ','));
select teste.ok('ARA02b quem é beneficiário não vê a própria aprovação como pendente',
  not (teste.ara_n('env') = any (teste.ara_lista(:'t1', 'pendentes'))));
select teste.ok('ARA02c a delegada vê só a não sensível, do nível corrente, dentro do prazo e do escopo',
  teste.ara_lista(:'del', 'delegadas') = array[teste.ara_n('main'), teste.ara_n('chg')],
  array_to_string(teste.ara_lista(:'del', 'delegadas'), ','));
select teste.como(:'del');
select teste.ok('ARA02d a contagem acompanha a lista, e o nome do titular vem na delegada',
  public.contar_minhas_aprovacoes() = '{"pendentes": 2, "decididas": 0, "delegadas": 2}'::jsonb
  and (public.listar_minhas_aprovacoes('delegadas') -> 'itens' -> 0 ->> 'delegada_por') = 'Pessoa ARA 01',
  public.contar_minhas_aprovacoes()::text);
select teste.como(:'t1');
select teste.ok('ARA02e o cursor continua depois do item informado',
  (public.listar_minhas_aprovacoes('pendentes', teste.ara_n('main')) -> 'itens' -> 0 ->> 'numero') = teste.ara_n('sens'));
select teste.erro('ARA02f aba desconhecida: 22023', 'select public.listar_minhas_aprovacoes(''todas'')', '22023');
select teste.como(:'del');
select teste.ok('ARA02g a delegada não decide a sensível: P0002',
  teste.ataque(format('perform public.decidir_aprovacao(%s, ''aprovada'', ''ARA de acordo'')', current_setting('ara.a_sens'))) = 'P0002');
select teste.ok('ARA02h a delegada decide a comum (desfeito)',
  teste.ataque(format('perform public.decidir_aprovacao(%s, ''aprovada'', ''ARA de acordo'')', current_setting('ara.a_main'))) = 'P0001');

-- PEND-549: a mesma regra fora da central, em minhas_aprovacoes e no chat.
select teste.como(:'del');
select teste.ok('ARA02i minhas_aprovacoes da delegada traz a comum e não a sensível',
  public.minhas_aprovacoes() @> jsonb_build_array(jsonb_build_object('numero', teste.ara_n('main')))
  and not public.minhas_aprovacoes() @> jsonb_build_array(jsonb_build_object('numero', teste.ara_n('sens'))));
select teste.como(:'t1');
select teste.ok('ARA02j minhas_aprovacoes do titular continua com a sensível',
  public.minhas_aprovacoes() @> jsonb_build_array(jsonb_build_object('numero', teste.ara_n('sens'))));
reset role;
select set_config('request.jwt.claims', '', false);
insert into public.origens_integracao (nome, tipo, modo_autenticacao, escopos, responsavel_id, estado, todos_os_grupos, hash_prova)
values ('ARA Slack', 'chat', 'assinatura_slack', '{chat:acoes}', :'ag', 'ativa', true, sha256('segredo-ara'::bytea));
insert into public.instalacoes_slack (origem_id, id_workspace, bot_token_cifrado, bot_token_nonce,
                                      signing_secret_cifrado, signing_secret_nonce)
select id, 'T0ARA0001', '\x01', '\x000000000000000000000000', '\x02', '\x000000000000000000000000'
  from public.origens_integracao where nome = 'ARA Slack';
insert into public.identidades_externas (usuario_id, provedor, id_workspace, id_externo)
values (:'t1', 'slack', 'T0ARA0001', 'U0ARATITULAR'), (:'del', 'slack', 'T0ARA0001', 'U0ARADELEGADA');
select set_config('ara.origem', (select id::text from public.origens_integracao where nome = 'ARA Slack'), false);
set role feedsm_integracao;
begin;
select teste.origem(current_setting('ara.origem'), 'segredo-ara');
select teste.ok('ARA02k pelo chat a delegada não decide a sensível: P0002',
  teste.ataque(format('perform public.decidir_aprovacao_pelo_chat(%s, ''T0ARA0001'', ''U0ARADELEGADA'', ''aprovada'')',
    current_setting('ara.a_sens'))) = 'P0002');
select teste.ok('ARA02l pelo chat a delegada decide a comum (desfeito)',
  teste.ataque(format('perform public.decidir_aprovacao_pelo_chat(%s, ''T0ARA0001'', ''U0ARADELEGADA'', ''aprovada'')',
    current_setting('ara.a_main'))) = 'P0001');
select teste.ok('ARA02m pelo chat o titular decide a sensível (desfeito)',
  teste.ataque(format('perform public.decidir_aprovacao_pelo_chat(%s, ''T0ARA0001'', ''U0ARATITULAR'', ''aprovada'')',
    current_setting('ara.a_sens'))) = 'P0001');
commit;
reset role;
set role authenticated;

-- ---------------------------------------------------------------------
-- ARA03: quem lê por número
-- ---------------------------------------------------------------------
select teste.ok('ARA03a outra pessoa recebe nulo, o mesmo do número inexistente',
  teste.ara_ler(:'outro', 'main') is null and public.ler_aprovacao_para_decidir('APR9999999') is null);
select teste.ok('ARA03b a delegada não lê a decidida antiga do titular',
  teste.ara_ler(:'del', 'antiga') is null);
select teste.ok('ARA03c a delegada não lê a cancelada', teste.ara_ler(:'del', 'canc') is null);
select teste.ok('ARA03d a delegada não lê a de nível futuro', teste.ara_ler(:'del', 'futuro') is null);
select teste.ok('ARA03e a delegada não lê a do período encerrado nem a fora do escopo',
  teste.ara_ler(:'del', 't2') is null and teste.ara_ler(:'del', 't3') is null);
select teste.ok('ARA03h a delegada não lê a de titular envolvido no registro', teste.ara_ler(:'del', 'env') is null);
select teste.ok('ARA03f a delegada não lê a sensível', teste.ara_ler(:'del', 'sens') is null);
select teste.ok('ARA03g o titular lê a decidida, a cancelada com o motivo, a sensível e a futura sem botões',
  (teste.ara_ler(:'t1', 'antiga') -> 'decisao' ->> 'minha')::boolean
  and teste.ara_ler(:'t1', 'canc') ->> 'motivo_do_cancelamento' = 'nivel_decidido'
  and (teste.ara_ler(:'t1', 'sens') ->> 'pode_decidir')::boolean
  and not (teste.ara_ler(:'t1', 'futuro') ->> 'pode_decidir')::boolean);

-- ---------------------------------------------------------------------
-- ARA04: o conteúdo da leitura
-- ---------------------------------------------------------------------
select set_config('ara.lida', teste.ara_ler(:'del', 'main')::text, false);
select teste.ok('ARA04a a nota pública vem e a privada não',
  current_setting('ara.lida') like '%ARA nota publica%' and current_setting('ara.lida') not like '%ARA nota privada%');
select teste.ok('ARA04b a nota oculta fica de fora', current_setting('ara.lida') not like '%ARA nota oculta%');
select teste.ok('ARA04c respostas com rótulo, opção e nome, na ordem do formulário',
  (current_setting('ara.lida')::jsonb -> 'respostas') =
  '[{"rotulo":"Modulo ARA","tipo":"texto","valor":"Contas a pagar"},
    {"rotulo":"Perfil ARA","tipo":"escolha_unica","valor":"Consulta"},
    {"rotulo":"Gestor ARA","tipo":"usuario","valor":"Pessoa ARA 03"},
    {"rotulo":"Urgente ARA","tipo":"sim_nao","valor":"Sim"}]'::jsonb,
  current_setting('ara.lida')::jsonb ->> 'respostas');
select teste.ok('ARA04d nenhum uuid na resposta e nível 1 de 2',
  current_setting('ara.lida') not like '%c2900000-%'
  and current_setting('ara.lida')::jsonb ->> 'niveis_total' = '2'
  and current_setting('ara.lida')::jsonb ->> 'delegada_por' = 'Pessoa ARA 01');

-- ---------------------------------------------------------------------
-- ARA05: a mudança, sem papel de atendimento
-- ---------------------------------------------------------------------
select set_config('ara.chg', teste.ara_ler(:'cab', 'chg')::text, false);
select teste.ok('ARA05a o membro do CAB lê risco, janela e os três planos, sem notas',
  current_setting('ara.chg')::jsonb ->> 'risco' in ('alto', 'medio', 'baixo')
  and current_setting('ara.chg')::jsonb ->> 'janela_inicio' is not null
  and current_setting('ara.chg')::jsonb -> 'mudanca' ->> 'plano_reversao' = 'Reverter ARA'
  and current_setting('ara.chg')::jsonb -> 'mudanca' ->> 'descricao' = 'Descricao ARA'
  and current_setting('ara.chg')::jsonb -> 'notas' = '[]'::jsonb, current_setting('ara.chg'));
select teste.como(:'del');
select teste.ok('ARA05b a delegada não vê a mudança pela RLS, mas lê pela função',
  (select count(*) from public.tarefas where titulo = 'ARA CHG') = 0
  and public.ler_aprovacao_para_decidir(teste.ara_n('chg')) is not null);

-- ---------------------------------------------------------------------
-- ARA06: a página de 25 (RF-RA03)
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
begin;
select pg_temp.ara_apr('pg', pg_temp.ara_pedido('pg' || n, :'sol', :'ben'), :'outro', 1, 'todos', n)
  from generate_series(1, 26) n;
commit;
set role authenticated;
select teste.como(:'outro');
select set_config('ara.pagina', public.listar_minhas_aprovacoes('pendentes')::text, false);
select teste.ok('ARA06a a página traz 25 e o cursor do último',
  jsonb_array_length(current_setting('ara.pagina')::jsonb -> 'itens') = 25
  and current_setting('ara.pagina')::jsonb ->> 'proximo' = current_setting('ara.pagina')::jsonb -> 'itens' -> 24 ->> 'numero'
  and current_setting('ara.pagina')::jsonb -> 'contagem' ->> 'pendentes' = '26');
select teste.ok('ARA06b a página seguinte traz a que falta, sem cursor',
  jsonb_array_length(public.listar_minhas_aprovacoes('pendentes', current_setting('ara.pagina')::jsonb ->> 'proximo') -> 'itens') = 1
  and public.listar_minhas_aprovacoes('pendentes', current_setting('ara.pagina')::jsonb ->> 'proximo') ->> 'proximo' is null);

-- ---------------------------------------------------------------------
-- ARA16: o lote de demonstração
-- ---------------------------------------------------------------------
select teste.ok('ARA16a o perfil do lote não lê nem lista APR de registro fora do lote',
  teste.ara_ler(:'demo', 'lote_fora') is null
  and not (teste.ara_n('lote_fora') = any (teste.ara_lista(:'demo', 'pendentes'))));
select teste.ok('ARA16b e lê a do próprio lote', teste.ara_ler(:'demo', 'lote_dentro') is not null);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- ARA15: duas decisões ao mesmo tempo (nível qualquer um)
-- ---------------------------------------------------------------------
select set_config('ara.conexao', format('dbname=%s user=postgres host=%s port=%s', current_database(),
  split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port')), false);
select dblink_connect(c, current_setting('ara.conexao')) from unnest(array['ara_c1', 'ara_c2', 'ara_c3']) c;
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['ara_c1', 'ara_c2', 'ara_c3']) c;
select set_config('ara.pid_' || c, (select pid::text from dblink(c, 'select pg_backend_pid()') as t (pid int)), false)
  from unnest(array['ara_c1', 'ara_c2']) c;
do $d$
begin
  perform dblink_exec(c, format('do $x$ begin perform teste.como(%L); end $x$', u))
     from (values ('ara_c1', 'c2900000-0000-0000-0000-000000000002'),
                  ('ara_c2', 'c2900000-0000-0000-0000-000000000003')) x (c, u);
  perform dblink_exec(c, 'set role authenticated') from unnest(array['ara_c1', 'ara_c2']) c;
end $d$;
-- A terceira segura o RITM até as duas decisões estarem esperando.
select dblink_exec('ara_c3', 'begin');
select * from dblink('ara_c3', format('select id from public.tarefas where id = %s for update',
  current_setting('ara.conc'))) as t (id bigint) \gset ara_trava_
select dblink_send_query('ara_c1', format('select teste.estado(%L)',
  format('select public.decidir_aprovacao(%s, ''aprovada'', ''ARA de acordo'')', current_setting('ara.a_conc1'))));
select dblink_send_query('ara_c2', format('select teste.estado(%L)',
  format('select public.decidir_aprovacao(%s, ''aprovada'', ''ARA de acordo'')', current_setting('ara.a_conc2'))));
do $d$
declare
  v_ate timestamptz := clock_timestamp() + interval '6 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    exit when (select count(*) from pg_stat_activity a
                where a.pid in (current_setting('ara.pid_ara_c1')::int, current_setting('ara.pid_ara_c2')::int)
                  and a.wait_event_type = 'Lock') = 2;
    if clock_timestamp() > v_ate then
      raise exception 'as duas decisões não chegaram a esperar';
    end if;
    perform pg_sleep(0.01);
  end loop;
end $d$;
select dblink_exec('ara_c3', 'commit');
create temporary table ara_r (r text);
insert into ara_r select t.r from dblink_get_result('ara_c1', false) as t (r text);
insert into ara_r select t.r from dblink_get_result('ara_c2', false) as t (r text);
select teste.ok('ARA15 uma decisão grava e a outra recebe P0002, sem deadlock',
  (select array_agg(r order by r) from ara_r) = array['P0002', 'ok'],
  (select string_agg(r, ',' order by r) from ara_r));
select dblink_disconnect(c) from unnest(array['ara_c1', 'ara_c2', 'ara_c3']) c;

-- ---------------------------------------------------------------------
-- ARA07: a leitura do RITM no console (spec 0028, entrega B)
--   R1 (grupo "ARA atende"): SCTASK 1 do grupo "ARA tarefa", SCTASK 2
--   pendente; R2 (grupo "ARA outro") com uma SCTASK de "ARA atende"; R3
--   (grupo "ARA outro"), que quem atende R1 não vê; R4 (grupo "ARA atende").
--   O atendente de outro grupo (ag3) é o caso que a Prova 215 espera.
-- ---------------------------------------------------------------------
\set ag2 'c2900000-0000-0000-0000-000000000012'
\set ag3 'c2900000-0000-0000-0000-000000000013'
reset role;
select set_config('request.jwt.claims', '', false);
insert into auth.users (id, email)
select u::uuid, teste.em('ara' || right(u, 2)) from unnest(array[:'ag2', :'ag3']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa ARA ' || right(u, 2), teste.em('ara' || right(u, 2)) from unnest(array[:'ag2', :'ag3']) u;
insert into public.papeis_usuario (usuario_id, papel) values (:'ag2', 'agente'), (:'ag3', 'agente'), (:'demo', 'agente');
insert into public.grupos (nome, finalidade, ativo)
values ('ARA tarefa', 'atendimento', true), ('ARA outro', 'atendimento', true), ('ARA terceiro', 'atendimento', true);
insert into public.membros_grupo (grupo_id, usuario_id)
select id, :'ag2' from public.grupos where nome = 'ARA tarefa';
insert into public.membros_grupo (grupo_id, usuario_id)
select id, u::uuid from public.grupos, unnest(array[:'ag3']) u where nome = 'ARA outro';
insert into public.membros_grupo (grupo_id, usuario_id)
select id, :'demo' from public.grupos where nome = 'ARA atende';

create function pg_temp.ara_grupo(p_nome text) returns bigint language sql as $$
  select id from public.grupos where nome = 'ARA ' || p_nome
$$;
create function pg_temp.ara_req(p_nome text, p_sol uuid) returns bigint language plpgsql as $$
declare
  v bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, solicitante_id)
  values ('requisicao', 'aberta', 'ARA REQ ' || p_nome, p_sol) returning id into v;
  insert into public.requisicoes (id) values (v);
  return v;
end;
$$;
create function pg_temp.ara_item(p_nome text, p_req bigint, p_grupo text, p_sol uuid) returns bigint
language plpgsql as $$
declare
  v bigint;
begin
  insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, grupo_atribuido_id)
  values ('item_requisicao', p_req, 'aberto', 'ARA ITEM ' || p_nome, p_sol, pg_temp.ara_grupo(p_grupo))
  returning id into v;
  insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id, respostas, fluxo)
  values (v, current_setting('ara.item')::bigint, current_setting('ara.versao')::bigint, p_sol,
          '{"modulo":"Fiscal"}'::jsonb, '{"niveis":[]}'::jsonb);
  perform set_config('ara.i_' || p_nome, v::text, false);
  return v;
end;
$$;
create function pg_temp.ara_sctask(p_nome text, p_ritm bigint, p_grupo text, p_estado text, p_ordem int)
returns void language plpgsql as $$
declare
  v bigint;
begin
  insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
  values ('tarefa_catalogo', p_ritm, p_estado, 'ARA ETAPA ' || p_nome, pg_temp.ara_grupo(p_grupo)) returning id into v;
  insert into public.tarefas_catalogo (id, ordem) values (v, p_ordem);
end;
$$;
create function pg_temp.ara_num(p_nome text) returns text language sql as $$
  select numero from public.tarefas where id = current_setting('ara.i_' || p_nome)::bigint
$$;

begin;
select set_config('ara.req_b', pg_temp.ara_req('b', :'sol')::text, false);
select pg_temp.ara_item(x.n, current_setting('ara.req_b')::bigint, x.g, :'sol')
  from (values ('r1', 'atende'), ('r2', 'outro'), ('r3', 'outro'), ('r4', 'atende')) x (n, g);
select pg_temp.ara_sctask('s1', current_setting('ara.i_r1')::bigint, 'tarefa', 'aberta', 1);
select pg_temp.ara_sctask('s2', current_setting('ara.i_r1')::bigint, 'terceiro', 'pendente', 2);
select pg_temp.ara_sctask('s3', current_setting('ara.i_r2')::bigint, 'atende', 'aberta', 1);
select set_config('ara.req_p', pg_temp.ara_req('p', :'ag3')::text, false);
select pg_temp.ara_item('proprio', current_setting('ara.req_p')::bigint, 'atende', :'ag3');
select set_config('ara.req_f', pg_temp.ara_req('f', :'sol')::text, false);
select pg_temp.ara_item('fim', current_setting('ara.req_f')::bigint, 'atende', :'sol');
commit;
set session_replication_role = replica;
update public.tarefas set estado = 'cancelado' where id = current_setting('ara.i_fim')::bigint;
set session_replication_role = origin;
select pg_temp.ara_apr('b', current_setting('ara.i_r1')::bigint, :'t1');

select set_config('ara.num_' || n, pg_temp.ara_num(n), false)
  from unnest(array['r1', 'r2', 'r3', 'r4', 'proprio', 'fim']) n;
create function teste.ara_ritm(p_uid text, p_nome text, p_aal text default 'aal1') returns jsonb
language plpgsql as $$
begin
  perform teste.como(p_uid, p_aal);
  return public.ler_ritm_do_atendimento(current_setting('ara.num_' || p_nome));
end;
$$;
grant execute on function teste.ara_ritm(text, text, text) to public;

set role authenticated;
select set_config('ara.r1', coalesce(teste.ara_ritm(:'ag', 'r1')::text, 'null'), false);
select set_config('ara.r1b', coalesce(teste.ara_ritm(:'ag2', 'r1')::text, 'null'), false);
select teste.ok('ARA07a a forma fixa, sem o estado da REQ',
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('ara.r1')::jsonb) k)
    = array['aprovacoes','beneficiario','id','item','itens_irmaos','numero','pode','requisicao','respostas',
            'solicitante','tarefas','versao']
  and (select array_agg(k order by k) from jsonb_object_keys(current_setting('ara.r1')::jsonb -> 'requisicao') k)
    = array['criado_em','numero'], current_setting('ara.r1'));
select teste.ok('ARA07b quem atende o RITM lê as tarefas inteiras, o irmão visível e nunca o invisível',
  (current_setting('ara.r1')::jsonb -> 'tarefas' -> 0 ->> 'completa')::boolean
  and (current_setting('ara.r1')::jsonb -> 'tarefas' -> 1 ->> 'completa')::boolean
  and current_setting('ara.r1')::jsonb -> 'tarefas' -> 1 ->> 'aguarda'
      = current_setting('ara.r1')::jsonb -> 'tarefas' -> 0 ->> 'numero'
  and (select array_agg(i ->> 'numero') from jsonb_array_elements(current_setting('ara.r1')::jsonb -> 'itens_irmaos') i)
      = array[current_setting('ara.num_r2'), current_setting('ara.num_r4')]
  and current_setting('ara.r1') not like '%' || current_setting('ara.num_r3') || '%',
  current_setting('ara.r1'));
select teste.ok('ARA07c quem só tem a SCTASK: a irmã no resumo, sem irmãos do pedido e sem atender',
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('ara.r1b')::jsonb -> 'tarefas' -> 1) k)
    = array['aguarda','completa','estado','etapa','grupo_nome','numero','titulo']
  and (current_setting('ara.r1b')::jsonb -> 'tarefas' -> 0 ->> 'completa')::boolean
  and current_setting('ara.r1b')::jsonb -> 'itens_irmaos' = '[]'::jsonb
  and current_setting('ara.r1b')::jsonb -> 'pode'
      = '{"atender": false, "assumir": false, "concluir": false, "cancelar": false, "nota": true}'::jsonb,
  current_setting('ara.r1b'));
select teste.ok('ARA07d o atendente de outro grupo recebe nulo', teste.ara_ritm(:'ag3', 'r1') is null);
select teste.ok('ARA07e quem só pediu, mesmo com papel de atendimento, recebe nulo',
  teste.ara_ritm(:'ag3', 'proprio') is null and teste.ara_ritm(:'sol', 'r1') is null);
select teste.ok('ARA07f o perfil do lote recebe nulo fora do lote', teste.ara_ritm(:'demo', 'r1') is null);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['solicitante', 'agente'];
set role authenticated;
select teste.como(:'ag');
select teste.erro('ARA07g leitura do RITM: 42501 em aal1',
  format('select public.ler_ritm_do_atendimento(%L)', current_setting('ara.num_r1')), '42501');

-- ---------------------------------------------------------------------
-- ARA08: quem cancela o pedido (ataques desfeitos)
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('ara.motivo', (select min(id)::text from public.motivos_cancelamento
  where tipo = 'item_requisicao' and ativo and uso in ('agente', 'ambos') and not exige_texto), false);
create function teste.ara_itens(p_nomes text[]) returns jsonb language sql security definer as $$
  select jsonb_agg(jsonb_build_object('numero', t.numero, 'versao', t.versao))
    from unnest(p_nomes) n join public.tarefas t on t.id = current_setting('ara.i_' || n)::bigint
$$;
create function teste.ara_cancelar(p_nome text, p_itens jsonb, p_resposta text default 'ARA resposta ao solicitante')
returns text language sql as $$
  select format('select public.cancelar_pedido_pelo_agente(%L, %L::jsonb, %s, %L)',
    current_setting('ara.num_' || p_nome), p_itens, current_setting('ara.motivo'), p_resposta)
$$;
create function teste.ara_fazer(p_nome text, p_nomes text[]) returns jsonb language plpgsql as $$
begin
  return public.cancelar_pedido_pelo_agente(current_setting('ara.num_' || p_nome), teste.ara_itens(p_nomes),
    current_setting('ara.motivo')::bigint, 'ARA resposta ao solicitante');
exception when others then
  return jsonb_build_object('erro', sqlstate);
end;
$$;
grant execute on function teste.ara_itens(text[]), teste.ara_cancelar(text, jsonb, text),
  teste.ara_fazer(text, text[]) to public;
set role authenticated;
select teste.como(:'ag');
select teste.erro('ARA08a prévia: 42501 em aal1',
  format('select public.previa_do_cancelamento_pelo_agente(%L)', current_setting('ara.num_r1')), '42501');
select teste.ok('ARA08b cancelamento: 42501 em aal1',
  teste.ataque('perform ' || substr(teste.ara_cancelar('r1', teste.ara_itens(array['r1', 'r4'])), 8)) = '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = current_setting('ara.mfa_antes')::text[];
set role authenticated;
select teste.como(:'ag');
select set_config('ara.previa', coalesce(public.previa_do_cancelamento_pelo_agente(current_setting('ara.num_r1'))::text, 'null'), false);
select teste.ok('ARA08c a prévia traz só os itens atendidos e não terminais, com número, estado, pessoa e versão',
  (select array_agg(i ->> 'numero') from jsonb_array_elements(current_setting('ara.previa')::jsonb -> 'itens') i)
    = array[current_setting('ara.num_r1'), current_setting('ara.num_r4')]
  and (select array_agg(k order by k) from jsonb_object_keys(current_setting('ara.previa')::jsonb -> 'itens' -> 0) k)
    = array['beneficiario','estado','numero','versao'], current_setting('ara.previa'));
select teste.ok('ARA08d item visível mas não atendido no conjunto: 40001',
  teste.ataque('perform ' || substr(teste.ara_cancelar('r1', teste.ara_itens(array['r1', 'r2', 'r4'])), 8)) = '40001');
select teste.como(:'ag2');
select set_config('ara.p2', (public.previa_do_cancelamento_pelo_agente(current_setting('ara.num_r1')) is null)::text, false);
select set_config('ara.c2', teste.ataque('perform ' || substr(teste.ara_cancelar('r1', teste.ara_itens(array['r1', 'r4'])), 8)), false);
select teste.como(:'ag3');
select set_config('ara.p3', (public.previa_do_cancelamento_pelo_agente(current_setting('ara.num_r1')) is null)::text, false);
select set_config('ara.c3', teste.ataque('perform ' || substr(teste.ara_cancelar('r1', teste.ara_itens(array['r1', 'r4'])), 8)), false);
select teste.ok('ARA08e quem só tem a SCTASK ou é de outro grupo: nulo na prévia e P0002 no cancelamento',
  current_setting('ara.p2')::boolean and current_setting('ara.p3')::boolean
  and current_setting('ara.c2') = 'P0002' and current_setting('ara.c3') = 'P0002',
  concat_ws(' ', current_setting('ara.p2'), current_setting('ara.c2'), current_setting('ara.p3'), current_setting('ara.c3')));
select teste.como(:'ag');
select teste.ok('ARA08f conjunto recalculado vazio: P0002',
  teste.ataque('perform ' || substr(teste.ara_cancelar('fim', teste.ara_itens(array['fim'])), 8)) = 'P0002');
select teste.ok('ARA08g lista vazia: 22023',
  teste.ataque('perform ' || substr(teste.ara_cancelar('r1', '[]'::jsonb), 8)) = '22023');

-- ---------------------------------------------------------------------
-- ARA09: o conjunto informado precisa ser igual ao recalculado
-- ---------------------------------------------------------------------
select teste.ok('ARA09a faltando um item: 40001',
  teste.ataque('perform ' || substr(teste.ara_cancelar('r1', teste.ara_itens(array['r1'])), 8)) = '40001');
select teste.ok('ARA09b com versão velha: 40001',
  teste.ataque('perform ' || substr(teste.ara_cancelar('r1',
    jsonb_set(teste.ara_itens(array['r1', 'r4']), '{0,versao}', '99')), 8)) = '40001');

-- ---------------------------------------------------------------------
-- ARA10: o cancelamento
-- ---------------------------------------------------------------------
select teste.ok('ARA10a resposta curta: 22023',
  teste.ataque('perform ' || substr(teste.ara_cancelar('r1', teste.ara_itens(array['r1', 'r4']), 'curta'), 8)) = '22023');
-- A função engole a recusa: sob sabotagem o arquivo precisa ir até o fim.
select set_config('ara.cancelado', teste.ara_fazer('r1', array['r1', 'r4'])::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ARA10b volta só o número do pedido e dos cancelados',
  (select array_agg(k order by k) from jsonb_object_keys(current_setting('ara.cancelado')::jsonb) k)
    = array['cancelados','requisicao']
  and current_setting('ara.cancelado')::jsonb -> 'cancelados'
    = to_jsonb(array[current_setting('ara.num_r1'), current_setting('ara.num_r4')]), current_setting('ara.cancelado'));
select teste.ok('ARA10c os itens, as tarefas abertas e a aprovação pendente ficam cancelados; os outros não',
  (select count(*) from public.tarefas where estado = 'cancelado'
     and id in (current_setting('ara.i_r1')::bigint, current_setting('ara.i_r4')::bigint)) = 2
  and (select count(*) from public.tarefas where pai_id = current_setting('ara.i_r1')::bigint
         and estado = 'cancelada') = 2
  and (select estado from public.aprovacoes where id = current_setting('ara.a_b')::bigint) = 'cancelada'
  and (select count(*) from public.tarefas where estado = 'aberto'
         and id in (current_setting('ara.i_r2')::bigint, current_setting('ara.i_r3')::bigint)) = 2);
select teste.ok('ARA10d a resposta vira nota pública de quem cancelou em cada cancelado',
  (select count(*) from public.notas_publicas where corpo = 'ARA resposta ao solicitante' and autor_id = :'ag'
     and tarefa_id in (current_setting('ara.i_r1')::bigint, current_setting('ara.i_r4')::bigint)) = 2);
select teste.ok('ARA10e os outros itens do pedido ganham a nota de texto fixo uma vez',
  (select array_agg(tarefa_id order by tarefa_id) from public.notas_publicas
    where corpo = 'Pedido de cancelamento registrado pela equipe de atendimento.' and autor_id = :'ag')
  = array[current_setting('ara.i_r2')::bigint, current_setting('ara.i_r3')::bigint]);

-- ---------------------------------------------------------------------
-- ARA11: o repasse de registro sensível pula a delegação (PEND-555)
-- ---------------------------------------------------------------------
\set rt 'c2900000-0000-0000-0000-00000000000b'
\set rd 'c2900000-0000-0000-0000-00000000000c'
\set rg 'c2900000-0000-0000-0000-00000000000d'
insert into auth.users (id, email)
select u::uuid, teste.em('ara' || right(u, 2)) from unnest(array[:'rt', :'rd', :'rg']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa ARA ' || right(u, 2), teste.em('ara' || right(u, 2)) from unnest(array[:'rt', :'rd', :'rg']) u;
update public.perfis set gestor_id = :'rg' where id = :'rt';
begin;
select set_config('ara.' || x.k, pg_temp.ara_pedido(x.k, :'sol', :'ben', x.s)::text, false)
  from (values ('rep_sens', true), ('rep_com', false)) x (k, s);
commit;
select pg_temp.ara_apr('rep_sens', current_setting('ara.rep_sens')::bigint, :'rt');
select pg_temp.ara_apr('rep_com', current_setting('ara.rep_com')::bigint, :'rt');
insert into public.delegacoes (delegante_id, delegado_id, inicio_em, fim_em, escopo)
values (:'rt', :'rd', now() - interval '1 day', now() + interval '1 day', 'aprovacoes');
select set_config('ara.repasse', privado.repassar_aprovacoes(:'rt')::text, false);
select teste.ok('ARA11a o repasse do sensível vai ao gestor, nunca à delegada',
  (select array_agg(aprovador_id::text) from public.aprovacoes
    where tarefa_id = current_setting('ara.rep_sens')::bigint and estado = 'pendente') = array[:'rg']);
select teste.ok('ARA11b controle: o repasse do comum vai à delegada',
  (select array_agg(aprovador_id::text) from public.aprovacoes
    where tarefa_id = current_setting('ara.rep_com')::bigint and estado = 'pendente') = array[:'rd']);
select teste.ok('ARA11c o resumo do repasse tem as duas chaves de sempre',
  current_setting('ara.repasse')::jsonb = '{"aprovacoes_repassadas": 2, "aprovacoes_sem_substituto": 0}'::jsonb,
  current_setting('ara.repasse'));
select set_config('ara.n_rep_novo', coalesce((select numero from public.aprovacoes
  where tarefa_id = current_setting('ara.rep_sens')::bigint and estado = 'pendente'), ''), false);
set role authenticated;
select teste.ok('ARA11d a delegada não lê a aprovação sensível repassada',
  teste.ara_ler(:'rd', 'rep_novo') is null);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- ARA17: a conta desativada com token ainda válido (R0231-06, PEND-444)
-- ---------------------------------------------------------------------
update public.perfis set ativo = false where id in (:'t1', :'ag');
set role authenticated;
select teste.como(:'t1');
select teste.erro('ARA17a contar: 42501 com a conta desativada', 'select public.contar_minhas_aprovacoes()', '42501');
-- A aba inválida separa a guarda desta função da guarda da contagem que ela chama.
select teste.erro('ARA17b listar: 42501 antes de olhar a aba', 'select public.listar_minhas_aprovacoes(''todas'')', '42501');
select teste.erro('ARA17c ler: 42501 com a conta desativada',
  format('select public.ler_aprovacao_para_decidir(%L)', teste.ara_n('main')), '42501');
select teste.erro('ARA17d delegação: 42501 com a conta desativada', 'select public.ler_minha_delegacao()', '42501');
select teste.ok('ARA17e decidir: 42501 com a conta desativada (desfeito)',
  teste.ataque(format('perform public.decidir_aprovacao(%s, ''aprovada'', ''ARA de acordo'')', current_setting('ara.a_main'))) = '42501');
select teste.erro('ARA17f minhas_aprovacoes: 42501 com a conta desativada', 'select public.minhas_aprovacoes()', '42501');
select teste.como(:'ag');
select teste.erro('ARA17g leitura do RITM: 42501 com a conta desativada',
  format('select public.ler_ritm_do_atendimento(%L)', current_setting('ara.num_r2')), '42501');
select teste.erro('ARA17h prévia do cancelamento: 42501 com a conta desativada',
  format('select public.previa_do_cancelamento_pelo_agente(%L)', current_setting('ara.num_r2')), '42501');
select teste.erro('ARA17i cancelamento: 42501 com a conta desativada',
  format('select public.cancelar_pedido_pelo_agente(%L, ''[]''::jsonb, 1, ''ARA resposta ao solicitante'')', current_setting('ara.num_r2')), '42501');
reset role;
select set_config('request.jwt.claims', '', false);
update public.perfis set ativo = true where id in (:'t1', :'ag');

-- ---------------------------------------------------------------------
-- ARA18 e ARA19: o alcance do cursor, da aba "Decididas" e de
-- minhas_aprovacoes (R0231-06)
-- ---------------------------------------------------------------------
select pg_temp.ara_apr('lote_decidida', current_setting('ara.t3')::bigint, :'demo', 1, 'todos', 3);
set session_replication_role = replica;
update public.aprovacoes set estado = 'aprovada', decidido_em = now(), canal_decisao = 'app'
 where id = current_setting('ara.a_lote_decidida')::bigint;
set session_replication_role = origin;
set role authenticated;
select teste.como(:'outro');
select teste.erro('ARA18a o cursor de APR alheia é 22023, como o que não existe',
  format('select public.listar_minhas_aprovacoes(''pendentes'', %L)', teste.ara_n('main')), '22023');
select teste.ok('ARA18b o perfil do lote não lista decisão sobre registro fora do lote',
  not (teste.ara_n('lote_decidida') = any (teste.ara_lista(:'demo', 'decididas'))));
select teste.como(:'t1');
select teste.ok('ARA19 minhas_aprovacoes não traz a de registro em que o titular está envolvido',
  not public.minhas_aprovacoes() @> jsonb_build_array(jsonb_build_object('numero', teste.ara_n('env'))));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- ARA20 e ARA21: decidir e cancelar o último item ao mesmo tempo (R0231-07).
-- A terceira conexão segura uma linha até as outras duas estarem esperando.
-- ---------------------------------------------------------------------
begin;
select set_config('ara.' || x.k, pg_temp.ara_pedido(x.k, :'sol', :'ben')::text, false)
  from (values ('dl_app'), ('dl_chat')) x (k);
commit;
select pg_temp.ara_apr('dl_app', current_setting('ara.dl_app')::bigint, :'t1');
select pg_temp.ara_apr('dl_chat', current_setting('ara.dl_chat')::bigint, :'t1');
select set_config('ara.motivo_sol', (select min(id)::text from public.motivos_cancelamento
  where ativo and tipo = 'item_requisicao' and uso in ('solicitante', 'ambos') and not exige_texto), false);
select dblink_connect(c, current_setting('ara.conexao')) from unnest(array['ara_c1', 'ara_c2', 'ara_c3']) c;
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['ara_c1', 'ara_c2', 'ara_c3']) c;
select set_config('ara.pid_' || c, (select pid::text from dblink(c, 'select pg_backend_pid()') as t (pid int)), false)
  from unnest(array['ara_c1', 'ara_c2']) c;
do $d$
begin
  perform dblink_exec('ara_c1', 'do $x$ begin perform teste.como(''c2900000-0000-0000-0000-000000000005''); end $x$');
  perform dblink_exec('ara_c1', 'set role authenticated');
  perform dblink_exec('ara_c2', 'do $x$ begin perform teste.como(''c2900000-0000-0000-0000-000000000001''); end $x$');
  perform dblink_exec('ara_c2', 'set role authenticated');
end $d$;
create function pg_temp.ara_esperando(p_quantas int) returns void language plpgsql as $$
declare
  v_ate timestamptz := clock_timestamp() + interval '6 seconds';
begin
  loop
    perform pg_stat_clear_snapshot();
    exit when (select count(*) from pg_stat_activity a
                where a.pid in (current_setting('ara.pid_ara_c1')::int, current_setting('ara.pid_ara_c2')::int)
                  and a.wait_event_type = 'Lock') >= p_quantas;
    if clock_timestamp() > v_ate then
      raise exception 'as conexões não chegaram a esperar';
    end if;
    perform pg_sleep(0.01);
  end loop;
end $$;
create function pg_temp.ara_cancelar_item(p_nome text) returns text language sql as $$
  select format('select teste.estado(%L)', format('select public.cancelar_meu_item(%s, %s, %s)',
    t.id, t.versao, current_setting('ara.motivo_sol')))
    from public.tarefas t where t.id = current_setting('ara.' || p_nome)::bigint
$$;

select dblink_exec('ara_c3', 'begin');
select * from dblink('ara_c3', format('select id from public.aprovacoes where id = %s for update',
  current_setting('ara.a_dl_app'))) as t (id bigint) \gset ara_trava_app_
select dblink_send_query('ara_c1', pg_temp.ara_cancelar_item('dl_app'));
select pg_temp.ara_esperando(1);
select dblink_send_query('ara_c2', format('select teste.estado(%L)',
  format('select public.decidir_aprovacao(%s, ''aprovada'', ''ARA de acordo'')', current_setting('ara.a_dl_app'))));
select pg_temp.ara_esperando(2);
select dblink_exec('ara_c3', 'commit');
truncate ara_r;
insert into ara_r select 'cancelar:' || t.r from dblink_get_result('ara_c1', false) as t (r text);
insert into ara_r select 'decidir:' || t.r from dblink_get_result('ara_c2', false) as t (r text);
select teste.ok('ARA20 cancelar e decidir o último item: o cancelamento grava e a decisão recebe P0002, sem deadlock',
  (select array_agg(r order by r) from ara_r) = array['cancelar:ok', 'decidir:P0002'],
  (select string_agg(r, ',' order by r) from ara_r));
select t.r from dblink_get_result('ara_c1', false) as t (r text);
select t.r from dblink_get_result('ara_c2', false) as t (r text);

-- O chat: a segunda conexão vira o papel de integração, numa transação.
select dblink_exec('ara_c2', 'reset role');
select dblink_exec('ara_c2', 'begin');
do $d$
begin
  perform dblink_exec('ara_c2', format('do $x$ begin perform teste.origem(%L, ''segredo-ara''); end $x$', current_setting('ara.origem')));
  perform dblink_exec('ara_c2', 'set local role feedsm_integracao');
end $d$;
select dblink_exec('ara_c3', 'begin');
select * from dblink('ara_c3', format('select id from public.tarefas where id = %s for update',
  current_setting('ara.dl_chat'))) as t (id bigint) \gset ara_trava_chat_
select dblink_send_query('ara_c1', pg_temp.ara_cancelar_item('dl_chat'));
select pg_temp.ara_esperando(1);
select dblink_send_query('ara_c2', format('select teste.estado(%L)',
  format('select public.decidir_aprovacao_pelo_chat(%s, ''T0ARA0001'', ''U0ARATITULAR'', ''aprovada'')', current_setting('ara.a_dl_chat'))));
select pg_temp.ara_esperando(2);
select dblink_exec('ara_c3', 'commit');
truncate ara_r;
insert into ara_r select 'cancelar:' || t.r from dblink_get_result('ara_c1', false) as t (r text);
insert into ara_r select 'chat:' || t.r from dblink_get_result('ara_c2', false) as t (r text);
select teste.ok('ARA21 cancelar e decidir pelo chat ao mesmo tempo, sem deadlock, e o cancelamento vale',
  (select array_agg(r order by r) from ara_r) = array['cancelar:ok', 'chat:ok']
  and (select estado from public.aprovacoes where id = current_setting('ara.a_dl_chat')::bigint) = 'cancelada',
  (select string_agg(r, ',' order by r) from ara_r));
select t.r from dblink_get_result('ara_c2', false) as t (r text);
select dblink_exec('ara_c2', 'commit');
select dblink_disconnect(c) from unnest(array['ara_c1', 'ara_c2', 'ara_c3']) c;

-- ---------------------------------------------------------------------
-- ARA23 (PEND-556): cancelar ou concluir um RITM pelo console trava o pedido
-- antes do item, na ordem de decidir_aprovacao. A terceira conexão segura o
-- pedido; a primeira (atendente) chama a função e fica esperando. Com a ordem
-- certa ela espera o pedido sem ter travado o item, e a sessão principal
-- consegue travar o item sem esperar; na ordem antiga o item já estaria
-- travado (55P03).
-- ---------------------------------------------------------------------
begin;
select set_config('ara.req_23c', pg_temp.ara_req('23c', :'sol')::text, false);
select pg_temp.ara_item('23c', current_setting('ara.req_23c')::bigint, 'atende', :'sol');
select set_config('ara.req_23m', pg_temp.ara_req('23m', :'sol')::text, false);
select pg_temp.ara_item('23m', current_setting('ara.req_23m')::bigint, 'atende', :'sol');
commit;
select dblink_connect(c, current_setting('ara.conexao')) from unnest(array['ara_c1', 'ara_c3']) c;
select dblink_exec(c, 'set lock_timeout = ''10s''') from unnest(array['ara_c1', 'ara_c3']) c;
select set_config('ara.pid_' || c, (select pid::text from dblink(c, 'select pg_backend_pid()') as t (pid int)), false)
  from unnest(array['ara_c1', 'ara_c3']) c;
select dblink_exec('ara_c1', format('do $x$ begin perform teste.como(%L); end $x$', :'ag'));
select dblink_exec('ara_c1', 'set role authenticated');
create function pg_temp.ara23(p_nome text, p_chamada text) returns text language plpgsql as $$
declare
  v_item bigint := current_setting('ara.i_' || p_nome)::bigint;
  v_ate timestamptz := clock_timestamp() + interval '6 seconds';
  v_livre text;
  v_bloqueio boolean;
  v_r text;
begin
  perform dblink_exec('ara_c3', 'begin');
  perform * from dblink('ara_c3', format('select id from public.tarefas where id = %s for no key update',
    current_setting('ara.req_' || p_nome))) as t (id bigint);
  perform dblink_send_query('ara_c1', format('select teste.estado(%L)', format(p_chamada, v_item,
    (select versao from public.tarefas where id = v_item))));
  loop
    perform pg_stat_clear_snapshot();
    exit when current_setting('ara.pid_ara_c3')::int = any (pg_blocking_pids(current_setting('ara.pid_ara_c1')::int));
    if clock_timestamp() > v_ate then
      raise exception 'a conexão do atendente não chegou a esperar o pedido';
    end if;
    perform pg_sleep(0.01);
  end loop;
  v_livre := teste.estado(format('do $x$ begin perform 1 from public.tarefas where id = %s for update nowait; '
    || 'raise exception using errcode = ''P0001''; end $x$', v_item));
  perform dblink_exec('ara_c3', 'commit');
  select t.r into v_r from dblink_get_result('ara_c1', false) as t (r text);
  perform * from dblink_get_result('ara_c1', false) as t (r text);
  return v_livre || ':' || coalesce(v_r, 'sem resposta') || ':'
    || (select estado from public.tarefas where id = current_setting('ara.req_' || p_nome)::bigint);
end $$;
select set_config('ara.r23c', pg_temp.ara23('23c',
  'select public.cancelar_registro(%s, %s, ' || current_setting('ara.motivo') || ')'), false);
select teste.ok('ARA23a cancelar o último RITM espera o pedido antes de travar o item',
  current_setting('ara.r23c') = 'P0001:ok:cancelada', current_setting('ara.r23c'));
select set_config('ara.r23m', pg_temp.ara23('23m',
  'select public.mudar_estado_registro(%s, %s, ''concluido'')'), false);
select teste.ok('ARA23b concluir o último RITM espera o pedido antes de travar o item',
  current_setting('ara.r23m') = 'P0001:ok:concluida', current_setting('ara.r23m'));
select dblink_disconnect(c) from unnest(array['ara_c1', 'ara_c3']) c;

-- ---------------------------------------------------------------------
-- ARA24 (PEND-513): as notas da aprovação com o formato, pela leitura nova.
-- Mesmas notas da leitura antiga, mais o formato; nula para quem não lê a
-- aprovação; 42501 sem o segundo fator; nota oculta fica de fora.
-- ---------------------------------------------------------------------
insert into public.notas_publicas (tarefa_id, autor_id, corpo, formato)
values (current_setting('ara.main')::bigint, :'sol', 'ARA24 **combinado**', 'markdown_nota');
insert into public.notas_publicas (tarefa_id, autor_id, corpo, oculta_em)
values (current_setting('ara.main')::bigint, :'sol', 'ARA24 oculta', now());
update public.instalacao set mfa_obrigatorio_papeis = array['solicitante', 'agente'];
set role authenticated;
select teste.como(:'t1', 'aal2');
select set_config('ara.n24_nova', public.ler_notas_da_aprovacao(current_setting('ara.n_main'))::text, false);
select set_config('ara.n24_antiga', (public.ler_aprovacao_para_decidir(current_setting('ara.n_main')) -> 'notas')::text, false);
select teste.ok('ARA24a a leitura nova traz as notas da antiga com o formato, sem a oculta',
  current_setting('ara.n24_nova')::jsonb @> '[{"corpo": "ARA24 **combinado**", "formato": "markdown_nota"}]'
  and current_setting('ara.n24_nova') not like '%ARA24 oculta%'
  and (select jsonb_agg(n - 'formato') from jsonb_array_elements(current_setting('ara.n24_nova')::jsonb) n)
      = current_setting('ara.n24_antiga')::jsonb
  and jsonb_array_length(current_setting('ara.n24_antiga')::jsonb) > 0,
  current_setting('ara.n24_nova'));
select teste.como(:'outro', 'aal2');
select teste.ok('ARA24b quem não lê a aprovação recebe nulo',
  public.ler_notas_da_aprovacao(current_setting('ara.n_main')) is null
  and public.ler_notas_da_aprovacao('APR9999999') is null);
select teste.como(:'t1');
select teste.erro('ARA24c 42501 em aal1',
  format('select public.ler_notas_da_aprovacao(%L)', current_setting('ara.n_main')), '42501');
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('ara.mfa_antes')::text[];

-- ---------------------------------------------------------------------
-- ARA25 (PEND-553): a existência de aprovações para o cabeçalho do portal é
-- a mesma de `exists` sobre `privado.aprovacoes_da_pessoa`, para toda pessoa
-- ativa do ensaio, com casos dos dois lados (pendente, só decidida, nenhuma).
-- ---------------------------------------------------------------------
do $ara25$
declare
  p record; v_nova boolean; v_antiga boolean;
  n int := 0; dif int := 0; sim int := 0; nao int := 0; so_decidida int := 0;
begin
  for p in select x.id from public.perfis x where x.ativo and x.anonimizado_em is null loop
    perform teste.como(p.id::text, 'aal2');
    begin
      v_nova := public.tenho_aprovacoes();
    exception when others then
      continue;
    end;
    v_antiga := exists (select 1 from privado.aprovacoes_da_pessoa(p.id));
    n := n + 1;
    if v_nova is distinct from v_antiga then dif := dif + 1; end if;
    if v_antiga then sim := sim + 1; else nao := nao + 1; end if;
    if v_antiga and not exists (select 1 from privado.aprovacoes_da_pessoa(p.id) y where y.pendente) then
      so_decidida := so_decidida + 1;
    end if;
  end loop;
  perform set_config('request.jwt.claims', '', false);
  perform set_config('ara.a25', format('%s pessoas, %s diferentes, %s com, %s sem, %s só com decididas', n, dif, sim, nao, so_decidida), false);
  perform set_config('ara.a25_ok', (dif = 0 and sim > 0 and nao > 0 and so_decidida > 0)::text, false);
end
$ara25$;
select teste.ok('ARA25a a existência é a mesma da lista da central, para toda pessoa',
  current_setting('ara.a25_ok')::boolean, current_setting('ara.a25'));
update public.instalacao set mfa_obrigatorio_papeis = array['solicitante', 'agente'];
set role authenticated;
select teste.como(:'t1');
select teste.erro('ARA25b 42501 em aal1', 'select public.tenho_aprovacoes()', '42501');
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('ara.mfa_antes')::text[];

update public.instalacao set mfa_obrigatorio_papeis = current_setting('ara.mfa_antes')::text[];
update public.lotes_demo set estado = 'removido' where id = :'lote';
drop function teste.ara_lista(text, text);
drop function teste.ara_ler(text, text);
drop function teste.ara_n(text);
drop function teste.ara_ritm(text, text, text);
drop function teste.ara_itens(text[]);
drop function teste.ara_cancelar(text, jsonb, text);
drop function teste.ara_fazer(text, text[]);

-- =====================================================================
-- Spec 0028, entrega C: pedido em nome de outra pessoa (TELA-118).
--   ARA22: papel, segundo fator, busca de pessoas e teto (o ARA11 da spec;
--     o ARA11 deste arquivo já é o repasse da entrega B);
--   ARA12: paridade entre o pedido em nome e o que a própria pessoa consegue
--     por submeter_carrinho, e o que cada um vê;
--   ARA13: o que o pedido grava, avisa e recusa;
--   ARA14: quem abriu em nome não aprova nem reabre (D-7, E6).
-- Fixtures próprias (c2900000-...-0000000000b0 em diante).
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
\set ag2   'c2900000-0000-0000-0000-0000000000b1'
\set coord 'c2900000-0000-0000-0000-0000000000b2'
\set carla 'c2900000-0000-0000-0000-0000000000b3'
\set subst 'c2900000-0000-0000-0000-0000000000b4'
\set t2x   'c2900000-0000-0000-0000-0000000000b5'
\set benef 'c2900000-0000-0000-0000-0000000000b6'
\set gm    'c2900000-0000-0000-0000-0000000000b7'
\set inat  'c2900000-0000-0000-0000-0000000000b8'
\set anon  'c2900000-0000-0000-0000-0000000000b9'
\set dolote 'c2900000-0000-0000-0000-0000000000ba'
\set lotec 'c2900000-0000-0000-0000-0000000000f2'

select set_config('arc.mfa_antes', (select mfa_obrigatorio_papeis::text from public.instalacao limit 1), false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';
insert into public.lotes_demo (id, descricao, estado) values (:'lotec', 'Lote ARAC', 'carregando');
insert into auth.users (id, email)
select u::uuid, teste.em('arac' || right(u, 2))
  from unnest(array[:'ag2', :'coord', :'carla', :'subst', :'t2x', :'benef', :'gm', :'inat', :'anon', :'dolote']) u;
insert into public.perfis (id, nome, email, departamento)
select x.u::uuid, x.n, teste.em('arac' || right(x.u, 2)), 'Depto ARAC'
  from (values (:'ag2', 'Zarac Rafael'), (:'coord', 'Zarac Coordena'), (:'carla', 'Zarac Carla'),
               (:'subst', 'Zarac Substituta'), (:'t2x', 'Zarac Titular'), (:'benef', 'Zarac Benefício'),
               (:'gm', 'Zarac Mudanças'), (:'inat', 'Zarac Inativa'), (:'anon', 'Zarac Anônima'),
               (:'dolote', 'Zarac Do Lote')) x (u, n);
update public.perfis set ativo = false where id = :'inat';
update public.perfis set anonimizado_em = now() where id = :'anon';
update public.perfis set lote_demo_id = :'lotec' where id = :'dolote';
update public.perfis set gestor_id = :'ag2' where id in (:'carla', :'t2x');
insert into public.papeis_usuario (usuario_id, papel)
values (:'ag2', 'agente'), (:'coord', 'coordenador'), (:'gm', 'gestor_de_mudancas');
insert into public.grupos (nome, finalidade, ativo)
values ('ARAC publico', 'aprovacao', true), ('ARAC agentes', 'aprovacao', true),
       ('ARAC outros', 'aprovacao', true), ('ARAC execucao', 'atendimento', true);
create function pg_temp.arc_grupo(p_nome text) returns bigint language sql as
  $$ select id from public.grupos where nome = 'ARAC ' || p_nome $$;
insert into public.membros_grupo (grupo_id, usuario_id)
values (pg_temp.arc_grupo('publico'), :'carla'), (pg_temp.arc_grupo('publico'), :'benef'),
       (pg_temp.arc_grupo('publico'), :'coord'), (pg_temp.arc_grupo('agentes'), :'ag2'),
       (pg_temp.arc_grupo('execucao'), :'ag2');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
values (pg_temp.arc_grupo('execucao'), :'coord', true);

insert into public.portais (slug, nome) values ('arac-geral', 'ARAC Geral'), ('arac-restrito', 'ARAC Restrito');
insert into public.portais (slug, nome, lote_demo_id) values ('arac-lote', 'ARAC Lote', :'lotec');
select set_config('arc.p', (select id::text from public.portais where slug = 'arac-geral'), false),
       set_config('arc.q', (select id::text from public.portais where slug = 'arac-restrito'), false),
       set_config('arc.pl', (select id::text from public.portais where slug = 'arac-lote'), false);
insert into public.publico_portal (portal_id, grupo_id)
values (current_setting('arc.q')::bigint, pg_temp.arc_grupo('agentes'));

-- Um item por caso. ver e pedir são os grupos de cada lado.
create function pg_temp.arc_item(p_nome text, p_ver text, p_pedir text, p_publicado boolean default true,
                                 p_sensivel boolean default false, p_outra boolean default false,
                                 p_portal text default 'arc.p', p_lote uuid default null) returns void
language plpgsql as $$
declare
  v_id bigint;
  v_v bigint;
begin
  insert into public.itens_catalogo (nome, descricao_curta, publicado, sensivel, grupo_restrito_id, grupo_padrao_id,
                                     aceita_outra_pessoa, aprovador_substituto_id, lote_demo_id)
  values ('Zitem ' || p_nome, 'Zitem curto', p_publicado, p_sensivel,
          case when p_sensivel then pg_temp.arc_grupo('execucao') end, pg_temp.arc_grupo('execucao'), p_outra,
          'c2900000-0000-0000-0000-0000000000b4', p_lote)
  returning id into v_id;
  insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
  values (v_id, 1, '[{"nome_tecnico":"motivo","rotulo":"Motivo ARAC","tipo":"texto","obrigatoria":true}]'::jsonb)
  returning id into v_v;
  update public.itens_catalogo set versao_formulario_atual_id = v_v where id = v_id;
  insert into public.itens_catalogo_portais (item_catalogo_id, portal_id) values (v_id, current_setting(p_portal)::bigint);
  insert into public.acessos_item_catalogo (item_catalogo_id, grupo_id, pode_ver, pode_solicitar)
  select v_id, pg_temp.arc_grupo(g), g = any (string_to_array(coalesce(p_ver, ''), ',')),
         g = any (string_to_array(coalesce(p_pedir, ''), ','))
    from unnest(array['publico', 'agentes', 'outros']) g
   where g = any (string_to_array(coalesce(p_ver, '') || ',' || coalesce(p_pedir, ''), ','));
  perform set_config('arc.i_' || p_nome, v_id::text, false);
end $$;
select pg_temp.arc_item('livre', null, null);
select pg_temp.arc_item('dapessoa', 'publico', 'publico');
select pg_temp.arc_item('doagente', 'agentes', 'agentes');
select pg_temp.arc_item('sopede', 'publico,agentes', 'agentes');
select pg_temp.arc_item('sensivel', 'publico', 'publico', true, true);
select pg_temp.arc_item('restrito', null, null, true, false, false, 'arc.q');
select pg_temp.arc_item('rascunho', null, null, false);
select pg_temp.arc_item('direto', null, null, true, false, true);
select pg_temp.arc_item('ninguem', 'outros', 'outros');
select pg_temp.arc_item('dolote', null, null, true, false, false, 'arc.p', :'lotec');

-- "livre" passa por dois aprovadores: o gestor do solicitante (o agente) e
-- uma titular que delegou ao agente.
insert into public.niveis_aprovacao (item_catalogo_id, nivel, modo) values (current_setting('arc.i_livre')::bigint, 1, 'todos');
insert into public.regras_aprovacao (nivel_id, tipo_aprovador, pessoa_id)
select n.id, x.tipo, x.pessoa::uuid from public.niveis_aprovacao n,
  (values ('gestor_solicitante', null), ('pessoa_fixa', :'t2x')) x (tipo, pessoa)
 where n.item_catalogo_id = current_setting('arc.i_livre')::bigint;
insert into public.delegacoes (delegante_id, delegado_id, inicio_em, fim_em, escopo)
values (:'t2x', :'ag2', now() - interval '1 day', now() + interval '1 day', 'aprovacoes');

create function teste.arc_i(p_nome text) returns bigint language sql as
  $$ select current_setting('arc.i_' || p_nome)::bigint $$;
create function teste.arc_p(p_nome text default 'p') returns bigint language sql as
  $$ select current_setting('arc.' || p_nome)::bigint $$;
-- A chamada do pedido em nome, como texto (o agente já está nos claims).
create function teste.arc_sql(p_item text, p_sol text default 'c2900000-0000-0000-0000-0000000000b3',
                              p_benef text default null, p_portal text default 'p',
                              p_chave uuid default null) returns text language sql as $$
  select format('select public.submeter_pedido_em_nome(%L, %L, %s, %s, %L, %L)', p_sol, p_benef,
                teste.arc_p(p_portal), teste.arc_i(p_item), '{"motivo":"ARAC"}', coalesce(p_chave, gen_random_uuid()))
$$;
create function teste.arc_nomes(p jsonb) returns text language sql as $$
  select coalesce(string_agg(substr(x ->> 'nome', 7) || coalesce(':' || (x ->> 'motivo'), ''), ',' order by x ->> 'nome'), '')
    from jsonb_array_elements(p) x
$$;
grant execute on function teste.arc_i(text), teste.arc_p(text), teste.arc_sql(text, text, text, text, uuid),
  teste.arc_nomes(jsonb) to public;

-- ARA22: papel, segundo fator, busca e teto.
set role authenticated;
select teste.como(:'ag2');
select teste.ok('ARA22a a busca traz ativos do mesmo lote, sem inativo, anonimizado, do lote nem quem busca, e sem e-mail',
  (select string_agg(x ->> 'nome', ',' order by x ->> 'nome')
     from jsonb_array_elements(public.buscar_pessoas_para_pedido('zarac')) x)
    = 'Zarac Benefício,Zarac Carla,Zarac Coordena,Zarac Mudanças,Zarac Substituta,Zarac Titular'
  and (select string_agg(k, ',' order by k)
         from jsonb_object_keys(public.buscar_pessoas_para_pedido('zarac carla') -> 0) k) = 'departamento,id,nome');
select teste.erro('ARA22b termo de duas letras', 'select public.buscar_pessoas_para_pedido(''za'')', '22023');
select teste.como(:'gm');
select teste.erro('ARA22c o gestor de mudanças não busca pessoas', 'select public.buscar_pessoas_para_pedido(''zarac'')', '42501');
select teste.erro('ARA22d o gestor de mudanças não lista portais', format('select public.listar_portais_para_solicitante(%L)', :'carla'), '42501');
select teste.erro('ARA22d2 nem itens', format('select public.listar_itens_para_solicitante(%L, %s)', :'carla', teste.arc_p()), '42501');
select teste.erro('ARA22d3 nem o formulário', format('select public.formulario_do_item_para(%s, %L, %s)', teste.arc_i('dapessoa'), :'carla', teste.arc_p()), '42501');
select teste.ok('ARA22e o gestor de mudanças não abre pedido em nome (desfeito)',
  teste.ataque('perform ' || substr(teste.arc_sql('dapessoa'), 8)) = '42501');
select teste.como(:'carla');
select teste.erro('ARA22f o solicitante comum não busca pessoas', 'select public.buscar_pessoas_para_pedido(''zarac'')', '42501');
select teste.como(:'coord');
select teste.ok('ARA22g o coordenador busca e lista os portais que o solicitante alcança',
  jsonb_array_length(public.buscar_pessoas_para_pedido('zarac carla')) = 1
  and public.listar_portais_para_solicitante(:'carla') ->> 'solicitante' = 'Zarac Carla'
  and public.listar_portais_para_solicitante(:'carla') -> 'portais' @> jsonb_build_array(jsonb_build_object('nome', 'ARAC Geral'))
  and not public.listar_portais_para_solicitante(:'carla') -> 'portais' @> jsonb_build_array(jsonb_build_object('nome', 'ARAC Restrito'))
  and not public.listar_portais_para_solicitante(:'carla') -> 'portais' @> jsonb_build_array(jsonb_build_object('nome', 'ARAC Lote')));
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';
set role authenticated;
select teste.como(:'ag2');
select teste.erro('ARA22h segundo fator na busca', 'select public.buscar_pessoas_para_pedido(''zarac'')', '42501');
select teste.erro('ARA22i segundo fator nos portais', format('select public.listar_portais_para_solicitante(%L)', :'carla'), '42501');
select teste.erro('ARA22j segundo fator nos itens', format('select public.listar_itens_para_solicitante(%L, %s)', :'carla', teste.arc_p()), '42501');
select teste.erro('ARA22k segundo fator no formulário', format('select public.formulario_do_item_para(%s, %L, %s)', teste.arc_i('dapessoa'), :'carla', teste.arc_p()), '42501');
select teste.ok('ARA22l segundo fator na submissão (desfeito)',
  teste.ataque('perform ' || substr(teste.arc_sql('dapessoa'), 8)) = '42501');
select teste.como(:'ag2', 'aal2');
select teste.ok('ARA22m em aal2 busca e lista', jsonb_array_length(public.buscar_pessoas_para_pedido('zarac carla')) = 1
  and jsonb_array_length(public.listar_itens_para_solicitante(:'carla', teste.arc_p())) > 0);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
insert into public.eventos_limite (chave) select k || :'coord' from (values ('pedido_em_nome_pessoas:'), ('pedido_em_nome_itens:'), ('submissao:')) x (k), generate_series(1, 60);
set role authenticated;
select teste.como(:'coord');
select teste.erro('ARA22n teto da busca de pessoas', 'select public.buscar_pessoas_para_pedido(''zarac'')', '54000');
select teste.erro('ARA22o teto da lista de itens', format('select public.listar_itens_para_solicitante(%L, %s)', :'carla', teste.arc_p()), '54000');
select teste.erro('ARA22p teto de submissões no banco (RN-772)', teste.arc_sql('dapessoa'), '54000');
reset role;
select set_config('request.jwt.claims', '', false);
delete from public.eventos_limite where chave like '%' || :'coord';

-- ARA12: paridade. Cada lado roda como dono, com os claims de quem pede, e
-- desfaz o que gravou.
create function pg_temp.arc_proprio(p_pessoa uuid, p_portal bigint, p_item bigint) returns text language plpgsql as $$
declare
  v_c bigint;
begin
  begin
    perform teste.como(p_pessoa::text);
    delete from public.carrinhos where usuario_id = p_pessoa;
    insert into public.carrinhos (usuario_id, portal_id) values (p_pessoa, p_portal) returning id into v_c;
    insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, respostas, beneficiario_id)
    select v_c, i.id, i.versao_formulario_atual_id, '{"motivo":"ARAC"}'::jsonb, p_pessoa
      from public.itens_catalogo i where i.id = p_item;
    perform public.submeter_carrinho(v_c);
    raise exception 'passou' using errcode = 'P0001';
  exception when others then
    return case when sqlstate = 'P0001' then 'ok' else 'recusado' end;
  end;
end $$;
create function pg_temp.arc_em_nome(p_pessoa uuid, p_portal bigint, p_item bigint) returns text language plpgsql as $$
begin
  begin
    perform teste.como('c2900000-0000-0000-0000-0000000000b1');
    perform public.submeter_pedido_em_nome(p_pessoa, null, p_portal, p_item, '{"motivo":"ARAC"}', gen_random_uuid());
    raise exception 'passou' using errcode = 'P0001';
  exception when others then
    return case when sqlstate = 'P0001' then 'ok' else 'recusado' end;
  end;
end $$;
create temp table arc_par as
  select p.nome as pessoa, portal.k as portal, item.k as item,
         pg_temp.arc_proprio(p.id, current_setting('arc.' || portal.k)::bigint, current_setting('arc.i_' || item.k)::bigint) as proprio,
         pg_temp.arc_em_nome(p.id, current_setting('arc.' || portal.k)::bigint, current_setting('arc.i_' || item.k)::bigint) as em_nome
    from public.perfis p,
         (values ('p'), ('q')) portal (k),
         (values ('livre'), ('dapessoa'), ('doagente'), ('sopede'), ('restrito'), ('rascunho'), ('direto'), ('ninguem')) item (k)
   where p.id in (:'carla', :'benef');
select set_config('request.jwt.claims', '', false);
delete from public.eventos_limite where chave = 'submissao:' || :'ag2';
select teste.ok('ARA12a o pedido em nome aceita exatamente o que a própria pessoa consegue pelo carrinho',
  not exists (select 1 from arc_par where proprio <> em_nome)
  and (select count(*) from arc_par where proprio = 'ok') > 3 and (select count(*) from arc_par where proprio = 'recusado') > 3,
  (select string_agg(pessoa || '/' || portal || '/' || item || '=' || proprio || ',' || em_nome, ' ') from arc_par where proprio <> em_nome));

set role authenticated;
select teste.como(:'ag2');
select set_config('arc.l1', teste.arc_nomes(public.listar_itens_para_solicitante(:'carla', teste.arc_p())), false);
select set_config('arc.l2', teste.arc_nomes(public.listar_itens_para_solicitante(:'carla', teste.arc_p(), 'Zitem')), false);
select teste.ok('ARA12b sem busca, só o que o solicitante pode pedir (o sensível que o agente não vê fica de fora)',
  current_setting('arc.l1') = 'dapessoa,direto,livre', current_setting('arc.l1'));
select teste.ok('ARA12c na busca, o indisponível sai com o motivo só se o agente o vê; o que ele não vê não sai pelo nome',
  current_setting('arc.l2') = 'dapessoa,direto,doagente:sem_acesso,livre,restrito:fora_do_portal,sopede:sem_permissao', current_setting('arc.l2'));
select teste.ok('ARA12d o formulário em nome é o que a própria pessoa recebe, e o indisponível não segue',
  public.formulario_do_item_para(teste.arc_i('dapessoa'), :'carla', teste.arc_p()) -> 'definicao' ->> 0 like '%Motivo ARAC%'
  and public.formulario_do_item_para(teste.arc_i('sopede'), :'carla', teste.arc_p()) is null
  and public.formulario_do_item_para(teste.arc_i('doagente'), :'carla', teste.arc_p()) is null);
select teste.ok('ARA12e item sensível que só o solicitante vê: fora do formulário e da submissão',
  public.formulario_do_item_para(teste.arc_i('sensivel'), :'carla', teste.arc_p()) is null
  and teste.ataque('perform ' || substr(teste.arc_sql('sensivel'), 8)) = 'P0002');
select teste.como(:'coord');
select teste.ok('ARA12f e entra para quem também o vê',
  public.formulario_do_item_para(teste.arc_i('sensivel'), :'carla', teste.arc_p()) is not null
  and teste.arc_nomes(public.listar_itens_para_solicitante(:'carla', teste.arc_p(), 'Zitem sensivel')) = 'sensivel');
select teste.como(:'ag2');
select teste.erro('ARA12g portal fora do alcance do solicitante',
  format('select public.listar_itens_para_solicitante(%L, %s)', :'carla', teste.arc_p('q')), 'P0002');
select teste.erro('ARA12h o item que o agente não vê nem pode ser pedido é P0002, como o que não existe',
  teste.arc_sql('ninguem'), 'P0002');

-- ARA13: o que o pedido grava, avisa e recusa.
select set_config('arc.chave', gen_random_uuid()::text, false);
select set_config('arc.r', (select public.submeter_pedido_em_nome(:'carla', null, teste.arc_p(), teste.arc_i('livre'),
  '{"motivo":"ARAC"}', current_setting('arc.chave')::uuid, 'ARAC comentário'))::text, false);
select teste.erro('ARA13a item que o solicitante não pode pedir, mesmo que o agente veja e possa', teste.arc_sql('sopede'), '23514');
select teste.erro('ARA13b item fora do público do solicitante', teste.arc_sql('doagente'), '23514');
select teste.ok('ARA13c quem abre não pode ser o beneficiário (desfeito)',
  teste.ataque('perform ' || substr(teste.arc_sql('direto', :'carla', :'ag2'), 8)) = '22023');
select teste.erro('ARA13d nem o solicitante: para si é pelo portal', teste.arc_sql('direto', :'ag2'), '22023');
select teste.erro('ARA13e RN-059: item que não aceita outra pessoa', teste.arc_sql('livre', :'carla', :'benef'), '23514');
select teste.erro('ARA13f beneficiário inativo', teste.arc_sql('direto', :'carla', :'inat'), '23514');
select teste.ok('ARA13g solicitante, beneficiário, item e portal de outro lote são recusados (desfeito)',
  teste.ataque('perform ' || substr(teste.arc_sql('livre', :'dolote'), 8)) = 'P0002'
  and teste.ataque('perform ' || substr(teste.arc_sql('direto', :'carla', :'dolote'), 8)) = '23514'
  and teste.ataque('perform ' || substr(teste.arc_sql('dolote'), 8)) in ('23514', 'P0002')
  and teste.ataque('perform ' || substr(teste.arc_sql('livre', :'carla', null, 'pl'), 8)) = 'P0002');
select teste.erro('ARA13h formulário inválido não grava',
  format('select public.submeter_pedido_em_nome(%L, null, %s, %s, ''{}'', %L)', :'carla', teste.arc_p(), teste.arc_i('dapessoa'), gen_random_uuid()), '22023');
select teste.ok('ARA13i a mesma chave devolve a mesma REQ',
  (select public.submeter_pedido_em_nome(:'carla', null, teste.arc_p(), teste.arc_i('livre'), '{"motivo":"ARAC"}',
     current_setting('arc.chave')::uuid)) ->> 'requisicao' = current_setting('arc.r')::jsonb ->> 'requisicao');
select teste.erro('ARA13j a chave com outro solicitante é P0002',
  teste.arc_sql('livre', :'benef', null, 'p', current_setting('arc.chave')::uuid), 'P0002');
select teste.como(:'coord');
select teste.erro('ARA13k a chave de outro agente é P0002',
  teste.arc_sql('livre', :'carla', null, 'p', current_setting('arc.chave')::uuid), 'P0002');
select teste.como(:'ag2');
select set_config('arc.d', (select public.submeter_pedido_em_nome(:'carla', :'benef', teste.arc_p(), teste.arc_i('direto'),
  '{"motivo":"ARAC"}', gen_random_uuid()))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('arc.req', (select id::text from public.tarefas where numero = current_setting('arc.r')::jsonb ->> 'requisicao'), false),
       set_config('arc.ritm', (select id::text from public.tarefas where numero = current_setting('arc.r')::jsonb -> 'itens' ->> 0), false);
select teste.ok('ARA13l REQ e RITM com o solicitante escolhido, aberto_por o agente, canal agente e o portal',
  (select count(*) from public.tarefas t where t.id in (current_setting('arc.req')::bigint, current_setting('arc.ritm')::bigint)
      and t.solicitante_id = :'carla' and t.aberto_por_id = :'ag2' and t.canal_abertura = 'agente'
      and t.portal_id = teste.arc_p()) = 2
  and (select beneficiario_id from public.itens_requisicao where id = current_setting('arc.ritm')::bigint) = :'carla');
select teste.ok('ARA13m a atividade registra quem abriu e em nome de quem',
  exists (select 1 from public.eventos_atividade e where e.tarefa_id = current_setting('arc.req')::bigint
            and e.ator_id = :'ag2' and e.resumo = 'Pedido aberto por Zarac Rafael em nome de Zarac Carla.'));
select teste.ok('ARA13n o solicitante é avisado, sem o nome do item',
  exists (select 1 from public.notificacoes_app n where n.destinatario_id = :'carla'
            and n.titulo = 'Pedido aberto em seu nome'
            and n.texto = format('Zarac Rafael abriu o pedido %s em seu nome.', current_setting('arc.r')::jsonb ->> 'requisicao')));
select teste.ok('ARA13o sem aprovação o item nasce aberto, para o beneficiário escolhido',
  (select t.estado = 'aberto' and ir.beneficiario_id = :'benef' from public.tarefas t
     join public.itens_requisicao ir on ir.id = t.id where t.numero = current_setting('arc.d')::jsonb -> 'itens' ->> 0));
select teste.ok('ARA13p o comentário é a primeira nota pública, do agente',
  exists (select 1 from public.notas_publicas n where n.tarefa_id = current_setting('arc.ritm')::bigint
            and n.autor_id = :'ag2' and n.corpo = 'ARAC comentário'));

-- ARA14: quem abriu em nome não aprova nem reabre.
select teste.ok('ARA14a a aprovação do gestor que abriu vai ao substituto',
  (select array_agg(aprovador_id order by aprovador_id) from public.aprovacoes
    where tarefa_id = current_setting('arc.ritm')::bigint and estado = 'pendente') = array[:'subst', :'t2x']::uuid[]
  and exists (select 1 from public.aprovacoes where tarefa_id = current_setting('arc.ritm')::bigint
                and aprovador_id = :'subst' and observacao = 'Aprovador original abriu o pedido em nome'));
select set_config('arc.apr', (select id::text from public.aprovacoes
  where tarefa_id = current_setting('arc.ritm')::bigint and aprovador_id = :'t2x'), false);
set role authenticated;
select teste.como(:'ag2');
select teste.ok('ARA14b quem abriu não decide por delegação (desfeito)',
  teste.ataque(format('perform public.decidir_aprovacao(%s, ''aprovada'', ''ARAC de acordo'')', current_setting('arc.apr'))) = 'P0002');
select teste.como(:'t2x');
select teste.ok('ARA14c a titular decide (controle, desfeito)',
  teste.ataque(format('perform public.decidir_aprovacao(%s, ''aprovada'', ''ARAC de acordo'')', current_setting('arc.apr'))) = 'P0001');
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('arc.rep', privado.repassar_aprovacoes(:'t2x')::text, false);
select teste.ok('ARA14d o repasse não devolve a quem abriu, nem sendo gestor e delegado',
  (select array_agg(aprovador_id order by aprovador_id) from public.aprovacoes
    where tarefa_id = current_setting('arc.ritm')::bigint and estado = 'pendente') = array[:'coord', :'subst']::uuid[],
  current_setting('arc.rep'));
set session_replication_role = replica;
update public.tarefas set estado = 'concluido' where id = current_setting('arc.ritm')::bigint;
set session_replication_role = origin;
select set_config('arc.versao', (select versao::text from public.tarefas where id = current_setting('arc.ritm')::bigint), false);
set role authenticated;
select teste.como(:'ag2');
select teste.ok('ARA14e quem abriu não usa "não fui atendido" (desfeito)',
  teste.ataque(format('perform public.informar_nao_atendido(%s, %s, ''ARAC ainda falta o item'')',
    current_setting('arc.ritm'), current_setting('arc.versao'))) = 'P0002');
select teste.como(:'carla');
select teste.ok('ARA14f o solicitante usa (controle, desfeito)',
  teste.ataque(format('perform public.informar_nao_atendido(%s, %s, ''ARAC ainda falta o item'')',
    current_setting('arc.ritm'), current_setting('arc.versao'))) = 'P0001');
reset role;
select set_config('request.jwt.claims', '', false);

update public.instalacao set mfa_obrigatorio_papeis = current_setting('arc.mfa_antes')::text[];
update public.lotes_demo set estado = 'removido' where id = :'lotec';
drop function teste.arc_i(text);
drop function teste.arc_p(text);
drop function teste.arc_sql(text, text, text, text, uuid);
drop function teste.arc_nomes(jsonb);
