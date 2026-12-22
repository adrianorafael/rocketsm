-- =====================================================================
-- Spec 0004: núcleo de registros no banco (REG01 em diante).
-- Migrações 20261205150000 (grafo de estados, carimbos, eventos, vínculos)
-- e 20261205150100 (RPCs). Roda depois da bateria, dos ataques e de
-- autenticacao.sql, só no modo de migrações e só se as migrações existem.
-- Fixtures próprias, com ids que os outros arquivos não usam.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set ag_a  'b0000000-0000-0000-0000-000000000001'
\set ag_b  'b0000000-0000-0000-0000-000000000002'
\set sol   'b0000000-0000-0000-0000-000000000003'
\set outro 'b0000000-0000-0000-0000-000000000004'
\set corr  'b0000000-0000-0000-0000-0000000000cc'

reset role;
select set_config('request.jwt.claims', '', false);
insert into auth.users (id, email) values
 (:'ag_a', 'ag.a.reg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ag_b', 'ag.b.reg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'sol.reg@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'outro', 'outro.reg@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email) select id, split_part(email, '@', 1), email from auth.users
 where id in (:'ag_a', :'ag_b', :'sol', :'outro');
insert into public.papeis_usuario (usuario_id, papel) values (:'ag_a', 'agente'), (:'ag_b', 'agente'), (:'outro', 'agente');
insert into public.grupos (nome) values ('Registros A'), ('Registros B'), ('Registros C');
select set_config('reg.ga', (select id::text from public.grupos where nome = 'Registros A'), false);
select set_config('reg.gb', (select id::text from public.grupos where nome = 'Registros B'), false);
select set_config('reg.gc', (select id::text from public.grupos where nome = 'Registros C'), false);
insert into public.membros_grupo (grupo_id, usuario_id) values
 (current_setting('reg.ga')::bigint, :'ag_a'), (current_setting('reg.gb')::bigint, :'ag_b'),
 (current_setting('reg.gc')::bigint, :'outro');
select set_config('reg.motivo_ag', (select id::text from public.motivos_cancelamento
  where tipo = 'incidente' and rotulo = 'Aberto em duplicidade'), false);
select set_config('reg.motivo_sol', (select id::text from public.motivos_cancelamento
  where tipo = 'incidente' and rotulo = 'Não preciso mais'), false);

-- ---------------------------------------------------------------------
-- Grafo de estados no banco (RF-N05)
-- ---------------------------------------------------------------------
select teste.erro('REG01 nem o dono insere INC fora do estado inicial',
  $q$with t as (insert into public.tarefas (tipo, estado, titulo) values ('incidente', 'resolvido', 'INC REG01') returning id)
     insert into public.incidentes (id) select id from t$q$, '23514');
select teste.erro('REG02 nem o dono insere aprovacao ja decidida',
  $q$insert into public.aprovacoes (tarefa_id, aprovador_id, estado, decidido_em) values (7, '00000000-0000-0000-0000-00000000000e', 'aprovada', now())$q$,
  '23514');
select teste.ok('REG03 grafo tem 161 arestas e leitura so por logado',
  (select count(*) from public.transicoes_estado) = 161
  and not has_table_privilege('anon', 'public.transicoes_estado', 'select')
  and not has_table_privilege('authenticated', 'public.transicoes_estado', 'insert'));

-- Spec 0024, desvio 1: resolver pela sessão exige categoria no banco.
insert into public.categorias_registro (tipo, nome) values ('incidente', 'Categoria REG da spec 0024');
select set_config('reg.cat', (select id::text from public.categorias_registro where nome = 'Categoria REG da spec 0024'), false);
-- Agente A registra um INC pela RPC.
select teste.como(:'ag_a'); set role authenticated;
select teste.ok('REG04 agente registra INC pela RPC: novo, canal agente, prioridade da matriz',
  teste.exec(format($q$select public.registrar_incidente('Impressora REG do RH sem toner', 'Sem impressão desde cedo',
    %L, 'medio', 'media', %s, %s, null, null, null, %L)$q$, :'sol', current_setting('reg.ga'), current_setting('reg.cat'), :'corr')) = 1);
reset role;
select set_config('reg.inc', (select id::text from public.tarefas where titulo = 'Impressora REG do RH sem toner'), false);
select teste.ok('REG05 INC nasce novo, P3, aberto pelo agente, com evento criado publico e correlacao',
  (select estado = 'novo' and prioridade = 'P3' and canal_abertura = 'agente' and aberto_por_id = :'ag_a'
          and solicitante_id = :'sol' and fechado_em is null and versao = 1
     from public.tarefas where id = current_setting('reg.inc')::bigint)
  and (select count(*) from public.eventos_atividade
        where tarefa_id = current_setting('reg.inc')::bigint and tipo_evento = 'criado' and visibilidade = 'publica'
          and despachado_em is null and id_correlacao = :'corr') = 1);

select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG07 versao antiga recusada (conflito)',
  format($q$select public.mudar_estado_registro(%s, 99, 'em_atendimento')$q$, current_setting('reg.inc')), '40001');
select teste.ok('REG08 novo para em_espera com motivo pela RPC',
  teste.exec(format($q$select public.mudar_estado_registro(%s, 1, 'em_espera', 'aguardando_usuario')$q$,
    current_setting('reg.inc'))) = 1);
select teste.ok('REG09 carimbo forjado pelo cliente e ignorado',
  teste.exec(format($q$update public.tarefas set fechado_em = '2000-01-01', resolvido_em = '2000-01-01' where id = %s$q$,
    current_setting('reg.inc'))) = 1
  and (select fechado_em is null and resolvido_em is null from public.tarefas where id = current_setting('reg.inc')::bigint));
reset role;
select teste.ok('REG10 evento estado_alterado publico com motivo nos dados, sem corpo de nota',
  (select count(*) from public.eventos_atividade
    where tarefa_id = current_setting('reg.inc')::bigint and tipo_evento = 'estado_alterado' and visibilidade = 'publica'
      and dados ->> 'para' = 'em_espera' and dados ->> 'motivo_espera' = 'aguardando_usuario') = 1);

-- ---------------------------------------------------------------------
-- Resolver, recusar, confirmar (RF-N13, RF-N14)
-- ---------------------------------------------------------------------
select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG11 codigo so do sistema recusado ao resolver',
  format($q$select public.resolver_incidente(%s, 3, 'resolvido_pela_origem', 'Toner trocado e impressora testada')$q$,
    current_setting('reg.inc')), '22023');
select teste.erro('REG12 solucao curta recusada',
  format($q$select public.resolver_incidente(%s, 3, 'resolvido_definitivo', 'curta')$q$, current_setting('reg.inc')), '22023');
select teste.ok('REG13 resolve com codigo e solucao: nota publica Solucao e prazo de confirmacao',
  teste.exec(format($q$select public.resolver_incidente(%s, 3, 'resolvido_definitivo', 'Toner trocado e impressora testada')$q$,
    current_setting('reg.inc'))) = 1);
reset role;
select teste.ok('REG14 resolvido com resolvido_em, codigo, autor e nota publica',
  (select estado = 'resolvido' and resolvido_em is not null and fechado_em is null and motivo_espera is null
     from public.tarefas where id = current_setting('reg.inc')::bigint)
  and (select codigo_resolucao = 'resolvido_definitivo' and resolvido_por_id = :'ag_a' and confirmacao_prazo_em > now()
         from public.incidentes where id = current_setting('reg.inc')::bigint)
  and (select count(*) from public.notas_publicas
        where tarefa_id = current_setting('reg.inc')::bigint and corpo = 'Solução: Toner trocado e impressora testada') = 1);

-- RF-081 admite resolvido para cancelado; o workflow, não (spec 0004, seção 7).
-- Se o banco aceitasse, o erro P0001 do fim desfaz a mudança e a verificação
-- falha sem estragar as seguintes (provar-regressao.sh, prova 2).
select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG06 Data API: resolvido para cancelado recusado pelo banco',
  format($q$do $d$ begin
    update public.tarefas set estado = 'cancelado' where id = %s;
    raise exception 'o banco aceitou a transição';
  end $d$$q$, current_setting('reg.inc')), '23514');
reset role;
select teste.como(:'outro'); set role authenticated;
select teste.ok('REG15 estranho nao recebe contexto do registro', public.contexto_de_acao(current_setting('reg.inc')::bigint) is null);
select teste.erro('REG16 estranho nao responde a solucao do INC alheio',
  format($q$select public.responder_solucao_incidente(%s, 4, true)$q$, current_setting('reg.inc')), 'P0002');
select teste.como(:'sol'); set role authenticated;
select teste.ok('REG17 solicitante recebe contexto sem os sinais internos',
  (select (c ->> 'eh_solicitante')::boolean and not (c ->> 'pode_ler_interno')::boolean
          and c -> 'grupo_atribuido_id' = 'null'::jsonb and c -> 'filhas_abertas' = 'null'::jsonb
          and c -> 'tem_problema_vinculado' = 'null'::jsonb
     from public.contexto_de_acao(current_setting('reg.inc')::bigint) c));
select teste.erro('REG18 solicitante nao muda estado pela RPC do agente',
  format($q$select public.mudar_estado_registro(%s, 4, 'fechado')$q$, current_setting('reg.inc')), 'P0002');
select teste.erro('REG19 recusar a solucao exige motivo',
  format($q$select public.responder_solucao_incidente(%s, 4, false, '  ')$q$, current_setting('reg.inc')), '22023');
select teste.ok('REG20 solicitante diz que nao resolveu: reabre com nota publica',
  teste.exec(format($q$select public.responder_solucao_incidente(%s, 4, false, 'A impressora voltou a falhar')$q$,
    current_setting('reg.inc'))) = 1);
select teste.ok('REG21 solicitante nao ve evento interno do proprio INC e ve os publicos',
  (select count(*) filter (where visibilidade = 'interna') = 0 and count(*) filter (where visibilidade = 'publica') >= 4
     from public.eventos_atividade where tarefa_id = current_setting('reg.inc')::bigint));
reset role;
select teste.ok('REG22 reabertura soma 1, limpa resolvido_em e grava a nota do solicitante',
  (select estado = 'em_atendimento' and reaberturas = 1 and resolvido_em is null
     from public.tarefas where id = current_setting('reg.inc')::bigint)
  and (select count(*) from public.notas_publicas
        where tarefa_id = current_setting('reg.inc')::bigint and autor_id = :'sol' and corpo = 'A impressora voltou a falhar') = 1);

select teste.como(:'ag_a'); set role authenticated;
select teste.exec(format($q$select public.resolver_incidente(%s, 5, 'resolvido_definitivo', 'Fusor trocado pelo fornecedor')$q$,
  current_setting('reg.inc')));
select teste.como(:'sol'); set role authenticated;
select teste.ok('REG23 solicitante confirma a solucao: fechado',
  teste.exec(format($q$select public.responder_solucao_incidente(%s, 6, true)$q$, current_setting('reg.inc'))) = 1);
select teste.erro('REG24 nota publica em registro encerrado recusada (RN-011)',
  format($q$select public.adicionar_nota(%s, 'Obrigado', false)$q$, current_setting('reg.inc')), '23514');
reset role;
select teste.ok('REG25 fechado com fechado_em e resolvido_em mantido',
  (select estado = 'fechado' and fechado_em is not null and resolvido_em is not null
     from public.tarefas where id = current_setting('reg.inc')::bigint));
select teste.erro('REG26 nem o dono tira o INC de fechado',
  format($q$update public.tarefas set estado = 'em_atendimento' where id = %s$q$, current_setting('reg.inc')), '23514');

-- ---------------------------------------------------------------------
-- Atribuição (RF-N09, RN-006 a RN-009)
-- ---------------------------------------------------------------------
select teste.como(:'ag_a'); set role authenticated;
select teste.exec(format($q$select public.registrar_incidente('Notebook REG sem rede', 'Cabo e Wi-Fi sem conexão',
  %L, 'baixo', 'alta', %s)$q$, :'sol', current_setting('reg.ga')));
reset role;
select set_config('reg.inc2', (select id::text from public.tarefas where titulo = 'Notebook REG sem rede'), false);
select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG27 responsavel fora do grupo recusado',
  format($q$select public.atribuir_registro(%s, 1, %s, %L)$q$, current_setting('reg.inc2'), current_setting('reg.ga'), :'ag_b'),
  '22023');
select teste.erro('REG28 trocar de grupo sem motivo recusado',
  format($q$select public.atribuir_registro(%s, 1, %s, %L)$q$, current_setting('reg.inc2'), current_setting('reg.gb'), :'ag_b'),
  '22023');
select teste.ok('REG29 transfere para grupo de que nao e membro, com motivo (RN-009)',
  (select (r ->> 'visivel')::boolean = false from public.atribuir_registro(current_setting('reg.inc2')::bigint, 1,
     current_setting('reg.gb')::bigint, :'ag_b', 'Problema de rede é da equipe B') r));
reset role;
select teste.ok('REG30 reatribuicao conta e o evento interno leva o motivo',
  (select reatribuicoes = 1 and grupo_atribuido_id = current_setting('reg.gb')::bigint and responsavel_id = :'ag_b'
     from public.tarefas where id = current_setting('reg.inc2')::bigint)
  and (select count(*) from public.eventos_atividade
        where tarefa_id = current_setting('reg.inc2')::bigint and tipo_evento = 'atribuido' and visibilidade = 'interna'
          and dados ->> 'motivo' = 'Problema de rede é da equipe B') = 1
  and current_setting('feedsm.motivo_reatribuicao', true) is distinct from 'Problema de rede é da equipe B');
select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG31 depois da transferencia o agente A nao altera mais',
  format($q$select public.mudar_estado_registro(%s, 2, 'em_atendimento')$q$, current_setting('reg.inc2')), 'P0002');

-- ---------------------------------------------------------------------
-- Tarefa filha, notas e cancelamento em cascata (RF-N10, RF-N11, RF-N15)
-- ---------------------------------------------------------------------
select teste.como(:'ag_b'); set role authenticated;
select teste.ok('REG32 agente B cria ITASK para o grupo C',
  teste.exec(format($q$select public.criar_tarefa_filha(%s, 'Trocar ponto de rede REG', 'Sala 12', %s, %L)$q$,
    current_setting('reg.inc2'), current_setting('reg.gc'), :'outro')) = 1);
reset role;
select set_config('reg.itask', (select id::text from public.tarefas where titulo = 'Trocar ponto de rede REG'), false);
select teste.ok('REG33 ITASK nasce aberta, filha do INC, com evento criado interno',
  (select tipo = 'tarefa_incidente' and estado = 'aberta' and pai_id = current_setting('reg.inc2')::bigint
     from public.tarefas where id = current_setting('reg.itask')::bigint)
  and (select count(*) from public.eventos_atividade
        where tarefa_id = current_setting('reg.itask')::bigint and tipo_evento = 'criado' and visibilidade = 'interna') = 1);
select teste.como(:'ag_b'); set role authenticated;
select teste.erro('REG34 nota publica em tarefa filha recusada (RN-368)',
  format($q$select public.adicionar_nota(%s, 'Aviso', false)$q$, current_setting('reg.itask')), '42501');
select teste.ok('REG35 nota privada no INC por quem atende',
  teste.exec(format($q$select public.adicionar_nota(%s, 'Senha do switch REG-ZZ-77', true)$q$, current_setting('reg.inc2'))) = 1);
select teste.como(:'sol'); set role authenticated;
select teste.erro('REG36 solicitante nao escreve nota privada',
  format($q$select public.adicionar_nota(%s, 'x', true)$q$, current_setting('reg.inc2')), '42501');
select teste.ok('REG37 solicitante nao le a nota privada nem o evento dela',
  (select count(*) from public.notas_privadas where tarefa_id = current_setting('reg.inc2')::bigint) = 0
  and (select count(*) from public.eventos_atividade
        where tarefa_id = current_setting('reg.inc2')::bigint and tipo_evento = 'nota_privada') = 0);
reset role;
select teste.ok('REG38 evento de nota privada e interno e nao leva o corpo',
  (select count(*) from public.eventos_atividade
    where tarefa_id = current_setting('reg.inc2')::bigint and tipo_evento = 'nota_privada' and visibilidade = 'interna'
      and dados ? 'nota_id') = 1
  and not exists (select 1 from public.eventos_atividade where resumo like '%REG-ZZ-77%' or dados::text like '%REG-ZZ-77%'));

select teste.como(:'sol'); set role authenticated;
select teste.erro('REG39 motivo de cancelamento de uso do agente recusado ao solicitante',
  format($q$select public.cancelar_meu_incidente(%s, 2, %s)$q$, current_setting('reg.inc2'), current_setting('reg.motivo_ag')),
  '22023');
select teste.ok('REG40 solicitante cancela o proprio INC antes de resolvido',
  teste.exec(format($q$select public.cancelar_meu_incidente(%s, 2, %s)$q$, current_setting('reg.inc2'),
    current_setting('reg.motivo_sol'))) = 1);
reset role;
select teste.ok('REG41 cancelar o INC cancela a ITASK aberta de outro grupo',
  (select estado = 'cancelado' and motivo_cancelamento_id = current_setting('reg.motivo_sol')::bigint and fechado_em is not null
     from public.tarefas where id = current_setting('reg.inc2')::bigint)
  and (select estado = 'cancelada' and fechado_em is not null from public.tarefas where id = current_setting('reg.itask')::bigint));
select teste.como(:'ag_b'); set role authenticated;
select teste.erro('REG42 registro encerrado nao aceita tarefa filha',
  format($q$select public.criar_tarefa_filha(%s, 'Outra tarefa', null, %s)$q$, current_setting('reg.inc2'), current_setting('reg.gb')),
  '23514');
reset role;

-- Cancelamento pelo agente com motivo (RF-N15)
select teste.como(:'ag_a'); set role authenticated;
select teste.exec(format($q$select public.registrar_incidente('Monitor REG piscando', 'Monitor da recepção',
  %L, 'baixo', 'baixa', %s)$q$, :'sol', current_setting('reg.ga')));
reset role;
select set_config('reg.inc3', (select id::text from public.tarefas where titulo = 'Monitor REG piscando'), false);
select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG43 agente nao cancela com motivo de uso do solicitante',
  format($q$select public.cancelar_registro(%s, 1, %s)$q$, current_setting('reg.inc3'), current_setting('reg.motivo_sol')), '22023');
select teste.ok('REG44 agente cancela com motivo do agente',
  teste.exec(format($q$select public.cancelar_registro(%s, 1, %s)$q$, current_setting('reg.inc3'),
    current_setting('reg.motivo_ag'))) = 1);
select teste.como(:'sol'); set role authenticated;
select teste.erro('REG45 solicitante nao cancela INC ja cancelado',
  format($q$select public.cancelar_meu_incidente(%s, 2, %s)$q$, current_setting('reg.inc3'), current_setting('reg.motivo_sol')),
  '23514');
reset role;

-- ---------------------------------------------------------------------
-- Vínculos (RF-N12)
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id) values
 ('problema', 'novo', 'PRB REG impressoras', current_setting('reg.ga')::bigint),
 ('incidente', 'novo', 'INC REG para vinculo', current_setting('reg.ga')::bigint),
 ('incidente', 'novo', 'INC REG filho', current_setting('reg.ga')::bigint);
insert into public.problemas (id) select id from public.tarefas where titulo = 'PRB REG impressoras';
insert into public.incidentes (id) select id from public.tarefas where titulo in ('INC REG para vinculo', 'INC REG filho');
commit;
select set_config('reg.prb', (select id::text from public.tarefas where titulo = 'PRB REG impressoras'), false);
select set_config('reg.incv', (select id::text from public.tarefas where titulo = 'INC REG para vinculo'), false);
select set_config('reg.incf', (select id::text from public.tarefas where titulo = 'INC REG filho'), false);
select teste.como(:'ag_a'); set role authenticated;
select teste.ok('REG46 INC causado por PRB',
  teste.exec(format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$,
    current_setting('reg.incv'), current_setting('reg.prb'))) = 1);
select teste.erro('REG47 vinculo repetido recusado',
  format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$, current_setting('reg.incv'), current_setting('reg.prb')),
  '23505');
select teste.erro('REG48 resolve so de mudanca para problema',
  format($q$select public.vincular_registros(%s, %s, 'resolve')$q$, current_setting('reg.incv'), current_setting('reg.prb')),
  '23514');
select teste.erro('REG49 duplicado de outro tipo recusado',
  format($q$select public.vincular_registros(%s, %s, 'duplicado_de')$q$, current_setting('reg.incv'), current_setting('reg.prb')),
  '23514');
select teste.ok('REG50 pai_filho entre INCs',
  teste.exec(format($q$select public.vincular_registros(%s, %s, 'pai_filho')$q$,
    current_setting('reg.incv'), current_setting('reg.incf'))) = 1);
select teste.erro('REG51 pai_filho em ciclo recusado',
  format($q$select public.vincular_registros(%s, %s, 'pai_filho')$q$, current_setting('reg.incf'), current_setting('reg.incv')),
  '23514');
select teste.ok('REG52 contexto do agente traz o problema vinculado e o pai',
  (select (c ->> 'tem_problema_vinculado')::boolean and (c ->> 'tem_filhos_por_vinculo')::boolean
     from public.contexto_de_acao(current_setting('reg.incv')::bigint) c)
  and (select (c ->> 'vinculo_pai_id')::bigint = current_setting('reg.incv')::bigint
         from public.contexto_de_acao(current_setting('reg.incf')::bigint) c));
reset role;
select teste.ok('REG53 evento de vinculo interno, com quem vinculou da sessao',
  (select count(*) from public.eventos_atividade
    where tarefa_id = current_setting('reg.incv')::bigint and tipo_evento = 'vinculo' and visibilidade = 'interna'
      and ator_id = :'ag_a') = 2
  and (select bool_and(criado_por = :'ag_a') from public.vinculos_tarefas where origem_id = current_setting('reg.incv')::bigint));

-- RN-021 (migração 20261206100000): um INC aponta no máximo um PRB pelo
-- causado_por; CHG fora do limite; vários INC para o mesmo PRB.
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id) values
 ('problema', 'novo', 'PRB REG segundo problema', current_setting('reg.ga')::bigint),
 ('mudanca', 'rascunho', 'CHG REG causadora', current_setting('reg.ga')::bigint);
insert into public.problemas (id) select id from public.tarefas where titulo = 'PRB REG segundo problema';
insert into public.mudancas (id, tipo_mudanca) select id, 'normal' from public.tarefas where titulo = 'CHG REG causadora';
commit;
select set_config('reg.prb2', (select id::text from public.tarefas where titulo = 'PRB REG segundo problema'), false);
select set_config('reg.chgc', (select id::text from public.tarefas where titulo = 'CHG REG causadora'), false);
-- Spec 0024, desvio 2 (RN-023): a CHG causadora precisa estar em implementação.
set session_replication_role = replica;
update public.tarefas set estado = 'em_implementacao' where id = current_setting('reg.chgc')::bigint;
set session_replication_role = origin;
select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG60 RN-021: segundo PRB para o mesmo INC recusado',
  format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$, current_setting('reg.incv'), current_setting('reg.prb2')),
  '23514');
select teste.ok('REG61 RN-021: INC com PRB tambem causado por CHG',
  teste.exec(format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$,
    current_setting('reg.incv'), current_setting('reg.chgc'))) = 1);
select teste.ok('REG62 RN-021: varios INC para o mesmo PRB',
  teste.exec(format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$,
    current_setting('reg.incf'), current_setting('reg.prb'))) = 1);
reset role;
select teste.erro('REG63 RN-021: nem o dono grava o segundo PRB direto na tabela',
  format($q$insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, %s, 'causado_por')$q$,
    current_setting('reg.incf'), current_setting('reg.prb2')),
  '23514');
select teste.ok('REG64 RN-021: um causado_por para PRB por INC, nada gravado a mais',
  (select count(*) from public.vinculos_tarefas v join public.tarefas d on d.id = v.destino_id
    where v.tipo = 'causado_por' and d.tipo = 'problema'
      and v.origem_id in (current_setting('reg.incv')::bigint, current_setting('reg.incf')::bigint)) = 2
  and not exists (select 1 from public.vinculos_tarefas where destino_id = current_setting('reg.prb2')::bigint));

-- ---------------------------------------------------------------------
-- Mudança: CTASK com fase e grafo por variante
-- ---------------------------------------------------------------------
begin;
insert into public.tarefas (tipo, estado, titulo, grupo_atribuido_id) values
 ('mudanca', 'rascunho', 'CHG REG padrao', current_setting('reg.ga')::bigint);
-- Spec 0009 (RN-252): a padrão nasce de um modelo ativo. Sem a migração
-- dela (provar-regressao.sh), a coluna não existe e vale o insert antigo.
do $$
begin
  if to_regclass('public.modelos_mudanca') is null then
    insert into public.mudancas (id, tipo_mudanca) select id, 'padrao' from public.tarefas where titulo = 'CHG REG padrao';
  else
    -- Completa, para que REG54 dependa só do grafo (Prova 2): a guarda de
    -- dados da spec 0009 recusaria a CHG incompleta mesmo sem ele.
    insert into public.servicos (nome) values ('Servico REG padrao');
    update public.tarefas
       set descricao = 'Aplicar o pacote', responsavel_id = 'b0000000-0000-0000-0000-000000000001',
           servico_id = (select id from public.servicos where nome = 'Servico REG padrao')
     where titulo = 'CHG REG padrao';
    execute $q$
      with m as (
        insert into public.modelos_mudanca (nome, plano_implementacao, plano_teste, plano_reversao,
                                            tempo_reversao_minutos, janela_maxima_minutos, situacao)
        values ('Modelo REG', 'Aplicar', 'Testar', 'Voltar', 30, 120, 'ativo') returning id)
      insert into public.mudancas (id, tipo_mudanca, modelo_id, justificativa, plano_implementacao, plano_teste,
                                   plano_reversao, tempo_reversao_minutos, janela_inicio, janela_fim)
      select t.id, 'padrao', m.id, 'Rotina', 'Aplicar', 'Testar', 'Voltar', 30,
             now() + interval '2 days', now() + interval '2 days 1 hour'
        from public.tarefas t, m where t.titulo = 'CHG REG padrao'$q$;
  end if;
end;
$$;
commit;
select set_config('reg.chg', (select id::text from public.tarefas where titulo = 'CHG REG padrao'), false);
select teste.erro('REG54 mudanca padrao nao vai a avaliacao (grafo por variante)',
  format($q$update public.tarefas set estado = 'avaliacao' where id = %s$q$, current_setting('reg.chg')), '23514');
select teste.como(:'ag_a'); set role authenticated;
select teste.erro('REG55 CTASK sem fase recusada',
  format($q$select public.criar_tarefa_filha(%s, 'Aplicar pacote REG', null, %s)$q$, current_setting('reg.chg'), current_setting('reg.ga')),
  '22023');
select teste.ok('REG56 CTASK com fase nasce com a extensao',
  teste.exec(format($q$select public.criar_tarefa_filha(%s, 'Aplicar pacote REG', null, %s, null, 'implementacao')$q$,
    current_setting('reg.chg'), current_setting('reg.ga'))) = 1);
reset role;
select teste.ok('REG57 extensao da CTASK gravada como a pessoa',
  (select m.fase = 'implementacao' from public.tarefas_mudanca m join public.tarefas t on t.id = m.id
    where t.titulo = 'Aplicar pacote REG'));

-- ---------------------------------------------------------------------
-- Rotina de SLA: um só evento de atribuição ao coordenador (RN-326)
-- ---------------------------------------------------------------------
select teste.ok('REG58 atribuicao por violacao de SLA gera um evento, com o motivo',
  (select count(*) from public.eventos_atividade e join public.tarefas t on t.id = e.tarefa_id
    where t.titulo = 'Switch do andar 2 sem energia' and e.tipo_evento = 'atribuido'
      and e.dados ->> 'motivo' = 'sla_violado'
      and e.resumo = 'Atribuído ao coordenador do grupo por violação de SLA') = 1);
select teste.ok('REG59 nenhuma RPC nova executavel por anon; definer so as tres previstas',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public'
                 and p.proname in ('contexto_de_acao', 'registrar_incidente', 'mudar_estado_registro', 'atribuir_registro',
                                   'criar_tarefa_filha', 'adicionar_nota', 'vincular_registros', 'resolver_incidente',
                                   'cancelar_registro', 'responder_solucao_incidente', 'cancelar_meu_incidente')
                 and has_function_privilege('anon', p.oid, 'execute'))
  and (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef
          and p.proname in ('contexto_de_acao', 'registrar_incidente', 'mudar_estado_registro', 'atribuir_registro',
                            'criar_tarefa_filha', 'adicionar_nota', 'vincular_registros', 'resolver_incidente',
                            'cancelar_registro', 'responder_solucao_incidente', 'cancelar_meu_incidente'))
      = array['cancelar_meu_incidente', 'contexto_de_acao', 'responder_solucao_incidente']);
