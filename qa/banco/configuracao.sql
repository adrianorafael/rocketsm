-- =====================================================================
-- Spec 0013: configuração da instalação e do processo no servidor (CFG01
-- em diante). Parâmetros e fuso, matriz de prioridade com versões,
-- rótulos, motivos e códigos, categorias e serviços, checklist de go-live
-- e o canal do Teams por grupo. Migrações 20261213100000 a 20261213100400.
-- Roda por último, só no modo de migrações e só se as migrações existem:
-- a conclusão do go-live muda a instalação para sempre. Recebe
-- tests/fixtures/configuracao-casos.json (configuracao_casos), o mesmo
-- arquivo do Vitest. Fixtures próprias, com o prefixo cf000000 nos UUIDs.
--
-- Prova 15 (provar-regressao.sh, CT-W07) espera que, sem a migração
-- 20261213100200 (o valor do parâmetro sem guarda), falhem daqui só as
-- CFG03. Cada ataque da CFG03 desfaz o próprio efeito se passar (MUD13).
-- Prova 16 espera que, sem a migração 20261213100400 (o checklist volta a
-- confiar no parâmetro de quem chama), falhem daqui só CFG12a, CFG12b e
-- CFG12e.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'cf000000-0000-0000-0000-000000000001'
\set adm2   'cf000000-0000-0000-0000-000000000002'
\set aud    'cf000000-0000-0000-0000-000000000003'
\set ag     'cf000000-0000-0000-0000-000000000004'
\set dono   'cf000000-0000-0000-0000-000000000005'
\set saiu   'cf000000-0000-0000-0000-000000000006'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('cfg.casos', :'configuracao_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- CFG01: paridade com a porta TypeScript (CT-W02)
-- ---------------------------------------------------------------------
select teste.ok('CFG01.p' || n || ' parâmetro: ' || (c ->> 'nome'),
  privado.parametro_invalido(c ->> 'chave', c -> 'valor') is not distinct from (c ->> 'motivo'))
  from jsonb_array_elements(current_setting('cfg.casos')::jsonb -> 'parametros') with ordinality x (c, n);
select teste.ok('CFG01.m' || n || ' matriz: ' || (c ->> 'nome'),
  privado.matriz_prioridade_valida(c -> 'celulas') = (c ->> 'valida')::boolean)
  from jsonb_array_elements(current_setting('cfg.casos')::jsonb -> 'matriz') with ordinality x (c, n);
select teste.ok('CFG01.h' || n || ' hierarquia: ' || (c ->> 'nome'),
  privado.hierarquia_de_categoria_valida((c ->> 'nivelDoPai')::integer, (c ->> 'alturaAbaixo')::integer,
    (c ->> 'paiMesmoTipo')::boolean, (c ->> 'paiAtivo')::boolean, (c ->> 'criaCiclo')::boolean)
  is not distinct from (c ->> 'motivo'))
  from jsonb_array_elements(current_setting('cfg.casos')::jsonb -> 'hierarquia') with ordinality x (c, n);
select teste.ok('CFG01.c' || n || ' checklist: ' || (c ->> 'nome'),
  (select jsonb_agg(i -> 'ok') from jsonb_array_elements(privado.avaliar_go_live(c -> 'fatos') -> 'itens') i) = c -> 'ok'
  and (privado.avaliar_go_live(c -> 'fatos') -> 'concluivel') = c -> 'concluivel')
  from jsonb_array_elements(current_setting('cfg.casos')::jsonb -> 'checklist') with ordinality x (c, n);

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupos
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'cfg' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'adm2', :'aud', :'ag', :'dono', :'saiu']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa CFG ' || right(u, 2), 'cfg' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'adm2', :'aud', :'ag', :'dono', :'saiu']) u;
update public.perfis set ativo = false where id = :'saiu';
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'adm2', 'administrador'), (:'aud', 'auditor'), (:'ag', 'agente');
insert into public.grupos (nome) values ('Suporte CFG');
insert into public.grupos (nome, finalidade) values ('Aprova CFG', 'aprovacao');
insert into public.grupos (nome, ativo) values ('Inativo CFG', false);
insert into public.grupos (nome) values ('Teams CFG');
select set_config('cfg.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('sup', 'Suporte CFG'), ('apr', 'Aprova CFG'), ('ina', 'Inativo CFG'), ('tms', 'Teams CFG')) x (k, n);
select set_config('cfg.v_par', (select atualizado_em::text from public.parametros where chave = 'incidente_dias_confirmacao'), false);
select set_config('cfg.v_pag', (select atualizado_em::text from public.parametros where chave = 'itens_por_pagina'), false);
select set_config('cfg.v_tip', (select atualizado_em::text from public.parametros where chave = 'anexo_tipos_permitidos'), false);

-- ---------------------------------------------------------------------
-- CFG02: quem lê, quem grava e por onde (RF-W17, RF-W18)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag', 'aal2');
select teste.erro('CFG02a agente não grava parâmetro',
  format($q$select public.salvar_parametro('incidente_dias_confirmacao', '5', %L)$q$, current_setting('cfg.v_par')), '42501');
select teste.erro('CFG02b agente não lê o checklist', $q$select public.ler_checklist_go_live(false)$q$, '42501');
select teste.como(:'aud', 'aal2');
select teste.erro('CFG02c auditor não lê nem grava a configuração', $q$select public.ler_parametros()$q$, '42501');
select teste.erro('CFG02d auditor não troca a matriz',
  $q$select public.definir_matriz_prioridade('[]', 'x')$q$, '42501');
select set_config('request.jwt.claims', '', false);
select teste.erro('CFG02e sem sessão não grava', $q$select public.confirmar_item_go_live('backup_agendado', true, null)$q$, '42501');
select teste.como(:'adm', 'aal2');
select teste.erro('CFG02f escrita direta em parâmetros recusada pelos privilégios',
  $q$update public.parametros set valor = '5' where chave = 'incidente_dias_confirmacao'$q$, '42501');
select teste.erro('CFG02g escrita direta na matriz recusada',
  $q$update public.matriz_prioridade set prioridade = 'P1'$q$, '42501');
select teste.erro('CFG02h escrita direta nas versões da matriz recusada',
  $q$insert into public.versoes_matriz_prioridade (celulas) select celulas from public.versoes_matriz_prioridade limit 1$q$, '42501');
select teste.erro('CFG02i escrita direta nas confirmações do go-live recusada',
  $q$insert into public.confirmacoes_go_live (item) values ('backup_agendado')$q$, '42501');
select teste.erro('CFG02j escrita direta no canal do grupo recusada',
  format($q$update public.grupos set canal_teams_url_final = 'abcd' where id = %s$q$, current_setting('cfg.g_tms')), '42501');
select teste.erro('CFG02k escrita direta em categorias recusada',
  $q$insert into public.categorias_registro (tipo, nome) values ('incidente', 'Direto CFG')$q$, '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['administrador'];
set role authenticated;
select teste.como(:'adm', 'aal1');
select teste.erro('CFG02l administrador em aal1 com MFA exigido não grava',
  $q$select public.salvar_fuso_padrao('America/Manaus', now())$q$, '42501');
select teste.erro('CFG02m nem lê', $q$select public.ler_matriz_prioridade()$q$, '42501');
reset role;
set role anon;
select teste.erro('CFG02n anônimo não executa as RPCs', $q$select public.ler_parametros()$q$, '42501');
reset role;
select teste.ok('CFG02o a sessão não lê a URL cifrada, os quatro últimos caracteres nem a conclusão do go-live',
  not has_column_privilege('authenticated', 'public.grupos', 'canal_teams_url_cifrada', 'select')
  and not has_column_privilege('authenticated', 'public.grupos', 'canal_teams_url_final', 'select')
  and not has_column_privilege('authenticated', 'public.instalacao', 'go_live_concluido_em', 'select')
  and not has_column_privilege('anon', 'public.instalacao', 'go_live_concluido_em', 'select'));
select teste.ok('CFG02p tabelas novas com RLS e as restritivas _mfa e _demo_isolado',
  (select count(*) from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relname in ('versoes_matriz_prioridade', 'confirmacoes_go_live') and c.relrowsecurity) = 2
  and (select count(*) from pg_policies
        where schemaname = 'public' and tablename in ('versoes_matriz_prioridade', 'confirmacoes_go_live')
          and permissive = 'RESTRICTIVE' and (policyname like '%\_mfa' or policyname like '%\_demo\_isolado')) = 4);

-- ---------------------------------------------------------------------
-- CFG03: valor do parâmetro guardado pelo banco, também para o dono
-- (RF-W01; Prova 15). Se o ataque passar, o efeito é desfeito.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('CFG03a prazo de confirmação fora da RN-170 recusado pela RPC',
  format($q$do $x$ begin perform public.salvar_parametro('incidente_dias_confirmacao', '11', %L);
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('cfg.v_par')), '23514');
select teste.erro('CFG03b tipo de conteúdo ativo recusado pela RPC',
  format($q$do $x$ begin perform public.salvar_parametro('anexo_tipos_permitidos', '["application/pdf", "image/svg+xml"]', %L);
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('cfg.v_tip')), '23514');
select teste.erro('CFG03c texto no lugar do número recusado pela RPC',
  format($q$do $x$ begin perform public.salvar_parametro('itens_por_pagina', '"25"', %L);
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('cfg.v_pag')), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.erro('CFG03d nem o dono do banco grava fora da faixa',
  $q$do $x$ begin update public.parametros set valor = '0' where chave = 'itens_por_pagina';
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('CFG03e nem cria chave sem regra',
  $q$do $x$ begin insert into public.parametros (chave, valor) values ('chave_sem_regra_cfg', '1');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('CFG03f nem renomeia a chave',
  $q$do $x$ begin update public.parametros set chave = 'itens_na_pagina' where chave = 'itens_por_pagina';
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');

-- ---------------------------------------------------------------------
-- CFG04: parâmetros e fuso (RF-W01, RF-W02, RF-W11)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.r', public.salvar_parametro('incidente_dias_confirmacao', '5', current_setting('cfg.v_par')::timestamptz)::text, false);
select teste.ok('CFG04a administrador grava o prazo dentro da faixa',
  (current_setting('cfg.r')::jsonb ->> 'valor') = '5'
  and (current_setting('cfg.r')::jsonb ->> 'atualizado_em') is distinct from current_setting('cfg.v_par'));
select teste.erro('CFG04b versão antiga recusada',
  format($q$select public.salvar_parametro('incidente_dias_confirmacao', '4', %L)$q$, current_setting('cfg.v_par')), '40001');
select teste.erro('CFG04c chave desconhecida é 404',
  $q$select public.salvar_parametro('nao_existe_cfg', '4', now())$q$, 'P0002');
select set_config('cfg.r', public.salvar_parametro('anexo_tipos_permitidos', '["application/pdf", "image/png"]',
  current_setting('cfg.v_tip')::timestamptz)::text, false);
select teste.ok('CFG04d lista de tipos sem conteúdo ativo gravada',
  (current_setting('cfg.r')::jsonb -> 'valor') = '["application/pdf", "image/png"]'::jsonb);
select set_config('cfg.lido', public.ler_parametros()::text, false);
select teste.ok('CFG04e leitura com as chaves, o fuso, o idioma e a versão',
  jsonb_array_length(current_setting('cfg.lido')::jsonb -> 'parametros') >= 6
  and (current_setting('cfg.lido')::jsonb ->> 'idioma') = 'pt-BR'
  and (current_setting('cfg.lido')::jsonb ->> 'atualizado_em') is not null);
select set_config('cfg.v_ins', current_setting('cfg.lido')::jsonb ->> 'atualizado_em', false);
select teste.erro('CFG04f fuso fora da lista recusado',
  format($q$select public.salvar_fuso_padrao('America/Atlantida', %L)$q$, current_setting('cfg.v_ins')), '22023');
select teste.ok('CFG04g fuso da lista gravado',
  (public.salvar_fuso_padrao('America/Manaus', current_setting('cfg.v_ins')::timestamptz) ->> 'fuso') = 'America/Manaus');
reset role;
select teste.ok('CFG04h trilha do parâmetro com quem mudou',
  exists (select 1 from public.auditoria where tabela = 'parametros' and ator_id = :'adm'));

-- ---------------------------------------------------------------------
-- CFG05: matriz de prioridade com trava e versões (RF-W03, RF-W12)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.m', public.ler_matriz_prioridade()::text, false);
select set_config('cfg.v0', (select count(*)::text from jsonb_array_elements(current_setting('cfg.m')::jsonb -> 'versoes')), false);
select teste.ok('CFG05a leitura com nove células, hash e a versão de fábrica',
  jsonb_array_length(current_setting('cfg.m')::jsonb -> 'celulas') = 9
  and (current_setting('cfg.m')::jsonb ->> 'hash') ~ '^[0-9a-f]{32}$'
  and current_setting('cfg.v0')::integer >= 1);
select teste.erro('CFG05b matriz incompleta recusada',
  format($q$select public.definir_matriz_prioridade(%L, %L)$q$,
    (select jsonb_agg(c) from (select c from jsonb_array_elements(current_setting('cfg.m')::jsonb -> 'celulas') c limit 8) x),
    current_setting('cfg.m')::jsonb ->> 'hash'), '22023');
select teste.erro('CFG05c hash antigo recusado',
  format($q$select public.definir_matriz_prioridade(%L, 'ffffffffffffffffffffffffffffffff')$q$,
    current_setting('cfg.m')::jsonb -> 'celulas'), '40001');
select set_config('cfg.nova', (select jsonb_agg(case when c ->> 'impacto' = 'baixo' and c ->> 'urgencia' = 'baixa'
                                                     then c || '{"prioridade": "P3"}' else c end)
                                 from jsonb_array_elements(current_setting('cfg.m')::jsonb -> 'celulas') c)::text, false);
select set_config('cfg.r', public.definir_matriz_prioridade(current_setting('cfg.nova')::jsonb,
  current_setting('cfg.m')::jsonb ->> 'hash')::text, false);
select teste.ok('CFG05d uma célula trocada vira uma versão nova',
  (current_setting('cfg.r')::jsonb ->> 'alteradas')::integer = 1
  and (current_setting('cfg.r')::jsonb ->> 'versoes')::integer = current_setting('cfg.v0')::integer + 1);
select teste.ok('CFG05e vale para o cálculo seguinte',
  exists (select 1 from public.matriz_prioridade where impacto = 'baixo' and urgencia = 'baixa' and prioridade = 'P3'));
select teste.erro('CFG05f o hash da leitura anterior já não grava',
  format($q$select public.definir_matriz_prioridade(%L, %L)$q$, current_setting('cfg.nova'), current_setting('cfg.m')::jsonb ->> 'hash'),
  '40001');
select set_config('cfg.r', public.definir_matriz_prioridade(current_setting('cfg.nova')::jsonb,
  current_setting('cfg.r')::jsonb ->> 'hash')::text, false);
select teste.ok('CFG05g gravar a mesma matriz não cria versão',
  (current_setting('cfg.r')::jsonb ->> 'alteradas')::integer = 0
  and (current_setting('cfg.r')::jsonb ->> 'versoes')::integer = current_setting('cfg.v0')::integer + 1);
select set_config('cfg.r', public.definir_matriz_prioridade(current_setting('cfg.m')::jsonb -> 'celulas',
  current_setting('cfg.r')::jsonb ->> 'hash')::text, false);
select teste.ok('CFG05h a versão nova tem autor e a matriz inteira; a de fábrica volta como outra versão',
  (select v.criado_por = :'adm' and jsonb_array_length(v.celulas) = 9
     from public.versoes_matriz_prioridade v order by v.id desc limit 1)
  and (current_setting('cfg.r')::jsonb ->> 'versoes')::integer = current_setting('cfg.v0')::integer + 2);
select teste.como(:'ag', 'aal2');
select teste.ok('CFG05i agente não lê as versões da matriz', (select count(*) from public.versoes_matriz_prioridade) = 0);
select teste.como(:'aud', 'aal2');
select teste.ok('CFG05j auditor lê as versões', (select count(*) from public.versoes_matriz_prioridade) >= 3);
reset role;

-- ---------------------------------------------------------------------
-- CFG06: rótulos e motivos de espera (RF-W04)
-- ---------------------------------------------------------------------
select set_config('cfg.v_est', (select atualizado_em::text from public.estados_por_tipo where tipo = 'incidente' and estado = 'novo'), false);
select set_config('cfg.v_esp', (select atualizado_em::text from public.motivos_espera where codigo = 'aguardando_usuario'), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('CFG06a rótulo vazio recusado',
  format($q$select public.salvar_rotulo_estado('incidente', 'novo', '   ', %L)$q$, current_setting('cfg.v_est')), '22023');
select teste.erro('CFG06b estado inexistente é 404',
  format($q$select public.salvar_rotulo_estado('incidente', 'voando', 'Voando', %L)$q$, current_setting('cfg.v_est')), 'P0002');
select teste.ok('CFG06c rótulo muda e o código técnico não',
  (public.salvar_rotulo_estado('incidente', 'novo', ' Recém-aberto ', current_setting('cfg.v_est')::timestamptz) ->> 'rotulo') = 'Recém-aberto');
select teste.erro('CFG06d versão antiga recusada',
  format($q$select public.salvar_rotulo_estado('incidente', 'novo', 'Outro', %L)$q$, current_setting('cfg.v_est')), '40001');
select teste.ok('CFG06e motivo de espera deixa de pausar o SLA',
  (public.salvar_motivo_espera('aguardando_usuario', 'Aguardando usuário', false, true, current_setting('cfg.v_esp')::timestamptz)
     ->> 'codigo') = 'aguardando_usuario');
reset role;
select teste.ok('CFG06f a linha mudou, o código ficou e a trilha registrou',
  exists (select 1 from public.estados_por_tipo where tipo = 'incidente' and estado = 'novo' and rotulo = 'Recém-aberto')
  and exists (select 1 from public.motivos_espera where codigo = 'aguardando_usuario' and not pausa_sla)
  and exists (select 1 from public.auditoria where tabela = 'estados_por_tipo' and ator_id = :'adm')
  and exists (select 1 from public.auditoria where tabela = 'motivos_espera' and ator_id = :'adm'));
update public.motivos_espera set pausa_sla = true where codigo = 'aguardando_usuario';

-- ---------------------------------------------------------------------
-- CFG07: códigos de resolução e motivos de cancelamento (RF-W05, RF-W06)
-- ---------------------------------------------------------------------
select set_config('cfg.sis', (select codigo from public.codigos_resolucao where de_sistema order by codigo limit 1), false);
select set_config('cfg.v_sis', (select atualizado_em::text from public.codigos_resolucao where codigo = current_setting('cfg.sis')), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.r', public.salvar_codigo_resolucao('contorno_cfg', null, 'incidente', 'Contorno CFG', true, 5)::text, false);
select teste.ok('CFG07a código novo criado', (current_setting('cfg.r')::jsonb ->> 'codigo') = 'contorno_cfg');
select teste.erro('CFG07b código repetido recusado',
  $q$select public.salvar_codigo_resolucao('contorno_cfg', null, 'incidente', 'De novo', true, 5)$q$, '23505');
select teste.erro('CFG07c código fora do formato recusado',
  $q$select public.salvar_codigo_resolucao('X-1', null, 'incidente', 'Ruim', true, 5)$q$, '22023');
select teste.erro('CFG07d tipo do código não muda',
  format($q$select public.salvar_codigo_resolucao('contorno_cfg', %L, 'problema', 'Contorno CFG', true, 5)$q$,
    current_setting('cfg.r')::jsonb ->> 'atualizado_em'), '22023');
select teste.ok('CFG07e código desativado sem apagar',
  (public.salvar_codigo_resolucao('contorno_cfg', (current_setting('cfg.r')::jsonb ->> 'atualizado_em')::timestamptz,
     'incidente', 'Contorno CFG', false, 5) ->> 'codigo') = 'contorno_cfg');
select teste.erro('CFG07f código de sistema não é desativado',
  format($q$select public.salvar_codigo_resolucao(%L, %L, (select tipo from public.codigos_resolucao where codigo = %L), 'Sistema', false, 1)$q$,
    current_setting('cfg.sis'), current_setting('cfg.v_sis'), current_setting('cfg.sis')), '23514');
select set_config('cfg.r', public.salvar_motivo_cancelamento(null, null, 'incidente', 'Duplicado CFG', 'agente', true, true, 3)::text, false);
select teste.ok('CFG07g motivo de cancelamento criado', (current_setting('cfg.r')::jsonb ->> 'id') is not null);
select teste.erro('CFG07h rótulo repetido no tipo, sem diferenciar maiúsculas',
  $q$select public.salvar_motivo_cancelamento(null, null, 'incidente', 'duplicado cfg', 'ambos', false, true, 3)$q$, '23505');
select teste.erro('CFG07i tipo do motivo não muda',
  format($q$select public.salvar_motivo_cancelamento(%s, %L, 'problema', 'Duplicado CFG', 'agente', true, true, 3)$q$,
    current_setting('cfg.r')::jsonb ->> 'id', current_setting('cfg.r')::jsonb ->> 'atualizado_em'), '22023');
select teste.erro('CFG07j uso fora da lista recusado',
  $q$select public.salvar_motivo_cancelamento(null, null, 'incidente', 'Outro CFG', 'todos', false, true, 3)$q$, '22023');
reset role;
select teste.ok('CFG07k nada foi apagado e o código ficou inativo',
  exists (select 1 from public.codigos_resolucao where codigo = 'contorno_cfg' and not ativo));

-- ---------------------------------------------------------------------
-- CFG08: categorias até três níveis (RF-W07)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.c1', public.salvar_categoria(null, null, 'incidente', 'Rede CFG', null, false, null, true) ->> 'id', false);
select set_config('cfg.c2', public.salvar_categoria(null, null, 'incidente', 'Wi-Fi CFG', current_setting('cfg.c1')::bigint, false, null, true) ->> 'id', false);
select set_config('cfg.c3', public.salvar_categoria(null, null, 'incidente', 'Sinal CFG', current_setting('cfg.c2')::bigint, false, null, true) ->> 'id', false);
select teste.ok('CFG08a três níveis gravados',
  current_setting('cfg.c3') <> '' and (select count(*) from public.categorias_registro where nome like '% CFG') = 3);
select teste.erro('CFG08b quarto nível recusado',
  format($q$select public.salvar_categoria(null, null, 'incidente', 'Quarto CFG', %s, false, null, true)$q$, current_setting('cfg.c3')), '23514');
select teste.erro('CFG08c pai de outro tipo recusado',
  format($q$select public.salvar_categoria(null, null, 'problema', 'Outro tipo CFG', %s, false, null, true)$q$, current_setting('cfg.c1')), '23514');
select set_config('cfg.c4', public.salvar_categoria(null, null, 'incidente', 'Outra raiz CFG', null, false, null, true) ->> 'id', false);
select set_config('cfg.c5', public.salvar_categoria(null, null, 'incidente', 'Filha da outra CFG', current_setting('cfg.c4')::bigint, false, null, true) ->> 'id', false);
reset role;
select set_config('cfg.v_c1', (select atualizado_em::text from public.categorias_registro where id = current_setting('cfg.c1')::bigint), false);
select set_config('cfg.v_c2', (select atualizado_em::text from public.categorias_registro where id = current_setting('cfg.c2')::bigint), false);
select set_config('cfg.v_c4', (select atualizado_em::text from public.categorias_registro where id = current_setting('cfg.c4')::bigint), false);
select set_config('cfg.v_c5', (select atualizado_em::text from public.categorias_registro where id = current_setting('cfg.c5')::bigint), false);
set role authenticated;
select teste.erro('CFG08d ciclo recusado (a raiz dentro da neta)',
  format($q$select public.salvar_categoria(%s, %L, 'incidente', 'Rede CFG', %s, false, null, true)$q$,
    current_setting('cfg.c1'), current_setting('cfg.v_c1'), current_setting('cfg.c3')), '23514');
select teste.erro('CFG08e mover a subárvore para além de três níveis recusado',
  format($q$select public.salvar_categoria(%s, %L, 'incidente', 'Rede CFG', %s, false, null, true)$q$,
    current_setting('cfg.c1'), current_setting('cfg.v_c1'), current_setting('cfg.c5')), '23514');
select teste.erro('CFG08f desativar com subcategoria ativa recusado',
  format($q$select public.salvar_categoria(%s, %L, 'incidente', 'Rede CFG', null, false, null, false)$q$,
    current_setting('cfg.c1'), current_setting('cfg.v_c1')), '23514');
select set_config('cfg.r5', public.salvar_categoria(current_setting('cfg.c5')::bigint, current_setting('cfg.v_c5')::timestamptz,
  'incidente', 'Filha da outra CFG', current_setting('cfg.c4')::bigint, false, null, false) ->> 'id', false);
select set_config('cfg.r4', public.salvar_categoria(current_setting('cfg.c4')::bigint, current_setting('cfg.v_c4')::timestamptz,
  'incidente', 'Outra raiz CFG', null, false, null, false) ->> 'id', false);
select teste.ok('CFG08g desativar a folha e depois a raiz vale',
  current_setting('cfg.r5') = current_setting('cfg.c5') and current_setting('cfg.r4') = current_setting('cfg.c4'));
select teste.erro('CFG08h pai inativo recusado',
  format($q$select public.salvar_categoria(null, null, 'incidente', 'Sob inativa CFG', %s, false, null, true)$q$, current_setting('cfg.c4')), '23514');
select teste.erro('CFG08i tipo da categoria não muda',
  format($q$select public.salvar_categoria(%s, %L, 'problema', 'Wi-Fi CFG', null, false, null, true)$q$,
    current_setting('cfg.c2'), current_setting('cfg.v_c2')), '22023');
select teste.erro('CFG08j sensível sem grupo recusada',
  $q$select public.salvar_categoria(null, null, 'incidente', 'Sensível CFG', null, true, null, true)$q$, '22023');
select teste.erro('CFG08k sensível com grupo de aprovação recusada',
  format($q$select public.salvar_categoria(null, null, 'incidente', 'Sensível CFG', null, true, %s, true)$q$, current_setting('cfg.g_apr')), '23514');
select teste.ok('CFG08l sensível com grupo de atendimento ativo vale',
  (public.salvar_categoria(null, null, 'incidente', 'Sensível CFG', null, true, current_setting('cfg.g_sup')::bigint, true) ->> 'id') is not null);
select set_config('cfg.arv', public.ler_categorias_e_servicos()::text, false);
select teste.ok('CFG08m leitura com o nível de cada categoria',
  (select (c ->> 'nivel')::integer from jsonb_array_elements(current_setting('cfg.arv')::jsonb -> 'categorias') c
    where (c ->> 'id') = current_setting('cfg.c3')) = 3);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.erro('CFG08n nem o dono do banco grava o quarto nível',
  format($q$insert into public.categorias_registro (tipo, nome, pai_id) values ('incidente', 'Quarto dono CFG', %s)$q$,
    current_setting('cfg.c3')), '23514');
select teste.ok('CFG08o trilha das categorias', exists (select 1 from public.auditoria where tabela = 'categorias_registro' and ator_id = :'adm'));

-- ---------------------------------------------------------------------
-- CFG09: serviços com grupo, dono e sistemas (RF-W08)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.s1', public.salvar_servico(null, null, 'E-mail CFG', 'Correio', 'alta', current_setting('cfg.g_sup')::bigint, :'dono',
  'Domingo 2h', array[' Exchange ', 'Gateway'], true) ->> 'id', false);
select teste.ok('CFG09a serviço com grupo, dono e sistemas aparados',
  exists (select 1 from public.servicos where id = current_setting('cfg.s1')::bigint and sistemas = array['Exchange', 'Gateway']));
select teste.erro('CFG09b grupo de aprovação recusado',
  format($q$select public.salvar_servico(null, null, 'Rede CFG', null, 'media', %s, null, null, '{}', true)$q$, current_setting('cfg.g_apr')), '23514');
select teste.erro('CFG09c grupo inativo recusado',
  format($q$select public.salvar_servico(null, null, 'Rede CFG', null, 'media', %s, null, null, '{}', true)$q$, current_setting('cfg.g_ina')), '23514');
select teste.erro('CFG09d dono inativo recusado',
  $q$select public.salvar_servico(null, null, 'Rede CFG', null, 'media', null, 'cf000000-0000-0000-0000-000000000006', null, '{}', true)$q$, '23514');
select teste.erro('CFG09e sistema repetido sem diferenciar maiúsculas recusado',
  $q$select public.salvar_servico(null, null, 'Rede CFG', null, 'media', null, null, null, array['ERP', 'erp'], true)$q$, '22023');
select teste.erro('CFG09f mais de 50 sistemas recusado',
  $q$select public.salvar_servico(null, null, 'Rede CFG', null, 'media', null, null, null,
       (select array_agg('S' || g) from generate_series(1, 51) g), true)$q$, '22023');
select teste.erro('CFG09g nome repetido sem diferenciar maiúsculas recusado',
  $q$select public.salvar_servico(null, null, 'e-mail cfg', null, 'media', null, null, null, '{}', true)$q$, '23505');
reset role;
update public.grupos set ativo = false where id = current_setting('cfg.g_sup')::bigint;
select set_config('cfg.v_s1', (select atualizado_em::text from public.servicos where id = current_setting('cfg.s1')::bigint), false);
set role authenticated;
select teste.ok('CFG09h editar outro campo com o grupo agora inativo vale (só o que muda é conferido)',
  (public.salvar_servico(current_setting('cfg.s1')::bigint, current_setting('cfg.v_s1')::timestamptz, 'E-mail CFG', 'Correio novo', 'alta',
     current_setting('cfg.g_sup')::bigint, :'dono', 'Domingo 2h', array['Exchange', 'Gateway'], true) ->> 'id') = current_setting('cfg.s1'));
select teste.erro('CFG09i versão antiga recusada',
  format($q$select public.salvar_servico(%s, %L, 'E-mail CFG', null, 'alta', null, null, null, '{}', true)$q$,
    current_setting('cfg.s1'), current_setting('cfg.v_s1')), '40001');
reset role;
update public.grupos set ativo = true where id = current_setting('cfg.g_sup')::bigint;

-- ---------------------------------------------------------------------
-- CFG10: checklist de go-live (RF-W09, RF-W15)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.ck', public.ler_checklist_go_live(true)::text, false);
select teste.ok('CFG10a treze itens na ordem, com a demonstração reprovada pelo ambiente',
  jsonb_array_length(current_setting('cfg.ck')::jsonb -> 'itens') = 13
  and (current_setting('cfg.ck')::jsonb -> 'itens' -> 0 ->> 'item') = 'nome_da_empresa'
  and (current_setting('cfg.ck')::jsonb -> 'itens' -> 4 ->> 'ok') = 'false'
  and not (current_setting('cfg.ck')::jsonb ->> 'concluivel')::boolean);
select teste.erro('CFG10b concluir com item reprovado recusado', $q$select public.concluir_go_live(false)$q$, '23514');
select teste.erro('CFG10c item fora da lista recusado', $q$select public.confirmar_item_go_live('cafe_pronto', true, null)$q$, '22023');
select teste.ok('CFG10d item manual confirmado com nome e data',
  (public.confirmar_item_go_live('backup_agendado', true, 'PITR ligado') ->> 'confirmado')::boolean);
select set_config('cfg.r', public.confirmar_item_go_live('backup_agendado', false, null)::text, false);
select teste.ok('CFG10e e desfeito',
  not (current_setting('cfg.r')::jsonb ->> 'confirmado')::boolean
  and (select count(*) from public.confirmacoes_go_live where item = 'backup_agendado') = 0);
select count(*) from (select public.confirmar_item_go_live(i, true, null)
  from unnest(array['backup_agendado', 'restauracao_ensaiada', 'dominio_de_email', 'gancho_de_token', 'retencao_revisada',
                    'login_revisado']) i) x;
reset role;
-- Os fatos automáticos prontos, como na instalação de verdade.
update public.instalacao set nome_empresa = 'Empresa CFG', bootstrap_concluido_em = coalesce(bootstrap_concluido_em, now()),
  modo_demo_ativo = false, dpo_nome = 'Encarregada CFG', dpo_email = 'dpo@exemplo.invalid'; -- scan-secrets:allow (fixture fictícia)
update public.lotes_demo set estado = 'removido', removido_em = now() where estado in ('carregando', 'ativo', 'removendo');
update public.finalidades_tratamento set base_legal = base_legal_proposta, confirmada_em = now() where confirmada_em is null;
update public.origens_integracao set validade_ate = criado_em + interval '365 days'
 where modo_autenticacao = 'chave_api' and estado = 'ativa' and validade_ate is null;
-- CFG12: a demonstração vem de public.instalacao.permite_demo, não de quem
-- chama (desvio 4 resolvido; Prova 16). O provisionamento ainda não gravou
-- false: o administrador pela Data API diz que não permite e não passa.
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.ck', public.ler_checklist_go_live(false)::text, false);
select teste.ok('CFG12a o parâmetro false não aprova a demonstração que a instalação permite',
  (current_setting('cfg.ck')::jsonb -> 'itens' -> 4 ->> 'ok') = 'false'
  and not (current_setting('cfg.ck')::jsonb ->> 'concluivel')::boolean);
-- Se o ataque passar, o bloco desfaz a conclusão (MUD13).
select teste.erro('CFG12b concluir pela Data API com o parâmetro false recusado',
  $q$do $x$ begin perform public.concluir_go_live(false); raise exception 'concluiu' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('CFG12c a sessão não grava a coluna',
  $q$update public.instalacao set permite_demo = false where id$q$, '42501');
reset role;
select teste.ok('CFG12d a coluna não é legível nem gravável por authenticated e anon',
  not has_column_privilege('authenticated', 'public.instalacao', 'permite_demo', 'select')
  and not has_column_privilege('authenticated', 'public.instalacao', 'permite_demo', 'update')
  and not has_column_privilege('anon', 'public.instalacao', 'permite_demo', 'select')
  and not has_column_privilege('anon', 'public.instalacao', 'permite_demo', 'update'));
-- O provisionamento grava o espelho de FEEDSM_PERMITE_DEMO=false.
update public.instalacao set permite_demo = false where id;
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.ck', public.ler_checklist_go_live(true)::text, false);
select teste.ok('CFG12e com a instalação sem demonstração, o parâmetro true não tem efeito',
  (current_setting('cfg.ck')::jsonb ->> 'concluivel')::boolean);
select set_config('cfg.ck', public.ler_checklist_go_live(false)::text, false);
select teste.ok('CFG10f tudo aprovado com o ambiente sem demonstração',
  (current_setting('cfg.ck')::jsonb ->> 'concluivel')::boolean
  and jsonb_array_length(current_setting('cfg.ck')::jsonb -> 'confirmacoes') = 6
  and (current_setting('cfg.ck')::jsonb -> 'confirmacoes' -> 0 ->> 'confirmado_por') = 'Pessoa CFG 01');
reset role;
update public.instalacao set permite_demo = true where id;
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.ck', public.ler_checklist_go_live(true)::text, false);
select teste.ok('CFG10g o mesmo banco com a instalação permitindo demonstração não conclui',
  not (current_setting('cfg.ck')::jsonb ->> 'concluivel')::boolean);
reset role;
update public.instalacao set permite_demo = false where id;
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('cfg.fim', public.concluir_go_live(false) ->> 'concluido_em', false);
select teste.ok('CFG10h go-live concluído', current_setting('cfg.fim') <> '');
select teste.ok('CFG10i concluir de novo mantém a primeira data',
  (public.concluir_go_live(false) ->> 'concluido_em') = current_setting('cfg.fim'));
select public.confirmar_item_go_live('login_revisado', false, null);
select set_config('cfg.ck', public.ler_checklist_go_live(false)::text, false);
select teste.ok('CFG10j desfazer depois de concluído mostra o item reprovado e guarda a data',
  not (current_setting('cfg.ck')::jsonb ->> 'concluivel')::boolean
  and (current_setting('cfg.ck')::jsonb ->> 'concluido_em') is not null);
select teste.como(:'aud', 'aal2');
select teste.ok('CFG10k auditor lê as confirmações; agente não',
  (select count(*) from public.confirmacoes_go_live) = 5);
select teste.como(:'ag', 'aal2');
select teste.ok('CFG10l agente não lê as confirmações', (select count(*) from public.confirmacoes_go_live) = 0);
reset role;
select teste.ok('CFG10m trilha das confirmações e da conclusão',
  exists (select 1 from public.auditoria where tabela = 'confirmacoes_go_live' and ator_id = :'adm')
  and exists (select 1 from public.auditoria where tabela = 'instalacao' and ator_id = :'adm' and depois ? 'go_live_concluido_em'));

-- ---------------------------------------------------------------------
-- CFG11: canal do Teams por grupo, só cifrado (RF-W10, RF-W16)
-- ---------------------------------------------------------------------
select set_config('cfg.v_g', (select atualizado_em::text from public.grupos where id = current_setting('cfg.g_tms')::bigint), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('CFG11a nonce fora de 12 bytes recusado',
  format($q$select public.definir_canal_teams_grupo(%s, %L, '\x%s', '\x%s', 1::smallint, '9F2A')$q$,
    current_setting('cfg.g_tms'), current_setting('cfg.v_g'), repeat('ab', 40), repeat('cd', 11)), '22023');
select teste.erro('CFG11b final com mais de quatro caracteres recusado',
  format($q$select public.definir_canal_teams_grupo(%s, %L, '\x%s', '\x%s', 1::smallint, '9F2AB')$q$,
    current_setting('cfg.g_tms'), current_setting('cfg.v_g'), repeat('ab', 40), repeat('cd', 12)), '22023');
select teste.erro('CFG11c texto cifrado curto demais (sem etiqueta) recusado',
  format($q$select public.definir_canal_teams_grupo(%s, %L, '\x%s', '\x%s', 1::smallint, '9F2A')$q$,
    current_setting('cfg.g_tms'), current_setting('cfg.v_g'), repeat('ab', 10), repeat('cd', 12)), '22023');
select set_config('cfg.r', public.definir_canal_teams_grupo(current_setting('cfg.g_tms')::bigint, current_setting('cfg.v_g')::timestamptz,
  decode(repeat('ab', 40), 'hex'), decode(repeat('cd', 12), 'hex'), 1::smallint, '9F2A')::text, false);
select teste.ok('CFG11d canal definido devolve só os quatro últimos caracteres',
  (current_setting('cfg.r')::jsonb ->> 'final') = '9F2A'
  and not (current_setting('cfg.r')::jsonb ? 'cifrada') and not (current_setting('cfg.r')::jsonb ? 'nonce'));
select teste.erro('CFG11e versão antiga recusada',
  format($q$select public.definir_canal_teams_grupo(%s, %L, '\x%s', '\x%s', 1::smallint, 'ZZZZ')$q$,
    current_setting('cfg.g_tms'), current_setting('cfg.v_g'), repeat('ab', 40), repeat('cd', 12)), '40001');
select set_config('cfg.l', public.ler_canal_teams_grupo(current_setting('cfg.g_tms')::bigint)::text, false);
select teste.ok('CFG11f leitura diz se há URL, o final e a versão, nunca o valor',
  (current_setting('cfg.l')::jsonb ->> 'definido')::boolean and (current_setting('cfg.l')::jsonb ->> 'canal_chat') = 'teams'
  and (current_setting('cfg.l')::jsonb ->> 'final') = '9F2A' and (current_setting('cfg.l')::jsonb ->> 'versao_chave') = '1'
  and position('abab' in current_setting('cfg.l')) = 0);
select teste.erro('CFG11g grupo inexistente é 404', $q$select public.ler_canal_teams_grupo(-1)$q$, 'P0002');
select teste.como(:'ag', 'aal2');
select teste.erro('CFG11h agente não lê o canal', format($q$select public.ler_canal_teams_grupo(%s)$q$, current_setting('cfg.g_tms')), '42501');
reset role;
select teste.ok('CFG11i gravado só cifrado, e a trilha sem o texto cifrado nem o nonce',
  exists (select 1 from public.grupos where id = current_setting('cfg.g_tms')::bigint
            and octet_length(canal_teams_url_cifrada) = 40 and octet_length(canal_teams_url_nonce) = 12)
  and exists (select 1 from public.auditoria where acao = 'canal_teams_definido' and registro_id = current_setting('cfg.g_tms'))
  and not exists (select 1 from public.auditoria where tabela = 'grupos' and registro_id = current_setting('cfg.g_tms')
                    and (coalesce(depois, '{}') ? 'canal_teams_url_cifrada' or coalesce(depois, '{}') ? 'canal_teams_url_nonce'
                         or position('abab' in coalesce(depois::text, '')) > 0)));
select set_config('cfg.v_g', (select atualizado_em::text from public.grupos where id = current_setting('cfg.g_tms')::bigint), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.ok('CFG11j remover apaga os quatro campos e volta a nenhum',
  (public.remover_canal_teams_grupo(current_setting('cfg.g_tms')::bigint, current_setting('cfg.v_g')::timestamptz) ->> 'final') is null);
reset role;
select teste.ok('CFG11k nada do canal fica na linha',
  exists (select 1 from public.grupos where id = current_setting('cfg.g_tms')::bigint and canal_chat = 'nenhum'
            and canal_teams_url_cifrada is null and canal_teams_url_nonce is null and canal_teams_versao_chave is null
            and canal_teams_url_final is null));
select teste.erro('CFG11l nem o dono grava a URL sem os quatro caracteres',
  format($q$update public.grupos set canal_teams_url_cifrada = '\x00' where id = %s$q$, current_setting('cfg.g_tms')), '23514');

update public.instalacao set mfa_obrigatorio_papeis = '{}';
