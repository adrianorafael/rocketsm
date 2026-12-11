-- =====================================================================
-- Spec 0014: notificações e integrações de saída no servidor (SAI01 em
-- diante). Webhooks de saída (assinatura, segredo, entrega, desativação
-- por falhas, reenvio), modelos de mensagem, regras de notificação,
-- recifragem e os registros de entregas e de chamadas. Migrações
-- 20261214100000 a 20261214100300. Recebe tests/fixtures/saida-casos.json
-- (saida_casos), o mesmo arquivo do Vitest (CT-X02). Fixtures próprias,
-- com o prefixo ab000000 nos UUIDs. Roda antes de configuracao.sql.
--
-- Prova 17 (provar-regressao.sh, CT-X08) espera que, sem a migração
-- 20261214100300 (a guarda do destino), falhem daqui só as SAI05. Cada
-- ataque da SAI05 desfaz o próprio efeito se passar (MUD13). O destino
-- http fica fora da SAI05: o check antigo da coluna (url like 'https://%')
-- já o recusava antes da spec.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'ab000000-0000-0000-0000-000000000001'
\set aud    'ab000000-0000-0000-0000-000000000002'
\set ag     'ab000000-0000-0000-0000-000000000003'
\set sol    'ab000000-0000-0000-0000-000000000004'
\set lote   'ab000000-0000-0000-0000-0000000000d0'
\set wid    'ab000000-0000-0000-0000-0000000000a1'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('sai.casos', :'saida_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- Versão (trava otimista) de uma linha, para a sessão que não lê a tabela.
create function teste.sai_versao(p_tabela text, p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  execute format('select atualizado_em::text from public.%I where id = $1', p_tabela) into v using p_id;
  return v;
end $$;
grant execute on function teste.sai_versao(text, bigint) to public;

-- ---------------------------------------------------------------------
-- SAI01: paridade com a porta TypeScript (CT-X02). Texto longo vem como
-- {repetir, vezes}.
-- ---------------------------------------------------------------------
create function pg_temp.texto(p jsonb) returns text language sql immutable as $$
  select case jsonb_typeof(p) when 'object' then repeat(p ->> 'repetir', (p ->> 'vezes')::integer)
                              when 'null' then null else p #>> '{}' end;
$$;
select teste.ok('SAI01.u' || n || ' destino: ' || (c ->> 'nome'),
  privado.url_de_saida_invalida(pg_temp.texto(c -> 'url')) is not distinct from (c ->> 'motivo'))
  from jsonb_array_elements(current_setting('sai.casos')::jsonb -> 'urls') with ordinality x (c, n);
select teste.ok('SAI01.i' || n || ' endereço: ' || (c ->> 'ip'),
  privado.ip_reservado((c ->> 'ip')::inet) = (c ->> 'reservado')::boolean)
  from jsonb_array_elements(current_setting('sai.casos')::jsonb -> 'ips') with ordinality x (c, n);
select teste.ok('SAI01.m' || n || ' modelo: ' || (c ->> 'nome'),
  privado.modelo_invalido(c ->> 'codigo', c ->> 'canal', pg_temp.texto(c -> 'assunto'), pg_temp.texto(c -> 'corpo'))
  is not distinct from (c ->> 'motivo'))
  from jsonb_array_elements(current_setting('sai.casos')::jsonb -> 'modelos') with ordinality x (c, n);

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupo, registros e assinaturas do dono
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'sai' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'ag', :'sol']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa SAI ' || right(u, 2), 'sai' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'aud', :'ag', :'sol']) u;
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'aud', 'auditor'), (:'ag', 'agente');
insert into public.grupos (nome) values ('Suporte SAI');
select set_config('sai.g', (select id::text from public.grupos where nome = 'Suporte SAI'), false);
insert into public.lotes_demo (id, descricao) values (:'lote', 'Lote SAI');
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id)
values ('incidente', 'novo', 'INC SAI', 'Descrição interna SAI', 'P3', :'sol', current_setting('sai.g')::bigint);
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id, sensivel,
                            grupo_restrito_id)
values ('incidente', 'novo', 'INC SAI sensível', 'x', 'P3', :'sol', current_setting('sai.g')::bigint, true,
        current_setting('sai.g')::bigint);
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id, lote_demo_id)
values ('incidente', 'novo', 'INC SAI demo', 'x', 'P3', :'sol', current_setting('sai.g')::bigint, :'lote');
insert into public.incidentes (id) select id from public.tarefas where titulo in ('INC SAI', 'INC SAI sensível', 'INC SAI demo');
commit;
select set_config('sai.t_' || x.k, (select id::text from public.tarefas where titulo = x.n), false)
  from (values ('inc', 'INC SAI'), ('sens', 'INC SAI sensível'), ('demo', 'INC SAI demo')) x (k, n);

-- ---------------------------------------------------------------------
-- SAI02: quem lê, quem grava e por onde (RF-X20)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag', 'aal2');
select teste.erro('SAI02a agente não lê os webhooks', $q$select public.ler_webhooks_saida()$q$, '42501');
select teste.erro('SAI02b agente não cria regra',
  $q$select public.salvar_regra_notificacao(null, null, 'x', null, 'criado', array['solicitante'], array['app'], true)$q$,
  '42501');
select teste.como(:'aud', 'aal2');
select teste.erro('SAI02c auditor não lê os modelos', $q$select public.ler_modelos_mensagem()$q$, '42501');
select teste.erro('SAI02d auditor não lê o registro de entregas', $q$select public.ler_registro_de_entregas()$q$, '42501');
select set_config('request.jwt.claims', '', false);
select teste.erro('SAI02e sem sessão não lê as regras', $q$select public.ler_regras_notificacao()$q$, '42501');
select teste.como(:'adm', 'aal2');
select teste.erro('SAI02f escrita direta no webhook recusada pelos privilégios',
  $q$update public.webhooks_saida set estado = 'ativa'$q$, '42501');
select teste.erro('SAI02g escrita direta no modelo recusada',
  $q$update public.modelos_mensagem set ativo = false$q$, '42501');
select teste.erro('SAI02h escrita direta na regra recusada',
  $q$insert into public.regras_notificacao (nome, evento, destinatarios, canais) values ('Direta SAI', 'criado', '{solicitante}', '{app}')$q$,
  '42501');
select teste.erro('SAI02i leitura direta das entregas recusada', $q$select count(*) from public.entregas_webhook$q$, '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['administrador'];
set role authenticated;
select teste.como(:'adm', 'aal1');
select teste.erro('SAI02j administrador em aal1 com MFA exigido não lê', $q$select public.ler_webhooks_saida()$q$, '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';
set role anon;
select teste.erro('SAI02k anônimo não executa as RPCs', $q$select public.ler_modelos_mensagem()$q$, '42501');
reset role;
select teste.ok('SAI02l a sessão não executa nenhuma função dos jobs',
  not has_function_privilege('authenticated', 'privado.enfileirar_webhooks(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'privado.reservar_entregas_webhook(integer, integer)', 'execute')
  and not has_function_privilege('authenticated', 'privado.concluir_entrega_webhook(bigint, text, integer, text, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'privado.segredos_a_recifrar(integer, integer)', 'execute')
  and not has_function_privilege('authenticated', 'privado.regravar_segredo(text, text, text, bytea, bytea, bytea, integer)', 'execute')
  and not has_function_privilege('authenticated', 'privado.modelo_de_conta(text)', 'execute')
  and not has_function_privilege('anon', 'privado.modelos_ativos()', 'execute'));
select teste.ok('SAI02m as tabelas da saída seguem com RLS',
  (select count(*) from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relrowsecurity
      and c.relname in ('webhooks_saida', 'entregas_webhook', 'modelos_mensagem', 'regras_notificacao')) = 4);

-- ---------------------------------------------------------------------
-- SAI03: webhooks pela RPC, sem segredo na resposta nem na trilha
-- (RF-X03 a RF-X05)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('sai.w1', public.criar_webhook_saida(:'wid', '  Webhook SAI  ', 'https://hooks.exemplo.com.br/sai',
  array['incidente.criado', 'incidente.atualizado', 'incidente.resolvido', 'nota_publica.criada'], array['incidente'],
  decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'wxyz', null)::text, false);
select teste.ok('SAI03a criar devolve só os quatro últimos caracteres e nasce ativa',
  (current_setting('sai.w1')::jsonb ->> 'segredo_final') = 'wxyz'
  and (current_setting('sai.w1')::jsonb ->> 'nome') = 'Webhook SAI'
  and (current_setting('sai.w1')::jsonb ->> 'estado') = 'ativa'
  and not (current_setting('sai.w1')::jsonb ?| array['segredo_cifrado', 'segredo_nonce', 'segredo_anterior_cifrado',
                                                     'segredo_anterior_nonce', 'segredo']));
select set_config('sai.w1id', current_setting('sai.w1')::jsonb ->> 'id', false);
select teste.erro('SAI03b destino http recusado (check da coluna e guarda)',
  $q$select public.criar_webhook_saida(gen_random_uuid(), 'Http SAI', 'http://hooks.exemplo.com.br/', array['incidente.criado'],
    '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd', null)$q$, '23514');
select teste.erro('SAI03c assinatura sem evento recusada',
  $q$select public.criar_webhook_saida(gen_random_uuid(), 'Sem SAI', 'https://hooks.exemplo.com.br/', '{}',
    '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd', null)$q$, '22023');
select teste.erro('SAI03d evento de nota privada não existe no catálogo',
  $q$select public.criar_webhook_saida(gen_random_uuid(), 'Priv SAI', 'https://hooks.exemplo.com.br/', array['nota_privada.criada'],
    '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd', null)$q$, '22023');
select teste.erro('SAI03e tipo de registro fora da lista recusado',
  $q$select public.criar_webhook_saida(gen_random_uuid(), 'Tipo SAI', 'https://hooks.exemplo.com.br/', array['incidente.criado'],
    array['aprovacao'], decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd', null)$q$, '22023');
select teste.erro('SAI03f segredo cifrado com nonce errado recusado',
  $q$select public.criar_webhook_saida(gen_random_uuid(), 'Nonce SAI', 'https://hooks.exemplo.com.br/', array['incidente.criado'],
    '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 11), 'hex'), 1::smallint, 'abcd', null)$q$, '22023');
select teste.erro('SAI03g edição com versão velha recusada',
  format($q$select public.salvar_webhook_saida(%s, now() - interval '1 day', 'Outro SAI', 'https://hooks.exemplo.com.br/x',
    array['incidente.criado'], '{}')$q$, current_setting('sai.w1id')), '40001');
select teste.ok('SAI03h edição com a versão atual grava',
  (public.salvar_webhook_saida(current_setting('sai.w1id')::bigint,
     teste.sai_versao('webhooks_saida', current_setting('sai.w1id')::bigint)::timestamptz, 'Webhook SAI',
     'https://hooks.exemplo.com.br/sai/v2',
     array['incidente.criado', 'incidente.atualizado', 'incidente.resolvido', 'nota_publica.criada'], array['incidente'])
   ->> 'url') = 'https://hooks.exemplo.com.br/sai/v2');
select teste.erro('SAI03i segredo cifrado para outra linha recusado',
  format($q$select public.trocar_segredo_webhook(%s, %L, gen_random_uuid(), decode(repeat('cd', 65), 'hex'),
    decode(repeat('02', 12), 'hex'), 1::smallint, 'zzzz')$q$,
    current_setting('sai.w1id'), teste.sai_versao('webhooks_saida', current_setting('sai.w1id')::bigint)), '22023');
select set_config('sai.w1', public.trocar_segredo_webhook(current_setting('sai.w1id')::bigint,
  teste.sai_versao('webhooks_saida', current_setting('sai.w1id')::bigint)::timestamptz, :'wid',
  decode(repeat('cd', 65), 'hex'), decode(repeat('02', 12), 'hex'), 1::smallint, 'novo')::text, false);
select teste.ok('SAI03j troca de segredo: final novo, anterior vale por 24 horas, nada cifrado na resposta',
  (current_setting('sai.w1')::jsonb ->> 'segredo_final') = 'novo'
  and (current_setting('sai.w1')::jsonb ->> 'segredo_anterior_ate')::timestamptz between now() + interval '23 hours'
                                                                                   and now() + interval '25 hours'
  and not (current_setting('sai.w1')::jsonb ?| array['segredo_cifrado', 'segredo_anterior_cifrado']));
select set_config('sai.x', public.definir_situacao_webhook(current_setting('sai.w1id')::bigint,
  teste.sai_versao('webhooks_saida', current_setting('sai.w1id')::bigint)::timestamptz, false) ->> 'estado', false);
select set_config('sai.y', public.definir_situacao_webhook(current_setting('sai.w1id')::bigint,
  teste.sai_versao('webhooks_saida', current_setting('sai.w1id')::bigint)::timestamptz, true) ->> 'estado', false);
select teste.ok('SAI03k desativar e reativar',
  current_setting('sai.x') = 'desativada' and current_setting('sai.y') = 'ativa');
select teste.ok('SAI03l a lista não leva segredo',
  not exists (select 1 from jsonb_array_elements(public.ler_webhooks_saida()) w
               where w ?| array['segredo_cifrado', 'segredo_nonce', 'segredo_anterior_cifrado', 'segredo_anterior_nonce']));
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('SAI03m o banco guarda o anterior, a autoria e o identificador da Server Action',
  (select segredo_anterior_cifrado = decode(repeat('ab', 65), 'hex') and segredo_cifrado = decode(repeat('cd', 65), 'hex')
          and criado_por = :'adm' and identificador = :'wid' and nome = 'Webhook SAI'
     from public.webhooks_saida where id = current_setting('sai.w1id')::bigint));
select teste.ok('SAI03n a trilha do webhook não tem segredo nem o anterior',
  exists (select 1 from public.auditoria where tabela = 'webhooks_saida' and registro_id = current_setting('sai.w1id'))
  and not exists (select 1 from public.auditoria
                   where tabela = 'webhooks_saida'
                     and (coalesce(antes, '{}') ?| array['segredo_cifrado', 'segredo_nonce', 'segredo_anterior_cifrado',
                                                         'segredo_anterior_nonce']
                          or coalesce(depois, '{}') ?| array['segredo_cifrado', 'segredo_nonce',
                                                             'segredo_anterior_cifrado', 'segredo_anterior_nonce'])));
select teste.ok('SAI03o a troca de segredo vira ACAO na trilha',
  exists (select 1 from public.auditoria where tabela = 'webhooks_saida' and operacao = 'ACAO'
            and acao = 'segredo_de_webhook_trocado' and ator_id = :'adm'));

-- ---------------------------------------------------------------------
-- SAI04: modelos de mensagem, guardados também para o dono (RF-X12)
-- ---------------------------------------------------------------------
select set_config('sai.m_nota', (select id::text from public.modelos_mensagem where codigo = 'nota_publica_email'), false);
select set_config('sai.m_conta', (select id::text from public.modelos_mensagem where codigo = 'conta_troca_email'), false);
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.ok('SAI04a dezessete modelos de fábrica e as sete variáveis',
  (select count(*) from jsonb_array_elements(public.ler_modelos_mensagem() -> 'modelos') m
    where (m ->> 'restauravel')::boolean and (m ->> 'de_fabrica')::boolean) >= 17
  and jsonb_array_length(public.ler_modelos_mensagem() -> 'variaveis') = 7);
select teste.erro('SAI04b variável com conteúdo interno recusada',
  format($q$select public.salvar_modelo_mensagem(%s, %L, 'Assunto', 'Veja {{nota_privada}}', true)$q$,
    current_setting('sai.m_nota'), teste.sai_versao('modelos_mensagem', current_setting('sai.m_nota')::bigint)), '23514');
select teste.erro('SAI04c variável fora da lista recusada',
  format($q$select public.salvar_modelo_mensagem(%s, %L, 'Assunto', 'Olá {{registro.descricao}}', true)$q$,
    current_setting('sai.m_nota'), teste.sai_versao('modelos_mensagem', current_setting('sai.m_nota')::bigint)), '23514');
select teste.erro('SAI04d e-mail de conta sem o link recusado',
  format($q$select public.salvar_modelo_mensagem(%s, %L, 'Confirme', 'Confirme o seu e-mail.', true)$q$,
    current_setting('sai.m_conta'), teste.sai_versao('modelos_mensagem', current_setting('sai.m_conta')::bigint)), '23514');
select teste.erro('SAI04e e-mail sem assunto recusado',
  format($q$select public.salvar_modelo_mensagem(%s, %L, '', 'Corpo {{link}}', true)$q$,
    current_setting('sai.m_nota'), teste.sai_versao('modelos_mensagem', current_setting('sai.m_nota')::bigint)), '23514');
select teste.erro('SAI04f versão velha recusada',
  format($q$select public.salvar_modelo_mensagem(%s, now() - interval '1 day', 'A', 'B', true)$q$,
    current_setting('sai.m_nota')), '40001');
select teste.ok('SAI04g modelo editado deixa de ser de fábrica',
  not (public.salvar_modelo_mensagem(current_setting('sai.m_nota')::bigint,
         teste.sai_versao('modelos_mensagem', current_setting('sai.m_nota')::bigint)::timestamptz,
         '[{{registro.numero}}] Nova nota', 'Nota pública em {{registro.numero}}: {{link}}', true) ->> 'de_fabrica')::boolean);
select teste.ok('SAI04h restaurar volta ao texto de fábrica',
  (public.restaurar_modelo_mensagem(current_setting('sai.m_nota')::bigint,
     teste.sai_versao('modelos_mensagem', current_setting('sai.m_nota')::bigint)::timestamptz) ->> 'de_fabrica')::boolean);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.erro('SAI04i a guarda do modelo vale também para o dono',
  format($q$do $x$ begin update public.modelos_mensagem set corpo = 'Veja {{nota_interna}}' where id = %s;
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('sai.m_nota')), '23514');
select teste.ok('SAI04j o despacho lê os modelos ativos de registro, sem os de conta',
  jsonb_array_length(privado.modelos_ativos()) >= 16
  and not exists (select 1 from jsonb_array_elements(privado.modelos_ativos()) m where m ->> 'codigo' like 'conta\_%'));
select teste.ok('SAI04k o e-mail de conta lê o modelo de conta, e só ele',
  (privado.modelo_de_conta('conta_troca_email') ->> 'corpo') like '%{{link}}%'
  and privado.modelo_de_conta('nota_publica_email') is null);

-- ---------------------------------------------------------------------
-- SAI05: guarda do destino, também para o dono (RF-X01; Prova 17). Se o
-- ataque passar, o efeito é desfeito.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('SAI05a IP literal privado recusado pela RPC',
  $q$do $x$ begin perform public.criar_webhook_saida(gen_random_uuid(), 'Ataque SAI', 'https://10.1.2.3/hook', -- scan-secrets:allow (faixa reservada, caso de teste)
    array['incidente.criado'], '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('SAI05b localhost recusado pela RPC',
  $q$do $x$ begin perform public.criar_webhook_saida(gen_random_uuid(), 'Ataque SAI', 'https://localhost/hook',
    array['incidente.criado'], '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('SAI05c porta fora da 443 recusada pela RPC',
  $q$do $x$ begin perform public.criar_webhook_saida(gen_random_uuid(), 'Ataque SAI', 'https://hooks.exemplo.com.br:8443/hook',
    array['incidente.criado'], '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('SAI05d credencial na URL recusada pela RPC',
  $q$do $x$ begin perform public.criar_webhook_saida(gen_random_uuid(), 'Ataque SAI', 'https://usuario@hooks.exemplo.com.br/hook', -- scan-secrets:allow (credencial fictícia, caso de teste)
    array['incidente.criado'], '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('SAI05e loopback IPv6 recusado pela RPC',
  $q$do $x$ begin perform public.criar_webhook_saida(gen_random_uuid(), 'Ataque SAI', 'https://[::1]/hook',
    array['incidente.criado'], '{}', decode(repeat('ab', 65), 'hex'), decode(repeat('01', 12), 'hex'), 1::smallint, 'abcd');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.erro('SAI05f edição para o endereço de metadados recusada pela RPC',
  format($q$do $x$ begin perform public.salvar_webhook_saida(%s, %L, 'Webhook SAI', 'https://169.254.169.254/latest', -- scan-secrets:allow (faixa reservada, caso de teste)
    array['incidente.criado'], '{}');
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$,
    current_setting('sai.w1id'), teste.sai_versao('webhooks_saida', current_setting('sai.w1id')::bigint)), '23514');
reset role;
select set_config('request.jwt.claims', '', false);
select teste.erro('SAI05g o dono não troca o destino para a rede interna',
  format($q$do $x$ begin update public.webhooks_saida set url = 'https://192.168.0.10/hook' where id = %s; -- scan-secrets:allow (faixa reservada, caso de teste)
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, current_setting('sai.w1id')), '23514');
select teste.erro('SAI05h o dono não cria assinatura para o loopback',
  $q$do $x$ begin insert into public.webhooks_saida (nome, url, segredo_cifrado, segredo_nonce, eventos)
    values ('Dono SAI', 'https://127.0.0.1/hook', '\xab', decode(repeat('01', 12), 'hex'), array['incidente.criado']);
    raise exception 'gravou' using errcode = 'P0001'; end $x$$q$, '23514');
select teste.ok('SAI05i destino público continua aceito pelo dono',
  teste.exec(format($q$update public.webhooks_saida set url = 'https://hooks.exemplo.com.br/sai' where id = %s$q$,
                    current_setting('sai.w1id'))) = 1);

-- ---------------------------------------------------------------------
-- SAI06: regras de notificação (RF-X14)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('SAI06a aviso de nota privada por e-mail recusado',
  $q$select public.salvar_regra_notificacao(null, null, 'Privada SAI', 'incidente', 'nota_privada', array['responsavel'],
    array['email'], true)$q$, '23514');
select teste.erro('SAI06b tarefa filha não avisa a solicitante',
  $q$select public.salvar_regra_notificacao(null, null, 'Filha SAI', 'tarefa_incidente', 'criado', array['solicitante'],
    array['app'], true)$q$, '23514');
select teste.erro('SAI06c regra sem canal recusada',
  $q$select public.salvar_regra_notificacao(null, null, 'Vazia SAI', 'incidente', 'criado', array['solicitante'], '{}', true)$q$,
  '22023');
select set_config('sai.r', public.salvar_regra_notificacao(null, null, 'Regra SAI', 'incidente', 'criado',
  array['solicitante'], array['app', 'email'], true)::text, false);
select set_config('sai.rid', current_setting('sai.r')::jsonb ->> 'id', false);
select set_config('sai.r', public.salvar_regra_notificacao(current_setting('sai.rid')::bigint,
  teste.sai_versao('regras_notificacao', current_setting('sai.rid')::bigint)::timestamptz, 'Regra SAI', 'incidente',
  'criado', array['solicitante'], array['app', 'email'], false)::text, false);
select teste.ok('SAI06d desativar grava quando e quem',
  (current_setting('sai.r')::jsonb ->> 'desativada_por') = 'Pessoa SAI 01'
  and (current_setting('sai.r')::jsonb ->> 'desativada_em') is not null
  and not (current_setting('sai.r')::jsonb ->> 'ativo')::boolean);
select teste.erro('SAI06e versão velha recusada',
  format($q$select public.salvar_regra_notificacao(%s, now() - interval '1 day', 'Regra SAI', 'incidente', 'criado',
    array['solicitante'], array['app'], true)$q$, current_setting('sai.rid')), '40001');
select teste.ok('SAI06f reativar limpa quem desativou',
  (public.salvar_regra_notificacao(current_setting('sai.rid')::bigint,
     teste.sai_versao('regras_notificacao', current_setting('sai.rid')::bigint)::timestamptz, 'Regra SAI', 'incidente',
     'criado', array['solicitante'], array['app', 'email'], true) -> 'desativada_por') = 'null'::jsonb);
reset role;
select set_config('request.jwt.claims', '', false);

-- ---------------------------------------------------------------------
-- SAI07: enfileirar, reservar e concluir a entrega (RF-X06 a RF-X09)
-- ---------------------------------------------------------------------
insert into public.webhooks_saida (nome, url, segredo_cifrado, segredo_nonce, eventos, estado) values
 ('Desativada SAI', 'https://hooks.exemplo.com.br/off', '\xab', decode(repeat('01', 12), 'hex'), array['incidente.criado'],
  'desativada'),
 ('Requisição SAI', 'https://hooks.exemplo.com.br/req', '\xab', decode(repeat('01', 12), 'hex'), array['requisicao.criada'],
  'ativa'),
 ('Vinte SAI', 'https://hooks.exemplo.com.br/vinte', '\xab', decode(repeat('01', 12), 'hex'), array['incidente.criado'],
  'ativa'),
 ('Antiga SAI', 'https://hooks.exemplo.com.br/antiga', '\xab', decode(repeat('01', 12), 'hex'), array['incidente.criado'],
  'ativa');
select set_config('sai.w_' || x.k, (select id::text from public.webhooks_saida where nome = x.n), false)
  from (values ('off', 'Desativada SAI'), ('req', 'Requisição SAI'), ('vinte', 'Vinte SAI'), ('antiga', 'Antiga SAI')) x (k, n);
-- Só W1 assina o incidente nesta etapa: as outras duas ativas pausam.
update public.webhooks_saida set estado = 'desativada' where nome in ('Vinte SAI', 'Antiga SAI');
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, id_evento) values
 (current_setting('sai.t_inc')::bigint, 'criado', 'publica', 'Criado SAI', '{}', 'ab000000-0000-0000-0000-0000000000e1'),
 (current_setting('sai.t_inc')::bigint, 'estado_alterado', 'publica', 'Resolvido SAI', '{"para": "resolvido"}',
  'ab000000-0000-0000-0000-0000000000e2'),
 (current_setting('sai.t_inc')::bigint, 'nota_privada', 'interna', 'Nota privada SAI', '{}',
  'ab000000-0000-0000-0000-0000000000e3'),
 (current_setting('sai.t_sens')::bigint, 'criado', 'publica', 'Criado sensível SAI', '{}',
  'ab000000-0000-0000-0000-0000000000e4');
insert into public.eventos_atividade (tarefa_id, tipo_evento, visibilidade, resumo, dados, id_evento, lote_demo_id) values
 (current_setting('sai.t_demo')::bigint, 'criado', 'publica', 'Criado demo SAI', '{}',
  'ab000000-0000-0000-0000-0000000000e5', :'lote');
create function pg_temp.ev(p text) returns bigint language sql as $$
  select id from public.eventos_atividade where id_evento = ('ab000000-0000-0000-0000-0000000000' || p)::uuid;
$$;
-- A chamada com efeito vai antes, num set_config: o Postgres não garante a
-- ordem dos termos de um and (AGENTS.md).
select set_config('sai.x', privado.enfileirar_webhooks(pg_temp.ev('e1'))::text, false);
select teste.ok('SAI07a o evento vai só para a assinatura ativa que assina evento e tipo',
  current_setting('sai.x') = '1'
  and (select count(*) from public.entregas_webhook where id_evento = 'ab000000-0000-0000-0000-0000000000e1') = 1
  and (select webhook_id from public.entregas_webhook where id_evento = 'ab000000-0000-0000-0000-0000000000e1')
      = current_setting('sai.w1id')::bigint);
select teste.ok('SAI07b reexecutar não duplica', privado.enfileirar_webhooks(pg_temp.ev('e1')) = 0);
select teste.ok('SAI07c a carga é a projeção pública, sem descrição',
  (select carga ?& array['numero', 'tipo', 'titulo', 'estado', 'prioridade', 'grupo', 'atualizado_em']
          and not carga ? 'descricao' and carga ->> 'titulo' = 'INC SAI' and carga ->> 'grupo' = 'Suporte SAI'
     from public.entregas_webhook where id_evento = 'ab000000-0000-0000-0000-0000000000e1'));
select set_config('sai.x', privado.enfileirar_webhooks(pg_temp.ev('e2'))::text, false);
select teste.ok('SAI07d estado resolvido vira incidente.resolvido',
  current_setting('sai.x') = '1'
  and (select evento from public.entregas_webhook where id_evento = 'ab000000-0000-0000-0000-0000000000e2')
      = 'incidente.resolvido');
select set_config('sai.x', (privado.enfileirar_webhooks(pg_temp.ev('e3')) + privado.enfileirar_webhooks(pg_temp.ev('e4'))
  + privado.enfileirar_webhooks(pg_temp.ev('e5')))::text, false);
select teste.ok('SAI07e nota privada, registro sensível e lote de demonstração não saem',
  current_setting('sai.x') = '0'
  and not exists (select 1 from public.entregas_webhook where id_evento in ('ab000000-0000-0000-0000-0000000000e3',
    'ab000000-0000-0000-0000-0000000000e4', 'ab000000-0000-0000-0000-0000000000e5')));
select teste.ok('SAI07f o mapa dos eventos segue o catálogo',
  privado.evento_de_webhook('incidente', 'atribuido', '{}') = 'incidente.atualizado'
  and privado.evento_de_webhook('incidente', 'estado_alterado', '{"para": "fechado"}') = 'incidente.fechado'
  and privado.evento_de_webhook('mudanca', 'estado_alterado', '{"para": "agendada"}') = 'mudanca.agendada'
  and privado.evento_de_webhook('mudanca', 'estado_alterado', '{"para": "implementacao"}') is null
  and privado.evento_de_webhook('requisicao', 'criado', '{}') = 'requisicao.criada'
  and privado.evento_de_webhook('incidente', 'nota_privada', '{}') is null
  and privado.evento_de_webhook('incidente', 'sla_alerta', '{}') is null);
select set_config('sai.reservadas', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from
  privado.reservar_entregas_webhook(100, 120) r where r.webhook_id = current_setting('sai.w1id')::bigint)::text, false);
select teste.ok('SAI07g a reserva leva o segredo cifrado, o anterior e o identificador do AAD',
  jsonb_array_length(current_setting('sai.reservadas')::jsonb) = 2
  and (select bool_and((r ->> 'identificador') = 'ab000000-0000-0000-0000-0000000000a1' and (r ->> 'tentativas') = '1'
                       and r ->> 'segredo_cifrado' is not null and r ->> 'anterior_cifrado' is not null)
         from jsonb_array_elements(current_setting('sai.reservadas')::jsonb) r)
  and (select count(*) from public.entregas_webhook where webhook_id = current_setting('sai.w1id')::bigint
          and estado = 'enviando') = 2);
select set_config('sai.e1', (select id::text from public.entregas_webhook where id_evento = 'ab000000-0000-0000-0000-0000000000e1'), false);
select set_config('sai.e2', (select id::text from public.entregas_webhook where id_evento = 'ab000000-0000-0000-0000-0000000000e2'), false);
select set_config('sai.x', privado.concluir_entrega_webhook(current_setting('sai.e2')::bigint, 'devolvida', null, null, null)::text, false);
select teste.ok('SAI07h devolvida volta a pendente sem gastar a tentativa',
  (current_setting('sai.x')::jsonb ->> 'concluiu')::boolean
  and (select estado = 'pendente' and tentativas = 0 from public.entregas_webhook where id = current_setting('sai.e2')::bigint));
select set_config('sai.x', privado.concluir_entrega_webhook(current_setting('sai.e1')::bigint, 'falhou', 503, 'indisponível',
  now() + interval '1 minute')::text, false);
select teste.ok('SAI07i falhou agenda a próxima e não conta falha seguida',
  (current_setting('sai.x')::jsonb ->> 'concluiu')::boolean
  and (select estado = 'falhou' and status_http = 503 and proxima_tentativa_em > now()
         from public.entregas_webhook where id = current_setting('sai.e1')::bigint)
  and (select falhas_consecutivas = 0 from public.webhooks_saida where id = current_setting('sai.w1id')::bigint));
select teste.ok('SAI07j só conclui linha em enviando',
  not (privado.concluir_entrega_webhook(current_setting('sai.e1')::bigint, 'entregue', 200, null, null) ->> 'concluiu')::boolean);
select teste.erro('SAI07k resultado fora da lista recusado',
  format($q$select privado.concluir_entrega_webhook(%s, 'ok', 200, null, null)$q$, current_setting('sai.e1')), '22023');
update public.entregas_webhook set proxima_tentativa_em = now() where id = current_setting('sai.e1')::bigint;
select set_config('sai.x', (select count(*) from privado.reservar_entregas_webhook(100, 120) r
  where r.id = current_setting('sai.e1')::bigint)::text, false);
select set_config('sai.y', privado.concluir_entrega_webhook(current_setting('sai.e1')::bigint, 'entregue', 204, null, null)::text, false);
select teste.ok('SAI07l entregue zera as falhas e marca o sucesso',
  current_setting('sai.x') = '1' and (current_setting('sai.y')::jsonb ->> 'concluiu')::boolean
  and (select estado = 'entregue' and entregue_em is not null and tentativas = 2
         from public.entregas_webhook where id = current_setting('sai.e1')::bigint)
  and (select ultimo_sucesso_em is not null and falhas_consecutivas = 0
         from public.webhooks_saida where id = current_setting('sai.w1id')::bigint));
-- Desativação por falhas (RN-597): vinte seguidas, ou 72 horas sem sucesso.
update public.webhooks_saida set estado = 'ativa', falhas_consecutivas = 19
 where id = current_setting('sai.w_vinte')::bigint;
update public.webhooks_saida set estado = 'ativa', ativado_em = now() - interval '73 hours'
 where id = current_setting('sai.w_antiga')::bigint;
insert into public.entregas_webhook (webhook_id, evento, tarefa_id, carga, estado, tentativas)
select w.id, 'incidente.criado', current_setting('sai.t_inc')::bigint, '{}', 'enviando', 1
  from public.webhooks_saida w where w.id in (current_setting('sai.w_vinte')::bigint, current_setting('sai.w_antiga')::bigint,
                                               current_setting('sai.w_off')::bigint);
select set_config('sai.x', privado.concluir_entrega_webhook((select id from public.entregas_webhook
  where webhook_id = current_setting('sai.w_vinte')::bigint), 'dead_letter', 500, 'erro', null)::text, false);
select teste.ok('SAI07m a vigésima falha seguida desativa a assinatura e avisa a administração',
  (current_setting('sai.x')::jsonb ->> 'desativou')::boolean
  and (select estado = 'desativada_por_falhas' and falhas_consecutivas = 20
         from public.webhooks_saida where id = current_setting('sai.w_vinte')::bigint)
  and exists (select 1 from public.fila_envios where tipo_evento = 'webhook.desativado' and destinatario_id = :'adm'
                and corpo like '%Vinte SAI%'));
select set_config('sai.x', privado.concluir_entrega_webhook((select id from public.entregas_webhook
  where webhook_id = current_setting('sai.w_antiga')::bigint), 'falhou', 500, 'erro', now() + interval '1 minute')::text, false);
select teste.ok('SAI07n 72 horas sem sucesso desativam já na primeira falha',
  (current_setting('sai.x')::jsonb ->> 'desativou')::boolean
  and (select estado = 'desativada_por_falhas' from public.webhooks_saida where id = current_setting('sai.w_antiga')::bigint));
update public.entregas_webhook set estado = 'pendente', proxima_tentativa_em = now()
 where webhook_id = current_setting('sai.w_off')::bigint;
select teste.ok('SAI07o a reserva não pega entrega de assinatura desativada',
  (select count(*) from privado.reservar_entregas_webhook(100, 120) r
    where r.webhook_id = current_setting('sai.w_off')::bigint) = 0);
-- Reenvio (RF-X16): a entrega da desativada vai a dead_letter.
update public.entregas_webhook set estado = 'dead_letter', carga = '{"antiga": true}'
 where webhook_id = current_setting('sai.w_vinte')::bigint;
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.ok('SAI07p reenviar devolve a entrega à fila',
  (public.reenviar_entrega_webhook((select (e ->> 'id')::bigint
     from jsonb_array_elements(public.ler_entregas_webhook(current_setting('sai.w_vinte')::bigint, 'dead_letter')) e limit 1))
   ->> 'estado') = 'pendente');
select teste.erro('SAI07q entrega pendente não é reenviável',
  format($q$select public.reenviar_entrega_webhook(%s)$q$, current_setting('sai.e2')), '23514');
select teste.erro('SAI07r reenvio em lote acima de 30 dias recusado',
  format($q$select public.reenviar_dead_letter_webhook(%s, now() - interval '31 days', now())$q$,
    current_setting('sai.w_vinte')), '22023');
select teste.ok('SAI07s reenvio em lote sem dead letter devolve zero',
  (public.reenviar_dead_letter_webhook(current_setting('sai.w_vinte')::bigint, now() - interval '1 day',
     now() + interval '1 hour') ->> 'reenviadas')::integer = 0);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('SAI07t o reenvio refaz a carga pela projeção, nunca a de quem chama',
  (select carga ->> 'titulo' = 'INC SAI' and not carga ? 'antiga' and estado = 'pendente'
     from public.entregas_webhook where webhook_id = current_setting('sai.w_vinte')::bigint));
select teste.ok('SAI07u o reenvio vira ACAO na trilha',
  exists (select 1 from public.auditoria where operacao = 'ACAO' and acao = 'entrega_de_webhook_reenviada' and ator_id = :'adm'));

-- ---------------------------------------------------------------------
-- SAI08: recifragem (RF-X11, PEND-093)
-- ---------------------------------------------------------------------
select set_config('sai.recifrar', (select coalesce(jsonb_agg(s), '[]') from privado.segredos_a_recifrar(2, 500) s
  where s ->> 'chave' = 'ab000000-0000-0000-0000-0000000000a1')::text, false);
select teste.ok('SAI08a o vigente e o anterior em vigor do webhook vêm com o identificador como chave',
  (select array_agg(s ->> 'coluna' order by s ->> 'coluna') from jsonb_array_elements(current_setting('sai.recifrar')::jsonb) s)
  = array['segredo_anterior_cifrado', 'segredo_cifrado']);
select teste.ok('SAI08b nonce antigo diferente não grava (a troca vence a recifragem)',
  not privado.regravar_segredo('webhooks_saida', 'segredo_cifrado', 'ab000000-0000-0000-0000-0000000000a1',
        decode(repeat('09', 12), 'hex'), decode(repeat('ef', 65), 'hex'), decode(repeat('03', 12), 'hex'), 2));
select set_config('sai.x', privado.regravar_segredo('webhooks_saida', 'segredo_cifrado', 'ab000000-0000-0000-0000-0000000000a1',
  decode(repeat('02', 12), 'hex'), decode(repeat('ef', 65), 'hex'), decode(repeat('03', 12), 'hex'), 2)::text, false);
select teste.ok('SAI08c com o nonce da linha grava a versão nova',
  current_setting('sai.x')::boolean
  and (select versao_chave = 2 and segredo_nonce = decode(repeat('03', 12), 'hex')
         from public.webhooks_saida where identificador = 'ab000000-0000-0000-0000-0000000000a1')
  and not exists (select 1 from privado.segredos_a_recifrar(2, 500) s
                   where s ->> 'chave' = 'ab000000-0000-0000-0000-0000000000a1' and s ->> 'coluna' = 'segredo_cifrado'));
select teste.erro('SAI08d coluna fora da lista recusada',
  $q$select privado.regravar_segredo('perfis', 'email', '1', '\x00', '\x00', decode(repeat('03', 12), 'hex'), 2)$q$, '22023');
select teste.ok('SAI08e a recifragem não mexe na trava do painel além da troca do segredo',
  (select segredo_final = 'novo' from public.webhooks_saida where identificador = 'ab000000-0000-0000-0000-0000000000a1'));

-- ---------------------------------------------------------------------
-- SAI09: registros de entregas e de chamadas sem conteúdo (RF-X17 a RF-X19)
-- ---------------------------------------------------------------------
select set_config('sai.origem', (select min(id)::text from public.origens_integracao), false);
insert into public.entregas_recebidas (origem_id, corpo, tamanho_bytes, ip, estado, erro)
values (current_setting('sai.origem')::bigint, '{"segredo": "conteudo SAI"}', 26, '203.0.113.9', 'erro', 'falhou SAI'); -- scan-secrets:allow (faixa de documentação)
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.ok('SAI09a o registro de entregas mostra quem recebeu, sem endereço, assunto nem corpo',
  exists (select 1 from jsonb_array_elements(public.ler_registro_de_entregas('email', null, 200)) f
           where f ->> 'destinatario' = 'Pessoa SAI 01' and f ->> 'tipo_evento' = 'webhook.desativado')
  and not exists (select 1 from jsonb_array_elements(public.ler_registro_de_entregas(null, null, 200)) f
                   where f ?| array['destino', 'assunto', 'corpo']));
select teste.ok('SAI09b as chamadas recebidas saem sem corpo nem IP',
  exists (select 1 from jsonb_array_elements(public.ler_chamadas_de_origem(current_setting('sai.origem')::bigint, true)) c
           where c ->> 'erro' = 'falhou SAI')
  and not exists (select 1 from jsonb_array_elements(public.ler_chamadas_de_origem(current_setting('sai.origem')::bigint)) c
                   where c ?| array['corpo', 'ip']));
select teste.ok('SAI09c as entregas do webhook saem sem a carga',
  jsonb_array_length(public.ler_entregas_webhook(current_setting('sai.w1id')::bigint)) = 2
  and not exists (select 1 from jsonb_array_elements(public.ler_entregas_webhook(current_setting('sai.w1id')::bigint)) e
                   where e ? 'carga'));
select teste.erro('SAI09d origem inexistente', $q$select public.ler_chamadas_de_origem(-1)$q$, 'P0002');
select teste.erro('SAI09e webhook inexistente', $q$select public.ler_entregas_webhook(-1)$q$, 'P0002');
reset role;
select set_config('request.jwt.claims', '', false);
