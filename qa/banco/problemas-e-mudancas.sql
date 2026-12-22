-- =====================================================================
-- Spec 0009: problemas, mudanças e calendário no servidor (PRB01 e MUD01
-- em diante). Migrações 20261209100000 (esquema, regras e RPCs),
-- 20261209100100 (guardas) e 20261209100200 (efeitos). Roda depois de
-- catalogo.sql e antes de lgpd.sql, só no modo de migrações e só se as
-- migrações existem. Recebe tests/fixtures/mudancas-casos.json
-- (mudancas_casos), o mesmo arquivo do Vitest (CT-P15). Fixtures próprias,
-- com o prefixo e9000000 nos UUIDs.
--
-- Janelas sempre relativas a now(): o ensaio não depende do dia da semana
-- nem da hora. A antecedência de 3 dias úteis usa janelas a 10 dias.
--
-- Prova 11 (provar-regressao.sh, CT-P21) espera que, sem a conferência do
-- conjunto aprovado em 20261209100100, falhem só MUD13a e MUD13b.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set ag    'e9000000-0000-0000-0000-000000000001'
\set ges   'e9000000-0000-0000-0000-000000000002'
\set ges2  'e9000000-0000-0000-0000-000000000003'
\set dono  'e9000000-0000-0000-0000-000000000004'
\set cab1  'e9000000-0000-0000-0000-000000000005'
\set cab2  'e9000000-0000-0000-0000-000000000006'
\set cab3  'e9000000-0000-0000-0000-000000000007'
\set sol   'e9000000-0000-0000-0000-000000000008'
\set outro 'e9000000-0000-0000-0000-000000000009'
\set ag2   'e9000000-0000-0000-0000-00000000000a'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('pm.casos', :'mudancas_casos', false);

-- Versão corrente do registro, lida sem RLS (só no ensaio).
create or replace function teste.versao_pm(p_id bigint) returns integer
language sql security definer set search_path = '' as $$
  select t.versao from public.tarefas t where t.id = p_id;
$$;
grant execute on function teste.versao_pm(bigint) to public;
-- Id por título, sem RLS.
create or replace function teste.id_pm(p_titulo text) returns bigint
language sql security definer set search_path = '' as $$
  select max(t.id) from public.tarefas t where t.titulo = p_titulo;
$$;
grant execute on function teste.id_pm(text) to public;

insert into auth.users (id, email) values
 (:'ag', 'ag.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ges', 'ges.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ges2', 'ges2.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'dono', 'dono.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'cab1', 'cab1.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'cab2', 'cab2.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'cab3', 'cab3.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'sol', 'sol.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'outro', 'outro.pm@exemplo.invalid'), -- scan-secrets:allow (fixture fictícia)
 (:'ag2', 'ag2.pm@exemplo.invalid'); -- scan-secrets:allow (fixture fictícia)
insert into public.perfis (id, nome, email) select id, split_part(email, '@', 1), email from auth.users
 where id::text like 'e9000000-%';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'ag', 'agente'), (:'ges', 'agente'), (:'ges', 'gestor_de_mudancas'), (:'ges2', 'agente'),
 (:'ges2', 'gestor_de_mudancas'), (:'dono', 'agente'), (:'outro', 'agente'), (:'ag2', 'agente');
insert into public.grupos (nome) values ('PM A'), ('PM B');
insert into public.grupos (nome, finalidade) values ('PM CAB', 'cab');
select set_config('pm.ga', (select id::text from public.grupos where nome = 'PM A'), false);
select set_config('pm.gb', (select id::text from public.grupos where nome = 'PM B'), false);
select set_config('pm.gcab', (select id::text from public.grupos where nome = 'PM CAB'), false);
insert into public.membros_grupo (grupo_id, usuario_id) values
 (current_setting('pm.ga')::bigint, :'ag'), (current_setting('pm.gb')::bigint, :'outro'),
 (current_setting('pm.gcab')::bigint, :'cab1'), (current_setting('pm.gcab')::bigint, :'cab2'),
 (current_setting('pm.gcab')::bigint, :'cab3'), (current_setting('pm.gcab')::bigint, :'ag'),
 (current_setting('pm.ga')::bigint, :'ag2');
-- Spec 0027 (RF-PB31): erro conhecido, fechamento e cancelamento do PRB são do coordenador do grupo.
update public.membros_grupo set eh_coordenador = true
 where grupo_id = current_setting('pm.ga')::bigint and usuario_id = :'ag2';
insert into public.servicos (nome, criticidade, dono_id) values ('PM ERP', 'alta', :'dono'), ('PM Intranet', 'baixa', :'dono');
select set_config('pm.salta', (select id::text from public.servicos where nome = 'PM ERP'), false);
select set_config('pm.sbaixa', (select id::text from public.servicos where nome = 'PM Intranet'), false);
insert into public.categorias_registro (tipo, nome) values ('incidente', 'PM Rede');
select set_config('pm.cat', (select id::text from public.categorias_registro where nome = 'PM Rede'), false);
insert into public.motivos_cancelamento (tipo, rotulo, uso) values ('problema', 'PM Duplicado', 'agente');
select set_config('pm.motivo', (select id::text from public.motivos_cancelamento where rotulo = 'PM Duplicado'), false);

-- Incidentes: dois do grupo A (um sem categoria) e um do grupo B.
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, grupo_atribuido_id, servico_id, categoria_id, solicitante_id) values
 ('incidente', 'novo', 'INC PM lentidao no ERP', 'ERP lento desde cedo', current_setting('pm.ga')::bigint,
  current_setting('pm.salta')::bigint, current_setting('pm.cat')::bigint, :'sol'),
 ('incidente', 'novo', 'INC PM ERP travando', 'Tela congela', current_setting('pm.ga')::bigint, null, null, :'sol'),
 ('incidente', 'novo', 'INC PM ERP de outro grupo', 'Lento na filial', current_setting('pm.gb')::bigint, null,
  current_setting('pm.cat')::bigint, :'sol'),
 ('incidente', 'novo', 'INC PM depois da mudanca', 'Erro após atualização', current_setting('pm.ga')::bigint, null,
  current_setting('pm.cat')::bigint, :'sol');
insert into public.incidentes (id) select id from public.tarefas where titulo like 'INC PM %';
commit;
select set_config('pm.inc1', teste.id_pm('INC PM lentidao no ERP')::text, false);
select set_config('pm.inc2', teste.id_pm('INC PM ERP travando')::text, false);
select set_config('pm.inc3', teste.id_pm('INC PM ERP de outro grupo')::text, false);
select set_config('pm.inc4', teste.id_pm('INC PM depois da mudanca')::text, false);

-- ---------------------------------------------------------------------
-- Paridade com a porta TypeScript (CT-P15)
-- ---------------------------------------------------------------------
select teste.ok('MUD01.' || n || ' risco: ' || (c ->> 'nome'),
  privado.pontuar_risco(c -> 'respostas', c ->> 'criticidade') is not distinct from (c ->> 'pontos')::smallint
  and privado.faixa_risco(privado.pontuar_risco(c -> 'respostas', c ->> 'criticidade')) is not distinct from c ->> 'faixa',
  privado.pontuar_risco(c -> 'respostas', c ->> 'criticidade')::text)
  from jsonb_array_elements(current_setting('pm.casos')::jsonb -> 'risco') with ordinality as x (c, n);
select teste.ok('MUD01n.' || n || ' nivel ' || (c ->> 'modo'),
  privado.resultado_nivel_mudanca(c ->> 'modo', (c ->> 'aprovadas')::integer, (c ->> 'rejeitadas')::integer,
                                  (c ->> 'total')::integer) is not distinct from c ->> 'resultado')
  from jsonb_array_elements(current_setting('pm.casos')::jsonb -> 'nivel') with ordinality as x (c, n);
select teste.ok('MUD01s.' || n || ' sobreposicao',
  privado.janelas_sobrepoem((c -> 'a' ->> 0)::timestamptz, (c -> 'a' ->> 1)::timestamptz,
                            (c -> 'b' ->> 0)::timestamptz, (c -> 'b' ->> 1)::timestamptz) = (c ->> 'sobrepoe')::boolean)
  from jsonb_array_elements(current_setting('pm.casos')::jsonb -> 'sobreposicao') with ordinality as x (c, n);
select teste.ok('MUD01p.' || n || ' plano ' || (c ->> 'variante') || ' ' || (c ->> 'risco'),
  privado.plano_aprovacao_mudanca(c ->> 'variante', c ->> 'risco', (c ->> 'reprogramacao')::boolean) = c -> 'niveis')
  from jsonb_array_elements(current_setting('pm.casos')::jsonb -> 'plano') with ordinality as x (c, n);

-- ---------------------------------------------------------------------
-- Problema (RF-P01 a RF-P08)
-- ---------------------------------------------------------------------
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('PRB01 agente registra PRB proativo pela RPC',
  teste.exec(format($q$select public.registrar_problema('PRB PM lentidao recorrente', 'Lentidão toda segunda',
    'medio', 'media', %s)$q$, current_setting('pm.ga'))) = 1);
select teste.ok('PRB02 PRB a partir de dois INC: reativo, copia o titulo e o servico',
  teste.exec(format($q$select public.registrar_problema(null, null, 'alto', 'alta', %s, null, null, null, null,
    array[%s, %s]::bigint[])$q$, current_setting('pm.ga'), current_setting('pm.inc1'), current_setting('pm.inc2'))) = 1);
select teste.erro('PRB03 INC que a pessoa nao ve e nao encontrado',
  format($q$select public.registrar_problema(null, null, 'alto', 'alta', %s, null, null, null, null, array[%s]::bigint[])$q$,
    current_setting('pm.ga'), current_setting('pm.inc3')), 'P0002');
reset role;
select set_config('request.jwt.claims', '', false);
select set_config('pm.prb1', teste.id_pm('PRB PM lentidao recorrente')::text, false);
select set_config('pm.prb2', (select max(t.id)::text from public.tarefas t where t.tipo = 'problema'
                                and t.titulo = 'INC PM lentidao no ERP'), false);
select teste.ok('PRB01b PRB nasce novo, proativo, aberto pelo agente',
  (select t.estado = 'novo' and p.origem_problema = 'proativo' and t.aberto_por_id = :'ag' and t.versao = 1
     from public.tarefas t join public.problemas p on p.id = t.id where t.id = current_setting('pm.prb1')::bigint));
select teste.ok('PRB02b dois vinculos causado_por e servico do primeiro INC',
  (select p.origem_problema = 'reativo' and t.servico_id = current_setting('pm.salta')::bigint
     from public.tarefas t join public.problemas p on p.id = t.id where t.id = current_setting('pm.prb2')::bigint)
  and (select count(*) from public.vinculos_tarefas
        where destino_id = current_setting('pm.prb2')::bigint and tipo = 'causado_por') = 2);
-- O INC do grupo B entra pelo dono do banco: o agente não o vê.
insert into public.vinculos_tarefas (origem_id, destino_id, tipo)
values (current_setting('pm.inc3')::bigint, current_setting('pm.prb2')::bigint, 'causado_por');

select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('PRB04 sem servico nao vai a em_analise',
  format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'em_analise')$q$, current_setting('pm.prb1')),
  '23514');
select teste.ok('PRB05 com servico vai a em_analise',
  teste.exec(format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'em_analise')$q$,
    current_setting('pm.prb2'))) = 1);
select teste.erro('PRB05b sem causa raiz nao vai a causa_identificada',
  format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'causa_identificada')$q$,
    current_setting('pm.prb2')), '23514');
select teste.erro('PRB05c metodo fora da lista recusado',
  format($q$select public.registrar_analise_problema(%1$s, teste.versao_pm(%1$s), null, 'adivinhacao')$q$,
    current_setting('pm.prb2')), '23514');
select teste.ok('PRB06 analise gravada e causa_identificada',
  teste.exec(format($q$select public.registrar_analise_problema(%1$s, teste.versao_pm(%1$s),
    'Índice ausente na tabela de pedidos provoca varredura completa', 'cinco_porques',
    'Reiniciar o serviço de relatórios alivia por algumas horas')$q$, current_setting('pm.prb2'))) = 1);
select teste.ok('PRB06.2 com a causa descrita vai a causa_identificada',
  teste.exec(format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'causa_identificada')$q$,
    current_setting('pm.prb2'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('PRB06b nota privada de causa identificada em cada INC vinculado',
  (select count(*) from public.notas_privadas n join public.tarefas p on p.id = current_setting('pm.prb2')::bigint
    where n.tarefa_id in (current_setting('pm.inc1')::bigint, current_setting('pm.inc2')::bigint,
                          current_setting('pm.inc3')::bigint)
      and n.origem = 'sistema' and n.corpo = 'Causa identificada no ' || p.numero || '.') = 3);

-- Artigos: um de outro PRB e um rascunho deste.
insert into public.artigos (titulo, corpo, estado, erro_conhecido, problema_id, publicado_em) values
 ('PM artigo de outro problema', 'Corpo', 'publicado', true, current_setting('pm.prb1')::bigint, now()),
 ('PM erro conhecido do ERP', 'Contorno: reiniciar relatórios', 'rascunho', true, current_setting('pm.prb2')::bigint, null);
select set_config('pm.art_outro', (select id::text from public.artigos where titulo = 'PM artigo de outro problema'), false);
select set_config('pm.art', (select id::text from public.artigos where titulo = 'PM erro conhecido do ERP'), false);
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('PRB07 artigo de outro PRB nao vira o erro conhecido',
  format($q$select public.vincular_erro_conhecido(%1$s, teste.versao_pm(%1$s), %2$s)$q$,
    current_setting('pm.prb2'), current_setting('pm.art_outro')), '22023');
select teste.ok('PRB07b artigo do PRB vinculado mesmo em rascunho',
  teste.exec(format($q$select public.vincular_erro_conhecido(%1$s, teste.versao_pm(%1$s), %2$s)$q$,
    current_setting('pm.prb2'), current_setting('pm.art'))) = 1);
select teste.como(:'ag2', 'aal2');
select teste.erro('PRB07c erro_conhecido exige o artigo publicado',
  format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'erro_conhecido')$q$,
    current_setting('pm.prb2')), '23514');
reset role;
-- Spec 0010 (RN-720): publicar exige categoria, também pelo dono.
with c as (insert into public.categorias_conhecimento (nome) values ('PM categoria') returning id)
update public.artigos set estado = 'publicado', publicado_em = now(), categoria_id = (select id from c)
 where id = current_setting('pm.art')::bigint;
select teste.como(:'ag2', 'aal2'); set role authenticated;
select teste.ok('PRB07d com o artigo publicado vai a erro_conhecido',
  teste.exec(format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'erro_conhecido')$q$,
    current_setting('pm.prb2'))) = 1);
select teste.erro('PRB08 resolver sem solucao definitiva recusado',
  format($q$select public.resolver_problema(%1$s, teste.versao_pm(%1$s), 'curta', 'Ajuste feito direto no banco')$q$,
    current_setting('pm.prb2')), '23514');
select teste.erro('PRB08b resolver sem evidencia recusado',
  format($q$select public.resolver_problema(%1$s, teste.versao_pm(%1$s),
    'Índice criado na tabela de pedidos e estatísticas atualizadas')$q$, current_setting('pm.prb2')), '23514');
select teste.ok('PRB09 PTASK aberta criada',
  teste.exec(format($q$select public.criar_tarefa_filha(%s, 'PM analisar planos de consulta', null, %s)$q$,
    current_setting('pm.prb2'), current_setting('pm.ga'))) = 1);
select teste.erro('PRB09b PTASK aberta impede resolver',
  format($q$select public.resolver_problema(%1$s, teste.versao_pm(%1$s),
    'Índice criado na tabela de pedidos e estatísticas atualizadas', 'Ajuste feito direto no banco')$q$,
    current_setting('pm.prb2')), '23514');
select teste.ok('PRB09c PTASK concluida',
  teste.exec(format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'concluida', null,
    'Planos analisados')$q$, teste.id_pm('PM analisar planos de consulta'))) = 1);
select set_config('pm.res', (select public.resolver_problema(current_setting('pm.prb2')::bigint,
  teste.versao_pm(current_setting('pm.prb2')::bigint),
  'Índice criado na tabela de pedidos e estatísticas atualizadas', 'Ajuste feito direto no banco'))::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('PRB10 PRB resolvido; INC do grupo resolvido com resolvido_definitivo',
  (select estado = 'resolvido' from public.tarefas where id = current_setting('pm.prb2')::bigint)
  and (select t.estado = 'resolvido' and i.codigo_resolucao = 'resolvido_definitivo'
         from public.tarefas t join public.incidentes i on i.id = t.id where t.id = current_setting('pm.inc1')::bigint)
  and current_setting('pm.res')::jsonb -> 'resolvidos' = jsonb_build_array(current_setting('pm.inc1')::bigint),
  current_setting('pm.res'));
-- Spec 0027 (RF-PB29): na lista implícita, o INC que a pessoa não vê não volta.
select teste.ok('PRB10b pendentes com o motivo; o de outro grupo so recebe a sugestao',
  current_setting('pm.res')::jsonb -> 'pendentes' = jsonb_build_array(
    jsonb_build_object('id', current_setting('pm.inc2')::bigint, 'motivo', 'sem_categoria'))
  and (select estado from public.tarefas where id = current_setting('pm.inc3')::bigint) = 'novo'
  and exists (select 1 from public.notas_privadas where tarefa_id = current_setting('pm.inc3')::bigint
                and origem = 'sistema' and corpo like '%foi resolvido. Avalie resolver este incidente.'));
select teste.como(:'ag2', 'aal2'); set role authenticated;
select teste.erro('PRB11 fechar antes de 10 dias uteis sem justificativa recusado',
  format($q$select public.fechar_problema(%1$s, teste.versao_pm(%1$s))$q$, current_setting('pm.prb2')), '23514');
select teste.ok('PRB11b fechar com justificativa',
  teste.exec(format($q$select public.fechar_problema(%1$s, teste.versao_pm(%1$s), 'Correção confirmada pelos usuários')$q$,
    current_setting('pm.prb2'))) = 1);
select teste.ok('PRB11c PRB fechado',
  (select estado from public.tarefas where id = current_setting('pm.prb2')::bigint) = 'fechado');
select teste.erro('PRB12 PRB fechado nao muda a analise',
  format($q$select public.registrar_analise_problema(%1$s, teste.versao_pm(%1$s), null, null, 'Outro contorno')$q$,
    current_setting('pm.prb2')), '23514');
select teste.ok('PRB13 contexto do PRB para quem atende',
  (select (public.contexto_de_problema(current_setting('pm.prb2')::bigint) ->> 'artigo_estado') = 'publicado'));
select teste.erro('PRB13b versao antiga recusada',
  format($q$select public.registrar_analise_problema(%s, 99, 'x')$q$, current_setting('pm.prb1')), '40001');
select teste.como(:'sol', 'aal2');
select teste.ok('PRB13c contexto do PRB nulo para o solicitante',
  public.contexto_de_problema(current_setting('pm.prb2')::bigint) is null);
select teste.erro('PRB14 solicitante nao registra PRB',
  format($q$select public.registrar_problema('PRB PM do solicitante', 'x', 'baixo', 'baixa', %s)$q$,
    current_setting('pm.ga')), '42501');
reset role;
select set_config('request.jwt.claims', '', false);

select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('PRB15 INC vinculado ao PRB proativo',
  teste.exec(format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$,
    current_setting('pm.inc4'), current_setting('pm.prb1'))) = 1);
select teste.como(:'ag2', 'aal2');
select teste.ok('PRB15b PRB cancelado',
  teste.exec(format($q$select public.cancelar_registro(%1$s, teste.versao_pm(%1$s), %2$s)$q$,
    current_setting('pm.prb1'), current_setting('pm.motivo'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('PRB15c INC vinculado recebe a nota do cancelamento',
  exists (select 1 from public.notas_privadas n join public.tarefas p on p.id = current_setting('pm.prb1')::bigint
           where n.tarefa_id = current_setting('pm.inc4')::bigint and n.origem = 'sistema'
             and n.corpo = 'Problema ' || p.numero || ' cancelado.'));

-- ---------------------------------------------------------------------
-- Mudança normal de risco alto: rascunho até fechada (RF-P09 a RF-P22)
-- ---------------------------------------------------------------------
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('MUD02 agente registra CHG normal em rascunho',
  teste.exec(format($q$select public.registrar_mudanca('normal', 'CHG PM atualizar o ERP', 'Atualização de versão do ERP',
    %s, %L, %s)$q$, current_setting('pm.ga'), :'ag', current_setting('pm.salta'))) = 1);
select teste.erro('MUD03 padrao sem modelo ativo recusada pela RPC',
  format($q$select public.registrar_mudanca('padrao', 'CHG PM padrao sem modelo', 'x', %s)$q$, current_setting('pm.ga')),
  '22023');
select teste.erro('MUD03b padrao sem modelo recusada pela Data API',
  format($q$do $x$ begin
     insert into public.tarefas (tipo, estado, titulo, aberto_por_id, grupo_atribuido_id, canal_abertura)
     values ('mudanca', 'rascunho', 'CHG PM direta', auth.uid(), %s, 'agente');
     insert into public.mudancas (id, tipo_mudanca) values (currval(pg_get_serial_sequence('public.tarefas', 'id')), 'padrao');
   end $x$$q$, current_setting('pm.ga')), '23514');
select set_config('pm.a', teste.id_pm('CHG PM atualizar o ERP')::text, false);
select teste.erro('MUD04 rascunho incompleto nao vai a avaliacao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'avaliacao')$q$, current_setting('pm.a')), '23514');
select teste.erro('MUD05 janela acima de 72 horas recusada',
  format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'janela_inicio', now() + interval '10 days', 'janela_fim', now() + interval '10 days 73 hours'))$q$,
    current_setting('pm.a')), '23514');
select teste.ok('MUD06 CHG preenchida com o questionario',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'justificativa', 'Versão atual sai do suporte', 'plano_implementacao', 'Parar, atualizar, subir',
    'plano_teste', 'Roteiro de testes do faturamento', 'plano_reversao', 'Restaurar a imagem anterior',
    'tempo_reversao_minutos', 60,
    'janela_inicio', date_trunc('minute', now()) + interval '10 days',
    'janela_fim', date_trunc('minute', now()) + interval '10 days 2 hours',
    'respostas_risco', jsonb_build_object('usuarios', 'mais_de_500', 'indisponibilidade', true,
                                          'historico', 'nunca', 'reversao', 'impossivel')))$q$,
    current_setting('pm.a'))) = 1);
select teste.erro('MUD07 risco sem grant de update',
  format($q$update public.mudancas set risco = 'baixo' where id = %s$q$, current_setting('pm.a')), '42501');
select teste.erro('MUD07b tipo sem grant de update',
  format($q$update public.mudancas set tipo_mudanca = 'emergencial' where id = %s$q$, current_setting('pm.a')), '42501');
select teste.ok('MUD08 completa vai a avaliacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'avaliacao')$q$,
    current_setting('pm.a'))) = 1);
select teste.erro('MUD08b plano nao muda fora do rascunho',
  format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object('plano_teste', 'Outro'))$q$,
    current_setting('pm.a')), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD06b pontuacao 18 e risco alto pelo banco',
  (select pontuacao_risco = 18 and risco = 'alto' from public.mudancas where id = current_setting('pm.a')::bigint));

-- Segunda CHG no mesmo serviço e janela: conflito.
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('MUD09 segunda CHG no mesmo servico e janela',
  teste.exec(format($q$select public.registrar_mudanca('normal', 'CHG PM ajustar o ERP', 'Ajuste de parâmetro',
    %s, %L, %s)$q$, current_setting('pm.ga'), :'ag', current_setting('pm.salta'))) = 1);
select teste.ok('MUD09.2 segunda CHG preenchida',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'justificativa', 'Parâmetro de memória', 'plano_implementacao', 'Alterar o parâmetro',
    'plano_teste', 'Conferir o painel', 'plano_reversao', 'Voltar o parâmetro', 'tempo_reversao_minutos', 10,
    'janela_inicio', date_trunc('minute', now()) + interval '10 days 1 hour',
    'janela_fim', date_trunc('minute', now()) + interval '10 days 3 hours',
    'respostas_risco', jsonb_build_object('usuarios', 'menos_de_50', 'indisponibilidade', false,
                                          'historico', 'sucesso', 'reversao', 'testada')))$q$,
    teste.id_pm('CHG PM ajustar o ERP'))) = 1);
select set_config('pm.b', teste.id_pm('CHG PM ajustar o ERP')::text, false);
select teste.ok('MUD09b conflito listado',
  public.conflitos_da_mudanca(current_setting('pm.b')::bigint) @> jsonb_build_array(jsonb_build_object('id', current_setting('pm.a')::bigint)));
select teste.erro('MUD09c conflito sem justificativa nao vai a avaliacao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'avaliacao')$q$, current_setting('pm.b')), '23514');
select teste.ok('MUD09d com a justificativa vai a avaliacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'avaliacao', null,
    'Ciente: janelas combinadas com a equipe')$q$, current_setting('pm.b'))) = 1);
select teste.erro('MUD10 agente nao envia para aprovacao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao', null,
    'Ciente: janelas combinadas com a equipe')$q$, current_setting('pm.a')), '42501');
select teste.erro('MUD11 agente nao eleva o risco',
  format($q$select public.elevar_risco_mudanca(%1$s, teste.versao_pm(%1$s), 'medio', 'Base de clientes grande')$q$,
    current_setting('pm.b')), '42501');
select teste.como(:'ges', 'aal2');
select teste.erro('MUD11b o risco nao desce',
  format($q$select public.elevar_risco_mudanca(%1$s, teste.versao_pm(%1$s), 'baixo', 'Base de clientes grande')$q$,
    current_setting('pm.b')), '22023');
select teste.ok('MUD11c gestor eleva o risco com justificativa',
  teste.exec(format($q$select public.elevar_risco_mudanca(%1$s, teste.versao_pm(%1$s), 'medio', 'Base de clientes grande')$q$,
    current_setting('pm.b'))) = 1);
select teste.erro('MUD12a sem CAB o envio do risco alto falha',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao', null,
    'Ciente: janelas combinadas com a equipe')$q$, current_setting('pm.a')), '22023');
reset role;
select set_config('request.jwt.claims', '', false);
update public.mudancas set grupo_cab_id = current_setting('pm.gcab')::bigint where id = current_setting('pm.a')::bigint;
select teste.como(:'ges', 'aal2'); set role authenticated;
select teste.ok('MUD12 gestor envia a CHG de risco alto para aprovacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao', null,
    'Ciente: janelas combinadas com a equipe')$q$, current_setting('pm.a'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD11d risco elevado gravado',
  (select risco = 'medio' and risco_elevado = 'medio' from public.mudancas where id = current_setting('pm.b')::bigint));
select teste.ok('MUD12b nivel 1 so para o dono do servico, prazo de ate 72 horas',
  (select count(*) = 1 and bool_and(aprovador_id = :'dono' and tipo_aprovador = 'dono_servico' and conjunto = 1
                                    and nivel = 1 and modo = 'todos'
                                    and prazo_em between now() + interval '71 hours' and now() + interval '73 hours')
     from public.aprovacoes where tarefa_id = current_setting('pm.a')::bigint));

-- Prova 11: agendada sem o conjunto aprovado, por qualquer caminho.
select teste.como(:'ag', 'aal2'); set role authenticated;
-- Se o update passar, o raise desfaz tudo: a Prova 11 não contamina o resto.
select teste.erro('MUD13a responsavel nao agenda pela Data API sem aprovacao',
  format($q$do $x$ begin update public.tarefas set estado = 'agendada' where id = %s;
    raise exception 'agendou' using errcode = 'P0001'; end $x$$q$, current_setting('pm.a')), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.erro('MUD13b nem o dono do banco agenda sem aprovacao',
  format($q$do $x$ begin update public.tarefas set estado = 'agendada' where id = %s;
    raise exception 'agendou' using errcode = 'P0001'; end $x$$q$, current_setting('pm.a')), '23514');

select teste.como(:'dono', 'aal2'); set role authenticated;
select teste.ok('MUD14 dono do servico aprova o nivel 1',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.a')::bigint and aprovador_id = :'dono'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD14b nivel 2 para o CAB em maioria, sem o responsavel',
  (select count(*) = 3 and bool_and(modo = 'maioria' and nivel = 2 and tipo_aprovador = 'grupo'
                                    and grupo_aprovacao_id = current_setting('pm.gcab')::bigint)
          and not bool_or(aprovador_id = :'ag')
     from public.aprovacoes where tarefa_id = current_setting('pm.a')::bigint and nivel = 2)
  and (select estado from public.tarefas where id = current_setting('pm.a')::bigint) = 'aguardando_aprovacao');
select teste.como(:'cab1', 'aal2'); set role authenticated;
select teste.ok('MUD15 primeiro voto do CAB nao decide',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.a')::bigint and aprovador_id = :'cab1'))) = 1);
select teste.ok('MUD15a um voto em tres ainda aguarda',
  (select estado from public.tarefas where id = current_setting('pm.a')::bigint) = 'aguardando_aprovacao');
select teste.como(:'cab2', 'aal2');
select teste.ok('MUD15b segundo voto forma a maioria',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.a')::bigint and aprovador_id = :'cab2'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD15c CHG agendada com a janela aprovada; terceiro voto cancelado',
  (select t.estado = 'agendada' and m.janela_aprovada_inicio = m.janela_inicio and m.janela_aprovada_fim = m.janela_fim
     from public.tarefas t join public.mudancas m on m.id = t.id where t.id = current_setting('pm.a')::bigint)
  and (select estado from public.aprovacoes where tarefa_id = current_setting('pm.a')::bigint and aprovador_id = :'cab3')
      = 'cancelada');

select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('MUD16 CTASK de implementacao nasce pendente antes da fase',
  (select (public.criar_tarefa_filha(current_setting('pm.a')::bigint, 'CTASK PM aplicar pacote', null,
     current_setting('pm.ga')::bigint, null, 'implementacao') ->> 'estado') = 'pendente'));
select teste.erro('MUD17 responsavel nao inicia antes da janela',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'em_implementacao')$q$, current_setting('pm.a')),
  '23514');
select teste.erro('MUD17b janela agendada mudada sem nova aprovacao nao implementa',
  format($q$do $x$ begin
     perform public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
       'janela_inicio', now() - interval '1 minute', 'janela_fim', now() + interval '1 hour'));
     perform public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'em_implementacao');
   end $x$$q$, current_setting('pm.a')), '23514');
select teste.como(:'ges', 'aal2');
select teste.ok('MUD17c gestor inicia antes da janela com justificativa',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'em_implementacao', null, null, null,
    'Equipe disponível mais cedo')$q$, current_setting('pm.a'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD17d CTASK da fase abriu',
  (select estado from public.tarefas where id = teste.id_pm('CTASK PM aplicar pacote')) = 'aberta');
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('MUD18 CTASK de implementacao aberta impede a revisao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'em_revisao')$q$, current_setting('pm.a')), '23514');
select teste.ok('MUD18b INC causado pela CHG vinculado',
  teste.exec(format($q$select public.vincular_registros(%s, %s, 'causado_por')$q$,
    current_setting('pm.inc4'), current_setting('pm.a'))) = 1);
select teste.ok('MUD19 reverter leva a em_revisao',
  teste.exec(format($q$select public.reverter_mudanca(%1$s, teste.versao_pm(%1$s), 'Falha na migração de dados')$q$,
    current_setting('pm.a'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD18c CHG em implementacao recebe o aviso do INC causado',
  exists (select 1 from public.notas_privadas n join public.tarefas t on t.id = n.tarefa_id
           where t.id = current_setting('pm.a')::bigint and n.origem = 'sistema' and n.corpo like '%Avalie a reversão.'));
select teste.ok('MUD19b revertida, motivo gravado e CTASK cancelada',
  (select t.estado = 'em_revisao' and m.resultado = 'revertida' and m.motivo_reversao = 'Falha na migração de dados'
     from public.tarefas t join public.mudancas m on m.id = t.id where t.id = current_setting('pm.a')::bigint)
  and (select estado from public.tarefas where id = teste.id_pm('CTASK PM aplicar pacote')) = 'cancelada');
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('MUD20 fechar revertida sem licoes recusado',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'fechada')$q$, current_setting('pm.a')), '23514');
select teste.ok('MUD20b resultado com licoes e fechada',
  teste.exec(format($q$select public.registrar_resultado_mudanca(%1$s, teste.versao_pm(%1$s), 'revertida',
    'A migração de dados precisa de ensaio com o volume real antes da janela')$q$, current_setting('pm.a'))) = 1);
select teste.ok('MUD20b.2 com o resultado e as licoes a CHG fecha',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'fechada')$q$,
    current_setting('pm.a'))) = 1);
select teste.erro('MUD21 CHG fechada nao muda',
  format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object('justificativa', 'Outra'))$q$,
    current_setting('pm.a')), '23514');

-- Rejeição: a CHG B (risco médio) volta ao rascunho.
select teste.como(:'ges', 'aal2');
select teste.ok('MUD22 gestor envia a CHG de risco medio',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao')$q$,
    current_setting('pm.b'))) = 1);
select teste.como(:'dono', 'aal2');
select teste.erro('MUD22b rejeitar sem motivo recusado',
  format($q$select public.decidir_aprovacao(%s, 'rejeitada', 'curto')$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.b')::bigint and aprovador_id = :'dono')),
  '22023');
select teste.ok('MUD22c dono rejeita',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'rejeitada', 'Janela no fechamento do mês')$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.b')::bigint and aprovador_id = :'dono'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD22d CHG volta ao rascunho com o motivo em nota privada',
  (select estado from public.tarefas where id = current_setting('pm.b')::bigint) = 'rascunho'
  and exists (select 1 from public.notas_privadas where tarefa_id = current_setting('pm.b')::bigint
                and origem = 'sistema' and corpo like 'Mudança rejeitada por %: Janela no fechamento do mês')
  and not exists (select 1 from public.aprovacoes where tarefa_id = current_setting('pm.b')::bigint and estado = 'pendente'));

select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('MUD22e CHG rejeitada volta a avaliacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'avaliacao')$q$,
    current_setting('pm.b'))) = 1);
select teste.ok('MUD22f janela a menos de 3 dias uteis',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'janela_inicio', now() + interval '1 day', 'janela_fim', now() + interval '1 day 1 hour'))$q$,
    current_setting('pm.b'))) = 1);
select teste.como(:'ges', 'aal2');
select teste.ok('MUD22g gestor eleva o risco a alto',
  teste.exec(format($q$select public.elevar_risco_mudanca(%1$s, teste.versao_pm(%1$s), 'alto', 'Afeta o faturamento inteiro')$q$,
    current_setting('pm.b'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
update public.mudancas set grupo_cab_id = current_setting('pm.gcab')::bigint where id = current_setting('pm.b')::bigint;
select teste.como(:'ges', 'aal2'); set role authenticated;
select teste.erro('MUD22h menos de 3 dias uteis sem justificativa nao vai a aprovacao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao')$q$, current_setting('pm.b')),
  '23514');
select teste.ok('MUD22i com o aceite fora do prazo vai a aprovacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao', null, null,
    'Correção pedida pela auditoria')$q$, current_setting('pm.b'))) = 1);
select teste.como(:'dono', 'aal2');
select teste.ok('MUD22j dono aprova o nivel 1',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.b')::bigint and aprovador_id = :'dono'
       and estado = 'pendente'))) = 1);
select teste.como(:'cab1', 'aal2');
select teste.ok('MUD22k primeira rejeicao do CAB nao decide',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'rejeitada', 'Risco alto demais agora')$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.b')::bigint and aprovador_id = :'cab1'
       and estado = 'pendente'))) = 1);
select teste.ok('MUD22l um voto em tres ainda aguarda',
  (select estado from public.tarefas where id = current_setting('pm.b')::bigint) = 'aguardando_aprovacao');
select teste.como(:'cab2', 'aal2');
select teste.ok('MUD22m segunda rejeicao torna a maioria impossivel',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'rejeitada', 'Sem plano de comunicação')$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.b')::bigint and aprovador_id = :'cab2'
       and estado = 'pendente'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD22n maioria rejeitada devolve ao rascunho e cancela o voto restante',
  (select estado from public.tarefas where id = current_setting('pm.b')::bigint) = 'rascunho'
  and (select estado from public.aprovacoes where tarefa_id = current_setting('pm.b')::bigint and aprovador_id = :'cab3')
      = 'cancelada');

-- ---------------------------------------------------------------------
-- Emergencial (RF-P14, RF-P15)
-- ---------------------------------------------------------------------
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('MUD23 emergencial preenchida sem plano de teste, com a justificativa',
  teste.exec(format($q$select public.registrar_mudanca('emergencial', 'CHG PM corrigir certificado', 'Certificado vencido',
    %s, %L, %s)$q$, current_setting('pm.ga'), :'ag', current_setting('pm.sbaixa'))) = 1);
select teste.ok('MUD23.2 emergencial preenchida',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'justificativa', 'Intranet fora do ar', 'plano_implementacao', 'Trocar o certificado',
    'justificativa_sem_teste', 'Não se aplica: troca de certificado', 'plano_reversao', 'Voltar o anterior',
    'tempo_reversao_minutos', 5, 'janela_inicio', now() + interval '1 hour', 'janela_fim', now() + interval '2 hours',
    'respostas_risco', jsonb_build_object('usuarios', 'mais_de_500', 'indisponibilidade', true,
                                          'historico', 'sucesso', 'reversao', 'testada')))$q$,
    teste.id_pm('CHG PM corrigir certificado'))) = 1);
select set_config('pm.e', teste.id_pm('CHG PM corrigir certificado')::text, false);
select teste.erro('MUD23b emergencial sem INC nem justificativa nao vai a aprovacao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao')$q$, current_setting('pm.e')),
  '23514');
select teste.ok('MUD23c com a justificativa da emergencia vai a aprovacao',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'justificativa_emergencia', 'Intranet inteira parada'))$q$, current_setting('pm.e'))) = 1);
select teste.ok('MUD23c.2 emergencial enviada para aprovacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao')$q$,
    current_setting('pm.e'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD23d nivel unico dos gestores em qualquer_um, prazo de 4 horas',
  (select bool_and(nivel = 1 and modo = 'qualquer_um'
                    and prazo_em between now() + interval '3 hours 50 minutes' and now() + interval '4 hours 10 minutes')
          and bool_or(aprovador_id = :'ges') and bool_or(aprovador_id = :'ges2') and not bool_or(aprovador_id = :'ag')
     from public.aprovacoes where tarefa_id = current_setting('pm.e')::bigint));

select teste.como(:'ges', 'aal2'); set role authenticated;
select teste.ok('MUD23e gestor aprova a emergencial',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.e')::bigint and aprovador_id = :'ges'))) = 1);
select teste.ok('MUD23f gestor inicia antes da janela',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'em_implementacao', null, null, null,
    'Certificado já disponível')$q$, current_setting('pm.e'))) = 1);
select teste.como(:'ag', 'aal2');
select teste.ok('MUD23g responsavel leva a revisao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'em_revisao')$q$,
    current_setting('pm.e'))) = 1);
select teste.como(:'ag2', 'aal2');
select teste.erro('MUD23h quem nao e responsavel nem gestor nao registra o resultado',
  format($q$select public.registrar_resultado_mudanca(%1$s, teste.versao_pm(%1$s), 'sucesso')$q$, current_setting('pm.e')),
  '42501');
select teste.como(:'ag', 'aal2');
select teste.ok('MUD23i responsavel registra sucesso',
  teste.exec(format($q$select public.registrar_resultado_mudanca(%1$s, teste.versao_pm(%1$s), 'sucesso')$q$,
    current_setting('pm.e'))) = 1);
select teste.erro('MUD23j emergencial nao fecha sem a revisao pos-implementacao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'fechada')$q$, current_setting('pm.e')), '23514');
select teste.erro('MUD23k so o gestor escreve a revisao',
  format($q$select public.registrar_revisao_pos_implementacao(%1$s, teste.versao_pm(%1$s),
    'Troca feita sem impacto; faltou alerta de vencimento')$q$, current_setting('pm.e')), '42501');
select teste.como(:'ges', 'aal2');
select teste.ok('MUD23l gestor registra a revisao',
  teste.exec(format($q$select public.registrar_revisao_pos_implementacao(%1$s, teste.versao_pm(%1$s),
    'Troca feita sem impacto; faltou alerta de vencimento')$q$, current_setting('pm.e'))) = 1);
select teste.como(:'ag', 'aal2');
select teste.ok('MUD23m com a revisao a emergencial fecha',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'fechada')$q$,
    current_setting('pm.e'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- Congelamento (RF-P13) e reprogramação (RF-P17)
-- ---------------------------------------------------------------------
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('MUD24 agente nao cadastra congelamento',
  $q$select public.criar_congelamento('PM fechamento', now() + interval '20 days', now() + interval '21 days', null, 'Fechamento contábil')$q$,
  '42501');
select teste.como(:'ges', 'aal2');
select teste.ok('MUD24b gestor cadastra congelamento de todos os servicos',
  teste.exec($q$select public.criar_congelamento('PM fechamento', now() + interval '20 days', now() + interval '21 days',
    null, 'Fechamento contábil')$q$) = 1);
select teste.como(:'ag', 'aal2');
select teste.ok('MUD24c CHG normal dentro do congelamento vai a avaliacao',
  teste.exec(format($q$select public.registrar_mudanca('normal', 'CHG PM trocar o tema', 'Tema novo da intranet',
    %s, %L, %s)$q$, current_setting('pm.ga'), :'ag', current_setting('pm.sbaixa'))) = 1);
select teste.ok('MUD24c.2 CHG no congelamento preenchida',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'justificativa', 'Identidade visual nova', 'plano_implementacao', 'Publicar o tema',
    'plano_teste', 'Abrir as páginas principais', 'plano_reversao', 'Voltar o tema', 'tempo_reversao_minutos', 5,
    'janela_inicio', date_trunc('minute', now()) + interval '20 days 1 hour',
    'janela_fim', date_trunc('minute', now()) + interval '20 days 2 hours',
    'respostas_risco', jsonb_build_object('usuarios', 'menos_de_50', 'indisponibilidade', false,
                                          'historico', 'sucesso', 'reversao', 'testada')))$q$,
    teste.id_pm('CHG PM trocar o tema'))) = 1);
select teste.ok('MUD24c.3 CHG no congelamento em avaliacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'avaliacao')$q$,
    teste.id_pm('CHG PM trocar o tema'))) = 1);
select set_config('pm.c', teste.id_pm('CHG PM trocar o tema')::text, false);
select teste.como(:'ges', 'aal2');
select teste.erro('MUD24d congelamento barra a normal sem excecao',
  format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao')$q$, current_setting('pm.c')),
  '23514');
select teste.ok('MUD24e com a excecao do gestor vai a aprovacao',
  teste.exec(format($q$select public.conceder_excecao_congelamento(%1$s, teste.versao_pm(%1$s),
    'Tema exigido pela diretoria antes do evento')$q$, current_setting('pm.c'))) = 1);
select teste.ok('MUD24e.2 com a excecao vai a aprovacao',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao')$q$,
    current_setting('pm.c'))) = 1);
select teste.como(:'ges2', 'aal2');
select teste.ok('MUD25 um gestor aprova e a CHG agenda',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.c')::bigint and aprovador_id = :'ges2'))) = 1);
select teste.como(:'ag', 'aal2');
select teste.ok('MUD25b reprogramar a normal volta a aprovacao',
  teste.exec(format($q$select public.reprogramar_mudanca(%1$s, teste.versao_pm(%1$s),
    date_trunc('minute', now()) + interval '22 days', date_trunc('minute', now()) + interval '22 days 1 hour')$q$,
    current_setting('pm.c'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD25c reprogramacao: conjunto 2, nivel unico dos gestores',
  (select t.estado = 'aguardando_aprovacao' and m.conjunto_reprogramacao = 2
     from public.tarefas t join public.mudancas m on m.id = t.id where t.id = current_setting('pm.c')::bigint)
  and (select bool_and(nivel = 1 and modo = 'qualquer_um') and bool_or(aprovador_id = :'ges2') and not bool_or(aprovador_id = :'ag')
         from public.aprovacoes where tarefa_id = current_setting('pm.c')::bigint and conjunto = 2));

select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('MUD25d servico da CHG em aprovacao nao muda pela Data API',
  format($q$update public.tarefas set servico_id = %s where id = %s$q$, current_setting('pm.salta'), current_setting('pm.c')),
  '23514');
reset role;
select set_config('request.jwt.claims', '', false);
update public.tarefas set responsavel_id = :'ges2' where id = current_setting('pm.c')::bigint;
select teste.como(:'ges2', 'aal2'); set role authenticated;
select teste.erro('MUD25e quem passou a responsavel nao decide a APR',
  format($q$select public.decidir_aprovacao(%s, 'aprovada', null)$q$,
    (select id from public.aprovacoes where tarefa_id = current_setting('pm.c')::bigint and aprovador_id = :'ges2'
       and estado = 'pendente')), 'P0002');
reset role;
select set_config('request.jwt.claims', '', false);
update public.tarefas set responsavel_id = :'ag' where id = current_setting('pm.c')::bigint;
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('MUD25f emergencial no congelamento preenchida',
  teste.exec(format($q$select public.registrar_mudanca('emergencial', 'CHG PM certificado no fechamento', 'Certificado',
    %s, %L, %s)$q$, current_setting('pm.ga'), :'ag', current_setting('pm.sbaixa'))) = 1);
select teste.ok('MUD25g emergencial no congelamento com a justificativa',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
    'justificativa', 'Certificado vence no fechamento', 'plano_implementacao', 'Trocar o certificado',
    'plano_teste', 'Abrir a intranet', 'plano_reversao', 'Voltar o anterior', 'tempo_reversao_minutos', 5,
    'justificativa_emergencia', 'Vencimento no meio do fechamento',
    'janela_inicio', date_trunc('minute', now()) + interval '20 days 3 hours',
    'janela_fim', date_trunc('minute', now()) + interval '20 days 4 hours',
    'respostas_risco', jsonb_build_object('usuarios', 'menos_de_50', 'indisponibilidade', false,
                                          'historico', 'sucesso', 'reversao', 'testada')))$q$,
    teste.id_pm('CHG PM certificado no fechamento'))) = 1);
select teste.ok('MUD25h emergencial passa pelo congelamento',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'aguardando_aprovacao')$q$,
    teste.id_pm('CHG PM certificado no fechamento'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD25i aviso de congelamento gravado na emergencial',
  (select aviso_congelamento is not null from public.mudancas where id = teste.id_pm('CHG PM certificado no fechamento')));

-- ---------------------------------------------------------------------
-- Padrão e modelos (RF-P18, RF-P23, RF-P24)
-- ---------------------------------------------------------------------
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('MUD26 agente nao cria modelo',
  $q$select public.salvar_modelo_mudanca(null, '{"nome": "PM modelo do agente"}'::jsonb)$q$, '42501');
select teste.como(:'ges', 'aal2');
select set_config('pm.modelo', (public.salvar_modelo_mudanca(null, jsonb_build_object(
  'nome', 'PM reiniciar a fila', 'descricao', 'Reinício programado da fila de e-mails',
  'servico_id', current_setting('pm.sbaixa')::bigint, 'grupo_id', current_setting('pm.ga')::bigint,
  'plano_implementacao', 'Parar e subir a fila', 'plano_teste', 'Enviar mensagem de teste',
  'plano_reversao', 'Subir a fila anterior', 'tempo_reversao_minutos', 10, 'janela_maxima_minutos', 120),
  jsonb_build_array(
    jsonb_build_object('titulo', 'CTASK PM avisar usuarios', 'fase', 'planejamento', 'grupo_id', current_setting('pm.ga')::bigint),
    jsonb_build_object('titulo', 'CTASK PM reiniciar a fila', 'fase', 'implementacao', 'grupo_id', current_setting('pm.ga')::bigint)))
  ->> 'id'), false);
select set_config('pm.rapido', (public.salvar_modelo_mudanca(null, jsonb_build_object(
  'nome', 'PM limpar o cache', 'descricao', 'Limpeza do cache da intranet',
  'servico_id', current_setting('pm.sbaixa')::bigint,
  'plano_implementacao', 'Limpar o cache', 'plano_teste', 'Abrir a página inicial',
  'plano_reversao', 'Nada a reverter', 'tempo_reversao_minutos', 1, 'janela_maxima_minutos', 240)) ->> 'id'), false);
select teste.ok('MUD26b modelo nasce inativo',
  (select situacao = 'inativo' from public.modelos_mudanca where id = current_setting('pm.modelo')::bigint));
select teste.ok('MUD26b.2 gestor ativa o modelo da fila',
  teste.exec(format($q$select public.definir_situacao_modelo(%s, 'ativo')$q$, current_setting('pm.modelo'))) = 1);
select teste.ok('MUD26b.3 gestor ativa o modelo do cache',
  teste.exec(format($q$select public.definir_situacao_modelo(%s, 'ativo')$q$, current_setting('pm.rapido'))) = 1);
select teste.como(:'ag', 'aal2');
select teste.ok('MUD27 padrao do modelo: planos copiados, risco baixo, CTASK do modelo',
  teste.exec(format($q$select public.registrar_mudanca('padrao', 'CHG PM reiniciar a fila', null, %s, %L, null, %s)$q$,
    current_setting('pm.ga'), :'ag', current_setting('pm.modelo'))) = 1);
select set_config('pm.p', teste.id_pm('CHG PM reiniciar a fila')::text, false);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD27b padrao com o modelo, risco baixo e planos do modelo',
  (select m.risco = 'baixo' and m.plano_teste = 'Enviar mensagem de teste' and m.modelo_id = current_setting('pm.modelo')::bigint
          and t.servico_id = current_setting('pm.sbaixa')::bigint and t.estado = 'rascunho'
     from public.mudancas m join public.tarefas t on t.id = m.id where m.id = current_setting('pm.p')::bigint)
  and (select array_agg(t.estado order by t.id) from public.tarefas t where t.pai_id = current_setting('pm.p')::bigint)
      = array['aberta', 'pendente']);
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('MUD27c plano da padrao nao muda',
  format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object('plano_teste', 'Outro'))$q$,
    current_setting('pm.p')), '23514');
select teste.erro('MUD27d padrao com CTASK de planejamento aberta nao agenda',
  format($q$do $x$ begin
     perform public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
       'janela_inicio', now() + interval '2 days', 'janela_fim', now() + interval '2 days 1 hour'));
     perform public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'agendada');
   end $x$$q$, current_setting('pm.p')), '23514');
select teste.ok('MUD27e CTASK de planejamento concluida',
  teste.exec(format($q$select public.mudar_estado_registro(%1$s, teste.versao_pm(%1$s), 'concluida', null, 'Usuários avisados')$q$,
    teste.id_pm('CTASK PM avisar usuarios'))) = 1);
select teste.erro('MUD27f janela acima do maximo do modelo nao agenda',
  format($q$do $x$ begin
     perform public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
       'janela_inicio', now() + interval '2 days', 'janela_fim', now() + interval '2 days 3 hours'));
     perform public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'agendada');
   end $x$$q$, current_setting('pm.p')), '23514');
select teste.erro('MUD27g padrao dentro do congelamento nao agenda',
  format($q$do $x$ begin
     perform public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
       'janela_inicio', now() + interval '20 days 1 hour', 'janela_fim', now() + interval '20 days 2 hours'));
     perform public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'agendada');
   end $x$$q$, current_setting('pm.p')), '23514');
select teste.ok('MUD27h padrao agenda sem aprovacao, pre-aprovada pelo modelo',
  teste.exec(format($q$select public.salvar_mudanca(%1$s, teste.versao_pm(%1$s), jsonb_build_object(
       'janela_inicio', now() + interval '2 days', 'janela_fim', now() + interval '2 days 1 hour'))$q$,
    current_setting('pm.p'))) = 1);
select teste.ok('MUD27h.2 padrao agendada',
  teste.exec(format($q$select public.avancar_mudanca(%1$s, teste.versao_pm(%1$s), 'agendada')$q$,
    current_setting('pm.p'))) = 1);
select teste.erro('MUD27j padrao agendada nao se reprograma para o congelamento',
  format($q$select public.reprogramar_mudanca(%1$s, teste.versao_pm(%1$s), now() + interval '20 days 5 hours',
    now() + interval '20 days 6 hours')$q$, current_setting('pm.p')), '23514');
select teste.erro('MUD27k padrao agendada nao passa do maximo do modelo',
  format($q$select public.reprogramar_mudanca(%1$s, teste.versao_pm(%1$s), now() + interval '3 days',
    now() + interval '3 days 3 hours')$q$, current_setting('pm.p')), '23514');
select teste.ok('MUD27l padrao reprogramada continua agendada',
  (select public.reprogramar_mudanca(current_setting('pm.p')::bigint, teste.versao_pm(current_setting('pm.p')::bigint),
     now() + interval '3 days', now() + interval '3 days 1 hour') ->> 'estado') = 'agendada');
select teste.erro('MUD28 converter em normal so no rascunho',
  format($q$select public.converter_em_normal(%1$s, teste.versao_pm(%1$s))$q$, current_setting('pm.p')), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD27i nota de pre-aprovacao e nenhuma APR',
  exists (select 1 from public.notas_privadas where tarefa_id = current_setting('pm.p')::bigint and origem = 'sistema'
            and corpo like 'Pré-aprovada pelo modelo PM reiniciar a fila, ativado por ges.pm em %')
  and not exists (select 1 from public.aprovacoes where tarefa_id = current_setting('pm.p')::bigint));

-- Duas padrão do mesmo modelo com falha em 90 dias suspendem o modelo.
select teste.como(:'ag', 'aal2'); set role authenticated;
do $$
declare
  v_id bigint;
  i    integer;
begin
  for i in 1 .. 2 loop
    v_id := (public.registrar_mudanca('padrao', 'CHG PM limpar o cache ' || i, null,
               current_setting('pm.ga')::bigint, auth.uid(), null,
               current_setting('pm.rapido')::bigint) ->> 'id')::bigint;
    perform public.salvar_mudanca(v_id, teste.versao_pm(v_id), jsonb_build_object(
      'janela_inicio', now() - interval '5 minutes', 'janela_fim', now() + interval '30 minutes'));
    perform public.avancar_mudanca(v_id, teste.versao_pm(v_id), 'agendada');
    perform public.avancar_mudanca(v_id, teste.versao_pm(v_id), 'em_implementacao');
    perform public.avancar_mudanca(v_id, teste.versao_pm(v_id), 'em_revisao');
    perform public.registrar_resultado_mudanca(v_id, teste.versao_pm(v_id), 'falha',
      'O cache voltou a encher em minutos: falta ajustar a expiração');
    perform public.avancar_mudanca(v_id, teste.versao_pm(v_id), 'fechada');
  end loop;
end;
$$;
select teste.erro('MUD29 modelo suspenso nao gera padrao',
  format($q$select public.registrar_mudanca('padrao', 'CHG PM limpar o cache 3', null, %s, null, null, %s)$q$,
    current_setting('pm.ga'), current_setting('pm.rapido')), '22023');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD29b segunda falha em 90 dias suspende o modelo',
  (select situacao = 'suspenso' from public.modelos_mudanca where id = current_setting('pm.rapido')::bigint));
-- Janela expirada: padrão agendada no passado não começa.
update public.modelos_mudanca set situacao = 'ativo' where id = current_setting('pm.rapido')::bigint;
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.erro('MUD29c janela expirada nao implementa',
  format($q$do $x$
   declare v_id bigint;
   begin
     v_id := (public.registrar_mudanca('padrao', 'CHG PM limpar o cache 4', null, %1$s, auth.uid(), null, %2$s) ->> 'id')::bigint;
     perform public.salvar_mudanca(v_id, teste.versao_pm(v_id), jsonb_build_object(
       'janela_inicio', now() - interval '2 hours', 'janela_fim', now() - interval '1 hour'));
     perform public.avancar_mudanca(v_id, teste.versao_pm(v_id), 'agendada');
     perform public.avancar_mudanca(v_id, teste.versao_pm(v_id), 'em_implementacao');
   end $x$$q$, current_setting('pm.ga'), current_setting('pm.rapido')), '23514');
select teste.ok('MUD28b padrao em rascunho vira normal',
  teste.exec(format($q$select public.registrar_mudanca('padrao', 'CHG PM limpar o cache 5', null, %s, %L, null, %s)$q$,
    current_setting('pm.ga'), :'ag', current_setting('pm.rapido'))) = 1);
select teste.ok('MUD28b.2 padrao em rascunho convertida em normal',
  teste.exec(format($q$select public.converter_em_normal(%1$s, teste.versao_pm(%1$s))$q$,
    teste.id_pm('CHG PM limpar o cache 5'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD28c tipo normal e risco recalculado',
  (select tipo_mudanca = 'normal' and risco = 'medio' from public.mudancas where id = teste.id_pm('CHG PM limpar o cache 5')));

-- ---------------------------------------------------------------------
-- Calendário, contexto e superfície (RF-P25, RF-P26, seção 9)
-- ---------------------------------------------------------------------
select teste.como(:'ag', 'aal2'); set role authenticated;
select teste.ok('MUD30 calendario traz a CHG e o congelamento do intervalo',
  (select jsonb_path_exists(c, '$.mudancas[*] ? (@.id == $id && @.excecao_congelamento == true)',
                            jsonb_build_object('id', current_setting('pm.c')::bigint))
          and jsonb_array_length(c -> 'congelamentos') >= 1
     from (select public.calendario_mudancas(now(), now() + interval '30 days') as c) x));
select teste.erro('MUD30b intervalo acima de 92 dias recusado',
  $q$select public.calendario_mudancas(now(), now() + interval '100 days')$q$, '22023');
select teste.ok('MUD31 contexto da CHG para quem atende',
  (select c ->> 'variante' = 'normal' and (c ->> 'aprovacoes_pendentes')::integer >= 2
     from (select public.contexto_de_mudanca(current_setting('pm.c')::bigint) as c) x));
select teste.como(:'sol', 'aal2');
select teste.ok('MUD31b solicitante sem calendario nem contexto',
  public.calendario_mudancas(now(), now() + interval '30 days') is null
  and public.contexto_de_mudanca(current_setting('pm.c')::bigint) is null);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('MUD32 tabelas novas com RLS, _mfa e _demo_isolado',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relrowsecurity
      and c.relname in ('modelos_mudanca', 'tarefas_modelo_mudanca', 'servicos_mudanca', 'congelamentos_mudanca',
                        'servicos_congelamento')) = 5
  and (select count(*) from pg_policies
        where schemaname = 'public' and permissive = 'RESTRICTIVE'
          and tablename in ('modelos_mudanca', 'tarefas_modelo_mudanca', 'servicos_mudanca', 'congelamentos_mudanca',
                            'servicos_congelamento')
          and (policyname = tablename || '_mfa' or policyname = tablename || '_demo_isolado')) = 10);
select teste.ok('MUD32b nenhuma RPC nova executavel por anon',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public'
                 and p.proname in ('registrar_problema', 'registrar_analise_problema', 'vincular_erro_conhecido',
                                   'resolver_problema', 'fechar_problema', 'contexto_de_problema', 'registrar_mudanca',
                                   'salvar_mudanca', 'avancar_mudanca', 'reprogramar_mudanca', 'elevar_risco_mudanca',
                                   'converter_em_normal', 'conceder_excecao_congelamento', 'reverter_mudanca',
                                   'registrar_resultado_mudanca', 'registrar_revisao_pos_implementacao',
                                   'criar_congelamento', 'salvar_modelo_mudanca', 'definir_situacao_modelo',
                                   'conflitos_da_mudanca', 'calendario_mudancas', 'contexto_de_mudanca')
                 and has_function_privilege('anon', p.oid, 'execute')));
select teste.ok('MUD32c colunas protegidas sem grant de update',
  not has_column_privilege('authenticated', 'public.mudancas', 'risco', 'update')
  and not has_column_privilege('authenticated', 'public.mudancas', 'resultado', 'update')
  and not has_column_privilege('authenticated', 'public.mudancas', 'tipo_mudanca', 'update')
  and not has_column_privilege('authenticated', 'public.mudancas', 'janela_aprovada_inicio', 'update')
  and not has_column_privilege('authenticated', 'public.mudancas', 'excecao_congelamento', 'update')
  and has_column_privilege('authenticated', 'public.mudancas', 'janela_inicio', 'update'));
