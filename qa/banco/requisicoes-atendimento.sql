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

update public.instalacao set mfa_obrigatorio_papeis = current_setting('ara.mfa_antes')::text[];
update public.lotes_demo set estado = 'removido' where id = :'lote';
drop function teste.ara_lista(text, text);
drop function teste.ara_ler(text, text);
drop function teste.ara_n(text);
drop function teste.ara_ritm(text, text, text);
drop function teste.ara_itens(text[]);
drop function teste.ara_cancelar(text, jsonb, text);
drop function teste.ara_fazer(text, text[]);
