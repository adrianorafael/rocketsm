-- =====================================================================
-- Spec 0011: pessoas, grupos, papéis e sessões no servidor (ADM01 em
-- diante). Estrutura organizacional, pedidos de conta e a etapa `contas`,
-- papéis com as guardas, grupos com hierarquia e finalidade, membros,
-- acesso por tipo e sensível, consultas, "por que vê" e o corte de
-- sessões. Migrações 20261211100000 a 20261211100200. Roda por último, só
-- no modo de migrações e só se as migrações existem. Recebe
-- tests/fixtures/administracao-casos.json (administracao_casos), o mesmo
-- arquivo do Vitest. Fixtures próprias, com o prefixo ad000000 nos UUIDs.
--
-- Prova 13 (provar-regressao.sh, CT-U16) espera que, sem a migração
-- 20261211100200 (a sessão anterior ao corte continua valendo), falhem
-- daqui só as ADM14.
-- =====================================================================
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
\set adm    'ad000000-0000-0000-0000-000000000001'
\set adm2   'ad000000-0000-0000-0000-000000000002'
\set aud    'ad000000-0000-0000-0000-000000000003'
\set coord  'ad000000-0000-0000-0000-000000000004'
\set ag     'ad000000-0000-0000-0000-000000000005'
\set sol    'ad000000-0000-0000-0000-000000000006'
\set alvo   'ad000000-0000-0000-0000-000000000007'
\set chefe  'ad000000-0000-0000-0000-000000000008'
\set sub    'ad000000-0000-0000-0000-000000000009'
\set resp   'ad000000-0000-0000-0000-00000000000a'
\set fora   'ad000000-0000-0000-0000-00000000000b'
\set novo   'ad000000-0000-0000-0000-00000000000c'
\set novo2  'ad000000-0000-0000-0000-00000000000d'

reset role;
select set_config('request.jwt.claims', '', false);
select set_config('adm.casos', :'administracao_casos', false);
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- Claims com o instante de início da sessão (amr) e, se dado, o session_id.
-- Spec 0021: p_totp (opcional) acrescenta ao amr o método totp com esse
-- horário; sem ele, o amr é o de antes.
create function teste.como_sessao(p_uid text, p_inicio double precision, p_sessao text default null,
                                  p_totp double precision default null) returns void
language sql as $$
  select set_config('request.jwt.claims',
    (jsonb_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal2')
     || case when p_inicio is null then '{}'::jsonb
             else jsonb_build_object('amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', p_inicio)) -- scan-secrets:allow (nome do método do amr)
                  || case when p_totp is null then '[]'::jsonb
                          else jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', p_totp)) end) end
     || case when p_sessao is null then '{}'::jsonb else jsonb_build_object('session_id', p_sessao) end)::text, false);
$$;
grant execute on function teste.como_sessao(text, double precision, text, double precision) to public;

-- ---------------------------------------------------------------------
-- ADM01: paridade com a porta TypeScript (CT-U08)
-- ---------------------------------------------------------------------
create function pg_temp.papeis_ok(p_entrada jsonb, p_esperado jsonb) returns boolean language plpgsql as $$
declare v text[];
begin
  v := privado.papeis_validos(array(select jsonb_array_elements_text(p_entrada)));
  return jsonb_typeof(p_esperado) = 'array' and v = array(select jsonb_array_elements_text(p_esperado));
exception when sqlstate '22023' then
  return jsonb_typeof(p_esperado) = 'null';
end $$;
create function pg_temp.pessoa(p text) returns uuid language sql immutable as $$
  select ('ad0000ff-0000-0000-0000-' || lpad(substr(p, 2), 12, '0'))::uuid;
$$;

select teste.ok('ADM01.p' || n || ' papéis: ' || (c ->> 'nome'), pg_temp.papeis_ok(c -> 'entrada', c -> 'esperado'))
  from jsonb_array_elements(current_setting('adm.casos')::jsonb -> 'papeis') with ordinality x (c, n);
select teste.ok('ADM01.c' || n || ' ciclo: ' || (c ->> 'nome'),
  privado.gestor_cria_ciclo(pg_temp.pessoa(c ->> 'pessoa'),
                            array(select pg_temp.pessoa(e) from jsonb_array_elements_text(c -> 'cadeia') e))
  = (c ->> 'ciclo')::boolean)
  from jsonb_array_elements(current_setting('adm.casos')::jsonb -> 'ciclos') with ordinality x (c, n);
select teste.ok('ADM01.h' || n || ' hierarquia: ' || (c ->> 'nome'),
  privado.hierarquia_de_grupo_valida((c ->> 'temPai')::boolean, (c ->> 'paiTemPai')::boolean, (c ->> 'paiAtivo')::boolean,
                                     (c ->> 'temFilhos')::boolean) = (c ->> 'valida')::boolean)
  from jsonb_array_elements(current_setting('adm.casos')::jsonb -> 'hierarquia') with ordinality x (c, n);
select teste.ok('ADM01.z o convite recusa a combinação pela restrição da tabela',
  exists (select 1 from pg_constraint where conname = 'ck_convites_usuario_combinam'));

-- ---------------------------------------------------------------------
-- Fixtures: pessoas, grupos, um item sensível e registros
-- ---------------------------------------------------------------------
insert into auth.users (id, email)
select u::uuid, 'adm' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'adm2', :'aud', :'coord', :'ag', :'sol', :'alvo', :'chefe', :'sub', :'resp', :'fora',
                    :'novo', :'novo2']) u;
insert into public.perfis (id, nome, email)
select u::uuid, 'Pessoa ADM ' || right(u, 2), 'adm' || right(u, 2) || '@exemplo.invalid' -- scan-secrets:allow (fixture fictícia)
  from unnest(array[:'adm', :'adm2', :'aud', :'coord', :'ag', :'sol', :'alvo', :'chefe', :'sub', :'resp', :'fora']) u;
insert into public.papeis_usuario (usuario_id, papel) values
 (:'adm', 'administrador'), (:'adm2', 'administrador'), (:'aud', 'auditor'), (:'coord', 'coordenador'),
 (:'ag', 'agente'), (:'alvo', 'agente'), (:'resp', 'agente'), (:'fora', 'agente');
insert into public.grupos (nome) values ('Rede ADM'), ('Outro ADM'), ('Restrito ADM'), ('Fechar ADM');
insert into public.grupos (nome, finalidade) values ('Aprova ADM', 'aprovacao');
insert into public.grupos (nome, pai_id, visivel_para_grupo_pai) select 'Filho ADM', id, true from public.grupos where nome = 'Rede ADM';
update public.grupos set restrito = true where nome = 'Restrito ADM';
select set_config('adm.g_' || x.k, (select id::text from public.grupos where nome = x.n), false)
  from (values ('rede', 'Rede ADM'), ('outro', 'Outro ADM'), ('restrito', 'Restrito ADM'), ('fechar', 'Fechar ADM'),
               ('aprova', 'Aprova ADM'), ('filho', 'Filho ADM')) x (k, n);
insert into public.membros_grupo (grupo_id, usuario_id, eh_coordenador) values
 (current_setting('adm.g_rede')::bigint, :'coord', true), (current_setting('adm.g_filho')::bigint, :'ag', false),
 (current_setting('adm.g_fechar')::bigint, :'resp', false), (current_setting('adm.g_restrito')::bigint, :'coord', true),
 (current_setting('adm.g_outro')::bigint, :'fora', false);
begin;
insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id, responsavel_id)
values ('incidente', 'novo', 'INC ADM filho', 'Impressora parada ADM', 'P3', :'sol', current_setting('adm.g_filho')::bigint, null),
       ('incidente', 'novo', 'INC ADM fechar', 'Monitor piscando ADM', 'P3', :'sol', current_setting('adm.g_fechar')::bigint, :'resp');
insert into public.incidentes (id) select id from public.tarefas where titulo in ('INC ADM filho', 'INC ADM fechar');
commit;
select set_config('adm.inc_filho', (select numero from public.tarefas where titulo = 'INC ADM filho'), false);
insert into public.itens_catalogo (nome, sensivel, grupo_restrito_id)
values ('Item sensível ADM', true, current_setting('adm.g_restrito')::bigint);
insert into public.itens_catalogo (nome) values ('Item comum ADM');
select set_config('adm.i_sens', (select id::text from public.itens_catalogo where nome = 'Item sensível ADM'), false);
select set_config('adm.i_comum', (select id::text from public.itens_catalogo where nome = 'Item comum ADM'), false);
insert into auth.sessions (user_id, created_at) values
 (:'alvo', now() - interval '2 hours'), (:'alvo', now() - interval '1 hour'), (:'ag', now() - interval '1 hour');
select set_config('adm.sessao_velha', (select id::text from auth.sessions where user_id = :'alvo' order by created_at limit 1), false);

-- ---------------------------------------------------------------------
-- ADM02: quem grava e por onde (RF-U19)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'ag', 'aal2');
select teste.erro('ADM02a agente não grava estrutura',
  $q$select public.salvar_departamento(null, null, 'Depto do agente', null, true)$q$, '42501');
select teste.como(:'aud', 'aal2');
select teste.erro('ADM02b auditor não grava estrutura',
  $q$select public.salvar_localizacao(null, null, 'Local do auditor', true)$q$, '42501');
select teste.erro('ADM02c auditor não desativa pessoa',
  $q$select public.desativar_usuario('ad000000-0000-0000-0000-000000000005')$q$, '42501');
select set_config('request.jwt.claims', '', false);
select teste.erro('ADM02d sem sessão não grava',
  $q$select public.salvar_localizacao(null, null, 'Local sem sessao', true)$q$, '42501');
select teste.como(:'adm', 'aal2');
select teste.erro('ADM02e escrita direta em departamentos recusada pelos privilégios',
  $q$insert into public.departamentos (nome) values ('Direto')$q$, '42501');
select teste.erro('ADM02f escrita direta em convites recusada',
  $q$insert into public.convites_usuario (email, nome, modo, criado_por) values ('x@exemplo.invalid', 'X', 'cadastro', 'ad000000-0000-0000-0000-000000000001')$q$, '42501'); -- scan-secrets:allow (fixture fictícia)
select teste.erro('ADM02g escrita direta em pedidos de conta recusada',
  $q$insert into public.pendencias_contas (tipo, usuario_id) values ('banir', 'ad000000-0000-0000-0000-000000000005')$q$, '42501');
select teste.erro('ADM02h a sessão não chama as funções da etapa contas',
  $q$select * from privado.reservar_convites(10, 60)$q$, '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = array['administrador'];
set role authenticated;
select teste.como(:'adm', 'aal1');
select teste.erro('ADM02i administrador em aal1 com MFA exigido não grava',
  $q$select public.salvar_localizacao(null, null, 'Local aal1', true)$q$, '42501');
select teste.erro('ADM02j nem consulta',
  $q$select public.listar_usuarios()$q$, '42501');
reset role;
update public.instalacao set mfa_obrigatorio_papeis = '{}';

-- ---------------------------------------------------------------------
-- ADM03: estrutura organizacional (RF-U06)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.d_ti', (public.salvar_departamento(null, null, ' TI ADM ', :'chefe', true) ->> 'id'), false);
select set_config('adm.l_sp', (public.salvar_localizacao(null, null, 'São Paulo ADM', true) ->> 'id'), false);
select teste.ok('ADM03a administrador cria departamento e localização',
  exists (select 1 from public.departamentos where id = current_setting('adm.d_ti')::bigint and nome = 'TI ADM' and gestor_id = :'chefe')
  and exists (select 1 from public.localizacoes where id = current_setting('adm.l_sp')::bigint));
select teste.erro('ADM03b nome vazio recusado',
  $q$select public.salvar_departamento(null, null, '  ', null, true)$q$, '22023');
select teste.erro('ADM03c versão antiga recusada',
  format($q$select public.salvar_departamento(%s, '2000-01-01', 'TI ADM', null, true)$q$, current_setting('adm.d_ti')), '40001');
reset role;
update public.perfis set ativo = false where id = :'fora';
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('ADM03d gestor de departamento inativo recusado pelo gatilho',
  $q$select public.salvar_departamento(null, null, 'RH ADM', 'ad000000-0000-0000-0000-00000000000b', true)$q$, '23514');
reset role;
update public.perfis set ativo = true where id = :'fora';
select teste.ok('ADM03e departamentos e localizações têm RLS e as restritivas',
  (select bool_and(c.relrowsecurity) from pg_class c
    where c.oid in ('public.departamentos'::regclass, 'public.localizacoes'::regclass, 'public.convites_usuario'::regclass,
                    'public.pendencias_contas'::regclass))
  and (select count(*) from pg_policies where schemaname = 'public'
         and tablename in ('departamentos', 'localizacoes', 'convites_usuario', 'pendencias_contas')
         and (policyname like '%\_mfa' or policyname like '%\_demo\_isolado') and permissive = 'RESTRICTIVE') = 8);

-- ---------------------------------------------------------------------
-- ADM04: dados da pessoa, gestor sem ciclo (RF-U01, RF-324)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.r', (public.salvar_usuario(:'sub', (select atualizado_em from public.perfis where id = :'sub'),
  'Subordinado ADM', '11 9999-0000', 'Analista', current_setting('adm.d_ti')::bigint, current_setting('adm.l_sp')::bigint,
  :'chefe', 'America/Sao_Paulo', true))::text, false);
select teste.ok('ADM04a salva a pessoa com departamento, localização e gestor; o texto acompanha',
  exists (select 1 from public.perfis where id = :'sub' and nome = 'Subordinado ADM' and departamento = 'TI ADM'
            and localidade = 'São Paulo ADM' and gestor_id = :'chefe' and vip and fuso = 'America/Sao_Paulo'));
select teste.erro('ADM04b o subordinado não vira gestor do próprio gestor (ciclo)',
  format($q$select public.salvar_usuario('ad000000-0000-0000-0000-000000000008', %L, 'Chefe ADM', null, null, null, null,
    'ad000000-0000-0000-0000-000000000009', null, false)$q$, (select atualizado_em from public.perfis where id = :'chefe')), '23514');
select teste.erro('ADM04c a pessoa não é gestora de si',
  format($q$select public.salvar_usuario('ad000000-0000-0000-0000-000000000008', %L, 'Chefe ADM', null, null, null, null,
    'ad000000-0000-0000-0000-000000000008', null, false)$q$, (select atualizado_em from public.perfis where id = :'chefe')), '23514');
select teste.erro('ADM04d fuso desconhecido recusado',
  format($q$select public.salvar_usuario('ad000000-0000-0000-0000-000000000008', %L, 'Chefe ADM', null, null, null, null,
    null, 'Lua/Base', false)$q$, (select atualizado_em from public.perfis where id = :'chefe')), '22023');
select teste.erro('ADM04e versão antiga recusada',
  $q$select public.salvar_usuario('ad000000-0000-0000-0000-000000000008', '2000-01-01', 'Chefe ADM', null, null, null, null,
    null, null, false)$q$, '40001');
select set_config('adm.r', (public.salvar_departamento(current_setting('adm.d_ti')::bigint,
  (select atualizado_em from public.departamentos where id = current_setting('adm.d_ti')::bigint), 'Tecnologia ADM', :'chefe', true))::text, false);
select teste.ok('ADM04f renomear o departamento acompanha o texto de quem está ligado',
  exists (select 1 from public.perfis where id = :'sub' and departamento = 'Tecnologia ADM'));
reset role;
select teste.erro('ADM04g o gatilho recusa o ciclo também na escrita direta do dono',
  format($q$update public.perfis set gestor_id = %L where id = %L$q$, :'sub', :'chefe'), '23514');

-- ---------------------------------------------------------------------
-- ADM05: pedido de conta (RF-U02, RF-321, RF-322)
-- ---------------------------------------------------------------------
update public.instalacao set convites_ativos = false;
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('adm.r', public.convidar_usuario('Novo ADM', ' NOVO.adm@Exemplo.invalid ', null, null, -- scan-secrets:allow (fixture fictícia)
  current_setting('adm.d_ti')::bigint, null, :'chefe', null, false, array['agente'],
  jsonb_build_array(jsonb_build_object('grupo_id', current_setting('adm.g_rede')::bigint, 'coordenador', false)), false)::text, false);
select set_config('adm.cv1', current_setting('adm.r')::jsonb ->> 'id', false);
select teste.ok('ADM05a convites desligados: o pedido vai em modo cadastro',
  current_setting('adm.r')::jsonb ->> 'modo' = 'cadastro'
  and exists (select 1 from public.convites_usuario where id = current_setting('adm.cv1')::bigint
               and email = 'novo.adm@exemplo.invalid' and estado = 'pendente')); -- scan-secrets:allow (fixture fictícia)
select teste.erro('ADM05b e-mail de perfil existente recusado',
  $q$select public.convidar_usuario('Outro', 'ADM05@exemplo.invalid', null, null, null, null, null, null, false, '{}', null, false)$q$, '23505'); -- scan-secrets:allow (fixture fictícia)
select teste.erro('ADM05c e-mail de pedido aberto recusado',
  $q$select public.convidar_usuario('Outro', 'novo.adm@exemplo.invalid', null, null, null, null, null, null, false, '{}', null, false)$q$, '23505'); -- scan-secrets:allow (fixture fictícia)
select teste.erro('ADM05d auditor com agente recusado',
  $q$select public.convidar_usuario('Outro', 'outro1@exemplo.invalid', null, null, null, null, null, null, false, array['auditor','agente'], null, true)$q$, '22023'); -- scan-secrets:allow (fixture fictícia)
select teste.erro('ADM05e administrador sem a confirmação recusado',
  $q$select public.convidar_usuario('Outro', 'outro2@exemplo.invalid', null, null, null, null, null, null, false, array['administrador'], null, false)$q$, '22023'); -- scan-secrets:allow (fixture fictícia)
select teste.erro('ADM05f e-mail malformado recusado',
  $q$select public.convidar_usuario('Outro', 'sem-arroba', null, null, null, null, null, null, false, '{}', null, false)$q$, '22023');
reset role;
update public.instalacao set convites_ativos = true;
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.cv2', (public.convidar_usuario('Novo Dois ADM', 'novo2.adm@exemplo.invalid', null, null, null, null, -- scan-secrets:allow (fixture fictícia)
  null, null, false, '{}', null, false) ->> 'id'), false);
select teste.ok('ADM05g convites ligados: o pedido vai em modo convite',
  (select modo from public.convites_usuario where id = current_setting('adm.cv2')::bigint) = 'convite');
reset role;
select teste.ok('ADM05h a trilha do pedido não leva o e-mail',
  exists (select 1 from public.auditoria where tabela = 'convites_usuario' and registro_id = current_setting('adm.cv1'))
  and not exists (select 1 from public.auditoria where tabela = 'convites_usuario' and (depois ? 'email' or antes ? 'email')));
set role authenticated;
select teste.como(:'ag', 'aal2');
select teste.ok('ADM05i agente não lê os pedidos de conta', (select count(*) from public.convites_usuario) = 0);
select teste.como(:'aud', 'aal2');
select teste.ok('ADM05j auditor lê os pedidos de conta', (select count(*) from public.convites_usuario) >= 2);
reset role;

-- ---------------------------------------------------------------------
-- ADM06: etapa `contas` do tique (RF-U12)
-- ---------------------------------------------------------------------
select set_config('adm.r', (select string_agg(id::text, ',' order by id) from privado.reservar_convites(10, 60)), false);
select teste.ok('ADM06a a etapa reserva os pedidos pendentes',
  current_setting('adm.r') like '%' || current_setting('adm.cv1') || '%'
  and current_setting('adm.r') like '%' || current_setting('adm.cv2') || '%');
select teste.ok('ADM06b a reserva vale: nova volta não pega os mesmos',
  not exists (select 1 from privado.reservar_convites(10, 60) r
               where r.id in (current_setting('adm.cv1')::bigint, current_setting('adm.cv2')::bigint)));
select privado.concluir_convite(current_setting('adm.cv1')::bigint, :'novo');
select teste.ok('ADM06c concluir cria o perfil, os papéis e os grupos numa transação',
  exists (select 1 from public.perfis where id = :'novo' and origem = 'manual' and troca_de_senha_pendente
            and departamento = 'Tecnologia ADM' and gestor_id = :'chefe')
  and exists (select 1 from public.papeis_usuario where usuario_id = :'novo' and papel = 'agente')
  and exists (select 1 from public.membros_grupo where usuario_id = :'novo' and grupo_id = current_setting('adm.g_rede')::bigint)
  and (select estado from public.convites_usuario where id = current_setting('adm.cv1')::bigint) = 'enviado');
select teste.erro('ADM06d concluir de novo recusado',
  format($q$select privado.concluir_convite(%s, 'ad000000-0000-0000-0000-00000000000c')$q$, current_setting('adm.cv1')), '55000');
select privado.falhar_convite(current_setting('adm.cv2')::bigint, 'erro de rede') from generate_series(1, 5);
select teste.ok('ADM06e na quinta falha o pedido fica como falhou',
  (select estado || ':' || tentativas from public.convites_usuario where id = current_setting('adm.cv2')::bigint) = 'falhou:5');
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.r', public.reenviar_convite(current_setting('adm.cv2')::bigint)::text, false);
reset role;
select teste.ok('ADM06f reenviar devolve à fila do zero',
  (select estado || ':' || tentativas from public.convites_usuario where id = current_setting('adm.cv2')::bigint) = 'pendente:0');
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.r', public.cancelar_convite(current_setting('adm.cv1')::bigint)::text, false);
reset role;
select teste.ok('ADM06g cancelar com a conta criada e a senha pendente desativa e pede o banimento',
  (select estado from public.convites_usuario where id = current_setting('adm.cv1')::bigint) = 'cancelado'
  and exists (select 1 from public.perfis where id = :'novo' and not ativo and sessoes_encerradas_em is not null)
  and exists (select 1 from public.pendencias_contas where usuario_id = :'novo' and tipo = 'banir' and estado = 'pendente'));
select set_config('adm.r', (select string_agg(id::text, ',') from privado.reservar_convites(10, 60)), false);
select privado.concluir_convite(current_setting('adm.cv2')::bigint, :'novo2');
update public.perfis set troca_de_senha_pendente = false where id = :'novo2';
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('ADM06h cancelar convite já aceito recusado',
  format($q$select public.cancelar_convite(%s)$q$, current_setting('adm.cv2')), '23514');
reset role;

-- ---------------------------------------------------------------------
-- ADM07: desativar, reativar e os pedidos ao Auth (RF-U03, RF-321)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como_reautenticado(:'adm');
select teste.erro('ADM07a desativar a própria conta recusado',
  $q$select public.desativar_usuario('ad000000-0000-0000-0000-000000000001')$q$, '42501');
select set_config('adm.r', public.desativar_usuario(:'resp')::text, false);
select teste.ok('ADM07b desativar devolve os registros que continuam com a pessoa (RN-042)',
  (current_setting('adm.r')::jsonb ->> 'registros_abertos')::integer = 1
  and (current_setting('adm.r')::jsonb ->> 'ativo')::boolean = false);
reset role;
select teste.ok('ADM07c o registro continua atribuído e a conta pede banimento',
  exists (select 1 from public.tarefas where titulo = 'INC ADM fechar' and responsavel_id = :'resp')
  and exists (select 1 from public.pendencias_contas where usuario_id = :'resp' and tipo = 'banir'));
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.r', public.reativar_usuario(:'resp')::text, false);
reset role;
select teste.ok('ADM07d reativar pede o desbanimento',
  exists (select 1 from public.perfis where id = :'resp' and ativo and desativado_em is null)
  and exists (select 1 from public.pendencias_contas where usuario_id = :'resp' and tipo = 'desbanir'));
select set_config('adm.p', (select min(id)::text from privado.reservar_pendencias_contas(10, 60)), false);
select set_config('adm.ok', privado.concluir_pendencia_conta(current_setting('adm.p')::bigint, true)::text, false);
select teste.ok('ADM07e concluir o pedido de conta',
  current_setting('adm.ok')::boolean
  and (select estado from public.pendencias_contas where id = current_setting('adm.p')::bigint) = 'concluida');
select set_config('adm.p', (select max(id)::text from public.pendencias_contas where estado = 'pendente'), false);
select privado.concluir_pendencia_conta(current_setting('adm.p')::bigint, false, 'auth fora') from generate_series(1, 5);
select teste.ok('ADM07f na quinta falha o pedido de conta fica como falhou',
  (select estado || ':' || tentativas from public.pendencias_contas where id = current_setting('adm.p')::bigint) = 'falhou:5');

-- ---------------------------------------------------------------------
-- ADM08: papéis e a guarda do último administrador (RF-U05, RN-517)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como_reautenticado(:'adm');
select teste.erro('ADM08a auditor com papel de escrita recusado',
  $q$select public.definir_papeis_usuario('ad000000-0000-0000-0000-00000000000b', array['auditor', 'agente'], true)$q$, '22023');
select teste.erro('ADM08b novo administrador sem a confirmação recusado',
  $q$select public.definir_papeis_usuario('ad000000-0000-0000-0000-00000000000b', array['administrador'], false)$q$, '22023');
select set_config('adm.r', public.definir_papeis_usuario(:'fora', array['agente', 'administrador'], true)::text, false);
select teste.ok('ADM08c com a confirmação concede e corta as sessões da pessoa',
  (current_setting('adm.r')::jsonb ->> 'sessoes_encerradas')::boolean
  and (select array_agg(papel order by papel) from public.papeis_usuario where usuario_id = :'fora') = array['administrador', 'agente']);
reset role;
select teste.ok('ADM08d os outros administradores recebem o aviso no aplicativo',
  exists (select 1 from public.notificacoes_app where destinatario_id = :'adm2' and titulo = 'Papéis de administração alterados')
  and not exists (select 1 from public.notificacoes_app where destinatario_id = :'adm' and titulo = 'Papéis de administração alterados'));
set role authenticated;
select teste.como_reautenticado(:'adm');
select set_config('adm.r', public.definir_papeis_usuario(:'fora', array['agente'], false)::text, false);
reset role;
select teste.ok('ADM08e tirar o papel não pede confirmação',
  (select array_agg(papel) from public.papeis_usuario where usuario_id = :'fora') = array['agente']);
-- Último administrador: os outros saem só dentro do bloco, que é desfeito.
do $x$
declare
  v_direto text := 'nada';
  v_rpc text := 'nada';
  v_desativar text := 'nada';
begin
  begin
    update public.perfis p set ativo = false
     where p.id <> 'ad000000-0000-0000-0000-000000000001' and p.ativo
       and exists (select 1 from public.papeis_usuario pu where pu.usuario_id = p.id and pu.papel = 'administrador');
    begin
      delete from public.papeis_usuario where usuario_id = 'ad000000-0000-0000-0000-000000000001' and papel = 'administrador';
    exception when others then v_direto := sqlstate;
    end;
    begin
      update public.perfis set ativo = false where id = 'ad000000-0000-0000-0000-000000000001';
    exception when others then v_desativar := sqlstate;
    end;
    begin
      perform set_config('role', 'authenticated', true);
      perform teste.como_reautenticado('ad000000-0000-0000-0000-000000000001');
      perform public.definir_papeis_usuario('ad000000-0000-0000-0000-000000000001', array['agente'], false);
    exception when others then v_rpc := sqlstate;
    end;
    raise exception 'desfazer' using errcode = 'P0001';
  exception when sqlstate 'P0001' then
    null;
  end;
  perform set_config('request.jwt.claims', '', false);
  perform teste.ok('ADM08f o gatilho recusa revogar o último administrador ativo', v_direto = '23514', v_direto);
  perform teste.ok('ADM08g e desativá-lo', v_desativar = '23514', v_desativar);
  perform teste.ok('ADM08h e a RPC também, pelo gatilho', v_rpc = '23514', v_rpc);
end $x$;
select teste.ok('ADM08i o bloco foi desfeito: os administradores seguem ativos',
  (select count(*) from public.perfis where id in (:'adm', :'adm2') and ativo) = 2);

-- ---------------------------------------------------------------------
-- ADM09: grupos (RF-U08, RN-520, RN-523)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('ADM09a neto recusado (um nível)',
  format($q$select public.salvar_grupo(null, null, 'Neto ADM', null, 'atendimento', null, %s, true, false, null, null, null, null, true, false)$q$,
         current_setting('adm.g_filho')), '23514');
select teste.erro('ADM09b grupo com filhos não ganha pai',
  format($q$select public.salvar_grupo(%s, %L, 'Rede ADM', null, 'atendimento', null, %s, false, false, null, null, null, null, true, false)$q$,
         current_setting('adm.g_rede'), (select atualizado_em from public.grupos where id = current_setting('adm.g_rede')::bigint),
         current_setting('adm.g_outro')), '23514');
select set_config('adm.g_novo', (public.salvar_grupo(null, null, 'Novo ADM', 'Grupo novo', 'atendimento', null, null, true, false,
  null, null, 'slack', 'C0123456789', true, false) ->> 'id'), false);
select teste.ok('ADM09c grupo raiz não fica visível ao pai e guarda o canal do Slack',
  exists (select 1 from public.grupos where id = current_setting('adm.g_novo')::bigint
            and not visivel_para_grupo_pai and canal_chat = 'slack' and canal_slack_id = 'C0123456789'));
select teste.erro('ADM09d canal do Teams só pelas integrações',
  $q$select public.salvar_grupo(null, null, 'Teams ADM', null, 'atendimento', null, null, false, false, null, null, 'teams', null, true, false)$q$, '22023');
select teste.erro('ADM09e canal do Slack com id inválido recusado',
  $q$select public.salvar_grupo(null, null, 'Slack ADM', null, 'atendimento', null, null, false, false, null, null, 'slack', 'canal geral', true, false)$q$, '22023');
select teste.erro('ADM09f ligar "restrito" sem a confirmação recusado',
  $q$select public.salvar_grupo(null, null, 'Restrito2 ADM', null, 'atendimento', null, null, false, true, null, null, null, null, true, false)$q$, '22023');
select teste.erro('ADM09g desativar com registro aberto sem a confirmação recusado',
  format($q$select public.salvar_grupo(%s, %L, 'Fechar ADM', null, 'atendimento', null, null, false, false, null, null, null, null, false, false)$q$,
         current_setting('adm.g_fechar'), (select atualizado_em from public.grupos where id = current_setting('adm.g_fechar')::bigint)), '22023');
select set_config('adm.r', public.salvar_grupo(current_setting('adm.g_fechar')::bigint,
  (select atualizado_em from public.grupos where id = current_setting('adm.g_fechar')::bigint), 'Fechar ADM', null, 'atendimento',
  null, null, false, false, null, null, null, null, false, true)::text, false);
select teste.ok('ADM09h com a confirmação desativa e conta os registros abertos',
  (current_setting('adm.r')::jsonb ->> 'registros_abertos')::integer = 1
  and not (select ativo from public.grupos where id = current_setting('adm.g_fechar')::bigint));
select teste.erro('ADM09i finalidade em uso recusada pela RPC',
  format($q$select public.salvar_grupo(%s, %L, 'Fechar ADM', null, 'aprovacao', null, null, false, false, null, null, null, null, false, true)$q$,
         current_setting('adm.g_fechar'), (select atualizado_em from public.grupos where id = current_setting('adm.g_fechar')::bigint)), '55000');
reset role;
select teste.ok('ADM09j o registro do grupo desativado continua lá',
  exists (select 1 from public.tarefas where titulo = 'INC ADM fechar' and grupo_atribuido_id = current_setting('adm.g_fechar')::bigint));
select teste.erro('ADM09k grupo desativado não recebe registro novo (gatilho)',
  format($q$insert into public.tarefas (tipo, estado, titulo, descricao, prioridade, solicitante_id, grupo_atribuido_id) values ('incidente', 'novo', 'INC ADM novo', 'x', 'P3', 'ad000000-0000-0000-0000-000000000006', %s)$q$,
         current_setting('adm.g_fechar')), '23514');
select teste.erro('ADM09l o gatilho recusa mudar a finalidade em uso também na escrita do dono',
  format($q$update public.grupos set finalidade = 'cab' where id = %s$q$, current_setting('adm.g_fechar')), '23514');
select teste.erro('ADM09m o gatilho recusa o neto também na escrita do dono',
  format($q$insert into public.grupos (nome, pai_id) values ('Neto direto ADM', %s)$q$, current_setting('adm.g_filho')), '23514');

-- ---------------------------------------------------------------------
-- ADM10: membros (RF-U09, RN-522, RN-531)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'coord', 'aal2');
select set_config('adm.r', public.incluir_membro_grupo(current_setting('adm.g_rede')::bigint, :'alvo', false)::text, false);
select teste.ok('ADM10a coordenador inclui membro no próprio grupo',
  exists (select 1 from public.membros_grupo where grupo_id = current_setting('adm.g_rede')::bigint and usuario_id = :'alvo'));
select teste.erro('ADM10b coordenador não dá a marca de coordenador',
  format($q$select public.incluir_membro_grupo(%s, 'ad000000-0000-0000-0000-000000000005', true)$q$, current_setting('adm.g_rede')), '42501');
select teste.erro('ADM10c coordenador não mexe em grupo que não coordena',
  format($q$select public.incluir_membro_grupo(%s, 'ad000000-0000-0000-0000-000000000005', false)$q$, current_setting('adm.g_outro')), '42501');
select teste.como(:'ag', 'aal2');
select teste.erro('ADM10d agente não mexe em membros',
  format($q$select public.incluir_membro_grupo(%s, 'ad000000-0000-0000-0000-000000000005', false)$q$, current_setting('adm.g_filho')), '42501');
select teste.como(:'adm', 'aal2');
select set_config('adm.r', public.incluir_membro_grupo(current_setting('adm.g_restrito')::bigint, :'ag', false)::text, false);
reset role;
select teste.ok('ADM10e inclusão em grupo restrito avisa o coordenador dele',
  exists (select 1 from public.notificacoes_app where destinatario_id = :'coord' and titulo = 'Nova pessoa em grupo restrito'));
set role authenticated;
select teste.como(:'adm', 'aal2');
select teste.erro('ADM10f retirar quem não é membro dá 404',
  format($q$select public.retirar_membro_grupo(%s, 'ad000000-0000-0000-0000-000000000006')$q$, current_setting('adm.g_rede')), 'P0002');
select teste.erro('ADM10g grupo inativo não recebe membro',
  format($q$select public.incluir_membro_grupo(%s, 'ad000000-0000-0000-0000-000000000005', false)$q$, current_setting('adm.g_fechar')), '22023');
select set_config('adm.r', public.retirar_membro_grupo(current_setting('adm.g_restrito')::bigint, :'ag')::text, false);
select teste.ok('ADM10h administrador retira o membro',
  not exists (select 1 from public.membros_grupo where grupo_id = current_setting('adm.g_restrito')::bigint and usuario_id = :'ag'));
reset role;

-- ---------------------------------------------------------------------
-- ADM11: acesso por tipo (RF-327) e ADM12: acesso sensível (RF-330)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.r', public.definir_acessos_grupo(current_setting('adm.g_outro')::bigint,
  '{"incidente": "ler_todos", "problema": "atender_atribuidos", "artigo": "nenhum"}')::text, false);
select teste.ok('ADM11a o nível grava; o padrão apaga a linha',
  (current_setting('adm.r')::jsonb #>> '{niveis,incidente}') = 'ler_todos'
  and (current_setting('adm.r')::jsonb #>> '{niveis,problema}') = 'atender_atribuidos'
  and not exists (select 1 from public.acessos_grupo_tipo where grupo_id = current_setting('adm.g_outro')::bigint and tipo = 'problema'));
select teste.erro('ADM11b tipo desconhecido recusado',
  format($q$select public.definir_acessos_grupo(%s, '{"chamado": "ler_todos"}')$q$, current_setting('adm.g_outro')), '22023');
select teste.erro('ADM11c nível desconhecido recusado',
  format($q$select public.definir_acessos_grupo(%s, '{"incidente": "tudo"}')$q$, current_setting('adm.g_outro')), '22023');
select teste.ok('ADM11d a matriz traz os dez tipos de cada grupo de atendimento',
  (select count(*) from jsonb_array_elements(public.matriz_de_acessos()) g
    where (g ->> 'id')::bigint = current_setting('adm.g_outro')::bigint
      and (select count(*) from jsonb_object_keys(g -> 'niveis')) = 10) = 1
  and not exists (select 1 from jsonb_array_elements(public.matriz_de_acessos()) g
                   where (g ->> 'id')::bigint = current_setting('adm.g_aprova')::bigint));
select teste.erro('ADM12a item não sensível recusado',
  format($q$select public.definir_grupos_sensiveis_item(%s, array[%s]::bigint[])$q$, current_setting('adm.i_comum'), current_setting('adm.g_rede')), '23514');
select teste.erro('ADM12b grupo de aprovação recusado',
  format($q$select public.definir_grupos_sensiveis_item(%s, array[%s]::bigint[])$q$, current_setting('adm.i_sens'), current_setting('adm.g_aprova')), '22023');
select set_config('adm.r', public.definir_grupos_sensiveis_item(current_setting('adm.i_sens')::bigint,
  array[current_setting('adm.g_rede')::bigint, current_setting('adm.g_rede')::bigint])::text, false);
reset role;
select teste.ok('ADM12c a lista grava sem repetição e a mudança fica em destaque na trilha',
  (select count(*) from public.grupos_acesso_sensivel where item_catalogo_id = current_setting('adm.i_sens')::bigint) = 1
  and exists (select 1 from public.auditoria where acao = 'acesso_sensivel_alterado' and registro_id = current_setting('adm.i_sens')));

-- ---------------------------------------------------------------------
-- ADM13: consultas e "por que vê" (RF-U13 a RF-U18, RF-329)
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como(:'adm', 'aal2');
select set_config('adm.cv3', (public.convidar_usuario('Convidado Tres ADM', 'tres.adm@exemplo.invalid', null, null, null, null, -- scan-secrets:allow (fixture fictícia)
  null, null, false, array['agente'], null, false) ->> 'id'), false);
select teste.como(:'aud', 'aal2');
select teste.ok('ADM13a auditor lista pessoas e o pedido ainda sem conta como convidado',
  (public.listar_usuarios('ADM', null, null, null, null, 100, 0) ->> 'total')::integer >= 11
  and exists (select 1 from jsonb_array_elements(public.listar_usuarios('tres', null, null, 'convidado', null, 100, 0) -> 'itens') i
               where i ->> 'convite_id' = current_setting('adm.cv3') and i ->> 'id' is null));
select teste.ok('ADM13b filtro por papel e por grupo',
  (select bool_and(i -> 'papeis' ? 'administrador')
     from jsonb_array_elements(public.listar_usuarios(null, 'administrador', null, null, null, 100, 0) -> 'itens') i)
  and exists (select 1 from jsonb_array_elements(public.listar_usuarios(null, null, current_setting('adm.g_filho')::bigint,
                                                                          null, null, 100, 0) -> 'itens') i
               where i ->> 'id' = :'ag'));
select teste.erro('ADM13c limite fora da faixa recusado',
  $q$select public.listar_usuarios(null, null, null, null, null, 500, 0)$q$, '22023');
select teste.ok('ADM13d ficha da pessoa com papéis, grupos e pendências',
  (public.ler_usuario(:'resp') ->> 'registros_abertos')::integer = 1
  and public.ler_usuario(:'sub') #>> '{gestor,id}' = :'chefe'
  and (public.ler_usuario(:'adm') ->> 'ultimo_administrador')::boolean = false);
select teste.ok('ADM13e lista e ficha de grupo, estrutura e contagem por papel',
  jsonb_array_length(public.listar_grupos()) >= 7
  and (public.ler_grupo(current_setting('adm.g_rede')::bigint) ->> 'tem_filhos')::boolean
  and jsonb_array_length(public.listar_estrutura() -> 'departamentos') >= 1
  and (public.contagem_por_papel() ->> 'auditor')::integer >= 1);
select teste.como(:'coord', 'aal2');
select teste.erro('ADM13f coordenador não consulta a administração de pessoas',
  $q$select public.listar_usuarios()$q$, '42501');
select teste.como(:'adm', 'aal2');
select set_config('adm.r', public.explicar_acesso(:'ag', current_setting('adm.inc_filho'))::text, false);
select teste.ok('ADM13g o membro do grupo vê pelo grupo',
  (current_setting('adm.r')::jsonb ->> 've')::boolean
  and exists (select 1 from jsonb_array_elements(current_setting('adm.r')::jsonb -> 'motivos') m
               where m ->> 'regra' = 'grupo' and m ->> 'grupo' = 'Filho ADM'));
select teste.ok('ADM13h os claims de quem pergunta voltam depois da troca',
  auth.uid() = :'adm'::uuid);
select set_config('adm.r', public.explicar_acesso(:'coord', current_setting('adm.inc_filho'))::text, false);
select teste.ok('ADM13i o coordenador do pai vê pela herança',
  exists (select 1 from jsonb_array_elements(current_setting('adm.r')::jsonb -> 'motivos') m
           where m ->> 'regra' = 'heranca' and m ->> 'pai' = 'Rede ADM'));
select set_config('adm.r', public.explicar_acesso(:'sol', current_setting('adm.inc_filho'))::text, false);
select teste.ok('ADM13j o solicitante vê por ter aberto',
  (current_setting('adm.r')::jsonb ->> 've')::boolean
  and not (current_setting('adm.r')::jsonb ->> 'atende')::boolean
  and current_setting('adm.r')::jsonb -> 'motivos' @> '[{"regra": "solicitante"}]');
select set_config('adm.r', public.explicar_acesso(:'chefe', current_setting('adm.inc_filho'))::text, false);
select teste.ok('ADM13k quem não tem motivo não vê',
  not (current_setting('adm.r')::jsonb ->> 've')::boolean
  and jsonb_array_length(current_setting('adm.r')::jsonb -> 'motivos') = 0);
select teste.erro('ADM13l registro inexistente dá 404',
  $q$select public.explicar_acesso('ad000000-0000-0000-0000-000000000005', 'INC9999999')$q$, 'P0002');
reset role;

-- ---------------------------------------------------------------------
-- ADM14 e ADM15: corte de sessões (RF-349, RF-U04). A Prova 13 tira a
-- migração 20261211100200: as ADM14 passam a falhar.
-- ---------------------------------------------------------------------
set role authenticated;
select teste.como_sessao(:'alvo', extract(epoch from now()) - 600);
select teste.ok('ADM15a antes do corte a sessão lê', (select count(*) from public.departamentos) >= 1);
select teste.como(:'adm', 'aal2');
select teste.erro('ADM15b encerrar as próprias sessões por aqui recusado',
  $q$select public.encerrar_sessoes_usuario('ad000000-0000-0000-0000-000000000001')$q$, '42501');
select set_config('adm.r', public.encerrar_sessoes_usuario(:'alvo')::text, false);
select teste.como_sessao(:'alvo', extract(epoch from now()) - 600);
select teste.ok('ADM14a a sessão iniciada antes do corte não lê mais', (select count(*) from public.departamentos) = 0);
select teste.ok('ADM14b nem passa por usuario_ativo', not privado.usuario_ativo());
select teste.como(:'alvo', 'aal2');
select teste.ok('ADM14c sem amr nem session_id a sessão falha fechada', (select count(*) from public.departamentos) = 0);
select teste.como_sessao(:'alvo', null, current_setting('adm.sessao_velha'));
select teste.ok('ADM14d sessão cuja linha do Auth sumiu falha fechada', (select count(*) from public.departamentos) = 0);
select teste.como_sessao(:'alvo', extract(epoch from clock_timestamp()) + 5);
select teste.ok('ADM15c um login novo lê de novo', (select count(*) from public.departamentos) >= 1);
reset role;
insert into auth.sessions (user_id, created_at) values (:'alvo', clock_timestamp() + interval '5 seconds');
select set_config('adm.sessao_nova', (select id::text from auth.sessions where user_id = :'alvo' order by created_at desc limit 1), false);
set role authenticated;
select teste.como_sessao(:'alvo', null, current_setting('adm.sessao_nova'));
select teste.ok('ADM15d sem amr, a sessão nova vale pelo created_at do Auth', (select count(*) from public.departamentos) >= 1);
reset role;
select set_config('request.jwt.claims', '', false);
select teste.ok('ADM15e as sessões antigas da pessoa saem do Auth e as dos outros ficam',
  (select count(*) from auth.sessions where user_id = :'alvo') = 1
  and exists (select 1 from auth.sessions where user_id = :'ag'));
select teste.ok('ADM15f o encerramento vai para a trilha como ação',
  exists (select 1 from public.auditoria where acao = 'sessoes_encerradas_pelo_administrador' and registro_id = :'alvo'
            and operacao = 'ACAO' and ator_id = :'adm'));
select set_config('request.jwt.claims', '', false);
