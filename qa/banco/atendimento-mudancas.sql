-- =====================================================================
-- Spec 0026: mudanças no console de atendimento (AMU01 a AMU15).
-- Migrações 20261228100000 a 20261228100500: as quatro leituras, o registro
-- completo, as políticas de mudancas e problemas, as cópias filtradas e a
-- guarda dos conflitos pelo lote. Roda depois do ultimo-administrador.sql e
-- antes do configuracao.sql, só quando a migração 20261228100000 existe.
-- Fixtures próprias, com o prefixo c2600000 nos UUIDs e "AMU" nos nomes.
--
-- Janelas relativas a now() (20 dias e mais), em serviços próprios: nada de
-- outro arquivo cai nelas. Troca e devolve instalacao.demo_dedicada (AMU03f
-- e AMU03g) e instalacao.mfa_obrigatorio_papeis (AMU15).
--
-- Provas 140 a 169 (provar-regressao.sh): cada uma espera exatamente as
-- verificações da tabela "Provas depois da emenda" da spec 0026.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set raf  'c2600000-0000-0000-0000-000000000001'
\set lara 'c2600000-0000-0000-0000-000000000002'
\set bru  'c2600000-0000-0000-0000-000000000003'
\set car  'c2600000-0000-0000-0000-000000000004'
\set jul  'c2600000-0000-0000-0000-000000000005'
\set joa  'c2600000-0000-0000-0000-000000000006'
\set den  'c2600000-0000-0000-0000-000000000007'
\set sol  'c2600000-0000-0000-0000-000000000008'
\set ana  'c2600000-0000-0000-0000-000000000009'
\set uli  'c2600000-0000-0000-0000-00000000000a'
\set isa  'c2600000-0000-0000-0000-00000000000b'
\set tia  'c2600000-0000-0000-0000-00000000000c'
\set lote 'c2600000-0000-0000-0000-0000000000d0'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('amu.dedicada', (select demo_dedicada::text from public.instalacao), false);
select set_config('amu.mfa', (select mfa_obrigatorio_papeis::text from public.instalacao), false);
update public.instalacao set demo_dedicada = false;

-- Versão e id sem RLS (só no ensaio).
create or replace function teste.amu_versao(p_id bigint) returns integer
language sql security definer set search_path = '' as $$
  select t.versao from public.tarefas t where t.id = p_id;
$$;
create or replace function teste.amu_id(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select max(t.id) from public.tarefas t where t.titulo = p_titulo;
$$;
create or replace function teste.amu_contar(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select count(*) from public.tarefas t where t.titulo = p_titulo;
$$;
-- CHG completa (todos os campos da lista do servidor) pela sessão corrente:
-- registrar_mudanca e salvar_mudanca, sem avançar.
create or replace function teste.amu_chg(p_titulo text, p_grupo bigint, p_resp uuid, p_servico bigint,
                                         p_ini timestamptz, p_fim timestamptz) returns bigint
language plpgsql set search_path = '' as $$
declare v_id bigint;
begin
  v_id := (public.registrar_mudanca('normal', p_titulo, 'Descrição de ' || p_titulo, p_grupo, p_resp, p_servico)
           ->> 'id')::bigint;
  perform public.salvar_mudanca(v_id, teste.amu_versao(v_id), jsonb_build_object(
    'justificativa', 'Manutenção prevista no plano', 'plano_implementacao', 'Executar o roteiro aprovado',
    'plano_teste', 'Conferir o serviço depois', 'plano_reversao', 'Voltar a configuração anterior',
    'tempo_reversao_minutos', 30, 'janela_inicio', p_ini, 'janela_fim', p_fim,
    'respostas_risco', jsonb_build_object('usuarios', 'menos_de_50', 'indisponibilidade', false,
                                          'historico', 'sucesso', 'reversao', 'testada')));
  return v_id;
end $$;
create or replace function teste.amu_avancar(p_id bigint, p_para text, p_conflito text default null) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.avancar_mudanca(p_id, teste.amu_versao(p_id), p_para, null, p_conflito);
end $$;
grant execute on function teste.amu_versao(bigint), teste.amu_id(text), teste.amu_contar(text),
  teste.amu_chg(text, bigint, uuid, bigint, timestamptz, timestamptz), teste.amu_avancar(bigint, text, text) to public;

-- ---------------------------------------------------------------------
-- Pessoas, grupos, serviços, lote
-- ---------------------------------------------------------------------
insert into public.lotes_demo (id, descricao, estado) values (:'lote', 'Lote AMU', 'ativo');
insert into auth.users (id, email) values
 (:'raf', 'raf.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'lara', 'lara.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'bru', 'bru.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'car', 'car.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'jul', 'jul.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'joa', 'joa.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'den', 'den.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'sol.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ana', 'ana.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'uli', 'uli.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'isa', 'isa.amu@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'tia', 'tia.amu@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email)
select id, 'AMU ' || split_part(email, '.', 1), email from auth.users where id::text like 'c2600000-%';
update public.perfis set lote_demo_id = :'lote' where id = :'isa';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'raf', 'agente'), (:'lara', 'agente'), (:'bru', 'agente'), (:'car', 'agente'),
 (:'jul', 'agente'), (:'jul', 'gestor_de_mudancas'), (:'joa', 'agente'), (:'joa', 'coordenador'),
 (:'den', 'agente'), (:'sol', 'solicitante'), (:'ana', 'administrador'), (:'uli', 'auditor'),
 (:'isa', 'agente'), (:'isa', 'gestor_de_mudancas'), (:'tia', 'agente');
insert into public.grupos (nome) values ('AMU A'), ('AMU B'), ('AMU C'), ('AMU E');
insert into public.grupos (nome, lote_demo_id) values ('AMU D', :'lote');
select set_config('amu.ga', (select id::text from public.grupos where nome = 'AMU A'), false);
select set_config('amu.gb', (select id::text from public.grupos where nome = 'AMU B'), false);
select set_config('amu.gc', (select id::text from public.grupos where nome = 'AMU C'), false);
select set_config('amu.gd', (select id::text from public.grupos where nome = 'AMU D'), false);
select set_config('amu.ge', (select id::text from public.grupos where nome = 'AMU E'), false);
insert into public.membros_grupo (grupo_id, usuario_id) values
 (current_setting('amu.ga')::bigint, :'raf'), (current_setting('amu.ga')::bigint, :'lara'),
 (current_setting('amu.ga')::bigint, :'tia'), (current_setting('amu.gb')::bigint, :'bru'),
 (current_setting('amu.gc')::bigint, :'joa'), (current_setting('amu.gc')::bigint, :'den'),
 (current_setting('amu.gd')::bigint, :'isa'), (current_setting('amu.ge')::bigint, :'car');
insert into public.servicos (nome, criticidade, dono_id) values
 ('AMU Rede local', 'media', :'joa'), ('AMU Telefonia', 'baixa', :'joa'), ('AMU Portal', 'baixa', :'joa'),
 ('AMU Emergencia', 'baixa', :'joa'), ('AMU Limite', 'baixa', :'joa'), ('AMU Anonimo', 'baixa', :'joa');
select set_config('amu.s1', (select id::text from public.servicos where nome = 'AMU Rede local'), false);
select set_config('amu.s2', (select id::text from public.servicos where nome = 'AMU Telefonia'), false);
select set_config('amu.s3', (select id::text from public.servicos where nome = 'AMU Portal'), false);
select set_config('amu.s4', (select id::text from public.servicos where nome = 'AMU Emergencia'), false);
select set_config('amu.s5', (select id::text from public.servicos where nome = 'AMU Limite'), false);
select set_config('amu.s6', (select id::text from public.servicos where nome = 'AMU Anonimo'), false);
-- Janelas: W (S1 e S2), W2 (S3), W3 (S4), W5 (S5), W6 (S6).
select set_config('amu.w_ini', (date_trunc('hour', now()) + interval '20 days')::text, false);
select set_config('amu.w_fim', (date_trunc('hour', now()) + interval '20 days 2 hours')::text, false);
select set_config('amu.w2_ini', (date_trunc('hour', now()) + interval '22 days')::text, false);
select set_config('amu.w2_fim', (date_trunc('hour', now()) + interval '22 days 2 hours')::text, false);
select set_config('amu.w3_ini', (date_trunc('hour', now()) + interval '24 days')::text, false);
select set_config('amu.w3_fim', (date_trunc('hour', now()) + interval '24 days 2 hours')::text, false);
insert into public.congelamentos_mudanca (nome, inicio, fim, todos_servicos, motivo) values
 ('AMU Congelamento da rede', current_setting('amu.w_ini')::timestamptz - interval '1 hour',
  current_setting('amu.w_fim')::timestamptz + interval '1 hour', false, 'Fechamento do mês na rede');
insert into public.servicos_congelamento (congelamento_id, servico_id)
select c.id, current_setting('amu.s1')::bigint from public.congelamentos_mudanca c where c.nome = 'AMU Congelamento da rede';
insert into public.delegacoes (delegante_id, delegado_id, escopo, inicio_em, fim_em, inclui_pendentes)
values (:'joa', :'den', 'mudancas', now() - interval '1 hour', now() + interval '60 days', true);

-- Incidentes: um do grupo A e um do grupo B.
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, grupo_atribuido_id, solicitante_id) values
 ('incidente', 'novo', 'AMU INC do grupo A', 'Rede lenta', current_setting('amu.ga')::bigint, :'sol'),
 ('incidente', 'novo', 'AMU INC do grupo B', 'Banco lento', current_setting('amu.gb')::bigint, :'sol');
insert into public.incidentes (id) select id from public.tarefas where titulo like 'AMU INC %';
commit;
select set_config('amu.inc_a', (select numero from public.tarefas where titulo = 'AMU INC do grupo A'), false);
select set_config('amu.inc_b', (select numero from public.tarefas where titulo = 'AMU INC do grupo B'), false);

-- ---------------------------------------------------------------------
-- Mudanças (todas nascem rascunho e andam pelas arestas)
-- ---------------------------------------------------------------------
-- A1 (Rafaela) em avaliação, sem conflito ainda.
select teste.como(:'raf', 'aal2'); set role authenticated;
select set_config('amu.a1', teste.amu_chg('AMU A1 troca do switch', current_setting('amu.ga')::bigint, :'raf',
  current_setting('amu.s1')::bigint, current_setting('amu.w_ini')::timestamptz, current_setting('amu.w_fim')::timestamptz)::text, false);
select teste.amu_avancar(current_setting('amu.a1')::bigint, 'avaliacao');
-- A2 (Rafaela), mesmo serviço e janela sobreposta: conflito visível.
select set_config('amu.a2', teste.amu_chg('AMU A2 troca do nobreak', current_setting('amu.ga')::bigint, :'raf',
  current_setting('amu.s1')::bigint, current_setting('amu.w_ini')::timestamptz + interval '1 hour',
  current_setting('amu.w_fim')::timestamptz + interval '1 hour')::text, false);
select teste.amu_avancar(current_setting('amu.a2')::bigint, 'avaliacao', 'Ciente: combinado com a equipe da rede');
-- X1 (Rafaela) em rascunho, mesma janela: fora dos estados que conflitam.
select set_config('amu.x1', teste.amu_chg('AMU X1 rascunho na mesma janela', current_setting('amu.ga')::bigint, :'raf',
  current_setting('amu.s1')::bigint, current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz)::text, false);
-- A4 (Rafaela) em rascunho: aprovação decidida pelo delegado.
select set_config('amu.a4', teste.amu_chg('AMU A4 aprovada pelo delegado', current_setting('amu.ga')::bigint, :'raf',
  current_setting('amu.s3')::bigint, current_setting('amu.w2_ini')::timestamptz + interval '6 hours',
  current_setting('amu.w2_fim')::timestamptz + interval '6 hours')::text, false);
-- A6 (Rafaela) em rascunho, anonimizada abaixo.
select set_config('amu.a6', teste.amu_chg('AMU A6 anonimizada', current_setting('amu.ga')::bigint, :'raf',
  current_setting('amu.s6')::bigint, current_setting('amu.w3_ini')::timestamptz + interval '6 hours',
  current_setting('amu.w3_fim')::timestamptz + interval '6 hours')::text, false);
-- CTASK de A1: as quatro fases no grupo A, e uma de implementação no grupo E (Carlos).
select public.criar_tarefa_filha(current_setting('amu.a1')::bigint, 'AMU CTASK ' || f, null,
                                 current_setting('amu.ga')::bigint, null, f)
  from unnest(array['planejamento', 'implementacao', 'teste', 'revisao']) f;
select public.criar_tarefa_filha(current_setting('amu.a1')::bigint, 'AMU CTASK do grupo E', null,
                                 current_setting('amu.ge')::bigint, null, 'implementacao');
-- PRB do grupo A (Sol participa como solicitante, abaixo).
select set_config('amu.prb', ((public.registrar_problema('AMU PRB da rede', 'Quedas recorrentes', 'medio', 'media',
  current_setting('amu.ga')::bigint)) ->> 'id'), false);
reset role;
select set_config('request.jwt.claims', '', false);

-- B1 (Bruno, grupo B) no mesmo serviço e janela: conflito oculto para Rafaela.
select teste.como(:'bru', 'aal2'); set role authenticated;
select set_config('amu.b1', teste.amu_chg('AMU B1 banco na rede', current_setting('amu.gb')::bigint, :'bru',
  current_setting('amu.s1')::bigint, current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz)::text, false);
select teste.amu_avancar(current_setting('amu.b1')::bigint, 'avaliacao', 'Ciente: combinado com a equipe da rede');
-- B2 (Bruno) em S3, W2: o único conflito de A5 (oculto).
select set_config('amu.b2', teste.amu_chg('AMU B2 portal do banco', current_setting('amu.gb')::bigint, :'bru',
  current_setting('amu.s3')::bigint, current_setting('amu.w2_ini')::timestamptz,
  current_setting('amu.w2_fim')::timestamptz)::text, false);
select teste.amu_avancar(current_setting('amu.b2')::bigint, 'avaliacao');
reset role;
select set_config('request.jwt.claims', '', false);

-- D1, D2 e D3 (Isa, perfil isolado do lote): D1 e D2 em S1 na janela W, D3 em S2.
select teste.como(:'isa', 'aal2'); set role authenticated;
select set_config('amu.d1', teste.amu_chg('AMU D1 demo na rede', current_setting('amu.gd')::bigint, :'isa',
  current_setting('amu.s1')::bigint, current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz)::text, false);
select teste.amu_avancar(current_setting('amu.d1')::bigint, 'avaliacao', 'Ciente: demonstração combinada');
select set_config('amu.d2', teste.amu_chg('AMU D2 demo na rede', current_setting('amu.gd')::bigint, :'isa',
  current_setting('amu.s1')::bigint, current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz)::text, false);
select teste.amu_avancar(current_setting('amu.d2')::bigint, 'avaliacao', 'Ciente: demonstração combinada');
select set_config('amu.d3', teste.amu_chg('AMU D3 demo na telefonia', current_setting('amu.gd')::bigint, :'isa',
  current_setting('amu.s2')::bigint, current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz)::text, false);
select teste.amu_avancar(current_setting('amu.d3')::bigint, 'avaliacao', 'Ciente: demonstração combinada');
reset role;
select set_config('request.jwt.claims', '', false);

select teste.ok('AMU00a fixtures: D1, D2 e D3 do lote; A1 e B1 sem lote; cinco CTASK em A1',
  (select count(*) = 3 from public.tarefas where id in (current_setting('amu.d1')::bigint, current_setting('amu.d2')::bigint,
     current_setting('amu.d3')::bigint) and lote_demo_id = :'lote' and estado = 'avaliacao')
  and (select count(*) = 2 from public.tarefas where id in (current_setting('amu.a1')::bigint, current_setting('amu.b1')::bigint)
     and lote_demo_id is null and estado = 'avaliacao')
  and (select count(*) = 5 from public.tarefas where pai_id = current_setting('amu.a1')::bigint));

-- Juliana (real, gestora) edita D1: o histórico de D1 tem autor fora do lote.
select teste.como(:'jul', 'aal2'); set role authenticated;
select public.salvar_mudanca(current_setting('amu.d1')::bigint, teste.amu_versao(current_setting('amu.d1')::bigint),
  jsonb_build_object('respostas_risco', jsonb_build_object('usuarios', 'menos_de_50', 'indisponibilidade', true,
                                                           'historico', 'sucesso', 'reversao', 'testada')));
reset role;
select set_config('request.jwt.claims', '', false);

-- Aprovações (inseridas pelo dono; nenhuma decide o nível sozinha):
-- Joana titular e Rafaela (envolvida, é a responsável) em A1; Joana e
-- Ulisses em A4.
insert into public.aprovacoes (tarefa_id, aprovador_id, tipo_aprovador, conjunto, nivel, modo) values
 (current_setting('amu.a1')::bigint, :'joa', 'dono_servico', 1, 1, 'todos'),
 (current_setting('amu.a1')::bigint, :'raf', 'pessoa_fixa', 1, 1, 'todos'),
 (current_setting('amu.a4')::bigint, :'joa', 'dono_servico', 1, 1, 'todos'),
 (current_setting('amu.a4')::bigint, :'uli', 'pessoa_fixa', 1, 1, 'todos');
insert into public.participantes_tarefa (tarefa_id, usuario_id, papel) values
 (current_setting('amu.a1')::bigint, :'sol', 'solicitante'),
 (current_setting('amu.prb')::bigint, :'sol', 'solicitante');
-- Dênis decide a aprovação de Joana em A4 pela delegação.
select teste.como(:'den', 'aal2'); set role authenticated;
select public.decidir_aprovacao((select a.id from public.aprovacoes a
                                  where a.tarefa_id = current_setting('amu.a4')::bigint and a.aprovador_id = :'joa'),
                                'aprovada', null);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU00b fixtures: a aprovação de A4 decidida por Dênis em nome de Joana',
  exists (select 1 from public.aprovacoes where tarefa_id = current_setting('amu.a4')::bigint
             and aprovador_id = :'den' and delegado_de_id = :'joa' and estado = 'aprovada'));

-- ---------------------------------------------------------------------
-- AMU01 leitura da CHG
-- ---------------------------------------------------------------------
select teste.como(:'raf', 'aal2'); set role authenticated;
select set_config('amu.l_raf', public.ler_mudanca_do_atendimento(current_setting('amu.a1')::bigint)::text, false);
select teste.ok('AMU01a visão completa para quem atende, com os campos da mudança',
  (current_setting('amu.l_raf')::jsonb ->> 'visao') = 'completa'
  and (current_setting('amu.l_raf')::jsonb -> 'mudanca' ->> 'plano_implementacao') is not null);
select teste.ok('AMU01b CTASK com fase, versão e pode_atender, nas quatro fases',
  (select count(distinct x ->> 'fase') = 4 and bool_and(x ? 'versao' and x ? 'pode_atender')
          and bool_or((x ->> 'pode_atender')::boolean)
     from jsonb_array_elements(current_setting('amu.l_raf')::jsonb -> 'tarefas') x));
select teste.ok('AMU01c conflito visível (A2) com janela',
  (select count(*) > 0 and bool_and(x ->> 'janela_inicio' is not null)
     from jsonb_array_elements(current_setting('amu.l_raf')::jsonb -> 'conflitos') x
    where (x ->> 'id')::bigint = current_setting('amu.a2')::bigint));
select teste.ok('AMU01g aprovação de quem é envolvido não pode ser decidida por ele',
  (select count(*) = 1 and not bool_or((x ->> 'pode_decidir')::boolean)
     from jsonb_array_elements(current_setting('amu.l_raf')::jsonb -> 'aprovacoes') x
    where x ->> 'aprovador_id' = :'raf'));
select teste.como(:'car', 'aal2');
select teste.ok('AMU01d resumo para o agente da CTASK de outro grupo',
  (public.ler_mudanca_do_atendimento(current_setting('amu.a1')::bigint) ->> 'visao') = 'resumo');
select teste.como(:'joa', 'aal2');
select set_config('amu.l_joa', public.ler_mudanca_do_atendimento(current_setting('amu.a1')::bigint)::text, false);
select teste.ok('AMU01e visão do aprovador, com a mudança e as aprovações e sem CTASK nem conflitos',
  (current_setting('amu.l_joa')::jsonb ->> 'visao') = 'aprovador'
  and (current_setting('amu.l_joa')::jsonb -> 'mudanca' ->> 'plano_implementacao') is not null
  and jsonb_array_length(current_setting('amu.l_joa')::jsonb -> 'aprovacoes') > 0
  and not (current_setting('amu.l_joa')::jsonb ? 'tarefas')
  and not (current_setting('amu.l_joa')::jsonb ? 'conflitos'));
select teste.ok('AMU01f a aprovadora titular pode decidir',
  (select count(*) = 1 and bool_and((x ->> 'pode_decidir')::boolean)
     from jsonb_array_elements(current_setting('amu.l_joa')::jsonb -> 'aprovacoes') x
    where x ->> 'aprovador_id' = :'joa'));
select teste.como(:'bru', 'aal2');
select teste.ok('AMU01h nulo para quem não vê a CHG',
  public.ler_mudanca_do_atendimento(current_setting('amu.a1')::bigint) is null);
reset role;
select set_config('request.jwt.claims', '', false);
set role authenticated;
select teste.erro('AMU01i 42501 sem sessão',
  format('select public.ler_mudanca_do_atendimento(%s)', current_setting('amu.a1')), '42501');
reset role;

-- ---------------------------------------------------------------------
-- AMU02 conflito oculto só como contagem
-- ---------------------------------------------------------------------
select teste.como(:'raf', 'aal2'); set role authenticated;
select teste.ok('AMU02a leitura: um oculto, e B1 fora',
  (current_setting('amu.l_raf')::jsonb ->> 'conflitos_ocultos')::integer = 1
  and not (current_setting('amu.l_raf')::text like '%"id": ' || current_setting('amu.b1') || ',%'));
select set_config('amu.c_raf', public.conferir_janela_de_mudanca(
  array[current_setting('amu.s1')::bigint], current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz, current_setting('amu.a1')::bigint)::text, false);
select teste.ok('AMU02b conferência: A2 no detalhe, B1 fora, um oculto',
  (select count(*) filter (where (x ->> 'id')::bigint = current_setting('amu.a2')::bigint) = 1
          and count(*) filter (where (x ->> 'id')::bigint = current_setting('amu.b1')::bigint) = 0
     from jsonb_array_elements(current_setting('amu.c_raf')::jsonb -> 'conflitos') x)
  and (current_setting('amu.c_raf')::jsonb ->> 'conflitos_ocultos')::integer = 1);
select set_config('amu.cal_raf', public.calendario_de_mudancas_do_atendimento(
  current_setting('amu.w_ini')::timestamptz - interval '1 day', current_setting('amu.w_ini')::timestamptz + interval '6 days',
  '{}'::jsonb)::text, false);
select teste.ok('AMU02c calendário novo: B1 fora e A1 com conflito oculto',
  (select count(*) filter (where (x ->> 'id')::bigint = current_setting('amu.b1')::bigint) = 0
          and bool_or((x ->> 'id')::bigint = current_setting('amu.a1')::bigint and (x ->> 'conflito_oculto')::boolean)
     from jsonb_array_elements(current_setting('amu.cal_raf')::jsonb -> 'mudancas') x));
select teste.ok('AMU02d pares só entre CHG visíveis, com o par A1 e A2',
  (select count(*) > 0
          and bool_or(least((x ->> 'a')::bigint, (x ->> 'b')::bigint) = least(current_setting('amu.a1')::bigint, current_setting('amu.a2')::bigint))
          and not bool_or((x ->> 'a')::bigint = current_setting('amu.b1')::bigint or (x ->> 'b')::bigint = current_setting('amu.b1')::bigint)
     from jsonb_array_elements(current_setting('amu.cal_raf')::jsonb -> 'pares') x));
select set_config('amu.s_raf', public.salvar_mudanca(current_setting('amu.a1')::bigint,
  teste.amu_versao(current_setting('amu.a1')::bigint), '{}'::jsonb)::text, false);
select teste.ok('AMU02e salvar_mudanca: A2 nos conflitos e B1 fora',
  (current_setting('amu.s_raf')::jsonb -> 'conflitos') @> to_jsonb(array[current_setting('amu.a2')::bigint])
  and not ((current_setting('amu.s_raf')::jsonb -> 'conflitos') @> to_jsonb(array[current_setting('amu.b1')::bigint])));
select set_config('amu.x_raf', public.contexto_de_mudanca(current_setting('amu.a1')::bigint)::text, false);
select teste.ok('AMU02f contexto_de_mudanca: A2 nos conflitos e B1 fora',
  (current_setting('amu.x_raf')::jsonb -> 'conflitos') @> to_jsonb(array[current_setting('amu.a2')::bigint])
  and not ((current_setting('amu.x_raf')::jsonb -> 'conflitos') @> to_jsonb(array[current_setting('amu.b1')::bigint])));

-- ---------------------------------------------------------------------
-- AMU03 lote de demonstração
-- ---------------------------------------------------------------------
select teste.ok('AMU03a conferência de Rafaela sem D1, nem na contagem',
  not (current_setting('amu.c_raf')::text like '%"id": ' || current_setting('amu.d1') || ',%')
  and (current_setting('amu.c_raf')::jsonb ->> 'conflitos_ocultos')::integer = 1);
select teste.ok('AMU03d conflitos_da_mudanca de A1 sem D1',
  not (public.conflitos_da_mudanca(current_setting('amu.a1')::bigint) @> jsonb_build_array(jsonb_build_object('id', current_setting('amu.d1')::bigint))));
select teste.como(:'isa', 'aal2');
select set_config('amu.cal_isa', public.calendario_de_mudancas_do_atendimento(
  current_setting('amu.w_ini')::timestamptz - interval '1 day', current_setting('amu.w_ini')::timestamptz + interval '6 days',
  '{}'::jsonb)::text, false);
select teste.ok('AMU03b calendário novo de Isa: D1 dentro, nenhuma CHG real',
  (select bool_or((x ->> 'id')::bigint = current_setting('amu.d1')::bigint)
          and not bool_or((x ->> 'id')::bigint in (current_setting('amu.a1')::bigint, current_setting('amu.b1')::bigint))
     from jsonb_array_elements(current_setting('amu.cal_isa')::jsonb -> 'mudancas') x));
select set_config('amu.c_isa', public.conferir_janela_de_mudanca(
  array[current_setting('amu.s1')::bigint], current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz, current_setting('amu.d1')::bigint)::text, false);
select teste.ok('AMU03c Isa sem congelamento no calendário e na conferência (Rafaela vê o da rede)',
  jsonb_array_length(current_setting('amu.cal_isa')::jsonb -> 'congelamentos') = 0
  and jsonb_array_length(current_setting('amu.c_isa')::jsonb -> 'congelamentos') = 0
  and jsonb_array_length(current_setting('amu.c_raf')::jsonb -> 'congelamentos') > 0);
select teste.ok('AMU03e calendário antigo de Isa sem CHG real',
  (select count(*) > 0 and not bool_or((x ->> 'id')::bigint in (current_setting('amu.a1')::bigint, current_setting('amu.b1')::bigint))
     from jsonb_array_elements(public.calendario_mudancas(current_setting('amu.w_ini')::timestamptz - interval '1 day',
                                                          current_setting('amu.w_ini')::timestamptz + interval '6 days') -> 'mudancas') x));
select set_config('amu.h_isa', public.ler_historico_de_mudanca(current_setting('amu.d1')::bigint)::text, false);
select teste.ok('AMU03h histórico de D1 para Isa: a edição de Juliana sem o nome dela',
  (select count(*) filter (where x ->> 'tabela' = 'mudancas' and x ->> 'operacao' = 'UPDATE' and x ->> 'ator' is null) > 0
          and count(*) filter (where x ->> 'ator' = 'AMU jul') = 0
     from jsonb_array_elements(current_setting('amu.h_isa')::jsonb -> 'linhas') x));
reset role;
select set_config('request.jwt.claims', '', false);
-- Instalação dedicada: Isa deixa de ser perfil isolado; D1 e D2 conflitam
-- entre si e D1 continua visível para quem a vê.
update public.instalacao set demo_dedicada = true;
select teste.como(:'isa', 'aal2'); set role authenticated;
select set_config('amu.c_ded', public.conferir_janela_de_mudanca(
  array[current_setting('amu.s1')::bigint], current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz, current_setting('amu.d1')::bigint)::text, false);
select teste.como(:'jul', 'aal2');
select set_config('amu.cal_ded', public.calendario_de_mudancas_do_atendimento(
  current_setting('amu.w_ini')::timestamptz - interval '1 day', current_setting('amu.w_ini')::timestamptz + interval '6 days',
  '{}'::jsonb)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set demo_dedicada = current_setting('amu.dedicada')::boolean;
select teste.ok('AMU03f instalação dedicada: D2 em conflito com D1 e D1 no calendário',
  (current_setting('amu.c_ded')::jsonb -> 'conflitos') @> jsonb_build_array(jsonb_build_object('id', current_setting('amu.d2')::bigint))
  and (select bool_or((x ->> 'id')::bigint = current_setting('amu.d1')::bigint)
         from jsonb_array_elements(current_setting('amu.cal_ded')::jsonb -> 'mudancas') x));
select teste.ok('AMU03g demo_dedicada de volta ao valor inicial',
  (select demo_dedicada::text from public.instalacao) = current_setting('amu.dedicada'));

-- ---------------------------------------------------------------------
-- AMU04 paridade com a guarda
-- ---------------------------------------------------------------------
select teste.como(:'raf', 'aal2'); set role authenticated;
select set_config('amu.c_a2', public.conferir_janela_de_mudanca(
  array[current_setting('amu.s1')::bigint], current_setting('amu.w_ini')::timestamptz + interval '1 hour',
  current_setting('amu.w_fim')::timestamptz + interval '1 hour', current_setting('amu.a2')::bigint)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU04a A1: detalhe mais ocultos igual à guarda',
  jsonb_array_length(current_setting('amu.c_raf')::jsonb -> 'conflitos')
    + (current_setting('amu.c_raf')::jsonb ->> 'conflitos_ocultos')::integer
  = cardinality(privado.conflitos_mudanca(current_setting('amu.a1')::bigint))
  and cardinality(privado.conflitos_mudanca(current_setting('amu.a1')::bigint)) > 0);
select teste.ok('AMU04b A2: detalhe mais ocultos igual à guarda',
  jsonb_array_length(current_setting('amu.c_a2')::jsonb -> 'conflitos')
    + (current_setting('amu.c_a2')::jsonb ->> 'conflitos_ocultos')::integer
  = cardinality(privado.conflitos_mudanca(current_setting('amu.a2')::bigint))
  and cardinality(privado.conflitos_mudanca(current_setting('amu.a2')::bigint)) > 0);
select teste.ok('AMU04c X1 (rascunho) fora da conferência e da guarda',
  not (current_setting('amu.c_raf')::text like '%"id": ' || current_setting('amu.x1') || ',%')
  and not (current_setting('amu.x1')::bigint = any (privado.conflitos_mudanca(current_setting('amu.a1')::bigint))));

-- ---------------------------------------------------------------------
-- AMU05 recusas da conferência
-- ---------------------------------------------------------------------
select teste.como(:'sol', 'aal2'); set role authenticated;
select teste.erro('AMU05a 42501 sem papel de atendimento',
  format($q$select public.conferir_janela_de_mudanca(array[%s]::bigint[], %L::timestamptz, %L::timestamptz)$q$,
    current_setting('amu.s1'), current_setting('amu.w_ini'), current_setting('amu.w_fim')), '42501');
select teste.como(:'raf', 'aal2');
select teste.erro('AMU05b 42501 com a CHG de outro grupo',
  format($q$select public.conferir_janela_de_mudanca(array[%s]::bigint[], %L::timestamptz, %L::timestamptz, %s)$q$,
    current_setting('amu.s1'), current_setting('amu.w_ini'), current_setting('amu.w_fim'), current_setting('amu.b1')), '42501');
select teste.erro('AMU05c 22023 com 22 serviços',
  format($q$select public.conferir_janela_de_mudanca(array(select generate_series(1, 22))::bigint[], %L::timestamptz, %L::timestamptz)$q$,
    current_setting('amu.w_ini'), current_setting('amu.w_fim')), '22023');
select teste.erro('AMU05d 22023 com a janela invertida',
  format($q$select public.conferir_janela_de_mudanca(array[%s]::bigint[], %L::timestamptz, %L::timestamptz)$q$,
    current_setting('amu.s1'), current_setting('amu.w_fim'), current_setting('amu.w_ini')), '22023');
select teste.erro('AMU05e 22023 com 73 horas',
  format($q$select public.conferir_janela_de_mudanca(array[%s]::bigint[], %L::timestamptz, %L::timestamptz + interval '73 hours')$q$,
    current_setting('amu.s1'), current_setting('amu.w_ini'), current_setting('amu.w_ini')), '22023');
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU06 calendário
-- ---------------------------------------------------------------------
select teste.como(:'car', 'aal2'); set role authenticated;
select teste.ok('AMU06a risco e conflito nulos para quem não lê o interno',
  (select count(*) = 1 and bool_and(x -> 'risco' = 'null'::jsonb and x -> 'conflito' = 'null'::jsonb)
     from jsonb_array_elements(public.calendario_de_mudancas_do_atendimento(
            current_setting('amu.w_ini')::timestamptz - interval '1 day', current_setting('amu.w_ini')::timestamptz + interval '6 days',
            '{}'::jsonb) -> 'mudancas') x
    where (x ->> 'id')::bigint = current_setting('amu.a1')::bigint));
select teste.como(:'raf', 'aal2');
select teste.erro('AMU06b chave desconhecida dá 22023',
  $q$select public.calendario_de_mudancas_do_atendimento(now(), now() + interval '7 days', '{"cor": ["azul"]}')$q$, '22023');
select teste.erro('AMU06c 93 dias dá 22023',
  $q$select public.calendario_de_mudancas_do_atendimento(now(), now() + interval '93 days', '{}')$q$, '22023');
select teste.erro('AMU06d valor que não é array dá 22023',
  $q$select public.calendario_de_mudancas_do_atendimento(now(), now() + interval '7 days', '{"grupos": 5}')$q$, '22023');
select teste.erro('AMU06e elemento fora da lista dá 22023',
  $q$select public.calendario_de_mudancas_do_atendimento(now(), now() + interval '7 days', '{"estados": ["xyz"]}')$q$, '22023');
select teste.ok('AMU06f filtro por grupo traz só o grupo A',
  (select count(*) > 0 and bool_and((x ->> 'grupo_id')::bigint = current_setting('amu.ga')::bigint)
     from jsonb_array_elements(public.calendario_de_mudancas_do_atendimento(
            current_setting('amu.w_ini')::timestamptz - interval '1 day', current_setting('amu.w_ini')::timestamptz + interval '6 days',
            jsonb_build_object('grupos', jsonb_build_array(current_setting('amu.ga')::bigint))) -> 'mudancas') x));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU07 registro completo
-- ---------------------------------------------------------------------
select set_config('amu.campos', jsonb_build_object(
  'justificativa', 'Troca necessária', 'plano_implementacao', 'Executar o roteiro',
  'plano_teste', 'Conferir depois', 'plano_reversao', 'Voltar o anterior', 'tempo_reversao_minutos', 20,
  'janela_inicio', current_setting('amu.w3_ini'), 'janela_fim', current_setting('amu.w3_fim'),
  'respostas_risco', jsonb_build_object('usuarios', 'menos_de_50', 'indisponibilidade', false,
                                        'historico', 'sucesso', 'reversao', 'testada'))::text, false);
select teste.como(:'raf', 'aal2'); set role authenticated;
select public.registrar_mudanca_completa(current_setting('amu.campos')::jsonb || jsonb_build_object(
  'variante', 'normal', 'titulo', 'AMU R07a normal completa', 'descricao', 'Normal pelo registro completo',
  'grupo_id', current_setting('amu.ga')::bigint, 'responsavel_id', :'raf', 'servico_id', current_setting('amu.s4')::bigint,
  'servicos_afetados', jsonb_build_array(current_setting('amu.s5')::bigint), 'incidente', current_setting('amu.inc_a')));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU07a normal gravada numa transação, com os campos e os serviços',
  (select t.estado = 'rascunho' and m.justificativa = 'Troca necessária' and m.pontuacao_risco is not null
          and exists (select 1 from public.servicos_mudanca sm where sm.mudanca_id = t.id
                         and sm.servico_id = current_setting('amu.s5')::bigint)
     from public.tarefas t join public.mudancas m on m.id = t.id where t.titulo = 'AMU R07a normal completa'));
select teste.ok('AMU07i vínculo relacionado com o INC visível gravado',
  exists (select 1 from public.vinculos_tarefas v join public.tarefas i on i.id = v.destino_id
           where v.origem_id = teste.amu_id('AMU R07a normal completa') and v.tipo = 'relacionado'
             and i.numero = current_setting('amu.inc_a')));
select teste.como(:'raf', 'aal2'); set role authenticated;
select public.registrar_mudanca_completa(current_setting('amu.campos')::jsonb || jsonb_build_object(
  'variante', 'emergencial', 'titulo', 'AMU R07b emergencial completa', 'descricao', 'Certificado vencido',
  'grupo_id', current_setting('amu.ga')::bigint, 'responsavel_id', :'raf', 'servico_id', current_setting('amu.s4')::bigint,
  'justificativa_emergencia', 'Serviço parado para todos'), true);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU07b emergencial completa com p_enviar em aguardando_aprovacao',
  (select estado from public.tarefas where titulo = 'AMU R07b emergencial completa') = 'aguardando_aprovacao');
select teste.como(:'raf', 'aal2'); set role authenticated;
select teste.erro('AMU07c emergencial com conflito e sem justificativa recusada',
  format($q$select public.registrar_mudanca_completa(%L::jsonb || jsonb_build_object(
    'variante', 'emergencial', 'titulo', 'AMU R07c sem ciencia', 'descricao', 'Outra no mesmo servico',
    'grupo_id', %s, 'responsavel_id', %L, 'servico_id', %s, 'justificativa_emergencia', 'Serviço parado'), true)$q$,
    current_setting('amu.campos'), current_setting('amu.ga'), :'raf', current_setting('amu.s4')), '23514');
select teste.ok('AMU07d com a justificativa do conflito passa',
  (public.registrar_mudanca_completa(current_setting('amu.campos')::jsonb || jsonb_build_object(
    'variante', 'emergencial', 'titulo', 'AMU R07d com ciencia', 'descricao', 'Outra no mesmo serviço',
    'grupo_id', current_setting('amu.ga')::bigint, 'responsavel_id', :'raf', 'servico_id', current_setting('amu.s4')::bigint,
    'justificativa_emergencia', 'Serviço parado', 'justificativa_conflito', 'Ciente: a outra é a mesma correção'), true)
   ->> 'estado') = 'aguardando_aprovacao');
select teste.erro('AMU07e grupo alheio dá 42501',
  format($q$select public.registrar_mudanca_completa(jsonb_build_object('variante', 'normal', 'titulo', 'AMU R07e grupo alheio',
    'descricao', 'x', 'grupo_id', %s))$q$, current_setting('amu.gb')), '42501');
select teste.erro('AMU07f INC que a pessoa não vê é recusado',
  format($q$select public.registrar_mudanca_completa(jsonb_build_object('variante', 'normal', 'titulo', 'AMU R07f INC alheio',
    'descricao', 'x', 'grupo_id', %s, 'incidente', %L))$q$, current_setting('amu.ga'), current_setting('amu.inc_b')), 'P0002');
select teste.erro('AMU07g chave fora da lista dá 22023',
  format($q$select public.registrar_mudanca_completa(jsonb_build_object('variante', 'normal', 'titulo', 'AMU R07g chave',
    'descricao', 'x', 'grupo_id', %s, 'risco', 'baixo'))$q$, current_setting('amu.ga')), '22023');
select teste.erro('AMU07h p_enviar na normal dá 22023',
  format($q$select public.registrar_mudanca_completa(jsonb_build_object('variante', 'normal', 'titulo', 'AMU R07h enviar',
    'descricao', 'x', 'grupo_id', %s), true)$q$, current_setting('amu.ga')), '22023');
select teste.erro('AMU07j emergencial sem o questionário recusada',
  format($q$select public.registrar_mudanca_completa((%L::jsonb - 'respostas_risco') || jsonb_build_object(
    'variante', 'emergencial', 'titulo', 'AMU R07j sem questionario', 'descricao', 'x',
    'grupo_id', %s, 'responsavel_id', %L, 'servico_id', %s, 'justificativa_emergencia', 'Serviço parado',
    'janela_inicio', %L, 'janela_fim', %L), true)$q$,
    current_setting('amu.campos'), current_setting('amu.ga'), :'raf', current_setting('amu.s6'),
    current_setting('amu.w2_ini'), current_setting('amu.w2_fim')), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU07k nada gravado nas recusas',
  teste.amu_contar('AMU R07c sem ciencia') + teste.amu_contar('AMU R07e grupo alheio') + teste.amu_contar('AMU R07f INC alheio')
  + teste.amu_contar('AMU R07g chave') + teste.amu_contar('AMU R07h enviar') + teste.amu_contar('AMU R07j sem questionario') = 0);

-- ---------------------------------------------------------------------
-- AMU08 conflito só oculto cobra a ciência
-- ---------------------------------------------------------------------
select teste.como(:'raf', 'aal2'); set role authenticated;
select set_config('amu.a5', teste.amu_chg('AMU A5 portal da rede', current_setting('amu.ga')::bigint, :'raf',
  current_setting('amu.s3')::bigint, current_setting('amu.w2_ini')::timestamptz,
  current_setting('amu.w2_fim')::timestamptz)::text, false);
select teste.erro('AMU08a conflito só oculto: o avanço sem justificativa é recusado',
  format($q$select teste.amu_avancar(%s, 'avaliacao')$q$, current_setting('amu.a5')), '23514');
select teste.ok('AMU08b com a justificativa passa',
  teste.exec(format($q$select teste.amu_avancar(%s, 'avaliacao', 'Ciente: o portal tem outra janela')$q$,
    current_setting('amu.a5'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU09 histórico
-- ---------------------------------------------------------------------
select teste.como(:'raf', 'aal2'); set role authenticated;
select set_config('amu.h_raf', public.ler_historico_de_mudanca(current_setting('amu.a1')::bigint)::text, false);
select teste.ok('AMU09a Rafaela lê a trilha de A1, com a CHG, a mudança, as aprovações e as CTASK',
  (select count(*) > 0 and bool_or(x ->> 'tabela' = 'mudancas') and bool_or(x ->> 'tabela' = 'aprovacoes')
          and bool_or(x ->> 'tabela' = 'tarefas' and x ->> 'registro' like 'CTASK%')
     from jsonb_array_elements(current_setting('amu.h_raf')::jsonb -> 'linhas') x));
select teste.ok('AMU09b nenhuma linha com ip, id_correlacao, origem_integracao_id ou sensivel',
  (select count(*) > 0 and not bool_or(x ?| array['ip', 'id_correlacao', 'origem_integracao_id', 'sensivel', 'antes', 'depois'])
     from jsonb_array_elements(current_setting('amu.h_raf')::jsonb -> 'linhas') x));
select teste.ok('AMU09c campos só da lista fechada',
  (select count(*) > 0
          and bool_and(c ->> 'campo' = any (array['estado', 'titulo', 'descricao', 'grupo_atribuido_id', 'responsavel_id',
                'servico_id', 'prioridade', 'motivo_cancelamento_id', 'observacao_cancelamento', 'tipo_mudanca', 'risco',
                'pontuacao_risco', 'risco_elevado', 'justificativa', 'justificativa_risco', 'plano_implementacao',
                'plano_teste', 'plano_reversao', 'tempo_reversao_minutos', 'justificativa_sem_teste',
                'justificativa_emergencia', 'justificativa_conflito', 'justificativa_fora_do_prazo', 'justificativa_inicio',
                'janela_inicio', 'janela_fim', 'janela_aprovada_inicio', 'janela_aprovada_fim', 'excecao_congelamento',
                'resultado', 'motivo_reversao', 'licoes', 'inicio_real', 'fim_real', 'nivel', 'conjunto', 'comentario',
                'decidido_em', 'tipo', 'origem_id', 'destino_id']))
     from jsonb_array_elements(current_setting('amu.h_raf')::jsonb -> 'linhas') x
     cross join jsonb_array_elements(x -> 'campos') c));
select teste.como(:'car', 'aal2');
select teste.erro('AMU09d 42501 para quem não lê o interno',
  format('select public.ler_historico_de_mudanca(%s)', current_setting('amu.a1')), '42501');
reset role;
select set_config('request.jwt.claims', '', false);
update public.tarefas set anonimizado_em = now() where id = current_setting('amu.a6')::bigint;
select teste.como(:'raf', 'aal2'); set role authenticated;
select teste.ok('AMU09e CHG anonimizada: as linhas saem sem campos',
  (select count(*) > 0 and bool_and(jsonb_array_length(x -> 'campos') = 0)
     from jsonb_array_elements(public.ler_historico_de_mudanca(current_setting('amu.a6')::bigint) -> 'linhas') x));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU10 grants por OID
-- ---------------------------------------------------------------------
select teste.ok('AMU10a as cinco funções de public fora de anon e service_role, executáveis pela sessão',
  (select count(*) = 5 and not bool_or(has_function_privilege('anon', p.oid, 'execute'))
          and not bool_or(has_function_privilege('service_role', p.oid, 'execute'))
          and bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('ler_mudanca_do_atendimento', 'conferir_janela_de_mudanca',
                        'calendario_de_mudancas_do_atendimento', 'ler_historico_de_mudanca', 'registrar_mudanca_completa')));
select teste.ok('AMU10b privado.aprova_a_mudanca só para a sessão; as auxiliares novas para ninguém',
  (select count(*) = 1 and not bool_or(has_function_privilege('anon', p.oid, 'execute'))
          and not bool_or(has_function_privilege('service_role', p.oid, 'execute'))
          and bool_and(has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'privado' and p.proname = 'aprova_a_mudanca')
  and (select count(*) = 2 and not bool_or(has_function_privilege('anon', p.oid, 'execute')
                                           or has_function_privilege('authenticated', p.oid, 'execute')
                                           or has_function_privilege('service_role', p.oid, 'execute'))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'privado'
      and p.proname in ('filtro_de_calendario_invalido', 'colunas_do_historico_de_mudanca')));

-- ---------------------------------------------------------------------
-- AMU11 linha de mudancas e de problemas pela Data API
-- ---------------------------------------------------------------------
select teste.como(:'sol', 'aal2'); set role authenticated;
select teste.ok('AMU11a o participante comum não lê a linha de mudancas',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 0
  and (select count(*) from public.tarefas where id = current_setting('amu.a1')::bigint) = 1);
select teste.ok('AMU11b o participante comum não lê a linha de problemas',
  (select count(*) from public.problemas where id = current_setting('amu.prb')::bigint) = 0
  and (select count(*) from public.tarefas where id = current_setting('amu.prb')::bigint) = 1);
select teste.como(:'joa', 'aal2');
select teste.ok('AMU11c a aprovadora titular lê A1 e não A2',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 1
  and (select count(*) from public.mudancas where id = current_setting('amu.a2')::bigint) = 0);
select teste.ok('AMU11e a titular lê A4 depois da decisão do delegado',
  (select count(*) from public.mudancas where id = current_setting('amu.a4')::bigint) = 1);
select teste.como(:'den', 'aal2');
select teste.ok('AMU11d o delegado lê A1 pela delegação',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 1);
select teste.como(:'raf', 'aal2');
select teste.ok('AMU11f quem atende lê A1',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 1);
select teste.como(:'car', 'aal2');
select teste.ok('AMU11g o agente da CTASK de outro grupo não lê a linha de A1',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 0
  and (select count(*) from public.tarefas where id = current_setting('amu.a1')::bigint) = 1);
select teste.como(:'ana', 'aal2');
select teste.ok('AMU11h o administrador lê A1 e B1',
  (select count(*) from public.mudancas
    where id in (current_setting('amu.a1')::bigint, current_setting('amu.b1')::bigint)) = 2);
select teste.como(:'uli', 'aal2');
select teste.ok('AMU11i o auditor lê A1',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 1);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU12 cópias de 100300
-- ---------------------------------------------------------------------
select teste.como(:'raf', 'aal2'); set role authenticated;
select teste.ok('AMU12a conflitos_da_mudanca de A1: A2 dentro, B1 e D1 fora',
  public.conflitos_da_mudanca(current_setting('amu.a1')::bigint) @> jsonb_build_array(jsonb_build_object('id', current_setting('amu.a2')::bigint))
  and not (public.conflitos_da_mudanca(current_setting('amu.a1')::bigint) @> jsonb_build_array(jsonb_build_object('id', current_setting('amu.b1')::bigint)))
  and not (public.conflitos_da_mudanca(current_setting('amu.a1')::bigint) @> jsonb_build_array(jsonb_build_object('id', current_setting('amu.d1')::bigint))));
select teste.ok('AMU12c calendário antigo de Rafaela sem D1 e com A1',
  (select bool_or((x ->> 'id')::bigint = current_setting('amu.a1')::bigint)
          and not bool_or((x ->> 'id')::bigint = current_setting('amu.d1')::bigint)
     from jsonb_array_elements(public.calendario_mudancas(current_setting('amu.w_ini')::timestamptz - interval '1 day',
                                                          current_setting('amu.w_ini')::timestamptz + interval '6 days') -> 'mudancas') x));
select teste.ok('AMU12d chaves do calendário antigo e dos conflitos conferem com os esquemas estritos',
  (select bool_and((select array_agg(k order by k collate "C") from jsonb_object_keys(x) k)
                   = array['conflito', 'congelamento', 'estado', 'excecao_congelamento', 'id', 'janela_fim', 'janela_inicio',
                           'numero', 'risco', 'servicos', 'titulo', 'variante'])
     from jsonb_array_elements(public.calendario_mudancas(current_setting('amu.w_ini')::timestamptz - interval '1 day',
                                                          current_setting('amu.w_ini')::timestamptz + interval '6 days') -> 'mudancas') x)
  and (select bool_and((select array_agg(k order by k collate "C") from jsonb_object_keys(x) k)
                   = array['estado', 'id', 'janela_fim', 'janela_inicio', 'numero', 'titulo'])
     from jsonb_array_elements(public.conflitos_da_mudanca(current_setting('amu.a1')::bigint)) x));
select teste.como(:'car', 'aal2');
select teste.ok('AMU12b calendário antigo: risco nulo e conflito falso para quem não lê o interno',
  (select count(*) = 1 and bool_and(x -> 'risco' = 'null'::jsonb and not (x ->> 'conflito')::boolean)
     from jsonb_array_elements(public.calendario_mudancas(current_setting('amu.w_ini')::timestamptz - interval '1 day',
                                                          current_setting('amu.w_ini')::timestamptz + interval '6 days') -> 'mudancas') x
    where (x ->> 'id')::bigint = current_setting('amu.a1')::bigint));
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU13 guarda entre lotes
-- ---------------------------------------------------------------------
select teste.como(:'raf', 'aal2'); set role authenticated;
select set_config('amu.r1', teste.amu_chg('AMU R1 telefonia real', current_setting('amu.ga')::bigint, :'raf',
  current_setting('amu.s2')::bigint, current_setting('amu.w_ini')::timestamptz,
  current_setting('amu.w_fim')::timestamptz)::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU13a R1 sem conflito com D3 (mesmo serviço e janela, outro lote)',
  cardinality(privado.conflitos_mudanca(current_setting('amu.r1')::bigint)) = 0);
select teste.como(:'raf', 'aal2'); set role authenticated;
select teste.ok('AMU13b R1 avança sem justificativa',
  teste.exec(format($q$select teste.amu_avancar(%s, 'avaliacao')$q$, current_setting('amu.r1'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU13c A1 e A2 continuam em conflito',
  current_setting('amu.a2')::bigint = any (privado.conflitos_mudanca(current_setting('amu.a1')::bigint))
  and cardinality(privado.conflitos_mudanca(current_setting('amu.a1')::bigint)) > 0);

-- ---------------------------------------------------------------------
-- AMU14 limite da conferência
-- ---------------------------------------------------------------------
select teste.como(:'tia', 'aal2'); set role authenticated;
select teste.ok('AMU14 sessenta conferências de Tiago no minuto passam',
  (select count(*) from generate_series(1, 60) g
    where public.conferir_janela_de_mudanca(array[current_setting('amu.s5')::bigint],
            current_setting('amu.w3_ini')::timestamptz, current_setting('amu.w3_fim')::timestamptz) is not null) = 60);
select teste.erro('AMU14a a 61ª conferência no minuto dá 54000',
  format($q$select public.conferir_janela_de_mudanca(array[%s]::bigint[], %L::timestamptz, %L::timestamptz)$q$,
    current_setting('amu.s5'), current_setting('amu.w3_ini'), current_setting('amu.w3_fim')), '54000');
select teste.como(:'raf', 'aal2');
select teste.ok('AMU14b outra pessoa continua conferindo',
  public.conferir_janela_de_mudanca(array[current_setting('amu.s5')::bigint],
    current_setting('amu.w3_ini')::timestamptz, current_setting('amu.w3_fim')::timestamptz) is not null);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU15 guarda das quatro leituras
-- ---------------------------------------------------------------------
update public.instalacao set mfa_obrigatorio_papeis = array['agente'];
select teste.como(:'lara', 'aal1'); set role authenticated;
select teste.erro('AMU15a aal1 com o segundo fator exigido: leitura',
  format('select public.ler_mudanca_do_atendimento(%s)', current_setting('amu.a1')), '42501');
select teste.erro('AMU15b aal1 com o segundo fator exigido: conferência',
  format($q$select public.conferir_janela_de_mudanca(array[%s]::bigint[], %L::timestamptz, %L::timestamptz)$q$,
    current_setting('amu.s1'), current_setting('amu.w_ini'), current_setting('amu.w_fim')), '42501');
select teste.erro('AMU15c aal1 com o segundo fator exigido: calendário',
  $q$select public.calendario_de_mudancas_do_atendimento(now(), now() + interval '7 days', '{}')$q$, '42501');
select teste.erro('AMU15d aal1 com o segundo fator exigido: histórico',
  format('select public.ler_historico_de_mudanca(%s)', current_setting('amu.a1')), '42501');
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set mfa_obrigatorio_papeis = current_setting('amu.mfa')::text[];
select teste.como(:'ana', 'aal2'); set role authenticated;
select teste.erro('AMU15e sem papel de atendimento: leitura',
  format('select public.ler_mudanca_do_atendimento(%s)', current_setting('amu.a1')), '42501');
select teste.erro('AMU15f sem papel de atendimento: conferência',
  format($q$select public.conferir_janela_de_mudanca(array[%s]::bigint[], %L::timestamptz, %L::timestamptz)$q$,
    current_setting('amu.s1'), current_setting('amu.w_ini'), current_setting('amu.w_fim')), '42501');
select teste.erro('AMU15g sem papel de atendimento: calendário',
  $q$select public.calendario_de_mudancas_do_atendimento(now(), now() + interval '7 days', '{}')$q$, '42501');
select teste.erro('AMU15h sem papel de atendimento: histórico',
  format('select public.ler_historico_de_mudanca(%s)', current_setting('amu.a1')), '42501');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('AMU15i mfa_obrigatorio_papeis de volta ao valor inicial',
  (select mfa_obrigatorio_papeis::text from public.instalacao) = current_setting('amu.mfa'));

-- ---------------------------------------------------------------------
-- AMU16 registro sensível nunca à pessoa delegada (R0290-04; Prova 316, e a
-- AMU17 abaixo, Prova 317). Fica no fim:
-- torna A1 sensível e devolve. Denise é delegada de Joana; A1 tem APR de
-- Joana que a delegação cobre (AMU11d).
-- ---------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '', false);
update public.tarefas set sensivel = true, grupo_restrito_id = current_setting('amu.ga')::bigint
 where id = current_setting('amu.a1')::bigint;
select teste.ok('AMU16a a delegação de Denise cobre uma APR de Joana em A1 (controle)',
  (select bool_or(privado.delegacao_cobre(:'den', a.aprovador_id, a.id)) from public.aprovacoes a
    where a.tarefa_id = current_setting('amu.a1')::bigint and a.aprovador_id = :'joa'));
select teste.como(:'den', 'aal2'); set role authenticated;
select teste.ok('AMU16b a delegada não lê a linha de mudancas da CHG sensível, nem a visão do aprovador',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 0
  and coalesce(public.ler_mudanca_do_atendimento(current_setting('amu.a1')::bigint) ->> 'visao', 'resumo') = 'resumo');
select teste.como(:'joa', 'aal2');
select teste.ok('AMU16c a titular continua lendo a linha da CHG sensível',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
update public.tarefas set sensivel = false, grupo_restrito_id = null where id = current_setting('amu.a1')::bigint;
select teste.como(:'den', 'aal2'); set role authenticated;
select teste.ok('AMU16d sem o sensível a delegada volta a ler',
  (select count(*) from public.mudancas where id = current_setting('amu.a1')::bigint) = 1);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- AMU17 o Histórico não entrega o id de registro invisível (R0290-05)
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, grupo_atribuido_id, solicitante_id) values
 ('incidente', 'novo', 'AMU INC oculto', 'Só o grupo B', current_setting('amu.gb')::bigint, :'sol');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'AMU INC oculto';
commit;
update public.tarefas set sensivel = true, grupo_restrito_id = current_setting('amu.gb')::bigint where titulo = 'AMU INC oculto';
select set_config('amu.oculto', (select id::text from public.tarefas where titulo = 'AMU INC oculto'), false);
select set_config('amu.visivel', (select id::text from public.tarefas where titulo = 'AMU INC do grupo A'), false);
-- Nas duas pontas: a CHG como destino e como origem.
insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values
 (current_setting('amu.oculto')::bigint, current_setting('amu.a1')::bigint, 'relacionado'),
 (current_setting('amu.a1')::bigint, current_setting('amu.oculto')::bigint, 'relacionado'),
 (current_setting('amu.visivel')::bigint, current_setting('amu.a1')::bigint, 'relacionado');
select teste.ok('AMU17a a trilha guarda os três vínculos (controle)',
  (select count(*) from public.auditoria a where a.tabela = 'vinculos_tarefas' and a.operacao = 'INSERT'
      and (a.depois ->> 'origem_id' in (current_setting('amu.oculto'), current_setting('amu.visivel'))
           or a.depois ->> 'destino_id' = current_setting('amu.oculto'))) = 3);
select teste.como(:'raf', 'aal2'); set role authenticated;
select set_config('amu.h_vin', public.ler_historico_de_mudanca(current_setting('amu.a1')::bigint)::text, false);
select teste.ok('AMU17b quem não vê o incidente não recebe o id dele no Histórico',
  (select count(*) from public.tarefas where id = current_setting('amu.oculto')::bigint) = 0
  and not exists (
    select 1 from jsonb_array_elements(current_setting('amu.h_vin')::jsonb -> 'linhas') x
     cross join jsonb_array_elements(x -> 'campos') c
     where x ->> 'tabela' = 'vinculos_tarefas' and c ->> 'campo' in ('origem_id', 'destino_id')
       and current_setting('amu.oculto') in (c ->> 'antes', c ->> 'depois')));
select teste.ok('AMU17c o vínculo com o incidente visível continua na trilha',
  exists (
    select 1 from jsonb_array_elements(current_setting('amu.h_vin')::jsonb -> 'linhas') x
     cross join jsonb_array_elements(x -> 'campos') c
     where x ->> 'tabela' = 'vinculos_tarefas' and c ->> 'campo' = 'origem_id'
       and c ->> 'depois' = current_setting('amu.visivel')));
reset role;
select set_config('request.jwt.claims', '', false);
