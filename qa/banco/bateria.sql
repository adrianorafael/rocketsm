
\set ana     '00000000-0000-0000-0000-00000000000a'
\set bruno   '00000000-0000-0000-0000-00000000000b'
\set carlos  '00000000-0000-0000-0000-00000000000c'
\set julia   '00000000-0000-0000-0000-00000000000d'
\set rafael  '00000000-0000-0000-0000-00000000000e'
\set vera    '00000000-0000-0000-0000-00000000000f'
\set mariana '00000000-0000-0000-0000-000000000010'
\set paula   '00000000-0000-0000-0000-000000000011'
\set helena  '00000000-0000-0000-0000-000000000012'
\set igor    '00000000-0000-0000-0000-000000000013'
\set lucas   '00000000-0000-0000-0000-000000000014'
\set nina    '00000000-0000-0000-0000-000000000015'
\set otto    '00000000-0000-0000-0000-000000000016'
\set rita    '00000000-0000-0000-0000-000000000017'
\set sergio  '00000000-0000-0000-0000-000000000018'

-- =====================================================================
-- Fixtures (como dono; o dono ignora a RLS)
-- =====================================================================
insert into auth.users (id, email) values
 (:'ana','ana@ex.com'),(:'bruno','bruno@ex.com'),(:'carlos','carlos@ex.com'),(:'julia','julia@ex.com'),
 (:'rafael','rafael@ex.com'),(:'vera','vera@ex.com'),(:'mariana','mariana@ex.com'),(:'paula','paula@ex.com'),
 (:'helena','helena@ex.com'),(:'igor','igor@ex.com'),(:'lucas','lucas@ex.com'),(:'nina','nina@ex.com'),
 (:'otto','otto@ex.com'),(:'rita','rita@ex.com'),(:'sergio','sergio@ex.com');
insert into public.perfis (id, nome, email) select id, split_part(email,'@',1), email from auth.users;
insert into public.papeis_usuario (usuario_id, papel) values
 (:'carlos','agente'),(:'julia','agente'),(:'rafael','administrador'),(:'vera','auditor'),(:'helena','agente'),
 (:'igor','agente'),(:'lucas','agente'),(:'nina','agente'),(:'otto','agente'),(:'rita','agente'),(:'sergio','agente');
update public.instalacao set nome_empresa = 'Metalúrgica Exemplo';
-- Grupos: 1 SD N1, 2 Acessos, 3 RH (restrito), 4 Infra, 5 Redes, 6 Leitura N2, 7 Sem INC, 8 NOC, 9 RH Pai
insert into public.grupos (nome) values ('Service Desk N1'),('Acessos e Identidade'),('RH Confidencial'),('Infraestrutura'),
 ('Redes'),('Leitura N2'),('Sem INC'),('NOC'),('RH Pai');
update public.grupos set restrito = true where id = 3;
update public.grupos set pai_id = 9, visivel_para_grupo_pai = true where id = 3;
insert into public.membros_grupo (grupo_id, usuario_id) values (1,:'carlos'),(2,:'julia'),(3,:'helena'),(4,:'igor'),
 (5,:'lucas'),(6,:'nina'),(7,:'otto'),(8,:'rita'),(9,:'sergio');
insert into public.acessos_grupo_tipo (grupo_id, tipo, nivel) values
 (6,'incidente','ler_atribuidos'),(7,'incidente','nenhum'),(8,'incidente','ler_todos'),(8,'item_requisicao','ler_todos');
insert into public.portais (slug, nome, publico) values ('atendimento-ti','Atendimento TI', true),('interno','Interno', false);
insert into public.itens_catalogo (nome, publicado, publico_anonimo) values ('Acesso ao ERP', true, true);
insert into public.itens_catalogo (nome, publicado, sensivel, grupo_restrito_id) values ('Desligamento', true, true, 3);
insert into public.itens_catalogo (nome, publicado, publico_anonimo) values ('Item do portal interno', true, true);
insert into public.itens_catalogo (nome, publicado, publico_anonimo) values ('Só para logados', true, false);
insert into public.itens_catalogo_portais values (1,1),(2,1),(3,2),(4,1);
insert into public.versoes_formulario (item_catalogo_id, versao, definicao) values
 (1,1,'[{"nome_tecnico":"perfil_erp","obrigatoria":false}]'),(2,1,'[]');
insert into public.categorias_conhecimento (nome) values ('Geral');
insert into public.artigos (numero, titulo, corpo, estado, visibilidade, publicado_em) values
 ('KB0000001','Como trocar a senha','Passo a passo','publicado','publico', now()),
 ('KB0000002','Procedimento interno do portal','Texto','publicado','portal', now()),
 ('KB0000003','Rascunho público','Texto','rascunho','publico', null);
insert into public.artigos_portais values (1,1),(2,1),(3,1);

-- REQ 1 (Paula): RITM 2 (Ana) com SCTASK 4 (Acessos) e SCTASK 5 (Redes); RITM 3 (Bruno) com SCTASK 6 (Infra)
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id) values ('requisicao','aberta','Pedido da Paula',:'paula',:'paula');
insert into public.requisicoes (id) values (1);
insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id) values
 ('item_requisicao',1,'aberto','ERP para Ana',:'paula'),('item_requisicao',1,'aberto','ERP para Bruno',:'paula');
insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id, respostas) values
 (2,1,1,:'ana','{"perfil_erp":"compras"}'),(3,1,1,:'bruno','{"perfil_erp":"fiscal"}');
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id) values
 ('tarefa_catalogo',2,'aberta','Criar conta ERP Ana',2),('tarefa_catalogo',2,'aberta','Liberar porta para Ana',5),
 ('tarefa_catalogo',3,'aberta','Criar conta ERP Bruno',4);
insert into public.tarefas_catalogo (id, ordem) values (4,1),(5,2),(6,1);
commit;
-- INC 7 (Mariana, SD N1), INC 8 (Leitura N2), INC 9 (Sem INC), INC 10 (Infra)
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id) values
 ('incidente','novo','VPN não conecta',:'mariana',1),('incidente','novo','Lentidão N2',:'mariana',6),
 ('incidente','novo','Fora do grupo',:'mariana',7),('incidente','novo','Servidor de arquivos',:'mariana',4);
insert into public.incidentes (id) values (7),(8),(9),(10);
commit;
-- REQ 11 (Paula) com RITM 12 sensível (RH)
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id) values ('requisicao','aberta','Desligamento',:'paula');
insert into public.requisicoes (id) values (11);
insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, grupo_atribuido_id, sensivel, grupo_restrito_id)
 values ('item_requisicao',11,'aberto','Desligamento de X',:'paula',3,true,3);
insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id) values (12,2,2,:'paula');
commit;
-- ITASK 13, filha do INC 7, para o grupo Redes (Lucas)
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id) values ('tarefa_incidente',7,'aberta','Liberar porta 443',5);
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values
 (7,:'carlos','Senha do switch core: trocar amanhã'),
 (2,:'julia','Nota do RITM pai: conferir centro de custo'),
 (3,:'igor','Nota do RITM irmão: notebook com teclado ruim'),
 (4,:'julia','Nota da SCTASK de Acessos: conta criada'),
 (5,:'lucas','Nota da irmã Redes: porta 22 liberada no firewall'),
 (12,:'helena','Motivo do desligamento: confidencial');
insert into public.notas_publicas (tarefa_id, autor_id, corpo) values (7,:'carlos','Estamos verificando');
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo) values
 (7,'nota_privada','interna','Nota privada adicionada por carlos'),(7,'nota_publica','publica','Estamos verificando');
-- Origens de integração
insert into public.origens_integracao (nome, tipo, modo_autenticacao, prefixo, hash_chave, escopos, equivalente_agente,
  responsavel_id, estado, todos_os_grupos) values
 ('Monitoramento','api_rest','chave_api','AAAA0001', sha256('chave-1'::bytea), '{incidentes:escrever,incidentes:ler,registros:status}', false, :'rafael','ativa', false),
 ('ERP','api_rest','chave_api','AAAA0002', sha256('chave-2'::bytea), '{incidentes:ler,notas_privadas:ler}', true, :'rafael','ativa', false),
 ('Sem nota','api_rest','chave_api','AAAA0003', sha256('chave-3'::bytea), '{incidentes:ler}', false, :'rafael','ativa', false),
 ('Suspensa','api_rest','chave_api','AAAA0004', sha256('chave-4'::bytea), '{incidentes:ler,notas_privadas:ler}', true, :'rafael','suspensa', false);
insert into public.grupos_origem_integracao values (1,4),(2,1),(3,1),(4,1);

-- =====================================================================
-- 1. Paridade: política de tarefas x pode_ver_tarefa, para cada pessoa
-- =====================================================================
create function teste.paridade() returns void language plpgsql as $$
declare u uuid; a text; b text;
begin
  for u in select id from public.perfis order by id loop
    perform teste.como(u::text);
    set local role authenticated;
    select string_agg(id::text, ',' order by id) into a from public.tarefas;
    reset role;
    select string_agg(t.id::text, ',' order by t.id) into b from public.tarefas t where privado.pode_ver_tarefa(t.id);
    perform teste.ok('paridade ' || (select nome from public.perfis where id = u), a is not distinct from b,
                     coalesce(a,'-') || ' | ' || coalesce(b,'-'));
  end loop;
end $$;
-- pode_ver_tarefa precisa do claim; como dono, a função usa o claim corrente.
begin; select teste.paridade(); commit;

-- =====================================================================
-- 2. (a) Agente da SCTASK
-- =====================================================================
select teste.como(:'julia'); set role authenticated;
select teste.ok('a1 julia ve a propria SCTASK 4', (select count(*) from public.tarefas where id = 4) = 1);
select teste.ok('a2 julia ve o RITM pai 2', (select count(*) from public.tarefas where id = 2) = 1);
select teste.ok('a3 julia nao ve o RITM irmao 3', (select count(*) from public.tarefas where id = 3) = 0);
select teste.ok('a4 julia nao ve a linha da REQ 1', (select count(*) from public.tarefas where id = 1) = 0);
select teste.ok('a5 julia nao ve a SCTASK irma 5', (select count(*) from public.tarefas where id = 5) = 0);
select teste.ok('a6 julia nao le nota privada da SCTASK irma 5', (select count(*) from public.notas_privadas where tarefa_id = 5) = 0);
select teste.ok('a7 julia le nota privada do RITM pai 2', (select count(*) from public.notas_privadas where tarefa_id = 2) = 1);
select teste.ok('a8 julia nao le nota privada do RITM irmao 3', (select count(*) from public.notas_privadas where tarefa_id = 3) = 0);
select teste.ok('a9 julia le nota privada da propria SCTASK 4', (select count(*) from public.notas_privadas where tarefa_id = 4) = 1);
select teste.ok('a10 julia escreve nota privada no RITM pai',
  teste.exec($q$insert into public.notas_privadas (tarefa_id, corpo) values (2, 'Resposta do agente da SCTASK')$q$) = 1);
select teste.erro('a11 julia nao escreve nota privada na SCTASK irma',
  $q$insert into public.notas_privadas (tarefa_id, corpo) values (5, 'tentativa')$q$);
select teste.ok('a12 julia nao altera o RITM pai', teste.exec($q$update public.tarefas set titulo = 'x' where id = 2$q$) = 0);
select teste.ok('a13 julia escreve nota publica no RITM pai',
  teste.exec($q$insert into public.notas_publicas (tarefa_id, corpo) values (2, 'Conta em criação')$q$) = 1);
select teste.erro('a14 nota publica em SCTASK recusada (RN-368)',
  $q$insert into public.notas_publicas (tarefa_id, corpo) values (4, 'publica em tarefa')$q$);
select teste.ok('a15 cabecalho da REQ para julia: 1 linha com o numero',
  (select count(*) from public.cabecalho_requisicao(1) c where c.numero = (select numero from public.tarefas where id = 2) is not null) = 1);
select teste.ok('a16 resumo das irmas para julia: so a SCTASK 5, grupo Redes',
  (select string_agg(grupo_nome, ',') from public.resumo_tarefas_irmas(4)) = 'Redes');
select teste.ok('a17 resumo das irmas de tarefa alheia: vazio', (select count(*) from public.resumo_tarefas_irmas(6)) = 0);
select teste.ok('a18 julia nao ve anexos internos nem eventos da irma', (select count(*) from public.eventos_atividade where tarefa_id = 5) = 0);
reset role;
select teste.ok('a19 colunas do cabecalho da REQ',
  pg_get_function_result('public.cabecalho_requisicao(bigint)'::regprocedure)
  = 'TABLE(numero text, solicitante_id uuid, solicitante_nome text, criado_em timestamp with time zone)');
select teste.ok('a20 colunas do resumo das irmas',
  pg_get_function_result('public.resumo_tarefas_irmas(bigint)'::regprocedure)
  = 'TABLE(numero text, titulo text, grupo_nome text, estado text, etapa smallint)');
-- gêmeos positivos
select teste.como(:'igor'); set role authenticated;
select teste.ok('a21 igor (SCTASK 6) ve o RITM 3', (select count(*) from public.tarefas where id = 3) = 1);
select teste.ok('a22 igor le a nota privada do RITM 3', (select count(*) from public.notas_privadas where tarefa_id = 3) = 1);
reset role;
select teste.como(:'lucas'); set role authenticated;
select teste.ok('a23 lucas ve a SCTASK 5', (select count(*) from public.tarefas where id = 5) = 1);
select teste.ok('a24 lucas le a nota privada da SCTASK 5', (select count(*) from public.notas_privadas where tarefa_id = 5) = 1);
reset role;
select teste.como(:'paula'); set role authenticated;
select teste.ok('a25 paula (solicitante) ve a REQ 1 inteira', (select count(*) from public.tarefas where id = 1) = 1);
reset role;
select teste.como(:'bruno'); set role authenticated;
select teste.ok('a26 bruno ve o proprio RITM 3', (select count(*) from public.tarefas where id = 3) = 1);
select teste.ok('a27 bruno nao ve o RITM 2 da Ana', (select count(*) from public.tarefas where id = 2) = 0);
select teste.ok('a28 bruno nao ve a linha da REQ', (select count(*) from public.tarefas where id = 1) = 0);
select teste.ok('a29 bruno ve o cabecalho da REQ', (select count(*) from public.cabecalho_requisicao(1)) = 1);
select teste.ok('a30 bruno nao ve SCTASK', (select count(*) from public.tarefas where tipo = 'tarefa_catalogo') = 0);
reset role;
select teste.como(:'otto'); set role authenticated;
select teste.ok('a31 cabecalho da REQ para quem nao tem vinculo: vazio', (select count(*) from public.cabecalho_requisicao(1)) = 0);
reset role;

-- ITASK (incidentes.md): o agente da ITASK lê o INC pai inteiro, sem alterá-lo
select teste.como(:'lucas'); set role authenticated;
select teste.ok('t1 agente da ITASK ve o INC pai', (select count(*) from public.tarefas where id = 7) = 1);
select teste.ok('t2 agente da ITASK le nota privada do INC pai', (select count(*) from public.notas_privadas where tarefa_id = 7) >= 1);
select teste.ok('t3 agente da ITASK nao altera o INC pai', teste.exec($q$update public.tarefas set titulo = 'x' where id = 7$q$) = 0);
select teste.erro('t4 agente da ITASK nao escreve nota privada no INC pai', $q$insert into public.notas_privadas (tarefa_id, corpo) values (7, 'x')$q$);
select teste.ok('t5 agente da ITASK escreve nota privada na ITASK',
  teste.exec($q$insert into public.notas_privadas (tarefa_id, corpo) values (13, 'Porta liberada')$q$) = 1);
reset role;
select teste.como(:'carlos'); set role authenticated;
select teste.ok('t6 agente do INC ve e altera a ITASK filha', teste.exec($q$update public.tarefas set titulo = 'Liberar porta 443 no firewall' where id = 13$q$) = 1);
reset role;

-- =====================================================================
-- 3. Sensível (RN-030, RF-330)
-- =====================================================================
select teste.abrir_trilha();
select teste.como(:'rafael'); set role authenticated;
select teste.ok('s1 administrador nao ve RITM sensivel 12', (select count(*) from public.tarefas where id = 12) = 0);
select teste.ok('s2 administrador nao le nota do sensivel', (select count(*) from public.notas_privadas where tarefa_id = 12) = 0);
select teste.ok('s3 administrador ve o resumo do sensivel (numero, grupo)',
  (select count(*) from public.resumo_registros_sensiveis() r where r.grupo_nome = 'RH Confidencial') = 1);
select teste.ok('s4 administrador nao ve auditoria sensivel', (select count(*) from public.auditoria where tarefa_id = 12) = 0);
select teste.ok('s5 administrador ve registro nao sensivel', (select count(*) from public.tarefas where id = 7) = 1);
reset role;
select teste.como(:'helena'); set role authenticated;
select teste.ok('s6 helena (RH) ve o sensivel', (select count(*) from public.tarefas where id = 12) = 1);
select teste.ok('s7 helena le a nota do sensivel', (select count(*) from public.notas_privadas where tarefa_id = 12) = 1);
reset role;
select teste.como(:'vera'); set role authenticated;
select teste.ok('s8 auditor ve o sensivel', (select count(*) from public.tarefas where id = 12) = 1);
select teste.ok('s9 auditor ve auditoria sensivel', (select count(*) from public.auditoria where tarefa_id = 12) > 0);
reset role;
select teste.fechar_trilha();
select teste.como(:'sergio'); set role authenticated;
select teste.ok('s10 grupo pai por heranca nao abre sensivel', (select count(*) from public.tarefas where id = 12) = 0);
reset role;
select teste.como(:'rita'); set role authenticated;
select teste.ok('s11 ler_todos nao abre sensivel', (select count(*) from public.tarefas where id = 12) = 0);
select teste.ok('s12 ler_todos em RITM abre RITM nao sensivel', (select count(*) from public.tarefas where id = 3) = 1);
reset role;
select teste.como(:'julia'); set role authenticated;
select teste.ok('s13 nao administrador nao usa o resumo de sensiveis', (select count(*) from public.resumo_registros_sensiveis()) = 0);
reset role;

-- =====================================================================
-- 4. Níveis por tipo (RF-327)
-- =====================================================================
select teste.como(:'nina'); set role authenticated;
select teste.ok('n1 ler_atribuidos le o INC 8', (select count(*) from public.tarefas where id = 8) = 1);
select teste.ok('n2 ler_atribuidos nao altera o INC 8', teste.exec($q$update public.tarefas set titulo = 'x' where id = 8$q$) = 0);
select teste.erro('n3 ler_atribuidos nao escreve nota privada', $q$insert into public.notas_privadas (tarefa_id, corpo) values (8, 'x')$q$);
reset role;
select teste.como(:'otto'); set role authenticated;
select teste.ok('n4 nenhum nao le o INC 9', (select count(*) from public.tarefas where id = 9) = 0);
reset role;
select teste.como(:'rita'); set role authenticated;
select teste.ok('n5 ler_todos le o INC 9 e o INC 10', (select count(*) from public.tarefas where id in (9, 10)) = 2);
select teste.ok('n6 ler_todos nao altera INC de outro grupo', teste.exec($q$update public.tarefas set titulo = 'x' where id = 10$q$) = 0);
reset role;
select teste.como(:'igor'); set role authenticated;
select teste.ok('n7 atender_atribuidos altera o INC 10', teste.exec($q$update public.tarefas set titulo = 'Servidor de arquivos lento' where id = 10$q$) = 1);
reset role;
select teste.como(:'carlos'); set role authenticated;
select teste.ok('n8 carlos escreve nota privada no INC 7',
  teste.exec($q$insert into public.notas_privadas (tarefa_id, corpo) values (7, 'Verificar logs do FW-SP-02')$q$) = 1);
select teste.erro('n9 sem grant para marcar sensivel', $q$update public.tarefas set sensivel = true where id = 7$q$);
reset role;

-- =====================================================================
-- 5. Solicitante e nota privada
-- =====================================================================
select teste.como(:'mariana'); set role authenticated;
select teste.erro('p1 solicitante nao escreve nota privada', $q$insert into public.notas_privadas (tarefa_id, corpo) values (7, 'x')$q$);
select teste.ok('p2 solicitante escreve nota publica', teste.exec($q$insert into public.notas_publicas (tarefa_id, corpo) values (7, 'Obrigada')$q$) = 1);
select teste.ok('p3 solicitante nao le nota privada (direto e por juncao)',
  (select count(n.id) from public.tarefas t left join public.notas_privadas n on n.tarefa_id = t.id where t.id = 7) = 0);
select teste.ok('p4 solicitante ve o proprio INC', (select count(*) from public.tarefas where id = 7) = 1);
select teste.ok('p5 solicitante nao ve evento interno', (select count(*) from public.eventos_atividade where visibilidade = 'interna') = 0);
-- Spec 0004: os gatilhos também gravam eventos públicos (criação do INC, nota
-- pública); a verificação olha o evento da fixture.
select teste.ok('p6 solicitante ve evento publico',
  (select count(*) from public.eventos_atividade where visibilidade = 'publica' and resumo = 'Estamos verificando') = 1);
select teste.ok('p7 autor da nota vem da sessao', (select bool_and(autor_id = auth.uid()) from public.notas_publicas where corpo = 'Obrigada'));
select teste.erro('p8 solicitante nao muda a propria coluna vip', $q$update public.perfis set vip = true where id = auth.uid()$q$);
select teste.ok('p9 solicitante muda tema e densidade', teste.exec($q$update public.perfis set tema = 'escuro', densidade = 'compacta' where id = auth.uid()$q$) = 1);
reset role;

-- =====================================================================
-- 6. (b) Papel de integração
-- =====================================================================
-- A conexão de integração não carrega JWT de pessoa.
select set_config('request.jwt.claims', '', false);
set role feedsm_integracao;
select teste.ok('i1 sem origem na transacao nada aparece', (select count(*) from public.tarefas) = 0);
begin;
select teste.origem('3', 'chave-3');
select teste.ok('i2 origem sem notas_privadas:ler nao le nota privada', (select count(*) from public.notas_privadas where tarefa_id = 7) = 0);
select teste.ok('i3 a mesma origem le o INC 7 do grupo alcancado', (select count(*) from public.tarefas where id = 7) = 1);
select teste.ok('i4 a mesma origem le a nota publica do INC 7', (select count(*) from public.notas_publicas where tarefa_id = 7) >= 1);
select teste.ok('i5 registros:status sem o escopo: vazio', (select count(*) from public.integracao_status_registro((select numero from public.tarefas where id = 7))) = 0);
commit;
begin;
select teste.origem('2', 'chave-2');
select teste.ok('i6 origem com notas_privadas:ler le nota privada do grupo alcancado', (select count(*) from public.notas_privadas where tarefa_id = 7) >= 1);
select teste.ok('i7 origem com o escopo nao le nota privada fora dos grupos', (select count(*) from public.notas_privadas where tarefa_id in (2, 3, 4, 5, 10, 12)) = 0);
select teste.ok('i8 origem nao ve INC fora dos grupos', (select count(*) from public.tarefas where id = 10) = 0);
select teste.ok('i9 origem nao ve REQ, RITM nem SCTASK alheios', (select count(*) from public.tarefas where tipo <> 'incidente') = 0);
commit;
begin;
select teste.origem('4', 'chave-4');
select teste.ok('i10 origem suspensa nao le nada', (select count(*) from public.notas_privadas) + (select count(*) from public.tarefas) = 0);
commit;
begin;
select teste.origem('x; drop', 'chave-1');
select teste.ok('i11 valor invalido no GUC nega', (select count(*) from public.tarefas) = 0);
commit;
begin;
select teste.ok('i12 autenticar com hash correto devolve a origem', teste.autenticar('AAAA0001', 'chave-1') = 1);
select teste.ok('i13 autenticar grava a origem na transacao', current_setting('feedsm.origem_id', true) = '1');
select teste.ok('i14 origem 1 ve o INC 10 do grupo Infra', (select count(*) from public.tarefas where id = 10) = 1);
select teste.ok('i15 origem 1 nao le nota privada (sem escopo)', (select count(*) from public.notas_privadas where tarefa_id = 10) = 0);
select teste.ok('i16 origem 1 cria INC no grupo alcancado',
  teste.exec($q$insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, canal_abertura, origem_integracao_id)
     values ('incidente', 'novo', 'Disco cheio em SRV-ARQ-01', '00000000-0000-0000-0000-000000000010', 4, 'monitoramento', 1)$q$) = 1);
select teste.ok('i17 origem 1 cria a extensao do INC',
  teste.exec($q$insert into public.incidentes (id) select id from public.tarefas where titulo = 'Disco cheio em SRV-ARQ-01'$q$) = 1);
select teste.erro('i18 origem 1 nao cria INC em grupo nao alcancado',
  $q$insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, canal_abertura, origem_integracao_id)
     values ('incidente', 'novo', 'x', '00000000-0000-0000-0000-000000000010', 1, 'monitoramento', 1)$q$);
select teste.erro('i19 origem 1 nao se passa pela origem 2',
  $q$insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, canal_abertura, origem_integracao_id)
     values ('incidente', 'novo', 'x', '00000000-0000-0000-0000-000000000010', 4, 'monitoramento', 2)$q$);
select teste.erro('i20 origem 1 nao cria registro sensivel',
  $q$insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, canal_abertura, origem_integracao_id, sensivel, grupo_restrito_id)
     values ('incidente', 'novo', 'x', '00000000-0000-0000-0000-000000000010', 4, 'monitoramento', 1, true, 3)$q$);
select teste.ok('i21 nota automatica no INC que a origem criou',
  teste.exec($q$insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id)
     select id, 'Alerta repetido: 3 ocorrencias', 'sistema', 1 from public.tarefas where titulo = 'Disco cheio em SRV-ARQ-01'$q$) = 1);
select teste.erro('i22 nota privada api sem escopo recusada',
  $q$insert into public.notas_privadas (tarefa_id, corpo, origem, origem_integracao_id) values (10, 'x', 'api', 1)$q$);
select teste.erro('i23 nota publica api sem escopo recusada',
  $q$insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id) values (10, 'x', 'api', 1)$q$);
select teste.ok('i24 origem 1 atualiza INC alcancado', teste.exec($q$update public.tarefas set prioridade = 'P2' where id = 10$q$) = 1);
select teste.ok('i25 origem 1 nao atualiza INC fora do alcance', teste.exec($q$update public.tarefas set prioridade = 'P2' where id = 7$q$) = 0);
select teste.ok('i26 registros:status com escopo', (select count(*) from public.integracao_status_registro((select numero from public.tarefas where id = 10))) = 1);
select teste.erro('i27 integracao nao le origens_integracao', $q$select * from public.origens_integracao$q$);
select teste.ok('i28 fila de entrada da propria origem',
  teste.exec($q$insert into public.entregas_recebidas (origem_id, corpo, tamanho_bytes) values (1, '{}', 2)$q$) = 1);
select teste.erro('i29 fila de entrada de outra origem recusada',
  $q$insert into public.entregas_recebidas (origem_id, corpo, tamanho_bytes) values (2, '{}', 2)$q$);
commit;
begin;
select teste.ok('i30 autenticar com hash errado devolve nulo', teste.autenticar('AAAA0001', 'errada') is null);
select teste.ok('i31 e nada aparece', (select count(*) from public.tarefas) = 0);
commit;
reset role;
select teste.ok('i32 INC da integracao auditado como integracao',
  (select count(*) from public.auditoria a join public.tarefas t on a.tabela = 'tarefas' and a.registro_id = t.id::text
    where t.titulo = 'Disco cheio em SRV-ARQ-01' and a.ator_tipo = 'integracao' and a.origem_integracao_id = 1) = 1);
select teste.ok('i33 papel de integracao sem BYPASSRLS',
  (select not rolbypassrls from pg_roles where rolname = 'feedsm_integracao'));
select teste.como(:'julia'); set role authenticated;
select teste.erro('i34 usuario nao chama integracao_autenticar', $q$select teste.autenticar('AAAA0001', 'chave-1')$q$);
reset role;

-- =====================================================================
-- 7. (c) Auditoria imutável
-- =====================================================================
select set_config('teste.n_aud', (select count(*)::text from public.auditoria), false);
select teste.ok('c0 ha linhas de auditoria', current_setting('teste.n_aud')::int > 0);
select teste.erro('c1 dono nao altera linha existente', $q$update public.auditoria set acao = 'x' where id = (select min(id) from public.auditoria)$q$);
select teste.erro('c2 dono nao apaga linha existente', $q$delete from public.auditoria where id = (select min(id) from public.auditoria)$q$);
select teste.erro('c3 dono nao altera direto na particao', $q$update public.auditoria_2026 set acao = 'x'$q$);
select teste.erro('c4 dono nao apaga direto na particao', $q$delete from public.auditoria_2026$q$);
select teste.erro('c5 dono nao trunca a particao', $q$truncate public.auditoria_2026$q$);
select teste.erro('c6 dono nao trunca a tabela', $q$truncate public.auditoria$q$);
set role service_role;
select teste.erro('c7 service_role nao apaga', $q$delete from public.auditoria$q$);
select teste.erro('c8 service_role nao altera', $q$update public.auditoria set acao = 'x'$q$);
reset role;
select teste.como(:'vera'); set role authenticated;
select teste.erro('c9 auditor nao altera', $q$update public.auditoria set acao = 'x'$q$);
reset role;
select teste.ok('c10 contagem intacta', (select count(*) from public.auditoria) = current_setting('teste.n_aud')::int);
select teste.ok('c11 auditoria sem o texto das notas privadas',
  (select count(*) from public.auditoria where coalesce(antes::text, '') || coalesce(depois::text, '') like '%switch core%') = 0);

-- =====================================================================
-- 8. Lote de demonstração (P-029)
-- =====================================================================
insert into public.lotes_demo (id, descricao) values ('11111111-1111-1111-1111-111111111111', 'Lote de teste');
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id, lote_demo_id)
 values ('incidente','novo','INC de demonstração',:'mariana',1,'11111111-1111-1111-1111-111111111111');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'INC de demonstração';
commit;
select teste.ok('d1 auditoria do lote marcada com lote_demo_id',
  (select count(*) from public.auditoria where lote_demo_id = '11111111-1111-1111-1111-111111111111') >= 2);
delete from public.lotes_demo where id = '11111111-1111-1111-1111-111111111111';
select teste.ok('d2 remover o lote apaga o registro', (select count(*) from public.tarefas where titulo = 'INC de demonstração') = 0);
select teste.ok('d3 a auditoria do lote continua',
  (select count(*) from public.auditoria where lote_demo_id = '11111111-1111-1111-1111-111111111111') >= 2);

-- =====================================================================
-- 9. Violação de SLA
-- =====================================================================
insert into public.calendarios (nome) values ('Comercial SP');
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id)
 values ('INC resolução', 'incidente', 'pedido', 'resolucao', 480, 1);
insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em, estado) values (7, 1, now() - interval '1 hour', 'violado');
insert into public.violacoes_sla (relogio_id, tarefa_id, definicao_sla_id, metrica, meta_minutos, prazo_em, grupo_id)
 values (1, 7, 1, 'resolucao', 480, now() - interval '1 hour', 1);
select teste.ok('v1 justificativa aceita uma vez',
  teste.exec($q$update public.violacoes_sla set justificativa = 'Fornecedor atrasou a peça', justificado_em = now() where id = 1$q$) = 1);
select teste.erro('v2 segunda justificativa recusada', $q$update public.violacoes_sla set justificativa = 'Outra justificativa', justificado_em = now() where id = 1$q$);
select teste.erro('v3 violacao fora de lote nao se apaga', $q$delete from public.violacoes_sla where id = 1$q$);
select teste.como(:'carlos'); set role authenticated;
select teste.ok('v4 agente do grupo le a violacao', (select count(*) from public.violacoes_sla where tarefa_id = 7) = 1);
select teste.ok('v5 agente le o relogio no estado em_curso ou violado', (select count(*) from public.relogios_sla where tarefa_id = 7) = 1);
reset role;
select teste.como(:'mariana'); set role authenticated;
select teste.ok('v6 solicitante nao le a violacao', (select count(*) from public.violacoes_sla) = 0);
reset role;

-- =====================================================================
-- 10. Nota privada na saída (defesa no banco, CTRL-003)
-- =====================================================================
select teste.ok('o1 fila_envios com texto de nota privada bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'mariana@ex.com', 7, 'Atualização: Senha do switch core: trocar amanhã')$q$) = 'bloqueada_nota_privada');
select teste.ok('o2 fila_envios com texto publico aceita',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'mariana@ex.com', 7, 'Estamos verificando')$q$) = 'pendente');
insert into public.webhooks_saida (nome, url, segredo_cifrado, segredo_nonce, eventos) values ('ERP', 'https://erp.exemplo.com/hook', '\x00', '\x000000000000000000000000', '{incidente.atualizado}');
select teste.ok('o3 entregas_webhook com texto de nota privada bloqueada',
  teste.bloqueio($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values (1, 'incidente.atualizado', 7, '{"nota":"Senha do switch core: trocar amanhã"}')$q$) = 'bloqueada_nota_privada');
select teste.ok('o4 entregas_webhook com carga publica aceita',
  teste.bloqueio($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values (1, 'incidente.atualizado', 7, '{"estado":"em_atendimento"}')$q$) = 'pendente');
select teste.erro('o5 webhook nao aceita evento de nota privada',
  $q$insert into public.webhooks_saida (nome, url, segredo_cifrado, segredo_nonce, eventos) values ('x', 'https://x.exemplo.com', '\x00', '\x000000000000000000000000', '{nota_privada.criada}')$q$, '23514');

-- =====================================================================
-- 11. (d) anon e portal público
-- =====================================================================
set role anon;
select teste.ok('d4 anon ve so o portal publico', (select string_agg(slug, ',') from public.portais) = 'atendimento-ti');
select teste.ok('d5 anon ve so o item publicado, publico e de portal publico', (select string_agg(nome, ',') from public.itens_catalogo) = 'Acesso ao ERP');
select teste.ok('d6 anon ve so o artigo publicado e publico', (select string_agg(numero, ',') from public.artigos) = 'KB0000001');
select teste.erro('d7 anon nao le versoes_formulario', $q$select * from public.versoes_formulario$q$);
select teste.erro('d8 anon nao le tarefas', $q$select * from public.tarefas$q$);
select teste.erro('d9 anon nao le grupos', $q$select * from public.grupos$q$);
select teste.erro('d10 anon nao le colunas internas do item', $q$select modelo_tarefas_id from public.itens_catalogo$q$);
select teste.ok('d11 anon le a marca da instalacao', (select count(*) from public.instalacao) = 1);
reset role;
update public.portais set publico = false where id = 1;
set role anon;
select teste.ok('d12 portal deixa de ser publico: anon nao ve itens', (select count(*) from public.itens_catalogo) = 0);
reset role;
update public.portais set publico = true where id = 1;

-- =====================================================================
-- 12. Aprovações, MFA, desativado, Storage, Realtime
-- =====================================================================
-- REV-002: a APR 1 era da Paula, solicitante do RITM 2 (autoaprovação que a
-- revisão provou). Passa a ser do Sérgio, sem vínculo com o pedido.
insert into public.aprovacoes (tarefa_id, aprovador_id) values (2, :'sergio');
select teste.como(:'mariana'); set role authenticated;
select teste.erro('m1 terceiro nao decide aprovacao alheia', $q$select public.decidir_aprovacao(1, 'aprovada', null)$q$, 'P0002');
reset role;
select teste.como(:'sergio'); set role authenticated;
select teste.ok('m2 aprovador sem vinculo com o pedido decide', teste.exec($q$select public.decidir_aprovacao(1, 'aprovada', null)$q$) = 1);
reset role;
select teste.ok('m3 numero da aprovacao gerado', (select numero from public.aprovacoes where id = 1) like 'APR%');
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';
select teste.como(:'carlos', 'aal1'); set role authenticated;
select teste.ok('m4 agente em aal1 nao ve nada', (select count(*) from public.tarefas) = 0);
reset role;
select teste.como(:'carlos', 'aal2'); set role authenticated;
select teste.ok('m5 agente em aal2 ve os seus', (select count(*) from public.tarefas) > 0);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
update public.perfis set ativo = false where id = :'igor';
-- A Prova 77 (sem `p.ativo` em privado.usuario_ativo) derruba a m6.
select teste.como(:'igor'); set role authenticated;
select teste.ok('m6 desativado com JWT valido nao ve nada', (select count(*) from public.tarefas) = 0);
reset role;
update public.perfis set ativo = true where id = :'igor';
-- Storage: anexo interno do INC 7
insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho, verificacao, enviado_por)
 values (7, 'interna', 'tarefas/7/a.pdf', 'a.pdf', 'application/pdf', 10, 'limpo', :'carlos');
insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/7/a.pdf'), ('marca', 'instalacao/logo.png'), ('marca', 'outra/x.png');
select teste.como(:'mariana'); set role authenticated;
select teste.ok('m7 solicitante nao le objeto do anexo interno', (select count(*) from storage.objects where bucket_id = 'anexos') = 0);
select teste.erro('m8 upload sem linha pendente recusado', $q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/7/b.pdf')$q$);
reset role;
select teste.como(:'carlos'); set role authenticated;
select teste.ok('m9 agente le objeto do anexo interno', (select count(*) from storage.objects where bucket_id = 'anexos') = 1);
reset role;
set role anon;
select teste.ok('m10 anon le so a pasta publica do bucket marca', (select string_agg(name, ',') from storage.objects) = 'instalacao/logo.png');
reset role;
select teste.como(:'rafael', 'aal2'); set role authenticated;
select teste.ok('m11 administrador envia PNG ao bucket marca',
  teste.exec($q$insert into storage.objects (bucket_id, name) values ('marca', 'portais/1/capa.png')$q$) = 1);
select teste.erro('m12 SVG pelo token do usuario recusado', $q$insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/logo.svg')$q$);
reset role;
select teste.como(:'julia'); set role authenticated;
select teste.erro('m13 nao administrador nao envia ao bucket marca', $q$insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/x.png')$q$);
reset role;
select teste.ok('m14 bucket marca e o unico publico', (select string_agg(id, ',') from storage.buckets where public) = 'marca');
-- Realtime
insert into realtime.messages (topic, extension) values ('x', 'broadcast');
select teste.como(:'mariana'); set role authenticated;
select set_config('realtime.topic', 'tarefa:7', false);
select teste.ok('m15 solicitante assina o proprio INC', (select count(*) from realtime.messages) = 1);
select set_config('realtime.topic', 'fila:1', false);
select teste.ok('m16 solicitante nao assina a fila', (select count(*) from realtime.messages) = 0);
reset role;


-- =====================================================================
-- 13. Integridade herdada dos rascunhos anteriores
-- =====================================================================
select teste.como(:'carlos'); set role authenticated;
select set_config('realtime.topic', 'fila:1', false);
select teste.ok('r1 agente assina a fila do grupo', (select count(*) from realtime.messages) = 1);
select set_config('realtime.topic', 'tarefa:10', false);
select teste.ok('r2 agente nao assina tarefa de outro grupo', (select count(*) from realtime.messages) = 0);
reset role;
select teste.como(:'mariana'); set role authenticated;
select teste.ok('r3 feed da solicitante sem evento interno',
  (select count(*) from public.meu_feed() f where f.visibilidade = 'interna') = 0 and (select count(*) from public.meu_feed()) >= 1);
reset role;
update public.tarefas set estado = 'concluido' where id = 2;
select teste.ok('r4 REQ aberta com um RITM aberto', (select estado from public.tarefas where id = 1) = 'aberta');
update public.tarefas set estado = 'cancelado' where id = 3;
select teste.ok('r5 REQ concluida quando todos terminam', (select estado = 'concluida' and fechado_em is not null from public.tarefas where id = 1));
insert into public.versoes_formulario (item_catalogo_id, versao, definicao) values
 (1, 2, '[{"nome_tecnico":"perfil_erp","obrigatoria":true},{"nome_tecnico":"cpf","obrigatoria":false,"sensivel":true}]');
select teste.erro('r6a variavel sensivel no jsonb comum recusada',
  $q$update public.itens_requisicao set versao_formulario_id = (select id from public.versoes_formulario where versao = 2), respostas = '{"perfil_erp":"x","cpf":"123"}' where id = 3$q$, '23514');
select teste.erro('r6b resposta obrigatoria ausente recusada',
  $q$update public.itens_requisicao set versao_formulario_id = (select id from public.versoes_formulario where versao = 2), respostas = '{}' where id = 3$q$, '23514');
select teste.erro('r7 extensao de outro tipo recusada', $q$insert into public.incidentes (id) values (1)$q$, null);
select teste.erro('r8 base sem extensao recusada no commit',
  $q$insert into public.tarefas (tipo, estado, titulo) values ('incidente', 'novo', 'sem extensao'); set constraints all immediate$q$, null);
select teste.ok('r9 numero passa de 7 digitos sem quebrar',
  (select setval('privado.seq_inc', 9999999)) > 0 and privado.gerar_numero('incidente') = 'INC10000000');


-- =====================================================================
-- 14. Versões de nota privada e auditoria de nota pública (RN-364, RN-371)
-- =====================================================================
update public.notas_privadas set corpo = 'Senha do switch core: trocar na sexta', editada_em = now() where id = 1;
update public.notas_privadas set excluida_em = now() where id = 1;
select teste.ok('e1 edicao e exclusao geram duas versoes', (select count(*) from public.versoes_notas_privadas where nota_id = 1) = 2);
select teste.erro('e2 versao nao se altera', $q$update public.versoes_notas_privadas set corpo_anterior = 'x'$q$);
select teste.como(:'carlos'); set role authenticated;
select teste.ok('e3 agente do grupo le as versoes', (select count(*) from public.versoes_notas_privadas where tarefa_id = 7) = 2);
reset role;
select teste.como(:'mariana'); set role authenticated;
select teste.ok('e4 solicitante nao le versoes', (select count(*) from public.versoes_notas_privadas) = 0);
reset role;
select teste.como(:'rafael'); set role authenticated;
select teste.ok('e5 administrador nao le versoes de nota privada', (select count(*) from public.versoes_notas_privadas) = 0);
reset role;
select teste.como(:'vera'); set role authenticated;
select teste.ok('e6 auditor le versoes', (select count(*) from public.versoes_notas_privadas) = 2);
reset role;
select teste.ok('e7 auditoria continua sem o texto da nota privada',
  (select count(*) from public.auditoria where coalesce(antes::text, '') || coalesce(depois::text, '') like '%switch core%') = 0);
update public.notas_publicas set corpo = 'Estamos verificando o túnel', editada_em = now() where corpo = 'Estamos verificando';
select teste.ok('e8 auditoria guarda a versao anterior da nota publica',
  (select count(*) from public.auditoria where tabela = 'notas_publicas' and operacao = 'UPDATE' and antes ->> 'corpo' = 'Estamos verificando') = 1);

-- =====================================================================
-- 15. Fase 2: horas úteis, relógio de SLA, avaliação, carrinho, Realtime
--     interno, chat, slug antigo, outbox e busca
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
-- A definição genérica da seção 9 usa um calendário sem expediente.
update public.definicoes_sla set ativo = false where nome = 'INC resolução';
insert into public.calendarios (nome, fuso) values ('Expediente padrão', 'America/Sao_Paulo');
insert into public.calendarios (nome, vinte_quatro_sete) values ('24x7', true);
insert into public.calendarios (nome) values ('Sem expediente');
insert into public.horarios_expediente (calendario_id, dia_semana, inicio, fim)
select (select id from public.calendarios where nome = 'Expediente padrão'), d, '08:00', '18:00' from generate_series(1, 5) d;
insert into public.feriados (calendario_id, data, nome)
values ((select id from public.calendarios where nome = 'Expediente padrão'), '2027-01-25', 'Aniversário da cidade');
\set cal_p '(select id from public.calendarios where nome = ''Expediente padrão'')'
\set cal_24 '(select id from public.calendarios where nome = ''24x7'')'

-- somar_minutos_uteis e minutos_uteis_entre (SD-113)
select teste.ok('h1 RN-318 sexta 16h mais 240 min fim de semana: segunda 10h',
  privado.somar_minutos_uteis(:cal_p, '2026-12-11 16:00-03', 240) = '2026-12-14 10:00-03');
select teste.ok('h2 RN-304 24x7 sexta 22h mais 240 min: sabado 02h',
  privado.somar_minutos_uteis(:cal_24, '2026-12-25 22:00-03', 240) = '2026-12-26 02:00-03');
select teste.ok('h3 RN-311 terca 19h40 fora do expediente comeca quarta 08h',
  privado.somar_minutos_uteis(:cal_p, '2026-12-08 19:40-03', 0) = '2026-12-09 08:00-03');
select teste.ok('h4 virada de expediente: segunda 17h30 mais 60 min, terca 08h30',
  privado.somar_minutos_uteis(:cal_p, '2026-12-07 17:30-03', 60) = '2026-12-08 08:30-03');
select teste.ok('h5 RN-319 feriado na segunda: prazo de segunda 12h vai para terca 12h',
  privado.somar_minutos_uteis(:cal_p, '2027-01-22 17:00-03', 300) = '2027-01-26 12:00-03');
select teste.ok('h6 minutos uteis de sexta 17h a segunda 09h: 120',
  privado.minutos_uteis_entre(:cal_p, '2026-12-11 17:00-03', '2026-12-14 09:00-03') = 120);
select teste.ok('h7 minutos uteis com feriado no meio: 120',
  privado.minutos_uteis_entre(:cal_p, '2027-01-22 17:00-03', '2027-01-26 09:00-03') = 120);
select teste.ok('h8 intervalo invertido vale 0',
  privado.minutos_uteis_entre(:cal_p, '2026-12-14 09:00-03', '2026-12-11 17:00-03') = 0);
select teste.erro('h9 calendario sem expediente falha na hora',
  $q$select privado.somar_minutos_uteis((select id from public.calendarios where nome = 'Sem expediente'), now(), 10)$q$, 'P0001');
select teste.ok('h10 authenticated nao executa somar_minutos_uteis',
  not has_function_privilege('authenticated', 'privado.somar_minutos_uteis(bigint, timestamptz, integer)', 'execute'));

-- Relógio por eventos explícitos (SD-118, RN-314, RN-316)
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id)
values ('INC P2 resolução', 'incidente', 'pedido', 'resolucao', 'P2', 480, :cal_p),
       ('INC P4 resolução 24x7', 'incidente', 'pedido', 'resolucao', 'P4', 600, :cal_24),
       ('INC P1 resolução curta', 'incidente', 'pedido', 'resolucao', 'P1', 10, :cal_24);
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, criado_em)
values ('incidente', 'novo', 'Impressora do 3º andar', 'P2', :'mariana', 1, '2026-12-07 10:00-03');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Impressora do 3º andar';
commit;
\set rel_a '(select r.id from public.relogios_sla r join public.tarefas t on t.id = r.tarefa_id where t.titulo = ''Impressora do 3º andar'')'
select teste.ok('r1 relogio nasce com a meta da definicao e prazo segunda 18h',
  (select meta_minutos = 480 and prazo_em = '2026-12-07 18:00-03' and estado = 'em_curso' from public.relogios_sla where id = :rel_a));
select teste.ok('r2 proximo marco de 50% as 14h',
  (select proximo_marco_percentual = 50 and proximo_marco_em = '2026-12-07 14:00-03' from public.relogios_sla where id = :rel_a));
select privado.aplicar_evento_relogio(:rel_a, 'pausar', '2026-12-07 14:00-03');
select teste.ok('r3 pausa guarda 240 min consumidos e limpa o marco',
  (select consumido_minutos = 240 and estado = 'pausado' and proximo_marco_em is null and ultimo_reinicio_em is null
     from public.relogios_sla where id = :rel_a));
select privado.aplicar_evento_relogio(:rel_a, 'retomar', '2026-12-08 09:30-03');
select teste.ok('r4 SD-118 retomada terca 09h30: prazo 16h30Z (13h30 em Brasilia)',
  (select prazo_em = '2026-12-08 16:30Z' and estado = 'em_curso' and consumido_minutos = 240 from public.relogios_sla where id = :rel_a));
select teste.ok('r5 minutos pausados informativos: 1170 corridos',
  (select minutos_pausados = 1170 from public.relogios_sla where id = :rel_a));
select teste.ok('r6 eventos pausar e retomar gravados',
  (select count(*) from public.eventos_relogio_sla where relogio_id = :rel_a and evento in ('pausar', 'retomar')) = 2);
select privado.aplicar_evento_relogio(:rel_a, 'pausar', '2026-12-08 10:00-03');
select privado.aplicar_evento_relogio(:rel_a, 'pausar', '2026-12-08 10:30-03');
select teste.ok('r7 pausar duas vezes nao grava evento repetido',
  (select count(*) from public.eventos_relogio_sla where relogio_id = :rel_a and evento = 'pausar') = 2);
select privado.aplicar_evento_relogio(:rel_a, 'retomar', '2026-12-08 11:00-03');
select privado.aplicar_evento_relogio(:rel_a, 'cumprir', '2026-12-08 12:00-03');
select teste.ok('r8 parada soma o trecho em curso e fica cumprido',
  (select consumido_minutos = 330 and estado = 'cumprido' and concluido_em is not null from public.relogios_sla where id = :rel_a));
select privado.aplicar_evento_relogio(:rel_a, 'reabrir', '2026-12-10 10:00-03');
select teste.ok('r9 RN-316 reabertura retoma de onde parou: 150 min restantes, prazo 12h30',
  (select prazo_em = '2026-12-10 12:30-03' and estado = 'em_curso' and concluido_em is null from public.relogios_sla where id = :rel_a));
-- Fecha de novo o relógio reaberto: com o prazo fixo em 2026-12-10, a partir
-- dessa data ele entraria na avaliação periódica abaixo e somaria alertas
-- que não são do caso a1.
select privado.aplicar_evento_relogio(:rel_a, 'cumprir', '2026-12-10 10:30-03');

-- Relógio pelos gatilhos de tarefas (horário real, calendário 24x7)
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id)
values ('incidente', 'novo', 'Teclado sem resposta', 'P4', :'mariana', 1);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Teclado sem resposta';
commit;
\set inc_b '(select id from public.tarefas where titulo = ''Teclado sem resposta'')'
select teste.ok('r10 INC P4 nasce com relogio em curso pelo gatilho',
  (select count(*) from public.relogios_sla where tarefa_id = :inc_b and estado = 'em_curso') = 1);
update public.tarefas set estado = 'em_espera', motivo_espera = 'aguardando_usuario' where id = :inc_b;
select teste.ok('r11 em_espera com aguardando_usuario pausa',
  (select estado = 'pausado' and pausado_desde is not null from public.relogios_sla where tarefa_id = :inc_b));
update public.tarefas set estado = 'em_atendimento', motivo_espera = null where id = :inc_b;
select teste.ok('r12 volta a em_atendimento retoma',
  (select estado = 'em_curso' and pausado_desde is null and ultimo_reinicio_em is not null from public.relogios_sla where tarefa_id = :inc_b));
update public.tarefas set estado = 'em_espera', motivo_espera = 'aguardando_fornecedor' where id = :inc_b;
select teste.ok('r13 aguardando_fornecedor nao pausa (RN-314)',
  (select estado = 'em_curso' from public.relogios_sla where tarefa_id = :inc_b));
update public.tarefas set estado = 'resolvido', motivo_espera = null where id = :inc_b;
select teste.ok('r14 resolvido para o relogio como cumprido',
  (select estado = 'cumprido' and concluido_em is not null from public.relogios_sla where tarefa_id = :inc_b));
update public.tarefas set estado = 'em_atendimento' where id = :inc_b;
select teste.ok('r15 reabertura retoma o relogio',
  (select estado = 'em_curso' and concluido_em is null from public.relogios_sla where tarefa_id = :inc_b));
update public.tarefas set prioridade = 'P2' where id = :inc_b;
select teste.ok('r16 RN-321 prioridade nova reclassifica para a definicao P2',
  (select d.nome = 'INC P2 resolução' and r.meta_minutos = 480 from public.relogios_sla r
     join public.definicoes_sla d on d.id = r.definicao_sla_id where r.tarefa_id = :inc_b));
select teste.ok('r17 eventos do relogio pelo gatilho: pausar, retomar, cumprir, reabrir, reclassificar',
  (select count(distinct evento) from public.eventos_relogio_sla e join public.relogios_sla r on r.id = e.relogio_id
    where r.tarefa_id = :inc_b and evento in ('pausar', 'retomar', 'cumprir', 'reabrir', 'reclassificar')) = 5);

-- Avaliação periódica (SD-115) e recálculo por feriado (RN-319)
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, criado_em)
values ('incidente', 'novo', 'Link principal caiu', 'P1', :'mariana', 1, now() - interval '20 minutes');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Link principal caiu';
commit;
\set inc_c '(select id from public.tarefas where titulo = ''Link principal caiu'')'
select set_config('teste.av1', privado.avaliar_slas()::text, false);
select teste.ok('a1 primeira avaliacao dispara o marco de 50%',
  current_setting('teste.av1')::jsonb ->> 'alertas' = '1'
  and (select count(*) from public.eventos_atividade where tarefa_id = :inc_c and tipo_evento = 'sla_alerta'
         and dados ->> 'percentual' = '50' and visibilidade = 'interna') = 1);
select privado.avaliar_slas();
select set_config('teste.av3', privado.avaliar_slas()::text, false);
select teste.ok('a2 terceira avaliacao marca a violacao no horario do prazo',
  current_setting('teste.av3')::jsonb ->> 'violacoes' = '1'
  and (select r.estado = 'violado' and r.violado_em = r.prazo_em from public.relogios_sla r where r.tarefa_id = :inc_c));
select teste.ok('a3 violacao fotografada uma vez em violacoes_sla',
  (select count(*) from public.violacoes_sla where tarefa_id = :inc_c) = 1);
select teste.ok('a4 evento sla_violado interno no feed',
  (select count(*) from public.eventos_atividade where tarefa_id = :inc_c and tipo_evento = 'sla_violado' and visibilidade = 'interna') = 1);
select set_config('teste.av4', privado.avaliar_slas()::text, false);
select teste.ok('a5 reexecucao nao repete marco nem violacao',
  (select (v ->> 'alertas') = '0' and (v ->> 'violacoes') = '0' and (v ->> 'recalculados') = '0'
     from (select current_setting('teste.av4')::jsonb as v) x));
select teste.ok('a5b vigia SD-108: sem tique ok recente, avaliar_slas acusa tique atrasado',
  current_setting('teste.av4')::jsonb ->> 'tique_atrasado' = 'true');
select teste.ok('a5c grupo sem coordenador: nada e reatribuido e o evento marca sem_coordenador',
  (select responsavel_id is null from public.tarefas where id = :inc_c)
  and (select count(*) from public.eventos_atividade where tarefa_id = :inc_c and tipo_evento = 'sla_violado'
         and dados ->> 'sem_coordenador' = 'true') = 1);
insert into public.feriados (calendario_id, data, nome) values (:cal_p, '2027-02-15', 'Carnaval');
select teste.ok('a6 feriado novo marca recalculo nos relogios em curso do calendario',
  (select count(*) from public.relogios_sla where precisa_recalculo) >= 1);
select privado.avaliar_slas();
select teste.ok('a7 avaliacao recalcula e limpa a marca',
  (select count(*) from public.relogios_sla where precisa_recalculo) = 0
  and (select count(*) from public.eventos_relogio_sla where evento = 'recalcular') >= 1);
-- RN-326 com coordenador: sem responsável é reatribuído; com responsável, não.
update public.membros_grupo set eh_coordenador = true where grupo_id = 1 and usuario_id = :'carlos';
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, criado_em)
values ('incidente', 'novo', 'Switch do andar 2 sem energia', 'P1', :'mariana', 1, now() - interval '20 minutes');
-- Spec 0004: todo registro nasce no estado inicial do tipo; o INC entra em
-- atendimento por transição, na mesma transação.
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, responsavel_id, criado_em)
values ('incidente', 'novo', 'Wi-Fi da recepção caiu', 'P1', :'mariana', 1, :'nina', now() - interval '20 minutes');
insert into public.incidentes (id) select id from public.tarefas where titulo in ('Switch do andar 2 sem energia', 'Wi-Fi da recepção caiu');
update public.tarefas set estado = 'em_atendimento' where titulo = 'Wi-Fi da recepção caiu';
commit;
select privado.avaliar_slas();
select privado.avaliar_slas();
select privado.avaliar_slas();
select teste.ok('a11 RN-326 violacao sem responsavel atribui ao coordenador do grupo',
  (select responsavel_id = :'carlos' from public.tarefas where titulo = 'Switch do andar 2 sem energia'));
select teste.ok('a12 RN-326 com responsavel o registro continua com ele',
  (select responsavel_id = :'nina' from public.tarefas where titulo = 'Wi-Fi da recepção caiu')
  and (select count(*) from public.violacoes_sla v join public.tarefas t on t.id = v.tarefa_id
        where t.titulo = 'Wi-Fi da recepção caiu') = 1);
update public.membros_grupo set eh_coordenador = false where grupo_id = 1 and usuario_id = :'carlos';
-- RN-321 por reclassificação (SD-114: meta 1800 para 480)
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id)
values ('INC P3 resolução', 'incidente', 'pedido', 'resolucao', 'P3', 1800, :cal_p);
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id, criado_em)
values ('incidente', 'novo', 'Reclassificado a tempo', 'P3', :'mariana', 1, '2026-12-07 09:00-03'),
       ('incidente', 'novo', 'Reclassificado violado', 'P3', :'mariana', 1, '2026-12-07 09:00-03');
insert into public.incidentes (id) select id from public.tarefas where titulo like 'Reclassificado%';
commit;
select privado.aplicar_evento_relogio(r.id, 'reclassificar', '2026-12-07 15:00-03',
  (select id from public.definicoes_sla where nome = 'INC P2 resolução'))
  from public.relogios_sla r join public.tarefas t on t.id = r.tarefa_id where t.titulo = 'Reclassificado a tempo';
select teste.ok('a13 RN-321 360 consumidos de 480: prazo segunda 17h, sem violacao',
  (select r.prazo_em = '2026-12-07 17:00-03' and r.violado_em is null and r.meta_minutos = 480 and r.consumido_minutos = 360
     from public.relogios_sla r join public.tarefas t on t.id = r.tarefa_id where t.titulo = 'Reclassificado a tempo'));
select privado.aplicar_evento_relogio(r.id, 'reclassificar', '2026-12-08 08:00-03',
  (select id from public.definicoes_sla where nome = 'INC P2 resolução'))
  from public.relogios_sla r join public.tarefas t on t.id = r.tarefa_id where t.titulo = 'Reclassificado violado';
select teste.ok('a14 RN-321 540 consumidos de 480: violado por reclassificacao na hora da mudanca',
  (select r.estado = 'violado' and r.violado_por_reclassificacao and r.violado_em = '2026-12-08 08:00-03'
     from public.relogios_sla r join public.tarefas t on t.id = r.tarefa_id where t.titulo = 'Reclassificado violado')
  and (select count(*) from public.violacoes_sla v join public.tarefas t on t.id = v.tarefa_id
        where t.titulo = 'Reclassificado violado') = 1);
select privado.executar_job_sql('sla');
select teste.ok('a8 job sql grava execucoes_job sla ok pelo pg_cron',
  (select count(*) from public.execucoes_job where nome = 'sla' and resultado = 'ok' and gatilho = 'pg_cron') = 1);
set role anon;
select teste.ok('a9 saude executavel por anon devolve banco_ok (detalhe so para administrador, REV-027)',
  (select banco_ok from public.saude()));
select teste.erro('a10 anon nao executa avaliar_slas', $q$select privado.avaliar_slas()$q$);
reset role;

-- submeter_carrinho
insert into public.modelos_tarefas (nome) values ('Entrega de notebook');
insert into public.etapas_modelo_tarefas (modelo_id, ordem, titulo, grupo_id)
select m.id, e.ordem, e.titulo, e.grupo_id from public.modelos_tarefas m
cross join (values (1, 'Separar equipamento', 4), (2, 'Configurar rede', 5)) e (ordem, titulo, grupo_id)
where m.nome = 'Entrega de notebook';
insert into public.itens_catalogo (nome, publicado, grupo_padrao_id, modelo_tarefas_id)
select 'Notebook', true, 4, id from public.modelos_tarefas where nome = 'Entrega de notebook';
insert into public.itens_catalogo (nome, publicado, grupo_padrao_id) values ('Licença de desenho', true, 4), ('Servidor dedicado', true, 4);
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select id, 1 from public.itens_catalogo where nome in ('Notebook', 'Licença de desenho', 'Servidor dedicado');
insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
select id, 1, '[]' from public.itens_catalogo where nome in ('Notebook', 'Licença de desenho', 'Servidor dedicado');
insert into public.acessos_item_catalogo (item_catalogo_id, grupo_id, pode_ver, pode_solicitar)
select id, 4, true, true from public.itens_catalogo where nome = 'Servidor dedicado';
insert into public.niveis_aprovacao (item_catalogo_id, nivel, modo)
select id, 1, 'todos' from public.itens_catalogo where nome = 'Licença de desenho';
insert into public.regras_aprovacao (nivel_id, tipo_aprovador, pessoa_id)
select n.id, 'pessoa_fixa', :'rafael' from public.niveis_aprovacao n join public.itens_catalogo i on i.id = n.item_catalogo_id
 where i.nome = 'Licença de desenho';
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, duracao_minutos, calendario_id, item_catalogo_id)
select 'RITM notebook', 'item_requisicao', 'pedido', 'resolucao', 2880, :cal_24, id from public.itens_catalogo where nome = 'Notebook';
insert into public.carrinhos (usuario_id, portal_id) values (:'mariana', 1), (:'igor', 1);
\set car_m '(select id from public.carrinhos where usuario_id = ''00000000-0000-0000-0000-000000000010'' and portal_id = 1)'
\set car_i '(select id from public.carrinhos where usuario_id = ''00000000-0000-0000-0000-000000000013'' and portal_id = 1)'
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select :car_m, i.id, v.id, b.u from public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id
cross join (values (:'ana'::uuid), (:'bruno'::uuid), (:'mariana'::uuid)) b (u) where i.nome = 'Notebook';
select teste.como(:'mariana'); set role authenticated;
select set_config('teste.carrinho', public.submeter_carrinho(:car_m)::text, false);
reset role;
\set req_k '(select id from public.tarefas where numero = current_setting(''teste.carrinho'')::jsonb ->> ''requisicao'')'
select teste.ok('k1 tres beneficiarios geram tres RITM na resposta',
  jsonb_array_length(current_setting('teste.carrinho')::jsonb -> 'itens') = 3);
select teste.ok('k2 os tres RITM sao filhos da REQ, um por beneficiario',
  (select count(distinct ir.beneficiario_id) from public.tarefas t join public.itens_requisicao ir on ir.id = t.id
    where t.pai_id = :req_k and t.tipo = 'item_requisicao') = 3);
select teste.ok('k3 cada RITM ganha as duas SCTASK do modelo, uma aberta e uma pendente',
  (select count(*) filter (where s.estado = 'aberta') = 3 and count(*) filter (where s.estado = 'pendente') = 3
     from public.tarefas s join public.tarefas r on r.id = s.pai_id where r.pai_id = :req_k));
select teste.ok('k4 RITM sem aprovacao fica aberto com o relogio da definicao do item',
  (select count(*) from public.tarefas t join public.relogios_sla rl on rl.tarefa_id = t.id
     join public.definicoes_sla d on d.id = rl.definicao_sla_id
    where t.pai_id = :req_k and t.estado = 'aberto' and d.nome = 'RITM notebook') = 3);
select teste.ok('k5 SCTASK pendente nao conta SLA; a aberta nao tem definicao e fica sem relogio',
  (select count(*) from public.relogios_sla rl join public.tarefas s on s.id = rl.tarefa_id
     join public.tarefas r on r.id = s.pai_id where r.pai_id = :req_k) = 0);
select teste.ok('k6 carrinho esvaziado', (select count(*) from public.itens_carrinho where carrinho_id = :car_m) = 0);
select teste.ok('k7 eventos criado: REQ mais tres RITM',
  (select count(*) from public.eventos_atividade e join public.tarefas t on t.id = e.tarefa_id
    where (t.id = :req_k or t.pai_id = :req_k) and e.tipo_evento = 'criado') = 4);
select teste.como(:'mariana'); set role authenticated;
select teste.ok('k8 solicitante ve a propria REQ pela RLS', (select count(*) from public.tarefas where id = :req_k) = 1);
reset role;
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select :car_m, i.id, v.id, :'mariana' from public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id
 where i.nome = 'Licença de desenho';
select teste.como(:'mariana'); set role authenticated;
select set_config('teste.carrinho2', public.submeter_carrinho(:car_m)::text, false);
reset role;
\set ritm_ap '(select id from public.tarefas where numero = current_setting(''teste.carrinho2'')::jsonb -> ''itens'' ->> 0)'
select teste.ok('k9 item com nivel de aprovacao: RITM aguardando e APR pendente para o aprovador fixo',
  (select t.estado = 'aguardando_aprovacao' from public.tarefas t where t.id = :ritm_ap)
  and (select count(*) from public.aprovacoes where tarefa_id = :ritm_ap and aprovador_id = :'rafael' and estado = 'pendente') = 1);
select teste.ok('k10 aguardando aprovacao nao cria SCTASK', (select count(*) from public.tarefas where pai_id = :ritm_ap) = 0);
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select c.id, i.id, v.id, c.usuario_id from public.carrinhos c
cross join public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id
 where i.nome = 'Servidor dedicado' and c.portal_id = 1 and c.usuario_id in (:'mariana', :'igor');
select set_config('teste.total_req', (select count(*) from public.tarefas where tipo = 'requisicao')::text, false);
select teste.como(:'mariana'); set role authenticated;
select teste.erro('k11 sem pode_solicitar no item a submissao e recusada', $q$select public.submeter_carrinho((select id from public.carrinhos where usuario_id = auth.uid() and portal_id = 1))$q$);
select teste.erro('k12 carrinho de outra pessoa nao e encontrado', $q$select public.submeter_carrinho((select id from public.carrinhos where usuario_id = '00000000-0000-0000-0000-000000000013'))$q$, 'P0002');
reset role;
select teste.ok('k13 a recusa nao deixa REQ nem RITM pela metade',
  (select count(*) from public.tarefas where tipo = 'requisicao')::text = current_setting('teste.total_req')
  and (select count(*) from public.itens_carrinho where carrinho_id = :car_m) = 1);
select teste.como(:'igor'); set role authenticated;
select teste.ok('k14 membro do grupo com pode_solicitar submete o mesmo item',
  jsonb_array_length(public.submeter_carrinho(:car_i) -> 'itens') = 1);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{agente}';
select teste.como(:'igor'); set role authenticated;
select teste.erro('k15b papel com MFA obrigatorio em aal1 nao submete (security definer confere MFA)', $q$select public.submeter_carrinho(1)$q$);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
select teste.como(:'mariana'); set role anon;
select teste.erro('k15 anon nao executa submeter_carrinho', $q$select public.submeter_carrinho(1)$q$);
reset role;

-- Realtime: tópico interno (SD-014)
select teste.como(:'mariana'); set role authenticated;
select set_config('realtime.topic', 'interno:7', false);
select teste.ok('t1 solicitante nao assina interno do proprio INC', (select count(*) from realtime.messages) = 0);
select set_config('realtime.topic', 'tarefa:7', false);
select teste.ok('t2 o mesmo solicitante segue assinando tarefa:7', (select count(*) from realtime.messages) = 1);
reset role;
select teste.como(:'carlos'); set role authenticated;
select set_config('realtime.topic', 'interno:7', false);
select teste.ok('t3 agente do grupo assina interno:7', (select count(*) from realtime.messages) = 1);
select set_config('realtime.topic', 'interno:10', false);
select teste.ok('t4 agente de outro grupo nao assina interno:10', (select count(*) from realtime.messages) = 0);
reset role;

-- Ações pelo chat (SD-022, esboço): permissão do usuário vinculado
insert into public.origens_integracao (nome, tipo, modo_autenticacao, escopos, responsavel_id, estado, todos_os_grupos, hash_prova)
values ('Slack Metalúrgica', 'chat', 'assinatura_slack', '{chat:acoes}', :'rafael', 'ativa', true, sha256('segredo-slack'::bytea));
insert into public.instalacoes_slack (origem_id, id_workspace, bot_token_cifrado, bot_token_nonce,
                                      signing_secret_cifrado, signing_secret_nonce)
select id, 'T0123ABCD', '\x01', '\x000000000000000000000000', '\x02', '\x000000000000000000000000'
  from public.origens_integracao where nome = 'Slack Metalúrgica';
insert into public.identidades_externas (usuario_id, provedor, id_workspace, id_externo) values
 (:'carlos', 'slack', 'T0123ABCD', 'U0CARLOS'), (:'rafael', 'slack', 'T0123ABCD', 'U0RAFAEL');
begin;
insert into public.tarefas (tipo, estado, titulo, prioridade, solicitante_id, grupo_atribuido_id)
values ('incidente', 'novo', 'Monitor piscando', 'P4', :'mariana', 1);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Monitor piscando';
commit;
select set_config('request.jwt.claims', '', false);
select set_config('teste.chat_origem', (select id::text from public.origens_integracao where nome = 'Slack Metalúrgica'), false);
select set_config('teste.inc_chat', (select id::text from public.tarefas where titulo = 'Monitor piscando'), false);
select set_config('teste.apr_chat', (select id::text from public.aprovacoes where tarefa_id = :ritm_ap), false);
set role feedsm_integracao;
begin;
select teste.origem(current_setting('teste.chat_origem'), 'segredo-slack');
select teste.erro('c1 agente sem acesso ao grupo nao assume pelo chat',
  $q$select public.assumir_pelo_chat(10, 'T0123ABCD', 'U0CARLOS')$q$);
commit;
begin;
select teste.origem(current_setting('teste.chat_origem'), 'segredo-slack');
select teste.ok('c2 agente do grupo assume pelo chat',
  public.assumir_pelo_chat(current_setting('teste.inc_chat')::bigint, 'T0123ABCD', 'U0CARLOS') ->> 'resultado' = 'assumido');
select teste.ok('c3 os claims da pessoa nao ficam na transacao', coalesce(current_setting('request.jwt.claims', true), '') = '' and coalesce(current_setting('request.jwt.claim.sub', true), '') = '');
select teste.ok('c4 RN-592 repetir responde ja_responsavel',
  public.assumir_pelo_chat(current_setting('teste.inc_chat')::bigint, 'T0123ABCD', 'U0CARLOS') ->> 'resultado' = 'ja_responsavel');
select teste.ok('c5 aprovador decide pelo chat',
  public.decidir_aprovacao_pelo_chat(current_setting('teste.apr_chat')::bigint, 'T0123ABCD', 'U0RAFAEL', 'aprovada') ->> 'resultado' = 'aprovada');
select teste.ok('c6 repetir a decisao responde ja_decidida',
  public.decidir_aprovacao_pelo_chat(current_setting('teste.apr_chat')::bigint, 'T0123ABCD', 'U0RAFAEL', 'aprovada') ->> 'resultado' = 'ja_decidida');
commit;
begin;
select teste.origem(current_setting('teste.chat_origem'), 'segredo-slack');
select teste.erro('c7 quem nao e aprovador nao decide',
  $q$select public.decidir_aprovacao_pelo_chat(current_setting('teste.apr_chat')::bigint, 'T0123ABCD', 'U0CARLOS', 'aprovada')$q$, 'P0002');
commit;
begin;
select teste.origem('1', 'chave-1');
select teste.erro('c8 origem que nao e de chat nao chama a funcao',
  $q$select public.assumir_pelo_chat(current_setting('teste.inc_chat')::bigint, 'T0123ABCD', 'U0CARLOS')$q$);
commit;
reset role;
select teste.ok('c9 auditoria da acao pelo chat: canal slack, usuario vinculado e origem',
  (select count(*) from public.auditoria where tabela = 'tarefas' and operacao = 'UPDATE' and canal = 'slack'
     and ator_id = :'carlos' and ator_tipo = 'integracao'
     and registro_id = current_setting('teste.inc_chat')) = 1);
select teste.ok('c10 aprovacao pelo chat grava canal_decisao slack',
  (select canal_decisao = 'slack' from public.aprovacoes where id = current_setting('teste.apr_chat')::bigint));
select teste.ok('c11 authenticated nao executa as funcoes de chat',
  not has_function_privilege('authenticated', 'public.assumir_pelo_chat(bigint, text, text)', 'execute'));

-- Slug antigo de portal (ADR 0026)
update public.portais set slug = 'ti' where id = 1;
select teste.ok('g1 renomear guarda o slug antigo',
  (select portal_id = 1 from public.slugs_antigos_portal where slug = 'atendimento-ti'));
set role anon;
select teste.ok('g2 anon resolve o slug antigo de portal publico', (select count(*) from public.slugs_antigos_portal where slug = 'atendimento-ti') = 1);
reset role;
update public.portais set slug = 'atendimento-ti' where id = 1;
select teste.ok('g3 slug reutilizado sai da tabela de antigos e o outro entra',
  not exists (select 1 from public.slugs_antigos_portal where slug = 'atendimento-ti')
  and exists (select 1 from public.slugs_antigos_portal where slug = 'ti'));

-- Outbox, lembretes, correlação e jobs (SD-100, SD-107, SD-119, SD-129)
select set_config('feedsm.id_correlacao', '0b9e6c1e-1111-4222-8333-444455556666', false);
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo) values (7, 'atribuido', 'publica', 'Atribuído');
select teste.ok('o1 evento novo nasce com id_evento, nao despachado e com a correlacao da transacao',
  (select id_evento is not null and despachado_em is null and id_correlacao = '0b9e6c1e-1111-4222-8333-444455556666'
     from public.eventos_atividade where resumo = 'Atribuído'));
select set_config('feedsm.id_correlacao', 'nao-e-uuid', false);
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo) values (7, 'atribuido', 'publica', 'Atribuído 2');
select teste.ok('o2 correlacao malformada vira nula sem erro',
  (select id_correlacao is null from public.eventos_atividade where resumo = 'Atribuído 2'));
select set_config('feedsm.id_correlacao', '', false);
select teste.ok('o3 lembrete novo volta uma linha, repetido nao volta',
  teste.exec($q$insert into public.lembretes_enviados (chave) values ('apr:APR0003310:vespera') on conflict do nothing$q$) = 1
  and teste.exec($q$insert into public.lembretes_enviados (chave) values ('apr:APR0003310:vespera') on conflict do nothing$q$) = 0);
select teste.ok('o4 aviso sem mudanca de registro entra em fila_envios com o tipo novo',
  teste.bloqueio($q$insert into public.fila_envios (tipo_evento, canal, destino, corpo) values ('aprovacao.lembrete', 'email', 'rafael@ex.com', 'Falta 1 dia útil para a aprovação APR0003310')$q$) = 'pendente');
select teste.ok('o5 dois em_execucao do mesmo job exclusivo: o segundo e recusado',
  teste.exec($q$insert into public.execucoes_job (nome) values ('retencao_lgpd')$q$) = 1
  and teste.exec($q$insert into public.execucoes_job (nome) values ('retencao_lgpd')$q$) = -1);
select teste.ok('o6 a mesma ocorrencia do Schedules nao roda duas vezes',
  teste.exec($q$insert into public.execucoes_job (nome, chave_execucao, gatilho) values ('tique', 'exec-123', 'schedule')$q$) = 1
  and teste.exec($q$insert into public.execucoes_job (nome, chave_execucao, gatilho) values ('tique', 'exec-123', 'schedule')$q$) = -1);

-- Busca sem acento (ADR 0024)
select teste.como(:'mariana'); set role authenticated;
select teste.ok('b1 solicitante acha o proprio INC digitando sem acento',
  (select count(*) from public.tarefas where busca @@ websearch_to_tsquery('public.feedsm_portugues', 'impressora andar')
     and titulo = 'Impressora do 3º andar') = 1
  and (select count(*) from public.tarefas where busca @@ websearch_to_tsquery('public.feedsm_portugues', 'reuniao manutencao')) = 0);
reset role;
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values (7, :'carlos', 'Manutenção preventiva agendada no switch');
select teste.como(:'mariana'); set role authenticated;
select teste.ok('b2 busca do solicitante nao alcanca nota privada',
  (select count(*) from public.notas_privadas where busca @@ websearch_to_tsquery('public.feedsm_portugues', 'manutencao')) = 0);
reset role;
select teste.como(:'carlos'); set role authenticated;
select teste.ok('b3 agente acha a nota privada sem acento',
  (select count(*) from public.notas_privadas where busca @@ websearch_to_tsquery('public.feedsm_portugues', 'manutencao')) = 1);
reset role;
select teste.ok('b4 titulo pesa A e descricao B no vetor',
  (select busca::text like '%''impressor'':%A%' from public.tarefas where titulo = 'Impressora do 3º andar'));

-- =====================================================================
-- 16. Revisão independente (09-seguranca/revisao-independente-fases-1-e-2.md):
--     cada ataque provado pela revisora vira teste de regressão, com um
--     gêmeo positivo para a correção não passar negando tudo.
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
delete from public.itens_carrinho where carrinho_id = :car_m;
insert into public.papeis_usuario (usuario_id, papel) values (:'otto', 'coordenador');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values (1, :'otto', false);

-- REV-001: violação de SLA de registro sensível
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id, sensivel, grupo_restrito_id)
values ('incidente', 'novo', 'Denúncia de assédio', 'Detalhes confidenciais', 'P2', :'mariana', 3, true, 3);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Denúncia de assédio';
commit;
select set_config('teste.inc_sens', (select id::text from public.tarefas where titulo = 'Denúncia de assédio'), false);
\set inc_sens '(current_setting(''teste.inc_sens'')::bigint)'
insert into public.definicoes_sla (nome, tipo_registro, nivel, metrica, prioridade, duracao_minutos, calendario_id)
values ('rev viol', 'incidente', 'pedido', 'resolucao', 'P2', 60, :cal_24);
insert into public.relogios_sla (tarefa_id, definicao_sla_id, prazo_em, meta_minutos)
select :inc_sens, d.id, now() - interval '1 hour', 60 from public.definicoes_sla d where d.nome = 'rev viol';
insert into public.violacoes_sla (relogio_id, tarefa_id, definicao_sla_id, metrica, meta_minutos, prazo_em, grupo_id,
                                  responsavel_id, justificativa, justificado_em)
select r.id, r.tarefa_id, r.definicao_sla_id, 'resolucao', 60, r.prazo_em, 1, :'helena',
       'Atraso pela oitiva da vítima Fulana na sindicância', now()
  from public.relogios_sla r join public.definicoes_sla d on d.id = r.definicao_sla_id
 where r.tarefa_id = :inc_sens and d.nome = 'rev viol';
select teste.como(:'rafael'); set role authenticated;
select teste.ok('v001a REV-001 administrador nao le violacao de registro sensivel',
  (select count(*) from public.violacoes_sla where tarefa_id = :inc_sens) = 0);
reset role;
select teste.como(:'otto'); set role authenticated;
select teste.ok('v001b REV-001 coordenador do grupo da violacao nao le registro sensivel',
  (select count(*) from public.violacoes_sla where tarefa_id = :inc_sens) = 0);
reset role;
select teste.como(:'helena'); set role authenticated;
select teste.ok('v001c REV-001 agente do grupo restrito le a violacao (gemeo)',
  (select count(*) from public.violacoes_sla where tarefa_id = :inc_sens) = 1);
reset role;
select teste.ok('v001d REV-001 nenhuma politica nega com not exists (regra de revisao)',
  (select count(*) from pg_policies
    where schemaname in ('public', 'storage', 'realtime')
      and (coalesce(qual, '') ~* 'not \(*exists' or coalesce(with_check, '') ~* 'not \(*exists')) = 0,
  (select string_agg(tablename || '.' || policyname, ', ') from pg_policies
    where schemaname in ('public', 'storage', 'realtime')
      and (coalesce(qual, '') ~* 'not \(*exists' or coalesce(with_check, '') ~* 'not \(*exists')));

-- REV-002: autoaprovação (RN-415, RN-416, RN-420)
insert into public.grupos (nome) values ('Aprovadores ERP'), ('Aprovadores Folha');
insert into public.membros_grupo (grupo_id, usuario_id)
select g.id, u.u from public.grupos g cross join (values (:'mariana'::uuid), (:'bruno'::uuid)) u (u) where g.nome = 'Aprovadores ERP'
union all
select g.id, :'mariana' from public.grupos g where g.nome = 'Aprovadores Folha';
update public.perfis set gestor_id = :'mariana' where id = :'ana';
update public.perfis set gestor_id = :'paula' where id = :'mariana';
insert into public.itens_catalogo (nome, publicado, grupo_padrao_id, aprovador_substituto_id) values
 ('Acesso ERP Financeiro', true, 4, null), ('Folha RH', true, 4, :'rafael'), ('Licença CAD', true, 4, null);
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select id, 1 from public.itens_catalogo where nome in ('Acesso ERP Financeiro', 'Folha RH', 'Licença CAD');
insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
select id, 1, '[]' from public.itens_catalogo where nome in ('Acesso ERP Financeiro', 'Folha RH', 'Licença CAD');
insert into public.niveis_aprovacao (item_catalogo_id, nivel, modo)
select id, 1, 'qualquer_um' from public.itens_catalogo where nome in ('Acesso ERP Financeiro', 'Folha RH', 'Licença CAD');
insert into public.regras_aprovacao (nivel_id, tipo_aprovador, grupo_id)
select n.id, 'grupo', g.id from public.niveis_aprovacao n join public.itens_catalogo i on i.id = n.item_catalogo_id
  join public.grupos g on g.nome = case i.nome when 'Acesso ERP Financeiro' then 'Aprovadores ERP' else 'Aprovadores Folha' end
 where i.nome in ('Acesso ERP Financeiro', 'Folha RH');
insert into public.regras_aprovacao (nivel_id, tipo_aprovador)
select n.id, 'gestor_beneficiario' from public.niveis_aprovacao n join public.itens_catalogo i on i.id = n.item_catalogo_id
 where i.nome = 'Licença CAD';
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select :car_m, i.id, v.id, case when i.nome = 'Licença CAD' then :'ana'::uuid else :'mariana'::uuid end
  from public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id
 where i.nome in ('Acesso ERP Financeiro', 'Folha RH', 'Licença CAD');
select teste.como(:'mariana'); set role authenticated;
select set_config('teste.carrinho_rev', public.submeter_carrinho(:car_m)::text, false);
reset role;
\set req_rev '(select id from public.tarefas where numero = current_setting(''teste.carrinho_rev'')::jsonb ->> ''requisicao'')'
\set ritm_erp '(select id from public.tarefas where pai_id = (select id from public.tarefas where numero = current_setting(''teste.carrinho_rev'')::jsonb ->> ''requisicao'') and titulo = ''Acesso ERP Financeiro'')'
\set ritm_folha '(select id from public.tarefas where pai_id = (select id from public.tarefas where numero = current_setting(''teste.carrinho_rev'')::jsonb ->> ''requisicao'') and titulo = ''Folha RH'')'
\set ritm_cad '(select id from public.tarefas where pai_id = (select id from public.tarefas where numero = current_setting(''teste.carrinho_rev'')::jsonb ->> ''requisicao'') and titulo = ''Licença CAD'')'
select teste.ok('v002a REV-002 solicitante membro do grupo aprovador nao recebe APR do proprio pedido',
  (select count(*) from public.aprovacoes where tarefa_id = :ritm_erp and aprovador_id = :'mariana') = 0);
select teste.ok('v002b REV-002 RN-416 o outro membro do grupo recebe a APR (gemeo)',
  (select count(*) from public.aprovacoes where tarefa_id = :ritm_erp and aprovador_id = :'bruno') = 1);
select teste.ok('v002c REV-002 grupo so com o solicitante cai no aprovador substituto do item',
  (select count(*) from public.aprovacoes where tarefa_id = :ritm_folha) = 1
  and (select aprovador_id = :'rafael' from public.aprovacoes where tarefa_id = :ritm_folha));
select teste.ok('v002d REV-002 RN-415 gestor do beneficiario que e o solicitante: APR vai ao gestor dele, com o motivo',
  (select aprovador_id = :'paula' and observacao = 'Aprovador original é o solicitante'
     from public.aprovacoes where tarefa_id = :ritm_cad));
insert into public.aprovacoes (tarefa_id, aprovador_id) values (:ritm_erp, :'mariana');
\set apr_auto '(select id from public.aprovacoes where tarefa_id = (select id from public.tarefas where pai_id = (select id from public.tarefas where numero = current_setting(''teste.carrinho_rev'')::jsonb ->> ''requisicao'') and titulo = ''Acesso ERP Financeiro'') and aprovador_id = ''00000000-0000-0000-0000-000000000010'')'
\set apr_bruno '(select id from public.aprovacoes where tarefa_id = (select id from public.tarefas where pai_id = (select id from public.tarefas where numero = current_setting(''teste.carrinho_rev'')::jsonb ->> ''requisicao'') and titulo = ''Acesso ERP Financeiro'') and aprovador_id = ''00000000-0000-0000-0000-00000000000b'')'
select set_config('teste.apr_auto', (:apr_auto)::text, false);
select set_config('teste.apr_bruno', (:apr_bruno)::text, false);
insert into public.delegacoes (delegante_id, delegado_id, inicio_em, fim_em)
values (:'bruno', :'mariana', now() - interval '1 hour', now() + interval '1 day');
select teste.como(:'mariana'); set role authenticated;
select teste.erro('v002e REV-002 solicitante nao decide APR do proprio pedido no app',
  $q$select public.decidir_aprovacao(current_setting('teste.apr_auto')::bigint, 'aprovada', null)$q$, 'P0002');
select teste.erro('v002f REV-002 RN-420 delegado que e o solicitante nao decide pela delegacao',
  $q$select public.decidir_aprovacao(current_setting('teste.apr_bruno')::bigint, 'aprovada', null)$q$, 'P0002');
select teste.ok('v002g REV-002 RN-420 a APR delegada nao aparece para o delegado envolvido como delegacao',
  not privado.eh_delegado_de(:'bruno') or privado.envolvido_no_registro(:ritm_erp, :'mariana'));
reset role;
insert into public.identidades_externas (usuario_id, provedor, id_workspace, id_externo) values (:'mariana', 'slack', 'T0123ABCD', 'U0MARIANA');
set role feedsm_integracao;
begin;
select teste.origem(current_setting('teste.chat_origem'), 'segredo-slack');
select teste.erro('v002h REV-002 solicitante nao aprova o proprio pedido pelo chat',
  $q$select public.decidir_aprovacao_pelo_chat(current_setting('teste.apr_auto')::bigint, 'T0123ABCD', 'U0MARIANA', 'aprovada')$q$, 'P0002');
commit;
reset role;
select teste.como(:'bruno'); set role authenticated;
select teste.ok('v002i REV-002 aprovador sem vinculo decide (gemeo)',
  teste.exec($q$select public.decidir_aprovacao(current_setting('teste.apr_bruno')::bigint, 'aprovada', null)$q$) = 1);
reset role;
select teste.ok('v002j REV-002 a APR da solicitante continua pendente',
  (select estado = 'pendente' from public.aprovacoes where id = current_setting('teste.apr_auto')::bigint));

-- REV-003: tarefa filha de registro sensível
select teste.como(:'helena'); set role authenticated;
select teste.ok('v003a REV-003 agente do RH cria ITASK sob o INC sensivel, enviando sensivel = false',
  teste.exec(format($q$insert into public.tarefas (tipo, pai_id, estado, titulo, descricao, solicitante_id, aberto_por_id, grupo_atribuido_id, sensivel)
     values ('tarefa_incidente', %s, 'aberta', 'Coletar logs de acesso do gestor X', 'Caso de assédio contra Y', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000012', 5, false)$q$,
     (select id from public.tarefas where titulo = 'Denúncia de assédio'))) = 1);
reset role;
select set_config('teste.itask_sens', (select id::text from public.tarefas where titulo = 'Coletar logs de acesso do gestor X'), false);
\set itask_sens '(current_setting(''teste.itask_sens'')::bigint)'
select teste.ok('v003b REV-003 a ITASK nasce sensivel com o grupo restrito e a lista do pai',
  (select sensivel and grupo_restrito_id = 3 from public.tarefas where id = :itask_sens));
select teste.como(:'rafael'); set role authenticated;
select teste.ok('v003c REV-003 administrador nao le a ITASK filha de sensivel',
  (select count(*) from public.tarefas where id = :itask_sens) = 0);
reset role;
select teste.como(:'lucas'); set role authenticated;
select teste.ok('v003d REV-003 agente do grupo da ITASK le e atende a ITASK (gemeo)',
  (select count(*) from public.tarefas where id = :itask_sens) = 1 and privado.pode_atender_tarefa(:itask_sens));
reset role;
select teste.erro('v003e REV-003 tirar a marcacao so da filha e recusado',
  format($q$update public.tarefas set sensivel = false, grupo_restrito_id = null where id = %s$q$,
         (select id from public.tarefas where titulo = 'Coletar logs de acesso do gestor X')), '23514');
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, grupo_atribuido_id)
values ('incidente', 'novo', 'Vazamento de dados', :'mariana', 1);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Vazamento de dados';
commit;
insert into public.tarefas (tipo, pai_id, estado, titulo, grupo_atribuido_id)
select 'tarefa_incidente', id, 'aberta', 'Bloquear conta vazada', 5 from public.tarefas where titulo = 'Vazamento de dados';
update public.tarefas set sensivel = true, grupo_restrito_id = 3 where titulo = 'Vazamento de dados';
select teste.ok('v003f REV-003 pai reclassificado como sensivel leva a filha junto',
  (select sensivel and grupo_restrito_id = 3 from public.tarefas where titulo = 'Bloquear conta vazada'));
update public.tarefas set sensivel = false, grupo_restrito_id = null where titulo = 'Vazamento de dados';
select teste.ok('v003g REV-003 e a desmarcacao do pai tambem',
  (select not sensivel and grupo_restrito_id is null from public.tarefas where titulo = 'Bloquear conta vazada'));

-- REV-004: item de catálogo restrito por grupo
select set_config('teste.item_srv', (select id::text from public.itens_catalogo where nome = 'Servidor dedicado'), false);
\set item_srv '(current_setting(''teste.item_srv'')::bigint)'
select teste.como(:'mariana'); set role authenticated;
select teste.ok('v004a REV-004 quem nao e do grupo nao ve o item restrito',
  (select count(*) from public.itens_catalogo where id = :item_srv) = 0);
select teste.ok('v004b REV-004 nem a versao do formulario dele',
  (select count(*) from public.versoes_formulario where item_catalogo_id = :item_srv) = 0);
reset role;
select teste.como(:'igor'); set role authenticated;
select teste.ok('v004c REV-004 membro do grupo com pode_ver ve o item (gemeo)',
  (select count(*) from public.itens_catalogo where id = :item_srv) = 1);
reset role;

-- REV-005: público do portal
insert into public.portais (slug, nome, publico) values ('rh-gestores', 'RH Gestores', false);
insert into public.publico_portal (portal_id, grupo_id) select id, 9 from public.portais where slug = 'rh-gestores';
insert into public.itens_catalogo (nome, publicado, grupo_padrao_id) values ('Advertência disciplinar', true, 9);
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select i.id, p.id from public.itens_catalogo i, public.portais p where i.nome = 'Advertência disciplinar' and p.slug = 'rh-gestores';
insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
select id, 1, '[]' from public.itens_catalogo where nome = 'Advertência disciplinar';
insert into public.carrinhos (usuario_id, portal_id) select :'mariana', id from public.portais where slug = 'rh-gestores';
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select c.id, i.id, v.id, :'bruno' from public.carrinhos c join public.portais p on p.id = c.portal_id and p.slug = 'rh-gestores'
  join public.itens_catalogo i on i.nome = 'Advertência disciplinar' join public.versoes_formulario v on v.item_catalogo_id = i.id
 where c.usuario_id = :'mariana';
select set_config('teste.car_rh', (select c.id::text from public.carrinhos c join public.portais p on p.id = c.portal_id
                                    where p.slug = 'rh-gestores' and c.usuario_id = :'mariana'), false);
select teste.como(:'mariana'); set role authenticated;
select teste.ok('v005a REV-005 pessoa fora do publico nao ve o portal restrito',
  (select count(*) from public.portais where slug = 'rh-gestores') = 0);
select teste.ok('v005b REV-005 nem o item do portal restrito',
  (select count(*) from public.itens_catalogo where nome = 'Advertência disciplinar') = 0);
select teste.erro('v005c REV-005 nem submete pedido pelo portal restrito',
  $q$select public.submeter_carrinho(current_setting('teste.car_rh')::bigint)$q$, 'P0002');
reset role;
select teste.como(:'sergio'); set role authenticated;
select teste.ok('v005d REV-005 membro do grupo do publico ve portal e item (gemeo)',
  (select count(*) from public.portais where slug = 'rh-gestores') = 1
  and (select count(*) from public.itens_catalogo where nome = 'Advertência disciplinar') = 1);
reset role;

-- REV-006, REV-007, REV-008: papel de integração
insert into public.grupos_origem_integracao values (2, 2), (1, 2);
insert into public.origens_integracao (nome, tipo, modo_autenticacao, escopos, responsavel_id, estado,
                                       solicitante_padrao_id, endereco_email, hash_prova)
values ('Caixa de suporte', 'email', 'provedor_email', '{incidentes:escrever}', :'rafael', 'ativa', :'paula',
        'suporte@ex.com', sha256('segredo-email'::bytea));
insert into public.grupos_origem_integracao select id, 4 from public.origens_integracao where nome = 'Caixa de suporte';
insert into public.origens_integracao (nome, tipo, modo_autenticacao, prefixo, hash_chave, escopos, responsavel_id, estado)
values ('Pedidos API', 'api_rest', 'chave_api', 'AAAA0005', sha256('chave-5'::bytea), '{requisicoes:escrever}', :'rafael', 'ativa');
insert into public.itens_catalogo (nome, publicado, disponivel_api, grupo_padrao_id) values ('Mouse pela API', true, true, 4);
insert into public.versoes_formulario (item_catalogo_id, versao, definicao)
select id, 1, '[]' from public.itens_catalogo where nome = 'Mouse pela API';
select set_config('teste.origem_email', (select id::text from public.origens_integracao where nome = 'Caixa de suporte'), false);
select set_config('teste.origem_req', (select id::text from public.origens_integracao where nome = 'Pedidos API'), false);
select set_config('teste.item_api', (select id::text from public.itens_catalogo where nome = 'Mouse pela API'), false);
select set_config('teste.versao_api', (select v.id::text from public.versoes_formulario v join public.itens_catalogo i on i.id = v.item_catalogo_id where i.nome = 'Mouse pela API'), false);
select set_config('request.jwt.claims', '', false);
set role feedsm_integracao;
begin;
select teste.origem('2', 'chave-2');
select teste.ok('v006a REV-006 origem com notas_privadas:ler nao le nota privada de SCTASK do grupo alcancado',
  (select count(*) from public.notas_privadas where tarefa_id = 4) = 0);
select teste.ok('v006b REV-006 a mesma origem le a nota privada do INC do grupo (gemeo)',
  (select count(*) from public.notas_privadas where tarefa_id = 7) >= 1);
commit;
begin;
select teste.origem('1', 'chave-1');
select teste.ok('v006c REV-006 registros:status nao responde por SCTASK do grupo alcancado',
  (select count(*) from public.integracao_status_registro((select numero from public.tarefas where id = 6))) = 0);
select teste.erro('v007a REV-007 origem sem escopo nem tipo email nao grava nota publica de email',
  $q$insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id) values (10, 'Nota publica injetada por origem sem escopo', 'email', 1)$q$);
commit;
begin;
select teste.origem(current_setting('teste.origem_email'), 'segredo-email');
select teste.ok('v007b REV-007 a origem de e-mail grava a resposta como nota publica (gemeo)',
  teste.exec(format($q$insert into public.notas_publicas (tarefa_id, corpo, origem, origem_integracao_id) values (10, 'Resposta do solicitante por e-mail', 'email', %s)$q$,
                    current_setting('teste.origem_email'))) = 1);
select teste.ok('v015a REV-015 remetente nao verificado vira o solicitante padrao da caixa',
  public.integracao_localizar_solicitante('mariana@ex.com', false) = :'paula');
select teste.ok('v015b REV-015 remetente verificado vira a pessoa (gemeo)',
  public.integracao_localizar_solicitante('mariana@ex.com', true) = :'mariana');
commit;
begin;
select set_config('feedsm.origem_id', '2', true);
select teste.ok('v008a REV-008 origem gravada a mao sem prova nao vale',
  privado.origem_atual() is null and (select count(*) from public.notas_privadas) = 0);
commit;
begin;
select teste.origem('2', 'chave-errada');
select teste.ok('v008b REV-008 prova errada nao vale', privado.origem_atual() is null);
commit;
begin;
select teste.origem('2', 'chave-2');
select teste.ok('v008c REV-008 com a prova da credencial vale (gemeo)', privado.origem_atual() = 2);
commit;
begin;
select teste.ok('v016a autentica a origem Pedidos API', teste.autenticar('AAAA0005', 'chave-5') is not null);
select teste.erro('v016b REV-016 RITM sob REQ de usuario recusado',
  format($q$insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, canal_abertura, origem_integracao_id)
     values ('item_requisicao', 1, 'aberto', 'RITM injetado pela API na REQ da Paula', '00000000-0000-0000-0000-000000000010', 'api', %s)$q$,
     current_setting('teste.origem_req')));
select teste.ok('v016c REV-016 a origem cria a propria REQ',
  teste.exec(format($q$insert into public.tarefas (tipo, estado, titulo, solicitante_id, canal_abertura, origem_integracao_id)
     values ('requisicao', 'aberta', 'REQ da API', '00000000-0000-0000-0000-000000000010', 'api', %s)$q$, current_setting('teste.origem_req'))) = 1
  and teste.exec($q$insert into public.requisicoes (id) select id from public.tarefas where titulo = 'REQ da API'$q$) = 1);
select teste.ok('v016d REV-016 e o RITM sob ela (gemeo)',
  teste.exec(format($q$insert into public.tarefas (tipo, pai_id, estado, titulo, solicitante_id, canal_abertura, origem_integracao_id)
     select 'item_requisicao', id, 'aberto', 'RITM da API', '00000000-0000-0000-0000-000000000010', 'api', %s from public.tarefas where titulo = 'REQ da API'$q$,
     current_setting('teste.origem_req'))) = 1
  and teste.exec($q$insert into public.itens_requisicao (id, item_catalogo_id, versao_formulario_id, beneficiario_id)
     select t.id, current_setting('teste.item_api')::bigint, current_setting('teste.versao_api')::bigint,
            '00000000-0000-0000-0000-000000000010' from public.tarefas t where t.titulo = 'RITM da API'$q$) = 1);
commit;
reset role;
select teste.ok('v016e REV-016 a REQ da Paula segue so com os RITM dela',
  (select count(*) from public.tarefas where pai_id = 1) = 2);

-- REV-009: chat resolve o usuário pelo par (workspace, usuário Slack)
insert into public.aprovacoes (tarefa_id, aprovador_id, exige_justificativa) values (3, :'rafael', true);
select set_config('teste.apr_just', (select max(id)::text from public.aprovacoes where tarefa_id = 3 and aprovador_id = :'rafael'), false);
set role feedsm_integracao;
begin;
select teste.origem(current_setting('teste.chat_origem'), 'segredo-slack');
select teste.erro('v009a REV-009 workspace que nao e o da instalacao da origem recusado',
  $q$select public.assumir_pelo_chat(current_setting('teste.inc_chat')::bigint, 'T9999ZZZZ', 'U0CARLOS')$q$);
commit;
begin;
select teste.origem(current_setting('teste.chat_origem'), 'segredo-slack');
select teste.erro('v009b REV-009 RN-591 aprovacao que exige justificativa nao vai pelo chat',
  $q$select public.decidir_aprovacao_pelo_chat(current_setting('teste.apr_just')::bigint, 'T0123ABCD', 'U0RAFAEL', 'aprovada')$q$);
commit;
reset role;
select teste.ok('v009c REV-009 assinatura antiga com id de usuario removida',
  to_regprocedure('public.assumir_pelo_chat(bigint, uuid)') is null
  and to_regprocedure('public.decidir_aprovacao_pelo_chat(bigint, uuid, text)') is null);
select teste.como(:'rafael'); set role authenticated;
select teste.erro('v009d REV-009 no app, aprovacao que exige justificativa sem comentario recusada',
  $q$select public.decidir_aprovacao(current_setting('teste.apr_just')::bigint, 'aprovada', null)$q$, '22023');
select teste.ok('v009e REV-009 com comentario decide (gemeo)',
  teste.exec($q$select public.decidir_aprovacao(current_setting('teste.apr_just')::bigint, 'aprovada', 'Conferido com o gestor')$q$) = 1);
reset role;

-- REV-010 e REV-013: INC aberto pelo portal
select teste.como(:'mariana'); set role authenticated;
select teste.erro('v010a REV-010 solicitante nao abre INC resolvido, P1, no grupo restrito',
  $q$insert into public.tarefas (tipo, estado, titulo, prioridade, impacto, urgencia, solicitante_id, aberto_por_id, canal_abertura, grupo_atribuido_id)
     values ('incidente', 'resolvido', 'Solicitante forja P1 resolvido', 'P1', 'baixo', 'baixa', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000010', 'portal', 3)$q$);
select teste.erro('v010b REV-010 nem escolhe prioridade fora da matriz em novo',
  $q$insert into public.tarefas (tipo, estado, titulo, prioridade, urgencia, solicitante_id, aberto_por_id, canal_abertura)
     values ('incidente', 'novo', 'Solicitante forja P1', 'P1', 'baixa', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000010', 'portal')$q$);
begin;
select teste.ok('v013a REV-013 insert com returning do solicitante funciona e a prioridade vem da matriz',
  teste.exec($q$insert into public.tarefas (tipo, estado, titulo, urgencia, solicitante_id, aberto_por_id, canal_abertura)
     values ('incidente', 'novo', 'Impressora parada', 'alta', '00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-000000000010', 'portal')
     returning numero$q$) = 1);
select teste.erro('v010c REV-010 extensao do INC com incidente_grave pelo solicitante recusada',
  $q$insert into public.incidentes (id, incidente_grave) select id, true from public.tarefas where titulo = 'Impressora parada'$q$);
select teste.ok('v010d REV-010 extensao com os padroes aceita (gemeo)',
  teste.exec($q$insert into public.incidentes (id) select id from public.tarefas where titulo = 'Impressora parada'$q$) = 1);
commit;
reset role;
select teste.ok('v010e REV-010 prioridade P3 pela matriz (impacto baixo, urgencia alta)',
  (select prioridade = 'P3' and impacto is null from public.tarefas where titulo = 'Impressora parada'));

-- REV-012: privilégio padrão de funções
create function public.f_rev012() returns int language sql as 'select 1';
create function privado.f_rev012() returns int language sql as 'select 1';
select teste.ok('v012a REV-012 funcao nova em public nao nasce executavel por anon',
  not has_function_privilege('anon', 'public.f_rev012()', 'execute'));
select teste.ok('v012b REV-012 nem em privado',
  not has_function_privilege('anon', 'privado.f_rev012()', 'execute')
  and not has_function_privilege('authenticated', 'privado.f_rev012()', 'execute'));
drop function public.f_rev012();
drop function privado.f_rev012();

-- REV-014: perfil do lote de demonstração em instalação mista
insert into public.lotes_demo (id, descricao, estado) values ('00000000-0000-0000-0000-0000000000d0', 'Empresa Exemplo', 'ativo');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1', 'admin.demo@demo.feedsm.invalid');
insert into public.perfis (id, nome, email, lote_demo_id)
values ('00000000-0000-0000-0000-0000000000d1', 'Admin Demo', 'admin.demo@demo.feedsm.invalid', '00000000-0000-0000-0000-0000000000d0');
insert into public.papeis_usuario (usuario_id, papel) values ('00000000-0000-0000-0000-0000000000d1', 'administrador');
begin;
insert into public.tarefas (tipo, estado, titulo, solicitante_id, lote_demo_id)
values ('incidente', 'novo', 'INC de demonstração', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d0');
insert into public.incidentes (id) select id from public.tarefas where titulo = 'INC de demonstração';
commit;
select teste.como('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select teste.ok('v014a REV-014 administrador do lote nao le registros reais em instalacao mista',
  (select count(*) from public.tarefas where lote_demo_id is null) = 0);
select teste.ok('v014b REV-014 nem perfis reais', (select count(*) from public.perfis where lote_demo_id is null) = 0);
select teste.ok('v014c REV-014 le o registro do lote (gemeo)', (select count(*) from public.tarefas where lote_demo_id is not null) = 1);
reset role;
update public.instalacao set demo_dedicada = true;
select teste.como('00000000-0000-0000-0000-0000000000d1'); set role authenticated;
select teste.ok('v014d REV-014 na instalacao dedicada nao ha separacao (gemeo)',
  (select count(*) from public.tarefas where lote_demo_id is null) > 0);
reset role;
update public.instalacao set demo_dedicada = false;
select set_config('request.jwt.claims', '', false);

-- REV-017: gatilho de nota privada na saída
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values (10, :'igor', 'Senha: Xk9!q2w'),
  (10, :'igor', 'Credencial antiga do NAS: nas#2026');
update public.notas_privadas set corpo = 'Credencial trocada' where corpo = 'Credencial antiga do NAS: nas#2026';
select teste.ok('v017a REV-017 nota curta (14 caracteres) bloqueada na fila',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'mariana@ex.com', 10, 'Atualizacao: Senha: Xk9!q2w')$q$) = 'bloqueada_nota_privada');
select teste.ok('v017b REV-017 versao anterior da nota bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'mariana@ex.com', 10, 'Texto: Credencial antiga do NAS: nas#2026')$q$) = 'bloqueada_nota_privada');
select teste.ok('v017c REV-017 nota da SCTASK filha em mensagem do RITM pai bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'ana@ex.com', 2, 'Seu pedido: Nota da SCTASK de Acessos: conta criada')$q$) = 'bloqueada_nota_privada');
select teste.ok('v017d REV-017 a mesma nota com marcacao HTML e outra caixa bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'mariana@ex.com', 7, '<p><b>SENHA do switch</b> core:   trocar amanhã</p>')$q$) = 'bloqueada_nota_privada');
select teste.ok('v017e REV-017 mensagem legitima com palavras da nota passa (controle de falso positivo)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'mariana@ex.com', 7, 'Estamos verificando o switch core amanhã')$q$) = 'pendente');

-- REV-018: registro que vira sensível depois
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, solicitante_id, grupo_atribuido_id)
values ('incidente', 'novo', 'Problema com gestor', 'Na verdade é assédio do gestor X contra a colaboradora Y', :'mariana', 1);
insert into public.incidentes (id) select id from public.tarefas where titulo = 'Problema com gestor';
commit;
insert into public.notas_publicas (tarefa_id, autor_id, corpo)
select id, :'carlos', 'Relato detalhado da vítima' from public.tarefas where titulo = 'Problema com gestor';
update public.tarefas set sensivel = true, grupo_restrito_id = 3 where titulo = 'Problema com gestor';
select set_config('teste.inc_reclass', (select id::text from public.tarefas where titulo = 'Problema com gestor'), false);
select teste.abrir_trilha();
select teste.como(:'rafael'); set role authenticated;
select teste.ok('v018a REV-018 administrador nao le auditoria antiga do registro que virou sensivel',
  (select count(*) from public.auditoria where tarefa_id = current_setting('teste.inc_reclass')::bigint) = 0
  and (select count(*) from public.auditoria where depois ->> 'descricao' like '%assédio do gestor X%') = 0);
reset role;
select teste.como(:'vera'); set role authenticated;
select teste.ok('v018b REV-018 auditor le (gemeo)',
  (select count(*) from public.auditoria where depois ->> 'descricao' like '%assédio do gestor X%') >= 1);
reset role;
select teste.fechar_trilha();

-- REV-019, REV-020: participantes e regras de notificação
select teste.ok('v019a REV-019 solicitante nao participa de SCTASK',
  (select count(*) from public.participantes_tarefa p join public.tarefas t on t.id = p.tarefa_id
    where t.tipo in ('tarefa_catalogo', 'tarefa_incidente', 'tarefa_problema', 'tarefa_mudanca') and p.papel = 'solicitante') = 0);
select teste.como(:'mariana'); set role authenticated;
select teste.ok('v019b REV-019 e nao ve linha de participante de SCTASK do proprio pedido',
  (select count(*) from public.participantes_tarefa where tarefa_id in (select s.id from public.tarefas s where s.tipo = 'tarefa_catalogo')) = 0);
reset role;
select teste.erro('v019c REV-019 regra de notificacao de SCTASK para o solicitante recusada',
  $q$insert into public.regras_notificacao (nome, tipo_registro, evento, destinatarios, canais) values ('x', 'tarefa_catalogo', 'criado', '{solicitante}', '{email}')$q$, '23514');
select teste.erro('v020a REV-020 regra de nota privada para o solicitante recusada',
  $q$insert into public.regras_notificacao (nome, evento, destinatarios, canais) values ('x', 'nota_privada', '{solicitante}', '{app}')$q$, '23514');
select teste.ok('v020b REV-020 aviso de nota privada para o grupo no app aceito (gemeo)',
  teste.exec($q$insert into public.regras_notificacao (nome, evento, destinatarios, canais) values ('Aviso de nota privada', 'nota_privada', '{grupo_atribuido}', '{app,slack}')$q$) = 1);

-- REV-021, REV-022: eventos e auditoria de anexo interno
insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho)
values (7, 'publica', 'tarefas/7/print-erro.png', 'print-erro.png', 'image/png', 100),
       (7, 'interna', 'tarefas/7/senhas-switch.txt', 'senhas-switch.txt', 'text/plain', 100);
select teste.erro('v021a REV-021 evento de vinculo publico recusado',
  $q$insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo) values (7, 'vinculo', 'publica', 'Vinculado ao PRB0000087')$q$, '23514');
select teste.erro('v021b REV-021 evento publico de anexo interno recusado',
  format($q$insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados) values (7, 'anexo', 'publica', 'Anexo incluído', '{"anexo_id": %s}')$q$,
         (select id from public.anexos where caminho = 'tarefas/7/senhas-switch.txt')), '23514');
select teste.ok('v021c REV-021 evento publico de anexo publico aceito (gemeo)',
  teste.exec(format($q$insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados) values (7, 'anexo', 'publica', 'Anexo incluído', '{"anexo_id": %s}')$q$,
         (select id from public.anexos where caminho = 'tarefas/7/print-erro.png'))) = 1);
select teste.abrir_trilha();
select teste.como(:'rafael'); set role authenticated;
select teste.ok('v022a REV-022 administrador nao le na auditoria o nome do anexo interno',
  (select count(*) from public.auditoria where tabela = 'anexos' and depois ->> 'nome_original' = 'senhas-switch.txt') = 0);
select teste.ok('v022b REV-022 e le o do anexo publico (gemeo)',
  (select count(*) from public.auditoria where tabela = 'anexos' and depois ->> 'nome_original' = 'print-erro.png') = 1);
reset role;
select teste.fechar_trilha();
insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (7, 10, 'relacionado');
select teste.ok('v022c REV-022 auditoria de vinculo ganha tarefa_id da origem',
  (select count(*) from public.auditoria where tabela = 'vinculos_tarefas' and tarefa_id = 7) >= 1);

-- REV-023: tabelas de ligação do portal público
select teste.como(:'mariana'); set role anon;
select teste.ok('v023a REV-023 anon nao ve ligacao de item nao anonimo',
  (select count(*) from public.itens_catalogo_portais where item_catalogo_id = 4) = 0);
select teste.ok('v023b REV-023 nem de artigo em rascunho',
  (select count(*) from public.artigos_portais where artigo_id = 3) = 0);
select teste.ok('v023c REV-023 ve a ligacao do item publico (gemeo)',
  (select count(*) from public.itens_catalogo_portais where item_catalogo_id = 1) = 1);
reset role;

-- REV-024: MFA no Realtime e no bucket marca
insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/logo-rev.png');
update public.instalacao set mfa_obrigatorio_papeis = '{agente,administrador}';
select teste.como(:'carlos', 'aal1'); set role authenticated;
select set_config('realtime.topic', 'tarefa:7', false);
select teste.ok('v024a REV-024 agente em aal1 nao assina topico do Realtime', (select count(*) from realtime.messages) = 0);
reset role;
select teste.como(:'carlos', 'aal2'); set role authenticated;
select teste.ok('v024b REV-024 em aal2 assina (gemeo)', (select count(*) from realtime.messages) = 1);
reset role;
select teste.como(:'rafael', 'aal1'); set role authenticated;
select teste.ok('v024c REV-024 administrador em aal1 nao apaga a marca',
  teste.exec($q$delete from storage.objects where bucket_id = 'marca' and name = 'instalacao/logo-rev.png'$q$) = 0);
reset role;
select teste.como(:'rafael', 'aal2'); set role authenticated;
select teste.ok('v024d REV-024 em aal2 apaga (gemeo)',
  teste.exec($q$delete from storage.objects where bucket_id = 'marca' and name = 'instalacao/logo-rev.png'$q$) = 1);
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- REV-026: título livre da REQ com item sensível
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
values (:car_m, 2, 2, :'paula');
select teste.como(:'mariana'); set role authenticated;
select set_config('teste.carrinho_sens', public.submeter_carrinho(:car_m, 'Desligamento do João')::text, false);
reset role;
select teste.ok('v026a REV-026 REQ com item sensivel ignora o titulo livre',
  (select titulo = 'Pedido com 1 item' from public.tarefas where numero = current_setting('teste.carrinho_sens')::jsonb ->> 'requisicao'));
select teste.ok('v026b REV-026 o RITM do item sensivel nasce sensivel (gemeo)',
  (select sensivel from public.tarefas where numero = current_setting('teste.carrinho_sens')::jsonb -> 'itens' ->> 0));

-- REV-011: colunas internas de tarefas
update public.tarefas set prioridade = 'P4', prioridade_ajustada = true,
       motivo_ajuste_prioridade = 'Usuária reclama demais, rebaixar prioridade' where id = 7;
select teste.como(:'mariana'); set role authenticated;
select teste.erro('v011a REV-011 solicitante nao le prioridade nem o motivo do ajuste pela API',
  $q$select prioridade, motivo_ajuste_prioridade from public.tarefas where id = 7$q$, '42501');
select teste.ok('v011b REV-011 e le o resto do proprio INC (gemeo)',
  (select count(*) from public.tarefas where id = 7 and titulo is not null) = 1);
select teste.ok('v011c REV-011 a visao interna nao devolve nada ao solicitante',
  (select count(*) from public.tarefas_internas) = 0);
reset role;
select teste.como(:'carlos'); set role authenticated;
select teste.ok('v011d REV-011 agente do grupo le prioridade e motivo pela visao interna (gemeo)',
  (select prioridade = 'P4' and motivo_ajuste_prioridade like 'Usuária%' from public.tarefas_internas where id = 7));
select teste.ok('v011e REV-011 a visao interna segue pode_ver_tarefa (nada de INC de outro grupo)',
  (select count(*) from public.tarefas_internas where id = 10) = 0);
reset role;


-- =====================================================================
-- 17. Segunda rodada da revisão (seção 7 do relatório): ataques da
-- reconfirmação (R005b, R014a a R014f, REV-027, R017a a R017d) como
-- regressão, com gêmeos.
-- =====================================================================
-- REV-005: artigo com visibilidade portal só para o público do portal
insert into public.artigos (numero, titulo, corpo, estado, visibilidade, publicado_em)
values ('KB0000901', 'Roteiro de advertência para gestores', 'Texto restrito ao RH', 'publicado', 'portal', now());
insert into public.artigos_portais select a.id, p.id from public.artigos a, public.portais p
 where a.titulo = 'Roteiro de advertência para gestores' and p.slug = 'rh-gestores';
select set_config('teste.kb901', (select id::text from public.artigos where titulo = 'Roteiro de advertência para gestores'), false);
select teste.como(:'mariana'); set role authenticated;
select teste.ok('w005a REV-005 artigo do portal restrito invisivel a quem esta fora do publico (R005b)',
  (select count(*) from public.artigos where id = current_setting('teste.kb901')::bigint) = 0);
select teste.ok('w005b REV-005 nem a ligacao do artigo ao portal restrito',
  (select count(*) from public.artigos_portais where artigo_id = current_setting('teste.kb901')::bigint) = 0);
reset role;
select teste.como(:'sergio'); set role authenticated;
select teste.ok('w005c REV-005 membro do grupo do publico le o artigo (gemeo)',
  (select count(*) from public.artigos where id = current_setting('teste.kb901')::bigint) = 1);
reset role;
update public.artigos set visibilidade = 'publico' where id = current_setting('teste.kb901')::bigint;
select teste.como(:'mariana'); set role authenticated;
select teste.ok('w005d REV-005 visibilidade publico tambem segue o publico do portal para logado',
  (select count(*) from public.artigos where id = current_setting('teste.kb901')::bigint) = 0);
reset role;

-- REV-014: perfil do lote (administrador, aal2) em instalação mista
select set_config('teste.reais_aud', (select count(*)::text from public.auditoria where lote_demo_id is null), false);
select teste.abrir_trilha();
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.ok('w014a REV-014 administrador do lote nao le auditoria de dado real (R014a)',
  (select count(*) from public.auditoria where lote_demo_id is null
     and (tarefa_id is null or not privado.tarefa_do_lote(tarefa_id))) = 0);
select teste.ok('w014b REV-014 nem violacoes de SLA reais (R014b)', (select count(*) from public.violacoes_sla) = 0);
select teste.ok('w014c REV-014 nem papeis de pessoas reais (R014c)',
  (select count(*) from public.papeis_usuario where usuario_id <> auth.uid()) = 0);
select teste.ok('w014d REV-014 nem membros de grupos reais (R014d)', (select count(*) from public.membros_grupo) = 0);
select teste.ok('w014e REV-014 nem execucoes de job (R014f)', (select count(*) from public.execucoes_job) = 0);
select teste.ok('w014f REV-014 nem relogios, participantes e extensoes de registro real',
  (select count(*) from public.relogios_sla) + (select count(*) from public.participantes_tarefa p
     where not privado.tarefa_do_lote(p.tarefa_id)) + (select count(*) from public.incidentes i
     where not privado.tarefa_do_lote(i.id)) = 0);
select teste.ok('w014g REV-014 nem grupos e portais reais',
  (select count(*) from public.grupos) + (select count(*) from public.portais) = 0);
select teste.ok('w014h REV-014 le os proprios papeis e o INC do lote (gemeo)',
  (select count(*) from public.papeis_usuario where usuario_id = auth.uid()) >= 1
  and (select count(*) from public.incidentes) = 1);
reset role;
select teste.como(:'rafael'); set role authenticated;
select teste.ok('w014i REV-014 administrador real segue lendo a auditoria real (gemeo)',
  (select count(*) from public.auditoria where lote_demo_id is null) > 0
  and (select count(*) from public.execucoes_job) > 0);
reset role;
select teste.fechar_trilha();
update public.instalacao set demo_dedicada = true;
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.ok('w014j REV-014 na instalacao dedicada o filtro some (gemeo)',
  (select count(*) from public.membros_grupo) > 0 and (select count(*) from public.execucoes_job) > 0);
reset role;
update public.instalacao set demo_dedicada = false;
-- Catálogo: toda tabela com leitura para authenticated tem a restritiva do
-- lote ou está na lista de configuração compartilhada de politicas-rls.md 5.15
-- (mais o grafo de estados da spec 0004, configuração igual a estados_por_tipo).
select teste.ok('w014k REV-014 catalogo: nenhuma tabela com leitura para authenticated sem filtro do lote',
  not exists (
    select 1 from pg_policies p
     where p.schemaname = 'public' and p.permissive = 'PERMISSIVE' and p.cmd in ('SELECT', 'ALL')
       and 'authenticated' = any (p.roles)
       and p.tablename not in ('calendarios', 'categorias_catalogo', 'categorias_conhecimento',
         'categorias_registro', 'codigos_resolucao', 'definicoes_sla', 'estados_por_tipo', 'feriados',
         'horarios_expediente', 'instalacao', 'matriz_prioridade', 'motivos_cancelamento',
         'motivos_espera', 'slugs_antigos_portal', 'itens_catalogo_portais',
         'artigos_portais', 'itens_carrinho', 'versoes_formulario', 'transicoes_estado')
       and not exists (select 1 from pg_policies r
                        where r.schemaname = 'public' and r.tablename = p.tablename
                          and r.permissive = 'RESTRICTIVE' and r.cmd in ('SELECT', 'ALL')
                          and 'authenticated' = any (r.roles)
                          and r.qual like '%perfil_demo_isolado%')),
  (select string_agg(distinct p.tablename, ',') from pg_policies p
    where p.schemaname = 'public' and p.permissive = 'PERMISSIVE' and p.cmd in ('SELECT', 'ALL')
      and 'authenticated' = any (p.roles)
      and not exists (select 1 from pg_policies r where r.schemaname = 'public' and r.tablename = p.tablename
                        and r.permissive = 'RESTRICTIVE' and r.qual like '%perfil_demo_isolado%')));
-- Prova de que o teste de catálogo pega: tabela nova com leitura e sem filtro.
create table public.t_rev014 (id int);
alter table public.t_rev014 enable row level security;
create policy t_rev014_select on public.t_rev014 for select to authenticated using (true);
select teste.ok('w014l REV-014 o teste de catalogo acusa tabela nova sem filtro do lote (gemeo)',
  exists (select 1 from pg_policies p where p.tablename = 't_rev014' and p.permissive = 'PERMISSIVE'
           and not exists (select 1 from pg_policies r where r.tablename = 't_rev014'
                            and r.permissive = 'RESTRICTIVE' and r.qual like '%perfil_demo_isolado%')));
drop table public.t_rev014;

-- REV-027: saude() para anon só diz se o banco responde
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
select teste.ok('w027a REV-027 anon recebe so banco_ok; fila e SLA voltam nulos',
  (select banco_ok and fila_ok is null and sla_ok is null from public.saude()));
reset role;
select teste.como(:'rafael'); set role authenticated;
select teste.ok('w027b REV-027 administrador recebe fila e SLA (gemeo)',
  (select fila_ok is not null and sla_ok is not null from public.saude()));
reset role;
select teste.como(:'mariana'); set role authenticated;
select teste.ok('w027c REV-027 solicitante logado tambem nao recebe o detalhe',
  (select fila_ok is null and sla_ok is null from public.saude()));
reset role;

-- REV-028: gatilho de nota privada na saída
select teste.ok('w028a REV-028 nota sem acento bloqueada (R017a)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 7, 'Senha do switch core: trocar amanha')$q$) = 'bloqueada_nota_privada');
select teste.ok('w028b REV-028 nota com caractere invisivel bloqueada (R017b)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 7, 'Senha do sw' || chr(8203) || 'itch core: trocar amanhã')$q$) = 'bloqueada_nota_privada');
select teste.ok('w028c REV-028 nota da SCTASK irma bloqueada em mensagem da SCTASK (R017d)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'julia@ex.com', 4, 'Nota da irmã Redes: porta 22 liberada no firewall')$q$) = 'bloqueada_nota_privada');
select teste.ok('w028d REV-028 nota de SCTASK de outro RITM do mesmo pedido bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'julia@ex.com', 6, 'Nota da SCTASK de Acessos: conta criada')$q$) = 'bloqueada_nota_privada');
insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (10, 7, 'relacionado');
select teste.ok('w028e REV-028 nota de registro vinculado bloqueada (R017c com vinculo)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Senha do switch core: trocar amanhã')$q$) = 'bloqueada_nota_privada');
delete from public.vinculos_tarefas where origem_id = 10 and destino_id = 7;
select teste.ok('w028f REV-028 mensagem legitima sem acento passa (controle de falso positivo)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 7, 'Estamos verificando o switch core amanha')$q$) = 'pendente');


-- =====================================================================
-- 18. Terceira rodada da revisão (seção 9 do relatório): REV-029, REV-014
-- (servicos), REV-028 (desvios baratos) e RN-530 (portal público com público
-- restrito). Sem funções novas de privado nas verificações, para rodar
-- também contra o esquema anterior.
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);
-- Fixture: grupo do lote, agente do lote com todos os papéis, membro de um
-- grupo real (pior caso) e do grupo do lote; serviços com e sem dono.
insert into public.grupos (nome, lote_demo_id) values ('Grupo Demo', '00000000-0000-0000-0000-0000000000d0');
select set_config('teste.grp_demo', (select id::text from public.grupos where nome = 'Grupo Demo'), false);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d2', 'agente.demo@demo.feedsm.invalid');
insert into public.perfis (id, nome, email, lote_demo_id)
values ('00000000-0000-0000-0000-0000000000d2', 'Agente Demo', 'agente.demo@demo.feedsm.invalid', '00000000-0000-0000-0000-0000000000d0');
insert into public.papeis_usuario (usuario_id, papel) values
 ('00000000-0000-0000-0000-0000000000d2', 'agente'), ('00000000-0000-0000-0000-0000000000d2', 'coordenador'),
 ('00000000-0000-0000-0000-0000000000d2', 'gestor_de_mudancas'), ('00000000-0000-0000-0000-0000000000d2', 'administrador'),
 ('00000000-0000-0000-0000-0000000000d2', 'auditor');
insert into public.membros_grupo (grupo_id, usuario_id) values
 (1, '00000000-0000-0000-0000-0000000000d2'), (current_setting('teste.grp_demo')::bigint, '00000000-0000-0000-0000-0000000000d2');
update public.tarefas set grupo_atribuido_id = current_setting('teste.grp_demo')::bigint where titulo = 'INC de demonstração';
select set_config('teste.inc_demo', (select id::text from public.tarefas where titulo = 'INC de demonstração'), false);
select set_config('teste.titulo7', (select titulo from public.tarefas where id = 7), false);
insert into public.servicos (nome, dono_id) values ('ERP Financeiro', :'mariana'), ('Rede corporativa', null);
insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/logo-real.png') on conflict do nothing;
insert into public.carrinhos (usuario_id, portal_id) values ('00000000-0000-0000-0000-0000000000d2', 1);
select set_config('teste.car_d2', (select id::text from public.carrinhos where usuario_id = '00000000-0000-0000-0000-0000000000d2'), false);
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select current_setting('teste.car_d2')::bigint, i.id, v.id, '00000000-0000-0000-0000-0000000000d2'
  from public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id where i.nome = 'Notebook' limit 1;
insert into public.aprovacoes (tarefa_id, aprovador_id) values (3, '00000000-0000-0000-0000-0000000000d2');
select set_config('teste.apr_d2', (select max(id)::text from public.aprovacoes where aprovador_id = '00000000-0000-0000-0000-0000000000d2'), false);
select set_config('teste.reqs_antes', (select count(*)::text from public.tarefas where tipo = 'requisicao'), false);

-- REV-029: administrador do lote (aal2) em instalação mista
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.ok('x029a REV-029 perfil do lote nao exerce administrador nem auditor em instalacao mista',
  not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]));
select teste.ok('x029b REV-029 resumo_registros_sensiveis vazio para o administrador do lote (S014a)',
  (select count(*) from public.resumo_registros_sensiveis()) = 0);
select teste.ok('x029c REV-029 saude sem detalhe para o administrador do lote',
  (select fila_ok is null and sla_ok is null from public.saude()));
select teste.exec($q$delete from storage.objects where bucket_id = 'marca' and name = 'instalacao/logo-real.png'$q$);
select teste.erro('x029d REV-029 nao grava objeto na marca',
  $q$insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/logo-demo.png')$q$, '42501');
reset role;
select teste.ok('x029e REV-029 a marca real continua la (S014o)',
  (select count(*) from storage.objects where bucket_id = 'marca' and name = 'instalacao/logo-real.png') = 1);

-- REV-029: agente do lote com papéis de atendimento, membro de grupo real
select teste.como('00000000-0000-0000-0000-0000000000d2'); set role authenticated;
select teste.ok('x029f REV-029 papeis de atendimento seguem valendo para o perfil do lote (gemeo)',
  privado.papeis_atuais() @> array['agente', 'coordenador', 'gestor_de_mudancas']::text[]);
select teste.erro('x029g REV-029 submeter_carrinho recusa portal e item reais para o perfil do lote',
  $q$select public.submeter_carrinho(current_setting('teste.car_d2')::bigint)$q$, '42501');
select teste.erro('x029h REV-029 decidir_aprovacao recusa APR de registro real ao perfil do lote',
  $q$select public.decidir_aprovacao(current_setting('teste.apr_d2')::bigint, 'aprovada', 'ok')$q$, '42501');
select teste.exec($q$update public.tarefas set titulo = 'alterado pelo lote' where id = 7$q$);
select teste.erro('x029i REV-029 nota publica em registro real recusada',
  $q$insert into public.notas_publicas (tarefa_id, corpo) values (7, 'do lote')$q$, '42501');
select teste.erro('x029j REV-029 nota privada em registro real recusada',
  $q$insert into public.notas_privadas (tarefa_id, corpo) values (7, 'do lote')$q$, '42501');
select teste.erro('x029k REV-029 vinculo do registro do lote com registro real recusado',
  format($q$insert into public.vinculos_tarefas (origem_id, destino_id, tipo) values (%s, 7, 'relacionado')$q$, current_setting('teste.inc_demo')), '42501');
select teste.erro('x029l REV-029 anexo em registro real recusado',
  $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (7, 'publica', 'tarefas/7/demo.pdf', 'demo.pdf', 'application/pdf', 10)$q$, '42501');
select teste.erro('x029m REV-029 objeto no Storage anexos de registro real recusado',
  $q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/7/demo.pdf')$q$, '42501');
-- Transação com o gatilho de extensão imediato, para o erro aparecer dentro do teste.
begin;
set constraints all immediate;
select teste.erro('x029n REV-029 INC do lote na fila de grupo real recusado',
  $q$insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, grupo_atribuido_id) values ('incidente', 'novo', 'Demo invade a fila real', '00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2', 1)$q$, '42501');
commit;
select teste.ok('x029o REV-029 nota publica no registro do lote passa (gemeo)',
  teste.exec(format($q$insert into public.notas_publicas (tarefa_id, corpo) values (%s, 'Nota do lote')$q$, current_setting('teste.inc_demo'))) = 1);
select teste.ok('x029v REV-029 anexo no registro do lote passa (gemeo)',
  teste.exec(format($q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (%s, 'publica', 'tarefas/%s/demo.pdf', 'demo.pdf', 'application/pdf', 10)$q$, current_setting('teste.inc_demo'), current_setting('teste.inc_demo'))) = 1);
select teste.ok('x029p REV-029 atualiza o registro do lote (gemeo)',
  teste.exec(format($q$update public.tarefas set titulo = 'INC de demonstração' where id = %s$q$, current_setting('teste.inc_demo'))) = 1);
reset role;
select teste.ok('x029q REV-029 registro real intacto e REQ real nao criada pelo lote',
  (select titulo from public.tarefas where id = 7) = current_setting('teste.titulo7')
  and (select count(*) from public.tarefas where tipo = 'requisicao') = current_setting('teste.reqs_antes')::bigint
  and (select estado from public.aprovacoes where id = current_setting('teste.apr_d2')::bigint) = 'pendente');
select teste.ok('x029r REV-029 nada gravado pelo perfil do lote fica fora do lote',
  not exists (select 1 from public.notas_publicas where autor_id = '00000000-0000-0000-0000-0000000000d2' and lote_demo_id is null)
  and not exists (select 1 from public.tarefas where aberto_por_id = '00000000-0000-0000-0000-0000000000d2' and lote_demo_id is null)
  and not exists (select 1 from public.anexos where enviado_por = '00000000-0000-0000-0000-0000000000d2' and lote_demo_id is null)
  and exists (select 1 from public.notas_publicas where corpo = 'Nota do lote' and lote_demo_id is not null));
-- REV-029: update e delete em linhas reais, Storage e escrita dentro do lote
select set_config('request.jwt.claims', '', false);
insert into public.portais (slug, nome, publico, lote_demo_id) values ('demo-portal', 'Portal Demo', false, '00000000-0000-0000-0000-0000000000d0');
insert into public.itens_catalogo (nome, publicado, grupo_padrao_id, lote_demo_id)
values ('Item Demo', true, current_setting('teste.grp_demo')::bigint, '00000000-0000-0000-0000-0000000000d0');
insert into public.itens_catalogo_portais (item_catalogo_id, portal_id)
select i.id, p.id from public.itens_catalogo i, public.portais p where i.nome = 'Item Demo' and p.slug = 'demo-portal';
insert into public.versoes_formulario (item_catalogo_id, versao, definicao) select id, 1, '[]' from public.itens_catalogo where nome = 'Item Demo';
insert into public.carrinhos (usuario_id, portal_id)
select '00000000-0000-0000-0000-0000000000d2', id from public.portais where slug = 'demo-portal';
insert into public.itens_carrinho (carrinho_id, item_catalogo_id, versao_formulario_id, beneficiario_id)
select c.id, i.id, v.id, '00000000-0000-0000-0000-0000000000d2'
  from public.carrinhos c join public.portais p on p.id = c.portal_id and p.slug = 'demo-portal'
  cross join public.itens_catalogo i join public.versoes_formulario v on v.item_catalogo_id = i.id
 where c.usuario_id = '00000000-0000-0000-0000-0000000000d2' and i.nome = 'Item Demo';
select set_config('teste.car_demo', (select c.id::text from public.carrinhos c join public.portais p on p.id = c.portal_id
                                      where p.slug = 'demo-portal'), false);
insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho, verificacao, enviado_por)
values (7, 'publica', 'tarefas/7/d2.pdf', 'd2.pdf', 'application/pdf', 10, 'pendente', '00000000-0000-0000-0000-0000000000d2');
create temp table foto_real as
select 'notas_publicas' t, md5(coalesce(string_agg(id::text || corpo, ',' order by id), '')) h from public.notas_publicas where tarefa_id in (2, 3, 7, 10)
union all select 'notas_privadas', md5(coalesce(string_agg(id::text || corpo, ',' order by id), '')) from public.notas_privadas where tarefa_id in (2, 3, 4, 5, 7, 10)
union all select 'anexos', md5(coalesce(string_agg(id::text || caminho || visibilidade || verificacao, ',' order by id), '')) from public.anexos where tarefa_id = 7
union all select 'vinculos', md5(coalesce(string_agg(id::text || origem_id || destino_id, ',' order by id), '')) from public.vinculos_tarefas
union all select 'aprovacoes', md5(coalesce(string_agg(id::text || estado || aprovador_id, ',' order by id), '')) from public.aprovacoes where tarefa_id in (2, 3)
union all select 'tarefas', md5(coalesce(string_agg(id::text || titulo || estado, ',' order by id), '')) from public.tarefas where lote_demo_id is null
union all select 'objetos', md5(coalesce(string_agg(bucket_id || name, ',' order by bucket_id, name), '')) from storage.objects;
grant select on foto_real to public;
select teste.como('00000000-0000-0000-0000-0000000000d2'); set role authenticated;
select teste.exec($q$delete from public.tarefas where id = 7$q$);
select teste.exec($q$update public.notas_publicas set corpo = 'alterada pelo lote' where tarefa_id = 7$q$);
select teste.exec($q$delete from public.notas_publicas where tarefa_id = 7$q$);
select teste.exec($q$update public.notas_privadas set corpo = 'alterada pelo lote' where tarefa_id in (4, 7)$q$);
select teste.exec($q$delete from public.notas_privadas where tarefa_id in (4, 7)$q$);
select teste.exec($q$update public.anexos set visibilidade = 'interna' where tarefa_id = 7$q$);
select teste.exec($q$delete from public.anexos where tarefa_id = 7$q$);
select teste.exec($q$delete from public.vinculos_tarefas$q$);
select teste.exec($q$update public.aprovacoes set estado = 'aprovada' where tarefa_id in (2, 3)$q$);
select teste.exec($q$delete from public.aprovacoes where tarefa_id in (2, 3)$q$);
select teste.exec($q$update storage.objects set name = name || '.x' where bucket_id = 'marca'$q$);
select teste.exec($q$update storage.objects set name = name || '.x' where bucket_id = 'anexos' and name = 'tarefas/7/a.pdf'$q$);
select teste.exec($q$delete from storage.objects where bucket_id = 'anexos' and name = 'tarefas/7/a.pdf'$q$);
select teste.erro('x029w REV-029 upload no Storage anexos de registro real recusado mesmo com linha pendente',
  $q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/7/d2.pdf')$q$, '42501');
select teste.ok('x029x REV-029 upload do anexo do registro do lote passa (gemeo)',
  teste.exec(format($q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/%s/demo.pdf')$q$, current_setting('teste.inc_demo'))) = 1);
do $$
declare v bigint;
begin
  insert into public.tarefas (tipo, estado, titulo, solicitante_id, aberto_por_id, grupo_atribuido_id)
  values ('incidente', 'novo', 'INC criado pelo lote', '00000000-0000-0000-0000-0000000000d2',
          '00000000-0000-0000-0000-0000000000d2', current_setting('teste.grp_demo')::bigint)
  returning id into v;
  insert into public.incidentes (id) values (v);
exception when others then
  raise notice 'INC do lote: % %', sqlstate, sqlerrm;
end $$;
select set_config('teste.req_demo', coalesce((public.submeter_carrinho(current_setting('teste.car_demo')::bigint) ->> 'requisicao'), ''), false);
reset role;
select teste.ok('x029y REV-029 update e delete do perfil do lote nao mudam nenhuma linha real nem objeto',
  not exists (
    select 1 from foto_real f join (
      select 'notas_publicas' t, md5(coalesce(string_agg(id::text || corpo, ',' order by id), '')) h from public.notas_publicas where tarefa_id in (2, 3, 7, 10)
      union all select 'notas_privadas', md5(coalesce(string_agg(id::text || corpo, ',' order by id), '')) from public.notas_privadas where tarefa_id in (2, 3, 4, 5, 7, 10)
      union all select 'anexos', md5(coalesce(string_agg(id::text || caminho || visibilidade || verificacao, ',' order by id), '')) from public.anexos where tarefa_id = 7
      union all select 'vinculos', md5(coalesce(string_agg(id::text || origem_id || destino_id, ',' order by id), '')) from public.vinculos_tarefas
      union all select 'aprovacoes', md5(coalesce(string_agg(id::text || estado || aprovador_id, ',' order by id), '')) from public.aprovacoes where tarefa_id in (2, 3)
      union all select 'tarefas', md5(coalesce(string_agg(id::text || titulo || estado, ',' order by id), '')) from public.tarefas where lote_demo_id is null
      union all select 'objetos', md5(coalesce(string_agg(bucket_id || name, ',' order by bucket_id, name), '')) from storage.objects
                where not (bucket_id = 'anexos' and name like 'tarefas/' || current_setting('teste.inc_demo') || '/%')
    ) g on g.t = f.t where g.h <> f.h),
  (select string_agg(f.t, ',') from foto_real f));
select teste.ok('x029z REV-029 INC criado pelo agente do lote no grupo do lote nasce no lote (gemeo)',
  (select count(*) from public.tarefas t join public.incidentes i on i.id = t.id
    where t.titulo = 'INC criado pelo lote' and t.lote_demo_id = '00000000-0000-0000-0000-0000000000d0') = 1);
select teste.ok('x029aa REV-029 carrinho do portal do lote vira REQ e RITM do lote (gemeo)',
  current_setting('teste.req_demo') <> ''
  and (select count(*) from public.tarefas r where r.numero = current_setting('teste.req_demo') and r.lote_demo_id is not null) = 1
  and not exists (select 1 from public.tarefas f join public.tarefas r on r.id = f.pai_id
                   where r.numero = current_setting('teste.req_demo') and f.lote_demo_id is null));
select set_config('request.jwt.claims', '', false);
insert into public.aprovacoes (tarefa_id, aprovador_id)
select f.id, '00000000-0000-0000-0000-0000000000d1' from public.tarefas f join public.tarefas r on r.id = f.pai_id
 where r.numero = current_setting('teste.req_demo') limit 1;
select set_config('teste.apr_demo', (select max(id)::text from public.aprovacoes where aprovador_id = '00000000-0000-0000-0000-0000000000d1'), false);
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.ok('x029ab REV-029 APR do lote decidida pelo perfil do lote (gemeo)',
  teste.exec(format($q$select public.decidir_aprovacao(%s, 'aprovada', 'ok')$q$, current_setting('teste.apr_demo'))) = 1);
reset role;
select teste.ok('x029ac REV-029 a decisao do lote foi gravada (gemeo)',
  (select estado = 'aprovada' and aprovador_id = '00000000-0000-0000-0000-0000000000d1'
     from public.aprovacoes where id = current_setting('teste.apr_demo')::bigint));
-- Instalação dedicada: papéis valem por inteiro.
update public.instalacao set demo_dedicada = true;
insert into storage.objects (bucket_id, name) values ('marca', 'instalacao/logo-apresentacao.png');
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.ok('x029s REV-029 na instalacao dedicada o administrador do lote exerce o papel (gemeo)',
  (select count(*) from public.resumo_registros_sensiveis()) > 0
  and teste.exec($q$delete from storage.objects where bucket_id = 'marca' and name = 'instalacao/logo-apresentacao.png'$q$) = 1);
reset role;
update public.instalacao set demo_dedicada = false;
-- Catálogo: toda tabela de public com escrita para authenticated tem a
-- restritiva do lote para todos os comandos (salvo as duas justificadas), e o
-- Storage tem restritiva de insert, update e delete.
select teste.ok('x029t REV-029 catalogo: escrita para authenticated sempre com restritiva do lote',
  not exists (
    select 1 from pg_policies p
     where p.schemaname = 'public' and p.permissive = 'PERMISSIVE' and p.cmd <> 'SELECT'
       and 'authenticated' = any (p.roles)
       and p.tablename not in ('itens_carrinho', 'perfis')
       and not exists (select 1 from pg_policies r
                        where r.schemaname = 'public' and r.tablename = p.tablename
                          and r.permissive = 'RESTRICTIVE' and r.cmd = 'ALL'
                          and r.qual like '%perfil_demo_isolado%' and r.with_check like '%perfil_demo_isolado%')),
  (select string_agg(distinct p.tablename, ',') from pg_policies p
    where p.schemaname = 'public' and p.permissive = 'PERMISSIVE' and p.cmd <> 'SELECT' and 'authenticated' = any (p.roles)));
select teste.ok('x029u REV-029 catalogo: Storage com restritiva do lote em insert, update e delete',
  (select count(distinct cmd) from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and permissive = 'RESTRICTIVE'
      and cmd in ('INSERT', 'UPDATE', 'DELETE')
      and coalesce(qual, with_check) like '%perfil_demo_isolado%') = 3);

-- REV-014: serviços com dono real
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.ok('x014m REV-014 perfil do lote nao le servico com dono real (S014i)',
  (select count(*) from public.servicos where dono_id is not null) = 0);
select teste.ok('x014n REV-014 le servico sem dono (gemeo)',
  (select count(*) from public.servicos where nome = 'Rede corporativa') = 1);
reset role;
select teste.como(:'carlos'); set role authenticated;
select teste.ok('x014o REV-014 pessoa real le o servico com dono (gemeo)',
  (select count(*) from public.servicos where nome = 'ERP Financeiro' and dono_id is not null) = 1);
reset role;
-- Catálogo: tabela com leitura para authenticated e sem restritiva do lote
-- não pode ter coluna de pessoa (uuid ou FK para perfis), salvo as que herdam
-- por subconsulta.
select teste.ok('x014p REV-014 catalogo: excecao sem filtro do lote nao tem coluna de pessoa',
  not exists (
    select 1 from pg_policies p
      join pg_class c on c.relname = p.tablename and c.relnamespace = 'public'::regnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where p.schemaname = 'public' and p.permissive = 'PERMISSIVE' and p.cmd in ('SELECT', 'ALL')
       and 'authenticated' = any (p.roles)
       and p.tablename not in ('itens_carrinho', 'versoes_formulario')
       and not exists (select 1 from pg_policies r where r.schemaname = 'public' and r.tablename = p.tablename
                         and r.permissive = 'RESTRICTIVE' and r.qual like '%perfil_demo_isolado%')
       and (a.atttypid = 'uuid'::regtype
            or exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'f'
                         and k.confrelid = 'public.perfis'::regclass and a.attnum = any (k.conkey)))),
  (select string_agg(distinct p.tablename || '.' || a.attname, ',') from pg_policies p
      join pg_class c on c.relname = p.tablename and c.relnamespace = 'public'::regnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.atttypid = 'uuid'::regtype
     where p.schemaname = 'public' and p.permissive = 'PERMISSIVE' and 'authenticated' = any (p.roles)
       and p.tablename not in ('itens_carrinho', 'versoes_formulario')
       and not exists (select 1 from pg_policies r where r.schemaname = 'public' and r.tablename = p.tablename
                         and r.permissive = 'RESTRICTIVE' and r.qual like '%perfil_demo_isolado%')));

-- REV-028: desvios baratos
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values
 (10, :'igor', 'Senha do roteador "Rt-0099xx" anotada aqui'),
 (10, :'igor', 'Linha um da senha secreta' || chr(10) || 'linha dois do procedimento'),
 (10, :'igor', 'Cofre da sala: abrir amanhã às 7h');
insert into public.webhooks_saida (nome, url, segredo_cifrado, segredo_nonce, eventos)
values ('x028', 'https://ex.com/h', '\x00', '\x000000000000000000000000', '{nota_publica.criada}');
select set_config('teste.wh', (select max(id)::text from public.webhooks_saida), false);
select teste.ok('x028a REV-028 webhook com aspas na nota bloqueado',
  teste.bloqueio(format($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values (%s, 'nota_publica.criada', 10, %L::jsonb)$q$,
    current_setting('teste.wh'), jsonb_build_object('nota', 'Senha do roteador "Rt-0099xx" anotada aqui')::text)) = 'bloqueada_nota_privada');
select teste.ok('x028b REV-028 webhook com quebra de linha na nota bloqueado',
  teste.bloqueio(format($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values (%s, 'nota_publica.criada', 10, %L::jsonb)$q$,
    current_setting('teste.wh'), jsonb_build_object('dados', jsonb_build_object('texto', 'Linha um da senha secreta' || chr(10) || 'linha dois do procedimento'))::text)) = 'bloqueada_nota_privada');
select teste.ok('x028c REV-028 entidade nomeada bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, '<p>Cofre da sala: abrir amanh&atilde; &agrave;s 7h</p>')$q$) = 'bloqueada_nota_privada');
select teste.ok('x028d REV-028 entidade numerica decimal bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Cofre da sala: abrir amanh&#227; &#224;s 7h')$q$) = 'bloqueada_nota_privada');
select teste.ok('x028e REV-028 entidade numerica hexadecimal bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Cofre da sala: abrir amanh&#xE3; &#xe0;s 7h')$q$) = 'bloqueada_nota_privada');
select teste.ok('x028f REV-028 espaco nao separavel U+00A0 bloqueado',
  teste.bloqueio(format($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, %L)$q$,
    'Senha do' || chr(160) || 'roteador "Rt-0099xx" anotada aqui')) = 'bloqueada_nota_privada');
select teste.ok('x028g REV-028 espaco estreito U+202F bloqueado',
  teste.bloqueio(format($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, %L)$q$,
    'Cofre da sala:' || chr(8239) || 'abrir amanhã às 7h')) = 'bloqueada_nota_privada');
select teste.ok('x028h REV-028 entidades invalidas nao derrubam mensagem legitima (controle)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Tudo certo &#0; &#99999999; &#xD800; &#x110000; &bogus; ate amanh&atilde;')$q$) = 'pendente');
select teste.ok('x028i REV-028 webhook legitimo passa (controle)',
  teste.bloqueio(format($q$insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga) values (%s, 'nota_publica.criada', 10, '{"nota": "Chamado em andamento, \"aguardando\" fornecedor"}'::jsonb)$q$, current_setting('teste.wh'))) = 'pendente');

-- RN-530: portal com público restrito nunca é público
select teste.erro('x005e RN-530 portal com publico restrito nao vira publico',
  $q$update public.portais set publico = true where slug = 'rh-gestores'$q$, '23514');
reset role;
update public.portais set publico = false where slug = 'rh-gestores';
select teste.erro('x005f RN-530 portal publico nao ganha publico restrito',
  $q$insert into public.publico_portal (portal_id, grupo_id) select id, 1 from public.portais where publico limit 1$q$, '23514');
delete from public.publico_portal pp using public.portais p where p.id = pp.portal_id and p.publico;
select teste.ok('x005g RN-530 portal publico sem publico restrito segue editavel (gemeo)',
  teste.exec($q$update public.portais set publico = true where publico$q$) >= 1
  and teste.exec($q$update public.portais set publico = false where slug = 'rh-gestores'$q$) = 1);

-- =====================================================================
-- 19. Quarta rodada da revisão (seção 12 do relatório): REV-030, resto do
--     REV-028 e REV-031
-- =====================================================================
reset role;
select set_config('request.jwt.claims', '', false);

-- REV-030: caminho de anexo só tarefas/<id do registro>/<nome>
select teste.erro('y030a REV-030 caminho com segmento .. recusado',
  $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (10, 'publica', 'tarefas/10/../7/travessia.png', 'travessia.png', 'image/png', 10)$q$, '23514');
select teste.erro('y030b REV-030 barra dupla recusada',
  $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (10, 'publica', 'tarefas/10//x.png', 'x.png', 'image/png', 10)$q$, '23514');
select teste.erro('y030c REV-030 barra inicial recusada',
  $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (10, 'publica', '/tarefas/10/x.png', 'x.png', 'image/png', 10)$q$, '23514');
select teste.erro('y030d REV-030 terceiro nivel de pasta recusado',
  $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (10, 'publica', 'tarefas/10/sub/x.png', 'x.png', 'image/png', 10)$q$, '23514');
select teste.erro('y030e REV-030 pasta de outro registro recusada',
  $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (10, 'publica', 'tarefas/7/x.png', 'x.png', 'image/png', 10)$q$, '23514');
select teste.erro('y030f REV-030 id com zero a esquerda recusado',
  $q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (10, 'publica', 'tarefas/010/x.png', 'x.png', 'image/png', 10)$q$, '23514');
select teste.ok('y030g REV-030 caminho gerado pelo servidor aceito (gemeo)',
  teste.exec($q$insert into public.anexos (tarefa_id, visibilidade, caminho, nome_original, mime, tamanho) values (10, 'publica', 'tarefas/10/3f2a9c1e-7b4d.png', 'foto.png', 'image/png', 10)$q$) = 1);
select set_config('teste.inc_demo', (select id::text from public.tarefas where titulo = 'INC de demonstração'), false);
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.erro('y030h REV-030 perfil do lote nao grava objeto com .. a partir de registro do lote',
  format($q$insert into storage.objects (bucket_id, name) values ('anexos', 'tarefas/%s/../7/travessia.png')$q$, current_setting('teste.inc_demo')));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('y030i REV-030 politicas de Storage de anexos e marca exigem o formato do caminho',
  (select count(*) from pg_policies where schemaname = 'storage'
     and policyname in ('storage_anexos_insert', 'storage_demo_isolado_insert', 'storage_demo_isolado_update',
                        'storage_demo_isolado_delete', 'storage_marca_insert', 'storage_marca_update')
     and coalesce(with_check, qual) like '%[A-Za-z0-9._-]{0,200}%') = 6);
select teste.como(:'rafael', 'aal2'); set role authenticated;
select teste.erro('y030j REV-030 marca com .. recusada',
  $q$insert into storage.objects (bucket_id, name) values ('marca', 'portais/1/../../x.png')$q$);
select teste.erro('y030k REV-030 marca com barra dupla recusada',
  $q$insert into storage.objects (bucket_id, name) values ('marca', 'instalacao//logo2.png')$q$);
select teste.erro('y030l REV-030 marca com barra inicial recusada',
  $q$insert into storage.objects (bucket_id, name) values ('marca', '/instalacao/logo3.png')$q$);
select teste.ok('y030m REV-030 marca em portais/<id>/<nome> aceita (gemeo)',
  teste.exec($q$insert into storage.objects (bucket_id, name) values ('marca', 'portais/1/capa-nova.png')$q$) = 1);
reset role;
select set_config('request.jwt.claims', '', false);

-- Resto do REV-028: zeros à esquerda e referência sem ponto e vírgula
select teste.ok('y028a REV-028 entidade decimal com zeros a esquerda bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Senha do rotead&#00000111;r "Rt-0099xx" anotada aqui')$q$) = 'bloqueada_nota_privada');
select teste.ok('y028b REV-028 entidade hexadecimal com zeros a esquerda bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Senha do rotead&#x000006F;r "Rt-0099xx" anotada aqui')$q$) = 'bloqueada_nota_privada');
select teste.ok('y028c REV-028 entidade decimal sem ponto e virgula bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Senha do rotead&#111r "Rt-0099xx" anotada aqui')$q$) = 'bloqueada_nota_privada');
select teste.ok('y028d REV-028 entidade hexadecimal sem ponto e virgula bloqueada',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Senha do rotead&#x6Fr "Rt-0099xx" anotada aqui')$q$) = 'bloqueada_nota_privada');
select teste.ok('y028f REV-028 decodificador direto: zeros a esquerda e sem ponto e virgula',
  privado.normalizar_texto_saida('rotead&#00000111;r &#x000006F; &#111r &#X6fk') = 'roteador o or ok');
select teste.ok('y028e REV-028 referencias longas ou so de zeros nao derrubam mensagem legitima (controle)',
  teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Pedido &#0000000000000000000000065 e &#x0000000000041 e &#9999999999999999999999 e &#x e &#000; ok')$q$) = 'pendente');

-- REV-031: bloqueio sem desfazer a ação, sem nova tentativa, com alerta
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'coord.y031@ex.com');
insert into public.perfis (id, nome, email) values ('00000000-0000-0000-0000-0000000000c3', 'Coordenadora Y031', 'coord.y031@ex.com');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select grupo_atribuido_id, '00000000-0000-0000-0000-0000000000c3', true from public.tarefas where id = 10;
select set_config('teste.notif_max', (select coalesce(max(id), 0)::text from public.notificacoes_app), false);
begin;
insert into public.notas_publicas (tarefa_id, autor_id, corpo) values (10, :'igor', 'Y031 resolvido: roteador trocado');
-- Bloco com tratamento de erro: no esquema anterior o insert é recusado e o
-- teste registra a falha em vez de abortar a bateria.
do $d$
declare v bigint;
begin
  insert into public.fila_envios (canal, destino, tarefa_id, assunto, corpo)
  values ('email', 'm@ex.com', 10, 'Y031 resolvido', 'Resolvido. Senha do roteador "Rt-0099xx" anotada aqui')
  returning id into v;
  perform set_config('teste.y031', v::text, false);
exception when others then
  perform set_config('teste.y031', '0', false);
end $d$;
commit;
select teste.ok('y031a REV-031 bloqueio nao desfaz a acao: nota publica e linha da fila gravadas',
  (select count(*) from public.notas_publicas where corpo = 'Y031 resolvido: roteador trocado') = 1
  and (select estado = 'bloqueada_nota_privada' from public.fila_envios where id = current_setting('teste.y031')::bigint));
select teste.ok('y031b REV-031 motivo cita a nota pelo id e o conteudo nao fica copiado',
  (select to_jsonb(f) ->> 'motivo_bloqueio' like 'conteúdo continha texto da nota privada % (registro 10)'
          and to_jsonb(f) ->> 'motivo_bloqueio' not like '%Rt-0099xx%' and corpo not like '%Rt-0099xx%' and assunto is null
     from public.fila_envios f where id = current_setting('teste.y031')::bigint));
update public.fila_envios set estado = 'pendente', tentativas = 0, corpo = 'Senha do roteador "Rt-0099xx" anotada aqui'
 where id = current_setting('teste.y031')::bigint;
select teste.ok('y031c REV-031 linha bloqueada nao volta para a fila nem troca o conteudo',
  (select estado = 'bloqueada_nota_privada' and corpo not like '%Rt-0099xx%'
     from public.fila_envios f where id = current_setting('teste.y031')::bigint));
select teste.ok('y031d REV-031 coordenador do grupo alertado no app',
  (select count(*) from public.notificacoes_app
    where id > current_setting('teste.notif_max')::bigint and tarefa_id = 10
      and destinatario_id = '00000000-0000-0000-0000-0000000000c3' and titulo like 'Saída bloqueada em %') = 1);
select teste.ok('y031e REV-031 alerta so para coordenadores ativos do grupo e sem o texto da nota',
  (select count(*) from public.notificacoes_app n
    where n.id > current_setting('teste.notif_max')::bigint
      and (n.texto like '%Rt-0099xx%'
           or not exists (select 1 from public.membros_grupo m join public.tarefas t on t.grupo_atribuido_id = m.grupo_id
                           where t.id = 10 and m.usuario_id = n.destinatario_id and m.eh_coordenador))) = 0);
do $d$
declare v bigint;
begin
  insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga)
  values (current_setting('teste.wh')::bigint, 'nota_publica.criada', 10,
          jsonb_build_object('nota', 'Senha do roteador "Rt-0099xx" anotada aqui'))
  returning id into v;
  perform set_config('teste.y031w', v::text, false);
exception when others then
  perform set_config('teste.y031w', '0', false);
end $d$;
select teste.ok('y031f REV-031 webhook bloqueado com carga retida e motivo',
  (select estado = 'bloqueada_nota_privada' and carga ->> 'retido' = 'true' and to_jsonb(e) ->> 'motivo_bloqueio' is not null
     from public.entregas_webhook e where id = current_setting('teste.y031w')::bigint));
update public.fila_envios set estado = 'descartado' where id = current_setting('teste.y031')::bigint;
select teste.ok('y031g REV-031 painel tecnico pode descartar a linha bloqueada',
  (select estado = 'descartado' and to_jsonb(f) ->> 'motivo_bloqueio' is not null from public.fila_envios f where id = current_setting('teste.y031')::bigint));
select teste.ok('y031h REV-031 estado e coluna de motivo no esquema',
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name in ('fila_envios', 'entregas_webhook') and column_name = 'motivo_bloqueio') = 2);
-- Desfaz a coordenadora de teste: os ataques da revisora rodam depois e
-- contam com os coordenadores originais (por exemplo, R002g).
delete from public.membros_grupo where usuario_id = '00000000-0000-0000-0000-0000000000c3';
-- Troca só de estado não reescreve linha já gravada (o despachante marca
-- enviado depois que uma nota privada com o mesmo texto foi escrita).
do $d$
declare v bigint;
begin
  insert into public.fila_envios (canal, destino, tarefa_id, corpo)
  values ('email', 'm@ex.com', 10, 'Aviso Y031 legitimo enviado antes da nota') returning id into v;
  perform set_config('teste.y031i', v::text, false);
exception when others then
  perform set_config('teste.y031i', '0', false);
end $d$;
insert into public.notas_privadas (tarefa_id, autor_id, corpo) values (10, :'igor', 'Aviso Y031 legitimo enviado antes da nota');
update public.fila_envios set estado = 'enviado', enviado_em = now() where id = current_setting('teste.y031i')::bigint;
select teste.ok('y031i REV-031 troca so de estado nao bloqueia linha ja gravada',
  (select estado = 'enviado' and corpo = 'Aviso Y031 legitimo enviado antes da nota'
     from public.fila_envios where id = current_setting('teste.y031i')::bigint));
-- Sem coordenador ativo: avisa os administradores reais, nunca o do lote.
create temp table y031_coord as
  select m.grupo_id, m.usuario_id from public.membros_grupo m join public.tarefas t on t.grupo_atribuido_id = m.grupo_id
   where t.id = 10 and m.eh_coordenador;
update public.membros_grupo m set eh_coordenador = false from y031_coord c where c.grupo_id = m.grupo_id and c.usuario_id = m.usuario_id;
select set_config('teste.notif_max', (select coalesce(max(id), 0)::text from public.notificacoes_app), false);
select teste.bloqueio($q$insert into public.fila_envios (canal, destino, tarefa_id, corpo) values ('email', 'm@ex.com', 10, 'Y031j Senha do roteador "Rt-0099xx" anotada aqui')$q$);
select teste.ok('y031j REV-031 sem coordenador, alerta aos administradores reais e nao ao do lote',
  exists (select 1 from public.notificacoes_app where id > current_setting('teste.notif_max')::bigint and destinatario_id = :'rafael')
  and not exists (select 1 from public.notificacoes_app n join public.perfis p on p.id = n.destinatario_id
                   where n.id > current_setting('teste.notif_max')::bigint and p.lote_demo_id is not null));
update public.membros_grupo m set eh_coordenador = true from y031_coord c where c.grupo_id = m.grupo_id and c.usuario_id = m.usuario_id;
drop table y031_coord;


-- RN-717 (P-049): quadro do grupo. Grupo 5 (Redes) com Lucas coordenador e
-- Rita membro comum; Nina coordena o grupo 6; o admin do lote (d1) é posto
-- por engano como coordenador do grupo real 5 e coordena um grupo do lote.
reset role;
select set_config('request.jwt.claims', '', false);
update public.instalacao set demo_dedicada = false;
update public.membros_grupo set eh_coordenador = true where (grupo_id, usuario_id) in ((5, :'lucas'), (6, :'nina'));
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values (5, :'rita', false), (5, '00000000-0000-0000-0000-0000000000d1', true);
insert into public.grupos (nome, lote_demo_id) values ('Equipe Demo Z717', '00000000-0000-0000-0000-0000000000d0');
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador)
select id, '00000000-0000-0000-0000-0000000000d1', true from public.grupos where nome = 'Equipe Demo Z717';
select set_config('teste.g_demo', (select id::text from public.grupos where nome = 'Equipe Demo Z717'), false);
select teste.como(:'lucas', 'aal2'); set role authenticated;
select teste.ok('z717a RN-717 coordenador grava raia padrao e WIP do proprio grupo',
  teste.exec($q$insert into public.configuracoes_kanban_grupo (grupo_id, raia_padrao) values (5, 'responsavel')$q$) = 1
  and teste.exec($q$insert into public.limites_wip (grupo_id, tipo, estado, limite) values (5, 'incidente', 'em_atendimento', 4)$q$) = 1);
select teste.ok('z717b RN-717 coordenador muda as colunas exibidas',
  teste.exec($q$update public.configuracoes_kanban_grupo set colunas_exibidas = array['novo_ou_aberto', 'em_atendimento', 'pendente'] where grupo_id = 5$q$) = 1);
select teste.erro('z717c RN-717 coluna fora da lista recusada',
  $q$update public.configuracoes_kanban_grupo set colunas_exibidas = array['qualquer'] where grupo_id = 5$q$, '23514');
reset role;
select teste.como(:'rita', 'aal2'); set role authenticated;
select teste.ok('z717d RN-717 membro comum le a configuracao e o WIP do grupo',
  (select count(*) from public.configuracoes_kanban_grupo where grupo_id = 5) = 1
  and (select count(*) from public.limites_wip where grupo_id = 5) = 1);
select teste.ok('z717e RN-717 membro comum nao muda a configuracao',
  teste.exec($q$update public.configuracoes_kanban_grupo set raia_padrao = 'tipo' where grupo_id = 5$q$) <= 0
  and teste.exec($q$delete from public.limites_wip where grupo_id = 5$q$) <= 0);
select teste.erro('z717f RN-717 membro comum nao cria WIP',
  $q$insert into public.limites_wip (grupo_id, tipo, estado, limite) values (5, 'incidente', 'em_espera', 3)$q$);
reset role;
select teste.como(:'nina', 'aal2'); set role authenticated;
select teste.erro('z717g RN-717 coordenador de outro grupo nao cria WIP no grupo 5',
  $q$insert into public.limites_wip (grupo_id, tipo, estado, limite) values (5, 'incidente', 'novo', 2)$q$);
select teste.ok('z717h RN-717 coordenador de outro grupo nao le nem muda o quadro do grupo 5',
  (select count(*) from public.configuracoes_kanban_grupo where grupo_id = 5) = 0
  and teste.exec($q$update public.configuracoes_kanban_grupo set raia_padrao = 'grupo' where grupo_id = 5$q$) <= 0);
select teste.ok('z717i RN-717 coordenador do grupo 6 grava o proprio quadro (gemeo)',
  teste.exec($q$insert into public.configuracoes_kanban_grupo (grupo_id, raia_padrao) values (6, 'prioridade')$q$) = 1);
reset role;
select teste.como(:'mariana'); set role authenticated;
select teste.ok('z717j RN-717 solicitante nao le o quadro de grupo',
  (select count(*) from public.configuracoes_kanban_grupo) = 0 and (select count(*) from public.limites_wip) = 0);
reset role;
select teste.como(:'rafael', 'aal2'); set role authenticated;
select teste.ok('z717k RN-717 administrador ajusta o WIP de qualquer grupo (visao global)',
  teste.exec($q$update public.limites_wip set limite = 5 where grupo_id = 5 and estado = 'em_atendimento'$q$) = 1);
reset role;
select teste.como('00000000-0000-0000-0000-0000000000d1', 'aal2'); set role authenticated;
select teste.erro('z717l RN-717 perfil do lote coordenador por engano de grupo real nao cria WIP',
  $q$insert into public.limites_wip (grupo_id, tipo, estado, limite) values (5, 'incidente', 'em_espera', 9)$q$);
select teste.ok('z717m RN-717 perfil do lote nao le nem muda o quadro do grupo real',
  (select count(*) from public.configuracoes_kanban_grupo where grupo_id = 5) = 0
  and teste.exec($q$update public.configuracoes_kanban_grupo set raia_padrao = 'grupo' where grupo_id = 5$q$) <= 0);
select teste.ok('z717n RN-717 perfil do lote grava o quadro do grupo do lote (gemeo)',
  teste.exec(format($q$insert into public.configuracoes_kanban_grupo (grupo_id, raia_padrao) values (%s, 'tipo')$q$, current_setting('teste.g_demo'))) = 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('z717o RN-717 quadro do grupo 5 intacto e mudancas na auditoria',
  (select raia_padrao = 'responsavel' and colunas_exibidas = array['novo_ou_aberto', 'em_atendimento', 'pendente']
     from public.configuracoes_kanban_grupo where grupo_id = 5)
  and (select limite from public.limites_wip where grupo_id = 5 and estado = 'em_atendimento') = 5
  and (select count(*) from public.limites_wip where grupo_id = 5) = 1
  and (select count(*) from public.auditoria where tabela = 'configuracoes_kanban_grupo' and ator_id = :'lucas') >= 2
  and (select count(*) from public.auditoria where tabela = 'limites_wip' and ator_id = :'rafael') = 1);
-- Desfaz: os ataques rodam depois e contam com os grupos originais.
delete from public.configuracoes_kanban_grupo;
delete from public.limites_wip;
delete from public.membros_grupo where (grupo_id, usuario_id) in ((5, :'rita'), (5, '00000000-0000-0000-0000-0000000000d1'));
delete from public.membros_grupo where grupo_id = current_setting('teste.g_demo')::bigint;
update public.membros_grupo set eh_coordenador = false where (grupo_id, usuario_id) in ((5, :'lucas'), (6, :'nina'));

-- =====================================================================
-- Resultado
-- =====================================================================
select 'FALHOU: ' || nome || ' | ' || coalesce(obs, '') from teste.r where not ok order by n;
select 'TOTAL=' || count(*) || ' PASSOU=' || count(*) filter (where ok) || ' FALHOU=' || count(*) filter (where not ok) from teste.r;
